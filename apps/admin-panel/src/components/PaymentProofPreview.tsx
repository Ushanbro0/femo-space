import React, { useEffect, useState } from 'react';
import { X, FileText, Loader2, AlertCircle, Download, ExternalLink } from 'lucide-react';
import { API_BASE_URL } from '../config';
import { adminAuthService } from '../services/adminAuth.service';

type Props = { url: string; title: string; subtitle?: string; onClose: () => void };

const detectMime = (blob: Blob, url: string) => {
  const declared = (blob.type || '').toLowerCase().split(';')[0].trim();
  if (declared.startsWith('image/') || declared === 'application/pdf') return declared;
  const clean = url.split('?')[0].toLowerCase();
  if (/\.pdf$/.test(clean)) return 'application/pdf';
  if (/\.png$/.test(clean)) return 'image/png';
  if (/\.jpe?g$/.test(clean)) return 'image/jpeg';
  if (/\.gif$/.test(clean)) return 'image/gif';
  if (/\.webp$/.test(clean)) return 'image/webp';
  if (/\.bmp$/.test(clean)) return 'image/bmp';
  return '';
};

const sniffMime = async (blob: Blob) => {
  const bytes = new Uint8Array(await blob.slice(0, 16).arrayBuffer());
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) return 'application/pdf';
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (String.fromCharCode(...bytes.slice(0, 6)).startsWith('GIF8')) return 'image/gif';
  if (String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP') return 'image/webp';
  return '';
};

export const PaymentProofPreview: React.FC<Props> = ({ url, title, subtitle, onClose }) => {
  const [previewUrl, setPreviewUrl] = useState('');
  const [mime, setMime] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let objectUrl = '';
    const load = async () => {
      setLoading(true); setError(''); setPreviewUrl(''); setMime('');
      try {
        const target = /^data:/i.test(url) || /^blob:/i.test(url) ? url : new URL(url, window.location.href).toString();
        const apiOrigin = new URL(API_BASE_URL, window.location.href).origin;
        const targetOrigin = new URL(target, window.location.href).origin;
        const headers: Record<string, string> = {};
        // Only attach the admin token to our own API; never leak it to a proof host.
        if (targetOrigin === apiOrigin) {
          const token = adminAuthService.getToken();
          if (token) headers.Authorization = 'Bearer ' + token;
        }
        const response = await fetch(target, { headers });
        if (!response.ok) throw new Error('The uploaded proof could not be loaded (HTTP ' + response.status + ').');
        const blob = await response.blob();
        if (!blob.size) throw new Error('The uploaded proof file is empty.');
        const kind = detectMime(blob, target) || await sniffMime(blob);
        if (kind) {
          objectUrl = URL.createObjectURL(new Blob([blob], { type: kind }));
          if (active) { setPreviewUrl(objectUrl); setMime(kind); setLoading(false); }
          return;
        }
        // Some storage providers return octet-stream or a share/preview response without CORS.
        // Keep the original URL embedded in the admin modal rather than rejecting it as unsupported.
        if (active) { setPreviewUrl(target); setMime('embedded'); setLoading(false); }
      } catch (e) {
        if (active) {
          // iframe navigation does not require CORS permission, unlike fetch().
          setPreviewUrl(url);
          setMime('embedded');
          setError('');
          setLoading(false);
        }
      }
    };
    void load();
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [url]);

  return <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/85 p-3 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Payment proof preview">
    <div className="flex max-h-[94dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-950 shadow-2xl">
      <div className="flex items-center justify-between gap-3 border-b border-slate-800 p-4">
        <div className="min-w-0"><h2 className="font-black text-white">{title}</h2>{subtitle && <p className="mt-1 break-all text-xs text-slate-400">{subtitle}</p>}<p className="mt-1 text-xs text-slate-500">Secure preview · FemoSpace Admin</p></div>
        <div className="flex shrink-0 items-center gap-2">
          <a href={url} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-blue-500/40 px-2.5 py-2 text-xs font-semibold text-blue-200" title="Open original payment URL"><ExternalLink size={16}/></a>
          <a href={previewUrl || url} download className="rounded-lg border border-slate-700 p-2 text-slate-200" title="Download proof"><Download size={17}/></a>
          <button onClick={onClose} className="rounded-lg border border-slate-700 p-2 text-slate-200" aria-label="Close preview"><X size={18}/></button>
        </div>
      </div>
      <div className="flex min-h-[55vh] flex-1 items-center justify-center overflow-auto bg-slate-900 p-2 sm:p-3">
        {loading && <div className="flex items-center gap-2 text-sm text-slate-300"><Loader2 className="animate-spin" size={20}/>Loading uploaded proof…</div>}
        {!loading && error && <div className="max-w-lg text-center text-rose-200"><AlertCircle className="mx-auto mb-3" size={28}/><p className="text-sm">{error}</p><a href={url} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block text-sm text-blue-300 underline">Open original proof</a></div>}
        {!loading && !error && mime.startsWith('image/') && <img src={previewUrl} alt="Uploaded payment proof" className="max-h-[78dvh] max-w-full rounded-lg object-contain"/>}
        {!loading && !error && mime === 'application/pdf' && <iframe title="Uploaded payment proof PDF" src={previewUrl} className="h-[78dvh] w-full rounded-lg bg-white"/>}
        {!loading && !error && mime === 'embedded' && <iframe title="Payment proof or receipt link" src={previewUrl} className="h-[78dvh] w-full rounded-lg bg-white" referrerPolicy="no-referrer"/>}
        {!loading && !error && !mime && <div className="text-center text-slate-300"><FileText className="mx-auto mb-2" size={30}/>Preview unavailable.</div>}
      </div>
    </div>
  </div>;
};

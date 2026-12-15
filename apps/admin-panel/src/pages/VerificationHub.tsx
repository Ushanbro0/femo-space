import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, ShieldCheck, Phone, Mail, FileText, Search, CheckCircle2, Clock3, MessageSquare, Bell, ExternalLink, UserRound, Eye, Send, Image as ImageIcon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { API_BASE_URL } from '../config';
import { adminAuthService } from '../services/adminAuth.service';

type UserRef = {
  _id?: string; username?: string; email?: string; femoMail?: string; femoId?: number;
  phone?: { countryCode?: string; number?: string };
  profile?: { firstName?: string; lastName?: string; avatarUrl?: string };
};
type VerificationRequest = {
  _id: string; verificationType: 'EMAIL' | 'PHONE' | 'KYC'; status: string; reason?: string;
  createdAt?: string; requestedDocuments?: string[];
  userId?: UserRef | string;
};
type KycDocument = { _id: string; type: string; status?: string; uploadedAt?: string; originalName?: string; mimeType?: string };
type KycProfile = { _id: string; userId?: UserRef | string; status?: string; level?: number; updatedAt?: string; documents?: KycDocument[]; rejectionReason?: string; extractedData?: { fullName?: string; country?: string; dob?: string } };
type Card = { key: string; userId: string; user: UserRef; type: 'EMAIL'|'PHONE'|'KYC'; status: string; reason?: string; createdAt?: string; requestId?: string; kyc?: KycProfile };

const authHeaders = () => ({ Authorization: 'Bearer ' + (adminAuthService.getToken() || '') });

export const VerificationHub: React.FC = () => {
  const navigate = useNavigate();
  const [requests, setRequests] = useState<VerificationRequest[]>([]);
  const [kycProfiles, setKycProfiles] = useState<KycProfile[]>([]);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<'PENDING'|'ALL'>('PENDING');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [messageCard, setMessageCard] = useState<Card|null>(null);
  const [messageText, setMessageText] = useState('');
  const [sendChat, setSendChat] = useState(true);
  const [sendNotification, setSendNotification] = useState(true);
  const [requestVerification, setRequestVerification] = useState(false);
  const [requestedType, setRequestedType] = useState<'EMAIL'|'PHONE'|'KYC'>('KYC');
  const [sending, setSending] = useState(false);
  const [messageError, setMessageError] = useState('');
  const [messageSuccess, setMessageSuccess] = useState('');
  const [openingDoc, setOpeningDoc] = useState<string|null>(null);
  const [previewFile, setPreviewFile] = useState<{url:string; mimeType:string; name:string}|null>(null);
  const [compareFiles, setCompareFiles] = useState<Array<{url:string; mimeType:string; name:string}>|null>(null);
  const [docError, setDocError] = useState('');
  const [reviewingCard, setReviewingCard] = useState<string|null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const token = adminAuthService.getToken();
      if (!token) throw new Error('Admin session expired. Please sign in again.');
      const response = await fetch(`${API_BASE_URL}/admin/verifications`, { headers: authHeaders() });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message || `Could not load verification queue (${response.status})`);
      if (result.source !== 'mongodb' || !Array.isArray(result.requests)) throw new Error('Verification queue returned an invalid database response');
      setRequests(result.requests);
      setKycProfiles(Array.isArray(result.kyc) ? result.kyc : []);
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to load verification requests'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const cards = useMemo<Card[]>(() => {
    const kycByUser = new Map<string,KycProfile>();
    for (const profile of kycProfiles) {
      const user = typeof profile.userId === 'object' && profile.userId ? profile.userId : {};
      if (user._id) kycByUser.set(user._id, profile);
    }
    const output: Card[] = requests.flatMap(item => {
      const user = typeof item.userId === 'object' && item.userId ? item.userId : {};
      if (!user._id) return [];
      return [{ key: item._id, userId: user._id, user, type: item.verificationType, status: item.status, reason: item.reason, createdAt: item.createdAt, requestId: item._id, kyc: kycByUser.get(user._id) }];
    });
    const representedKycUsers = new Set(output.filter(card => card.type === 'KYC').map(card => card.userId));
    for (const profile of kycProfiles) {
      const user = typeof profile.userId === 'object' && profile.userId ? profile.userId : {};
      if (!user._id || representedKycUsers.has(user._id)) continue;
      output.push({ key: 'kyc-profile-' + profile._id, userId: user._id, user, type: 'KYC', status: profile.status || 'NOT_STARTED', createdAt: profile.updatedAt, kyc: profile });
    }
    return output;
  }, [requests, kycProfiles]);

  const visible = useMemo(() => cards.filter(card => {
    if (status === 'PENDING' && !['PENDING','DOCUMENTS_SUBMITTED','ADDITIONAL_DOCUMENTS_REQUESTED','IN_REVIEW','REQUIRES_RESUBMISSION'].includes(card.status)) return false;
    const name = [card.user.profile?.firstName, card.user.profile?.lastName].filter(Boolean).join(' ');
    const haystack = [name, card.user.username, card.user.email, card.user.femoMail, card.user.femoId, card.user.phone?.number, card.type, card.status, card.reason].join(' ').toLowerCase();
    return haystack.includes(query.trim().toLowerCase());
  }), [cards, status, query]);

  const counts = useMemo(() => ({
    pending: cards.filter(x => ['PENDING','DOCUMENTS_SUBMITTED','ADDITIONAL_DOCUMENTS_REQUESTED','IN_REVIEW','REQUIRES_RESUBMISSION'].includes(x.status)).length,
    email: cards.filter(x => x.status === 'PENDING' && x.type === 'EMAIL').length,
    phone: cards.filter(x => x.status === 'PENDING' && x.type === 'PHONE').length,
    kyc: cards.filter(x => x.type === 'KYC' && ['PENDING','DOCUMENTS_SUBMITTED','ADDITIONAL_DOCUMENTS_REQUESTED','IN_REVIEW','REQUIRES_RESUBMISSION'].includes(x.status)).length,
  }), [cards]);

  const userName = (user: UserRef) => [user.profile?.firstName, user.profile?.lastName].filter(Boolean).join(' ') || user.username || 'Unknown user';
  const openUser = (card: Card) => {
    const search = card.user.username || card.user.email || card.user.femoMail || String(card.user.femoId || '');
    navigate('/users?q=' + encodeURIComponent(search));
  };

  const openDocument = async (doc: KycDocument) => {
    setOpeningDoc(doc._id); setDocError('');
    try {
      const response = await fetch(`${API_BASE_URL}/kyc/admin/document/${doc._id}`, {
        method: 'GET',
        headers: { ...authHeaders(), Accept: 'image/*,application/pdf,application/octet-stream' },
        cache: 'no-store',
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.message || `Could not open file (${response.status})`);
      }
      const blob = await response.blob();
      if (!blob.size) throw new Error('The stored verification file is empty.');
      const mimeType = response.headers.get('content-type') || doc.mimeType || blob.type || 'application/octet-stream';
      if (previewFile?.url) URL.revokeObjectURL(previewFile.url);
      const url = URL.createObjectURL(new Blob([blob], { type: mimeType }));
      setPreviewFile({ url, mimeType, name: doc.originalName || doc.type || 'Verification file' });
    } catch (e) {
      setDocError(e instanceof Error ? e.message : 'Unable to open verification file');
    } finally {
      setOpeningDoc(null);
    }
  };
  const openFrontAndSelfie = async (front: KycDocument, selfie: KycDocument) => {
    setOpeningDoc('compare'); setDocError('');
    const urls: string[] = [];
    try {
      const files = await Promise.all([front, selfie].map(async doc => {
        const response = await fetch(`${API_BASE_URL}/kyc/admin/document/${doc._id}`, {
          method: 'GET', headers: { ...authHeaders(), Accept: 'image/*,application/pdf,application/octet-stream' }, cache: 'no-store',
        });
        if (!response.ok) {
          const data = await response.json().catch(() => ({}));
          throw new Error(data.message || `Could not open ${doc.type} (${response.status})`);
        }
        const blob = await response.blob();
        if (!blob.size) throw new Error(`The stored ${doc.type} file is empty.`);
        const mimeType = response.headers.get('content-type') || doc.mimeType || blob.type || 'application/octet-stream';
        const url = URL.createObjectURL(new Blob([blob], { type: mimeType }));
        urls.push(url);
        return { url, mimeType, name: doc.originalName || doc.type || 'Verification file' };
      }));
      if (previewFile?.url) URL.revokeObjectURL(previewFile.url);
      setPreviewFile(null);
      setCompareFiles(files);
    } catch (e) {
      urls.forEach(URL.revokeObjectURL);
      setDocError(e instanceof Error ? e.message : 'Unable to open Front and Selfie together');
    } finally { setOpeningDoc(null); }
  };

  const sendMessage = async () => {
    if (!messageCard) return;
    setSending(true); setMessageError(''); setMessageSuccess('');
    try {
      let requestResult: any = null;
      if (requestVerification) {
        const requestResponse = await fetch(`${API_BASE_URL}/admin/users/${messageCard.userId}/verification-request`, {
          method: 'POST', headers: { ...authHeaders(), 'Content-Type': 'application/json' },
          body: JSON.stringify({ verificationType: requestedType, reason: messageText.trim() }),
        });
        requestResult = await requestResponse.json().catch(() => ({}));
        if (!requestResponse.ok) throw new Error(requestResult.message || `Verification request failed (${requestResponse.status})`);
      }
      let contactResult: any = null;
      if (sendChat || sendNotification) {
        const response = await fetch(`${API_BASE_URL}/admin/users/${messageCard.userId}/verification-contact`, {
          method: 'POST', headers: { ...authHeaders(), 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: messageText, sendChat, sendNotification }),
        });
        contactResult = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(contactResult.message || `Message could not be sent (${response.status})`);
      }
      const sent = [];
      if (requestResult) sent.push(requestedType + ' verification requested');
      if (contactResult?.sentChat) sent.push('official chat');
      if (contactResult?.sentNotification) sent.push('user notification');
      setMessageSuccess('Successfully sent to ' + userName(messageCard.user) + ': ' + sent.join(' + ') + '.');
      setMessageText('');
      await load();
    } catch (e) { setMessageError(e instanceof Error ? e.message : 'Unable to send request or message'); }
    finally { setSending(false); }
  };

  const reviewVerification = async (card: Card, decision: 'APPROVE'|'REJECT') => {
    const reason = window.prompt(decision === 'REJECT' ? 'Enter rejection reason for the user:' : 'Optional approval note:', '') || '';
    if (decision === 'REJECT' && !reason.trim()) return;
    if (!window.confirm(`Are you sure you want to ${decision.toLowerCase()} this ${card.type} verification?`)) return;
    setReviewingCard(card.key); setError('');
    try {
      const response = await fetch(`${API_BASE_URL}/admin/users/${card.userId}/verification-review`, {
        method: 'PATCH', headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ verificationType: card.type, decision, reason }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message || `Review failed (${response.status})`);
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to review verification'); }
    finally { setReviewingCard(null); }
  };

  return <div className="space-y-6 animate-fade-in pb-16">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-2xl font-black text-white">Verification Hub</h2><p className="mt-1 text-sm text-slate-400">Live verification requests and submitted KYC files from MongoDB. Open evidence, check status, contact users and send notifications.</p></div>
      <button onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white disabled:opacity-50"><RefreshCw size={16}/>Refresh</button>
    </div>
    {error && <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">{error}</p>}
    {docError && <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">{docError}</p>}
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {[['Pending',counts.pending,Clock3],['Email',counts.email,Mail],['Phone',counts.phone,Phone],['KYC',counts.kyc,FileText]].map(([label,value,Icon]: any) => <div key={label} className="rounded-2xl border border-white/10 bg-slate-900 p-5"><div className="flex items-center justify-between text-slate-400"><span className="text-xs font-bold uppercase">{label}</span><Icon size={18}/></div><p className="mt-3 text-3xl font-black text-white">{value}</p></div>)}
    </div>
    <div className="flex flex-col gap-3 sm:flex-row">
      <div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={17}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search name, username, email, phone or Femo ID" className="w-full rounded-xl border border-slate-700 bg-slate-900 py-3 pl-10 pr-4 text-sm text-white outline-none focus:border-blue-500"/></div>
      <select value={status} onChange={e=>setStatus(e.target.value as 'PENDING'|'ALL')} className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm text-white"><option value="PENDING">Active / pending</option><option value="ALL">All statuses</option></select>
    </div>
    {loading ? <p className="rounded-xl bg-slate-900 p-6 text-slate-300">Loading live verification records…</p> : visible.length ? <div className="space-y-3">
      {visible.map(card => {
        const Icon = card.type === 'EMAIL' ? Mail : card.type === 'PHONE' ? Phone : ShieldCheck;
        const docs = card.kyc?.documents || [];
        const detail = [card.user.email, card.user.femoMail, card.user.femoId ? 'Femo ID: ' + card.user.femoId : null, card.user.phone?.number ? (card.user.phone.countryCode || '') + ' ' + card.user.phone.number : null].filter(Boolean).join(' · ');
        return <article key={card.key} className="rounded-2xl border border-slate-700/70 bg-slate-900 p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-3"><div className="rounded-xl bg-blue-500/10 p-3 text-blue-300"><Icon size={20}/></div><div className="min-w-0">
              <button onClick={() => openUser(card)} className="flex items-center gap-2 text-left font-bold text-white hover:text-blue-300">{userName(card.user)} <ExternalLink size={13}/></button>
              <p className="mt-1 break-words text-xs text-slate-400">{detail}</p>
              <p className="mt-2 text-xs font-bold text-blue-300">{card.type} VERIFICATION</p>
            </div></div>
            <span className={`rounded-full px-3 py-1 text-xs font-bold ${['PENDING','DOCUMENTS_SUBMITTED','ADDITIONAL_DOCUMENTS_REQUESTED','IN_REVIEW','REQUIRES_RESUBMISSION'].includes(card.status) ? 'bg-amber-500/15 text-amber-200' : card.status === 'APPROVED' || card.status === 'VERIFIED' ? 'bg-emerald-500/15 text-emerald-200' : 'bg-rose-500/15 text-rose-200'}`}>{card.status}</span>
          </div>
          {card.reason && <p className="mt-3 rounded-lg bg-slate-800/70 p-3 text-sm text-slate-300">Request / review note: {card.reason}</p>}
          {(docs.length > 0 || card.type === 'KYC') && <div className="mt-4 rounded-xl border border-slate-700 bg-slate-950/60 p-3">
            <div className="mb-3 flex items-center justify-between gap-2"><h4 className="text-sm font-bold text-white">Latest submitted documents</h4><span className="text-xs text-slate-500">KYC status: {card.kyc?.status || card.status}</span></div>
            {(() => {
              const newest = [...docs].sort((a, b) => new Date(b.uploadedAt || 0).getTime() - new Date(a.uploadedAt || 0).getTime());
              const frontTypes = ['NIC_FRONT', 'DRIVING_LICENSE_FRONT'];
              const backTypes = ['NIC_BACK', 'DRIVING_LICENSE_BACK'];
              const isSelfie = (doc: KycDocument) => /SELFIE/.test(String(doc.type).toUpperCase());
              const front = newest.find(doc => frontTypes.includes(String(doc.type).toUpperCase()));
              const back = newest.find(doc => backTypes.includes(String(doc.type).toUpperCase()));
              const selfie = newest.find(isSelfie);
              const other = newest.find(doc => !frontTypes.includes(String(doc.type).toUpperCase()) && !backTypes.includes(String(doc.type).toUpperCase()) && !isSelfie(doc));
              const label = (type: string) => ({
                NIC_FRONT: 'National Identity Card — Front',
                NIC_BACK: 'National Identity Card — Back',
                DRIVING_LICENSE_FRONT: 'Driving Licence — Front',
                DRIVING_LICENSE_BACK: 'Driving Licence — Back',
                PASSPORT: 'Passport',
                SELFIE: 'KYC Selfie',
                KYC_SELFIE: 'KYC Selfie',
                SELFIE_IMAGE: 'KYC Selfie',
                TAX_FORM: 'Tax Form',
                BANK_STATEMENT: 'Bank Statement',
                UTILITY_BILL: 'Utility Bill',
              }[String(type).toUpperCase()] || String(type).replace(/_/g, ' '));
              const renderDoc = (doc: KycDocument | undefined, heading: string) => doc ? <div key={doc._id} className="flex min-w-0 items-center justify-between gap-3 rounded-lg border border-slate-700 bg-slate-900 p-3">
                <div className="flex min-w-0 items-center gap-2"><span className="rounded-lg bg-blue-500/10 p-2 text-blue-300">{doc.mimeType?.startsWith('image/') ? <ImageIcon size={17}/> : <FileText size={17}/>}</span><div className="min-w-0"><p className="text-xs font-bold text-blue-200">{heading}</p><p className="truncate text-xs font-semibold text-white">{label(doc.type)}</p><p className="truncate text-[11px] text-slate-400">{doc.originalName || 'Filename unavailable'} · {doc.status || 'UPLOADED'}</p><p className="text-[11px] text-slate-500">{doc.uploadedAt ? new Date(doc.uploadedAt).toLocaleString() : 'Date unavailable'}</p></div></div>
                <button onClick={() => void openDocument(doc)} disabled={openingDoc === doc._id} className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-blue-600/20 px-3 py-2 text-xs font-bold text-blue-200 disabled:opacity-50"><Eye size={14}/>{openingDoc === doc._id ? 'Opening…' : 'Open'}</button>
              </div> : <div className="rounded-lg border border-dashed border-slate-700 p-3 text-xs text-slate-500">{heading}: Not submitted</div>;
              return <div className="grid gap-2 sm:grid-cols-2">
                {renderDoc(front, 'FRONT')}
                {renderDoc(back, 'BACK')}
                {renderDoc(selfie, 'SELFIE')}
                {front && selfie && <div className="sm:col-span-2"><button onClick={() => void openFrontAndSelfie(front, selfie)} disabled={openingDoc === 'compare'} className="w-full rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-4 py-3 text-xs font-bold text-cyan-200 hover:bg-cyan-500/20 disabled:opacity-50">{openingDoc === 'compare' ? 'Opening both files…' : 'Compare FRONT + SELFIE on one screen'}</button></div>}
                {other && <div className="sm:col-span-2">{renderDoc(other, 'LATEST OTHER DOCUMENT')}</div>}
              </div>;
            })()}
            {card.kyc?.rejectionReason && <p className="mt-2 text-xs text-rose-300">Review note: {card.kyc.rejectionReason}</p>}
          </div>}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-500">Updated / requested: {card.createdAt ? new Date(card.createdAt).toLocaleString() : 'Date unavailable'}</p>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => openUser(card)} className="inline-flex items-center gap-2 rounded-lg border border-slate-600 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800"><UserRound size={14}/>User Manager</button>
              {['PENDING','DOCUMENTS_SUBMITTED','ADDITIONAL_DOCUMENTS_REQUESTED','IN_REVIEW','REQUIRES_RESUBMISSION'].includes(card.status) && <><button onClick={() => void reviewVerification(card, 'APPROVE')} disabled={reviewingCard === card.key} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{reviewingCard === card.key ? 'Saving…' : 'Approve'}</button><button onClick={() => void reviewVerification(card, 'REJECT')} disabled={reviewingCard === card.key} className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Reject</button></>}
              <button onClick={() => { setMessageCard(card); setMessageText(''); setMessageError(''); setMessageSuccess(''); setSendChat(true); setSendNotification(true); setRequestVerification(false); setRequestedType(card.type); }} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white hover:bg-blue-500"><MessageSquare size={14}/>Contact user</button>
            </div>
          </div>
        </article>;
      })}
    </div> : <div className="rounded-2xl border border-slate-700 bg-slate-900 p-10 text-center text-slate-400"><CheckCircle2 className="mx-auto mb-3 text-emerald-400" size={30}/>{status === 'PENDING' ? 'No active verification requests.' : 'No verification records found.'}</div>}
    {compareFiles && <div className="fixed inset-0 z-[125] flex items-center justify-center bg-black/90 p-2 sm:p-4" onMouseDown={e=>{if(e.target===e.currentTarget){compareFiles.forEach(file=>URL.revokeObjectURL(file.url));setCompareFiles(null);}}}>
      <div className="flex h-[96vh] w-full max-w-[1500px] flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-950 shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-slate-700 px-4 py-3"><div><h3 className="text-sm font-bold text-white">KYC comparison — Front + Selfie</h3><p className="text-xs text-slate-400">Both submitted files displayed side by side</p></div><button onClick={()=>{compareFiles.forEach(file=>URL.revokeObjectURL(file.url));setCompareFiles(null);}} className="rounded-lg border border-slate-600 px-3 py-2 text-xs font-bold text-white">Close</button></div>
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-auto p-3 md:grid-cols-2">
          {compareFiles.map((file,index)=><section key={file.url} className="flex min-h-[45vh] min-w-0 flex-col overflow-hidden rounded-xl border border-slate-700 bg-slate-900"><div className="border-b border-slate-700 p-2"><p className="text-xs font-bold text-cyan-200">{index===0?'FRONT DOCUMENT':'KYC SELFIE'}</p><p className="truncate text-xs text-slate-400">{file.name}</p></div><div className="flex min-h-0 flex-1 items-center justify-center overflow-auto p-2">{file.mimeType.startsWith('image/')?<img src={file.url} alt={file.name} className="max-h-full max-w-full object-contain"/>:file.mimeType==='application/pdf'||file.name.toLowerCase().endsWith('.pdf')?<iframe title={file.name} src={file.url} className="h-full min-h-[60vh] w-full bg-white"/>:<p className="text-sm text-slate-300">Preview unavailable for this file type.</p>}</div><a href={file.url} download={file.name} className="m-2 rounded-lg bg-blue-600 px-3 py-2 text-center text-xs font-bold text-white">Download</a></section>)}
        </div>
      </div>
    </div>}
    {previewFile && <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/85 p-2 sm:p-5" onMouseDown={e=>{if(e.target===e.currentTarget){URL.revokeObjectURL(previewFile.url);setPreviewFile(null);}}}>
      <div className="flex h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-950 shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-slate-700 px-4 py-3">
          <div className="min-w-0"><h3 className="truncate text-sm font-bold text-white">{previewFile.name}</h3><p className="text-xs text-slate-400">{previewFile.mimeType}</p></div>
          <div className="flex shrink-0 items-center gap-2">
            <a href={previewFile.url} download={previewFile.name} className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white">Download</a>
            <button onClick={()=>{URL.revokeObjectURL(previewFile.url);setPreviewFile(null);}} className="rounded-lg border border-slate-600 px-3 py-2 text-xs font-bold text-white">Close</button>
          </div>
        </div>
        <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-slate-900 p-2">
          {previewFile.mimeType.startsWith('image/') ? <img src={previewFile.url} alt={previewFile.name} className="max-h-full max-w-full object-contain"/> :
            previewFile.mimeType === 'application/pdf' || previewFile.name.toLowerCase().endsWith('.pdf') ? <iframe title={previewFile.name} src={previewFile.url} className="h-full min-h-[70vh] w-full rounded-lg bg-white"/> :
            <div className="text-center text-sm text-slate-300">Preview is not supported for this file type. Use Download to inspect the file.</div>}
        </div>
      </div>
    </div>}
    {messageCard && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-3" onMouseDown={e=>{if(e.target===e.currentTarget&&!sending)setMessageCard(null);}}>
      <div className="w-full max-w-xl rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl">
        <div className="mb-4 flex items-center gap-3"><img src="https://femospace.space/favicon.ico" alt="FemoSpace" className="h-11 w-11 rounded-full border border-slate-600 bg-white object-contain p-1"/><div><h3 className="font-black text-white">FemoSpace Account Center</h3><p className="text-xs text-slate-400">Official message to {userName(messageCard.user)}</p></div></div>
        <label className="mb-2 block text-xs font-bold text-slate-300">Message</label>
        <textarea value={messageText} onChange={e=>setMessageText(e.target.value)} rows={6} maxLength={5000} placeholder="Type any verification request, explanation, or message for this user…" className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm text-white outline-none focus:border-blue-500"/>
        <p className="mt-1 text-right text-[11px] text-slate-500">{messageText.length}/5000</p>
        <div className="mt-3 rounded-lg border border-slate-700 p-3">
          <label className="flex items-center gap-2 text-sm font-semibold text-slate-200"><input type="checkbox" checked={requestVerification} onChange={e=>setRequestVerification(e.target.checked)} className="accent-blue-500"/> Request / reopen a verification method</label>
          {requestVerification && <div className="mt-3"><label className="mb-1 block text-xs text-slate-400">Verification method to request</label><select value={requestedType} onChange={e=>setRequestedType(e.target.value as 'EMAIL'|'PHONE'|'KYC')} className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2 text-sm text-white"><option value="EMAIL">Email verification</option><option value="PHONE">Phone verification</option><option value="KYC">KYC / identity verification</option></select></div>}
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <label className="flex items-center gap-2 rounded-lg border border-slate-700 p-3 text-sm text-slate-200"><input type="checkbox" checked={sendChat} onChange={e=>setSendChat(e.target.checked)} className="accent-blue-500"/><MessageSquare size={15}/> Send to official chat</label>
          <label className="flex items-center gap-2 rounded-lg border border-slate-700 p-3 text-sm text-slate-200"><input type="checkbox" checked={sendNotification} onChange={e=>setSendNotification(e.target.checked)} className="accent-blue-500"/><Bell size={15}/> Send user notification</label>
        </div>
        {messageError && <p className="mt-3 rounded-lg bg-rose-500/10 p-3 text-sm text-rose-200">{messageError}</p>}
        {messageSuccess && <p className="mt-3 rounded-lg bg-emerald-500/10 p-3 text-sm text-emerald-200">{messageSuccess}</p>}
        <div className="mt-5 flex justify-end gap-2"><button onClick={()=>setMessageCard(null)} disabled={sending} className="rounded-lg border border-slate-600 px-4 py-2 text-sm font-bold text-slate-200">Close</button><button onClick={()=>void sendMessage()} disabled={sending||!messageText.trim()||(!requestVerification&&!sendChat&&!sendNotification)} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"><Send size={15}/>{sending?'Sending…':'Send message'}</button></div>
      </div>
    </div>}
  </div>;
};

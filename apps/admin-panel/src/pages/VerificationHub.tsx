import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, ShieldCheck, Phone, Mail, FileText, Search, CheckCircle2, Clock3, XCircle } from 'lucide-react';
import { API_BASE_URL } from '../config';
import { adminAuthService } from '../services/adminAuth.service';

type VerificationRequest = {
  _id: string;
  verificationType: 'EMAIL' | 'PHONE' | 'KYC';
  status: string;
  reason?: string;
  createdAt?: string;
  userId?: {
    _id?: string; username?: string; email?: string; femoMail?: string; femoId?: number;
    phone?: { countryCode?: string; number?: string };
    profile?: { firstName?: string; lastName?: string };
  } | string;
};

export const VerificationHub: React.FC = () => {
  const [requests, setRequests] = useState<VerificationRequest[]>([]);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<'PENDING'|'ALL'>('PENDING');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const token = adminAuthService.getToken();
      if (!token) throw new Error('Admin session expired. Please sign in again.');
      const response = await fetch(`${API_BASE_URL}/admin/verifications`, { headers: { Authorization: `Bearer ${token}` } });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message || `Could not load verification queue (${response.status})`);
      if (result.source !== 'mongodb' || !Array.isArray(result.requests)) throw new Error('Verification queue returned an invalid database response');
      setRequests(result.requests);
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to load verification requests'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const visible = useMemo(() => requests.filter(item => {
    if (status === 'PENDING' && item.status !== 'PENDING') return false;
    const user = typeof item.userId === 'object' && item.userId ? item.userId : {};
    const name = [user.profile?.firstName, user.profile?.lastName].filter(Boolean).join(' ');
    const haystack = [name, user.username, user.email, user.femoMail, user.femoId, user.phone?.number, item.verificationType, item.status].join(' ').toLowerCase();
    return haystack.includes(query.trim().toLowerCase());
  }), [requests, status, query]);

  const counts = useMemo(() => ({
    pending: requests.filter(x => x.status === 'PENDING').length,
    email: requests.filter(x => x.status === 'PENDING' && x.verificationType === 'EMAIL').length,
    phone: requests.filter(x => x.status === 'PENDING' && x.verificationType === 'PHONE').length,
    kyc: requests.filter(x => x.status === 'PENDING' && x.verificationType === 'KYC').length,
  }), [requests]);

  const userLabel = (item: VerificationRequest) => {
    const user = typeof item.userId === 'object' && item.userId ? item.userId : {};
    return {
      name: [user.profile?.firstName, user.profile?.lastName].filter(Boolean).join(' ') || user.username || 'Unknown user',
      detail: [user.email, user.femoMail, user.femoId ? `Femo ID: ${user.femoId}` : null, user.phone?.number ? `${user.phone.countryCode || ''} ${user.phone.number}` : null].filter(Boolean).join(' · '),
    };
  };

  return <div className="space-y-6 animate-fade-in pb-16">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-2xl font-black text-white">Verification Requests</h2><p className="mt-1 text-sm text-slate-400">Live pending requests from MongoDB. Requests appear here after an admin asks a user to verify.</p></div>
      <button onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white disabled:opacity-50"><RefreshCw size={16}/>Refresh</button>
    </div>
    {notice && <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-200">{notice}</p>}
    {error && <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">{error}</p>}
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {[['Pending',counts.pending,Clock3],['Email',counts.email,Mail],['Phone',counts.phone,Phone],['KYC',counts.kyc,FileText]].map(([label,value,Icon]: any) => <div key={label} className="rounded-2xl border border-white/10 bg-slate-900 p-5"><div className="flex items-center justify-between text-slate-400"><span className="text-xs font-bold uppercase">{label}</span><Icon size={18}/></div><p className="mt-3 text-3xl font-black text-white">{value}</p></div>)}
    </div>
    <div className="flex flex-col gap-3 sm:flex-row">
      <div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={17}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search name, username, email, phone or Femo ID" className="w-full rounded-xl border border-slate-700 bg-slate-900 py-3 pl-10 pr-4 text-sm text-white outline-none focus:border-blue-500"/></div>
      <select value={status} onChange={e=>setStatus(e.target.value as 'PENDING'|'ALL')} className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm text-white"><option value="PENDING">Pending only</option><option value="ALL">All requests</option></select>
    </div>
    {loading ? <p className="rounded-xl bg-slate-900 p-6 text-slate-300">Loading verification requests…</p> : visible.length ? <div className="space-y-3">
      {visible.map(item => {
        const user = userLabel(item);
        const Icon = item.verificationType === 'EMAIL' ? Mail : item.verificationType === 'PHONE' ? Phone : ShieldCheck;
        return <article key={item._id} className="rounded-2xl border border-slate-700/70 bg-slate-900 p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-3"><div className="rounded-xl bg-blue-500/10 p-3 text-blue-300"><Icon size={20}/></div><div className="min-w-0"><h3 className="font-bold text-white">{user.name}</h3><p className="mt-1 break-words text-xs text-slate-400">{user.detail}</p><p className="mt-2 text-xs font-bold text-blue-300">{item.verificationType} VERIFICATION</p></div></div>
            <span className={`rounded-full px-3 py-1 text-xs font-bold ${item.status === 'PENDING' ? 'bg-amber-500/15 text-amber-200' : item.status === 'VERIFIED' ? 'bg-emerald-500/15 text-emerald-200' : 'bg-rose-500/15 text-rose-200'}`}>{item.status}</span>
          </div>
          {item.reason && <p className="mt-3 text-sm text-slate-300">Reason: {item.reason}</p>}
          <p className="mt-3 text-xs text-slate-500">Requested: {item.createdAt ? new Date(item.createdAt).toLocaleString() : 'Date unavailable'}</p>
          {item.status === 'PENDING' && <p className="mt-3 flex items-center gap-2 text-xs text-amber-200"><Clock3 size={14}/> Waiting for the user to complete the verification from their FemoSpace account.</p>}
        </article>;
      })}
    </div> : <div className="rounded-2xl border border-slate-700 bg-slate-900 p-10 text-center text-slate-400"><CheckCircle2 className="mx-auto mb-3 text-emerald-400" size={30}/>{status === 'PENDING' ? 'No pending verification requests.' : 'No verification requests found.'}</div>}
  </div>;
};

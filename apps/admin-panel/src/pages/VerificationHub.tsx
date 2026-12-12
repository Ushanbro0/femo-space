import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, ShieldCheck, Mail, Phone, FileCheck2, AlertTriangle } from 'lucide-react';
import { API_BASE_URL } from '../config';
import { adminAuthService } from '../services/adminAuth.service';

type UserRef = { _id?: string; username?: string; email?: string; femoMail?: string; femoId?: number; phone?: { countryCode?: string; number?: string }; profile?: { firstName?: string; lastName?: string } };
type RequestRow = { _id: string; userId?: UserRef | string; verificationType: 'EMAIL'|'PHONE'|'KYC'; status: string; reason?: string; createdAt?: string };
type KycRow = { _id: string; userId?: UserRef | string; status?: string; level?: number; rejectionReason?: string; updatedAt?: string; documents?: { type: string; status?: string; uploadedAt?: string }[] };
type Payload = { source: string; requests: RequestRow[]; kyc: KycRow[]; generatedAt?: string };
const userLabel = (u?: UserRef|string) => typeof u==='string' ? u : u ? ([u.profile?.firstName,u.profile?.lastName].filter(Boolean).join(' ') || u.username || u.email || u.femoMail || (u.femoId?String(u.femoId):'User')) : 'Unknown user';
const date = (v?:string) => v ? new Date(v).toLocaleString() : '—';
const statusClass = (s:string) => s==='VERIFIED'||s==='APPROVED' ? 'bg-emerald-500/15 text-emerald-300' : s==='REJECTED' ? 'bg-rose-500/15 text-rose-300' : 'bg-amber-500/15 text-amber-200';

export const VerificationHub: React.FC = () => {
  const [tab,setTab] = useState<'EMAIL'|'PHONE'|'KYC'>('EMAIL');
  const [data,setData] = useState<Payload|null>(null);
  const [loading,setLoading] = useState(false);
  const [error,setError] = useState('');
  const load = useCallback(async()=>{
    setLoading(true); setError('');
    try {
      const response=await fetch(`${API_BASE_URL}/admin/verifications`,{headers:{Authorization:`Bearer ${adminAuthService.getToken()||''}`}});
      if(!response.ok) throw new Error(`Verification queue unavailable (${response.status})`);
      const result=await response.json();
      if(result.source!=='mongodb') throw new Error('Unexpected verification data source');
      setData(result);
    } catch(e) { setError(e instanceof Error?e.message:'Unable to load verification records'); setData(null); }
    finally { setLoading(false); }
  },[]);
  useEffect(()=>{void load();},[load]);
  const requests=useMemo(()=>data?.requests.filter(x=>x.verificationType===tab)||[],[data,tab]);
  const kycRows=data?.kyc||[];
  const Icon=tab==='EMAIL'?Mail:tab==='PHONE'?Phone:FileCheck2;
  return <div className="min-w-0 space-y-5 animate-fade-in">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-2xl font-black text-white">Verification</h2><p className="mt-1 text-sm text-slate-400">Live verification requests and KYC records from MongoDB.</p></div>
      <button onClick={()=>void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white disabled:opacity-50"><RefreshCw size={16} className={loading?'animate-spin':''}/>Refresh</button>
    </div>
    <div className="grid grid-cols-3 gap-2">
      {(['EMAIL','PHONE','KYC'] as const).map(type=>{const I=type==='EMAIL'?Mail:type==='PHONE'?Phone:FileCheck2;return <button key={type} onClick={()=>setTab(type)} className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-xs font-black sm:text-sm ${tab===type?'border-blue-400 bg-blue-600 text-white':'border-slate-700 bg-slate-900 text-slate-400'}`}><I size={16}/>{type}</button>;})}
    </div>
    {loading&&<p className="rounded-xl bg-slate-900 p-5 text-slate-300">Loading real verification records…</p>}
    {error&&<p className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-amber-200">{error}</p>}
    {!loading&&!error&&data&&tab!=='KYC'&&<section className="space-y-3">
      <div className="rounded-xl border border-slate-700 bg-slate-900 p-4 text-sm text-slate-300">{requests.length} {tab.toLowerCase()} verification request(s)</div>
      {requests.length===0?<p className="rounded-xl bg-slate-900 p-8 text-center text-slate-400">No {tab.toLowerCase()} verification requests.</p>:requests.map(row=>{const u=typeof row.userId==='object'?row.userId:undefined;return <article key={row._id} className="rounded-xl border border-slate-700 bg-slate-900 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><p className="break-words font-bold text-white">{userLabel(row.userId)}</p><p className="mt-1 break-all text-xs text-slate-400">{tab==='EMAIL'?(u?.email||'Email not returned'):u?.phone?(`${u.phone.countryCode||''} ${u.phone.number||''}`):'Phone not returned'}</p><p className="mt-1 text-xs text-slate-500">Requested: {date(row.createdAt)}</p></div><span className={`rounded-full px-3 py-1 text-xs font-bold ${statusClass(row.status)}`}>{row.status}</span></div>
        {row.reason&&<p className="mt-2 text-sm text-slate-300">Reason: {row.reason}</p>}
      </article>;})}
    </section>}
    {!loading&&!error&&data&&tab==='KYC'&&<section className="space-y-3">
      <div className="rounded-xl border border-slate-700 bg-slate-900 p-4 text-sm text-slate-300">{kycRows.length} KYC profile(s) · {requests.length} KYC request(s)</div>
      {kycRows.length===0?<p className="rounded-xl bg-slate-900 p-8 text-center text-slate-400">No KYC profiles recorded.</p>:kycRows.map(row=><article key={row._id} className="rounded-xl border border-slate-700 bg-slate-900 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-bold text-white">{userLabel(row.userId)}</p><p className="mt-1 text-xs text-slate-400">Level: {row.level??'—'} · Updated: {date(row.updatedAt)}</p></div><span className={`rounded-full px-3 py-1 text-xs font-bold ${statusClass(row.status||'PENDING')}`}>{row.status||'PENDING'}</span></div>
        {row.rejectionReason&&<p className="mt-2 text-sm text-rose-300">Review note: {row.rejectionReason}</p>}
        <div className="mt-3 space-y-2"><p className="text-xs font-bold uppercase tracking-wider text-slate-400">Submitted documents</p>{row.documents?.length?row.documents.map((doc,i)=><div key={i} className="flex flex-wrap justify-between gap-2 rounded-lg bg-slate-950 p-3 text-xs"><span className="text-slate-200">{doc.type.replace(/_/g,' ')}</span><span className="text-slate-400">{doc.status||'PENDING'} · {date(doc.uploadedAt)}</span></div>):<p className="text-xs text-slate-500">No document records uploaded.</p>}</div>
      </article>)}
      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100"><div className="mb-1 flex items-center gap-2 font-bold"><AlertTriangle size={16}/> Secure KYC intake is not enabled</div>Document upload, private encrypted storage, selfie liveness/face matching and KYC approval are currently disabled in the backend. Do not mark a user verified until these controls and a trusted review process are configured. Existing document records are metadata only; this screen does not expose private files.</div>
    </section>}
    <p className="text-xs text-slate-600">Data source: production MongoDB API · no demo records or fabricated verification states.</p>
  </div>;
};

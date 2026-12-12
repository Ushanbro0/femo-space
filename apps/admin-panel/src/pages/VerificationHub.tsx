import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, Mail, Phone, FileCheck2, Eye, CheckCircle2, XCircle, RotateCcw } from 'lucide-react';
import { API_BASE_URL } from '../config';
import { adminAuthService } from '../services/adminAuth.service';

type UserRef = { _id?: string; username?: string; email?: string; femoMail?: string; femoId?: number; phone?: { countryCode?: string; number?: string }; profile?: { firstName?: string; lastName?: string } };
type RequestRow = { _id: string; userId?: UserRef | string; verificationType: 'EMAIL'|'PHONE'|'KYC'; status: string; reason?: string; requestedDocuments?: string[]; createdAt?: string };
type KycDoc = { _id: string; type: string; status?: string; uploadedAt?: string; originalName?: string; mimeType?: string };
type KycRow = { _id: string; userId?: UserRef | string; status?: string; level?: number; rejectionReason?: string; updatedAt?: string; documents?: KycDoc[] };
type Payload = { source: string; requests: RequestRow[]; kyc: KycRow[]; generatedAt?: string };
const userLabel = (u?: UserRef|string) => typeof u==='string' ? u : u ? ([u.profile?.firstName,u.profile?.lastName].filter(Boolean).join(' ') || u.username || u.email || u.femoMail || (u.femoId?String(u.femoId):'User')) : 'Unknown user';
const userIdOf = (u?: UserRef|string) => typeof u==='string' ? u : u?._id || '';
const date = (v?:string) => v ? new Date(v).toLocaleString() : '—';
const statusClass = (s:string) => s==='VERIFIED'||s==='APPROVED' ? 'bg-emerald-500/15 text-emerald-300' : s==='REJECTED' ? 'bg-rose-500/15 text-rose-300' : 'bg-amber-500/15 text-amber-200';
const authHeaders = () => ({ Authorization:`Bearer ${adminAuthService.getToken()||''}` });
const ADDITIONAL = ['TAX_FORM','BANK_STATEMENT','UTILITY_BILL'];

export const VerificationHub: React.FC = () => {
  const [tab,setTab] = useState<'EMAIL'|'PHONE'|'KYC'>('EMAIL');
  const [data,setData] = useState<Payload|null>(null);
  const [loading,setLoading] = useState(false);
  const [error,setError] = useState('');
  const [action,setAction] = useState<Record<string,string>>({});
  const [selectedDocs,setSelectedDocs] = useState<Record<string,string[]>>({});
  const [reasons,setReasons] = useState<Record<string,string>>({});
  const load = useCallback(async()=>{
    setLoading(true); setError('');
    try {
      const response=await fetch(`${API_BASE_URL}/admin/verifications`,{headers:authHeaders()});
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
  const openDocument=async(doc:KycDoc)=>{
    setAction(prev=>({...prev,[doc._id]:'Opening secure document…'}));
    try {
      const response=await fetch(`${API_BASE_URL}/kyc/admin/document/${doc._id}`,{headers:authHeaders()});
      if(!response.ok) throw new Error(`Document unavailable (${response.status})`);
      const blob=await response.blob(); const url=URL.createObjectURL(blob);
      const link=document.createElement('a'); link.href=url; link.target='_blank'; link.rel='noopener'; link.click();
      window.setTimeout(()=>URL.revokeObjectURL(url),60000);
      setAction(prev=>({...prev,[doc._id]:'Opened securely'}));
    } catch(e) {setAction(prev=>({...prev,[doc._id]:e instanceof Error?e.message:'Unable to open document'}));}
  };
  const review=async(row:KycRow,status:'APPROVED'|'REJECTED'|'REQUIRES_RESUBMISSION')=>{
    const id=userIdOf(row.userId); if(!id)return;
    const reason=reasons[id+':review']||'';
    if(status!=='APPROVED'&&!reason.trim()){setAction(prev=>({...prev,[id]:'Enter a reason before rejecting or requesting resubmission'}));return;}
    setAction(prev=>({...prev,[id]:'Saving review…'}));
    try{
      const response=await fetch(`${API_BASE_URL}/kyc/admin/review/${id}`,{method:'PUT',headers:{...authHeaders(),'Content-Type':'application/json'},body:JSON.stringify({status,reason})});
      const result=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(result.message||'Review failed');
      setAction(prev=>({...prev,[id]:`Saved: ${status}`})); await load();
    }catch(e){setAction(prev=>({...prev,[id]:e instanceof Error?e.message:'Review failed'}));}
  };
  const requestAdditional=async(row:KycRow)=>{
    const id=userIdOf(row.userId); const documentTypes=selectedDocs[id]||[]; const reason=(reasons[id+':additional']||'').trim();
    if(!id||!documentTypes.length||!reason){setAction(prev=>({...prev,[id||row._id]:'Select at least one document and enter a reason'}));return;}
    setAction(prev=>({...prev,[id]:'Sending additional-document request…'}));
    try{
      const response=await fetch(`${API_BASE_URL}/admin/users/${id}/kyc/additional-documents`,{method:'POST',headers:{...authHeaders(),'Content-Type':'application/json'},body:JSON.stringify({documentTypes,reason})});
      const result=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(result.message||'Request failed');
      setAction(prev=>({...prev,[id]:'Additional-document request sent'})); await load();
    }catch(e){setAction(prev=>({...prev,[id]:e instanceof Error?e.message:'Request failed'}));}
  };
  return <div className="min-w-0 space-y-5 animate-fade-in">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-2xl font-black text-white">Verification</h2><p className="mt-1 text-sm text-slate-400">Email, phone and KYC records from production MongoDB.</p></div><button onClick={()=>void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white disabled:opacity-50"><RefreshCw size={16} className={loading?'animate-spin':''}/>Refresh</button></div>
    <div className="grid grid-cols-3 gap-2">{(['EMAIL','PHONE','KYC'] as const).map(type=>{const I=type==='EMAIL'?Mail:type==='PHONE'?Phone:FileCheck2;return <button key={type} onClick={()=>setTab(type)} className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-xs font-black sm:text-sm ${tab===type?'border-blue-400 bg-blue-600 text-white':'border-slate-700 bg-slate-900 text-slate-400'}`}><I size={16}/>{type}</button>;})}</div>
    {loading&&<p className="rounded-xl bg-slate-900 p-5 text-slate-300">Loading production records…</p>}
    {error&&<p className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-amber-200">{error}</p>}
    {!loading&&!error&&data&&tab!=='KYC'&&<section className="space-y-3"><div className="rounded-xl border border-slate-700 bg-slate-900 p-4 text-sm text-slate-300">{requests.length} {tab.toLowerCase()} request(s)</div>
      {requests.length===0?<p className="rounded-xl bg-slate-900 p-8 text-center text-slate-400">No {tab.toLowerCase()} requests.</p>:requests.map(row=>{const u=typeof row.userId==='object'?row.userId:undefined;return <article key={row._id} className="rounded-xl border border-slate-700 bg-slate-900 p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><p className="break-words font-bold text-white">{userLabel(row.userId)}</p><p className="mt-1 break-all text-xs text-slate-400">{tab==='EMAIL'?(u?.email||'Email not returned'):u?.phone?(`${u.phone.countryCode||''} ${u.phone.number||''}`):'Phone not returned'}</p><p className="mt-1 text-xs text-slate-500">Requested: {date(row.createdAt)}</p></div><span className={`rounded-full px-3 py-1 text-xs font-bold ${statusClass(row.status)}`}>{row.status}</span></div>{row.reason&&<p className="mt-2 text-sm text-slate-300">Reason: {row.reason}</p>}</article>;})}
    </section>}
    {!loading&&!error&&data&&tab==='KYC'&&<section className="space-y-3"><div className="rounded-xl border border-slate-700 bg-slate-900 p-4 text-sm text-slate-300">{kycRows.length} KYC profile(s) · {requests.length} KYC request(s)</div>
      {kycRows.length===0?<p className="rounded-xl bg-slate-900 p-8 text-center text-slate-400">No KYC profiles recorded.</p>:kycRows.map(row=>{const id=userIdOf(row.userId);return <article key={row._id} className="space-y-4 rounded-xl border border-slate-700 bg-slate-900 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-bold text-white">{userLabel(row.userId)}</p><p className="mt-1 text-xs text-slate-400">Level: {row.level??'—'} · Updated: {date(row.updatedAt)}</p></div><span className={`rounded-full px-3 py-1 text-xs font-bold ${statusClass(row.status||'PENDING')}`}>{row.status||'PENDING'}</span></div>
        {row.rejectionReason&&<p className="text-sm text-rose-300">Review note: {row.rejectionReason}</p>}
        <div className="space-y-2"><p className="text-xs font-bold uppercase tracking-wider text-slate-400">Identity documents and selfie</p>{row.documents?.length?row.documents.map(doc=><div key={doc._id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-950 p-3"><div><p className="text-xs font-bold text-slate-200">{doc.type.replace(/_/g,' ')}</p><p className="text-[11px] text-slate-500">{doc.status||'PENDING'} · {date(doc.uploadedAt)} · {doc.originalName||'file'}</p></div><button onClick={()=>void openDocument(doc)} className="inline-flex items-center gap-1 rounded-lg bg-blue-600/20 px-3 py-2 text-xs font-bold text-blue-200"><Eye size={14}/>View</button><span className="text-[10px] text-slate-500">{action[doc._id]||''}</span></div>):<p className="text-xs text-slate-500">No documents uploaded yet.</p>}</div>
        <div className="space-y-2 rounded-xl border border-white/5 bg-slate-950/60 p-3"><p className="text-xs font-bold uppercase tracking-wider text-slate-300">Request additional documents</p><div className="flex flex-wrap gap-3">{ADDITIONAL.map(type=><label key={type} className="flex items-center gap-2 text-xs text-slate-300"><input type="checkbox" checked={(selectedDocs[id]||[]).includes(type)} onChange={e=>setSelectedDocs(prev=>({...prev,[id]:e.target.checked?[...(prev[id]||[]),type]:(prev[id]||[]).filter(x=>x!==type)}))}/>{type.replace(/_/g,' ')}</label>)}</div><textarea value={reasons[id+':additional']||''} onChange={e=>setReasons(prev=>({...prev,[id+':additional']:e.target.value}))} placeholder="Reason for requesting these documents" className="w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-sm text-white outline-none focus:border-blue-500"/><button onClick={()=>void requestAdditional(row)} className="rounded-lg bg-indigo-600 px-3 py-2 text-xs font-bold text-white">Request selected documents</button></div>
        <div className="space-y-2"><label className="block text-xs font-bold uppercase tracking-wider text-slate-400">Review reason (required for rejection/resubmission)</label><textarea value={reasons[id+':review']||''} onChange={e=>setReasons(prev=>({...prev,[id+':review']:e.target.value}))} className="w-full rounded-lg border border-slate-700 bg-slate-950 p-3 text-sm text-white outline-none focus:border-blue-500" placeholder="Enter review reason or notes"/></div>
        <div className="flex flex-wrap gap-2"><button onClick={()=>void review(row,'APPROVED')} className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white"><CheckCircle2 size={14}/>Approve KYC</button><button onClick={()=>void review(row,'REJECTED')} className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-2 text-xs font-bold text-white"><XCircle size={14}/>Reject</button><button onClick={()=>void review(row,'REQUIRES_RESUBMISSION')} className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-3 py-2 text-xs font-bold text-white"><RotateCcw size={14}/>Request resubmission</button></div>
        {action[id]&&<p className="break-words text-xs text-slate-300">{action[id]}</p>}
      </article>;})}
      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100">Approval is manual: the admin must inspect a complete identity document and selfie. The system does not claim automated face matching, liveness detection or AML screening.</div>
    </section>}
    <p className="text-xs text-slate-600">Production MongoDB data · private documents are decrypted only through the authenticated admin document endpoint.</p>
  </div>;
};

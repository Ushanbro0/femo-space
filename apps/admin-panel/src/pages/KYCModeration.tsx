import React, { useEffect, useState } from 'react';
import { RefreshCw, ShieldCheck } from 'lucide-react';
import { API_BASE_URL } from '../config';
import { adminAuthService } from '../services/adminAuth.service';

type KycRecord = { _id?: string; userId?: any; status?: string; level?: string; riskScore?: number; createdAt?: string; updatedAt?: string; extractedData?: { fullName?: string; country?: string; dob?: string } };
export const KYCModeration: React.FC = () => {
  const [items,setItems]=useState<KycRecord[]>([]); const [loading,setLoading]=useState(false); const [error,setError]=useState('');
  const load=async()=>{setLoading(true);setError('');try{const response=await fetch(`${API_BASE_URL}/kyc/admin/pending`,{headers:{Authorization:`Bearer ${adminAuthService.getToken()||''}`}});if(!response.ok)throw new Error(`KYC queue unavailable (${response.status})`);const result=await response.json();setItems(Array.isArray(result)?result:Array.isArray(result.items)?result.items:[]);}catch(e){setItems([]);setError(e instanceof Error?e.message:'Unable to load KYC queue');}finally{setLoading(false);}};
  useEffect(()=>{void load();},[]);
  return <div className="space-y-6 animate-fade-in">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-2xl font-black text-white">KYC review queue</h2><p className="mt-1 text-sm text-slate-400">Pending records from the production KYC collection.</p></div><button onClick={()=>void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white disabled:opacity-50"><RefreshCw size={16} className={loading?'animate-spin':''}/>Refresh</button></div>
    {loading&&<p className="rounded-xl bg-slate-900 p-5 text-slate-300">Loading real KYC records…</p>}
    {error&&<p className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-5 text-amber-200">{error}</p>}
    {!loading&&!error&&<div className="overflow-hidden rounded-2xl border border-slate-700/50 bg-slate-900/70"><div className="border-b border-slate-700/50 p-4 text-sm font-bold text-slate-300">{items.length} pending record(s) returned by backend</div>{items.length===0?<p className="p-8 text-center text-slate-400">No pending KYC records returned.</p>:<div className="divide-y divide-slate-800">{items.map((item,index)=><div key={item._id||index} className="flex flex-wrap items-center justify-between gap-4 p-5"><div><p className="font-bold text-white">{item.extractedData?.fullName||item.userId?.username||item.userId?.email||String(item.userId?._id||item.userId||'Unknown user')}</p><p className="mt-1 text-xs text-slate-400">Level: {item.level||'—'} · Country: {item.extractedData?.country||'—'} · Status: {item.status||'pending'}</p><p className="mt-1 text-xs text-slate-500">Updated: {item.updatedAt?new Date(item.updatedAt).toLocaleString():'—'}</p></div><span className="rounded-full border border-amber-500/20 bg-amber-500/10 px-3 py-1 text-xs font-bold text-amber-300"><ShieldCheck size={13} className="mr-1 inline"/>Awaiting review</span></div>)}</div>}</div>}
    <p className="text-xs text-slate-500">Document intake, face/liveness checks and approval are disabled by the backend until secure document storage and trusted verification providers are configured. No fake approval controls are shown.</p>
  </div>;
};

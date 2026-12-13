import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, CheckCircle, XCircle, ExternalLink, Clock3 } from 'lucide-react';
import { API_BASE_URL } from '../config';
import { adminAuthService } from '../services/adminAuth.service';

type Purchase = {
  _id: string; amount: number; paymentMethod: string; status: string;
  transactionId?: string; proofUrl?: string; durationMonths: number; createdAt?: string;
  userId?: { femoId?: number; username?: string; femoMail?: string; email?: string; profile?: { firstName?: string; lastName?: string } };
};

export const VipPurchases: React.FC = () => {
  const [items,setItems] = useState<Purchase[]>([]);
  const [loading,setLoading] = useState(false);
  const [busy,setBusy] = useState('');
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const response = await fetch(API_BASE_URL + '/vip/admin/pending', { headers: { Authorization: 'Bearer ' + (adminAuthService.getToken() || '') } });
      const result = await response.json().catch(()=>({}));
      if(!response.ok) throw new Error(result.message || 'Unable to load pending VIP purchases');
      setItems(Array.isArray(result.data) ? result.data : []);
    } catch(e) { setError(e instanceof Error ? e.message : 'Request failed'); }
    finally { setLoading(false); }
  },[]);
  useEffect(()=>{ void load(); },[load]);
  const review = async (id:string, action:'approve'|'reject') => {
    const reason = action==='reject' ? window.prompt('Reason for rejecting this payment proof?') : '';
    if(action==='reject' && reason===null) return;
    setBusy(id); setError(''); setNotice('');
    try {
      const response = await fetch(API_BASE_URL + '/vip/admin/' + id + '/' + action, {
        method:'POST', headers:{ Authorization:'Bearer '+(adminAuthService.getToken()||''), 'Content-Type':'application/json' },
        body: JSON.stringify(action==='reject' ? {reason} : {}),
      });
      const result=await response.json().catch(()=>({}));
      if(!response.ok) throw new Error(result.message || 'Review failed');
      setNotice(action==='approve' ? 'Payment approved. VIP has been activated.' : 'Payment proof rejected.');
      await load();
    } catch(e) { setError(e instanceof Error?e.message:'Review failed'); }
    finally { setBusy(''); }
  };
  return <div className="space-y-5 min-w-0">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="text-2xl font-black text-white">VIP Payment Reviews</h1><p className="mt-1 text-sm text-slate-400">Review user-submitted payment proofs. VIP activates only after approval or verified Stripe payment.</p></div>
      <button onClick={()=>void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white disabled:opacity-50"><RefreshCw size={16}/>Refresh</button>
    </div>
    {error&&<p className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200">{error}</p>}
    {notice&&<p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-200">{notice}</p>}
    {loading&&<p className="rounded-xl bg-slate-900 p-5 text-slate-300">Loading pending purchases…</p>}
    {!loading&&items.length===0&&!error&&<div className="rounded-2xl border border-slate-700 bg-slate-900 p-8 text-center text-slate-400"><Clock3 className="mx-auto mb-3" size={28}/>No pending VIP payments.</div>}
    <div className="space-y-3">{items.map(p=>{
      const u=p.userId||{};
      return <article key={p._id} className="min-w-0 rounded-2xl border border-slate-700 bg-slate-900 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0"><p className="break-words font-bold text-white">{[u.profile?.firstName,u.profile?.lastName].filter(Boolean).join(' ')||u.username||'User'}</p><p className="break-all text-xs text-slate-400">@{u.username||'unknown'} · Femo ID: {u.femoId??'—'}</p><p className="break-all text-xs text-slate-500">{u.femoMail||u.email||''}</p></div>
          <div className="text-right"><p className="text-xl font-black text-emerald-300">${p.amount.toFixed(2)}</p><p className="text-xs text-slate-400">{p.durationMonths} months · {p.paymentMethod}</p></div>
        </div>
        <div className="mt-4 grid gap-2 text-xs text-slate-300 sm:grid-cols-2"><p className="break-all">Transaction: {p.transactionId||'Not provided'}</p><p>Submitted: {p.createdAt?new Date(p.createdAt).toLocaleString():'—'}</p></div>
        {p.proofUrl&&<a href={p.proofUrl} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-2 break-all text-sm font-semibold text-blue-300 underline">Open payment proof <ExternalLink size={14}/></a>}
        <div className="mt-5 flex flex-wrap gap-2"><button disabled={!!busy} onClick={()=>void review(p._id,'approve')} className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"><CheckCircle size={16}/>{busy===p._id?'Processing…':'Approve & activate VIP'}</button><button disabled={!!busy} onClick={()=>void review(p._id,'reject')} className="inline-flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-sm font-bold text-rose-200 disabled:opacity-50"><XCircle size={16}/>Reject proof</button></div>
      </article>;
    })}</div>
  </div>;
};

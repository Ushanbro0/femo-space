import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { RefreshCw, CheckCircle, XCircle, Clock3, Search, CreditCard, ArrowLeft, ExternalLink, X, UserRound, ShieldCheck, ShieldX } from 'lucide-react';
import { API_BASE_URL } from '../config';
import { adminAuthService } from '../services/adminAuth.service';
import { PaymentProofPreview } from '../components/PaymentProofPreview';
import { PaymentUrlPreview } from '../components/PaymentUrlPreview';

type Purchase = {
  _id: string; amount: number; paymentMethod: string; status: string; isIntroOffer?: boolean;
  reviewedByName?: string; reviewedByPosition?: string; reviewedByRole?: string;
  transactionId?: string; proofUrl?: string; paymentUrl?: string; proofFileUrl?: string; durationMonths: number;
  createdAt?: string; updatedAt?: string; approvedAt?: string; rejectedAt?: string;
  expiresAt?: string; reviewReason?: string; reviewedById?: string;
  userId?: { _id?: string; femoId?: number; username?: string; femoMail?: string; email?: string;
    phone?: { countryCode?: string; number?: string };
    profile?: { firstName?: string; lastName?: string; avatarUrl?: string } };
};
type ReviewAction = { purchase: Purchase; action: 'approve'|'reject' } | null;
const dateTime = (value?: string) => value ? new Date(value).toLocaleString() : 'Not recorded';
const fullName = (u?: Purchase['userId']) => [u?.profile?.firstName,u?.profile?.lastName].filter(Boolean).join(' ') || u?.username || 'FemoSpace user';

export const VipPurchases: React.FC = () => {
  const navigate = useNavigate();
  const [items,setItems] = useState<Purchase[]>([]);
  const [loading,setLoading] = useState(false);
  const [busy,setBusy] = useState('');
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const [query,setQuery] = useState('');
  const [status,setStatus] = useState<'pending'|'approved'|'rejected'|'all'>('pending');
  const [action,setAction] = useState<ReviewAction>(null);
  const [reason,setReason] = useState('');
  const [proof,setProof] = useState<Purchase|null>(null);
  const [urlPreview,setUrlPreview] = useState<{url:string;title:string}|null>(null);

  const load = useCallback(async (q=query, s=status) => {
    setLoading(true); setError('');
    try {
      const params = new URLSearchParams({ status:s, q });
      const response = await fetch(API_BASE_URL + '/vip/admin/reviews?' + params.toString(), {
        headers: { Authorization: 'Bearer ' + (adminAuthService.getToken() || '') },
      });
      const result = await response.json().catch(()=>({}));
      if(!response.ok) throw new Error(result.message || 'Unable to load VIP payment reviews');
      setItems(Array.isArray(result.data) ? result.data : []);
    } catch(e) { setError(e instanceof Error ? e.message : 'Request failed'); }
    finally { setLoading(false); }
  },[query,status]);

  useEffect(()=>{ const timer=window.setTimeout(()=>{void load(query,status);},250); return ()=>window.clearTimeout(timer); },[query,status,load]);

  const review = async () => {
    if(!action) return;
    const {purchase,action:decision}=action;
    if(decision==='reject'&&!reason.trim()){setError('Please enter a rejection reason.');return;}
    setBusy(purchase._id); setError(''); setNotice('');
    try {
      const response=await fetch(API_BASE_URL+'/vip/admin/'+purchase._id+'/'+decision,{
        method:'POST',
        headers:{Authorization:'Bearer '+(adminAuthService.getToken()||''),'Content-Type':'application/json'},
        body:JSON.stringify(decision==='reject'?{reason:reason.trim()}:{}),
      });
      const result=await response.json().catch(()=>({}));
      if(!response.ok) throw new Error(result.message||'VIP payment review failed');
      setNotice(decision==='approve'?'Payment approved. VIP is active and the user has been notified.':'Payment rejected and the user has been notified.');
      setAction(null); setReason('');
      await load(query,status);
    } catch(e) { setError(e instanceof Error?e.message:'Review failed'); }
    finally { setBusy(''); }
  };

  const tabs:[typeof status,string,number][]=[
    ['pending','Pending',items.filter(p=>p.status==='pending').length],
    ['approved','Approved',items.filter(p=>p.status==='completed').length],
    ['rejected','Rejected',items.filter(p=>p.status==='failed').length],
    ['all','All reviews',items.length],
  ];

  return <div className="min-w-0 space-y-5">
    <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
      <div className="min-w-0"><div className="flex items-center gap-2"><span className="rounded-xl bg-blue-500/15 p-2 text-blue-300"><CreditCard size={22}/></span><h1 className="text-2xl font-black text-white sm:text-3xl">VIP Payment Reviews</h1></div><p className="mt-2 text-sm text-slate-400">Review, approve and reject VIP payments. Manage VIP and Creator badges for Pages, Groups and Channels in Creator Economy.</p></div>
      <div className="flex flex-wrap gap-2">
        <button onClick={()=>navigate('/payments')} className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm font-bold text-slate-200 hover:border-blue-500"><ArrowLeft size={16}/>Main Payments</button><button onClick={()=>navigate('/creators')} className="inline-flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm font-bold text-amber-200 hover:border-amber-400"><ShieldCheck size={16}/>Creator Economy Badges</button>
        <button onClick={()=>void load(query,status)} disabled={loading} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white disabled:opacity-50"><RefreshCw size={16} className={loading?'animate-spin':''}/>Refresh</button>
      </div>
    </div>

    <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-3 sm:p-4">
      <label className="relative block">
        <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={18}/>
        <input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search username, Femo ID, FemoMail, email, phone, profile name, payment ID or payment date…" className="w-full rounded-xl border border-slate-700 bg-slate-950 py-3 pl-10 pr-4 text-sm text-white outline-none placeholder:text-slate-500 focus:border-blue-500"/>
      </label>
      <div className="mt-3 flex flex-wrap gap-2">
        {tabs.map(([key,label])=><button key={key} onClick={()=>setStatus(key)} className={`rounded-xl px-4 py-2.5 text-sm font-bold transition ${status===key?'bg-blue-600 text-white shadow-lg shadow-blue-950/40':'border border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-500'}`}>{label}</button>)}
      </div>
      <p className="mt-3 text-xs text-slate-500">{loading?'Searching payment records…':`${items.length} record(s) · Search updates automatically as you type`}</p>
    </div>

    {error&&<p className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200">{error}</p>}
    {notice&&<p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-200">{notice}</p>}
    {!loading&&items.length===0&&!error&&<div className="rounded-2xl border border-slate-800 bg-slate-900 p-9 text-center text-slate-400"><Clock3 className="mx-auto mb-3 text-slate-500" size={30}/><p className="font-semibold text-slate-200">No {status==='all'?'VIP payment':status+' VIP payment'} records found.</p><p className="mt-1 text-xs">Try another search term or review category.</p></div>}

    <div className="space-y-4">
      {items.map(p=>{
        const u=p.userId||{};
        const isPending=p.status==='pending';
        const isApproved=p.status==='completed';
        return <article key={p._id} className="min-w-0 overflow-hidden rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900 to-slate-950 shadow-xl">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 p-4 sm:p-5">
            <button onClick={()=>u._id&&navigate('/users?q='+encodeURIComponent(u.username||String(u.femoId||'')))} className="flex min-w-0 items-center gap-3 text-left group" disabled={!u._id}>
              {u.profile?.avatarUrl?<img src={u.profile.avatarUrl} alt="" className="h-12 w-12 shrink-0 rounded-full border border-slate-700 object-cover"/>:<span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-blue-500/15 text-blue-200"><UserRound size={22}/></span>}
              <span className="min-w-0"><span className="block break-words font-bold text-white group-hover:text-blue-300">{fullName(u)}</span><span className="mt-0.5 block break-all text-xs text-slate-400">@{u.username||'unknown'} · Femo ID: {u.femoId??'—'}</span><span className="block break-all text-xs text-slate-500">{u.femoMail||'No FemoMail'} · {u.email||'No email'}</span></span>
            </button>
            <div className="ml-auto text-right"><p className="text-2xl font-black text-emerald-300">${Number(p.amount||0).toFixed(2)}</p><p className="text-xs text-slate-400">{p.durationMonths} month{p.durationMonths===1?'':'s'}{p.isIntroOffer?' · First-purchase offer':''} · {p.paymentMethod}</p><span className={`mt-2 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${isApproved?'bg-emerald-500/15 text-emerald-300':isPending?'bg-amber-500/15 text-amber-200':'bg-rose-500/15 text-rose-200'}`}>{isApproved?<ShieldCheck size={13}/>:isPending?<Clock3 size={13}/>:<ShieldX size={13}/>} {isApproved?'Approved':isPending?'Pending':'Rejected'}</span></div>
          </div>
          <div className="grid gap-3 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-3">
            <div className="rounded-xl bg-slate-950/80 p-3"><p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Payment ID / Transaction</p><p className="mt-1 break-all text-sm text-slate-200">{p.transactionId||p._id}</p></div>
            <div className="rounded-xl bg-slate-950/80 p-3"><p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Payment submitted</p><p className="mt-1 text-sm text-slate-200">{dateTime(p.createdAt)}</p></div>
            <div className="rounded-xl bg-slate-950/80 p-3"><p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Phone</p><p className="mt-1 break-all text-sm text-slate-200">{[u.phone?.countryCode,u.phone?.number].filter(Boolean).join(' ')||'Not provided'}</p></div>
            {p.approvedAt&&<div className="rounded-xl bg-emerald-950/30 p-3"><p className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">Approved at</p><p className="mt-1 text-sm text-emerald-100">{dateTime(p.approvedAt)}</p></div>}
            {(isApproved||p.status==='failed')&&<div className="rounded-xl border border-blue-500/20 bg-blue-950/30 p-3"><p className="text-[11px] font-bold uppercase tracking-wider text-blue-300">Reviewed by admin</p><p className="mt-1 break-words text-sm font-bold text-white">{p.reviewedByName||'Reviewer details unavailable'}</p><p className="mt-1 break-words text-xs text-blue-200">{p.reviewedByPosition||p.reviewedByRole||'Admin position not recorded'}</p></div>}
            {p.rejectedAt&&<div className="rounded-xl bg-rose-950/30 p-3"><p className="text-[11px] font-bold uppercase tracking-wider text-rose-400">Rejected at</p><p className="mt-1 text-sm text-rose-100">{dateTime(p.rejectedAt)}</p><p className="mt-1 break-words text-xs text-rose-200">Reason: {p.reviewReason||'Not provided'}</p></div>}
            {p.expiresAt&&<div className="rounded-xl bg-blue-950/30 p-3"><p className="text-[11px] font-bold uppercase tracking-wider text-blue-400">VIP expiry</p><p className="mt-1 text-sm text-blue-100">{dateTime(p.expiresAt)}</p></div>}
          </div>
          {(p.paymentUrl||(p.proofUrl&&!p.proofUrl.includes('/upload/payment-proof/')?p.proofUrl:'' )||p.proofFileUrl)&&<div className="px-4 pb-2 sm:px-5">{(p.paymentUrl||(p.proofUrl&&!p.proofUrl.includes('/upload/payment-proof/')?p.proofUrl:''))&&<button type="button" onClick={()=>setUrlPreview({url:p.paymentUrl||(p.proofUrl&&!p.proofUrl.includes('/upload/payment-proof/')?p.proofUrl:''),title:'User-submitted VIP payment URL'})} className="mr-3 inline-flex items-center gap-2 rounded-lg border border-blue-500/30 bg-blue-500/10 px-3 py-2 text-sm font-semibold text-blue-200"><ExternalLink size={14}/>Open payment URL</button>}{(p.proofFileUrl||(p.proofUrl?.includes('/upload/payment-proof/')?p.proofUrl:''))&&<button onClick={()=>setProof({...p,proofFileUrl:p.proofFileUrl||(p.proofUrl?.includes('/upload/payment-proof/')?p.proofUrl:'')})} className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm font-semibold text-emerald-200"><ExternalLink size={14}/>Preview uploaded receipt</button>}</div>}
          {<div className="flex flex-wrap gap-2 p-4 pt-3 sm:px-5 sm:pb-5"><button disabled={!!busy} onClick={()=>{setAction({purchase:p,action:'approve'});setReason('');setError('');}} className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white hover:bg-emerald-500 disabled:opacity-50"><CheckCircle size={16}/>{busy===p._id?'Processing…':isApproved?'Re-approve & activate VIP':'Approve & activate VIP'}</button><button disabled={!!busy} onClick={()=>{setAction({purchase:p,action:'reject'});setReason('');setError('');}} className="inline-flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm font-bold text-rose-200 hover:bg-rose-500/20 disabled:opacity-50"><XCircle size={16}/>{p.status==='failed'?'Confirm rejection again':'Reject payment'}</button></div>}
        </article>;
      })}
    </div>

    {action&&<div className="fixed inset-0 z-[160] flex items-center justify-center overflow-y-auto bg-black/80 p-3 backdrop-blur-sm">
      <div className="my-auto w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-950 p-5 shadow-2xl sm:p-6">
        <div className="flex items-start justify-between gap-3"><div><h2 className="text-xl font-black text-white">{action.action==='approve'?'Approve VIP payment?':'Reject VIP payment?'}</h2><p className="mt-1 text-sm text-slate-400">{fullName(action.purchase.userId)} · ${Number(action.purchase.amount||0).toFixed(2)}</p></div><button onClick={()=>setAction(null)} className="rounded-lg bg-slate-800 p-2 text-slate-300"><X size={18}/></button></div>
        {action.action==='approve'?<p className="mt-4 rounded-xl bg-emerald-950/40 p-4 text-sm leading-6 text-emerald-100">{action.purchase.status==='completed'?'This will renew the approval, reactivate VIP on the user account, recalculate the expiry date and notify the user again.':'This will approve this payment, activate VIP on the user account, recalculate the expiry date and notify the user.'}</p>:<><p className="mt-4 text-sm text-slate-300">Enter the reason. The user will receive this reason in their FemoSpace notification.</p><textarea value={reason} onChange={e=>setReason(e.target.value)} rows={4} placeholder="Reason for rejecting this payment proof…" className="mt-3 w-full rounded-xl border border-slate-700 bg-slate-900 p-3 text-sm text-white outline-none focus:border-rose-500"/></>}
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button onClick={()=>setAction(null)} className="rounded-xl border border-slate-700 px-4 py-3 text-sm font-bold text-slate-300">Cancel</button><button onClick={()=>void review()} disabled={!!busy||(action.action==='reject'&&!reason.trim())} className={`rounded-xl px-5 py-3 text-sm font-black text-white disabled:opacity-50 ${action.action==='approve'?'bg-emerald-600 hover:bg-emerald-500':'bg-rose-600 hover:bg-rose-500'}`}>{busy?'Processing…':action.action==='approve'?'Confirm approval':'Confirm rejection'}</button></div>
      </div>
    </div>}

    {proof&&<PaymentProofPreview url={proof.proofFileUrl||''} title="VIP uploaded receipt" subtitle={fullName(proof.userId)+' · '+(proof.transactionId||proof._id)} onClose={()=>setProof(null)}/>}{urlPreview&&<PaymentUrlPreview url={urlPreview.url} title={urlPreview.title} onClose={()=>setUrlPreview(null)}/> }
  </div>;
};

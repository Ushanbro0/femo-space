import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Mail, Phone, ShieldCheck, RefreshCw } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { API_BASE_URL } from '../config';

type StatusPayload = {
  email?: { address?: string; verified?: boolean; requestStatus?: string };
  phone?: { countryCode?: string; number?: string; verified?: boolean; requestStatus?: string };
};
export const ContactVerification = () => {
  const [params] = useSearchParams();
  const type = params.get('type') === 'phone' ? 'phone' : 'email';
  const { token } = useAuth();
  const [status,setStatus] = useState<StatusPayload|null>(null);
  const [code,setCode] = useState('');
  const [loading,setLoading] = useState(true);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  const [error,setError] = useState('');
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type':'application/json' };
  const load = useCallback(async()=>{
    setLoading(true); setError('');
    try {
      const res=await fetch(`${API_BASE_URL}/verification/status`,{headers});
      const data=await res.json().catch(()=>({}));
      if(!res.ok) throw new Error(data.message||'Could not load verification status');
      setStatus(data);
    } catch(e) { setError(e instanceof Error?e.message:'Unable to load status'); }
    finally { setLoading(false); }
  },[token]);
  useEffect(()=>{void load();},[load]);
  const send = async()=>{
    setBusy(true);setError('');setMessage('');
    try {
      const res=await fetch(`${API_BASE_URL}/verification/${type}/send`,{method:'POST',headers,body:'{}'});
      const data=await res.json().catch(()=>({}));
      if(!res.ok) throw new Error(data.message||'Could not send verification code');
      setMessage(data.message||'Code sent successfully');
    } catch(e) {setError(e instanceof Error?e.message:'Unable to send code');}
    finally {setBusy(false);}
  };
  const verify = async()=>{
    setBusy(true);setError('');setMessage('');
    try {
      const res=await fetch(`${API_BASE_URL}/verification/${type}/verify`,{method:'POST',headers,body:JSON.stringify({code})});
      const data=await res.json().catch(()=>({}));
      if(!res.ok) throw new Error(data.message||'Incorrect verification code');
      setMessage(data.message||'Verified successfully');setCode('');await load();
    } catch(e) {setError(e instanceof Error?e.message:'Verification failed');}
    finally {setBusy(false);}
  };
  const current=type==='email'?status?.email:status?.phone;
  const contact=type==='email'?(status?.email?.address||''):`${status?.phone?.countryCode||''} ${status?.phone?.number||''}`.trim();
  const verified=!!current?.verified;
  const requested=current?.requestStatus==='PENDING';
  return <main className="min-h-screen bg-[#080d19] px-4 py-16 text-white">
    <section className="mx-auto max-w-lg rounded-3xl border border-white/10 bg-[#111a2b] p-6 shadow-2xl sm:p-9">
      <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-500/15 text-blue-300">{type==='email'?<Mail size={28}/>:<Phone size={28}/>}</div>
      <h1 className="text-2xl font-black">{type==='email'?'Email Verification':'Phone Verification'}</h1>
      <p className="mt-2 text-sm text-slate-400">Complete the verification requested by FemoSpace administration.</p>
      {loading?<p className="mt-6 text-slate-300">Loading account status…</p>:<>
        <div className="mt-6 rounded-xl border border-white/10 bg-black/20 p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">{type==='email'?'Registered email address':'Registered phone number'}</p>
          <p className="mt-2 break-all font-semibold text-white">{contact||'No contact information recorded'}</p>
        </div>
        {verified?<div className="mt-5 flex items-center gap-2 rounded-xl bg-emerald-500/10 p-4 text-emerald-300"><ShieldCheck size={20}/> This contact is verified.</div>
        :!requested?<div className="mt-5 rounded-xl border border-amber-500/20 bg-amber-500/10 p-4 text-sm text-amber-200">There is no pending admin request for this verification. Please contact FemoSpace support.</div>
        :<div className="mt-5 space-y-3">
          <button onClick={()=>void send()} disabled={busy||!contact} className="w-full rounded-xl bg-blue-600 px-4 py-3 font-bold disabled:opacity-50">{busy?'Please wait…':type==='email'?'Send verification code':'Send SMS code'}</button>
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-400">6-digit verification code</label>
          <input value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,'').slice(0,6))} inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="000000" className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-4 text-center text-2xl font-black tracking-[0.5em] outline-none focus:border-blue-500"/>
          <button onClick={()=>void verify()} disabled={busy||code.length!==6} className="w-full rounded-xl bg-emerald-600 px-4 py-3 font-bold disabled:opacity-50">{busy?'Checking…':'Verify code'}</button>
        </div>}
      </>}
      {message&&<p className="mt-4 rounded-xl bg-emerald-500/10 p-3 text-sm text-emerald-300">{message}</p>}
      {error&&<p className="mt-4 rounded-xl bg-rose-500/10 p-3 text-sm text-rose-300">{error}</p>}
      <button onClick={()=>void load()} className="mt-5 inline-flex items-center gap-2 text-xs font-bold text-slate-500 hover:text-white"><RefreshCw size={14}/>Refresh status</button>
    </section>
  </main>;
};

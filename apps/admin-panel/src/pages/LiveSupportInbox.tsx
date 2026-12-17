import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MessageCircle, RefreshCw, Send, CheckCircle2, Clock3, XCircle, HelpCircle, X, ExternalLink } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { API_BASE_URL, SOCKET_URL } from '../config';
import { io } from 'socket.io-client';
import type { Socket } from 'socket.io-client';
import { adminAuthService } from '../services/adminAuth.service';

type Request = { _id: string; participants?: any[]; supportMeta?: any; updatedAt?: string; lastMessage?: any };
type SupportMessage = { _id: string; chatId?: string; senderId: string; content: string; createdAt: string; status?: string };
type Bucket = 'queued' | 'active' | 'submitted' | 'rejected';
const nameOf = (item: Request) => { const u=item.participants?.find((p:any)=>p && typeof p==='object' && p._id!==item.supportMeta?.assignedAdminId) || item.participants?.[0]; return [u?.profile?.firstName,u?.profile?.lastName].filter(Boolean).join(' ') || u?.username || 'FemoSpace user'; };
const userOf = (item: Request) => item.participants?.find((p:any)=>p && typeof p==='object' && p._id!==item.supportMeta?.assignedAdminId) || item.participants?.[0];
const stateOf = (item: Request) => String(item.supportMeta?.liveAgentState || item.supportMeta?.liveRequestStatus || item.supportMeta?.status || 'queued').toLowerCase();
const resolutionOf = (item: Request) => String(item.supportMeta?.resolution || '').toLowerCase();

export const LiveSupportInbox: React.FC = () => {
  const navigate = useNavigate();
  const [requests,setRequests]=useState<Request[]>([]);
  const [selected,setSelected]=useState<Request|null>(null);
  const [chatOpen,setChatOpen]=useState(false);
  const [messages,setMessages]=useState<SupportMessage[]>([]);
  const [draft,setDraft]=useState('');
  const [busy,setBusy]=useState(false);
  const [refreshing,setRefreshing]=useState(false);
  const [error,setError]=useState('');
  const socketRef=useRef<Socket|null>(null);
  const queueLoadSequence=useRef(0);

  const call=useCallback(async(path:string,init:RequestInit={})=>{
    const token=adminAuthService.getToken();
    const response=await fetch(API_BASE_URL+path,{...init,cache:'no-store',headers:{'Content-Type':'application/json','Cache-Control':'no-cache, no-store, max-age=0',Pragma:'no-cache',Authorization:'Bearer '+(token||''),...(init.headers||{})}});
    const data=await response.json().catch(()=>({}));
    if(!response.ok) throw new Error(data.message||'Support service request failed ('+response.status+')');
    return data;
  },[]);
  const unwrap=(value:any):any=>{let v=value;for(let i=0;i<6&&v&&typeof v==='object';i++){const n=v.data??v.result??v.chat??v.request;if(n===undefined||n===v)break;v=n;}return v;};

  const loadQueue=useCallback(async()=>{
    const seq=++queueLoadSequence.current;
    try{
      const payload=unwrap(await call('/admin/support/requests?_refresh='+Date.now()));
      const rows=Array.isArray(payload)?payload:Array.isArray(payload?.requests)?payload.requests:Array.isArray(payload?.items)?payload.items:[];
      if(seq!==queueLoadSequence.current)return;
      setRequests(rows.filter((r:any)=>r?._id));
      setSelected(prev=>prev?(rows.find((r:any)=>r._id===prev._id)||prev):null);
      setError('');
    }catch(e:any){if(seq===queueLoadSequence.current)setError(e.message||'Unable to load live support queue');}
  },[call]);
  const loadMessages=useCallback(async(id:string)=>{
    try{const p=unwrap(await call('/admin/support/'+id+'/messages'));setMessages(Array.isArray(p)?p:Array.isArray(p?.messages)?p.messages:[]);}
    catch(e:any){setError(e.message||'Unable to load conversation');}
  },[call]);

  useEffect(()=>{void loadQueue();const id=window.setInterval(()=>void loadQueue(),8000);return()=>window.clearInterval(id);},[loadQueue]);
  useEffect(()=>{
    const heartbeat=()=>{void call('/admin/support/presence',{method:'POST',body:JSON.stringify({online:true})}).catch(()=>undefined);};
    heartbeat();const id=window.setInterval(heartbeat,20000);
    const offline=()=>{const token=adminAuthService.getToken();if(token)void fetch(API_BASE_URL+'/admin/support/presence',{method:'POST',keepalive:true,headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({online:false})});};
    window.addEventListener('pagehide',offline);return()=>{window.clearInterval(id);window.removeEventListener('pagehide',offline);offline();};
  },[call]);
  useEffect(()=>{
    if(!selected?._id||!chatOpen){setMessages([]);return;}
    void loadMessages(selected._id);const id=window.setInterval(()=>void loadMessages(selected._id),7000);
    const socket=io(SOCKET_URL,{auth:{token:adminAuthService.getToken()},transports:['websocket','polling'],reconnection:true});socketRef.current=socket;
    socket.on('connect',()=>socket.emit('join_chat',{chatId:selected._id}));
    socket.on('new_message',(m:SupportMessage)=>{if(String(m.chatId||selected._id)!==selected._id)return;setMessages(prev=>prev.some(x=>x._id===m._id)?prev:[...prev,m]);});
    return()=>{window.clearInterval(id);socket.off('new_message');socket.disconnect();if(socketRef.current===socket)socketRef.current=null;};
  },[selected?._id,chatOpen,loadMessages]);

  const accept=async(item:Request)=>{
    setBusy(true);setError('');
    try{const result=unwrap(await call('/admin/support/'+item._id+'/accept',{method:'POST'}));if(!result?._id)throw new Error(result?.message||'Server did not return the accepted conversation');setSelected(result);setChatOpen(true);await loadQueue();}
    catch(e:any){setError(e.message||'Could not accept support request');}
    finally{setBusy(false);}
  };
  const send=async(e:React.FormEvent)=>{e.preventDefault();if(!selected||!draft.trim())return;setBusy(true);setError('');try{await call('/admin/support/'+selected._id+'/messages',{method:'POST',body:JSON.stringify({content:draft.trim()})});setDraft('');await loadMessages(selected._id);await loadQueue();}catch(err:any){setError(err.message||'Could not send reply');}finally{setBusy(false);}};
  const confirmCompletion=async()=>{if(!selected)return;setBusy(true);setError('');try{await call('/admin/support/'+selected._id+'/confirm-completion',{method:'POST'});await loadMessages(selected._id);await loadQueue();}catch(e:any){setError(e.message||'Could not ask whether more help is needed');}finally{setBusy(false);}};
  const finalize=async(action:'submit'|'reject')=>{
    if(!selected)return;
    const item=selected;setBusy(true);setError('');
    try{
      const result=unwrap(await call('/admin/support/'+item._id+(action==='submit'?'/submit-support':'/reject'),{method:'POST'}));
      const expectedStatus=action==='submit'?'resolved':'open';
      if(result?.success!==true||result?.status!==expectedStatus||result?.resolution!==action)throw new Error(result?.message||'Server did not confirm the support action');
      setRequests(prev=>prev.map(r=>r._id===item._id?{...r,supportMeta:{...r.supportMeta,status:expectedStatus,liveAgentState:action==='submit'?'resolved':'rejected',liveRequestStatus:action==='submit'?'resolved':'rejected',resolution:action}}:r));
      setSelected(null);setChatOpen(false);setMessages([]);setDraft('');await loadQueue();
    }catch(e:any){setError(e.message||('Could not '+action+' support'));}finally{setBusy(false);}
  };
  const refresh=async()=>{setRefreshing(true);try{await loadQueue();}finally{setRefreshing(false);}};
  const buckets:Record<Bucket,Request[]>={queued:[],active:[],submitted:[],rejected:[]};
  for(const r of requests){const st=stateOf(r),res=resolutionOf(r);if(res==='submit'||st==='resolved'&&r.supportMeta?.liveRequestStatus==='resolved')buckets.submitted.push(r);else if(res==='reject'||st==='rejected')buckets.rejected.push(r);else if(st==='queued')buckets.queued.push(r);else if(['assigned','connected','live','accepted'].includes(st))buckets.active.push(r);else if(['resolved','closed','cancelled','canceled'].includes(st))continue;else buckets.queued.push(r);}
  const titles:Record<Bucket,string>={queued:'Waiting for acceptance',active:'Accepted / Live connected',submitted:'Submitted support',rejected:'Rejected support'};
  const supportTopics=['Account access','Payments and VIP','Verification and KYC','Profile and settings','Safety and reports','Technical issue','Other'];
  const topicOf=(item:Request)=>supportTopics.includes(String(item.supportMeta?.liveAgentTopic||''))?String(item.supportMeta.liveAgentTopic):'Other';
  const queuedByTopic=supportTopics.map(topic=>({topic,items:buckets.queued.filter(item=>topicOf(item)===topic)}));
  const userCard=(item:Request)=>{const u=userOf(item);return <div className="flex items-center gap-3 min-w-0"><button type="button" title="Open user in User Manager" onClick={e=>{e.stopPropagation();navigate('/users?q='+encodeURIComponent(u?.username||u?.email||u?.femoId||''));}} className="h-11 w-11 shrink-0 overflow-hidden rounded-full border border-slate-700 bg-slate-800"><img src={u?.profile?.avatarUrl||'/icons/Favicon.png'} alt="" onError={e=>{e.currentTarget.src='/icons/Favicon.png';}} className="h-full w-full object-cover"/></button><div className="min-w-0 flex-1"><button type="button" onClick={e=>{e.stopPropagation();navigate('/users?q='+encodeURIComponent(u?.username||u?.email||u?.femoId||''));}} className="block max-w-full truncate text-left font-bold text-white hover:text-blue-300 hover:underline">{nameOf(item)} <ExternalLink className="inline" size={11}/></button><p className="truncate text-xs text-slate-400">@{u?.username||'user'} · {u?.femoId||'Femo ID unavailable'}</p></div></div>;};
  const formatDate=(value:any)=>value?new Date(value).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}):'Not recorded';
  const supportAgent=(item:Request)=>{
    const meta=item.supportMeta||{};
    const history=Array.isArray(meta.history)?meta.history:[];
    const events=[
      {label:'User requested support',at:meta.liveAgentRequestedAt,who:''},
      {label:'Admin accepted',at:meta.assignedAt||history.find((e:any)=>e.action==='accepted')?.at,who:meta.assignedAdminName||history.find((e:any)=>e.action==='accepted')?.adminFullName},
      {label:'Admin submitted support',at:meta.resolvedAt||history.find((e:any)=>e.action==='submit')?.at,who:meta.lastActionAdminName||history.find((e:any)=>e.action==='submit')?.adminFullName},
      {label:'Admin rejected support',at:meta.rejectedAt||history.find((e:any)=>e.action==='reject')?.at,who:meta.lastActionAdminName||history.find((e:any)=>e.action==='reject')?.adminFullName},
    ].filter(e=>e.at);
    const adminName=meta.assignedAdminName||meta.lastActionAdminName||meta.agentFirstName||'Not assigned yet';
    const serviceNumber=meta.assignedAdminServiceNumber||meta.lastActionAdminServiceNumber||history.find((e:any)=>e.action==='accepted'&&e.serviceNumber)?.serviceNumber||[...history].reverse().find((e:any)=>e.serviceNumber)?.serviceNumber;
    const serviceType=meta.assignedAdminServiceType||meta.lastActionAdminServiceType||meta.assignedAdminRole;
    return <div className="mt-3 rounded-lg border border-slate-700/70 bg-slate-950/70 p-3 text-xs">
      <p className="font-semibold text-slate-300">Support staff details</p>
      <p className="mt-1 text-slate-200">{adminName}</p>
      <p className="mt-0.5 text-slate-400">Service number: {serviceNumber||'Not available'}</p>
      <p className="mt-0.5 text-blue-300">Service type: {serviceType?String(serviceType).replace(/_/g,' '):'Not available'}</p>
      <div className="mt-3 border-t border-slate-800 pt-2">
        <p className="mb-2 font-semibold text-slate-300">Support history</p>
        <p className="mb-1 text-slate-400">Requested: {formatDate(meta.liveAgentRequestedAt)}</p>
        {events.filter(e=>e.label!=='User requested support').map((e,i)=><p key={i} className="mb-1 text-slate-400">{e.label}: {formatDate(e.at)}{e.who?' · '+e.who:''}</p>)}
        {history.filter((e:any)=>e.action==='accepted'||e.action==='submit'||e.action==='reject').length>0&&history.map((e:any,i:number)=><p key={'h'+i} className="mb-1 text-slate-500">{String(e.action).toUpperCase()}: {formatDate(e.at)} · {e.adminFullName||'Admin'}{e.serviceNumber?' · '+e.serviceNumber:''}{e.serviceType?' · '+e.serviceType:''}</p>)}
      </div>
    </div>;
  };
  const card=(item:Request,bucket:Bucket)=><article key={item._id} onClick={()=>{setSelected(item);if(bucket==='active')setChatOpen(true);}} className="cursor-pointer rounded-xl border border-slate-700/70 bg-slate-950/50 p-3 transition hover:border-blue-500/50">{userCard(item)}<p className="mt-2 text-xs text-slate-400">Topic: {item.supportMeta?.liveAgentTopic||'Not specified'}</p><p className="mt-1 truncate text-xs text-slate-500">{item.lastMessage?.text||'Live support request'}</p>{supportAgent(item)}{bucket==='queued'&&<><button type="button" onClick={()=>{setSelected(item);setChatOpen(true);}} className="mt-3 w-full rounded-lg border border-blue-500/60 bg-slate-800 px-3 py-2.5 text-sm font-bold text-blue-200 hover:bg-slate-700">Open support chat</button><button type="button" disabled={busy} onClick={()=>void accept(item)} className="mt-2 w-full rounded-lg bg-blue-600 px-3 py-2.5 text-sm font-bold text-white hover:bg-blue-500 disabled:opacity-50">Accept support</button></>}{bucket==='active'&&<button type="button" onClick={()=>{setSelected(item);setChatOpen(true);}} className="mt-3 w-full rounded-lg bg-emerald-700 px-3 py-2.5 text-sm font-bold text-white hover:bg-emerald-600">Open support chat</button>}{(bucket==='submitted'||bucket==='rejected')&&<button type="button" onClick={()=>{setSelected(item);setChatOpen(true);}} className="mt-3 w-full rounded-lg border border-blue-500/60 bg-slate-800 px-3 py-2.5 text-sm font-bold text-blue-200 hover:bg-slate-700">Reopen support chat</button>}</article>;
  return <div className="min-h-screen min-w-0 p-3 text-slate-100 md:p-6">
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[.2em] text-blue-400">FemoSpace Support</p><h1 className="mt-1 text-3xl font-black">Live Support Inbox</h1><p className="mt-2 text-sm text-slate-400">Requests are separated by their current support outcome and connection state.</p></div><button type="button" onClick={refresh} disabled={refreshing} className="flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-blue-900/30 transition-colors hover:bg-blue-500 disabled:bg-blue-300"><RefreshCw size={16} className={refreshing?'animate-spin':''}/>{refreshing?'Refreshing…':'Refresh queue'}</button></div>
    {error&&<div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">{error}<button onClick={()=>setError('')} aria-label="Dismiss error"><X size={16}/></button></div>}
    <div className="grid gap-4 xl:grid-cols-4 md:grid-cols-2">{(['queued','active','submitted','rejected'] as Bucket[]).map(bucket=><section key={bucket} className="min-w-0 overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70"><header className="flex items-center justify-between border-b border-slate-800 p-4"><h2 className="text-sm font-extrabold">{titles[bucket]}</h2><span className="rounded-full bg-slate-800 px-2.5 py-1 text-xs font-bold text-slate-200">{buckets[bucket].length}</span></header><div className="max-h-[68vh] space-y-3 overflow-y-auto p-3">{bucket==='queued'?queuedByTopic.filter(group=>group.items.length>0).map(group=><section key={group.topic} className="rounded-xl border border-slate-700 bg-slate-900/80 p-2"><header className="mb-2 flex items-center justify-between gap-2 px-1"><h3 className="text-xs font-extrabold text-blue-200">{group.topic}</h3><span className="rounded-full bg-blue-950 px-2 py-0.5 text-[10px] font-bold text-blue-200">{group.items.length}</span></header><div className="space-y-3">{group.items.map(item=>card(item,'queued'))}</div></section>):buckets[bucket].length?buckets[bucket].map(item=>card(item,bucket)):<div className="p-6 text-center text-xs text-slate-500"><Clock3 className="mx-auto mb-2"/>No {titles[bucket].toLowerCase()}.</div>}</div></section>)}</div>
    {chatOpen&&selected&&<div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-2 backdrop-blur-sm sm:p-5" onMouseDown={e=>{if(e.target===e.currentTarget){setChatOpen(false);setSelected(null);}}}><section className="flex h-[min(92dvh,900px)] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-950 shadow-2xl"><header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-900 p-4"><div className="min-w-0">{userCard(selected)}<p className="mt-1 text-xs text-slate-400">Support admin: {selected.supportMeta?.assignedAdminName||selected.supportMeta?.agentFirstName||'Assigned agent'}</p></div><button type="button" onClick={()=>{setChatOpen(false);setSelected(null);}} className="rounded-lg border border-slate-700 p-2 text-slate-300 hover:bg-slate-800"><X size={18}/></button></header><div className="flex flex-wrap gap-2 border-b border-slate-800 bg-slate-900/70 p-3"><button disabled={busy} onClick={()=>void confirmCompletion()} className="inline-flex items-center gap-1 rounded-lg border border-amber-700 px-3 py-2 text-xs font-bold text-amber-200 disabled:opacity-50"><HelpCircle size={14}/> Confirm completion</button><button disabled={busy} onClick={()=>void finalize('submit')} className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-50"><CheckCircle2 size={14}/> Submit support</button><button disabled={busy} onClick={()=>void finalize('reject')} className="inline-flex items-center gap-1 rounded-lg border border-rose-700 bg-rose-950/50 px-3 py-2 text-xs font-bold text-rose-200 disabled:opacity-50"><XCircle size={14}/> Reject</button></div><div className="flex-1 space-y-3 overflow-y-auto bg-[#07111f] p-4 sm:p-6">{messages.map(m=><div key={m._id} className={'max-w-[88%] rounded-2xl border border-white/5 p-3 text-sm shadow '+(String(m.senderId)===String(selected.supportMeta?.assignedAdminId)?'ml-auto bg-blue-600 text-white':'bg-slate-800 text-slate-100')}><p className="whitespace-pre-wrap break-words">{m.content}</p><p className="mt-1 text-right text-[10px] opacity-60">{m.createdAt?new Date(m.createdAt).toLocaleString():''}</p></div>)}{!messages.length&&<p className="py-10 text-center text-xs text-slate-500"><MessageCircle className="mx-auto mb-2"/>No messages yet.</p>}</div><form onSubmit={send} className="flex items-end gap-2 border-t border-slate-800 bg-slate-900 p-3 sm:p-4"><textarea value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Type your support message…" rows={2} maxLength={5000} className="max-h-36 min-h-12 min-w-0 flex-1 resize-y rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-white outline-none focus:border-blue-500"/><button type="submit" disabled={busy||!draft.trim()} className="flex h-12 shrink-0 items-center gap-2 rounded-xl bg-blue-600 px-4 font-bold text-white hover:bg-blue-500 disabled:opacity-50"><Send size={17}/><span className="hidden sm:inline">Send</span></button></form></section></div>}
  </div>;
};

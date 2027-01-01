import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, Clock3, XCircle, RefreshCw, Search, ExternalLink, UserRound, ShieldCheck, Layout, Users, Radio, BadgeCheck, AlertCircle } from 'lucide-react';
import { API_BASE_URL } from '../config';
import { adminAuthService } from '../services/adminAuth.service';

type Status = 'pending' | 'approved' | 'rejected';
type Application = { _id: string; userId?: any; accountId?: string; fullName?: string; reason?: string; portfolioLinks?: string[]; femoEmailOrId?: string; mobileNumber?: string; creatorAccountName?: string; accountType?: string; creationDate?: string; currentStatus?: string; status: Status; rejectionReason?: string; reviewedAt?: string; reviewedBy?: any; createdAt?: string; };
type CreatorSpace = { _id: string; name: string; type: string; slug?: string; description?: string; bio?: string; avatarUrl?: string; visibility?: string; status?: string; createdAt?: string; ownerId?: any; members?: any[]; stats?: any; socialLinks?: Record<string,string>; verified?: boolean; isVip?: boolean; vipExpiresAt?: string; isCreatorCertified?: boolean; };
const unwrap = (value: any) => value?.data?.data ?? value?.data ?? value ?? [];
const displayName = (user: any) => [user?.profile?.firstName, user?.profile?.lastName].filter(Boolean).join(' ').trim() || user?.username || 'Unknown user';
const avatar = (user: any) => user?.profile?.avatarUrl || user?.avatarUrl || '';

export const CreatorEconomy: React.FC = () => {
  const navigate=useNavigate();
  const openUser=(user:any)=>{const q=(typeof user==='string'?user:(user?.username||user?.email||user?.femoMail||user?.femoId||user?._id));if(q)navigate('/users?q='+encodeURIComponent(String(q)));};
  const [items, setItems] = useState<Application[]>([]);
  const [spaces, setSpaces] = useState<CreatorSpace[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('applications');
  const [status, setStatus] = useState('all');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Application | null>(null);
  const [busyId, setBusyId] = useState('');
  const [rejectReason, setRejectReason] = useState('');

  const load = useCallback(async (quiet = false) => {
    if (quiet) setRefreshing(true); else setLoading(true);
    setError('');
    try {
      const token = adminAuthService.getToken();
      if (!token) throw new Error('Your Admin session has expired. Please sign in again.');
      const headers = { Authorization: 'Bearer ' + token, Accept: 'application/json' };
      const [appsRes, spacesRes] = await Promise.all([
        fetch(API_BASE_URL + '/creator/admin/applications', { headers }),
        fetch(API_BASE_URL + '/creator-studio/admin/entities', { headers }),
      ]);
      const appsBody = await appsRes.json().catch(() => ({}));
      const spacesBody = await spacesRes.json().catch(() => ({}));
      if (!appsRes.ok) throw new Error(appsBody?.message || 'Could not load creator certification applications.');
      if (!spacesRes.ok) throw new Error(spacesBody?.message || 'Could not load creator pages, groups and channels.');
      const apps = unwrap(appsBody); const creatorSpaces = unwrap(spacesBody);
      setItems(Array.isArray(apps) ? apps : []);
      setSpaces(Array.isArray(creatorSpaces) ? creatorSpaces : []);
    } catch (e: any) { setError(e?.message || 'Unable to load Creator Economy data.'); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const counts = useMemo(() => ({
    all: items.length,
    pending: items.filter(x => x.status === 'pending').length,
    approved: items.filter(x => x.status === 'approved').length,
    rejected: items.filter(x => x.status === 'rejected').length,
  }), [items]);

  const filtered = useMemo(() => items.filter(item => {
    const user = item.userId || {}; const needle = query.trim().toLowerCase();
    const matchesStatus = status === 'all' || item.status === status;
    const matchesSearch = !needle || [item.fullName, item.creatorAccountName, item.femoEmailOrId, item.mobileNumber, user.username, user.femoMail, user.femoId, user.email, displayName(user)].some(v => String(v ?? '').toLowerCase().includes(needle));
    return matchesStatus && matchesSearch;
  }), [items, status, query]);

  const filteredSpaces = useMemo(() => spaces.filter(space => {
    if (space.type !== tab) return false;
    const owner = space.ownerId || {}; const needle = query.trim().toLowerCase();
    return !needle || [space.name, space.slug, space.description, owner.username, owner.femoMail, owner.femoId, owner.email, displayName(owner)].some(v => String(v ?? '').toLowerCase().includes(needle));
  }), [spaces, tab, query]);

  const review = async (item: Application, action: 'approve' | 'reject') => {
    if (action === 'reject' && !rejectReason.trim()) { setError('Enter a rejection reason before rejecting this application.'); return; }
    setBusyId(item._id); setError('');
    try {
      const token = adminAuthService.getToken();
      const response = await fetch(API_BASE_URL + '/creator/admin/' + action + '/' + encodeURIComponent(item._id), {
        method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: action === 'reject' ? JSON.stringify({ reason: rejectReason.trim() }) : '{}',
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.message || 'The review could not be saved.');
      setSelected(null); setRejectReason(''); await load(true);
    } catch (e: any) { setError(e?.message || 'The review could not be saved.'); }
    finally { setBusyId(''); }
  };

  const setSpaceBadge = async (space: CreatorSpace, field: 'isVip' | 'isCreatorCertified', enabled: boolean) => {
    setBusyId(space._id); setError('');
    try {
      const token = adminAuthService.getToken();
      const response = await fetch(API_BASE_URL + '/creator-studio/admin/entities/' + encodeURIComponent(space._id), {
        method: 'PATCH', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ [field]: enabled }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.message || 'Could not update creator-space badge.');
      await load(true);
    } catch (e: any) { setError(e?.message || 'Could not update creator-space badge.'); }
    finally { setBusyId(''); }
  };

  const tabs = [
    { id: 'applications', label: 'Certification', icon: <BadgeCheck size={16}/> },
    { id: 'page', label: 'Pages', icon: <Layout size={16}/> },
    { id: 'group', label: 'Groups', icon: <Users size={16}/> },
    { id: 'channel', label: 'Channels', icon: <Radio size={16}/> },
  ];

  return <main className="space-y-6 text-slate-100">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-[10px] font-black uppercase tracking-[.25em] text-blue-400">Admin Core System</p><h1 className="mt-1 text-2xl font-black tracking-tight sm:text-3xl">Creator Economy</h1><p className="mt-2 max-w-2xl text-sm text-slate-400">Certification reviews, creator spaces and linked owner profiles.</p></div><button onClick={() => void load(true)} disabled={refreshing} className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-bold text-slate-200 hover:border-blue-500 disabled:opacity-60"><RefreshCw size={15} className={refreshing?'animate-spin':''}/> Refresh</button></div>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[['Applications',counts.all,'text-blue-300'],['Creator spaces',spaces.length,'text-violet-300'],['Approved',counts.approved,'text-emerald-300'],['Pending review',counts.pending,'text-amber-300']].map(([label,value,color])=><div key={String(label)} className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{label}</p><p className={'mt-2 text-2xl font-black '+color}>{value}</p></div>)}</div>
    <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-3 sm:p-4"><div className="flex flex-wrap gap-2">{tabs.map(t=><button key={t.id} onClick={()=>setTab(t.id)} className={'inline-flex items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-bold transition-colors '+(tab===t.id?'bg-blue-600 text-white':'bg-slate-800 text-slate-400 hover:text-white')}>{t.icon}{t.label}</button>)}</div><div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto]"><label className="relative"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search user, Femo ID, Femo Mail, phone or account…" className="w-full rounded-xl border border-slate-700 bg-slate-950 py-3 pl-10 pr-3 text-sm text-white outline-none focus:border-blue-500"/></label>{tab==='applications'&&<select value={status} onChange={e=>setStatus(e.target.value)} className="rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-white outline-none"><option value="all">All statuses</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select>}</div></div>
    {error&&<div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200"><AlertCircle size={17} className="mt-0.5 shrink-0"/>{error}</div>}
    {loading?<div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-12 text-center text-sm text-slate-400">Loading creator records…</div>:tab==='applications'?(filtered.length===0?<div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-12 text-center"><p className="font-bold text-slate-300">No matching certification applications</p><p className="mt-1 text-xs text-slate-500">User submissions will appear here for review.</p></div>:<div className="grid gap-3">{filtered.map(item=>{const user=item.userId||{};return <article key={item._id} className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5"><div className="flex flex-col gap-4 sm:flex-row sm:items-center"><div className="flex min-w-0 flex-1 items-center gap-3"><button type="button" onClick={()=>openUser(user)} title="Open this user in User Management" className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-slate-800 text-slate-400">{avatar(user)?<img src={avatar(user)} alt="" className="h-full w-full object-cover"/>:<UserRound/>}</button><div className="min-w-0"><p className="truncate font-bold text-white">{item.creatorAccountName||'Creator account'}</p><button type="button" onClick={()=>openUser(user)} className="mt-0.5 block truncate text-left text-xs text-slate-400 hover:text-blue-300">{displayName(user)} · @{user.username||'unknown'}</button><p className="mt-1 truncate text-[10px] text-slate-500">Femo ID: {user.femoId??'—'} · {item.accountType||'account'}</p></div></div><div className="flex flex-wrap items-center gap-2"><span className={'inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[10px] font-black uppercase '+(item.status==='pending'?'bg-amber-500/10 text-amber-300':item.status==='approved'?'bg-emerald-500/10 text-emerald-300':'bg-rose-500/10 text-rose-300')}>{item.status==='pending'?<Clock3 size={12}/>:item.status==='approved'?<CheckCircle2 size={12}/>:<XCircle size={12}/>} {item.status}</span><button onClick={()=>{setSelected(item);setRejectReason(item.rejectionReason||'');}} className="rounded-xl border border-blue-500/30 bg-blue-500/10 px-4 py-2 text-xs font-bold text-blue-300 hover:bg-blue-500/20">View details</button></div></div></article>;})}</div>):(filteredSpaces.length===0?<div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-12 text-center"><p className="font-bold text-slate-300">No {tab}s found</p><p className="mt-1 text-xs text-slate-500">Created {tab}s will appear here with owner profile and account details.</p></div>:<div className="grid gap-3">{filteredSpaces.map(space=>{const owner=space.ownerId||{};const count=space.type==='channel'?(space.stats?.subscribersCount??space.members?.filter((m:any)=>m.status==='active'&&m.role==='subscriber').length??0):space.type==='group'?(space.stats?.membersCount??space.members?.filter((m:any)=>m.status==='active').length??0):(space.stats?.followersCount??space.members?.filter((m:any)=>m.status==='active'&&m.role!=='owner'&&m.role!=='admin').length??0);return <article key={space._id} className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5"><div className="flex flex-col gap-4 sm:flex-row"><div className="flex min-w-0 flex-1 gap-3">{space.avatarUrl?<img src={space.avatarUrl} alt="" className="h-14 w-14 rounded-2xl object-cover"/>:<div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-800"><Layout/></div>}<div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="font-bold text-white">{space.name}</h3>{space.verified&&<ShieldCheck size={15} className="text-blue-400"/>}<span className="rounded-full bg-slate-800 px-2 py-1 text-[9px] font-black uppercase text-slate-400">{space.visibility||'public'}</span></div><p className="mt-1 text-xs text-slate-400">{space.description||space.bio||'No description provided.'}</p><div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-slate-500"><span>/{space.slug||space._id}</span><span>{count} {space.type==='channel'?'subscribers':space.type==='group'?'members':'followers'}</span><span>Created {space.createdAt?new Date(space.createdAt).toLocaleDateString():'—'}</span><span>{space.status||'active'}</span></div></div></div><div className="flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3 sm:min-w-56"><button type="button" onClick={()=>openUser(owner)} title="Open owner in User Management" className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-800">{avatar(owner)?<img src={avatar(owner)} alt="" className="h-full w-full object-cover"/>:<UserRound size={16}/>}</button><div className="min-w-0"><button type="button" onClick={()=>openUser(owner)} className="block truncate text-left text-xs font-bold text-white hover:text-blue-300">{displayName(owner)}</button><p className="truncate text-[10px] text-slate-500">@{owner.username||'unknown'} · Femo ID {owner.femoId??'—'}</p><p className="truncate text-[10px] text-slate-500">{owner.femoMail||owner.email||''}</p></div></div></div><div className="mt-3 flex flex-wrap items-center gap-2"><span className={"rounded-full px-2.5 py-1 text-[10px] font-black "+(space.isCreatorCertified?"bg-blue-500/15 text-blue-300":"bg-slate-800 text-slate-500")}>Creator Certified {space.isCreatorCertified?"ON":"OFF"}</span><span className={"rounded-full px-2.5 py-1 text-[10px] font-black "+(space.isVip?"bg-amber-500/15 text-amber-300":"bg-slate-800 text-slate-500")}>VIP {space.isVip?"ON":"OFF"}</span><button disabled={!!busyId} onClick={()=>void setSpaceBadge(space,"isCreatorCertified",!space.isCreatorCertified)} className="rounded-lg border border-blue-500/30 bg-blue-500/10 px-3 py-2 text-[10px] font-bold text-blue-200 disabled:opacity-50">{busyId===space._id?"Saving…":space.isCreatorCertified?"Remove Creator Badge":"Grant Creator Badge"}</button><button disabled={!!busyId} onClick={()=>void setSpaceBadge(space,"isVip",!space.isVip)} className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[10px] font-bold text-amber-200 disabled:opacity-50">{busyId===space._id?"Saving…":space.isVip?"Remove VIP Badge":"Grant VIP Badge"}</button>{Object.entries(space.socialLinks||{}).filter(([,v])=>!!v).map(([k,v])=><a key={k} href={String(v)} target="_blank" rel="noreferrer" className="rounded-lg border border-slate-700 px-2.5 py-1 text-[10px] text-blue-300">{k}</a>)}</div></article>;})}</div>)}
    {selected&&<div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm" onClick={()=>setSelected(null)}><section role="dialog" aria-modal="true" aria-label="Creator application details" onClick={e=>e.stopPropagation()} className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-slate-700 bg-[#0b1425] p-5 shadow-2xl sm:p-7"><div className="flex items-start justify-between gap-3"><div><p className="text-[10px] font-black uppercase tracking-widest text-blue-400">Certification review</p><h2 className="mt-1 text-xl font-black text-white">{selected.creatorAccountName||'Creator account'}</h2></div><button onClick={()=>setSelected(null)} className="rounded-xl bg-slate-800 px-3 py-2 text-xs font-bold text-slate-300">Close</button></div>
      <div className="mt-5 flex items-center gap-3 rounded-2xl border border-slate-800 bg-slate-900 p-3"><button type="button" onClick={()=>openUser(selected.userId)} className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-slate-800">{avatar(selected.userId)?<img src={avatar(selected.userId)} alt="" className="h-full w-full object-cover"/>:<UserRound/>}</button><div className="min-w-0"><button type="button" onClick={()=>openUser(selected.userId)} className="text-left font-bold text-white hover:text-blue-300">{displayName(selected.userId)}</button><p className="text-xs text-slate-400">@{selected.userId?.username||'unknown'} · Femo ID {selected.userId?.femoId??'—'}</p><p className="text-xs text-slate-500">{selected.userId?.femoMail||selected.userId?.email||''}</p></div><ShieldCheck className="ml-auto shrink-0 text-blue-400"/></div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">{[['Applicant name',selected.fullName],['Account type',selected.accountType],['Femo email / ID',selected.femoEmailOrId],['Mobile number',selected.mobileNumber],['Created on',selected.creationDate?new Date(selected.creationDate).toLocaleDateString():'—'],['Current status',selected.currentStatus],['Application submitted',selected.createdAt?new Date(selected.createdAt).toLocaleString():'—'],['Review status',selected.status]].map(([k,v])=><div key={String(k)} className="rounded-xl border border-slate-800 bg-slate-900/60 p-3"><p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{k}</p><p className="mt-1 break-words text-sm font-semibold text-slate-200">{v||'—'}</p></div>)}</div>
      <div className="mt-4 rounded-xl border border-slate-800 bg-slate-900/60 p-4"><p className="text-xs font-bold uppercase tracking-wider text-slate-500">Application reason</p><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-200">{selected.reason||'—'}</p></div>
      <div className="mt-4"><p className="text-xs font-bold uppercase tracking-wider text-slate-500">Portfolio / supporting links</p>{selected.portfolioLinks?.length?<div className="mt-2 space-y-2">{selected.portfolioLinks.map((link,i)=><a key={i} href={link} target="_blank" rel="noreferrer" className="flex items-center gap-2 break-all rounded-xl border border-slate-800 bg-slate-900 p-3 text-xs text-blue-300 hover:border-blue-500"><ExternalLink size={14}/>{link}</a>)}</div>:<p className="mt-2 text-sm text-slate-500">No links supplied.</p>}</div>
      {selected.status==='rejected'&&selected.rejectionReason&&<p className="mt-4 rounded-xl border border-rose-500/20 bg-rose-500/10 p-3 text-sm text-rose-200">Rejection reason: {selected.rejectionReason}</p>}
      {selected.status==='pending'&&<div className="mt-6 space-y-3 border-t border-slate-800 pt-5"><label className="block text-xs font-bold uppercase tracking-wider text-slate-400">Rejection reason (required to reject)<textarea value={rejectReason} onChange={e=>setRejectReason(e.target.value)} rows={3} maxLength={1000} className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm text-white outline-none focus:border-rose-500" placeholder="Explain what needs to be corrected…"/></label><div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button disabled={!!busyId} onClick={()=>void review(selected,'reject')} className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-5 py-3 text-xs font-black text-rose-300 disabled:opacity-50">Reject application</button><button disabled={!!busyId} onClick={()=>void review(selected,'approve')} className="rounded-xl bg-emerald-600 px-5 py-3 text-xs font-black text-white disabled:opacity-50">{busyId===selected._id?'Saving…':'Approve certification'}</button></div></div>}
      {selected.reviewedAt&&<p className="mt-4 text-xs text-slate-500">Reviewed {new Date(selected.reviewedAt).toLocaleString()} {selected.reviewedBy?('by '+displayName(selected.reviewedBy)):''}</p>}</section></div>}
  </main>;
};

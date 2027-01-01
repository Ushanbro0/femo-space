import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { API_BASE_URL } from '../config';
import { adminAuthService } from '../services/adminAuth.service';
import { Search, RefreshCw, Eye, Trash2, EyeOff, CheckCircle2, Heart, MessageSquare, Share2, Bookmark, Flag, X, Save, Play, Image as ImageIcon, Pencil, Calendar, AlertTriangle, UserRound } from 'lucide-react';

type Item = any;
const cls = 'w-full rounded-xl border border-slate-700 bg-slate-900/80 px-3 py-2 text-sm text-slate-100 outline-none focus:border-blue-500';
const dateText = (v: any) => v ? new Date(v).toLocaleString() : '—';

export const ContentManagement: React.FC = () => {
  const navigate=useNavigate();
  const openAuthor=(author:any)=>{const q=author?.username||author?.femoId||author?.email||author?.femoMail||author?._id||author?.userId||author?.id;if(q)navigate('/users?q='+encodeURIComponent(String(q)));};
  const authorAvatar=(author:any)=>author?.profile?.avatarUrl||author?.avatarUrl||'';
  const [items, setItems] = useState<Item[]>([]);
  const [selected, setSelected] = useState<Item | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [type, setType] = useState('all');
  const [ownerType, setOwnerType] = useState('all');
  const [status, setStatus] = useState('all');
  const [edit, setEdit] = useState<any>({});
  const [confirmAction, setConfirmAction] = useState<{item: Item; action: string} | null>(null);
  const [reason, setReason] = useState('');

  const request = useCallback(async (path: string, init: RequestInit = {}) => {
    const token = adminAuthService.getToken();
    const response = await fetch(API_BASE_URL + path, { ...init, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', ...(init.headers || {}) } });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.message || 'Request failed (' + response.status + ')');
    return body;
  }, []);

  const toEdit = (item: Item) => item.contentKind === 'video'
    ? { title: item.title || '', description: item.description || '', url: item.url || '', thumbnailUrl: item.thumbnailUrl || '', visibility: item.visibility || 'public', tags: (item.tags || []).join(', '), duration: item.duration ?? '' }
    : { content: item.content || '', visibility: item.visibility || 'public', hashtags: (item.hashtags || []).join(', '), location: item.location?.name || '', contentSafetyLevel: item.contentSafetyLevel || 'safe' };

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const params = new URLSearchParams({ q: query, type, ownerType, status, page: '1', limit: '100' });
      const data = await request('/admin/content?' + params.toString());
      setItems(data.items || []);
      if (selected) {
        const fresh = (data.items || []).find((item: Item) => item._id === selected._id);
        if (fresh) { setSelected(fresh); setEdit(toEdit(fresh)); }
      }
    } catch (e: any) { setError(e.message || 'Could not load live content'); }
    finally { setLoading(false); }
  }, [request, query, type, ownerType, status]);

  useEffect(() => { load(); }, [load]);

  const open = async (item: Item) => {
    setError('');
    try {
      const data = await request('/admin/content/' + item.contentKind + '/' + item._id);
      setSelected(data.item); setEdit(toEdit(data.item));
    } catch (e: any) { setError(e.message || 'Could not open content details'); }
  };

  const save = async () => {
    if (!selected) return;
    setSaving(true); setError('');
    try {
      const payload: any = { ...edit };
      if (selected.contentKind === 'video') {
        payload.tags = String(edit.tags || '').split(',').map((x: string) => x.trim()).filter(Boolean);
        if (payload.duration === '') delete payload.duration; else payload.duration = Number(payload.duration);
      } else {
        payload.hashtags = String(edit.hashtags || '').split(',').map((x: string) => x.trim().replace(/^#/, '')).filter(Boolean);
        payload.location = { ...(selected.location || {}), name: edit.location || '' };
      }
      const data = await request('/admin/content/' + selected.contentKind + '/' + selected._id, { method: 'PATCH', body: JSON.stringify(payload) });
      setSelected(data.item); setEdit(toEdit(data.item)); await load();
    } catch (e: any) { setError(e.message); }
    finally { setSaving(false); }
  };

  const runModeration = async () => {
    if (!confirmAction) return;
    const { item, action } = confirmAction;
    setBusyId(item._id); setError('');
    try {
      const data = action === 'permanent_delete' ? await request('/admin/content/' + item.contentKind + '/' + item._id + '/permanent', { method: 'DELETE', body: JSON.stringify({ reason }) }) : await request('/admin/content/' + item.contentKind + '/' + item._id + '/moderation', { method: 'PATCH', body: JSON.stringify({ action, reason }) });
      if (selected?._id === item._id) {
        setSelected(data.item || null);
        if (data.item) setEdit(toEdit(data.item));
        if (action === 'delete' || action === 'permanent_delete') setSelected(null);
      }
      setConfirmAction(null); setReason(''); await load();
    } catch (e: any) { setError(e.message || 'Moderation action failed'); }
    finally { setBusyId(''); }
  };

  const askModeration = (item: Item, action: string) => {
    setReason('');
    setConfirmAction({ item, action });
  };

  const media = selected?.contentKind === 'video'
    ? [{ url: selected.url, type: 'video', thumbnailUrl: selected.thumbnailUrl }]
    : (selected?.media || []);
  const title = (item: Item) => item.contentKind === 'video' ? (item.title || item.description || 'Video') : (item.content || 'Post').slice(0, 110);
  const authorName = (item: Item) => item.author?.name || item.author?.username || 'Unknown author';

  return <div className="space-y-6 animate-fade-in">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="text-3xl font-black text-white">Content Management</h1><p className="mt-1 text-sm text-slate-400">Manage live MongoDB content across profiles, Pages, Groups and Channels — without leaving FemoSpace Admin.</p></div>
      <button type="button" onClick={load} disabled={loading} aria-live="polite" className={"inline-flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-bold text-white transition-colors disabled:cursor-not-allowed " + (loading ? "border-blue-900 bg-blue-950 text-blue-200" : "border-blue-500 bg-blue-600 hover:bg-blue-700 active:bg-blue-800")}><RefreshCw size={16} className={loading ? "animate-spin" : ""}/>{loading ? "Refreshing…" : "Refresh"}</button>
    </div>
    <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-4 md:grid-cols-4">
      <div className="relative"><Search className="absolute left-3 top-3 text-slate-500" size={16}/><input className={cls+' pl-9'} placeholder="Search text, title, tags…" value={query} onChange={e=>setQuery(e.target.value)}/></div>
      <select className={cls} value={type} onChange={e=>setType(e.target.value)}><option value="all">All content types</option><option value="post">Posts</option><option value="video">Videos</option><option value="reel">Reels</option><option value="live">Live / recordings</option></select>
      <select className={cls} value={ownerType} onChange={e=>setOwnerType(e.target.value)}><option value="all">All owners</option><option value="user">Profiles</option><option value="page">Pages</option><option value="group">Groups</option><option value="channel">Channels</option></select>
      <select className={cls} value={status} onChange={e=>setStatus(e.target.value)}><option value="all">All statuses</option><option value="visible">Visible</option><option value="hidden">Hidden</option><option value="deleted">Deleted</option></select>
    </div>
    {error && <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{error}</div>}
    <section className="space-y-3">
      <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-500"><span>Platform content</span><span>{items.length} loaded · {loading ? 'Loading…' : 'MongoDB'}</span></div>
      {items.map(item => <article key={item._id} className={'rounded-2xl border p-4 transition '+(selected?._id===item._id?'border-blue-500 bg-blue-500/10':'border-slate-800 bg-slate-900/60 hover:border-slate-600')}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div role="button" tabIndex={0} onClick={()=>open(item)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();void open(item);}}} className="flex min-w-0 flex-1 cursor-pointer gap-3 text-left">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-800">{item.contentKind==='video' ? (item.thumbnailUrl ? <img alt="" className="h-full w-full object-cover" src={item.thumbnailUrl}/> : <Play/>) : (item.media?.[0]?.thumbnailUrl || item.media?.[0]?.url ? <img alt="" className="h-full w-full object-cover" src={item.media?.[0]?.thumbnailUrl || item.media?.[0]?.url}/> : item.author?.avatarUrl ? <img alt="" className="h-full w-full object-cover" src={item.author.avatarUrl}/> : <ImageIcon/>)}</div>
            <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><button type="button" onClick={e=>{e.stopPropagation();openAuthor(item.author);}} className="inline-flex items-center gap-2 text-sm font-black text-white hover:text-blue-300"><span className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-slate-800">{authorAvatar(item.author)?<img alt="" src={authorAvatar(item.author)} className="h-full w-full object-cover"/>:<UserRound size={14} className="text-slate-400"/>}</span>{authorName(item)}</button><span className="rounded-md bg-slate-800 px-2 py-0.5 text-[10px] uppercase text-blue-300">{item.contentKind==='video' ? (item.type==='live'?'LIVE':item.type==='reel'?'REEL':'VIDEO') : (item.media?.length ? 'IMAGE POST' : 'TEXT POST')}</span><span className="text-[10px] text-slate-500">{item.ownerType || 'user'}</span>{item.reports>0&&<span className="rounded bg-red-500/20 px-2 py-0.5 text-[10px] text-red-300">{item.reports} reports</span>}</div><p className="mt-1 line-clamp-2 text-sm text-slate-300">{title(item)}</p><div className="mt-2 flex flex-wrap gap-3 text-[11px] text-slate-500"><span>{dateText(item.createdAt)}</span><span>♥ {item.stats?.likes||0}</span><span>Comments {item.stats?.comments||0}</span><span>Views {item.stats?.views||0}</span><span>{item.moderationStatus || item.status || '—'}</span></div></div>
          </div>
          <div className="flex shrink-0 gap-2 sm:flex-col">
            <button type="button" disabled={!!busyId} onClick={()=>open(item)} className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-blue-500/30 bg-blue-500/10 px-3 py-2 text-xs font-bold text-blue-300"><Pencil size={14}/> Edit</button>
            <button type="button" disabled={!!busyId} onClick={()=>askModeration(item,(item.moderationStatus==='hidden'||item.status==='hidden')?'restore':'hide')} className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-bold text-amber-300">{(item.moderationStatus==='hidden'||item.status==='hidden')?<CheckCircle2 size={14}/>:<EyeOff size={14}/>} {(item.moderationStatus==='hidden'||item.status==='hidden')?'Restore':'Hide'}</button>
            <button type="button" disabled={!!busyId} onClick={()=>askModeration(item,'delete')} className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-bold text-red-300"><Trash2 size={14}/> Delete</button><button type="button" disabled={!!busyId} onClick={()=>askModeration(item,'permanent_delete')} className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-red-600 bg-red-700 px-3 py-2 text-xs font-black text-white"><Trash2 size={14}/> Delete forever</button>
          </div>
        </div>
        <div className="mt-3 overflow-hidden rounded-xl border border-slate-800 bg-slate-950/70">
          {item.contentKind==='video' ? <div className="relative">
            {item.type==='live' && <span className="absolute left-3 top-3 z-10 rounded-md bg-red-600 px-2 py-1 text-[10px] font-black tracking-wider text-white">LIVE</span>}
            {item.url ? <video controls playsInline preload="metadata" poster={item.thumbnailUrl} className={item.type==='reel'?'mx-auto max-h-[420px] w-auto max-w-full':'max-h-[360px] w-full'}><source src={item.url}/></video> : <div className="flex min-h-32 items-center justify-center text-sm text-slate-500"><Play className="mr-2" size={18}/> Media preview unavailable</div>}
          </div> : item.media?.length ? <div className={item.media.length>1?'grid grid-cols-2 gap-1':'block'}>
            {item.media.slice(0,4).map((m:any,i:number)=><div key={i} className="relative overflow-hidden bg-black">
              {m.type==='video' ? <video controls playsInline preload="metadata" poster={m.thumbnailUrl} className="max-h-[320px] w-full"><source src={m.url}/></video> : m.url ? <img alt={'Post media '+(i+1)} src={m.url} className="max-h-[320px] w-full object-contain"/> : <div className="p-4 text-xs text-slate-500">Image unavailable</div>}
            </div>)}
          </div> : <div className="whitespace-pre-wrap px-4 py-4 text-sm leading-6 text-slate-200">{item.content || 'Text post — no text provided.'}</div>}
          {(item.contentKind==='video' ? item.description : item.content) && <p className="whitespace-pre-wrap px-4 py-3 text-sm leading-6 text-slate-300">{item.contentKind==='video' ? item.description : item.content}</p>}
          {item.hashtags?.length>0 && <div className="flex flex-wrap gap-2 px-4 pb-3">{item.hashtags.map((tag:string)=><span key={tag} className="text-xs text-blue-300">#{tag}</span>)}</div>}
          {item.tags?.length>0 && <div className="flex flex-wrap gap-2 px-4 pb-3">{item.tags.map((tag:string)=><span key={tag} className="text-xs text-blue-300">#{tag}</span>)}</div>}
        </div>
      </article>)}
      {!loading && items.length===0 && <div className="rounded-2xl border border-slate-800 p-8 text-center text-slate-500">No matching live content found.</div>}
    </section>

    {selected && <div className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-black/80 p-2 backdrop-blur-sm sm:p-6" role="dialog" aria-modal="true" aria-labelledby="content-editor-title">
      <div className="my-2 w-full max-w-5xl overflow-hidden rounded-2xl border border-slate-700 bg-slate-950 shadow-2xl sm:my-6">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-800 bg-slate-950/95 px-4 py-4 backdrop-blur sm:px-6"><div><h2 id="content-editor-title" className="text-lg font-black text-white">Content details & editor</h2><p className="text-xs text-slate-400">Full record · edit and moderate inside FemoSpace Admin</p></div><button onClick={()=>setSelected(null)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-800" aria-label="Close editor"><X size={20}/></button></div>
        <div className="grid grid-cols-1 gap-5 p-4 sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-xl bg-slate-900 p-3"><button type="button" onClick={()=>openAuthor(selected.author)} className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-800">{authorAvatar(selected.author)?<img alt="" src={authorAvatar(selected.author)} className="h-full w-full object-cover"/>:<UserRound size={18} className="text-slate-400"/>}</button><div className="min-w-0"><button type="button" onClick={()=>openAuthor(selected.author)} className="text-left font-bold text-white hover:text-blue-300">{selected.author?.name || 'Unknown author'}</button><p className="break-all text-xs text-slate-400">@{selected.author?.username || 'unknown'} · ID {selected.author?.id || '—'}</p><p className="break-all text-xs text-slate-500">Femo ID: {selected.author?.femoId ?? '—'} · {selected.author?.femoMail || selected.author?.email || '—'}</p></div></div>
            {selected.entity && <div className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-3 text-sm text-blue-200">{selected.entity.type}: <b>{selected.entity.name}</b> · owner {selected.entity.ownerId || '—'}</div>}
            <div className="grid grid-cols-2 gap-2">{[['Likes',selected.stats?.likes,Heart],['Comments',selected.stats?.comments,MessageSquare],['Shares',selected.stats?.shares,Share2],['Saves',selected.stats?.saves,Bookmark],['Views',selected.stats?.views,Eye],['Reports',selected.reports,Flag]].map(([label,value,Icon]:any)=><div key={label} className="rounded-xl bg-slate-900 p-3"><div className="flex items-center gap-2 text-xs text-slate-400"><Icon size={14}/>{label}</div><p className="mt-1 text-xl font-black text-white">{value ?? 0}</p></div>)}</div>
            <div className="space-y-2">{media.map((m:any,i:number)=><div key={i} className="overflow-hidden rounded-xl bg-black">{m.type==='video'||selected.contentKind==='video'?<video controls playsInline className="max-h-72 w-full" poster={m.thumbnailUrl}><source src={m.url}/></video>:m.url?<img alt={'Content media '+(i+1)} src={m.url} className="max-h-72 w-full object-contain"/>:<div className="p-4 text-sm text-slate-500">Media URL unavailable</div>}</div>)}</div>
            <div className="grid grid-cols-1 gap-2 rounded-xl bg-slate-900 p-3 text-xs text-slate-400 sm:grid-cols-2"><p><Calendar className="mr-1 inline" size={13}/> Created: {dateText(selected.createdAt)}</p><p>Updated: {dateText(selected.updatedAt)}</p><p>Published: {dateText(selected.publishedAt)}</p><p>Visibility: {selected.visibility || '—'}</p><p>Owner type: {selected.ownerType || 'user'}</p><p>Status: {selected.moderationStatus || selected.status || '—'}</p><p className="break-all sm:col-span-2">Content ID: {selected._id}</p></div>
            <details className="rounded-xl border border-slate-800 bg-slate-900 p-3"><summary className="cursor-pointer text-sm font-bold text-slate-300">Additional record details</summary><pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap break-all text-[11px] text-slate-400">{JSON.stringify(selected,null,2)}</pre></details>
          </div>
          <div className="space-y-3">
            <h3 className="text-sm font-black uppercase tracking-wide text-slate-300">Edit content</h3>
            {selected.contentKind==='video' ? <>
              <label className="block text-xs font-bold text-slate-400">Title<input className={cls+' mt-1'} value={edit.title||''} onChange={e=>setEdit({...edit,title:e.target.value})}/></label>
              <label className="block text-xs font-bold text-slate-400">Description<textarea className={cls+' mt-1 min-h-28'} value={edit.description||''} onChange={e=>setEdit({...edit,description:e.target.value})}/></label>
              <label className="block text-xs font-bold text-slate-400">Media URL<input className={cls+' mt-1'} value={edit.url||''} onChange={e=>setEdit({...edit,url:e.target.value})}/></label>
              <label className="block text-xs font-bold text-slate-400">Thumbnail URL<input className={cls+' mt-1'} value={edit.thumbnailUrl||''} onChange={e=>setEdit({...edit,thumbnailUrl:e.target.value})}/></label>
              <label className="block text-xs font-bold text-slate-400">Tags (comma separated)<input className={cls+' mt-1'} value={edit.tags||''} onChange={e=>setEdit({...edit,tags:e.target.value})}/></label>
              <label className="block text-xs font-bold text-slate-400">Duration (seconds)<input type="number" min="0" className={cls+' mt-1'} value={edit.duration??''} onChange={e=>setEdit({...edit,duration:e.target.value})}/></label>
            </> : <>
              <label className="block text-xs font-bold text-slate-400">Post text<textarea className={cls+' mt-1 min-h-40'} value={edit.content||''} onChange={e=>setEdit({...edit,content:e.target.value})}/></label>
              <label className="block text-xs font-bold text-slate-400">Hashtags (comma separated)<input className={cls+' mt-1'} value={edit.hashtags||''} onChange={e=>setEdit({...edit,hashtags:e.target.value})}/></label>
              <label className="block text-xs font-bold text-slate-400">Location<input className={cls+' mt-1'} value={edit.location||''} onChange={e=>setEdit({...edit,location:e.target.value})}/></label>
              <label className="block text-xs font-bold text-slate-400">Content safety<select className={cls+' mt-1'} value={edit.contentSafetyLevel||'safe'} onChange={e=>setEdit({...edit,contentSafetyLevel:e.target.value})}>{['safe','sensitive','restricted'].map(v=><option key={v}>{v}</option>)}</select></label>
            </>}
            <label className="block text-xs font-bold text-slate-400">Visibility<select className={cls+' mt-1'} value={edit.visibility||'public'} onChange={e=>setEdit({...edit,visibility:e.target.value})}>{['public','followers','friends','members','subscribers','private','custom'].map(v=><option key={v}>{v}</option>)}</select></label>
            <button disabled={saving} onClick={save} className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 font-bold text-white disabled:opacity-50"><Save size={16}/>{saving?'Saving…':'Save changes to database'}</button>
            <div className="grid grid-cols-2 gap-2"><button onClick={()=>askModeration(selected,(selected.moderationStatus==='hidden'||selected.status==='hidden')?'restore':'hide')} className="flex items-center justify-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs font-bold text-amber-300">{(selected.moderationStatus==='hidden'||selected.status==='hidden')?<CheckCircle2 size={15}/>:<EyeOff size={15}/>} {(selected.moderationStatus==='hidden'||selected.status==='hidden')?'Restore':'Hide'}</button><button onClick={()=>askModeration(selected,'delete')} className="flex items-center justify-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs font-bold text-red-300"><Trash2 size={15}/> Delete</button><button onClick={()=>askModeration(selected,'permanent_delete')} className="col-span-2 flex items-center justify-center gap-2 rounded-xl border border-red-600 bg-red-700 p-3 text-xs font-black text-white"><Trash2 size={15}/> Permanently delete forever</button></div>
          </div>
        </div>
      </div>
    </div>}

    {confirmAction && <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 p-4" role="alertdialog" aria-modal="true">
      <div className="w-full max-w-md space-y-4 rounded-2xl border border-slate-700 bg-slate-950 p-5 shadow-2xl"><div className="flex items-center gap-2 text-white"><AlertTriangle className="text-amber-400"/><h3 className="font-black">{confirmAction.action==='permanent_delete'?'Permanently delete forever?':confirmAction.action==='delete'?'Delete content?':confirmAction.action==='hide'?'Hide content?':'Restore content?'}</h3></div><p className="text-sm text-slate-400">{confirmAction.action==='permanent_delete'?'WARNING: This permanently removes the content record and its linked comments/reports from the database. This cannot be undone. The content owner will be notified.':confirmAction.action==='delete'?'This moderation action will move the content to deleted status. It can remain available for permanent removal later.':'Confirm this moderation action for the selected content.'}</p><p className="rounded-lg bg-slate-900 p-3 text-sm text-slate-200">{title(confirmAction.item)}</p><label className="block text-xs font-bold text-slate-400">Reason (optional)<textarea className={cls+' mt-1 min-h-20'} value={reason} onChange={e=>setReason(e.target.value)} placeholder="Enter moderation reason"/></label><div className="flex gap-2"><button onClick={()=>setConfirmAction(null)} className="flex-1 rounded-xl border border-slate-700 px-4 py-3 text-sm font-bold text-slate-300">Cancel</button><button disabled={!!busyId} onClick={runModeration} className={'flex-1 rounded-xl px-4 py-3 text-sm font-bold text-white disabled:opacity-50 '+(confirmAction.action==='delete'||confirmAction.action==='permanent_delete'?'bg-red-600':'bg-blue-600')}>{busyId?'Working…':confirmAction.action==='permanent_delete'?'Permanently delete forever':'Confirm'}</button></div></div>
    </div>}
  </div>;
};

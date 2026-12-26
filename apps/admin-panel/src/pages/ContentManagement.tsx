import React, { useCallback, useEffect, useState } from 'react';
import { API_BASE_URL } from '../config';
import { adminAuthService } from '../services/adminAuth.service';
import { Search, RefreshCw, Eye, Edit3, Trash2, EyeOff, CheckCircle2, Heart, MessageSquare, Share2, Bookmark, Flag, X, Save, Play, Image as ImageIcon } from 'lucide-react';

type Item = any;
const cls = 'rounded-xl border border-slate-700 bg-slate-900/80 px-3 py-2 text-sm text-slate-100 outline-none focus:border-blue-500';
const dateText = (v: any) => v ? new Date(v).toLocaleString() : '—';

export const ContentManagement: React.FC = () => {
  const [items, setItems] = useState<Item[]>([]);
  const [selected, setSelected] = useState<Item | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [type, setType] = useState('all');
  const [ownerType, setOwnerType] = useState('all');
  const [status, setStatus] = useState('all');
  const [edit, setEdit] = useState<any>({});

  const request = useCallback(async (path: string, init: RequestInit = {}) => {
    const token = adminAuthService.getToken();
    const response = await fetch(API_BASE_URL + path, { ...init, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', ...(init.headers || {}) } });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.message || 'Request failed (' + response.status + ')');
    return body;
  }, []);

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

  const toEdit = (item: Item) => item.contentKind === 'video'
    ? { title: item.title || '', description: item.description || '', url: item.url || '', thumbnailUrl: item.thumbnailUrl || '', visibility: item.visibility || 'public', tags: (item.tags || []).join(', '), duration: item.duration ?? '' }
    : { content: item.content || '', visibility: item.visibility || 'public', hashtags: (item.hashtags || []).join(', '), location: item.location?.name || '', contentSafetyLevel: item.contentSafetyLevel || 'safe' };

  const open = async (item: Item) => {
    try {
      const data = await request('/admin/content/' + item.contentKind + '/' + item._id);
      setSelected(data.item); setEdit(toEdit(data.item));
    } catch (e: any) { setError(e.message); }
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
        if (edit.location !== undefined) payload.location = { ...(selected.location || {}), name: edit.location };
      }
      const data = await request('/admin/content/' + selected.contentKind + '/' + selected._id, { method: 'PATCH', body: JSON.stringify(payload) });
      setSelected(data.item); setEdit(toEdit(data.item)); await load();
    } catch (e: any) { setError(e.message); }
    finally { setSaving(false); }
  };

  const moderate = async (action: string) => {
    if (!selected) return;
    const reason = window.prompt('Moderation reason (optional):') || '';
    if (action === 'delete' && !window.confirm('Delete this content from the platform?')) return;
    try {
      const data = await request('/admin/content/' + selected.contentKind + '/' + selected._id + '/moderation', { method: 'PATCH', body: JSON.stringify({ action, reason }) });
      setSelected(data.item); await load();
    } catch (e: any) { setError(e.message); }
  };

  const media = selected?.contentKind === 'video'
    ? [{ url: selected.url, type: 'video', thumbnailUrl: selected.thumbnailUrl }]
    : (selected?.media || []);
  const title = (item: Item) => item.contentKind === 'video' ? (item.title || item.description || 'Video') : (item.content || 'Post').slice(0, 110);

  return <div className="space-y-6 animate-fade-in">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="text-3xl font-black text-white">Content Management</h1><p className="mt-1 text-sm text-slate-400">Live MongoDB content across profiles, Pages, Groups and Channels.</p></div>
      <button onClick={load} className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm font-bold text-white"><RefreshCw size={16}/> Refresh</button>
    </div>
    <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-4 md:grid-cols-4">
      <div className="relative md:col-span-1"><Search className="absolute left-3 top-3 text-slate-500" size={16}/><input className={cls+' w-full pl-9'} placeholder="Search text, title, tags…" value={query} onChange={e=>setQuery(e.target.value)}/></div>
      <select className={cls} value={type} onChange={e=>setType(e.target.value)}><option value="all">All content types</option><option value="post">Posts</option><option value="video">Videos</option><option value="reel">Reels</option><option value="live">Live / recordings</option></select>
      <select className={cls} value={ownerType} onChange={e=>setOwnerType(e.target.value)}><option value="all">All owners</option><option value="user">Profiles</option><option value="page">Pages</option><option value="group">Groups</option><option value="channel">Channels</option></select>
      <select className={cls} value={status} onChange={e=>setStatus(e.target.value)}><option value="all">All statuses</option><option value="visible">Visible</option><option value="hidden">Hidden</option><option value="deleted">Deleted</option></select>
    </div>
    {error && <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{error}</div>}
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(360px,0.85fr)]">
      <section className="space-y-3">
        <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-500"><span>Platform content</span><span>{items.length} loaded · {loading ? 'Loading…' : 'MongoDB'}</span></div>
        {items.map(item => <button key={item._id} onClick={()=>open(item)} className={'w-full rounded-2xl border p-4 text-left transition '+(selected?._id===item._id?'border-blue-500 bg-blue-500/10':'border-slate-800 bg-slate-900/60 hover:border-slate-600')}>
          <div className="flex gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-800">{item.thumbnailUrl || item.media?.[0]?.thumbnailUrl || item.media?.[0]?.url || item.author?.avatarUrl ? <img className="h-full w-full object-cover" src={item.thumbnailUrl || item.media?.[0]?.thumbnailUrl || item.media?.[0]?.url || item.author?.avatarUrl} /> : item.contentKind==='video'?<Play/>:<ImageIcon/>}</div>
            <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><span className="text-sm font-black text-white">{item.author?.name || item.author?.username || 'Unknown author'}</span><span className="rounded-md bg-slate-800 px-2 py-0.5 text-[10px] uppercase text-blue-300">{item.contentKind==='video' ? item.type : item.type+' post'}</span><span className="text-[10px] text-slate-500">{item.ownerType || 'user'}</span>{item.reports>0&&<span className="rounded bg-red-500/20 px-2 py-0.5 text-[10px] text-red-300">{item.reports} reports</span>}</div><p className="mt-1 line-clamp-2 text-sm text-slate-300">{title(item)}</p><div className="mt-2 flex flex-wrap gap-3 text-[11px] text-slate-500"><span>{dateText(item.createdAt)}</span><span>♥ {item.stats?.likes||0}</span><span>Comments {item.stats?.comments||0}</span><span>Views {item.stats?.views||0}</span></div></div>
          </div>
        </button>)}
        {!loading && items.length===0 && <div className="rounded-2xl border border-slate-800 p-8 text-center text-slate-500">No matching live content found.</div>}
      </section>
      <aside className="min-w-0">
        {!selected ? <div className="sticky top-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center text-slate-500">Select a content item to inspect full details, media and moderation controls.</div> : <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/80 p-4 sm:p-5">
          <div className="flex items-center justify-between"><h2 className="text-lg font-black text-white">Full content details</h2><button onClick={()=>setSelected(null)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-800"><X size={18}/></button></div>
          <div className="flex items-center gap-3 rounded-xl bg-slate-800/70 p-3"><img src={selected.author?.avatarUrl || 'https://ui-avatars.com/api/?name=Femo+User'} className="h-11 w-11 rounded-full object-cover"/><div className="min-w-0"><p className="font-bold text-white">{selected.author?.name || 'Unknown author'}</p><p className="break-all text-xs text-slate-400">@{selected.author?.username || 'unknown'} · ID {selected.author?.id || '—'}</p><p className="break-all text-xs text-slate-500">Femo ID: {selected.author?.femoId ?? '—'} · {selected.author?.femoMail || selected.author?.email || '—'}</p></div></div>
          {selected.entity && <div className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-3 text-sm text-blue-200">{selected.entity.type}: <b>{selected.entity.name}</b> · owner {selected.entity.ownerId || '—'}</div>}
          <div className="grid grid-cols-2 gap-2">{[['Likes',selected.stats?.likes,Heart],['Comments',selected.stats?.comments,MessageSquare],['Shares',selected.stats?.shares,Share2],['Saves',selected.stats?.saves,Bookmark],['Views',selected.stats?.views,Eye],['Reports',selected.reports,Flag]].map(([label,value,Icon]:any)=><div key={label} className="rounded-xl bg-slate-800/70 p-3"><div className="flex items-center gap-2 text-xs text-slate-400"><Icon size={14}/>{label}</div><p className="mt-1 text-xl font-black text-white">{value ?? 0}</p></div>)}</div>
          <div className="space-y-2">{media.map((m:any,i:number)=><div key={i} className="overflow-hidden rounded-xl bg-black">{m.type==='video'||selected.contentKind==='video'?<video controls playsInline className="max-h-64 w-full" poster={m.thumbnailUrl}><source src={m.url}/></video>:m.url?<img src={m.url} className="max-h-64 w-full object-contain"/>:null}</div>)}</div>
          <div className="text-xs text-slate-500">Published: {dateText(selected.createdAt)} · Visibility: {selected.visibility || '—'} · Status: {selected.moderationStatus}</div>
          <div className="space-y-2"><label className="block text-xs font-bold text-slate-400">{selected.contentKind==='video'?'Title':'Post text'}</label>{selected.contentKind==='video'?<input className={cls+' w-full'} value={edit.title||''} onChange={e=>setEdit({...edit,title:e.target.value})}/>:<textarea className={cls+' min-h-24 w-full'} value={edit.content||''} onChange={e=>setEdit({...edit,content:e.target.value})}/>}</div>
          {selected.contentKind==='video'&&<><label className="block text-xs font-bold text-slate-400">Description</label><textarea className={cls+' min-h-20 w-full'} value={edit.description||''} onChange={e=>setEdit({...edit,description:e.target.value})}/><label className="block text-xs font-bold text-slate-400">Video URL</label><input className={cls+' w-full'} value={edit.url||''} onChange={e=>setEdit({...edit,url:e.target.value})}/><label className="block text-xs font-bold text-slate-400">Thumbnail URL</label><input className={cls+' w-full'} value={edit.thumbnailUrl||''} onChange={e=>setEdit({...edit,thumbnailUrl:e.target.value})}/><label className="block text-xs font-bold text-slate-400">Tags (comma separated)</label><input className={cls+' w-full'} value={edit.tags||''} onChange={e=>setEdit({...edit,tags:e.target.value})}/></>}
          {selected.contentKind==='post'&&<><label className="block text-xs font-bold text-slate-400">Hashtags (comma separated)</label><input className={cls+' w-full'} value={edit.hashtags||''} onChange={e=>setEdit({...edit,hashtags:e.target.value})}/><label className="block text-xs font-bold text-slate-400">Location</label><input className={cls+' w-full'} value={edit.location||''} onChange={e=>setEdit({...edit,location:e.target.value})}/></>}
          <label className="block text-xs font-bold text-slate-400">Visibility</label><select className={cls+' w-full'} value={edit.visibility||'public'} onChange={e=>setEdit({...edit,visibility:e.target.value})}>{['public','followers','friends','members','subscribers','private','custom'].map(v=><option key={v}>{v}</option>)}</select>
          <button disabled={saving} onClick={save} className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 font-bold text-white disabled:opacity-50"><Save size={16}/>{saving?'Saving…':'Save changes to database'}</button>
          <div className="grid grid-cols-2 gap-2"><button onClick={()=>moderate(selected.moderationStatus==='hidden'?'restore':'hide')} className="flex items-center justify-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs font-bold text-amber-300">{selected.moderationStatus==='hidden'?<CheckCircle2 size={15}/>:<EyeOff size={15}/>} {selected.moderationStatus==='hidden'?'Restore':'Hide'}</button><button onClick={()=>moderate('delete')} className="flex items-center justify-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs font-bold text-red-300"><Trash2 size={15}/> Delete</button></div>
        </div>}
      </aside>
    </div>
  </div>;
};

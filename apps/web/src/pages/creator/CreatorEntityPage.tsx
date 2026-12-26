import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Users, MapPin, Globe, Facebook, Youtube, Instagram, Pencil, Check, X, UserPlus, UserCheck, ShieldCheck } from 'lucide-react';
import api from '../../lib/api';
import { PostCard } from '../../components/posts/PostCard';
import { CreatorImageCropField } from '../../components/creator/CreatorImageCropField';
import { useAuth } from '../../contexts/AuthContext';
import { UserBadge } from '../../components/common/UserBadge';

const fallback = (entity:any) => 'https://api.dicebear.com/7.x/identicon/svg?seed='+encodeURIComponent(entity.slug||entity._id);
const socialLabels:Record<string,string>={website:'Website',facebook:'Facebook',youtube:'YouTube',instagram:'Instagram',tiktok:'TikTok',x:'X'};
const socialIcon:Record<string,any>={website:Globe,facebook:Facebook,youtube:Youtube,instagram:Instagram,tiktok:Globe,x:Globe};

export const CreatorEntityPage = () => {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const userId=String((user as any)?.id||(user as any)?._id||'');
  const [entity,setEntity]=useState<any>(null);
  const [posts,setPosts]=useState<any[]>([]);
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [editing,setEditing]=useState(false);
  const [form,setForm]=useState<any>({});
  const [notice,setNotice]=useState('');
  const load=async()=>{
    const [space,content]=await Promise.all([
      api.get('/creator-studio/entity/'+encodeURIComponent(id)),
      api.get('/posts/by/'+encodeURIComponent(entity?.type||'page')+'/'+encodeURIComponent(id)).catch(()=>null)
    ]);
    setEntity(space.data);
    const postData=content?.data;
    setPosts(Array.isArray(postData)?postData:Array.isArray(postData?.data)?postData.data:[]);
  };
  useEffect(()=>{let active=true;(async()=>{
    try{
      const space = await api.get('/creator-studio/entity/'+encodeURIComponent(id));
      const content = await api.get('/posts/by/'+encodeURIComponent(space.data?.type||'page')+'/'+encodeURIComponent(id)).catch(()=>null);
      if(!active)return;
      setEntity(space.data);
      const postData=content?.data;
      setPosts(Array.isArray(postData)?postData:Array.isArray(postData?.data)?postData.data:[]);
    }catch(e:any){if(active)setError(e?.response?.data?.message||'This creator space is unavailable.');}
    finally{if(active)setLoading(false);}
  })();return()=>{active=false;};},[id]);
  useEffect(()=>{if(!entity?._id)return;let active=true;(async()=>{try{const r=await api.get('/posts/by/'+encodeURIComponent(entity.type)+'/'+encodeURIComponent(entity._id));if(active)setPosts(Array.isArray(r.data)?r.data:Array.isArray(r.data?.data)?r.data.data:[]);}catch{if(active)setPosts([]);}})();return()=>{active=false;};},[entity?._id,entity?.type]);
  const activeMembers=entity?.members||[];
  const myMembership=activeMembers.find((m:any)=>String(m.userId?._id||m.userId)===userId);
  const myMember=myMembership?.status==='active'?myMembership:null;
  const membershipPending=myMembership?.status==='pending';
  const owner=String(entity?.ownerId?._id||entity?.ownerId||'')===userId;
  const admin=owner;
  const audienceCount=Number(entity?.type==='channel'
    ? (entity?.stats?.subscribersCount??activeMembers.filter((m:any)=>m.status==='active'&&m.role==='subscriber').length)
    : entity?.type==='group'
      ? (entity?.stats?.membersCount??activeMembers.filter((m:any)=>m.status==='active').length)
      : (entity?.stats?.followersCount??activeMembers.filter((m:any)=>m.status==='active'&&m.role!=='owner'&&m.role!=='admin').length));
  const renameAllowed=!entity?.nameChangedAt||Date.now()>=new Date(entity.nameChangedAt).getTime()+120*86400000;
  const renameDate=entity?.nameChangedAt?new Date(new Date(entity.nameChangedAt).getTime()+120*86400000).toLocaleDateString():null;
  const startEdit=()=>{setForm({name:entity.name,description:entity.description||'',bio:entity.bio||'',location:entity.location||'',visibility:entity.visibility||'public',avatarUrl:entity.avatarUrl||'',coverUrl:entity.coverUrl||'',socialLinks:{website:entity.socialLinks?.website||'',facebook:entity.socialLinks?.facebook||'',youtube:entity.socialLinks?.youtube||'',instagram:entity.socialLinks?.instagram||'',tiktok:entity.socialLinks?.tiktok||'',x:entity.socialLinks?.x||''}});setNotice('');setEditing(true);};
  const uploadAsset=async(kind:'avatarUrl'|'coverUrl',file?:File)=>{
    if(!file)return;
    setBusy(true);setNotice('');
    try{const data=new FormData();data.append('file',file);const response=await api.post('/videos/upload',data);const url=response.data?.url;if(!url)throw new Error('Upload returned no image URL');setForm((v:any)=>({...v,[kind]:url}));}
    catch(e:any){setNotice(e?.response?.data?.message||'Image upload failed.');}
    finally{setBusy(false);}
  };
  const save=async()=>{setBusy(true);setNotice('');try{const payload={...form};if(!renameAllowed)delete payload.name;const r=await api.patch('/creator-studio/entity/'+encodeURIComponent(id),payload);setEntity((old:any)=>({...old,...r.data}));setEditing(false);setNotice('Your creator space settings have been saved.');await load();}catch(e:any){setNotice(e?.response?.data?.message||'Could not save settings.');}finally{setBusy(false);}};
  const join=async()=>{setBusy(true);try{if(myMember){await api.delete('/creator-studio/entity/'+encodeURIComponent(id)+'/membership');}else{const r=await api.post('/creator-studio/entity/'+encodeURIComponent(id)+'/join');if(r.data?.pending){setNotice('Your request was sent to the group admins.');}else setNotice('You are now connected.');}await load();}catch(e:any){setNotice(e?.response?.data?.message||'Could not update membership.');}finally{setBusy(false);}};
  if(loading)return <div className="mx-auto max-w-4xl p-6 text-center text-slate-500">Loading creator space…</div>;
  if(error||!entity)return <div className="mx-auto max-w-4xl p-6"><Link to="/home" className="mb-4 inline-flex items-center gap-2"><ArrowLeft size={18}/> Back</Link><p className="rounded-xl bg-red-50 p-4 text-red-700">{error||'Creator space not found.'}</p></div>;
  const kind=entity.type==='channel'?'Channel':entity.type==='group'?'Group':'Page';
  const action=entity.type==='channel'?'Subscribe':entity.type==='group'?'Join group':'Follow';
  const cover=entity.coverUrl;
  return <main className="mx-auto min-h-screen max-w-5xl bg-slate-50 px-3 py-4 text-slate-900 dark:bg-slate-950 dark:text-white sm:px-5">
    <div className="mb-4 flex items-center justify-between"><Link to="/home" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 dark:text-slate-300"><ArrowLeft size={18}/> Home</Link>{admin&&<button onClick={startEdit} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold shadow-sm dark:border-slate-700 dark:bg-slate-900"><Pencil size={16}/> Edit {kind}</button>}</div>
    <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="relative h-48 bg-gradient-to-r from-indigo-700 via-blue-600 to-violet-600 sm:h-64">{cover&&<img src={cover} alt="" className="h-full w-full object-cover" onError={e=>{e.currentTarget.style.display='none';}}/>}<div className="absolute inset-0 bg-gradient-to-t from-black/25 to-transparent"/></div>
      <div className="relative px-4 pb-5 sm:px-7"><div className="relative z-10 -mt-16 flex flex-wrap items-end justify-between gap-4"><img src={entity.avatarUrl||fallback(entity)} onError={e=>{e.currentTarget.src=fallback(entity);}} alt={entity.name} className="h-32 w-32 shrink-0 rounded-full border-[5px] border-white bg-white object-cover shadow-xl dark:border-slate-900"/><div className="flex flex-wrap gap-2 pb-1">{!owner&&<button disabled={busy} onClick={()=>void join()} className={'inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-bold shadow-sm transition-colors disabled:opacity-60 '+((myMember||membershipPending)?'border-2 border-blue-500 bg-white text-blue-600 hover:bg-blue-50 dark:bg-slate-900 dark:text-blue-300':'bg-blue-600 text-white hover:bg-blue-700')}>{myMember?<UserCheck size={17}/>:<UserPlus size={17}/>} {membershipPending?'Requested':myMember?(entity.type==='channel'?'Subscribed':entity.type==='group'?'Joined':'Following'):action}</button>}</div></div>
        <div className="mt-4 flex flex-wrap items-start justify-between gap-3"><div><div className="flex items-center gap-2"><h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{entity.name}</h1>{entity.isVip&&(!entity.vipExpiresAt||new Date(entity.vipExpiresAt).getTime()>Date.now())&&<UserBadge type="vip" size={24}/ >}{entity.isCreatorCertified&&<UserBadge type="creator" size={24}/ >}{entity.verified&&<ShieldCheck className="text-blue-500" size={20}/ >}</div><p className="mt-1 text-xs font-bold uppercase tracking-[.18em] text-blue-600">{kind} · @{entity.slug}</p></div><div className="flex flex-wrap gap-4 text-sm text-slate-600 dark:text-slate-300"><span className="inline-flex items-center gap-1.5"><Users size={17}/><b>{audienceCount.toLocaleString()}</b> {entity.type==='channel'?'subscribers':entity.type==='group'?'members':'followers'}</span>{entity.location&&<span className="inline-flex items-center gap-1.5"><MapPin size={16}/>{entity.location}</span>}</div></div>
        {entity.bio&&<p className="mt-4 text-sm font-medium text-slate-700 dark:text-slate-200">{entity.bio}</p>}{entity.description&&<p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600 dark:text-slate-300">{entity.description}</p>}
        <div className="mt-4 flex flex-wrap items-center gap-2">{entity.visibility!=='public'&&<span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">{entity.visibility}</span>}{Object.entries(entity.socialLinks||{}).filter(([,v])=>!!v).map(([key,value]:any)=>{const Icon=socialIcon[key]||Globe;return <a key={key} href={value} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:border-blue-400 hover:text-blue-600 dark:border-slate-700 dark:text-slate-300"><Icon size={14}/>{socialLabels[key]||key}</a>;})}</div>
      </div>
    </section>
    {notice&&<p className="mt-3 rounded-xl bg-blue-50 p-3 text-sm text-blue-800 dark:bg-blue-950/40 dark:text-blue-200">{notice}</p>}
    <div className="mb-3 mt-6 flex items-center justify-between"><h2 className="text-xl font-extrabold">Posts</h2><span className="text-xs text-slate-500">{posts.length} publications</span></div>
    <div className="space-y-4">{posts.map(post=><PostCard key={post._id} post={post}/>)}{!posts.length&&<p className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">No published posts yet.</p>}</div>
    {editing&&<div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 p-3"><div className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl dark:bg-slate-900"><div className="mb-5 flex items-center justify-between"><div><h2 className="text-xl font-extrabold">Edit {kind}</h2><p className="text-xs text-slate-500">Manage your {kind.toLowerCase()} identity and audience settings.</p></div><button onClick={()=>setEditing(false)} className="rounded-xl p-2 hover:bg-slate-100 dark:hover:bg-slate-800"><X/></button></div>
      <div className="space-y-4"><label className="block text-sm font-semibold">Name<input disabled={!renameAllowed||!owner} value={form.name||''} onChange={e=>setForm((v:any)=>({...v,name:e.target.value}))} maxLength={80} className="mt-1 w-full rounded-xl border border-slate-200 bg-white p-3 disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-950"/></label>{!renameAllowed&&<p className="text-xs text-amber-600">Name change is available again on {renameDate}. Other settings can still be edited.</p>}
      <label className="block text-sm font-semibold">Bio<textarea rows={2} value={form.bio||''} onChange={e=>setForm((v:any)=>({...v,bio:e.target.value}))} className="mt-1 w-full rounded-xl border border-slate-200 p-3 dark:border-slate-700 dark:bg-slate-950"/></label><label className="block text-sm font-semibold">Description<textarea rows={4} value={form.description||''} onChange={e=>setForm((v:any)=>({...v,description:e.target.value}))} className="mt-1 w-full rounded-xl border border-slate-200 p-3 dark:border-slate-700 dark:bg-slate-950"/></label>
      <div className="grid gap-4 sm:grid-cols-2"><CreatorImageCropField label="Profile / icon image" shape="circle" value={form.avatarUrl} onCroppedFile={file=>uploadAsset('avatarUrl',file)}/><CreatorImageCropField label="Cover image" shape="cover" value={form.coverUrl} onCroppedFile={file=>uploadAsset('coverUrl',file)}/></div>
      <label className="block text-sm font-semibold">Location<input value={form.location||''} onChange={e=>setForm((v:any)=>({...v,location:e.target.value}))} placeholder="City, country or service area" className="mt-1 w-full rounded-xl border border-slate-200 p-3 dark:border-slate-700 dark:bg-slate-950"/></label>
      <label className="block text-sm font-semibold">Visibility<select value={form.visibility||'public'} onChange={e=>setForm((v:any)=>({...v,visibility:e.target.value}))} className="mt-1 w-full rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-950"><option value="public">Public</option><option value="private">Private</option><option value="hidden">Hidden / invite only</option></select></label>
      <div className="grid gap-3 sm:grid-cols-2">{['website','facebook','youtube','instagram','tiktok','x'].map(key=><label key={key} className="block text-sm font-semibold">{socialLabels[key]} URL<input value={form.socialLinks?.[key]||''} onChange={e=>setForm((v:any)=>({...v,socialLinks:{...v.socialLinks,[key]:e.target.value}}))} placeholder="https://" className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700 dark:bg-slate-950"/></label>)}</div>
      <div className="flex justify-end gap-2 pt-2"><button onClick={()=>setEditing(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold dark:border-slate-700">Cancel</button><button disabled={busy} onClick={()=>void save()} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-60"><Check size={16}/>{busy?'Saving…':'Save changes'}</button></div>
      </div></div></div>}
  </main>;
};

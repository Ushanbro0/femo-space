import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Users } from 'lucide-react';
import api from '../../lib/api';
import { PostCard } from '../../components/posts/PostCard';

export const CreatorEntityPage = () => {
  const { id = '' } = useParams();
  const [entity,setEntity]=useState<any>(null);
  const [posts,setPosts]=useState<any[]>([]);
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(true);
  useEffect(()=>{let active=true;(async()=>{
    try{
      const [space,content]=await Promise.all([
        api.get('/creator-studio/entity/'+encodeURIComponent(id)),
        api.get('/posts/by/'+encodeURIComponent('page')+'/'+encodeURIComponent(id)).catch(()=>null)
      ]);
      if(!active)return;
      setEntity(space.data);
      const postData=content?.data;
      setPosts(Array.isArray(postData)?postData:Array.isArray(postData?.data)?postData.data:[]);
    }catch(e:any){if(active)setError(e?.response?.data?.message||'This creator space is unavailable.');}
    finally{if(active)setLoading(false);}
  })();return()=>{active=false;};},[id]);
  useEffect(()=>{if(!entity?._id)return;let active=true;(async()=>{try{const r=await api.get('/posts/by/'+encodeURIComponent(entity.type)+'/'+encodeURIComponent(entity._id));if(active)setPosts(Array.isArray(r.data)?r.data:[]);}catch{if(active)setPosts([]);}})();return()=>{active=false;};},[entity?._id,entity?.type]);
  if(loading)return <div className="mx-auto max-w-3xl p-6 text-center">Loading creator space…</div>;
  if(error||!entity)return <div className="mx-auto max-w-3xl p-6"><Link to="/home" className="mb-4 inline-flex items-center gap-2"><ArrowLeft size={18}/> Back</Link><p className="rounded-xl bg-red-50 p-4 text-red-700">{error||'Creator space not found.'}</p></div>;
  const avatar=entity.avatarUrl||'https://api.dicebear.com/7.x/identicon/svg?seed='+encodeURIComponent(entity.slug||entity._id);
  return <main className="mx-auto min-h-screen max-w-3xl bg-slate-50 px-3 py-4 dark:bg-slate-950">
    <Link to="/home" className="mb-4 inline-flex items-center gap-2 text-sm font-semibold"><ArrowLeft size={18}/> Home</Link>
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="h-36 bg-gradient-to-r from-blue-700 to-violet-600 sm:h-48" style={entity.coverUrl?{backgroundImage:'url('+entity.coverUrl+')',backgroundSize:'cover',backgroundPosition:'center'}:{}}/>
      <div className="px-5 pb-5"><img src={avatar} alt={entity.name} className="-mt-12 h-24 w-24 rounded-2xl border-4 border-white bg-white object-cover dark:border-slate-900"/><div className="mt-3 flex items-center justify-between gap-3"><div><h1 className="text-2xl font-bold">{entity.name}</h1><p className="text-xs uppercase tracking-wide text-slate-500">{entity.type}</p></div><span className="inline-flex items-center gap-1 text-sm text-slate-500"><Users size={16}/>{(entity.members||[]).filter((m:any)=>m.status==='active').length}</span></div>{entity.description&&<p className="mt-3 whitespace-pre-wrap text-sm text-slate-600 dark:text-slate-300">{entity.description}</p>}</div>
    </section>
    <h2 className="my-4 text-lg font-bold">Posts</h2>
    <div className="space-y-4">{posts.map(post=><PostCard key={post._id} post={post}/>)}{!posts.length&&<p className="rounded-xl bg-white p-8 text-center text-sm text-slate-500 dark:bg-slate-900">No published posts yet.</p>}</div>
  </main>;
};

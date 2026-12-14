import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { Bell, Heart, MessageCircle, UserPlus, DollarSign, ShieldCheck, Trash2, CheckCheck, ArrowUpRight, Video, AtSign, X, Settings2, ChevronRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { API_BASE_URL } from '../config';
import { UserBadge } from '../components/common/UserBadge';

type Tab = 'all' | 'social' | 'following' | 'system' | 'monetization';
interface NotificationItem {
 _id:string; type:string; category:string; title:string; message:string; isRead:boolean; priority:string;
 createdAt:string; senderId?:string; senderName?:string; senderUsername?:string; senderAvatarUrl?:string;
 entityType?:string; entityId?:string; senderIsVip?:boolean; senderIsCreatorCertified?:boolean; details?:string | Record<string, unknown>;
}
const timeAgo=(value:string)=>{const seconds=Math.max(0,Math.floor((Date.now()-new Date(value).getTime())/1000));if(seconds<60)return 'Just now';if(seconds<3600)return Math.floor(seconds/60)+'m';if(seconds<86400)return Math.floor(seconds/3600)+'h';if(seconds<7*86400)return Math.floor(seconds/86400)+'d';return new Date(value).toLocaleDateString();};

export const Notifications=()=>{
 const {t}=useTranslation(); const {token}=useAuth(); const navigate=useNavigate();
 const [tab,setTab]=useState<Tab>('all'); const [items,setItems]=useState<NotificationItem[]>([]);
 const [loading,setLoading]=useState(true); const [detail,setDetail]=useState<NotificationItem|null>(null);
 const [busy,setBusy]=useState(false); const [showFullDetails,setShowFullDetails]=useState(false);
 const headers={Authorization:`Bearer ${token}`};
 const load=async()=>{setLoading(true);try{
   const response=await fetch(`${API_BASE_URL}/notifications?category=all`,{headers});
   if(response.ok){const data=await response.json();setItems(Array.isArray(data)?data:[]);}
 }catch(e){console.error('Notifications load failed',e);}finally{setLoading(false);}};
 useEffect(()=>{void load();},[token]);
 const visible=items.filter(n=>tab==='all'||(tab==='social'&&['social','community'].includes(n.category))||(tab==='following'&&n.type==='new_content')||(tab==='system'&&n.category==='system')||(tab==='monetization'&&['monetization','business'].includes(n.category)));
 const unread=items.filter(n=>!n.isRead).length;
 const markRead=async(n:NotificationItem)=>{if(n.isRead)return;try{await fetch(`${API_BASE_URL}/notifications/${n._id}/read`,{method:'POST',headers});setItems(old=>old.map(x=>x._id===n._id?{...x,isRead:true}:x));window.dispatchEvent(new Event('femo:notification-refresh'));}catch(e){console.error(e);}};
 const markAll=async()=>{setBusy(true);try{const r=await fetch(`${API_BASE_URL}/notifications/read-all`,{method:'POST',headers});if(r.ok){setItems(old=>old.map(n=>({...n,isRead:true})));window.dispatchEvent(new Event('femo:notification-refresh'));}}finally{setBusy(false);}};
 const remove=async(id:string)=>{try{const r=await fetch(`${API_BASE_URL}/notifications/${id}`,{method:'DELETE',headers});if(r.ok)setItems(old=>old.filter(n=>n._id!==id));}catch(e){console.error(e);}};
 const goToTarget=(n:NotificationItem)=>{
   const type=(n.type||'').toLowerCase();const title=(n.title||'').toLowerCase();const message=(n.message||'').toLowerCase();
   if(n.entityType==='verification'||/verification|kyc|identity|document/.test(type+' '+title+' '+message)){
     navigate(/kyc|identity|document/.test(type+' '+title+' '+message)?'/monetization/kyc':`/verify/contact?type=${/phone|mobile/.test(type+' '+title+' '+message)?'phone':'email'}`);return;
   }
   if(type==='follow'&&n.senderUsername){navigate('/profile/'+encodeURIComponent(n.senderUsername));return;}
   if(n.entityId&&['post','comment','reply'].includes(type)||n.entityId&&n.entityType==='post'){navigate('/home?post='+encodeURIComponent(n.entityId));return;}
   if(n.entityId&&['video','reel'].includes(n.entityType||'')){navigate('/videos?video='+encodeURIComponent(n.entityId)+'&tab='+(n.entityType==='reel'?'reels':'videos'));return;}
   if(type==='message'&&n.entityId){navigate('/chat?chat='+encodeURIComponent(n.entityId));return;}
   if(n.senderUsername&&['follow','mention'].includes(type)){navigate('/profile/'+encodeURIComponent(n.senderUsername));return;}
   setDetail(n);
 };
 const open=async(n:NotificationItem)=>{await markRead(n);setShowFullDetails(false);goToTarget(n);};
 const isRoleUpdate=(n:NotificationItem)=>/role.?updated|roles updated|role_update/i.test((n.type||'')+' '+(n.title||''));
 const displayMessage=(n:NotificationItem)=>isRoleUpdate(n)?'Your account roles were updated by the FemoSpace Team. Select View details to read the complete update statement.':n.message;
 const rawStatement=(n:NotificationItem)=>{const value=n.details;if(typeof value==='string')return value;if(value&&typeof value==='object')return Object.entries(value).map(([key,val])=>`${key}: ${typeof val==='string'?val:JSON.stringify(val)}`).join('\\n');return n.message;};
 const statementData=(n:NotificationItem)=>{let text=rawStatement(n).replace(/\\r\\n/g,'\n').replace(/\\n/g,'\n').replace(/\\r/g,'\n');const avatarMatch=text.match(/Avatar image URL:\s*(data:image[^;]+;base64,[A-Za-z0-9+/=]+)/);const avatar=avatarMatch?.[1]||'';text=text.replace(/[\r\n]?Avatar image URL:\s*[^\r\n]*/g,'');const translations:[RegExp,string][]=[[/වෙනස පිළිබඳ සම්පූර්ණ විස්තරය:/g,'Change summary:'],[/පෙර අගය:/g,'Previous value:'],[/නව අගය:/g,'New value:'],[/ඔබගේ වර්තමාන FemoSpace ගිණුම් විස්තර:/g,'Your current FemoSpace account details:']];for(const [pattern,label] of translations)text=text.replace(pattern,label);text=text.replace(/\[\s*"?([a-zA-Z0-9_-]+)"?\s*(?:,\s*"?([a-zA-Z0-9_-]+)"?\s*)*\]/g,match=>{try{return JSON.parse(match).join(', ')}catch{return match}});text=text.replace(/Phone:\s*(\+\d+)\s+\1\s*/g,'Phone: $1 ');return {text:text.trim(),avatar};};
 const icon=(n:NotificationItem)=>{if(n.type==='like')return <Heart size={20} className="fill-rose-500 text-rose-500"/>;if(n.type==='follow')return <UserPlus size={20} className="text-blue-600"/>;if(n.type==='message'||n.type==='comment'||n.type==='reply')return <MessageCircle size={20} className="text-emerald-600"/>;if(n.type==='new_content')return <Video size={20} className="text-violet-600"/>;if(n.category==='monetization')return <DollarSign size={20} className="text-amber-600"/>;if(n.category==='system')return <ShieldCheck size={20} className="text-orange-500"/>;if(n.type==='mention')return <AtSign size={20} className="text-blue-600"/>;return <Bell size={20} className="text-blue-600"/>;};
 const tabs:{id:Tab;label:string}[]=[{id:'all',label:t('notifications.all','All')},{id:'social',label:'Social'},{id:'following',label:'Following'},{id:'system',label:'System'},{id:'monetization',label:'Monetization'}];
 return <main className="min-h-screen w-full bg-[#f0f2f5] px-0 pb-24 pt-3 text-[#1c1e21] dark:bg-[#0b1220] dark:text-slate-100 sm:px-4 sm:pt-6">
  <section className="mx-auto max-w-2xl overflow-hidden bg-white shadow-sm dark:bg-[#111c2e] sm:rounded-2xl sm:border sm:border-gray-200 dark:sm:border-slate-800">
   <header className="border-b border-gray-100 px-4 pb-3 pt-5 dark:border-slate-800 sm:px-5">
    <div className="flex items-center justify-between gap-3"><div><div className="flex items-center gap-2"><h1 className="text-[25px] font-extrabold tracking-tight">{t('notifications.title','Notifications')}</h1>{unread>0&&<span className="rounded-full bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white">{unread} new</span>}</div><p className="mt-1 text-sm text-gray-500 dark:text-slate-400">Your latest Femo Space updates</p></div><button onClick={()=>void markAll()} disabled={!unread||busy} className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-2 text-xs font-bold text-blue-600 hover:bg-blue-50 disabled:opacity-40 dark:text-blue-400 dark:hover:bg-blue-950/40"><CheckCheck size={16}/>Mark all read</button></div>
    <div className="mt-5 flex gap-2 overflow-x-auto pb-1">{tabs.map(x=><button key={x.id} onClick={()=>setTab(x.id)} className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition ${tab===x.id?'bg-blue-600 text-white shadow-sm':'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'}`}>{x.label}</button>)}</div>
   </header>
   {loading?<div className="space-y-3 p-4">{[1,2,3,4].map(i=><div key={i} className="h-20 animate-pulse rounded-xl bg-gray-100 dark:bg-slate-800"/>)}</div>:
   visible.length?<div className="divide-y divide-gray-100 dark:divide-slate-800">{visible.map(n=><motion.article key={n._id} initial={{opacity:0,y:5}} animate={{opacity:1,y:0}} className={`group relative flex cursor-pointer items-start gap-3 px-4 py-4 transition-colors hover:bg-gray-50 dark:hover:bg-slate-800/60 sm:px-5 ${!n.isRead?'bg-blue-50/65 dark:bg-blue-950/25':''}`} onClick={()=>void open(n)}>
    <div className="relative mt-0.5 h-12 w-12 shrink-0">{n.senderAvatarUrl?<img src={n.senderAvatarUrl} alt="" className="h-12 w-12 rounded-full border border-gray-100 object-cover dark:border-slate-700"/>:<div className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 dark:bg-slate-800">{icon(n)}</div>}<span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-white shadow-sm dark:border-[#111c2e] dark:bg-[#111c2e]">{icon(n)}</span>{(n.senderIsVip||n.senderIsCreatorCertified)&&<span className="absolute -top-1 -right-1 flex items-center gap-0.5 rounded-full bg-white/95 p-0.5 shadow dark:bg-[#111c2e]">{n.senderIsVip&&<UserBadge type="vip" size={14}/ >}{n.senderIsCreatorCertified&&<UserBadge type="creator" size={14}/>}</span>}</div>
    <div className="min-w-0 flex-1"><div className="flex items-start justify-between gap-2"><p className="text-[14px] leading-5"><strong className="font-bold text-gray-900 dark:text-white">{n.senderName||n.title}</strong>{n.senderName&&<span className="text-gray-700 dark:text-slate-300"> · {n.title}</span>}</p><time className="shrink-0 pt-0.5 text-[11px] text-gray-400">{timeAgo(n.createdAt)}</time></div><p className="mt-1 line-clamp-2 text-[13px] leading-5 text-gray-600 dark:text-slate-300">{displayMessage(n)}</p><div className="mt-2 flex items-center gap-3"><span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400">View update <ChevronRight size={13} className="inline"/></span>{!n.isRead&&<span className="h-2.5 w-2.5 rounded-full bg-blue-600" aria-label="Unread"/>}</div></div>
    <button aria-label="Delete notification" onClick={e=>{e.stopPropagation();void remove(n._id);}} className="rounded-full p-2 text-gray-400 opacity-100 hover:bg-rose-50 hover:text-rose-600 sm:opacity-0 sm:group-hover:opacity-100"><Trash2 size={16}/></button>
   </motion.article>)}</div>:
   <div className="flex flex-col items-center px-6 py-16 text-center"><div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-blue-50 text-blue-500 dark:bg-slate-800"><Bell size={30}/></div><h2 className="text-lg font-bold">You're all caught up</h2><p className="mt-1 max-w-xs text-sm text-gray-500 dark:text-slate-400">When people interact with you, updates will appear here.</p></div>}
  </section>
  <AnimatePresence>{detail&&<motion.div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} onClick={()=>setDetail(null)}><motion.section initial={{y:18,scale:.97}} animate={{y:0,scale:1}} exit={{y:18,scale:.97}} onClick={e=>e.stopPropagation()} className="w-full max-w-md rounded-3xl bg-white p-5 shadow-2xl dark:bg-[#142136]"><div className="flex items-center justify-between"><h2 className="text-lg font-extrabold">{detail.title}</h2><button onClick={()=>setDetail(null)} className="rounded-full p-2 hover:bg-gray-100 dark:hover:bg-slate-800"><X size={19}/></button></div><p className="mt-4 text-sm leading-6 text-gray-600 dark:text-slate-300">{displayMessage(detail)}</p>{showFullDetails&&<div className="mt-4 max-h-[52vh] overflow-y-auto rounded-2xl border border-gray-200 bg-gradient-to-b from-slate-50 to-white p-4 text-sm leading-6 text-gray-700 shadow-inner dark:border-slate-700 dark:from-slate-900 dark:to-slate-950 dark:text-slate-200"><div className="mb-3 flex items-center gap-3 border-b border-gray-200 pb-3 dark:border-slate-700">{statementData(detail).avatar?<img src={statementData(detail).avatar} alt="User profile" className="h-14 w-14 shrink-0 rounded-full border-2 border-white object-cover shadow-md dark:border-slate-700"/>:<div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-blue-100 text-lg font-bold text-blue-700 dark:bg-blue-900 dark:text-blue-200">F</div>}<div><p className="font-bold text-gray-900 dark:text-white">FemoSpace account update</p><p className="text-xs text-gray-500 dark:text-slate-400">Complete change statement</p></div></div><pre className="whitespace-pre-wrap break-words font-sans text-[13px] leading-6">{statementData(detail).text}</pre></div>}<p className="mt-3 text-xs text-gray-400">{new Date(detail.createdAt).toLocaleString()}</p><button onClick={()=>setShowFullDetails(true)} disabled={showFullDetails} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 font-bold text-white disabled:cursor-default disabled:opacity-70">{showFullDetails?'Full statement':'View details'} <ArrowUpRight size={17}/></button></motion.section></motion.div>}</AnimatePresence>
 </main>;
};

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { Bell, Heart, MessageCircle, UserPlus, DollarSign, ShieldAlert, Trash2, Filter, Settings as SettingsIcon, ChevronRight, Info, ArrowRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { API_BASE_URL } from '../config';

type NotifCategory = 'all' | 'mentions' | 'follows' | 'monetization' | 'system';
interface NotificationItem { _id: string; type: string; category: string; title: string; message: string; isRead: boolean; priority: string; createdAt: string; senderId?: string; entityType?: string; entityId?: string; }

export const Notifications = () => {
  const { t } = useTranslation();
  const { token } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<NotifCategory>('all');
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const fetchNotifications = async (category: NotifCategory) => {
    setLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/notifications?category=${category}`, { headers: { Authorization: `Bearer ${token}` } });
      if (response.ok) setNotifications(await response.json());
    } catch (err) { console.error('Failed to fetch notifications:', err); }
    finally { setLoading(false); }
  };
  useEffect(() => { void fetchNotifications(activeTab); }, [activeTab, token]);
  const markRead = async (id: string) => {
    try { await fetch(`${API_BASE_URL}/notifications/${id}/read`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } }); setNotifications(prev => prev.map(n => n._id === id ? { ...n, isRead: true } : n)); }
    catch (err) { console.error(err); }
  };
  const deleteNotification = async (id: string) => {
    try { const response = await fetch(`${API_BASE_URL}/notifications/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }); if (response.ok) setNotifications(prev => prev.filter(n => n._id !== id)); }
    catch (err) { console.error(err); }
  };
  const openNotification = async (notif: NotificationItem) => {
    if (!notif.isRead) await markRead(notif._id);
    if (notif.entityType === 'verification' || /verification|kyc|identity|document/i.test(`${notif.type} ${notif.title} ${notif.message}`)) {
      navigate(notif.type.toLowerCase().includes('kyc') || /kyc|identity|document/i.test(`${notif.title} ${notif.message}`) ? '/monetization/kyc' : `/verify/contact?type=${notif.type.toLowerCase().includes('phone') ? 'phone' : 'email'}`);
    }
  };
  const getIcon = (category: string, type: string) => {
    if (category === 'social') { if (type === 'like') return <Heart size={20} className="text-red-500 fill-red-500"/>; if (type === 'follow') return <UserPlus size={20} className="text-blue-500"/>; return <MessageCircle size={20} className="text-green-500"/>; }
    if (category === 'monetization') return <DollarSign size={20} className="text-yellow-500"/>;
    if (category === 'system') return <ShieldAlert size={20} className="text-orange-500"/>;
    return <Bell size={20} className="text-gray-400"/>;
  };
  const tabs = [{id:'all',label:t('notifications.all','All')},{id:'mentions',label:t('notifications.mentions','Mentions')},{id:'follows',label:t('notifications.follows','Follows')},{id:'monetization',label:t('notifications.monetization','Monetization')},{id:'system',label:t('notifications.system','System')}];
  return <div className="flex min-h-screen max-w-2xl mx-auto flex-col border-x border-gray-100 bg-white dark:border-gray-800 dark:bg-[#0f172a]">
    <div className="sticky top-0 z-20 border-b border-gray-100 bg-white/80 p-4 backdrop-blur-md dark:border-gray-800 dark:bg-[#0f172a]/80">
      <div className="mb-6 flex items-center justify-between"><h1 className="flex items-center gap-2 text-2xl font-black dark:text-white">{t('notifications.title','Notifications')}{notifications.filter(n=>!n.isRead).length>0&&<span className="rounded-full bg-red-500 px-2 py-0.5 text-[10px] text-white">{notifications.filter(n=>!n.isRead).length} {t('notifications.new','NEW')}</span>}</h1><div className="flex gap-2"><button className="rounded-full p-2 text-gray-500 transition-colors hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-800"><SettingsIcon size={20}/></button><button className="rounded-full p-2 text-gray-500 transition-colors hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-800"><Filter size={20}/></button></div></div>
      <div className="no-scrollbar flex gap-2 overflow-x-auto pb-2">{tabs.map(tab=><button key={tab.id} onClick={()=>setActiveTab(tab.id as NotifCategory)} className={`whitespace-nowrap rounded-xl px-4 py-2 text-sm font-bold transition-all ${activeTab===tab.id?'bg-blue-600 text-white shadow-lg shadow-blue-500/20':'text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-800'}`}>{tab.label}</button>)}</div>
    </div>
    <div className="flex-1">{loading?<div className="flex flex-col gap-4 p-4">{[1,2,3,4].map(i=><div key={i} className="h-24 animate-pulse rounded-2xl bg-gray-50 dark:bg-gray-800/50"/>)}</div>:<div className="flex flex-col"><AnimatePresence mode="popLayout">{notifications.length>0?notifications.map(notif=><motion.div key={notif._id} layout initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} exit={{opacity:0,scale:0.9}} className={`group relative flex cursor-pointer gap-4 border-b border-gray-50 p-4 transition-all hover:bg-gray-50/50 dark:border-gray-800/50 dark:hover:bg-gray-800/30 ${!notif.isRead?'bg-blue-50/30 dark:bg-blue-900/10':''}`} onClick={()=>void openNotification(notif)}>
      <div className="relative shrink-0"><div className={`flex h-12 w-12 items-center justify-center rounded-2xl ${notif.category==='system'?'bg-orange-100 dark:bg-orange-900/20':notif.category==='monetization'?'bg-yellow-100 dark:bg-yellow-900/20':'bg-blue-100 dark:bg-blue-900/20'}`}>{getIcon(notif.category,notif.type)}</div>{!notif.isRead&&<div className="absolute -right-1 -top-1 h-3 w-3 rounded-full border-2 border-white bg-blue-600 dark:border-[#0f172a]"/>}</div>
      <div className="flex flex-1 flex-col gap-1"><div className="flex items-start justify-between"><h3 className={`text-sm font-bold ${notif.isRead?'text-gray-700 dark:text-gray-300':'text-gray-900 dark:text-white'}`}>{notif.title}</h3><span className="text-[10px] font-medium text-gray-400">{new Date(notif.createdAt).toLocaleString()}</span></div><p className="text-xs leading-relaxed text-gray-500 dark:text-gray-400">{notif.message}</p>{notif.entityType==='verification'&&<span className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-blue-600 dark:text-blue-400">Open verification <ArrowRight size={13}/></span>}</div>
      <div className="flex shrink-0 items-center opacity-0 transition-opacity group-hover:opacity-100"><button onClick={e=>{e.stopPropagation();void deleteNotification(notif._id);}} className="rounded-xl p-2 text-gray-400 hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-900/20"><Trash2 size={18}/></button></div>
    </motion.div>):<div className="flex flex-col items-center justify-center px-8 py-20 text-center"><div className="mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-gray-50 text-gray-300 dark:bg-gray-800/50"><Bell size={40}/></div><h2 className="mb-2 text-xl font-bold dark:text-white">{t('notifications.noNotifs','No notifications yet')}</h2><p className="text-sm text-gray-500 dark:text-gray-400">{t('notifications.noNotifsSubtitle',"When people interact with your content or there are system updates, they'll show up here.")}</p></div>}</AnimatePresence></div>}</div>
  </div>;
};

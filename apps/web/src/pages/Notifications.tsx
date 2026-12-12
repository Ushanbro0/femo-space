import { useCallback, useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Bell, Heart, MessageCircle, UserPlus, DollarSign, ShieldAlert, Trash2, CheckCheck, FileVideo, AtSign } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { API_BASE_URL } from '../config';

type NotifCategory = 'all' | 'social' | 'content' | 'system' | 'monetization';
interface NotificationItem {
    _id: string; type: string; category: string; title: string; message: string;
    isRead: boolean; priority: string; createdAt: string; senderId?: string;
    senderName?: string; senderUsername?: string; senderAvatarUrl?: string;
    entityType?: string; entityId?: string;
}

export const Notifications = () => {
    const { t } = useTranslation();
    const { token } = useAuth();
    const navigate = useNavigate();
    const [activeTab, setActiveTab] = useState<NotifCategory>('all');
    const [notifications, setNotifications] = useState<NotificationItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [unreadCount, setUnreadCount] = useState(0);

    const authHeaders = { Authorization: `Bearer ${token}` };
    const refreshUnread = useCallback(async () => {
        try {
            const response = await fetch(`${API_BASE_URL}/notifications/unread-count`, { headers: authHeaders });
            if (response.ok) setUnreadCount(Number((await response.json()).count) || 0);
        } catch (error) { console.error('Unable to refresh notification count', error); }
    }, [token]);

    const fetchNotifications = useCallback(async (category: NotifCategory, showLoading = true) => {
        if (showLoading) setLoading(true);
        try {
            const response = await fetch(`${API_BASE_URL}/notifications?category=${category}`, { headers: authHeaders });
            if (response.ok) setNotifications(await response.json());
        } catch (error) { console.error('Failed to fetch notifications:', error); }
        finally { if (showLoading) setLoading(false); }
    }, [token]);

    useEffect(() => { fetchNotifications(activeTab); }, [activeTab, fetchNotifications]);
    useEffect(() => {
        refreshUnread();
        const timer = window.setInterval(() => { fetchNotifications(activeTab, false); refreshUnread(); }, 10000);
        return () => window.clearInterval(timer);
    }, [activeTab, fetchNotifications, refreshUnread]);

    const markRead = async (id: string) => {
        try {
            const response = await fetch(`${API_BASE_URL}/notifications/${id}/read`, { method: 'POST', headers: authHeaders });
            if (response.ok) {
                setNotifications(prev => prev.map(item => item._id === id ? { ...item, isRead: true } : item));
                setUnreadCount(count => Math.max(0, count - 1));
                window.dispatchEvent(new Event('femo:notification-refresh'));
            }
        } catch (error) { console.error(error); }
    };

    const markAllRead = async () => {
        try {
            const response = await fetch(`${API_BASE_URL}/notifications/read-all`, { method: 'POST', headers: authHeaders });
            if (response.ok) {
                setNotifications(prev => prev.map(item => ({ ...item, isRead: true })));
                setUnreadCount(0);
                window.dispatchEvent(new Event('femo:notification-refresh'));
            }
        } catch (error) { console.error(error); }
    };

    const deleteNotification = async (id: string) => {
        try {
            const response = await fetch(`${API_BASE_URL}/notifications/${id}`, { method: 'DELETE', headers: authHeaders });
            if (response.ok) {
                const removed = notifications.find(item => item._id === id);
                setNotifications(prev => prev.filter(item => item._id !== id));
                if (removed && !removed.isRead) setUnreadCount(count => Math.max(0, count - 1));
                window.dispatchEvent(new Event('femo:notification-refresh'));
            }
        } catch (error) { console.error(error); }
    };

    const openNotification = async (item: NotificationItem) => {
        if (!item.isRead) await markRead(item._id);
        if (item.type === 'email_verification_requested') navigate('/verify/contact?type=email');
        else if (item.type === 'phone_verification_requested') navigate('/verify/contact?type=phone');
        else if (
            item.type === 'kyc_verification_requested' ||
            item.type === 'additional_document_required' ||
            item.type === 'kyc_additional_documents_requested' ||
            item.type === 'additional_kyc_documents_required' ||
            item.type === 'kyc_rejected' ||
            item.type === 'kyc_approved' ||
            item.type === 'document_resubmission_required' ||
            /kyc|identity|document/i.test(`${item.title} ${item.message}`)
        ) navigate('/monetization/kyc');
        else if (item.entityType === 'chat') navigate('/chat');
        else if (item.entityType === 'video' || item.entityType === 'reel' || item.entityType === 'live') navigate('/videos');
        else if (item.entityType === 'post') navigate('/home');
        else if (item.senderUsername) navigate(`/profile/${encodeURIComponent(item.senderUsername)}`);
    };

    const relativeTime = (date: string) => {
        const timestamp = new Date(date).getTime();
        if (!Number.isFinite(timestamp)) return '';
        const seconds = Math.round((timestamp - Date.now()) / 1000);
        const units: [Intl.RelativeTimeFormatUnit, number][] = [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]];
        const formatter = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
        for (const [unit, size] of units) if (Math.abs(seconds) >= size) return formatter.format(Math.round(seconds / size), unit);
        return formatter.format(seconds, 'second');
    };

    const getIcon = (item: NotificationItem) => {
        if (item.type === 'follow') return <UserPlus size={19} className="text-blue-500" />;
        if (item.type === 'like') return <Heart size={19} className="text-red-500 fill-red-500" />;
        if (item.type === 'comment' || item.type === 'reply' || item.type === 'message') return <MessageCircle size={19} className="text-green-500" />;
        if (item.type === 'mention') return <AtSign size={19} className="text-purple-500" />;
        if (item.category === 'content') return <FileVideo size={19} className="text-blue-500" />;
        if (item.category === 'monetization') return <DollarSign size={19} className="text-amber-500" />;
        if (item.category === 'system') return <ShieldAlert size={19} className="text-orange-500" />;
        return <Bell size={19} className="text-gray-500" />;
    };

    const tabs = [
        { id: 'all', label: t('notifications.all', 'All') },
        { id: 'social', label: 'Social' },
        { id: 'content', label: 'Following' },
        { id: 'system', label: t('notifications.system', 'System') },
        { id: 'monetization', label: t('notifications.monetization', 'Monetization') },
    ];

    return (
        <div className="mx-auto flex min-h-screen w-full max-w-2xl flex-col border-x border-gray-100 bg-white dark:border-gray-800 dark:bg-[#0f172a]">
            <header className="sticky top-0 z-20 border-b border-gray-100 bg-white/90 p-4 backdrop-blur-md dark:border-gray-800 dark:bg-[#0f172a]/90">
                <div className="mb-5 flex items-center justify-between gap-3">
                    <div>
                        <h1 className="flex items-center gap-2 text-2xl font-black text-gray-900 dark:text-white">{t('notifications.title', 'Notifications')}
                            {unreadCount > 0 && <span className="rounded-full bg-red-500 px-2 py-0.5 text-[10px] text-white">{unreadCount > 99 ? '99+' : unreadCount} NEW</span>}
                        </h1>
                        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">Updates from your Femo Space activity</p>
                    </div>
                    <button onClick={markAllRead} disabled={!unreadCount} className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-blue-600 hover:bg-blue-50 disabled:opacity-40 dark:text-blue-400 dark:hover:bg-blue-900/20">
                        <CheckCheck size={16} /> Mark all read
                    </button>
                </div>
                <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                    {tabs.map(tab => <button key={tab.id} onClick={() => setActiveTab(tab.id as NotifCategory)}
                        className={`whitespace-nowrap rounded-xl px-4 py-2 text-sm font-bold transition-all ${activeTab === tab.id ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20' : 'text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-800'}`}>
                        {tab.label}
                    </button>)}
                </div>
            </header>
            <main className="flex-1">
                {loading ? <div className="flex flex-col gap-3 p-4">{[1,2,3,4].map(i => <div key={i} className="h-20 animate-pulse rounded-2xl bg-gray-100 dark:bg-gray-800" />)}</div> :
                    <div className="flex flex-col">
                        <AnimatePresence mode="popLayout">
                            {notifications.length ? notifications.map(item => <motion.article key={item._id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 20 }}
                                onClick={() => openNotification(item)} className={`group relative flex cursor-pointer gap-3 border-b border-gray-100 p-4 transition-colors hover:bg-gray-50 dark:border-gray-800 dark:hover:bg-gray-800/40 ${!item.isRead ? 'bg-blue-50/50 dark:bg-blue-950/20' : ''}`}>
                                <div className="relative shrink-0">
                                    {item.senderAvatarUrl ? <img src={item.senderAvatarUrl} alt="" className="h-11 w-11 rounded-full border border-gray-200 object-cover dark:border-gray-700" /> :
                                        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-blue-50 dark:bg-blue-900/30">{getIcon(item)}</div>}
                                    <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-white dark:border-[#0f172a] dark:bg-gray-900">{getIcon(item)}</span>
                                </div>
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-start justify-between gap-2">
                                        <h3 className={`text-sm font-bold ${item.isRead ? 'text-gray-700 dark:text-gray-300' : 'text-gray-950 dark:text-white'}`}>{item.title}</h3>
                                        <time className="shrink-0 text-[11px] text-gray-400">{relativeTime(item.createdAt)}</time>
                                    </div>
                                    <p className="mt-1 text-sm leading-relaxed text-gray-600 dark:text-gray-400">{item.message}</p>
                                    {item.senderName && <p className="mt-1 text-xs font-semibold text-blue-600 dark:text-blue-400">{item.senderName}{item.senderUsername ? ` · @${item.senderUsername}` : ''}</p>}
                                </div>
                                {!item.isRead && <span className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-blue-600" />}
                                <button aria-label="Delete notification" onClick={event => { event.stopPropagation(); deleteNotification(item._id); }} className="absolute bottom-2 right-2 rounded-lg p-1.5 text-gray-400 opacity-0 transition hover:bg-red-50 hover:text-red-500 group-hover:opacity-100 dark:hover:bg-red-900/20"><Trash2 size={15} /></button>
                            </motion.article>) :
                            <div className="flex flex-col items-center px-8 py-24 text-center">
                                <div className="mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-gray-100 text-gray-400 dark:bg-gray-800"><Bell size={36} /></div>
                                <h2 className="mb-2 text-lg font-bold text-gray-900 dark:text-white">{t('notifications.noNotifs', 'No notifications yet')}</h2>
                                <p className="text-sm text-gray-500 dark:text-gray-400">New followers, likes, comments, messages and Femo Space updates will appear here.</p>
                            </div>}
                        </AnimatePresence>
                    </div>}
            </main>
        </div>
    );
};

import React, { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate, Outlet } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import styles from './Layout.module.css';
import {
    UserCircle
} from 'lucide-react';
import { UserBadge } from '../common/UserBadge';
import api from '../../lib/api';

interface MainLayoutProps {
    children?: React.ReactNode;
}

export const MainLayout: React.FC<MainLayoutProps> = ({ children }) => {
    const { user } = useAuth();
    const location = useLocation();
    const navigate = useNavigate();
    const path = location.pathname;
    const [unreadChatCount, setUnreadChatCount] = useState(0);
    const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);
    const refreshUnreadNotificationCount = useCallback(async () => {
        try {
            const response = await api.get('/notifications/unread-count');
            setUnreadNotificationCount(Math.max(0, Number(response.data?.count) || 0));
        } catch (error) { console.warn('Could not refresh unread notification count', error); }
    }, []);
    const refreshUnreadChatCount = useCallback(async () => {
        const userId = String(user?.id || (user as any)?._id || '');
        if (!userId) { setUnreadChatCount(0); return; }
        try {
            const response = await api.get('/chat');
            const unwrapChats = (value: any, depth = 0): any[] => {
                if (depth > 6 || value == null) return [];
                if (Array.isArray(value)) return value;
                if (typeof value !== 'object') return [];
                for (const key of ['chats', 'items', 'data', 'result', 'results']) {
                    const rows = unwrapChats(value[key], depth + 1);
                    if (rows.length || Array.isArray(value[key])) return rows;
                }
                return [];
            };
            const chats = unwrapChats(response.data);
            const total = chats.reduce((sum: number, chat: any) => {
                const counts = chat?.unreadCounts;
                let unread: any = 0;
                if (counts instanceof Map) unread = counts.get(userId);
                else if (counts && typeof counts === 'object') unread = counts[userId] ?? counts[String(userId)];
                return sum + Math.max(0, Number(unread) || 0);
            }, 0);
            setUnreadChatCount(total);
        } catch (error) { console.warn('Could not refresh unread chat count', error); }
    }, [user?.id, (user as any)?._id]);

    useEffect(() => {
        refreshUnreadChatCount();
        refreshUnreadNotificationCount();
        const chatTimer = window.setInterval(refreshUnreadChatCount, 15000);
        const notificationTimer = window.setInterval(refreshUnreadNotificationCount, 10000);
        const onChatRefresh = () => refreshUnreadChatCount();
        const onNotificationRefresh = () => refreshUnreadNotificationCount();
        window.addEventListener('femo:chat-unread-refresh', onChatRefresh);
        window.addEventListener('femo:notification-refresh', onNotificationRefresh);
        return () => {
            window.clearInterval(chatTimer);
            window.clearInterval(notificationTimer);
            window.removeEventListener('femo:chat-unread-refresh', onChatRefresh);
            window.removeEventListener('femo:notification-refresh', onNotificationRefresh);
        };
    }, [refreshUnreadChatCount, refreshUnreadNotificationCount]);

    // Render logic configuration
    const isProfile = path.startsWith('/profile');
    const isMenu = path === '/menu';
    const showTopBar = !isProfile && !isMenu;

    const isActive = (route: string) => {
        if (route === '/home') return path === '/home' || path === '/feed';
        return path.startsWith(route);
    };

    const navItems = [
        { id: 'home', light: 'home_light_mode_icon.png', dark: 'home_dark_mode_icon.png', label: 'Home', route: '/home' },
        { id: 'videos', light: 'video_light_mode_icon.png', dark: 'video_dark_mode_icon.png', label: 'Videos', route: '/videos' },
        { id: 'chat', light: 'messages_light_mode_icon.png', dark: 'massages_dark_mode_icon.png', label: 'Chat', route: '/chat', badge: unreadChatCount },
        { id: 'notifications', light: 'notification_light_mode_icon.png', dark: 'notification_dark_mode_icon.png', label: 'Notifications', route: '/notifications', badge: unreadNotificationCount },
        { id: 'marketplace', light: 'marketplace_light_mode_icon.png', dark: 'marketplace_dark_mode_icon.png', label: 'Marketplace', route: '/marketplace' },
        { id: 'menu', light: 'menu_light_mode_icon.png', dark: 'menu_dark_mode_icon.png', label: 'Menu', route: '/menu' },
    ];

    return (
        <div className={styles.layoutContainer}>

            {/* TOP BAR */}
            {showTopBar && (
                <header className={styles.topBar}>
                    <div className={styles.logoPart} onClick={() => navigate('/home')}>
                        <img src="/icons/Favicon.png" alt="Logo" className={styles.logoIcon} style={{ background: 'none', borderRadius: 0, width: 40, height: 40 }} />
                        <div className={styles.logoText}>
                            <span className={styles.textFemo}>Femo</span>
                            <span className={styles.textSpace}>Space</span>
                        </div>
                    </div>

                    <div className={styles.searchCenter} onClick={() => navigate('/search')}>
                        <div className={styles.searchIcon} style={{ width: 24, height: 24 }}>
                            <img src="/icons/search_bar_dark_and_light_modes_icon.png" alt="Search" className="w-full h-full object-contain opacity-50" />
                        </div>
                        <input
                            type="text"
                            placeholder="Search Users, Pages, Groups..."
                            className={styles.searchInput}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    navigate(`/search?q=${(e.target as HTMLInputElement).value}`);
                                }
                            }}
                        />
                    </div>

                    <div className={styles.rightActions}>
                        <div className={`${styles.avatar} relative`} onClick={() => navigate('/profile')}>
                            {user?.profile?.avatarUrl || user?.avatarUrl ? (
                                <img src={user?.profile?.avatarUrl || user?.avatarUrl} alt="Me" className={styles.avatarImg} />
                            ) : (
                                <UserCircle size={36} className="text-gray-400" />
                            )}
                            {(user?.isVip || user?.roles?.includes('vip')) && (
                                <div className="absolute -bottom-1 -right-1 bg-white dark:bg-gray-900 rounded-full border border-gray-100 dark:border-gray-800">
                                    <UserBadge type="vip" size={14} />
                                </div>
                            )}
                        </div>
                    </div>
                </header>
            )}

            {/* MAIN CONTENT AREA */}
            <main className={styles.mainContent} style={{ marginTop: showTopBar ? '64px' : '0' }}>
                {children || <Outlet />}
            </main>

            {/* BOTTOM TAB BAR (Global) */}
            <nav className={styles.bottomBar}>
                {navItems.map((item) => {
                    const active = isActive(item.route);
                    return (
                        <button
                            key={item.id}
                            className={`${styles.tabItem} ${active ? styles.active : ''}`}
                            onClick={() => navigate(item.route)}
                        >
                            {/* Icon Image Switcher */}
                            <div style={{ width: 24, height: 24, position: 'relative' }}>
                                <img src={`/icons/${item.light}`} alt={item.label} className="w-full h-full object-contain block dark:hidden" />
                                <img src={`/icons/${item.dark}`} alt={item.label} className="w-full h-full object-contain hidden dark:block" />
                            </div>
                            <span className={styles.tabLabel}>{item.label}</span>
                            {(item.id === 'chat' || item.id === 'notifications') && Number(item.badge || 0) > 0 && <span className={styles.badge}>{Number(item.badge) > 99 ? '99+' : item.badge}</span>}
                        </button>
                    );
                })}
            </nav>
        </div>
    );
};

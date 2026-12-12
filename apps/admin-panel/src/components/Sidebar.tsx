import React from 'react';
import { NavLink } from 'react-router-dom';
import { LayoutDashboard, Users, Mail, ShieldCheck, Settings, LogOut, Package, CreditCard, BarChart3, Star, Cpu, ShieldAlert, Megaphone, Shield, UserCog, TrendingUp, AlertOctagon, Globe } from 'lucide-react';
import { useAdminAuth } from '../hooks/useAdminAuth';
import { AdminRole } from '../services/adminAuth.service';

interface SidebarProps {
    mobileOpen?: boolean;
    onNavigate?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ mobileOpen = false, onNavigate }) => {
    const { admin, logout } = useAdminAuth();
    const menuItems = [
        { name: 'Dashboard', path: '/', icon: <LayoutDashboard size={20} />, roles: [AdminRole.SUPER_ADMIN, AdminRole.MANAGER, AdminRole.SUPPORT_AGENT, AdminRole.GENERAL_STAFF] },
        { name: 'Personnel', path: '/staff', icon: <UserCog size={20} />, roles: [AdminRole.SUPER_ADMIN] },
        { name: 'Admin Inbox', path: '/inbox', icon: <Mail size={20} />, roles: [AdminRole.SUPER_ADMIN, AdminRole.MANAGER, AdminRole.SUPPORT_AGENT, AdminRole.COMPLAINT_SPECIALIST, AdminRole.GENERAL_STAFF] },
        { name: 'User Management', path: '/users', icon: <Users size={20} />, roles: [AdminRole.SUPER_ADMIN, AdminRole.MANAGER] },
        { name: 'Complaints', path: '/complaints', icon: <AlertOctagon size={20} />, roles: [AdminRole.SUPER_ADMIN, AdminRole.MANAGER, AdminRole.COMPLAINT_SPECIALIST, AdminRole.SUPPORT_AGENT, AdminRole.GENERAL_STAFF] },
        { name: 'Performance', path: '/performance', icon: <TrendingUp size={20} />, roles: [AdminRole.SUPER_ADMIN, AdminRole.MANAGER] },
        { name: 'KYC Moderation', path: '/kyc', icon: <Shield size={20} />, roles: [AdminRole.SUPER_ADMIN, AdminRole.MANAGER, AdminRole.SUPPORT_AGENT] },
        { name: 'Verification Hub', path: '/verifications', icon: <ShieldCheck size={20} />, roles: [AdminRole.SUPER_ADMIN, AdminRole.MANAGER, AdminRole.SUPPORT_AGENT] },
        { name: 'Marketplace', path: '/marketplace', icon: <Package size={20} />, roles: [AdminRole.SUPER_ADMIN, AdminRole.MANAGER] },
        { name: 'Payments & Wallet', path: '/payments', icon: <CreditCard size={20} />, roles: [AdminRole.SUPER_ADMIN] },
        { name: 'Ad Moderation', path: '/ads', icon: <Megaphone size={20} />, roles: [AdminRole.SUPER_ADMIN, AdminRole.MANAGER] },
        { name: 'Creator Economy', path: '/creators', icon: <Star size={20} />, roles: [AdminRole.SUPER_ADMIN, AdminRole.MANAGER] },
        { name: 'AI System Tools', path: '/ai-tools', icon: <Cpu size={20} />, roles: [AdminRole.SUPER_ADMIN] },
        { name: 'Analytics Hub', path: '/analytics', icon: <BarChart3 size={20} />, roles: [AdminRole.SUPER_ADMIN, AdminRole.MANAGER] },
        { name: 'Security Center', path: '/security', icon: <ShieldAlert size={20} />, roles: [AdminRole.SUPER_ADMIN] },
        { name: 'System Settings', path: '/settings', icon: <Settings size={20} />, roles: [AdminRole.SUPER_ADMIN] },
    ];
    const allowedItems = menuItems.filter(item => admin && item.roles.includes(admin.role));

    return (
        <aside className={`fixed inset-y-0 left-0 z-[70] flex h-[100dvh] w-[min(20rem,86vw)] shrink-0 flex-col border-r border-slate-800 bg-[#0f172a] transition-transform duration-300 md:sticky md:top-0 md:z-40 md:w-72 md:translate-x-0 lg:w-80 ${mobileOpen ? 'translate-x-0' : '-translate-x-full'}`}>
            <div className="flex min-h-0 flex-1 flex-col p-5 sm:p-7 lg:p-8">
                <div className="mb-7 flex shrink-0 items-center gap-4 sm:mb-9">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 shadow-lg shadow-blue-600/20">
                        <ShieldCheck className="text-white" size={24} />
                    </div>
                    <div>
                        <h1 className="text-xl font-black italic tracking-tighter text-white">FEMO ADMIN</h1>
                        <p className="mt-0.5 text-[10px] font-black uppercase tracking-widest text-slate-500">Admin Core System</p>
                    </div>
                </div>
                <nav className="scrollbar-hide min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain pr-1 sm:space-y-3">
                    {allowedItems.map(item => (
                        <NavLink key={item.path} to={item.path} onClick={onNavigate} className={({ isActive }) =>
                            `flex items-center gap-4 rounded-2xl px-4 py-3.5 text-[11px] font-black uppercase italic tracking-[0.1em] transition-all sm:px-5 sm:py-4 ${isActive ? 'bg-blue-600 text-white shadow-xl shadow-blue-600/20' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`
                        }>
                            {item.icon}<span>{item.name}</span>
                        </NavLink>
                    ))}
                </nav>
            </div>
            <div className="shrink-0 space-y-3 border-t border-slate-800 p-4 sm:p-5">
                <button onClick={() => document.dispatchEvent(new CustomEvent('open-language-selector'))} className="flex w-full items-center justify-center gap-2 rounded-xl bg-white/5 px-3 py-3 text-sm font-bold text-white transition-all hover:bg-white/10">
                    <Globe size={16} className="text-blue-400" />CHANGE LANGUAGE
                </button>
                <div className="flex items-center gap-3 px-2">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/5 bg-white/5 text-[10px] font-black text-blue-400">{admin?.firstName?.[0]}{admin?.lastName?.[0]}</div>
                    <div className="min-w-0 flex-1 overflow-hidden">
                        <p className="truncate text-xs font-black uppercase italic text-white">{admin?.firstName} {admin?.lastName}</p>
                        <p className="truncate text-[9px] font-black uppercase tracking-tighter text-slate-500">{admin?.role?.replace('_', ' ')}</p>
                    </div>
                </div>
                <button onClick={logout} className="flex w-full items-center gap-4 rounded-2xl px-4 py-3 text-xs font-black uppercase italic tracking-widest text-slate-400 outline-none transition-all hover:bg-rose-500/5 hover:text-rose-500">
                    <LogOut size={20} />SECURITY_EXIT
                </button>
                <p className="text-center text-[9px] font-black uppercase tracking-widest text-slate-600">© 2026 SS Corporate Inc</p>
            </div>
        </aside>
    );
};

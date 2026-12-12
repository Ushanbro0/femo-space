import React, { useState } from 'react';
import { Sidebar } from './Sidebar';
import { Outlet } from 'react-router-dom';
import { useAdminAuth } from '../hooks/useAdminAuth';
import { Menu, X } from 'lucide-react';

export const Layout: React.FC = () => {
    const { admin, logout } = useAdminAuth();
    const [mobileNavOpen, setMobileNavOpen] = useState(false);

    return (
        <div className="flex h-[100dvh] min-h-[100dvh] w-full overflow-hidden bg-[#000814]">
            {mobileNavOpen && (
                <button
                    aria-label="Close navigation"
                    onClick={() => setMobileNavOpen(false)}
                    className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-sm md:hidden"
                />
            )}
            <Sidebar mobileOpen={mobileNavOpen} onNavigate={() => setMobileNavOpen(false)} />
            <main className="relative min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto bg-[#000814]/90 px-3 py-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-7 lg:px-10 lg:py-10">
                <div className="pointer-events-none absolute -top-[10%] -left-[10%] -z-10 h-[40%] w-[40%] rounded-full bg-blue-600/10 blur-[130px]" />
                <div className="pointer-events-none absolute -bottom-[10%] -right-[10%] -z-10 h-[30%] w-[30%] rounded-full bg-indigo-600/10 blur-[130px]" />

                <div className="mx-auto w-full max-w-7xl min-w-0">
                    <header className="mb-6 flex min-w-0 flex-col items-stretch gap-4 sm:mb-10 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex min-w-0 items-start gap-3">
                            <button
                                type="button"
                                aria-label={mobileNavOpen ? 'Close menu' : 'Open menu'}
                                aria-expanded={mobileNavOpen}
                                onClick={() => setMobileNavOpen(value => !value)}
                                className="mt-1 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-white md:hidden"
                            >
                                {mobileNavOpen ? <X size={20} /> : <Menu size={20} />}
                            </button>
                            <div className="min-w-0">
                                <h2 className="break-words text-lg font-black leading-tight tracking-tight text-white sm:text-2xl lg:text-3xl">Femo Administrative System</h2>
                                <p className="mt-1 text-xs font-medium text-slate-400 sm:text-sm">Real-time ecosystem oversight and platform control</p>
                            </div>
                        </div>
                        <div className="flex max-w-full items-center justify-end gap-3 sm:ml-auto sm:gap-5">
                            <div className="min-w-0 text-right">
                                <p className="truncate text-sm font-black text-white">{admin?.firstName} {admin?.lastName}</p>
                                <p className="text-[10px] font-bold uppercase tracking-widest text-blue-500">{admin?.role?.replace('_', ' ')}</p>
                            </div>
                            <div className="h-10 w-10 shrink-0 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 p-0.5 shadow-lg shadow-blue-500/20 sm:h-12 sm:w-12">
                                <img src={`https://ui-avatars.com/api/?name=${admin?.firstName}+${admin?.lastName}&background=0f172a&color=fff`} className="h-full w-full rounded-[10px] border-2 border-[#1e293b]" alt="Admin Avatar" />
                            </div>
                            <button onClick={logout} className="rounded-xl border border-red-500/20 bg-red-500/10 px-3 py-2 text-[10px] font-black uppercase tracking-widest text-red-500 transition-all hover:bg-red-500/20 sm:px-4 sm:text-xs">Logout</button>
                        </div>
                    </header>
                    <section className="min-w-0 w-full">
                        <Outlet />
                    </section>
                </div>
            </main>
        </div>
    );
};

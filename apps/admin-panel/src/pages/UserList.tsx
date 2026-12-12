import React, { useEffect, useState } from 'react';
import { Search, RefreshCw } from 'lucide-react';
import { API_BASE_URL } from '../config';
import { adminAuthService } from '../services/adminAuth.service';

type AdminUserRow = { _id: string; femoId: number; username: string; email: string; femoMail: string; profile?: { firstName?: string; lastName?: string; avatarUrl?: string }; roles?: string[]; status?: string; isEmailVerified?: boolean; createdAt?: string };
type Result = { source: string; items: AdminUserRow[]; total: number; page: number; pages: number };
export const UserList: React.FC = () => {
  const [query,setQuery] = useState(''); const [data,setData] = useState<Result|null>(null); const [error,setError] = useState(''); const [loading,setLoading] = useState(false);
  const load = async (q=query) => { setLoading(true); setError(''); try {
    const params = new URLSearchParams({ q, page:'1', limit:'50' });
    const response = await fetch(`${API_BASE_URL}/admin/users?${params}`, { headers:{ Authorization:`Bearer ${adminAuthService.getToken()||''}` } });
    if(!response.ok) throw new Error(`User list request failed (${response.status})`);
    const result = await response.json(); if(result.source!=='mongodb') throw new Error('Unexpected data source'); setData(result);
  } catch(e) { setData(null); setError(e instanceof Error?e.message:'Unable to load users'); } finally { setLoading(false); } };
  useEffect(()=>{void load('');},[]);
  useEffect(()=>{const timer=setTimeout(()=>{void load(query);},300);return()=>clearTimeout(timer);},[query]);
  return <div className="space-y-6 animate-fade-in">
    <div><h2 className="text-2xl font-black text-white">Real user records</h2><p className="mt-1 text-sm text-slate-400">Search results are read from the production MongoDB users collection.</p></div>
    <div className="flex flex-col gap-3 sm:flex-row"><div className="relative min-w-0 flex-1"><Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" size={18}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search username, email, Femo ID…" className="w-full rounded-xl border border-slate-700 bg-slate-900 py-3 pl-11 pr-4 text-sm text-white outline-none focus:border-blue-500"/></div><button onClick={()=>void load()} disabled={loading} className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white disabled:opacity-50"><RefreshCw size={16}/>Refresh</button></div>
    {loading && <p className="rounded-xl bg-slate-900 p-5 text-slate-300">Loading database records…</p>}
    {error && <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-5 text-amber-200">{error}</p>}
    {data && <div className="overflow-hidden rounded-2xl border border-slate-700/50 bg-slate-900/70"><div className="border-b border-slate-700/50 p-4 text-sm font-bold text-slate-300">{data.total.toLocaleString()} real records · Page {data.page} of {Math.max(data.pages,1)}</div><div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-800/70 text-xs uppercase tracking-wider text-slate-400"><tr><th className="p-4">User</th><th className="p-4">Femo ID</th><th className="p-4">Email</th><th className="p-4">Status</th><th className="p-4">Roles</th><th className="p-4">Joined</th></tr></thead><tbody className="divide-y divide-slate-800">{data.items.map(user=><tr key={user._id}><td className="p-4"><div className="font-bold text-white">{user.profile?.firstName||''} {user.profile?.lastName||''}</div><div className="text-xs text-slate-400">@{user.username?.replace(/^@/,'')}</div></td><td className="p-4 font-mono text-blue-300">{user.femoId}</td><td className="p-4 text-slate-300">{user.email}</td><td className="p-4"><span className="rounded-full bg-slate-800 px-3 py-1 text-xs text-slate-200">{user.status||'unknown'}{user.isEmailVerified?' · verified':''}</span></td><td className="p-4 text-slate-300">{(user.roles||[]).join(', ')||'—'}</td><td className="p-4 text-slate-400">{user.createdAt?new Date(user.createdAt).toLocaleDateString():'—'}</td></tr>)}</tbody></table></div>{data.items.length===0&&<p className="p-8 text-center text-slate-400">No matching users in the database.</p>}</div>}
  </div>;
};

import React, { useEffect, useState } from 'react';
import { Users, UserCheck, UserX, MailCheck, UserPlus, RefreshCw } from 'lucide-react';
import { API_BASE_URL } from '../config';
import { adminAuthService } from '../services/adminAuth.service';

type Summary = { source: string; generatedAt: string; users: { total: number; active: number; suspended: number; emailVerified: number; creators: number; newToday: number } };
export const Dashboard: React.FC = () => {
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const load = async () => {
    setLoading(true); setError('');
    try {
      const response = await fetch(`${API_BASE_URL}/admin/dashboard`, { headers: { Authorization: `Bearer ${adminAuthService.getToken() || ''}` } });
      if (!response.ok) throw new Error(response.status === 503 ? 'Database is unavailable' : `Dashboard request failed (${response.status})`);
      const result = await response.json();
      if (result.source !== 'mongodb') throw new Error('Unexpected data source');
      setData(result);
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to load live dashboard data'); setData(null); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);
  const cards = data ? [
    ['Total registered users', data.users.total, Users],
    ['Active users', data.users.active, UserCheck],
    ['Suspended users', data.users.suspended, UserX],
    ['Email verified', data.users.emailVerified, MailCheck],
    ['Creators', data.users.creators, Users],
    ['New users today', data.users.newToday, UserPlus],
  ] as const : [];
  return <div className="space-y-8 animate-fade-in">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-2xl font-black text-white">Live platform overview</h2><p className="mt-1 text-sm text-slate-400">Metrics are queried directly from MongoDB.</p></div><button onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white disabled:opacity-50"><RefreshCw size={16} className={loading ? 'animate-spin' : ''}/>Refresh</button></div>
    {loading && <p className="rounded-2xl border border-slate-700 bg-slate-900 p-6 text-slate-300">Loading live database metrics…</p>}
    {error && <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-6 text-amber-200"><p className="font-bold">Live data unavailable</p><p className="mt-2 text-sm">{error}</p></div>}
    {data && <><div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">{cards.map(([label,value,Icon]) => <div key={label} className="glass-card min-w-0 p-6"><div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-blue-500/10 text-blue-400"><Icon size={22}/></div><p className="text-sm font-semibold text-slate-400">{label}</p><p className="mt-2 text-3xl font-black text-white">{value.toLocaleString()}</p></div>)}</div><p className="text-xs text-slate-500">Source: MongoDB · Updated: {new Date(data.generatedAt).toLocaleString()}</p></>}
  </div>;
};

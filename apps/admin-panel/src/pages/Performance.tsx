import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity as ActivityIcon, CheckCircle2, Clock3, RefreshCw, Search, ShieldAlert, Target, Users } from 'lucide-react';
import { API_BASE_URL } from '../config';
import { adminAuthService, AdminRole } from '../services/adminAuth.service';

type ActivityRecord = { _id: string; action: string; category: string; status: string; createdAt: string; metadata?: Record<string, any> };
type Employee = { _id: string; firstName: string; lastName: string; email?: string; avatarUrl?: string; serviceNumber: string; role: string; department?: string; jobTitle?: string; status: string };
type StaffTask = { _id: string; title: string; status: string; createdAt: string; submittedAt?: string; reviewedAt?: string; dueAt?: string; assigneeId?: string; assigneeName?: string; createdById?: string; createdByName?: string; priority?: string; taskSource?: string };
type Period = '7' | '30' | '90' | 'all';

const isAllowed = () => [AdminRole.SUPER_ADMIN, AdminRole.A_PLUS_ACCOUNTANT].includes(adminAuthService.getCurrentUser()?.role as any);
const headers = () => ({ Authorization: 'Bearer ' + (adminAuthService.getToken() || ''), 'Content-Type': 'application/json' });
const dateLabel = (value: string) => new Date(value).toLocaleString();
const sinceFor = (period: Period) => {
  if (period === 'all') return null;
  const date = new Date();
  date.setDate(date.getDate() - Number(period));
  return date;
};

export const EmployeePerformance: React.FC = () => {
  const [activities, setActivities] = useState<ActivityRecord[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [tasks, setTasks] = useState<StaffTask[]>([]);
  const [period, setPeriod] = useState<Period>('30');
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('All departments');
  const [selectedEmployee, setSelectedEmployee] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [lastUpdated, setLastUpdated] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const get = async (path: string) => {
        const response = await fetch(API_BASE_URL + path, { headers: headers() });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.message || 'Unable to load real performance records');
        return data;
      };
      const [activityData, taskData, employeeData] = await Promise.all([
        get('/admin/tasks/activity?limit=5000'),
        get('/admin/tasks'),
        get('/admin/tasks/employees'),
      ]);
      setActivities(Array.isArray(activityData.items) ? activityData.items : []);
      setTasks(Array.isArray(taskData.items) ? taskData.items : []);
      setEmployees(Array.isArray(employeeData.employees) ? employeeData.employees : []);
      setLastUpdated(new Date().toISOString());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Performance data could not be loaded');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { if (isAllowed()) void load(); else setLoading(false); }, [load]);

  const since = useMemo(() => sinceFor(period), [period]);
  const inPeriod = useCallback((value?: string) => {
    if (!value) return false;
    const date = new Date(value);
    return !Number.isNaN(date.getTime()) && (!since || date >= since);
  }, [since]);

  const filteredActivities = useMemo(() => activities.filter(item => inPeriod(item.createdAt)), [activities, inPeriod]);
  const filteredTasks = useMemo(() => tasks.filter(item => inPeriod(item.createdAt)), [tasks, inPeriod]);
  const departments = useMemo(() => ['All departments', ...Array.from(new Set(employees.map(item => item.department || 'Unassigned'))).sort()], [employees]);

  const employeeStats = useMemo(() => employees.map(employee => {
    const events = filteredActivities.filter(item => String(item.metadata?.actorAdminId || '') === employee._id);
    const assignedTasks = filteredTasks.filter(item => item.assigneeId === employee._id);
    const approved = assignedTasks.filter(item => item.status === 'APPROVED').length;
    const rejected = assignedTasks.filter(item => item.status === 'REJECTED').length;
    const submitted = assignedTasks.filter(item => item.status === 'SUBMITTED').length;
    const inProgress = assignedTasks.filter(item => item.status === 'IN_PROGRESS').length;
    const successful = events.filter(item => String(item.status).toUpperCase() === 'SUCCESS').length;
    const failed = events.filter(item => String(item.status).toUpperCase() !== 'SUCCESS').length;
    const overdue = assignedTasks.filter(item => item.dueAt && new Date(item.dueAt) < new Date() && !['APPROVED', 'REJECTED'].includes(item.status)).length;
    return { employee, events, assignedTasks, approved, rejected, submitted, inProgress, successful, failed, overdue, activityCount: events.length, taskCount: assignedTasks.length, successRate: events.length ? Math.round(successful / events.length * 100) : null, taskRate: assignedTasks.length ? Math.round(approved / assignedTasks.length * 100) : null };
  }).sort((a, b) => b.approved - a.approved || b.activityCount - a.activityCount), [employees, filteredActivities, filteredTasks]);

  const visibleStats = useMemo(() => employeeStats.filter(stat => {
    const text = [stat.employee.firstName, stat.employee.lastName, stat.employee.serviceNumber, stat.employee.email, stat.employee.role, stat.employee.department].join(' ').toLowerCase();
    return (department === 'All departments' || (stat.employee.department || 'Unassigned') === department)
      && text.includes(search.trim().toLowerCase())
      && (selectedEmployee === 'all' || stat.employee._id === selectedEmployee);
  }), [employeeStats, department, search, selectedEmployee]);

  const totalSuccessful = filteredActivities.filter(item => String(item.status).toUpperCase() === 'SUCCESS').length;
  const totalFailed = filteredActivities.length - totalSuccessful;
  const approvedTasks = filteredTasks.filter(item => item.status === 'APPROVED').length;
  const submittedTasks = filteredTasks.filter(item => item.status === 'SUBMITTED').length;
  const activeTasks = filteredTasks.filter(item => ['OPEN', 'IN_PROGRESS'].includes(item.status)).length;
  const successRate = filteredActivities.length ? Math.round(totalSuccessful / filteredActivities.length * 100) : 0;

  const daily = useMemo(() => {
    const days = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(); date.setHours(0, 0, 0, 0); date.setDate(date.getDate() - (6 - index));
      const next = new Date(date); next.setDate(next.getDate() + 1);
      const count = filteredActivities.filter(item => { const value = new Date(item.createdAt); return value >= date && value < next; }).length;
      return { label: date.toLocaleDateString(undefined, { weekday: 'short' }), count };
    });
    const max = Math.max(1, ...days.map(day => day.count));
    return days.map(day => ({ ...day, height: Math.max(4, Math.round(day.count / max * 100)) }));
  }, [filteredActivities]);

  const recent = useMemo(() => [...filteredActivities].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0, 12), [filteredActivities]);

  if (!isAllowed()) return <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-rose-200"><ShieldAlert className="mb-3" size={24}/>Access denied. Performance records are restricted to Super Admin and A+ Accountant.</div>;

  return <main className="min-w-0 space-y-6">
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div><p className="text-xs font-black uppercase tracking-[.2em] text-blue-400">FemoSpace workforce intelligence</p><h1 className="mt-2 text-3xl font-black text-white">Employee Performance</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-slate-400">Live performance reporting from MongoDB-backed staff activity logs, assigned tasks and review outcomes. No sample scores or placeholder records are used.</p></div>
      <button onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-xl border border-slate-700 px-4 py-3 text-sm font-bold text-slate-200 disabled:opacity-50"><RefreshCw size={16} className={loading ? 'animate-spin' : ''}/>Refresh data</button>
    </header>

    {error && <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200">{error}<button onClick={() => void load()} className="ml-3 font-bold underline">Retry</button></div>}
    <section className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-800 bg-slate-900/70 p-3">
      <span className="mr-1 text-xs font-bold uppercase tracking-wider text-slate-500">Reporting period</span>
      {([{ value: '7', label: '7 days' }, { value: '30', label: '30 days' }, { value: '90', label: '90 days' }, { value: 'all', label: 'All time' }] as const).map(option => <button key={option.value} onClick={() => setPeriod(option.value)} className={'rounded-lg px-3 py-2 text-xs font-bold ' + (period === option.value ? 'bg-blue-600 text-white' : 'border border-slate-700 text-slate-300')}>{option.label}</button>)}
      <span className="ml-auto text-[11px] text-slate-500">{lastUpdated ? 'Updated ' + dateLabel(lastUpdated) : 'Waiting for live records'}</span>
    </section>

    {loading && <p className="text-sm text-slate-400">Loading protected performance records from the production database…</p>}
    <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      <article className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4"><div className="flex items-center justify-between text-slate-400"><span className="text-xs">Staff members</span><Users size={18}/></div><p className="mt-3 text-3xl font-black text-white">{employees.length}</p><p className="mt-1 text-xs text-slate-500">Registered personnel</p></article>
      <article className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4"><div className="flex items-center justify-between text-slate-400"><span className="text-xs">Logged activities</span><ActivityIcon size={18}/></div><p className="mt-3 text-3xl font-black text-white">{filteredActivities.length}</p><p className="mt-1 text-xs text-slate-500">{totalSuccessful} successful · {totalFailed} failed</p></article>
      <article className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4"><div className="flex items-center justify-between text-slate-400"><span className="text-xs">Approved tasks</span><CheckCircle2 size={18}/></div><p className="mt-3 text-3xl font-black text-white">{approvedTasks}</p><p className="mt-1 text-xs text-slate-500">{submittedTasks} awaiting review</p></article>
      <article className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4"><div className="flex items-center justify-between text-slate-400"><span className="text-xs">Activity success rate</span><Target size={18}/></div><p className="mt-3 text-3xl font-black text-white">{successRate}%</p><p className="mt-1 text-xs text-slate-500">Based on recorded admin actions</p></article>
    </section>

    <section className="grid gap-4 xl:grid-cols-[1.1fr_.9fr]">
      <article className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-black text-white">Activity trend</h2><p className="mt-1 text-xs text-slate-500">Recorded admin actions over the last 7 days</p></div><span className="text-xs text-slate-400">{daily.reduce((sum, day) => sum + day.count, 0)} actions</span></div>
        <div className="mt-6 flex h-36 items-end justify-around gap-3">{daily.map(day => <div key={day.label} className="flex h-full flex-1 flex-col items-center justify-end gap-2"><span className="text-[11px] text-slate-400">{day.count}</span><div className="flex w-full items-end rounded-t-lg bg-slate-800" style={{ height: '100%' }}><div className="w-full rounded-t-lg bg-blue-500" style={{ height: day.height + '%' }}/></div><span className="text-[11px] text-slate-500">{day.label}</span></div>)}</div>
      </article>
      <article className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5"><h2 className="font-black text-white">Task pipeline</h2><p className="mt-1 text-xs text-slate-500">Current task records created in the selected period</p><div className="mt-5 space-y-4">{[{ label: 'Approved', value: approvedTasks }, { label: 'Awaiting review', value: submittedTasks }, { label: 'Open / in progress', value: activeTasks }, { label: 'Total recorded', value: filteredTasks.length }].map(row => <div key={row.label}><div className="mb-1 flex justify-between text-xs"><span className="text-slate-300">{row.label}</span><strong className="text-white">{row.value}</strong></div><div className="h-2 overflow-hidden rounded-full bg-slate-800"><div className="h-full rounded-full bg-blue-500" style={{ width: (filteredTasks.length ? row.value / filteredTasks.length * 100 : 0) + '%' }}/></div></div>)}</div></article>
    </section>

    <section className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-black text-white">Employee performance records</h2><p className="mt-1 text-xs text-slate-500">Metrics are calculated from each employee’s recorded actions and claimed tasks. Unrecorded work is not estimated.</p></div><span className="text-xs text-slate-400">{visibleStats.length} of {employees.length} staff</span></div>
      <div className="grid gap-2 md:grid-cols-[minmax(0,1fr)_220px]"><label className="relative block"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={16}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search employee, service number or role…" className="w-full rounded-xl border border-slate-700 bg-slate-950 py-3 pl-10 pr-3 text-sm text-white"/></label><select value={department} onChange={e => setDepartment(e.target.value)} className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-3 text-sm text-white">{departments.map(item => <option key={item}>{item}</option>)}</select></div>
      {visibleStats.length === 0 && !loading && <p className="rounded-xl border border-slate-800 p-6 text-center text-sm text-slate-400">No employee records match the selected filters.</p>}
      <div className="space-y-3">{visibleStats.map((stat, index) => <button key={stat.employee._id} onClick={() => setSelectedEmployee(current => current === stat.employee._id ? 'all' : stat.employee._id)} className="w-full rounded-xl border border-slate-800 bg-slate-950/70 p-4 text-left hover:border-blue-500/60">
        <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex min-w-0 items-center gap-3">{stat.employee.avatarUrl ? <img src={stat.employee.avatarUrl} alt="" className="h-11 w-11 rounded-full object-cover"/> : <div className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-800 text-sm font-black text-slate-300">{stat.employee.firstName?.[0]}{stat.employee.lastName?.[0]}</div>}<div className="min-w-0"><p className="truncate font-bold text-white">{index + 1}. {stat.employee.firstName} {stat.employee.lastName}</p><p className="truncate text-xs text-slate-400">{stat.employee.jobTitle || stat.employee.role} · {stat.employee.department || 'Unassigned'} · {stat.employee.serviceNumber}</p></div></div><span className={'rounded-full px-3 py-1 text-xs font-bold ' + (stat.employee.status === 'ACTIVE' ? 'bg-emerald-500/10 text-emerald-300' : 'bg-amber-500/10 text-amber-300')}>{stat.employee.status}</span></div>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4"><div className="rounded-lg bg-slate-900 p-3"><p className="text-[11px] text-slate-500">Approved tasks</p><p className="mt-1 text-xl font-black text-emerald-300">{stat.approved}</p></div><div className="rounded-lg bg-slate-900 p-3"><p className="text-[11px] text-slate-500">Claimed tasks</p><p className="mt-1 text-xl font-black text-white">{stat.taskCount}</p></div><div className="rounded-lg bg-slate-900 p-3"><p className="text-[11px] text-slate-500">Activity logs</p><p className="mt-1 text-xl font-black text-white">{stat.activityCount}</p></div><div className="rounded-lg bg-slate-900 p-3"><p className="text-[11px] text-slate-500">Action success</p><p className="mt-1 text-xl font-black text-white">{stat.successRate === null ? '—' : stat.successRate + '%'}</p></div></div>
        {selectedEmployee === stat.employee._id && <div className="mt-4 grid gap-2 border-t border-slate-800 pt-4 text-xs text-slate-300 sm:grid-cols-3"><p>Submitted: <strong>{stat.submitted}</strong></p><p>In progress: <strong>{stat.inProgress}</strong></p><p>Rejected: <strong>{stat.rejected}</strong></p><p>Overdue open tasks: <strong className={stat.overdue ? 'text-rose-300' : 'text-emerald-300'}>{stat.overdue}</strong></p><p>Task approval rate: <strong>{stat.taskRate === null ? '—' : stat.taskRate + '%'}</strong></p><p>Failed actions: <strong>{stat.failed}</strong></p><p className="sm:col-span-3">Email: {stat.employee.email || 'Not provided'}</p><p className="sm:col-span-3">Recent activity: {stat.events.length ? dateLabel([...stat.events].sort((a,b) => new Date(b.createdAt).getTime()-new Date(a.createdAt).getTime())[0].createdAt) : 'No activity recorded in this period'}</p></div>}
      </button>)}</div>
    </section>

    <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5"><div className="flex items-center gap-2"><Clock3 size={18} className="text-blue-300"/><h2 className="font-black text-white">Recent staff activity</h2></div><p className="mt-1 text-xs text-slate-500">Latest real audit records for the selected period</p>
      {recent.length === 0 && !loading && <p className="mt-4 rounded-xl border border-slate-800 p-5 text-sm text-slate-400">No audit activity has been recorded for this period.</p>}
      <div className="mt-4 space-y-2">{recent.map(item => <article key={item._id} className="flex flex-wrap items-start justify-between gap-3 rounded-xl bg-slate-950/70 p-3"><div className="min-w-0"><p className="break-words text-sm font-bold text-white">{String(item.action || 'ADMIN ACTIVITY').replace(/_/g, ' ')}</p><p className="mt-1 text-xs text-slate-400">{item.metadata?.actorName || 'Admin'} · {item.metadata?.actorRole || 'Staff'}{item.metadata?.department ? ' · ' + item.metadata.department : ''}</p><p className="mt-1 break-words text-xs text-slate-500">{item.metadata?.activityDescription || [item.metadata?.method, item.metadata?.endpoint].filter(Boolean).join(' ') || 'Recorded admin action'}</p></div><div className="shrink-0 text-right"><span className={'rounded-full px-2 py-1 text-[10px] font-bold ' + (String(item.status).toUpperCase() === 'SUCCESS' ? 'bg-emerald-500/10 text-emerald-300' : 'bg-rose-500/10 text-rose-300')}>{item.status}</span><p className="mt-2 text-[10px] text-slate-500">{dateLabel(item.createdAt)}</p></div></article>)}</div>
    </section>
    <p className="text-[11px] leading-5 text-slate-500">Data source: protected admin audit log, admin task records and personnel collection. Performance history only includes records captured by the audit system; activity before tracking was enabled may not be available.</p>
  </main>;
};

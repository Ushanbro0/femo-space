import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MessageCircle, RefreshCw, Send, CheckCircle2, Clock3, XCircle, HelpCircle } from 'lucide-react';
import { API_BASE_URL, SOCKET_URL } from '../config';
import { io } from 'socket.io-client';
import type { Socket } from 'socket.io-client';
import { adminAuthService } from '../services/adminAuth.service';

type Request = { _id: string; participants?: Array<any>; supportMeta?: any; updatedAt?: string; lastMessage?: any };
type SupportMessage = { _id: string; chatId?: string; senderId: string; content: string; createdAt: string; status?: string };

export const LiveSupportInbox: React.FC = () => {
  const [requests, setRequests] = useState<Request[]>([]);
  const [selected, setSelected] = useState<Request | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const socketRef = useRef<Socket | null>(null);
  const queueLoadSequence = useRef(0);

  const call = useCallback(async (path: string, init: RequestInit = {}) => {
    const token = adminAuthService.getToken();
    const response = await fetch(API_BASE_URL + path, {
      ...init,
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache, no-store, max-age=0', Pragma: 'no-cache', Authorization: 'Bearer ' + (token || ''), ...(init.headers || {}) },
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || 'Support service request failed');
    return data;
  }, []);

  // Unwrap API envelopes BEFORE checking status/success: envelopes can also
  // carry success:true while the actual chat/action result is nested in data.
  const unwrapPayload = (value: any): any => {
    let current = value;
    for (let i = 0; i < 6 && current && typeof current === 'object'; i += 1) {
      const next = current.data ?? current.result ?? current.chat ?? current.request;
      if (next !== undefined && next !== current) { current = next; continue; }
      return current;
    }
    return current;
  };

  const loadQueue = useCallback(async () => {
    const sequence = ++queueLoadSequence.current;
    try {
      const result = await call('/admin/support/requests?_refresh=' + Date.now());
      if (sequence !== queueLoadSequence.current) return;
      // Accept the response shapes used by both the raw controller and API envelopes.
      const unwrap = (value: any): any[] => {
        if (Array.isArray(value)) return value;
        if (!value || typeof value !== 'object') return [];
        for (const key of ['requests', 'items', 'chats', 'data', 'result']) {
          if (value[key] !== undefined) {
            const nested = unwrap(value[key]);
            if (nested.length || Array.isArray(value[key])) return nested;
          }
        }
        return [];
      };
      const activeRequests = unwrap(result).filter((item: Request) => {
        const meta = item?.supportMeta || {};
        const state = String(meta.liveAgentState || meta.liveRequestStatus || meta.status || '').toLowerCase();
        // Keep queued, assigned, connected and legacy pending/requested chats visible.
        // Only remove conversations that the server has explicitly marked terminal.
        return !['resolved', 'rejected', 'closed', 'cancelled', 'canceled'].includes(state);
      });
      setRequests(activeRequests);
      setSelected(previous => previous ? (activeRequests.find(item => item._id === previous._id) || previous) : null);
      setError('');
    } catch (e: any) {
      if (sequence === queueLoadSequence.current) setError(e.message || 'Unable to load live support queue');
    }
  }, [call]);

  const loadMessages = useCallback(async (chatId: string) => {
    try { setMessages(await call('/admin/support/' + chatId + '/messages')); }
    catch (e: any) { setError(e.message || 'Unable to load conversation'); }
  }, [call]);

  useEffect(() => { void loadQueue(); const id = window.setInterval(loadQueue, 8000); return () => window.clearInterval(id); }, [loadQueue]);
  useEffect(() => {
    const heartbeat = () => { void call('/admin/support/presence', { method: 'POST', body: JSON.stringify({ online: true }) }).catch(() => undefined); };
    heartbeat();
    const id = window.setInterval(heartbeat, 20000);
    const offline = () => { const token = adminAuthService.getToken(); if (token) void fetch(API_BASE_URL + '/admin/support/presence', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify({ online: false }) }); };
    window.addEventListener('pagehide', offline);
    return () => { window.clearInterval(id); window.removeEventListener('pagehide', offline); offline(); };
  }, [call]);
  useEffect(() => {
    if (!selected?._id || !selected.supportMeta?.assignedAdminId) { setMessages([]); return; }
    void loadMessages(selected._id);
    const id = window.setInterval(() => loadMessages(selected._id), 10000);
    const token = adminAuthService.getToken();
    const socket = io(SOCKET_URL, { auth: { token }, transports: ['websocket', 'polling'], reconnection: true });
    socketRef.current = socket;
    socket.on('connect', () => socket.emit('join_chat', { chatId: selected._id }));
    socket.on('new_message', (message: SupportMessage) => {
      if (String(message.chatId || selected._id) !== selected._id) return;
      setMessages(previous => previous.some(item => item._id === message._id) ? previous : [...previous, message]);
    });
    return () => {
      window.clearInterval(id);
      socket.off('new_message');
      socket.disconnect();
      if (socketRef.current === socket) socketRef.current = null;
    };
  }, [selected?._id, selected?.supportMeta?.assignedAdminId, loadMessages]);

  const accept = async (item: Request) => {
    setBusy(true); setError('');
    try { const result = unwrapPayload(await call('/admin/support/' + item._id + '/accept', { method: 'POST' })); if (!result?._id || !result?.supportMeta) throw new Error(result?.message || 'The server did not return the accepted support conversation'); setSelected(result); await loadQueue(); }
    catch (e: any) { setError(e.message || 'Could not accept request'); }
    finally { setBusy(false); }
  };

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selected || !draft.trim()) return;
    setBusy(true);
    try { await call('/admin/support/' + selected._id + '/messages', { method: 'POST', body: JSON.stringify({ content: draft.trim() }) }); setDraft(''); await loadMessages(selected._id); }
    catch (e: any) { setError(e.message || 'Could not send reply'); }
    finally { setBusy(false); }
  };

  const confirmCompletion = async () => {
    if (!selected) return;
    setBusy(true); setError('');
    try { await call('/admin/support/' + selected._id + '/confirm-completion', { method: 'POST' }); await loadMessages(selected._id); await loadQueue(); }
    catch (e: any) { setError(e.message || 'Could not ask whether more help is needed'); }
    finally { setBusy(false); }
  };

  const submitSupport = async () => {
    if (!selected) return;
    setBusy(true); setError('');
    try { const chatId = selected._id; const result = unwrapPayload(await call('/admin/support/' + chatId + '/submit-support', { method: 'POST' })); if (result?.success !== true || result?.status !== 'resolved' || result?.resolution !== 'submit') throw new Error(result?.message || 'The server did not confirm support completion'); queueLoadSequence.current += 1; setRequests(previous => previous.filter(item => item._id !== chatId)); setSelected(null); setMessages([]); await loadQueue(); }
    catch (e: any) { setError(e.message || 'Could not submit support'); }
    finally { setBusy(false); }
  };

  const rejectSupport = async () => {
    if (!selected) return;
    setBusy(true); setError('');
    try { const result = unwrapPayload(await call('/admin/support/' + selected._id + '/reject', { method: 'POST' })); if (result?.success !== true || result?.status !== 'resolved' || result?.resolution !== 'reject') throw new Error(result?.message || 'The server did not confirm support rejection'); setSelected(null); setMessages([]); await loadQueue(); }
    catch (e: any) { setError(e.message || 'Could not reject support request'); }
    finally { setBusy(false); }
  };

  const refreshQueue = async () => { setRefreshing(true); try { await loadQueue(); } finally { setRefreshing(false); } };

  const user = (item: Request) => item.participants?.[0];
  return <div className="min-h-screen p-4 text-slate-100 md:p-8">
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <div><p className="text-xs font-bold uppercase tracking-[.2em] text-blue-400">FemoSpace Support</p><h1 className="mt-1 text-3xl font-black">Live Support Inbox</h1><p className="mt-2 text-sm text-slate-400">Accept incoming requests and reply to users. Conversations refresh automatically.</p></div>
      <button type="button" onClick={refreshQueue} disabled={refreshing} className="flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-blue-900/30 transition-colors hover:bg-blue-500 disabled:cursor-wait disabled:bg-blue-300"><RefreshCw size={16} className={refreshing ? 'animate-spin' : ''}/> {refreshing ? 'Refreshing…' : 'Refresh queue'}</button>
    </div>
    {error && <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">{error}</div>}
    <div className="grid min-h-[65vh] gap-5 lg:grid-cols-[340px_1fr]">
      <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70">
        <div className="border-b border-slate-800 p-4"><h2 className="font-bold">Incoming requests <span className="ml-2 rounded-full bg-blue-500/20 px-2 py-1 text-xs text-blue-300">{requests.length}</span></h2></div>
        <div className="max-h-[65vh] overflow-y-auto">
          {requests.length === 0 && <div className="p-8 text-center text-sm text-slate-500"><Clock3 className="mx-auto mb-3"/>No pending live support requests.</div>}
          {requests.map(item => <div key={item._id} onClick={() => setSelected(item)} className={'w-full border-b border-slate-800 p-4 text-left hover:bg-slate-800/70 cursor-pointer ' + (selected?._id === item._id ? 'bg-slate-800' : '')}>
            <div className="flex items-center gap-3">
              <img src={user(item)?.profile?.avatarUrl || '/icons/Favicon.png'} alt="" onError={event => { event.currentTarget.src = '/icons/Favicon.png'; }} className="h-11 w-11 rounded-full border border-slate-700 object-cover"/>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2"><span className="truncate font-semibold">{[user(item)?.profile?.firstName,user(item)?.profile?.lastName].filter(Boolean).join(' ') || user(item)?.username || 'FemoSpace user'}</span><span className="rounded-full bg-amber-500/15 px-2 py-1 text-[10px] text-amber-300">{item.supportMeta?.liveAgentState || 'queued'}</span></div>
                <p className="mt-1 text-xs text-slate-400">@{user(item)?.username || 'user'} · {user(item)?.femoId || 'Femo ID unavailable'}</p>
              </div>
            </div>
            <p className="mt-2 text-xs text-slate-400">{user(item)?.email || user(item)?.femoMail || 'Contact details unavailable'}</p>
            <p className="mt-1 text-xs text-slate-400">Topic: {item.supportMeta?.liveAgentTopic || 'Not specified'}</p>
            <p className="mt-2 truncate text-xs text-slate-500">{item.lastMessage?.text || 'Live agent requested'}</p>
            <button type="button" disabled={busy || item.supportMeta?.liveAgentState !== 'queued'} onClick={event => { event.stopPropagation(); void accept(item); }} className="mt-3 w-full rounded-xl bg-blue-600 px-4 py-3 text-sm font-extrabold text-white shadow-lg shadow-blue-900/30 hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50">Accept support</button>
          </div>)}
        </div>
      </section>
      <section className="flex min-h-[65vh] flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70">
        {!selected ? <div className="m-auto p-8 text-center text-slate-500"><MessageCircle className="mx-auto mb-3" size={34}/><p>Select a request to view the conversation.</p></div> : <>
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 p-4">
            <div className="flex items-center gap-3"><img src={user(selected)?.profile?.avatarUrl || '/icons/Favicon.png'} alt="" onError={event => { event.currentTarget.src = '/icons/Favicon.png'; }} className="h-12 w-12 rounded-full border border-slate-700 object-cover"/><div><h2 className="font-bold">{[user(selected)?.profile?.firstName,user(selected)?.profile?.lastName].filter(Boolean).join(' ') || user(selected)?.username || 'FemoSpace user'}</h2><p className="text-xs text-slate-400">{selected.supportMeta?.liveAgentTopic || 'Support request'}</p></div></div>
            <div className="flex flex-wrap gap-2">
              <button disabled={busy || selected.supportMeta?.liveAgentState !== 'queued'} onClick={() => accept(selected)} className="rounded-xl bg-blue-600 px-4 py-3 text-sm font-extrabold text-white disabled:opacity-50">Accept support</button>
              <button disabled={busy || selected.supportMeta?.liveAgentState !== 'assigned'} onClick={confirmCompletion} className="flex items-center gap-1 rounded-xl border border-amber-700 px-3 py-2 text-xs text-amber-300 disabled:opacity-50"><HelpCircle size={14}/> Confirm completion</button>
              <button disabled={busy || selected.supportMeta?.liveAgentState !== 'assigned'} onClick={submitSupport} className="flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-50"><CheckCircle2 size={14}/> Submit support</button>
              <button disabled={busy || selected.supportMeta?.liveAgentState !== 'assigned'} onClick={rejectSupport} className="flex items-center gap-1 rounded-xl border border-rose-700 px-3 py-2 text-xs text-rose-300 disabled:opacity-50"><XCircle size={14}/> Reject</button>
            </div>
          </header>
          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            {messages.map(message => <div key={message._id} className={'max-w-[85%] rounded-2xl p-3 text-sm ' + (String(message.senderId) === String(selected.supportMeta?.assignedAdminId) ? 'ml-auto bg-blue-600 text-white' : 'bg-slate-800 text-slate-100')}><p className="whitespace-pre-wrap">{message.content}</p><p className="mt-1 text-right text-[10px] opacity-60">{message.createdAt ? new Date(message.createdAt).toLocaleString() : ''}</p></div>)}
            {messages.length === 0 && <p className="text-center text-xs text-slate-500">No messages yet.</p>}
          </div>
          <form onSubmit={send} className="flex gap-2 border-t border-slate-800 p-4"><input value={draft} onChange={e => setDraft(e.target.value)} placeholder="Write a reply…" maxLength={5000} className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm outline-none focus:border-blue-500"/><button disabled={busy || !draft.trim()} className="rounded-xl bg-blue-600 px-4 text-white disabled:opacity-50"><Send size={18}/></button></form>
        </>}
      </section>
    </div>
  </div>;
};

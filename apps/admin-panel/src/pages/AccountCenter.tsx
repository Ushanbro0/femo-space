import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Search, MessageCircle, Send, UserRound } from 'lucide-react';
import { API_BASE_URL, SOCKET_URL } from '../config';
import { io } from 'socket.io-client';
import type { Socket } from 'socket.io-client';
import { adminAuthService } from '../services/adminAuth.service';

type Member = { _id: string; username?: string; email?: string; femoId?: string; femoMail?: string; profile?: { firstName?: string; lastName?: string; avatarUrl?: string } };
type Msg = { _id: string; chatId?: string; senderId: string; content: string; createdAt: string };

export const AccountCenter: React.FC = () => {
  const [query, setQuery] = useState('');
  const [members, setMembers] = useState<Member[]>([]);
  const [member, setMember] = useState<Member | null>(null);
  const [chatId, setChatId] = useState('');
  const [messages, setMessages] = useState<Msg[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const socketRef = useRef<Socket | null>(null);

  const call = useCallback(async (path: string, init: RequestInit = {}) => {
    const token = adminAuthService.getToken();
    const response = await fetch(API_BASE_URL + path, { ...init, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (token || ''), ...(init.headers || {}) } });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || 'Account Center request failed');
    return data;
  }, []);

  const search = async () => {
    if (query.trim().length < 2) { setMembers([]); return; }
    setBusy(true); setError('');
    try { setMembers(await call('/admin/support/account-center/users?q=' + encodeURIComponent(query.trim()))); }
    catch (e: any) { setError(e.message || 'User search failed'); }
    finally { setBusy(false); }
  };

  const initiate = async (item: Member) => {
    setBusy(true); setError('');
    try {
      const chat = await call('/admin/support/account-center/' + item._id, { method: 'POST' });
      setMember(item); setChatId(chat._id);
      setMessages(await call('/admin/support/account-center/' + chat._id + '/messages'));
    } catch (e: any) { setError(e.message || 'Could not start Account Center conversation'); }
    finally { setBusy(false); }
  };

  const refresh = useCallback(async () => {
    if (!chatId) return;
    try { setMessages(await call('/admin/support/account-center/' + chatId + '/messages')); } catch (e: any) { setError(e.message || 'Could not refresh conversation'); }
  }, [chatId, call]);

  useEffect(() => {
    if (!chatId) return;
    void refresh();
    const timer = window.setInterval(refresh, 10000);
    const token = adminAuthService.getToken();
    const socket = io(SOCKET_URL, { auth: { token }, transports: ['websocket', 'polling'], reconnection: true });
    socketRef.current = socket;
    socket.on('connect', () => socket.emit('join_chat', { chatId }));
    socket.on('new_message', (message: Msg) => {
      if (String(message.chatId || chatId) !== chatId) return;
      setMessages(previous => previous.some(item => item._id === message._id) ? previous : [...previous, message]);
    });
    return () => {
      window.clearInterval(timer);
      socket.off('new_message');
      socket.disconnect();
      if (socketRef.current === socket) socketRef.current = null;
    };
  }, [chatId, refresh]);

  const send = async (event: React.FormEvent) => {
    event.preventDefault(); if (!chatId || !draft.trim()) return;
    setBusy(true);
    try { await call('/admin/support/account-center/' + chatId + '/messages', { method: 'POST', body: JSON.stringify({ content: draft.trim() }) }); setDraft(''); await refresh(); }
    catch (e: any) { setError(e.message || 'Could not send Account Center message'); }
    finally { setBusy(false); }
  };

  return <div className="min-h-screen p-4 text-slate-100 md:p-8">
    <div className="mb-6"><p className="text-xs font-bold uppercase tracking-[.2em] text-violet-400">FemoSpace Account Center</p><h1 className="mt-1 text-3xl font-black">Account Center Messages</h1><p className="mt-2 text-sm text-slate-400">This is separate from FemoSpace Support. A conversation appears to a user only after an administrator initiates it.</p></div>
    {error && <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">{error}</div>}
    <div className="grid gap-5 lg:grid-cols-[360px_1fr]">
      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
        <h2 className="mb-3 font-bold">Find a FemoSpace user</h2>
        <div className="flex gap-2"><input value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') void search(); }} placeholder="Username, Femo ID, email, name…" className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-3 text-sm"/><button onClick={search} disabled={busy} className="rounded-xl bg-violet-600 px-3 text-white"><Search size={18}/></button></div>
        <div className="mt-4 space-y-2">{members.map(item => <button key={item._id} onClick={() => void initiate(item)} className="w-full rounded-xl border border-slate-800 p-3 text-left hover:bg-slate-800"><div className="font-semibold">{[item.profile?.firstName,item.profile?.lastName].filter(Boolean).join(' ') || item.username || 'FemoSpace member'}</div><div className="mt-1 text-xs text-slate-400">@{item.username || '—'} · {item.femoId || item.email || item.femoMail || ''}</div><div className="mt-2 text-xs font-bold text-violet-300">Initiate Account Center message →</div></button>)}</div>
      </section>
      <section className="flex min-h-[60vh] flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70">
        {!chatId ? <div className="m-auto p-8 text-center text-slate-500"><MessageCircle className="mx-auto mb-3" size={34}/>Search for a user and initiate an Account Center conversation.</div> : <>
          <header className="flex items-center gap-3 border-b border-slate-800 p-4"><div className="rounded-xl bg-violet-500/15 p-3"><UserRound className="text-violet-300"/></div><div><h2 className="font-bold">{[member?.profile?.firstName,member?.profile?.lastName].filter(Boolean).join(' ') || member?.username}</h2><p className="text-xs text-violet-300">FemoSpace Account Center · Admin initiated</p></div></header>
          <div className="flex-1 space-y-3 overflow-y-auto p-4">{messages.map(m => <div key={m._id} className={'max-w-[85%] rounded-2xl p-3 text-sm ' + (m.senderId === adminAuthService.getCurrentUser()?.id ? 'ml-auto bg-violet-600' : 'bg-slate-800')}><p className="whitespace-pre-wrap">{m.content}</p><p className="mt-1 text-right text-[10px] opacity-60">{new Date(m.createdAt).toLocaleString()}</p></div>)}{messages.length===0 && <p className="text-center text-xs text-slate-500">No messages yet. Send the first message to open the Account Center for this user.</p>}</div>
          <form onSubmit={send} className="flex gap-2 border-t border-slate-800 p-4"><input value={draft} onChange={e=>setDraft(e.target.value)} maxLength={5000} placeholder="Write an Account Center message…" className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm"/><button disabled={busy || !draft.trim()} className="rounded-xl bg-violet-600 px-4 text-white disabled:opacity-50"><Send size={18}/></button></form>
        </>}
      </section>
    </div>
  </div>;
};

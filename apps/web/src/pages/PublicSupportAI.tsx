import { FormEvent, useRef, useState } from 'react';
import { ArrowLeft, Bot, Headset, Send, ShieldCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { API_BASE_URL } from '../config';

type ChatMessage = { role: 'user' | 'assistant'; content: string };

export const PublicSupportAI = () => {
  const navigate = useNavigate();
  const [messages, setMessages] = useState<ChatMessage[]>([{
    role: 'assistant',
    content: 'Hello! I’m FemoSpace Support AI. Ask me anything about FemoSpace and I’ll do my best to help.',
  }]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);

  const send = async (event: FormEvent) => {
    event.preventDefault();
    const message = input.trim();
    if (!message || busy) return;
    const history = messages.slice(-8);
    setMessages(previous => [...previous, { role: 'user', content: message }]);
    setInput('');
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`${API_BASE_URL}/public-ai/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, history }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || 'Support AI is temporarily unavailable. Please try again.');
      setMessages(previous => [...previous, { role: 'assistant', content: data.content || 'I could not prepare a response. Please try again.' }]);
    } catch (err: any) {
      setError(err?.message || 'Could not connect to FemoSpace Support AI.');
    } finally {
      setBusy(false);
      window.setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
    }
  };

  return (
    <main className="h-[100dvh] min-h-0 overflow-hidden bg-[#0b1220] text-white flex flex-col">
      <header className="flex shrink-0 items-center gap-3 border-b border-white/10 bg-[#111c30] px-4 py-4 sm:px-6">
        <button onClick={() => navigate('/welcome')} aria-label="Back to Welcome" className="rounded-xl p-2 hover:bg-white/10"><ArrowLeft size={20}/></button>
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/20 text-blue-300"><Headset size={22}/></div>
        <div className="min-w-0 flex-1">
          <h1 className="font-bold">Chat with the FemoSpace Support team</h1>
          <p className="text-xs text-emerald-300">AI support available · No login required</p>
        </div>
        <ShieldCheck className="text-emerald-300" size={20}/>
      </header>

      <section className="mx-auto flex h-full min-h-0 w-full max-w-3xl flex-1 flex-col overflow-hidden px-3 py-4 sm:px-6">
        <div className="mb-3 shrink-0 rounded-2xl border border-blue-400/20 bg-blue-500/10 p-3 text-xs leading-5 text-blue-100">
          FemoSpace AI Support uses the configured Gemini, Groq and OpenRouter services with automatic fallback. Do not share passwords, verification codes or payment card details.
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain rounded-2xl border border-white/10 bg-white/[0.03] p-3 sm:p-5">
          {messages.map((item, index) => (
            <div key={index} className={`flex gap-2.5 ${item.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              {item.role === 'assistant' && <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-600"><Bot size={17}/></div>}
              <div className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-4 py-3 text-sm leading-6 ${item.role === 'user' ? 'bg-blue-600 text-white' : 'border border-white/10 bg-[#17243a] text-slate-100'}`}>{item.content}</div>
            </div>
          ))}
          {busy && <div className="flex items-center gap-2 text-sm text-blue-200"><span className="h-2 w-2 animate-pulse rounded-full bg-blue-400"/>FemoSpace AI is thinking…</div>}
          <div ref={bottomRef}/>
        </div>
        {error && <p role="alert" className="mt-3 rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-200">{error}</p>}
        <form onSubmit={send} className="mt-3 flex shrink-0 items-end gap-2 rounded-2xl border border-white/10 bg-[#17243a] p-2">
          <textarea value={input} onChange={event => setInput(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); void send(event as any); } }} maxLength={2000} rows={1} placeholder="Ask FemoSpace Support…" className="max-h-32 min-h-11 flex-1 resize-none bg-transparent px-3 py-3 text-sm text-white outline-none placeholder:text-slate-400"/>
          <button type="submit" disabled={busy || !input.trim()} aria-label="Send message" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-40"><Send size={18}/></button>
        </form>
        <p className="mt-2 shrink-0 text-center text-[11px] text-slate-500">For account-specific help, you may be asked to sign in and continue with a human support agent.</p>
      </section>
    </main>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import { Radio, Play, X, Users, MessageCircle, Send } from 'lucide-react';
import { Room, RoomEvent, Track } from 'livekit-client';
import api from '../../lib/api';

export const LiveStreamPlayer: React.FC<{ streamId: string; title?: string }> = ({ streamId, title = 'Live Stream' }) => {
    const [open, setOpen] = useState(false);
    const [error, setError] = useState('');
    const [viewers, setViewers] = useState(0);
    const [videoId, setVideoId] = useState('');
    const [chat, setChat] = useState<Array<{ id: string; user: string; message: string }>>([]);
    const [message, setMessage] = useState('');
    const mediaRef = useRef<HTMLDivElement>(null);
    const roomRef = useRef<Room | null>(null);

    useEffect(() => {
        if (!open) return;
        let active = true;
        const room = new Room({ adaptiveStream: true, dynacast: true });
        roomRef.current = room;
        const updateViewers = () => setViewers(Math.max(0, room.remoteParticipants.size - 1));
        room.on(RoomEvent.ParticipantConnected, updateViewers);
        room.on(RoomEvent.ParticipantDisconnected, updateViewers);
        room.on(RoomEvent.TrackSubscribed, track => {
            if (!mediaRef.current) return;
            const element = track.attach();
            if (track.kind === Track.Kind.Video) { element.className = 'w-full h-full object-contain'; mediaRef.current.prepend(element); }
            else { (element as HTMLMediaElement).autoplay = true; element.className = 'hidden'; mediaRef.current.append(element); }
        });
        room.on(RoomEvent.TrackUnsubscribed, track => track.detach().forEach(element => element.remove()));
        room.on(RoomEvent.DataReceived, (payload, participant) => {
            try {
                const item = JSON.parse(new TextDecoder().decode(payload));
                if (item?.type === 'chat' && typeof item.message === 'string') setChat(prev => [...prev, { id: item.id || String(Date.now()), user: item.user || participant?.identity || 'Viewer', message: item.message.slice(0, 500) }]);
            } catch { /* Ignore unrelated room data. */ }
        });
        (async () => {
            try {
                const { data } = await api.post('/videos/live/' + streamId + '/token');
                setVideoId(data.videoId || '');
                await room.connect(data.serverUrl, data.token);
                if (!active) { await room.disconnect(); return; }
                updateViewers();
            } catch (err: any) { if (active) setError(err?.response?.data?.message || 'This live stream is not available.'); }
        })();
        return () => { active = false; room.removeAllListeners(); void room.disconnect(); roomRef.current = null; mediaRef.current?.replaceChildren(); };
    }, [open, streamId]);

    const sendChat = async () => {
        const text = message.trim(); if (!text || !roomRef.current) return;
        const item = { id: crypto.randomUUID(), user: 'You', message: text };
        try {
            if (videoId) await api.post('/videos/' + videoId + '/comments', { content: text });
            await roomRef.current.localParticipant.publishData(new TextEncoder().encode(JSON.stringify({ type: 'chat', ...item })), { reliable: true });
            setChat(prev => [...prev, item]); setMessage('');
        } catch { setError('Unable to send chat message.'); }
    };

    return <>
        <button onClick={() => { setError(''); setOpen(true); }} className="w-full mt-3 rounded-xl bg-red-600 hover:bg-red-700 text-white px-4 py-3 flex items-center justify-center gap-2 font-bold">
            <Radio size={18} className="animate-pulse" /> <span>Watch Live</span> <Play size={16} />
        </button>
        {open && <div className="fixed inset-0 z-[9999] bg-black/95 flex items-center justify-center p-2 sm:p-5">
            <div className="w-full max-w-6xl max-h-[95dvh] bg-[#101827] rounded-2xl overflow-hidden flex flex-col md:flex-row border border-white/10">
                <div className="flex-1 min-h-[240px] md:min-h-[65vh] bg-black relative">
                    <div ref={mediaRef} className="w-full h-full min-h-[240px] flex items-center justify-center" />
                    <div className="absolute top-3 left-3 bg-red-600 px-3 py-1.5 rounded-lg text-white text-xs font-black">● LIVE</div>
                    <div className="absolute top-3 right-3 bg-black/70 px-3 py-1.5 rounded-lg text-white text-xs flex items-center gap-2"><Users size={14} /> {viewers} watching</div>
                    <button onClick={() => setOpen(false)} className="absolute bottom-3 right-3 p-3 rounded-full bg-black/70 text-white" aria-label="Leave live stream"><X size={20} /></button>
                    {error && <div role="alert" className="absolute bottom-3 left-3 right-16 p-3 rounded-lg bg-red-950/90 text-red-200 text-sm">{error}</div>}
                </div>
                <aside className="w-full md:w-80 h-[36dvh] md:h-auto flex flex-col border-t md:border-t-0 md:border-l border-white/10">
                    <div className="p-4 border-b border-white/10 text-white font-bold flex items-center gap-2"><MessageCircle size={18} /> {title}</div>
                    <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
                        {chat.map(item => <p key={item.id} className="text-sm break-words"><span className="text-blue-300 font-semibold">{item.user}: </span><span className="text-white">{item.message}</span></p>)}
                        {chat.length === 0 && <p className="text-gray-500 text-sm text-center">Live chat is open</p>}
                    </div>
                    <div className="p-3 border-t border-white/10 flex gap-2"><input value={message} onChange={e => setMessage(e.target.value)} onKeyDown={e => e.key === 'Enter' && void sendChat()} maxLength={500} placeholder="Write a comment…" className="min-w-0 flex-1 rounded-lg bg-white/10 px-3 py-2 text-white text-sm" /><button onClick={() => void sendChat()} className="p-2 rounded-lg bg-blue-600 text-white" aria-label="Send chat"><Send size={17} /></button></div>
                </aside>
            </div>
        </div>}
    </>;
};

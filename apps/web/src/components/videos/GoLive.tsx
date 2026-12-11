import React, { useEffect, useRef, useState } from 'react';
import { X, Radio, Users, MessageCircle, Send, Mic, MicOff, Video, VideoOff } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Room, RoomEvent, Track, createLocalTracks, LocalTrack } from 'livekit-client';
import api from '../../lib/api';

interface GoLiveProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess?: (streamId: string) => void;
    onRecordingSaved?: () => void;
}

type ChatMessage = { id: string; user: string; message: string };

export const GoLive: React.FC<GoLiveProps> = ({ isOpen, onClose, onSuccess, onRecordingSaved }) => {
    const [step, setStep] = useState<'setup' | 'streaming' | 'ended'>('setup');
    const [streamId, setStreamId] = useState('');
    const [liveVideoId, setLiveVideoId] = useState('');
    const [viewers, setViewers] = useState(0);
    const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
    const [newMessage, setNewMessage] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [micEnabled, setMicEnabled] = useState(true);
    const [cameraEnabled, setCameraEnabled] = useState(true);
    const [recordingSaved, setRecordingSaved] = useState(false);
    const [formData, setFormData] = useState({ title: '', description: '', visibility: 'public', saveAsVideo: true });
    const roomRef = useRef<Room | null>(null);
    const localTracksRef = useRef<LocalTrack[]>([]);
    const recorderRef = useRef<MediaRecorder | null>(null);
    const recordedChunksRef = useRef<Blob[]>([]);
    const recordingStartedRef = useRef(false);
    const recordingStartedAtRef = useRef<number>(0);
    const videoRef = useRef<HTMLVideoElement>(null);

    useEffect(() => {
        if (step !== 'streaming' || !videoRef.current) return;
        const camera = localTracksRef.current.find(track => track.kind === Track.Kind.Video);
        if (camera) camera.attach(videoRef.current);
    }, [step]);
    const finishRecording = async () => {
        const recorder = recorderRef.current;
        if (!recordingStartedRef.current || !recorder) return;
        if (recorder.state !== 'inactive') {
            await new Promise<void>(resolve => {
                recorder.addEventListener('stop', () => resolve(), { once: true });
                try { recorder.requestData(); } catch { /* The final dataavailable event is still emitted by stop(). */ }
                recorder.stop();
            });
        }
        recorderRef.current = null; recordingStartedRef.current = false;
        const chunks = recordedChunksRef.current; recordedChunksRef.current = [];
        if (!formData.saveAsVideo || chunks.length === 0) return;
        const blob = new Blob(chunks, { type: recorder.mimeType || 'video/webm' });
        if (blob.size > 100 * 1024 * 1024) { setError('The recording is larger than the current 100 MB upload limit, so it was not saved.'); return; }
        try {
            const form = new FormData();
            const extension = blob.type.includes('mp4') ? 'mp4' : blob.type.includes('quicktime') ? 'mov' : 'webm';
            form.append('file', blob, 'femo-live-' + Date.now() + '.' + extension);
            // Use the Videos GridFS endpoint so recordings are stored durably, not on Render's
            // ephemeral local filesystem. This is the same endpoint used by VideoUpload.
            const uploaded = await api.post('/videos/upload', form);
            const recordingUrl = uploaded.data?.url;
            if (!recordingUrl) throw new Error('Upload completed without a media URL.');
            const duration = recordingStartedAtRef.current ? Math.max(1, Math.round((Date.now() - recordingStartedAtRef.current) / 1000)) : 0;
            await api.post('/videos/live/' + streamId + '/recording', { url: recordingUrl, duration });
            setRecordingSaved(true);
            onRecordingSaved?.();
        } catch (err: any) { setError(err?.response?.data?.message || 'The live stream ended, but its recording could not be saved.'); }
    };
    useEffect(() => {
        if (step !== 'streaming' || !streamId) return;
        const refreshMetrics = async () => {
            try { const { data } = await api.get('/videos/live/' + streamId + '/metrics'); setViewers(Number(data.currentViewers) || 0); }
            catch { /* LiveKit room events still provide a local count if analytics are briefly unavailable. */ }
        };
        void refreshMetrics();
        const timer = window.setInterval(() => void refreshMetrics(), 5000);
        return () => window.clearInterval(timer);
    }, [step, streamId]);
    const stopMedia = async () => {
        await finishRecording();
        roomRef.current?.removeAllListeners();
        await roomRef.current?.disconnect();
        roomRef.current = null;
        localTracksRef.current.forEach(track => track.stop());
        localTracksRef.current = [];
        if (videoRef.current) videoRef.current.srcObject = null;
    };

    useEffect(() => () => { void stopMedia(); }, []);

    const connectAndPublish = async (serverUrl: string, token: string) => {
        const room = new Room({ adaptiveStream: true, dynacast: true });
        roomRef.current = room;
        room.on(RoomEvent.ParticipantConnected, () => setViewers(room.remoteParticipants.size));
        room.on(RoomEvent.ParticipantDisconnected, () => setViewers(room.remoteParticipants.size));
        room.on(RoomEvent.DataReceived, (payload, participant) => {
            try {
                const item = JSON.parse(new TextDecoder().decode(payload));
                if (item?.type === 'chat' && typeof item.message === 'string') {
                    setChatMessages(prev => [...prev, { id: item.id || String(Date.now()), user: item.user || participant?.identity || 'Viewer', message: item.message.slice(0, 500) }]);
                }
            } catch { /* Ignore non-chat room data. */ }
        });
        await room.connect(serverUrl, token);
        const tracks = await createLocalTracks({ audio: true, video: { facingMode: 'user' } });
        localTracksRef.current = tracks;
        for (const track of tracks) await room.localParticipant.publishTrack(track);
        if (formData.saveAsVideo && typeof MediaRecorder !== 'undefined') {
            const recordingStream = new MediaStream(tracks.map(track => track.mediaStreamTrack));
            const supportedMimeType = ['video/mp4;codecs=h264,aac', 'video/mp4', 'video/webm;codecs=vp8,opus', 'video/webm']
                .find(type => MediaRecorder.isTypeSupported(type));
            if (!supportedMimeType) {
                setError('This browser does not support a recording format accepted by FemoSpace.');
                return;
            }
            const recorder = new MediaRecorder(recordingStream, { mimeType: supportedMimeType });
            recorder.ondataavailable = event => { if (event.data.size > 0) recordedChunksRef.current.push(event.data); };
            recorder.start(1000); recorderRef.current = recorder; recordingStartedRef.current = true; recordingStartedAtRef.current = Date.now();
        } else if (formData.saveAsVideo) { setError('This browser cannot record the live stream.'); }
        const cameraTrack = tracks.find(track => track.kind === Track.Kind.Video);
        if (cameraTrack && videoRef.current) cameraTrack.attach(videoRef.current);
        setViewers(room.remoteParticipants.size);
    };

    const handleGoLive = async () => {
        if (!formData.title.trim()) return;
        setBusy(true);
        setError('');
        let createdStreamId = '';
        try {
            const { data } = await api.post('/videos/live/start', {
                title: formData.title.trim(),
                description: formData.description,
                visibility: formData.visibility,
                saveAsVideo: formData.saveAsVideo,
            });
            createdStreamId = data.streamId;
            setStreamId(data.streamId);
            setLiveVideoId(data.videoId || '');
            await connectAndPublish(data.serverUrl, data.token);
            setStep('streaming');
            onSuccess?.(data.streamId);
        } catch (err: any) {
            if (createdStreamId) await api.post('/videos/live/' + createdStreamId + '/end').catch(() => undefined);
            await stopMedia();
            const message = err?.response?.data?.message || err?.message || 'Unable to start the live broadcast. Check camera/microphone permission and try again.';
            setError(Array.isArray(message) ? message.join(' ') : String(message));
        } finally {
            setBusy(false);
        }
    };

    const handleEndStream = async () => {
        if (busy) return;
        setBusy(true);
        try {
            // Finalize and upload the local MediaRecorder while its camera/microphone
            // tracks are still alive. Ending the LiveKit room first can stop those
            // tracks before the browser emits the final recording chunks.
            await finishRecording();
            if (streamId) await api.post(`/videos/live/${streamId}/end`);
            await stopMedia();
            setStep('ended');
        } catch (err: any) {
            // Always release local media even if the server-side end request fails.
            await stopMedia();
            setError(err?.response?.data?.message || 'Could not end the broadcast. Please retry.');
        } finally {
            setBusy(false);
        }
    };

    const sendMessage = async () => {
        const message = newMessage.trim();
        if (!message || !roomRef.current) return;
        const item = { id: crypto.randomUUID(), user: 'You', message };
        try {
            if (liveVideoId) await api.post('/videos/' + liveVideoId + '/comments', { content: message }).catch(() => setError('Message sent, but chat history could not be saved.'));
            await roomRef.current.localParticipant.publishData(
                new TextEncoder().encode(JSON.stringify({ type: 'chat', ...item })),
                { reliable: true },
            );
            setChatMessages(prev => [...prev, item]);
            setNewMessage('');
        } catch {
            setError('Chat message could not be sent.');
        }
    };

    const handleClose = async () => {
        if (step === 'streaming' && !window.confirm('End this live broadcast?')) return;
        if (step === 'streaming') await handleEndStream();
        else await stopMedia();
        setStep('setup');
        setRecordingSaved(false);
        setStreamId('');
        setLiveVideoId('');
        setChatMessages([]);
        setNewMessage('');
        setError('');
        setFormData({ title: '', description: '', visibility: 'public', saveAsVideo: true });
        onClose();
    };

    if (!isOpen) return null;

    return (
        <AnimatePresence>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="fixed inset-0 bg-black/90 backdrop-blur-sm z-50 flex items-center justify-center p-2 sm:p-4">
                <motion.div initial={{ scale: 0.96, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.96, opacity: 0 }}
                    className={`bg-neutral-900 rounded-2xl w-full max-h-[94dvh] overflow-y-auto ${step === 'streaming' ? 'max-w-6xl' : 'max-w-2xl'}`}>
                    <div className="flex items-center justify-between p-4 sm:p-6 border-b border-white/10">
                        <div className="flex items-center gap-3 min-w-0">
                            <span className={`w-3 h-3 rounded-full shrink-0 ${step === 'streaming' ? 'bg-red-500 animate-pulse' : 'bg-gray-500'}`} />
                            <h2 className="text-xl sm:text-2xl font-bold text-white">{step === 'setup' ? 'Go Live' : step === 'streaming' ? 'Live Broadcast' : 'Stream Ended'}</h2>
                            {step === 'streaming' && <span className="bg-red-600 text-white px-3 py-1 rounded-full text-xs font-bold">LIVE</span>}
                        </div>
                        <button onClick={handleClose} className="p-2 hover:bg-white/10 rounded-full text-white" aria-label="Close"><X size={22} /></button>
                    </div>

                    {step === 'setup' && <div className="p-4 sm:p-6 space-y-4">
                        <label className="block text-sm font-semibold text-white">Stream title *
                            <input value={formData.title} onChange={e => setFormData({ ...formData, title: e.target.value })} maxLength={120}
                                className="mt-2 w-full bg-white/10 border border-white/20 rounded-lg px-4 py-3 text-white" placeholder="What's your stream about?" />
                        </label>
                        <label className="block text-sm font-semibold text-white">Description
                            <textarea value={formData.description} onChange={e => setFormData({ ...formData, description: e.target.value })} maxLength={2000} rows={3}
                                className="mt-2 w-full bg-white/10 border border-white/20 rounded-lg px-4 py-3 text-white resize-y" placeholder="Tell viewers what to expect" />
                        </label>
                        <label className="block text-sm font-semibold text-white">Privacy
                            <select value={formData.visibility} onChange={e => setFormData({ ...formData, visibility: e.target.value })} className="mt-2 w-full bg-neutral-800 border border-white/20 rounded-lg px-4 py-3 text-white">
                                <option value="public">Public</option><option value="unlisted">Unlisted</option><option value="private">Private</option>
                            </select>
                        </label>
                        <label className="flex items-center gap-3 bg-white/5 p-4 rounded-lg text-white text-sm">
                            <input type="checkbox" checked={formData.saveAsVideo} onChange={e => setFormData({ ...formData, saveAsVideo: e.target.checked })} className="accent-red-600 w-5 h-5" />
                            Save stream recording to Videos after ending
                        </label>
                        <div className="bg-blue-500/10 border border-blue-500/30 rounded-lg p-4 text-sm text-gray-300">
                            Your camera and microphone will be published through LiveKit. Allow browser permissions when prompted. Viewer chat and participant counts use the LiveKit room.
                        </div>
                        {error && <p role="alert" className="text-red-400 text-sm">{error}</p>}
                        <button onClick={handleGoLive} disabled={!formData.title.trim() || busy}
                            className="w-full px-6 py-4 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white rounded-lg font-bold flex items-center justify-center gap-2">
                            <Radio size={22} />{busy ? 'Connecting…' : 'Go Live'}
                        </button>
                    </div>}

                    {step === 'streaming' && <div className="flex flex-col md:flex-row min-h-[60dvh]">
                        <div className="flex-1 bg-black relative min-h-[260px]">
                            <video ref={videoRef} autoPlay muted playsInline className="w-full h-full min-h-[260px] object-contain" />
                            <div className="absolute top-3 left-3 right-3 flex justify-between gap-2 items-start">
                                <div className="bg-black/70 px-3 py-2 rounded-lg text-white min-w-0">
                                    <div className="font-bold truncate">{formData.title}</div>
                                    <div className="flex items-center gap-2 text-xs text-gray-300 mt-1"><Users size={13} /> {viewers} watching</div>
                                </div>
                                <button onClick={handleEndStream} disabled={busy} className="bg-red-600 text-white px-4 py-2 rounded-lg font-semibold disabled:opacity-50">{busy ? 'Ending…' : 'End Stream'}</button>
                            </div>
                            <div className="absolute bottom-3 left-3 flex gap-2">
                                <button onClick={() => { const t = localTracksRef.current.find(x => x.kind === Track.Kind.Audio); if (t) { if (micEnabled) t.mute(); else t.unmute(); setMicEnabled(!micEnabled); } }} className="p-3 bg-black/70 text-white rounded-full" aria-label="Mute microphone">{micEnabled ? <Mic size={18} /> : <MicOff size={18} />}</button>
                                <button onClick={() => { const t = localTracksRef.current.find(x => x.kind === Track.Kind.Video); if (t) { if (cameraEnabled) t.mute(); else t.unmute(); setCameraEnabled(!cameraEnabled); } }} className="p-3 bg-black/70 text-white rounded-full" aria-label="Turn off camera">{cameraEnabled ? <Video size={18} /> : <VideoOff size={18} />}</button>
                            </div>
                        </div>
                        <div className="w-full md:w-80 min-h-[260px] flex flex-col border-t md:border-t-0 md:border-l border-white/10">
                            <div className="p-4 border-b border-white/10 text-white font-bold flex items-center gap-2"><MessageCircle size={18} /> Live Chat</div>
                            <div className="flex-1 min-h-[150px] max-h-[38dvh] overflow-y-auto p-4 space-y-3">
                                {chatMessages.map(msg => <div key={msg.id} className="text-sm break-words"><span className="font-semibold text-blue-400">{msg.user}: </span><span className="text-white">{msg.message}</span></div>)}
                                {chatMessages.length === 0 && <p className="text-gray-500 text-center text-sm">No messages yet</p>}
                            </div>
                            <div className="p-3 border-t border-white/10 flex gap-2">
                                <input value={newMessage} onChange={e => setNewMessage(e.target.value)} onKeyDown={e => e.key === 'Enter' && void sendMessage()} maxLength={500}
                                    placeholder="Send a message…" className="min-w-0 flex-1 bg-white/10 border border-white/20 rounded-lg px-3 py-2 text-white text-sm" />
                                <button onClick={() => void sendMessage()} className="p-2 bg-red-600 rounded-lg text-white" aria-label="Send message"><Send size={18} /></button>
                            </div>
                            {error && <p className="px-4 pb-3 text-red-400 text-xs">{error}</p>}
                        </div>
                    </div>}

                    {step === 'ended' && <div className="p-10 text-center">
                        <div className="w-20 h-20 bg-green-600 rounded-full flex items-center justify-center mx-auto mb-5 text-white"><Radio size={36} /></div>
                        <h3 className="text-2xl font-bold text-white mb-2">Stream Ended</h3>
                        <p className="text-gray-400">{viewers} concurrent viewers at the end of the broadcast.</p>
                        {recordingSaved && <p className="mt-2 text-green-400 text-sm font-semibold">Recording saved to your Videos and main feed.</p>}
                        <button onClick={handleClose} className="mt-6 px-6 py-3 bg-blue-600 text-white rounded-lg font-semibold">Close</button>
                    </div>}
                </motion.div>
            </motion.div>
        </AnimatePresence>
    );
};

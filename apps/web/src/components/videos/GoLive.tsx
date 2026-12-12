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
    const recordingTracksRef = useRef<MediaStreamTrack[]>([]);
    const recordingFinalizedRef = useRef(false);

    useEffect(() => {
        if (step !== 'streaming' || !videoRef.current) return;
        const camera = localTracksRef.current.find(track => track.kind === Track.Kind.Video);
        if (camera) camera.attach(videoRef.current);
    }, [step]);
    const finishRecording = async () => {
        if (!formData.saveAsVideo || recordingFinalizedRef.current) return;
        const recorder = recorderRef.current;
        if (!recordingStartedRef.current || !recorder) {
            throw new Error('Recording did not start in this browser. The live was not recorded.');
        }
        // Freeze the duration when the broadcaster presses End, before recorder finalization/upload delay.
        const duration = recordingStartedAtRef.current ? Math.max(0.1, (Date.now() - recordingStartedAtRef.current) / 1000) : 1;
        if (recorder.state !== 'inactive') {
            await new Promise<void>((resolve, reject) => {
                const timeout = window.setTimeout(() => reject(new Error('Timed out while finalizing the live recording.')), 15000);
                recorder.addEventListener('stop', () => { window.clearTimeout(timeout); resolve(); }, { once: true });
                recorder.addEventListener('error', () => { window.clearTimeout(timeout); reject(new Error('The browser recording failed.')); }, { once: true });
                try { recorder.requestData(); } catch { /* stop() emits the final dataavailable event */ }
                try { recorder.stop(); } catch (error) { window.clearTimeout(timeout); reject(error); }
            });
        }
        recorderRef.current = null;
        recordingStartedRef.current = false;
        recordingFinalizedRef.current = true;
        const chunks = recordedChunksRef.current;
        recordedChunksRef.current = [];
        const blob = new Blob(chunks, { type: recorder.mimeType || 'video/webm' });
        if (!blob.size) throw new Error('The browser produced an empty recording. Please use an updated Chrome browser and try again.');
        if (blob.size > 100 * 1024 * 1024) throw new Error('The recording is larger than the current 100 MB upload limit and could not be saved.');
        const form = new FormData();
        const extension = blob.type.includes('mp4') ? 'mp4' : blob.type.includes('quicktime') ? 'mov' : 'webm';
        form.append('file', blob, 'femo-live-' + Date.now() + '.' + extension);
        const uploaded = await api.post('/videos/upload', form);
        const recordingUrl = uploaded.data?.url;
        if (!recordingUrl) throw new Error('The upload completed without returning a playable media URL.');
        await api.post('/videos/live/' + streamId + '/recording', { url: recordingUrl, duration });
        recordingTracksRef.current.forEach(track => track.stop());
        recordingTracksRef.current = [];
        setRecordingSaved(true);
        onRecordingSaved?.();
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
        // Cleanup must never be blocked by a failed recording upload.
        try { await finishRecording(); } catch { /* The caller surfaces the save failure. */ }
        roomRef.current?.removeAllListeners();
        await roomRef.current?.disconnect();
        roomRef.current = null;
        localTracksRef.current.forEach(track => track.stop());
        localTracksRef.current = [];
        recordingTracksRef.current.forEach(track => track.stop());
        recordingTracksRef.current = [];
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
        if (formData.saveAsVideo) {
            if (typeof MediaRecorder === 'undefined') throw new Error('This browser does not support live recording. Update Chrome before starting a stream.');
            const mediaTracks = tracks.map(track => track.mediaStreamTrack).filter(track => track.readyState === 'live');
            if (!mediaTracks.some(track => track.kind === 'video')) throw new Error('Camera track is unavailable; recording cannot start.');
            // Clone capture tracks so LiveKit mute/unpublish/cleanup cannot interrupt the local archive.
            const recordingTracks = mediaTracks.map(track => track.clone());
            recordingTracksRef.current = recordingTracks;
            const recordingStream = new MediaStream(recordingTracks);
            const supportedMimeType = ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4;codecs=h264,aac', 'video/mp4']
                .find(type => MediaRecorder.isTypeSupported(type));
            if (!supportedMimeType) throw new Error('This browser has no supported MP4/WebM recording format. Update Chrome and try again.');
            const recorder = new MediaRecorder(recordingStream, { mimeType: supportedMimeType });
            recordedChunksRef.current = [];
            recorder.onerror = () => setError('Browser recording error: the live may not be saved as a video.');
            recorder.ondataavailable = event => { if (event.data && event.data.size > 0) recordedChunksRef.current.push(event.data); };
            recorder.start(500);
            if (recorder.state !== 'recording') throw new Error('The browser did not start recording this live stream.');
            recorderRef.current = recorder;
            recordingStartedRef.current = true;
            recordingFinalizedRef.current = false;
            recordingStartedAtRef.current = Date.now();
        }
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
            recordingTracksRef.current.forEach(track => track.stop());
            recordingTracksRef.current = [];
            const message = err?.response?.data?.message || err?.message || 'Unable to start the live broadcast. Check camera/microphone permission and try again.';
            setError(Array.isArray(message) ? message.join(' ') : String(message));
        } finally {
            setBusy(false);
        }
    };

    const handleEndStream = async () => {
        if (busy) return;
        setBusy(true);
        let recordingError = '';
        let endError = '';
        try {
            // Upload the completed recording before disconnecting the camera/microphone.
            await finishRecording();
        } catch (err: any) {
            recordingError = err?.response?.data?.message || err?.message || 'The live recording could not be saved.';
        }
        try {
            if (streamId) await api.post(`/videos/live/${streamId}/end`);
        } catch (err: any) {
            endError = err?.response?.data?.message || 'The broadcast could not be marked as ended on the server.';
        }
        await stopMedia();
        setStep('ended');
        if (recordingError || endError) setError([recordingError, endError].filter(Boolean).join(' '));
        setBusy(false);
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
                className="fixed inset-0 bg-black/55 backdrop-blur-sm z-[120] flex items-center justify-center p-2 sm:p-4 pt-[max(8px,env(safe-area-inset-top))] pb-[max(8px,env(safe-area-inset-bottom))]">
                <motion.div initial={{ scale: 0.96, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.96, opacity: 0 }}
                    className={`bg-white dark:bg-neutral-900 rounded-2xl w-full max-h-[calc(100dvh-16px)] overflow-y-auto overscroll-contain shadow-2xl border border-gray-200 dark:border-white/10 ${step === 'streaming' ? 'max-w-6xl' : 'max-w-2xl'}`}>
                    <div className="sticky top-0 z-10 flex items-center justify-between p-4 sm:p-5 border-b border-gray-200 dark:border-white/10 bg-white dark:bg-neutral-900">
                        <div className="flex items-center gap-3 min-w-0">
                            <span className={`w-3 h-3 rounded-full shrink-0 ${step === 'streaming' ? 'bg-red-500 animate-pulse' : 'bg-gray-500'}`} />
                            <h2 className="text-lg sm:text-xl font-bold text-gray-900 dark:text-white">{step === 'setup' ? 'Go Live' : step === 'streaming' ? 'Live Broadcast' : 'Stream Ended'}</h2>
                            {step === 'streaming' && <span className="bg-red-600 text-white px-3 py-1 rounded-full text-xs font-bold">LIVE</span>}
                        </div>
                        <button onClick={handleClose} className="p-2 hover:bg-gray-100 dark:hover:bg-white/10 rounded-full text-gray-700 dark:text-white" aria-label="Close"><X size={22} /></button>
                    </div>

                    {step === 'setup' && <div className="p-4 sm:p-5 space-y-4 bg-white dark:bg-neutral-900">
                        <label className="block text-sm font-semibold text-gray-800 dark:text-gray-100">Stream title *
                            <input value={formData.title} onChange={e => setFormData({ ...formData, title: e.target.value })} maxLength={120}
                                className="mt-2 w-full bg-gray-50 dark:bg-white/10 border border-gray-200 dark:border-white/20 rounded-xl px-4 py-3 text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="What's your stream about?" />
                        </label>
                        <label className="block text-sm font-semibold text-white">Description
                            <textarea value={formData.description} onChange={e => setFormData({ ...formData, description: e.target.value })} maxLength={2000} rows={3}
                                className="mt-2 w-full bg-gray-50 dark:bg-white/10 border border-gray-200 dark:border-white/20 rounded-xl px-4 py-3 text-gray-900 dark:text-white placeholder:text-gray-400 resize-y focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="Tell viewers what to expect" />
                        </label>
                        <label className="block text-sm font-semibold text-white">Privacy
                            <select value={formData.visibility} onChange={e => setFormData({ ...formData, visibility: e.target.value })} className="mt-2 w-full bg-gray-50 dark:bg-neutral-800 border border-gray-200 dark:border-white/20 rounded-xl px-4 py-3 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500">
                                <option value="public">Public</option><option value="unlisted">Unlisted</option><option value="private">Private</option>
                            </select>
                        </label>
                        <label className="flex items-center gap-3 bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 p-3 sm:p-4 rounded-xl text-gray-800 dark:text-white text-sm">
                            <input type="checkbox" checked={formData.saveAsVideo} onChange={e => setFormData({ ...formData, saveAsVideo: e.target.checked })} className="accent-red-600 w-5 h-5" />
                            Save stream recording to Videos after ending
                        </label>
                        <div className="bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/30 rounded-xl p-3 sm:p-4 text-sm text-blue-900 dark:text-gray-300">
                            Your camera and microphone will be published through LiveKit. Allow browser permissions when prompted. Viewer chat and participant counts use the LiveKit room.
                        </div>
                        {error && <p role="alert" className="text-red-400 text-sm">{error}</p>}
                        <button onClick={handleGoLive} disabled={!formData.title.trim() || busy}
                            className="w-full px-5 py-3.5 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white rounded-xl font-bold flex items-center justify-center gap-2 shadow-sm">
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
                            <div className="p-4 border-b border-gray-200 dark:border-white/10 text-gray-900 dark:text-white font-bold flex items-center gap-2"><MessageCircle size={18} /> Live Chat</div>
                            <div className="flex-1 min-h-[150px] max-h-[38dvh] overflow-y-auto p-4 space-y-3">
                                {chatMessages.map(msg => <div key={msg.id} className="text-sm break-words"><span className="font-semibold text-blue-500 dark:text-blue-400">{msg.user}: </span><span className="text-gray-800 dark:text-white">{msg.message}</span></div>)}
                                {chatMessages.length === 0 && <p className="text-gray-500 text-center text-sm">No messages yet</p>}
                            </div>
                            <div className="p-3 border-t border-gray-200 dark:border-white/10 flex gap-2">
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
                        {error && <p role="alert" className="mt-3 text-red-400 text-sm">{error}</p>}
                        {!recordingSaved && !error && formData.saveAsVideo && <p className="mt-2 text-amber-300 text-sm">Recording save was not confirmed.</p>}
                        <button onClick={handleClose} className="mt-6 px-6 py-3 bg-blue-600 text-white rounded-lg font-semibold">Close</button>
                    </div>}
                </motion.div>
            </motion.div>
        </AnimatePresence>
    );
};

import React, { useRef, useEffect, useState } from 'react';
import { Phone, Video, MoreVertical, ArrowLeft, Plus, Send, Smile, Mic, Square, X, Image as ImageIcon, Film, FileText, Camera, MapPin } from 'lucide-react';
import { Chat, Message, Participant } from '../../services/chat.service';
import { MessageBubble } from './MessageBubble';
import { UserBadge } from '../common/UserBadge';
import { useAuth } from '../../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';

interface ChatMainProps {
    selectedChat: Chat | null;
    messages: Message[];
    typingUser: string | null;
    onBack?: () => void;
    isOtherOnline?: boolean;
    otherLastSeenAt?: string | Date;
    otherUserId?: string;
    lastSeenByUser?: Record<string, string>;
    onSendMessage: (text: string, file?: File, extraMetadata?: { duration?: number }) => void;
    onCall: (type: 'voice' | 'video') => void;
    onTyping: (isTyping: boolean) => void;
    onReact: (messageId: string, emoji: string) => void;
    onMenuAction: (action: string) => void;
}

export const ChatMain: React.FC<ChatMainProps> = ({
    selectedChat,
    messages,
    typingUser,
    onBack,
    isOtherOnline = false,
    otherLastSeenAt,
    otherUserId = '',
    lastSeenByUser = {},
    onSendMessage,
    onCall,
    onTyping,
    onReact,
    onMenuAction
}) => {
    const { user } = useAuth();
    const navigate = useNavigate();
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const [inputText, setInputText] = React.useState('');
    const [files, setFiles] = useState<File[]>([]);
    const [sendingBatch, setSendingBatch] = useState(false);
    const [emojiOpen, setEmojiOpen] = useState(false);
    const [menuOpen, setMenuOpen] = useState(false);
    const [attachmentMenuOpen, setAttachmentMenuOpen] = useState(false);
    const [searchOpen, setSearchOpen] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [infoOpen, setInfoOpen] = useState(false);
    const [presenceNow, setPresenceNow] = useState(Date.now());
    useEffect(() => { const timer = window.setInterval(() => setPresenceNow(Date.now()), 30000); return () => window.clearInterval(timer); }, []);
    const [recording, setRecording] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const photoInputRef = useRef<HTMLInputElement>(null);
    const videoInputRef = useRef<HTMLInputElement>(null);
    const documentInputRef = useRef<HTMLInputElement>(null);
    const cameraInputRef = useRef<HTMLInputElement>(null);
    const recorderRef = useRef<MediaRecorder | null>(null);
    const recordingStartedAt = useRef<number>(0);
    const emojiList = ['😀','😂','🥰','😍','😘','😊','😉','😭','😢','😮','😎','🤔','🙏','👍','👎','❤️','🔥','🎉','👏','💯','💖','🤣','🥳','🤗','😡','💔'];
    const toggleRecording = async () => {
        if (recording && recorderRef.current) { recorderRef.current.stop(); setRecording(false); return; }
        try {
            if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') throw new Error('Recording unsupported');
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            const mimeType = ['audio/webm;codecs=opus','audio/webm','audio/mp4'].find(type => MediaRecorder.isTypeSupported(type));
            const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
            const chunks: BlobPart[] = [];
            recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
            recorder.onstop = () => { const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }); const ext = blob.type.includes('mp4') ? 'm4a' : 'webm'; const duration = Math.max(1, Math.round((Date.now() - recordingStartedAt.current) / 1000)); if (blob.size > 0) onSendMessage('', new File([blob], 'voice-message.' + ext, { type: blob.type }), { duration }); else alert('Voice recording was empty. Please record again.'); stream.getTracks().forEach(track => track.stop()); };
            recorderRef.current = recorder; recordingStartedAt.current = Date.now(); recorder.start(250); setRecording(true);
        } catch (error) { console.error('Voice recording failed', error); alert('Microphone access failed. Please allow microphone permission and try again.'); }
    };

    const latestMessageId = messages.length
        ? String(messages[messages.length - 1]._id || messages.length)
        : '';

    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    };

    // Only follow the conversation when the selected chat changes or a genuinely
    // new last message arrives. Typing indicators, polling/reconciliation renders,
    // reactions, and other state updates must never pull the reader away from history.
    useEffect(() => {
        scrollToBottom();
    }, [selectedChat?._id, latestMessageId]);

    const getOtherParticipant = (chat: Chat) => {
        if (!chat.participants) return {} as Participant;
        const currentId = String(user?.id || (user as any)?._id || '');
        const normalized = chat.participants.map((entry: any) => entry?.user || entry).filter(Boolean);
        return normalized.find((p: any) => String(p._id || p.id || p.userId || '') !== currentId) || normalized[0] || ({} as Participant);
    };

    const handleSend = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!inputText.trim() && files.length === 0) return;
        if (sendingBatch) return;
        setSendingBatch(true);
        const batch = [...files];
        const messageText = inputText.trim();
        try {
            if (batch.length === 0) {
                await onSendMessage(messageText);
            } else {
                for (let index = 0; index < batch.length; index += 1) {
                    await onSendMessage(index === 0 ? messageText : '', batch[index]);
                }
            }
            setInputText('');
            setFiles([]);
            onTyping(false);
        } finally {
            setSendingBatch(false);
        }
    };

    const handleTyping = (e: React.ChangeEvent<HTMLInputElement>) => {
        setInputText(e.target.value);
        onTyping(true);
        // Debounce handled in parent or here with timer
    };

    if (!selectedChat) {
        return (
            <div className="hidden md:flex flex-1 flex-col items-center justify-center bg-gray-50/30 dark:bg-[#080d1a] text-center p-12">
                <div className="w-24 h-24 bg-blue-50 dark:bg-blue-900/10 rounded-full flex items-center justify-center mb-6">
                    <div className="text-blue-600">
                        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
                    </div>
                </div>
                <h2 className="text-2xl font-black dark:text-white mb-2">Connect with Friends</h2>
                <p className="text-gray-500 dark:text-gray-400 max-w-sm">Select a conversation or start a new chat to begin messaging.</p>
            </div>
        );
    }

    const other = getOtherParticipant(selectedChat);
    const officialChannel = selectedChat.type === 'support' || selectedChat.type === 'account-center';
    const isAccountCenterChat = selectedChat.type === 'account-center' || selectedChat.supportMeta?.channel === 'account-center' || String(selectedChat.name || '').trim().toLowerCase() === 'femospace account center';
    const supportClosed = Boolean(!isAccountCenterChat && selectedChat.supportMeta?.isSupport && selectedChat.supportMeta.resolution !== 'reject' && selectedChat.supportMeta.liveAgentState !== 'rejected' && (selectedChat.supportMeta.status === 'resolved' || selectedChat.supportMeta.liveAgentState === 'resolved'));
    const closedMessage = selectedChat.supportMeta?.resolution === 'reject' ? 'This support conversation was rejected and closed by the Support Team.' : 'This support conversation has been completed.';
    const displayOnline = officialChannel || isOtherOnline;
    const effectiveLastSeenAt = (otherUserId && lastSeenByUser[otherUserId]) || otherLastSeenAt;
    const offlineLabel = (() => { if (!effectiveLastSeenAt) return 'Offline'; const diff = Math.max(0, presenceNow - new Date(effectiveLastSeenAt).getTime()); const mins = Math.floor(diff / 60000); if (mins < 1) return 'Offline just now'; if (mins < 60) return `Offline ${mins}m ago`; const hours = Math.floor(mins / 60); if (hours < 24) return `Offline ${hours}h ago`; const days = Math.floor(hours / 24); return `Offline ${days}d ago`; })();
    const participantName = [other?.firstName || other?.profile?.firstName, other?.lastName || other?.profile?.lastName].filter(Boolean).join(' ').trim() || other?.displayName || other?.fullName || other?.username || other?.name || other?.femoId || 'FemoSpace user';
    const title = selectedChat.type === 'direct' ? participantName : (selectedChat.name || participantName);
    const image = officialChannel ? '/icons/Favicon.png' : (selectedChat.avatar || other?.avatarUrl || other?.profile?.avatarUrl || other?.profileImage || other?.profilePicture || other?.avatar || '/icons/Favicon.png');

    return (
        <div className="flex-1 min-w-0 min-h-0 flex flex-col h-full w-full overflow-hidden bg-gray-50/30 dark:bg-[#080d1a] relative">
            {/* Header */}
            <div className="shrink-0 min-w-0 p-2 sm:p-4 border-b border-gray-100 dark:border-gray-800 bg-white/80 dark:bg-[#0f172a]/80 backdrop-blur-md flex justify-between items-center gap-2 z-10 shadow-sm">
                <div className="flex items-center gap-3">
                    <button onClick={onBack} className="md:hidden p-2 text-gray-500 hover:bg-gray-100 rounded-full">
                        <ArrowLeft size={20} />
                    </button>
                    <button type="button" onClick={() => other?.username && navigate(`/profile/${encodeURIComponent(other.username)}`)} className="relative shrink-0" aria-label={`Open ${participantName} profile`}>
                        <img src={image} alt={participantName} onError={(event) => { event.currentTarget.src = '/icons/Favicon.png'; }} className="w-10 h-10 rounded-full object-cover border border-gray-200 dark:border-gray-700" />
                        {displayOnline && <div className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-green-500 border-2 border-white dark:border-gray-900 rounded-full" />}
                    </button>
                    <button type="button" onClick={() => other?.username && navigate(`/profile/${other.username}`)} className="text-left min-w-0">
                        <h2 className="font-bold dark:text-white leading-tight text-sm md:text-base flex items-center gap-1.5">{title}{other?.isVip && <UserBadge type="vip" size={16} />}{other?.isCreatorCertified && <UserBadge type="creator" size={16} />}</h2>
                        <p className={`text-[11px] font-semibold flex items-center gap-1 ${displayOnline ? "text-green-500" : "text-gray-400"}`}>
                            {typingUser ? <span className="animate-pulse">Typing...</span> : displayOnline ? <><span className="inline-block w-1.5 h-1.5 rounded-full bg-green-500" />Online</> : offlineLabel}
                        </p>
                    </button>
                </div>
                <div className="flex items-center gap-1 md:gap-2">
                    {!officialChannel && <button onClick={() => onCall('voice')} className="p-2 md:p-2.5 text-gray-500 hover:text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-xl transition-all">
                        <Phone size={20} />
                    </button>}
                    {!officialChannel && <button onClick={() => onCall('video')} className="p-2 md:p-2.5 text-gray-500 hover:text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-xl transition-all">
                        <Video size={20} />
                    </button>}
                    <div className="relative">
                        <button type="button" aria-label="Chat options" aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(value => !value)} className="p-2 md:p-2.5 text-gray-500 hover:bg-gray-50 dark:hover:bg-gray-800/40 rounded-xl">
                            <MoreVertical size={20} />
                        </button>
                        {menuOpen && <div role="menu" aria-label="Chat options" className="absolute right-0 top-full mt-2 z-50 w-56 max-h-[70vh] overflow-y-auto rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-[#111827] shadow-xl py-1">
                            {[
                                ['info', 'Chat info'],
                                ['search', 'Search messages'],
                                ['mute', 'Mute / Unmute'],
                                ['pin', 'Pin / Unpin chat'],
                                ['archive', 'Archive / Unarchive'],
                                ['clear', 'Clear chat'],
                                ['delete', 'Delete chat'],
                                ['block', 'Block / Unblock user'],
                                ['report', 'Report user']
                            ].map(([action, label]) => <button key={action} type="button" role="menuitem" onClick={() => { setMenuOpen(false); if (action === 'search') { setSearchTerm(''); setSearchOpen(true); } else if (action === 'info') { setInfoOpen(true); } else { onMenuAction(action); } }} className="w-full text-left px-4 py-2.5 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors">{label}</button>)}
                        </div>}
                    </div>
                </div>
            </div>

            {/* Messages Area */}
            <div className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden p-2 sm:p-4 md:p-6 flex flex-col gap-2 scroll-smooth">
                {messages.length === 0 ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-center opacity-50">
                        <p className="text-sm">No messages yet. Say hello!</p>
                    </div>
                ) : (
                    messages.map((msg, idx) => (
                        <MessageBubble
                            key={msg._id || idx}
                            message={msg}
                            isMe={msg.senderId === (user?.id || (user as any)._id)}
                            onReact={onReact}
                        />
                    ))
                )}
                <div ref={messagesEndRef} />
            </div>

            {searchOpen && <div className="absolute inset-0 z-[60] bg-black/50 flex items-center justify-center p-3 sm:p-6" onMouseDown={event => { if (event.target === event.currentTarget) setSearchOpen(false); }}>
                <section role="dialog" aria-modal="true" aria-label="Search messages" className="w-full max-w-xl max-h-[85%] flex flex-col rounded-2xl bg-white dark:bg-[#111827] shadow-2xl overflow-hidden">
                    <div className="p-4 border-b border-gray-200 dark:border-gray-700 flex items-center gap-3"><div className="flex-1"><h3 className="font-bold text-gray-900 dark:text-white">Search in this chat</h3><p className="text-xs text-gray-500">Search messages currently loaded in this conversation</p></div><button type="button" onClick={() => setSearchOpen(false)} aria-label="Close search" className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800"><X size={18}/></button></div>
                    <div className="p-3"><input autoFocus value={searchTerm} onChange={event => setSearchTerm(event.target.value)} placeholder="Type to search messages..." className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 px-4 py-3 text-sm text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-blue-500"/></div>
                    <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2">{searchTerm.trim() ? messages.filter(message => (message.content || '').toLowerCase().includes(searchTerm.trim().toLowerCase())).map(message => <button type="button" key={message._id} onClick={() => setSearchOpen(false)} className="w-full text-left p-3 rounded-xl bg-gray-50 dark:bg-gray-800 hover:bg-blue-50 dark:hover:bg-blue-900/20"><p className="text-sm text-gray-800 dark:text-gray-100 break-words">{message.content}</p><p className="text-[11px] text-gray-500 mt-1">{new Date(message.createdAt).toLocaleString()}</p></button>) : <p className="text-sm text-center text-gray-500 py-8">Enter a word or phrase to find messages.</p>}{searchTerm.trim() && !messages.some(message => (message.content || '').toLowerCase().includes(searchTerm.trim().toLowerCase())) && <p className="text-sm text-center text-gray-500 py-8">No matching messages found.</p>}</div>
                </section>
            </div>}
            {infoOpen && <div className="absolute inset-0 z-[60] bg-black/50 flex items-center justify-center p-3 sm:p-6" onMouseDown={event => { if (event.target === event.currentTarget) setInfoOpen(false); }}>
                <section role="dialog" aria-modal="true" aria-label="Chat information" className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#111827] shadow-2xl p-5">
                    <div className="flex items-center justify-between mb-4"><h3 className="font-bold text-lg text-gray-900 dark:text-white">Chat information</h3><button type="button" onClick={() => setInfoOpen(false)} aria-label="Close chat information" className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800"><X size={18}/></button></div>
                    <div className="flex flex-col items-center text-center"><img src={image} alt="" className="w-16 h-16 rounded-full object-cover mb-3"/><p className="font-semibold text-gray-900 dark:text-white">{title}</p><p className="text-xs text-gray-500 mt-1 capitalize">{selectedChat.type} chat</p></div>
                    <div className="mt-5 text-sm text-gray-600 dark:text-gray-300 space-y-2"><p><span className="font-semibold">Participant:</span> {participantName}</p><p><span className="font-semibold">Status:</span> {displayOnline ? 'Online' : offlineLabel}</p></div>
                </section>
            </div>}
            {/* Input Area */}
            <div className="shrink-0 p-2 sm:p-4 bg-white dark:bg-[#0f172a] border-t border-gray-100 dark:border-gray-800">
                {supportClosed ? (
                    <div role="status" className="mx-auto max-w-5xl rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                        <strong className="block">Conversation ended</strong>
                        <span>{closedMessage} You can start a new support request from Help &amp; Support.</span>
                    </div>
                ) : <>
                {files.length > 0 && (
                    <div className="max-w-5xl mx-auto mb-2 flex flex-wrap gap-2">
                        {files.map((selectedFile, index) => (
                            <div key={index} className="flex items-center gap-2 max-w-full rounded-lg bg-blue-50 dark:bg-blue-900/20 px-2.5 py-1.5 text-xs text-blue-700 dark:text-blue-200">
                                <span className="max-w-[180px] truncate">{selectedFile.name}</span>
                                <button type="button" disabled={sendingBatch} onClick={() => setFiles(previous => previous.filter((_, fileIndex) => fileIndex !== index))} aria-label="Remove selected file"><X size={14} /></button>
                            </div>
                        ))}
                        <span className="self-center text-xs text-gray-500">{files.length}/20 selected</span>
                    </div>
                )}
                <form onSubmit={handleSend} className="flex items-center gap-1.5 sm:gap-3 md:gap-4 w-full min-w-0 max-w-5xl mx-auto">
                    {[fileInputRef, photoInputRef, videoInputRef, documentInputRef, cameraInputRef].map((ref, index) => (
                        <input key={index} ref={ref} type="file" multiple={index !== 4} accept={index === 1 ? "image/*" : index === 2 ? "video/*" : index === 3 ? ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip" : index === 4 ? "image/*" : undefined} capture={index === 4 ? "environment" : undefined} className="hidden" onChange={event => {
                            const chosen = Array.from(event.target.files || []);
                            if (chosen.length) setFiles(previous => [...previous, ...chosen].slice(0, 20));
                            event.target.value = '';
                        }} />
                    ))}
                    <div className="relative">
                        <button type="button" onClick={() => setAttachmentMenuOpen(value => !value)} className="w-10 h-10 shrink-0 flex items-center justify-center rounded-full bg-blue-50 text-blue-600 hover:bg-blue-100 dark:bg-blue-900/30 dark:text-blue-300 transition-colors" aria-label="Add attachment" aria-expanded={attachmentMenuOpen}>
                            <Plus size={24} strokeWidth={2.4} />
                        </button>
                        {attachmentMenuOpen && <div role="menu" aria-label="Attach to message" className="absolute bottom-full left-0 mb-3 z-[100] w-56 rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-[#111827] shadow-2xl p-2">
                            {[
                                { label: 'Photos', icon: <ImageIcon size={18}/>, action: () => photoInputRef.current?.click(), color: 'text-pink-500' },
                                { label: 'Videos', icon: <Film size={18}/>, action: () => videoInputRef.current?.click(), color: 'text-purple-500' },
                                { label: 'Documents', icon: <FileText size={18}/>, action: () => documentInputRef.current?.click(), color: 'text-blue-500' },
                                { label: 'Take photo', icon: <Camera size={18}/>, action: () => cameraInputRef.current?.click(), color: 'text-amber-500' },
                                { label: 'Share location', icon: <MapPin size={18}/>, action: () => {
                                    setAttachmentMenuOpen(false);
                                    if (!navigator.geolocation) { alert('Location sharing is not supported by this device/browser.'); return; }
                                    navigator.geolocation.getCurrentPosition(position => {
                                        const { latitude, longitude } = position.coords;
                                        onSendMessage('My location: https://www.google.com/maps?q=' + latitude + ',' + longitude);
                                    }, error => alert(error.code === 1 ? 'Location permission was denied.' : 'Could not get your location. Please try again.'), { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
                                }, color: 'text-green-500' }
                            ].map(item => <button key={item.label} type="button" role="menuitem" onClick={() => { setAttachmentMenuOpen(false); item.action(); }} className="w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800"><span className={item.color}>{item.icon}</span>{item.label}</button>)}
                        </div>}
                    </div>
                    <div className="flex-1 relative">
                        <input
                            type="text"
                            value={inputText}
                            onChange={handleTyping}
                            onBlur={() => onTyping(false)}
                            placeholder="Type a message..."
                            className="w-full min-w-0 bg-gray-50 dark:bg-gray-800 border-none rounded-xl sm:rounded-2xl px-3 sm:px-5 py-3 sm:py-3.5 focus:ring-2 focus:ring-blue-500/50 dark:text-white transition-all text-sm outline-none"
                        />
                        <button type="button" onClick={() => setEmojiOpen(value => !value)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-yellow-500" aria-label="Choose emoji"><Smile size={20} /></button>
                        {emojiOpen && <div className="absolute bottom-full right-0 mb-2 z-30 grid grid-cols-7 gap-1 p-2 rounded-xl bg-white dark:bg-gray-800 border shadow-xl">{emojiList.map(emoji => <button type="button" key={emoji} onClick={() => { setInputText(value => value + emoji); setEmojiOpen(false); }} className="text-xl p-1 hover:bg-gray-100 rounded">{emoji}</button>)}</div>}
                    </div>
                    {inputText.trim() || files.length > 0 ? (
                        <button type="submit" disabled={sendingBatch} aria-label="Send selected messages" className="w-12 h-12 disabled:opacity-50 bg-blue-600 text-white rounded-2xl flex items-center justify-center shadow-lg shadow-blue-500/30 hover:bg-blue-700 transition-all transform hover:scale-105">
                            {sendingBatch ? <span className="text-xs font-bold">…</span> : <Send size={20} />}
                        </button>
                    ) : (
                        <button type="button" onClick={toggleRecording} className={`w-12 h-12 rounded-2xl flex items-center justify-center ${recording ? 'bg-red-600 text-white animate-pulse' : 'bg-gray-100 dark:bg-gray-800 text-gray-500'}`} aria-label={recording ? 'Stop recording' : 'Record voice message'}>
                            {recording ? <Square size={18} fill="currentColor" /> : <Mic size={20} />}
                        </button>
                    )}
                </form>
                </>}
            </div>
        </div>
    );
};

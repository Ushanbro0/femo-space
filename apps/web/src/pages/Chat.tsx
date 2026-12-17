import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../contexts/AuthContext';
import { useSocket } from '../contexts/SocketContext';
import { chatService, Chat as ChatType, Message } from '../services/chat.service';
import Peer from 'simple-peer';
import { MessageSquare, Bot, Camera, Headset } from 'lucide-react';

// Components
import { ChatSidebar } from '../components/chat/ChatSidebar';
import { ChatMain } from '../components/chat/ChatMain';
import { CallOverlay } from '../components/chat/CallOverlay';
import { AIAssistantTab } from '../components/chat/AIAssistantTab';
import { CameraTab } from '../components/chat/CameraTab';

type TabType = 'messages' | 'ai' | 'camera';

export const Chat = () => {
    const { t } = useTranslation();
    const { user } = useAuth();
    const { socket, onlineUserIds, lastSeenByUser } = useSocket();

    // Tab State
    const [activeTab, setActiveTab] = useState<TabType>('messages');

    // Chat UI State
    const [chats, setChats] = useState<ChatType[]>([]);
    const [selectedChat, setSelectedChat] = useState<ChatType | null>(null);
    const [messages, setMessages] = useState<Message[]>([]);
    const [typingUsers, setTypingUsers] = useState<Record<string, string | null>>({});
    const onlineUsers = onlineUserIds;
    const currentUserId = String(user?.id || (user as any)?._id || '');
    const selectedOtherParticipant = selectedChat?.participants?.map((entry: any) => entry?.user || entry).find((entry: any) => String(entry?._id || entry?.id || entry?.userId || '') !== currentUserId);
    const selectedOtherUserId = String(selectedOtherParticipant?._id || selectedOtherParticipant?.id || selectedOtherParticipant?.userId || '');
    const [menuDialog, setMenuDialog] = useState<{ title: string; message: string; confirmLabel: string; run: () => Promise<void> } | null>(null);
    const [menuNotice, setMenuNotice] = useState('');
    const [showLiveSupportDialog, setShowLiveSupportDialog] = useState(false);
    const [liveSupportTopic, setLiveSupportTopic] = useState('Technical issue');
    const [liveSupportNotice, setLiveSupportNotice] = useState('');
    const [liveSupportBusy, setLiveSupportBusy] = useState(false);
    const [supportAgentsOnline, setSupportAgentsOnline] = useState(false);

    // Call State
    const [callData, setCallData] = useState<{
        active: boolean;
        incoming: boolean;
        peer?: Peer.Instance;
        stream?: MediaStream;
        remoteStream?: MediaStream;
        type: 'voice' | 'video';
        otherUser?: any;
        isMuted: boolean;
        isVideoOff: boolean;
    }>({
        active: false,
        incoming: false,
        type: 'voice',
        isMuted: false,
        isVideoOff: false
    });

    // Routing Logic
    useEffect(() => {
        const path = window.location.pathname;
        if (path.includes('/chat/ai')) setActiveTab('ai');
        else if (path.includes('/chat/camera')) setActiveTab('camera');
        else setActiveTab('messages');
    }, []);

    const handleTabChange = (tab: TabType) => {
        setActiveTab(tab);
        const url = tab === 'messages' ? '/chat' : `/chat/${tab}`;
        window.history.pushState({}, '', url);
    };

    const initializeSupportChat = async () => {
        try {
            const supportChat = await chatService.createSupportChat();
            if (!supportChat || supportChat.type !== 'support') {
                throw new Error('The Support endpoint did not return a FemoSpace Support conversation.');
            }
            setActiveTab('messages');
            setChats(prev => [supportChat, ...prev.filter(chat => chat._id !== supportChat._id)]);
            setSelectedChat(supportChat);
            window.history.replaceState({}, '', '/chat');
        } catch (err) {
            console.error('Failed to initialize support chat:', err);
            window.dispatchEvent(new CustomEvent('femo:chat-error', { detail: 'Could not open FemoSpace Support. Please refresh and try again.' }));
        }
    };

    useEffect(() => {
        if (selectedChat?.type !== 'support') { setSupportAgentsOnline(false); return; }
        let active = true;
        const check = async () => { try { const status = await chatService.getSupportAvailability(); if (active) setSupportAgentsOnline(Boolean(status.online)); } catch { if (active) setSupportAgentsOnline(false); } };
        void check();
        const timer = window.setInterval(check, 20000);
        return () => { active = false; window.clearInterval(timer); };
    }, [selectedChat?._id, selectedChat?.type]);

    // --- Chat Logic (Preserved) ---
    useEffect(() => {
        const queryParams = new URLSearchParams(window.location.search);
        const openSupport = queryParams.get('support') === 'true' || queryParams.get('channel') === 'support';
        if (openSupport) setSelectedChat(null);
        fetchChats().then(() => {
            if (openSupport) void initializeSupportChat();
        });
    }, []);

    useEffect(() => {
        if (socket && chats.length > 0) {
            chats.forEach(chat => {
                socket.emit('join_chat', { chatId: chat._id });
            });
        }
    }, [socket, chats]);

    useEffect(() => {
        if (selectedChat) {
            fetchMessages(selectedChat._id);
            socket?.emit('join_chat', { chatId: selectedChat._id });
            chatService.markAsSeen(selectedChat._id).then(() => {
                window.dispatchEvent(new Event('femo:chat-unread-refresh'));
                fetchChats();
            }).catch(error => console.warn('Could not mark chat as seen', error));
        }
    }, [selectedChat, socket]);

    useEffect(() => {
        if (!socket) return;

        socket.on('new_message', (message: Message) => {
            // Socket payloads may serialize Mongo ObjectIds differently from the
            // string IDs held by the selected chat. Normalize before routing the
            // final support message so the closed-state notice never races ahead
            // of the actual message bubble.
            const messageChatId = String((message as any)?.chatId?._id || (message as any)?.chatId || '');
            const selectedChatId = String(selectedChat?._id || '');
            const isSelectedChatMessage = Boolean(selectedChatId && messageChatId === selectedChatId);
            if (isSelectedChatMessage) {
                setMessages(prev => prev.some(existing => String(existing._id) === String(message._id)) ? prev : [...prev, message]);
                if (message.metadata?.system === 'support-submitted' || message.metadata?.system === 'support-rejected' || message.metadata?.system === 'support-request-rejected') {
                    const rejected = message.metadata.system !== 'support-submitted';
                    const resolution: 'reject' | 'submit' = rejected ? 'reject' : 'submit';
                    const supportMeta = { isSupport: true, status: rejected ? 'open' as const : 'resolved' as const, liveAgentState: rejected ? 'rejected' : 'resolved', resolution };
                    setSelectedChat(prev => prev && String(prev._id) === messageChatId ? { ...prev, supportMeta: { ...prev.supportMeta, ...supportMeta } } : prev);
                    setChats(prev => prev.map(chat => String(chat._id) === messageChatId ? { ...chat, supportMeta: { ...chat.supportMeta, ...supportMeta } } : chat));
                    // Re-read persisted history after the terminal event. This
                    // guarantees the final Support Team message is visible even
                    // when the socket event arrives during a mobile reconnect.
                    void chatService.getMessages(messageChatId).then(data => {
                        if (!Array.isArray(data)) return;
                        const ordered = [...data].reverse();
                        setMessages(previous => {
                            const byId = new Map<string, Message>();
                            for (const item of previous) byId.set(String(item._id), item);
                            for (const item of ordered) byId.set(String(item._id), item);
                            return Array.from(byId.values()).sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()).slice(-100);
                        });
                    }).catch(error => console.warn('Could not refresh final support message:', error));
                }
                void chatService.markAsSeen(selectedChatId);
            } else {
                updateChatLastMessage(message);
            }
        });

        socket.on('user_typing', (data: { chatId: string, userId: string, isTyping: boolean }) => {
            setTypingUsers(prev => ({
                ...prev,
                [data.chatId]: data.isTyping ? data.userId : null
            }));
        });



        socket.on('incoming_call', (data: { fromUserId: string, signal: any, type: 'voice' | 'video' }) => {
            const sender = chats.flatMap(c => c.participants).find(p => p._id === data.fromUserId);

            setCallData({
                active: true,
                incoming: true,
                type: data.type,
                otherUser: sender || { _id: data.fromUserId, firstName: 'Unknown', lastName: 'Caller', avatarUrl: '' },
                isMuted: false,
                isVideoOff: false
            });
            (window as any).incomingSignal = data.signal;
        });

        socket.on('call_accepted', (data: { signal: any }) => {
            callData.peer?.signal(data.signal);
        });

        socket.on('call_ended', () => {
            endCallCleanup();
        });

        return () => {
            socket.off('new_message');
            socket.off('user_typing');

            socket.off('incoming_call');
            socket.off('call_accepted');
            socket.off('call_ended');
        };
    }, [socket, selectedChat, chats, callData.peer]);

    const updateChatLastMessage = (message: Message) => {
        const messageChatId = String((message as any)?.chatId?._id || message.chatId || '');
        setChats(prev => prev.map(c =>
            String(c._id) === messageChatId
                ? {
                    ...c,
                    lastMessage: {
                        text: message.content,
                        senderId: message.senderId,
                        type: message.type,
                        createdAt: message.createdAt
                    },
                    unreadCounts: {
                        ...c.unreadCounts,
                        [currentUserId]: (c.unreadCounts[currentUserId] || 0) + 1
                    }
                }
                : c
        ).sort((a, b) => new Date(b.lastMessage?.createdAt || 0).getTime() - new Date(a.lastMessage?.createdAt || 0).getTime()));
    };

    const fetchChats = async () => {
        try {
            const data = await chatService.getChats();
            const loadedChats: ChatType[] = (Array.isArray(data) ? data : ((data as any)?.chats || (data as any)?.items || (data as any)?.data || [])) as ChatType[];
            setChats(loadedChats);
            window.dispatchEvent(new Event('femo:chat-unread-refresh'));
            const requestedChatId = new URLSearchParams(window.location.search).get('chatId');
            if (requestedChatId) {
                const requestedChat = loadedChats.find(chat => String(chat._id) === requestedChatId);
                if (requestedChat) setSelectedChat(requestedChat);
                else console.warn('Requested direct chat is not present in the current user chat list:', requestedChatId);
                window.history.replaceState({}, '', '/chat');
            }
        } catch (err) {
            console.error('Fetch Chats Error:', err);
        }
    };

    const fetchMessages = async (chatId: string) => {
        try {
            const data = await chatService.getMessages(chatId);
            setMessages((data || []).reverse());
        } catch (err) {
            console.error('Fetch Messages Error:', err);
        }
    };

    // Support replies are also reconciled from the persisted message history.
    // This recovers replies if a Socket.IO event is missed during mobile reconnects.
    useEffect(() => {
        if (!selectedChat || !['support', 'account-center'].includes(selectedChat.type)) return;
        let active = true;
        const syncPersistedMessages = async () => {
            try {
                const latest = await chatService.getMessages(selectedChat._id);
                if (!active || !Array.isArray(latest)) return;
                const ordered = [...latest].reverse();
                setMessages(previous => {
                    const byId = new Map<string, Message>();
                    for (const item of previous) byId.set(item._id, item);
                    for (const item of ordered) byId.set(item._id, item);
                    return Array.from(byId.values()).sort((a, b) =>
                        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
                    ).slice(-100);
                });
            } catch (error) {
                console.warn('Support message sync failed; will retry:', error);
            }
        };
        void syncPersistedMessages();
        const timer = window.setInterval(() => void syncPersistedMessages(), 3000);
        return () => { active = false; window.clearInterval(timer); };
    }, [selectedChat?._id, selectedChat?.type]);

    const submitLiveSupportRequest = async () => {
        if (!selectedChat || selectedChat.type !== 'support') return;
        setLiveSupportBusy(true);
        try {
            const result = await chatService.requestLiveSupport(selectedChat._id, liveSupportTopic);
            setShowLiveSupportDialog(false);
            if (result.showLiveAgentOffer && result.requestStatus === 'awaiting_consent') {
                const consent = window.confirm('You have requested a human support agent more than five times. Do you agree to send this conversation and the selected topic to the FemoSpace Live Support team so an agent can contact you?');
                const confirmation = await chatService.confirmLiveSupport(selectedChat._id, consent);
                setLiveSupportNotice(confirmation.consent
                    ? 'Your consent is recorded. Your request is now in the Live Support queue.'
                    : 'No live-agent request was sent. You can continue with FemoSpace Support AI.');
            } else {
                setLiveSupportNotice('Your request has been added to the Live Support queue. An agent can respond when assigned.');
            }
            window.setTimeout(() => setLiveSupportNotice(''), 6500);
        } catch (error) {
            setLiveSupportNotice(error instanceof Error ? error.message : 'Could not create a live support request.');
            window.setTimeout(() => setLiveSupportNotice(''), 5000);
        } finally {
            setLiveSupportBusy(false);
        }
    };

    const handleSendMessage = async (text: string, file?: File, extraMetadata?: { duration?: number }) => {
        if (!selectedChat) return;
        const isAccountCenterChat = selectedChat.type === 'account-center' || selectedChat.supportMeta?.channel === 'account-center' || String(selectedChat.name || '').trim().toLowerCase() === 'femospace account center';
        if (!socket || !socket.connected) {
            alert('Chat connection is unavailable. Please wait for reconnection and try again.');
            return;
        }

        try {
            let metadata: Record<string, any> = {};
            let type = 'text';

            if (file) {
                const uploadRes = await chatService.uploadFile(file);
                if (!uploadRes?.url) throw new Error('The server did not return an attachment URL.');
                metadata = {
                    fileName: uploadRes.fileName || file.name,
                    fileUrl: uploadRes.url,
                    fileSize: uploadRes.size ?? file.size,
                    mimeType: uploadRes.mimetype || file.type,
                    ...(extraMetadata?.duration ? { duration: Math.max(1, Math.round(extraMetadata.duration)) } : {})
                };
                type = file.name.startsWith('voice-message.') ? 'voice' :
                    file.type.startsWith('image/') ? 'image' :
                    file.type.startsWith('video/') ? 'video' :
                    file.type.startsWith('audio/') ? 'audio' : 'file';
            }

            const msgData = {
                chatId: selectedChat._id,
                content: text || (file ? `Sent a ${type}` : ''),
                type,
                metadata
            };

            await new Promise<void>((resolve, reject) => {
                const timeout = window.setTimeout(() => reject(new Error('Message send timed out. Please check your connection and try again.')), 15000);
                socket.emit('send_message', msgData, (savedMessage: any) => {
                    window.clearTimeout(timeout);
                    if (!savedMessage || savedMessage.error || savedMessage.statusCode >= 400) {
                        reject(new Error(savedMessage?.message || 'The server could not save this message.'));
                        return;
                    }
                    resolve();
                });
            });

            // Keep the composer usable after an Admin has completed or rejected
            // a support request. The next user message starts a fresh AI exchange.
            const wasTerminalSupport = ['support', 'account-center'].includes(selectedChat.type) &&
                (selectedChat.supportMeta?.status === 'resolved' ||
                 selectedChat.supportMeta?.liveAgentState === 'resolved' ||
                 selectedChat.supportMeta?.liveAgentState === 'rejected' ||
                 ['submit', 'reject'].includes(String(selectedChat.supportMeta?.resolution || '')));
            if (wasTerminalSupport) {
                const reopenedMeta = {
                    ...selectedChat.supportMeta,
                    status: 'open' as const,
                    liveAgentState: 'idle',
                    liveRequestStatus: 'open',
                    liveAgentRequestCount: 0,
                    resolution: undefined,
                } as NonNullable<ChatType['supportMeta']>;
                setSelectedChat(prev => prev && prev._id === selectedChat._id ? { ...prev, supportMeta: reopenedMeta } : prev);
                setChats(prev => prev.map(chat => chat._id === selectedChat._id ? { ...chat, supportMeta: reopenedMeta } : chat));
            }
        } catch (error) {
            console.error('Send message failed', error);
            const message = error instanceof Error ? error.message : 'Could not send message. Please try again.';
            alert(message);
        }
    };

    const handleChatMenuAction = async (action: string) => {
        if (!selectedChat) return;
        const chatId = selectedChat._id;
        const settings = (selectedChat as any).userSettings?.[currentUserId] || {};
        const showNotice = (message: string) => { setMenuNotice(message); window.setTimeout(() => setMenuNotice(''), 3200); };
        const confirmInApp = (title: string, message: string, confirmLabel: string, run: () => Promise<void>) => setMenuDialog({ title, message, confirmLabel, run });
        try {
            if (action === 'mute' || action === 'pin' || action === 'archive') {
                const key = action === 'mute' ? 'muted' : action === 'pin' ? 'pinned' : 'archived';
                const value = !Boolean(settings[key]);
                await chatService.updateSetting(chatId, key, value);
                setSelectedChat({ ...selectedChat, userSettings: { ...(selectedChat as any).userSettings, [currentUserId]: { ...settings, [key]: value } } } as any);
                await fetchChats();
                showNotice(value ? (key === 'muted' ? 'Chat muted.' : key === 'pinned' ? 'Chat pinned.' : 'Chat archived.') : 'Chat setting turned off.');
            } else if (action === 'clear') {
                confirmInApp('Clear this chat?', 'This clears the conversation only from your account. The other participant will keep their messages.', 'Clear chat', async () => {
                    await chatService.clearForMe(chatId);
                    setMessages([]);
                    showNotice('Chat cleared for you.');
                });
            } else if (action === 'delete') {
                confirmInApp('Delete this chat?', 'This removes the conversation from your chat list only. The other participant will keep the chat and messages.', 'Delete chat', async () => {
                    await chatService.deleteForMe(chatId);
                    setSelectedChat(null);
                    setMessages([]);
                    await fetchChats();
                    showNotice('Chat deleted from your list.');
                });
            } else if (action === 'block') {
                if (selectedChat.type !== 'direct') { showNotice('Blocking is available in direct chats only.'); return; }
                const alreadyBlocked = ((selectedChat as any).blockedBy || []).includes(currentUserId + ':' + selectedOtherUserId);
                confirmInApp(alreadyBlocked ? 'Unblock this user?' : 'Block this user?', alreadyBlocked ? 'This user will be able to message you again.' : 'This user will not be able to send you messages in this chat.', alreadyBlocked ? 'Unblock' : 'Block user', async () => {
                    await chatService.setBlocked(chatId, !alreadyBlocked);
                    await fetchChats();
                    showNotice(alreadyBlocked ? 'User unblocked.' : 'User blocked.');
                });
            } else if (action === 'report') {
                showNotice('Report submission is not available yet. No report was sent.');
            }
        } catch (error) {
            console.error('Chat menu action failed:', error);
            showNotice('Could not complete this action. Please try again.');
        }
    };

    const handleReact = async (messageId: string, emoji: string) => {
        try {
            const updated = await chatService.addReaction(messageId, emoji);
            setMessages(previous => previous.map(message => message._id === messageId ? updated : message));
        } catch (error) { console.error('Could not save message reaction', error); }
    };

    const handleTyping = (isTyping: boolean) => {
        if (!selectedChat) return;
        socket?.emit('typing', {
            chatId: selectedChat._id,
            userId: user?.id || (user as any)._id,
            isTyping
        });
    };

    // --- Call Logic ---

    const initiateCall = async (type: 'voice' | 'video') => {
        if (!selectedChat) return;
        const otherParticipant = selectedChat.participants.find(p => p._id !== (user?.id || (user as any)._id));
        if (!otherParticipant) return;

        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: type === 'video' });

            const peer = new Peer({
                initiator: true,
                trickle: false,
                stream
            });

            peer.on('signal', signal => {
                socket?.emit('call_user', {
                    toUserId: otherParticipant._id,
                    fromUserId: user?.id || (user as any)._id,
                    chatId: selectedChat._id,
                    type,
                    signal
                });
            });

            peer.on('stream', remoteStream => {
                setCallData(prev => ({ ...prev, remoteStream }));
            });

            setCallData({
                active: true,
                incoming: false,
                peer,
                stream,
                type,
                otherUser: otherParticipant,
                isMuted: false,
                isVideoOff: false
            });
        } catch (err) {
            console.error('Failed to access media devices', err);
            alert('Could not access camera/microphone');
        }
    };

    const answerCall = async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: callData.type === 'video' });

            const peer = new Peer({
                initiator: false,
                trickle: false,
                stream
            });

            peer.on('signal', signal => {
                socket?.emit('answer_call', {
                    toUserId: callData.otherUser._id || callData.otherUser,
                    signal
                });
            });

            peer.on('stream', remoteStream => {
                setCallData(prev => ({ ...prev, remoteStream }));
            });

            peer.signal((window as any).incomingSignal);
            setCallData(prev => ({ ...prev, incoming: false, peer, stream }));
        } catch (err) {
            console.error('Error answering call', err);
        }
    };

    const endCallCleanup = () => {
        callData.peer?.destroy();
        callData.stream?.getTracks().forEach(track => track.stop());
        setCallData(prev => ({ ...prev, active: false, incoming: false, stream: undefined, remoteStream: undefined, peer: undefined }));
    };

    const endCall = () => {
        socket?.emit('end_call', { chatId: selectedChat?._id, toUserId: callData.otherUser._id || callData.otherUser });
        endCallCleanup();
    };

    const toggleMute = () => {
        if (callData.stream) {
            callData.stream.getAudioTracks().forEach(track => track.enabled = !callData.isMuted);
            setCallData(prev => ({ ...prev, isMuted: !prev.isMuted }));
        }
    };

    const toggleVideo = () => {
        if (callData.stream) {
            callData.stream.getVideoTracks().forEach(track => track.enabled = !callData.isVideoOff);
            setCallData(prev => ({ ...prev, isVideoOff: !prev.isVideoOff }));
        }
    };

    const handleCreateGroup = async () => {
        const name = prompt(t('chat.groupNamePrompt', 'Enter group name:'));
        if (name) {
            try {
                await chatService.createGroup({ name, participants: [] });
                fetchChats();
            } catch (e) {
                console.error(e);
            }
        }
    };

    return (
        <div className="flex flex-col h-[calc(100dvh-176px-env(safe-area-inset-bottom))] md:h-[calc(100dvh-140px)] min-h-0 w-full max-w-full bg-white dark:bg-[#0f172a] overflow-hidden">
            {/* Tab Bar */}
            <div className="flex items-center justify-center w-full min-w-0 px-2 sm:px-4 py-2 border-b border-gray-100 dark:border-gray-800 bg-white dark:bg-[#0f172a] shrink-0">
                <div className="flex w-full max-w-xl min-w-0 p-1 gap-1 bg-gray-100 dark:bg-gray-800 rounded-xl">
                    <button
                        onClick={() => handleTabChange('messages')}
                        className={`px-4 py-2 rounded-lg text-sm font-bold flex items-center gap-2 transition-all ${activeTab === 'messages' ? 'bg-white dark:bg-gray-700 shadow-sm text-blue-600' : 'text-gray-500'
                            }`}
                    >
                        <MessageSquare size={16} />
                        <span className="inline text-[10px] sm:text-xs md:text-sm">{t('chat.messages', 'Messages')}</span>
                    </button>
                    <button
                        onClick={() => handleTabChange('ai')}
                        className={`px-4 py-2 rounded-lg text-sm font-bold flex items-center gap-2 transition-all ${activeTab === 'ai' ? 'bg-white dark:bg-gray-700 shadow-sm text-purple-600' : 'text-gray-500'
                            }`}
                    >
                        <Bot size={16} />
                        <span className="inline text-[10px] sm:text-xs md:text-sm">{t('chat.aiAssistant', 'AI Assistant')}</span>
                    </button>
                    <button
                        onClick={() => handleTabChange('camera')}
                        className={`px-4 py-2 rounded-lg text-sm font-bold flex items-center gap-2 transition-all ${activeTab === 'camera' ? 'bg-white dark:bg-gray-700 shadow-sm text-yellow-500' : 'text-gray-500'
                            }`}
                    >
                        <Camera size={16} />
                        <span className="inline text-[10px] sm:text-xs md:text-sm">{t('chat.camera', 'Camera')}</span>
                    </button>
                </div>
            </div>

            {selectedChat?.type === 'support' && activeTab === 'messages' && (
                <div className="flex shrink-0 items-center justify-between gap-3 border-b border-blue-100 bg-blue-50 px-3 py-2 dark:border-blue-900/40 dark:bg-blue-950/30 sm:px-5">
                    <div className="flex min-w-0 items-center gap-2">
                        <img src="/icons/Favicon.png" alt="FemoSpace" className="h-7 w-7 shrink-0 object-contain" />
                        <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-gray-900 dark:text-white">FemoSpace Support</p>
                            <p className={`text-[11px] font-medium ${supportAgentsOnline ? 'text-emerald-600' : 'text-amber-600'}`}>{supportAgentsOnline ? 'Live agent online' : 'AI available · agents offline'}</p>
                        </div>
                    </div>
                    <button type="button" onClick={() => setShowLiveSupportDialog(true)} className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-blue-600 px-3 py-2 text-xs font-bold text-white hover:bg-blue-700">
                        <Headset size={15} /> Request live agent
                    </button>
                </div>
            )}

            {/* Content Area */}
            <div className="flex-1 min-h-0 min-w-0 w-full relative overflow-hidden">
                {/* Messages Tab (Always Mounted but Hidden) */}
                <div
                    className="absolute inset-0 flex min-h-0 min-w-0 w-full overflow-hidden"
                    style={{
                        visibility: activeTab === 'messages' ? 'visible' : 'hidden',
                        opacity: activeTab === 'messages' ? 1 : 0,
                        zIndex: activeTab === 'messages' ? 10 : 0
                    }}
                >
                    <ChatSidebar
                        chats={chats}
                        selectedChatId={selectedChat?._id || null}
                        onSelectChat={setSelectedChat}
                        typingUsers={typingUsers}
                        onlineUsers={onlineUsers}
                        lastSeenByUser={lastSeenByUser}
                        onCreateGroup={handleCreateGroup}
                    />
                    <div className={`flex-1 flex overflow-hidden ${!selectedChat ? 'hidden md:flex' : 'flex z-20 absolute inset-0 md:static bg-white'}`}>
                        <ChatMain
                            selectedChat={selectedChat}
                            messages={messages}
                            typingUser={selectedChat ? typingUsers[selectedChat._id] : null}
                            onBack={() => setSelectedChat(null)}
                            isOtherOnline={Boolean(selectedChat?.participants?.some((entry: any) => String(entry?._id || entry?.id || entry?.user?._id || '') !== String(user?.id || (user as any)?._id || '') && onlineUsers.has(String(entry?._id || entry?.id || entry?.user?._id || ''))))}
                            otherLastSeenAt={selectedOtherParticipant?.lastSeenAt}
                            otherUserId={selectedOtherUserId}
                            lastSeenByUser={lastSeenByUser}
                            onSendMessage={handleSendMessage}
                            onCall={initiateCall}
                            onTyping={handleTyping}
                            onReact={handleReact}
                            onMenuAction={handleChatMenuAction}
                        />
                    </div>
                </div>

                {/* AI Tab (Lazy Load / Conditional) */}
                {activeTab === 'ai' && (
                    <div className="absolute inset-0 z-20 min-h-0 min-w-0 w-full overflow-hidden bg-white dark:bg-[#0f172a]">
                        <AIAssistantTab />
                    </div>
                )}

                {/* Camera Tab (Lazy Load / Conditional) */}
                {activeTab === 'camera' && (
                    <div className="absolute inset-0 z-30 min-h-0 min-w-0 w-full overflow-hidden bg-black">
                        <CameraTab />
                    </div>
                )}
            </div>

            {showLiveSupportDialog && (
                <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 p-4" onMouseDown={event => { if (event.target === event.currentTarget) setShowLiveSupportDialog(false); }}>
                    <section role="dialog" aria-modal="true" aria-labelledby="live-support-title" className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-5 shadow-2xl dark:border-gray-700 dark:bg-[#111827]">
                        <h3 id="live-support-title" className="text-lg font-bold text-gray-900 dark:text-white">Connect to FemoSpace Support</h3>
                        <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">Choose the topic so the right support team can help you.</p>
                        <label htmlFor="live-support-topic" className="mt-4 block text-sm font-semibold text-gray-700 dark:text-gray-200">What do you need help with?</label>
                        <select id="live-support-topic" value={liveSupportTopic} onChange={event => setLiveSupportTopic(event.target.value)} className="mt-2 w-full rounded-xl border border-gray-300 bg-white px-3 py-3 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-800 dark:text-white">
                            {['Account access', 'Payments and VIP', 'Verification and KYC', 'Profile and settings', 'Safety and reports', 'Technical issue', 'Other'].map(topic => <option key={topic} value={topic}>{topic}</option>)}
                        </select>
                        <div className="mt-5 flex justify-end gap-2">
                            <button type="button" onClick={() => setShowLiveSupportDialog(false)} className="rounded-xl px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800">Cancel</button>
                            <button type="button" disabled={liveSupportBusy} onClick={() => void submitLiveSupportRequest()} className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-60">{liveSupportBusy ? 'Sending…' : 'Submit request'}</button>
                        </div>
                    </section>
                </div>
            )}
            {liveSupportNotice && <div role="status" className="fixed bottom-20 left-1/2 z-[130] max-w-[90vw] -translate-x-1/2 rounded-xl bg-gray-900 px-4 py-3 text-sm text-white shadow-xl">{liveSupportNotice}</div>}
            {menuDialog && <div className="fixed inset-0 z-[100] bg-black/55 flex items-center justify-center p-4" onMouseDown={event => { if (event.target === event.currentTarget) setMenuDialog(null); }}>
                <section role="dialog" aria-modal="true" className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#111827] border border-gray-200 dark:border-gray-700 shadow-2xl p-5">
                    <h3 className="text-lg font-bold text-gray-900 dark:text-white">{menuDialog.title}</h3>
                    <p className="mt-2 text-sm leading-6 text-gray-600 dark:text-gray-300">{menuDialog.message}</p>
                    <div className="mt-6 flex justify-end gap-2"><button type="button" onClick={() => setMenuDialog(null)} className="px-4 py-2 rounded-xl text-sm font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800">Cancel</button><button type="button" onClick={async () => { const pending = menuDialog; setMenuDialog(null); try { await pending.run(); } catch (error) { console.error(error); setMenuNotice('Action failed. Please try again.'); window.setTimeout(() => setMenuNotice(''), 3200); } }} className="px-4 py-2 rounded-xl text-sm font-semibold bg-blue-600 text-white hover:bg-blue-700">{menuDialog.confirmLabel}</button></div>
                </section>
            </div>}
            {menuNotice && <div role="status" className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[110] max-w-[90vw] rounded-xl bg-gray-900 text-white px-4 py-3 text-sm shadow-xl">{menuNotice}</div>}
            {/* Call Overlay (Global) */}
            <CallOverlay
                isActive={callData.active}
                isIncoming={callData.incoming}
                type={callData.type}
                callerName={callData.otherUser?.firstName || 'Unknown'}
                callerImage={callData.otherUser?.avatarUrl || ''}
                localStream={callData.stream}
                remoteStream={callData.remoteStream}
                onAnswer={answerCall}
                onReject={endCall}
                onEnd={endCall}
                onToggleMute={toggleMute}
                onToggleVideo={toggleVideo}
                isMuted={callData.isMuted}
                isVideoOff={callData.isVideoOff}
            />
        </div>
    );
};

import React, { useEffect, useState } from 'react';
import { Search, Plus, Users, Pin, VolumeX, Archive } from 'lucide-react';
import { Chat } from '../../services/chat.service';
import { format } from 'date-fns';
import { useAuth } from '../../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { UserBadge } from '../common/UserBadge';

interface ChatSidebarProps {
    chats: Chat[];
    selectedChatId: string | null;
    onSelectChat: (chat: Chat) => void;
    typingUsers: Record<string, string | null>;
    onlineUsers: Set<string>;
    lastSeenByUser: Record<string, string>;
    onCreateGroup: () => void;
}

type FilterType = 'all' | 'unread' | 'groups' | 'channels' | 'archived';

export const ChatSidebar: React.FC<ChatSidebarProps> = ({
    chats,
    selectedChatId,
    onSelectChat,
    typingUsers,
    onlineUsers,
    lastSeenByUser,
    onCreateGroup
}) => {
    const { user } = useAuth();
    const navigate = useNavigate();
    const [searchTerm, setSearchTerm] = useState('');
    const [activeFilter, setActiveFilter] = useState<FilterType>('all');
    const [presenceNow, setPresenceNow] = useState(Date.now());
    useEffect(() => { const timer = window.setInterval(() => setPresenceNow(Date.now()), 30000); return () => window.clearInterval(timer); }, []);
    const getOfflineLabel = (lastSeenAt?: string | Date) => { if (!lastSeenAt) return 'Offline'; const mins = Math.floor(Math.max(0, presenceNow - new Date(lastSeenAt).getTime()) / 60000); if (mins < 1) return 'Offline just now'; if (mins < 60) return `Offline ${mins}m ago`; const hours = Math.floor(mins / 60); if (hours < 24) return `Offline ${hours}h ago`; return `Offline ${Math.floor(hours / 24)}d ago`; };

    const getOtherParticipant = (chat: Chat) => {
        if (!chat.participants) return null;
        const currentUserId = String(user?.id || (user as any)?._id || '');
        const normalized = chat.participants.map((entry: any) => entry?.user || entry).filter(Boolean);
        return normalized.find((p: any) => String(p._id || p.id || p.userId || '') !== currentUserId) || normalized[0] || null;
    };

    const getChatName = (chat: Chat) => {
        if (chat.name) return chat.name;
        const other = getOtherParticipant(chat);
        if (!other) return 'FemoSpace chat';
        return [other.firstName || other.profile?.firstName, other.lastName || other.profile?.lastName].filter(Boolean).join(' ').trim() || other.displayName || other.fullName || other.username || other.name || other.femoId || 'FemoSpace user';
    };

    const getChatImage = (chat: Chat) => {
        if (chat.type === 'support' || chat.type === 'account-center') return '/icons/Favicon.png';
        if (chat.avatar) return chat.avatar;
        const other = getOtherParticipant(chat);
        return other?.avatarUrl || other?.profile?.avatarUrl || other?.profileImage || other?.profilePicture || other?.avatar || '/icons/Favicon.png';
    };

    const currentUserId = String(user?.id || (user as any)?._id || '');
    const getSettings = (chat: Chat) => (chat as any).userSettings?.[currentUserId] || {};

    const filteredChats = chats.filter(chat => {
        const settings = getSettings(chat);
        if (activeFilter === 'archived') return Boolean(settings.archived);
        if (settings.archived) return false;
        // Search every participant in the loaded chat list. Profile names may be
        // stored at the user root or under profile, depending on API population.
        const currentId = currentUserId;
        const participants = (chat.participants || [])
            .map((entry: any) => entry?.user || entry)
            .filter((person: any) => person && String(person._id || person.id || person.userId || '') !== currentId);
        const searchableValues: any[] = [
            chat.name,
            chat.lastMessage?.text,
            ...participants.flatMap((person: any) => [
                person.username, person.femoId, person.email, person.displayName,
                person.fullName, person.name, person.firstName, person.lastName,
                person.profile?.username, person.profile?.femoId,
                person.profile?.displayName, person.profile?.fullName,
                person.profile?.name, person.profile?.firstName,
                person.profile?.lastName
            ])
        ];
        const searchableText = searchableValues
            .filter((value) => value !== null && value !== undefined)
            .join(' ')
            .normalize('NFKC')
            .toLocaleLowerCase();
        const searchWords = searchTerm.trim().normalize('NFKC').toLocaleLowerCase().split(/\s+/).filter(Boolean);
        const matchesSearch = searchWords.every((word) => searchableText.includes(word));

        // Type Filter
        if (!matchesSearch) return false;

        switch (activeFilter) {
            case 'unread':
                return (chat.unreadCounts?.[user?.id || (user as any)._id] || 0) > 0;
            case 'groups':
                return chat.type === 'group';
            case 'channels':
                return chat.type === 'channel';
            default:
                return true;
        }
    }).sort((a, b) => Number(Boolean(getSettings(b).pinned)) - Number(Boolean(getSettings(a).pinned)) || new Date(b.lastMessage?.createdAt || b.updatedAt || 0).getTime() - new Date(a.lastMessage?.createdAt || a.updatedAt || 0).getTime());

    return (
        <div className={`w-full md:w-80 border-r border-gray-100 dark:border-gray-800 flex flex-col bg-white dark:bg-[#0f172a] ${selectedChatId ? 'hidden md:flex' : 'flex'}`}>
            {/* Header */}
            <div className="p-4 pt-6">
                <div className="flex justify-between items-center mb-6 px-2">
                    <h1 className="text-2xl font-black dark:text-white">Messages</h1>
                    <button
                        onClick={onCreateGroup}
                        className="p-2 bg-blue-50 dark:bg-blue-900/20 text-blue-600 rounded-xl hover:bg-blue-100 transition-all"
                        title="Create New Group"
                    >
                        <Plus size={20} />
                    </button>
                </div>

                {/* Search */}
                <div className="relative mb-4">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                    <input
                        type="text"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Search chats..."
                        className="w-full pl-10 pr-4 py-2.5 bg-gray-50 dark:bg-gray-800/50 border-none rounded-xl focus:ring-2 focus:ring-blue-500/50 dark:text-white transition-all outline-none"
                    />
                </div>

                {/* Filter Tabs */}
                <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
                    {[
                        { id: 'all', label: 'All' },
                        { id: 'unread', label: 'Unread' },
                        { id: 'groups', label: 'Groups' },
                        { id: 'channels', label: 'Channels' },
                        { id: 'archived', label: 'Archived' }
                    ].map(f => (
                        <button
                            key={f.id}
                            onClick={() => setActiveFilter(f.id as FilterType)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all ${activeFilter === f.id
                                ? 'bg-black dark:bg-white text-white dark:text-black'
                                : 'bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 hover:bg-gray-200'
                                }`}
                        >
                            {f.label}
                        </button>
                    ))}
                </div>
            </div>

            {/* Chat List */}
            <div className="flex-1 overflow-y-auto px-2 pb-20">
                {filteredChats.length === 0 ? (
                    <div className="text-center py-10 opacity-50">
                        <p className="text-sm">No conversations found</p>
                    </div>
                ) : (
                    filteredChats.map(chat => {
                        const other = getOtherParticipant(chat);
                        const isTyping = typingUsers[chat._id];
                        const otherId = String(other?._id || other?.id || other?.userId || '');
                        const isOnline = Boolean(otherId && onlineUsers.has(otherId));
                        const unread = chat.unreadCounts?.[user?.id || (user as any)._id] || 0;
                        const settings = getSettings(chat);

                        return (
                            <div
                                key={chat._id}
                                onClick={() => onSelectChat(chat)}
                                className={`flex items-center gap-3 p-3 rounded-2xl cursor-pointer transition-all mb-1 ${selectedChatId === chat._id
                                    ? 'bg-blue-50 dark:bg-blue-900/20'
                                    : 'hover:bg-gray-50 dark:hover:bg-gray-800/40'
                                    }`}
                            >
                                <button type="button" onClick={(event) => { event.stopPropagation(); const other = getOtherParticipant(chat); if (other?.username) navigate(`/profile/${encodeURIComponent(other.username)}`); }} aria-label={`Open ${getChatName(chat)} profile`} className="relative shrink-0">
                                    <img src={getChatImage(chat)} alt={getChatName(chat)} onError={(event) => { event.currentTarget.src = '/icons/Favicon.png'; }} className="w-12 h-12 rounded-full object-cover border border-gray-100 dark:border-gray-700" />
                                    {chat.type === 'direct' && isOnline && (
                                        <div className="absolute bottom-0 right-0 w-3 h-3 bg-green-500 border-2 border-white dark:border-gray-900 rounded-full" />
                                    )}
                                    {chat.type === 'group' && (
                                        <div className="absolute -bottom-1 -right-1 w-5 h-5 bg-gray-100 dark:bg-gray-800 rounded-full flex items-center justify-center border border-white dark:border-gray-900">
                                            <Users size={10} className="text-gray-500" />
                                        </div>
                                    )}
                                </button>
                                <div className="flex-1 min-w-0">
                                    <div className="flex justify-between items-center mb-0.5">
                                        <button type="button" onClick={(event) => { event.stopPropagation(); if (other?.username) navigate(`/profile/${encodeURIComponent(other.username)}`); }} className="font-bold text-gray-900 dark:text-gray-100 truncate text-sm text-left inline-flex items-center gap-1.5">
                                            {getChatName(chat)}
                                            {other?.isVip && <UserBadge type="vip" size={14} />}
                                            {other?.isCreatorCertified && <UserBadge type="creator" size={14} />}
                                        </button>
                                        <div className="flex items-center gap-1 shrink-0 ml-1" aria-label={[settings.pinned && 'Pinned', settings.muted && 'Muted', settings.archived && 'Archived'].filter(Boolean).join(', ')}>
                                            {settings.pinned && <Pin size={12} className="text-blue-600" aria-label="Pinned" />}
                                            {settings.muted && <VolumeX size={12} className="text-gray-500" aria-label="Muted" />}
                                            {settings.archived && <Archive size={12} className="text-gray-500" aria-label="Archived" />}
                                        </div>
                                        <span className={`text-[10px] font-medium ${unread > 0 ? 'text-blue-600' : 'text-gray-400'}`}>
                                            {chat.lastMessage ? format(new Date(chat.lastMessage.createdAt), 'HH:mm') : ''}
                                        </span>
                                    </div>
                                    <p className="text-xs text-gray-500 dark:text-gray-400 truncate flex items-center gap-1">
                                        {isTyping ? (
                                            <span className="text-blue-500 italic font-medium">Typing...</span>
                                        ) : (
                                            <>
                                                {chat.lastMessage?.senderId === (user?.id || (user as any)._id) && <span className="opacity-70">You: </span>}
                                                {chat.lastMessage?.text || (chat.lastMessage ? `Sent a ${chat.lastMessage.type}` : 'No messages yet')}
                                            </>
                                        )}
                                    </p>
                                    {chat.type === 'direct' && <p className={`mt-0.5 text-[10px] font-semibold ${isOnline ? 'text-green-500' : 'text-gray-400'}`}>{isOnline ? '● Online' : getOfflineLabel(lastSeenByUser[otherId] || other?.lastSeenAt)}</p>}
                                </div>
                                {unread > 0 && (
                                    <div className="min-w-[20px] h-5 px-1.5 bg-blue-600 rounded-full flex items-center justify-center text-[10px] text-white font-bold shadow-lg shadow-blue-500/30">
                                        {unread > 99 ? '99+' : unread}
                                    </div>
                                )}
                                {(settings.pinned || settings.muted || settings.archived) && <span className="sr-only">{[settings.pinned && 'Pinned', settings.muted && 'Muted', settings.archived && 'Archived'].filter(Boolean).join(', ')}</span>}
                            </div>
                        );
                    })
                )}
            </div>
        </div>
    );
};

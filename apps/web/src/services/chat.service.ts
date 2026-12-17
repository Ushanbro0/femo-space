import api from '../lib/api';

export interface Participant {
    _id: string;
    username: string;
    firstName: string;
    lastName: string;
    avatarUrl?: string;
    femoId?: string;
    isVip?: boolean;
    isCreatorCertified?: boolean;
}

export interface Chat {
    _id: string;
    participants: Participant[];
    type: 'direct' | 'group' | 'channel' | 'page' | 'business' | 'ai' | 'support' | 'account-center';
    name?: string;
    avatar?: string;
    description?: string;
    lastMessage?: {
        text: string;
        senderId: string;
        type: string;
        createdAt: string;
    };
    unreadCounts: Record<string, number>;
    updatedAt: string;
    supportMeta?: { isSupport?: boolean; channel?: 'support' | 'account-center'; status?: 'open' | 'pending' | 'resolved'; liveAgentState?: string; resolution?: 'submit' | 'reject' };
}

export interface Message {
    _id: string;
    chatId: string;
    senderId: string;
    content: string;
    type: string;
    metadata: any;
    status: string;
    createdAt: string;
    seenBy: string[];
    reactions?: Array<{ userId: string; emoji: string }>;
}

export const chatService = {
    getChats: async (): Promise<Chat[]> => {
        const response = await api.get('/chat');
        return response.data;
    },

    getMessages: async (chatId: string): Promise<Message[]> => {
        const response = await api.get(`/chat/${chatId}/messages`);
        return response.data;
    },

    createChat: async (data: { participants: string[]; type?: string; name?: string }): Promise<Chat> => {
        const response = await api.post('/chat', data);
        return response.data;
    },

    markAsSeen: async (chatId: string): Promise<void> => {
        await api.post(`/chat/${chatId}/seen`);
    },

    getSupportAvailability: async (): Promise<{ online: boolean; onlineAgents: number }> => {
        const response = await api.get('/chat/support/availability');
        return response.data;
    },

    createSupportChat: async (): Promise<Chat> => {
        const response = await api.post('/chat/support');
        return response.data;
    },

    confirmLiveSupport: async (chatId: string, consent: boolean) => {
        const response = await api.post('/chat/support/live-request/confirm', { chatId, consent });
        return response.data as { success: boolean; requestStatus: string; consent: boolean };
    },

    requestLiveSupport: async (chatId: string, topic: string) => {
        const response = await api.post('/chat/support/live-request', { chatId, topic });
        return response.data as { requestCount: number; showLiveAgentOffer: boolean; requestStatus: string; topic: string };
    },

    createGroup: async (data: { name: string; participants: string[]; description?: string }): Promise<Chat> => {
        const response = await api.post('/chat/group', data);
        return response.data;
    },

    updateSetting: async (chatId: string, key: 'muted' | 'pinned' | 'archived', value: boolean) => { const response = await api.put('/chat/' + chatId + '/settings', { key, value }); return response.data; },
    deleteForMe: async (chatId: string) => { const response = await api.delete('/chat/' + chatId + '/me'); return response.data; },
    clearForMe: async (chatId: string) => { const response = await api.delete('/chat/' + chatId + '/clear'); return response.data; },
    setBlocked: async (chatId: string, blocked: boolean) => { const response = await api.put('/chat/' + chatId + '/block', { blocked }); return response.data; },

    leaveChat: async (chatId: string): Promise<void> => {
        await api.put(`/chat/${chatId}/leave`);
    },

    addParticipant: async (chatId: string, userId: string): Promise<Chat> => {
        const response = await api.put(`/chat/${chatId}/participants`, { userId });
        return response.data;
    },

    removeParticipant: async (chatId: string, participantId: string): Promise<Chat> => {
        const response = await api.delete(`/chat/${chatId}/participants/${participantId}`);
        return response.data;
    },

    deleteMessage: async (messageId: string): Promise<void> => {
        await api.delete(`/chat/message/${messageId}`);
    },

    addReaction: async (messageId: string, emoji: string): Promise<Message> => {
        const response = await api.post(`/chat/message/${messageId}/reaction`, { emoji });
        return response.data;
    },

    starMessage: async (messageId: string): Promise<Message> => {
        const response = await api.post(`/chat/message/${messageId}/star`);
        return response.data;
    },

    uploadFile: async (file: File): Promise<{ url: string; fileName: string; size: number; mimetype: string }> => {
        const formData = new FormData();
        formData.append('file', file);
        const response = await api.post('/chat/upload', formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
        });
        return response.data;
    }
};

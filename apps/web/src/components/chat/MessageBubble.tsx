import React, { useState } from 'react';
import { Download, FileText, Smile, X } from 'lucide-react';
import { format } from 'date-fns';
import { Message } from '../../services/chat.service';
import { API_BASE_URL } from '../../config';

interface MessageBubbleProps {
    message: Message;
    isMe: boolean;
    onReact?: (messageId: string, emoji: string) => void;
}

const QUICK_REACTIONS = ['❤️', '😂', '😮', '😢', '🙏', '👍'];

const resolveAttachmentUrl = (rawUrl?: string) => {
    if (!rawUrl) return '';
    try {
        const parsed = new URL(rawUrl, window.location.origin);
        if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
            const apiOrigin = new URL(API_BASE_URL).origin;
            return `${apiOrigin}${parsed.pathname}${parsed.search}${parsed.hash}`;
        }
        return parsed.href;
    } catch {
        return rawUrl;
    }
};

export const MessageBubble: React.FC<MessageBubbleProps> = ({ message, isMe, onReact }) => {
    const [imageOpen, setImageOpen] = useState(false);
    const fileUrl = resolveAttachmentUrl(message.metadata?.fileUrl || message.content);
    const fileName = message.metadata?.fileName || 'Attachment';

    const renderContent = () => {
        switch (message.type) {
            case 'text':
                return <p className="text-sm whitespace-pre-wrap break-words">{message.content}</p>;
            case 'image':
            case 'gif':
            case 'sticker':
                return (
                    <>
                        <button type="button" onClick={() => setImageOpen(true)} className="block max-w-full text-left" aria-label="View image full screen">
                            <img src={fileUrl} alt={fileName} loading="lazy" className="block max-w-full max-h-80 rounded-lg object-contain cursor-zoom-in" />
                        </button>
                        {imageOpen && (
                            <div className="fixed inset-0 z-[1000] bg-black/95 flex items-center justify-center p-2" onClick={() => setImageOpen(false)}>
                                <button type="button" onClick={() => setImageOpen(false)} className="absolute top-4 right-4 z-10 p-3 rounded-full bg-white/15 text-white" aria-label="Close full-screen image"><X size={24} /></button>
                                <img src={fileUrl} alt={fileName} className="max-w-full max-h-full object-contain" onClick={event => event.stopPropagation()} />
                            </div>
                        )}
                    </>
                );
            case 'video':
                return <video controls playsInline preload="metadata" src={fileUrl} className="block w-full max-w-full max-h-[min(65vh,520px)] rounded-lg bg-black" />;
            case 'audio':
            case 'voice':
                return (
                    <div className="min-w-[220px] max-w-[min(280px,70vw)]">
                        <div className="flex items-center gap-2 mb-2 text-sm font-medium">
                            <span className="inline-flex w-8 h-8 items-center justify-center rounded-full bg-black/10 dark:bg-white/10">♫</span>
                            <span className="truncate">{message.type === 'voice' ? 'Voice message' : fileName}</span>
                            {Number(message.metadata?.duration) > 0 && <span className="text-xs opacity-70 shrink-0">{Math.floor(Number(message.metadata.duration) / 60)}:{String(Math.floor(Number(message.metadata.duration) % 60)).padStart(2, '0')}</span>}
                        </div>
                        <audio controls preload="metadata" src={fileUrl} className="w-full" />
                    </div>
                );
            case 'file':
            case 'document':
                return (
                    <a href={fileUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 p-2 rounded-lg bg-black/5 dark:bg-white/5 min-w-[190px] max-w-[270px] hover:bg-black/10 dark:hover:bg-white/10">
                        <div className="w-10 h-10 shrink-0 bg-blue-500/10 rounded-lg flex items-center justify-center text-blue-500"><FileText size={20} /></div>
                        <div className="flex-1 min-w-0"><p className="text-sm font-bold truncate">{fileName}</p><p className="text-[10px] opacity-70">{message.metadata?.fileSize ? (message.metadata.fileSize / 1048576).toFixed(2) + ' MB' : message.metadata?.mimeType || 'File'}</p><p className="text-[10px] opacity-60">Tap to open</p></div>
                        <Download size={17} className="shrink-0 opacity-70" />
                    </a>
                );
            default:
                return <p className="text-sm break-all">{message.content || fileName}</p>;
        }
    };

    return <div className={`flex w-full mb-3 ${isMe ? 'justify-end' : 'justify-start'}`}>
        <div className={`relative max-w-[88%] md:max-w-[70%] min-w-0 p-3 rounded-2xl shadow-sm ${isMe ? 'bg-blue-600 text-white rounded-tr-none' : 'bg-white dark:bg-[#1e293b] text-gray-900 dark:text-gray-100 rounded-tl-none border border-gray-100 dark:border-gray-800'}`}>
            <div className="mb-1 min-w-0">{renderContent()}</div>
            {Array.isArray(message.reactions) && message.reactions.length > 0 && <div className="flex flex-wrap gap-1 mb-1">{message.reactions.map((reaction: any, index: number) => <button key={index} onClick={() => onReact?.(message._id, reaction.emoji)} className="px-1.5 py-0.5 rounded-full bg-black/10 dark:bg-white/10 text-sm">{reaction.emoji}</button>)}</div>}
            <div className={`flex items-center gap-1.5 mt-1 select-none ${isMe ? 'justify-end text-blue-100' : 'justify-start text-gray-400'}`}>
                <div className="relative group/reaction">
                    <button type="button" aria-label="React to message" className="opacity-70 hover:opacity-100" onClick={() => onReact?.(message._id, '❤️')}><Smile size={13} /></button>
                    <div className="hidden group-hover/reaction:flex absolute bottom-full left-0 mb-1 p-1 rounded-full bg-white dark:bg-gray-800 shadow-xl border border-gray-200 dark:border-gray-700 gap-1 z-20">{QUICK_REACTIONS.map(emoji => <button type="button" key={emoji} onClick={() => onReact?.(message._id, emoji)} className="p-1 hover:scale-125 transition-transform text-base">{emoji}</button>)}</div>
                </div>
                <span className="text-[10px] font-medium">{format(new Date(message.createdAt), 'HH:mm')}</span>
                {isMe && <span className="text-[11px]">{message.status === 'seen' || message.status === 'delivered' ? '✓✓' : '✓'}</span>}
            </div>
        </div>
    </div>;
};

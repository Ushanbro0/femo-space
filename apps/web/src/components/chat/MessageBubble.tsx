import React from 'react';
import { Download, FileText, Smile } from 'lucide-react';
import { format } from 'date-fns';
import { Message } from '../../services/chat.service';

interface MessageBubbleProps {
    message: Message;
    isMe: boolean;
    onReact?: (messageId: string, emoji: string) => void;
}

const QUICK_REACTIONS = ['❤️', '😂', '😮', '😢', '🙏', '👍'];

export const MessageBubble: React.FC<MessageBubbleProps> = ({ message, isMe, onReact }) => {
    const fileUrl = message.metadata?.fileUrl || message.content;
    const renderContent = () => {
        switch (message.type) {
            case 'text':
                return <p className="text-sm whitespace-pre-wrap break-words">{message.content}</p>;
            case 'image':
            case 'gif':
            case 'sticker':
                return <a href={fileUrl} target="_blank" rel="noopener noreferrer" className="block">
                    <img src={fileUrl} alt={message.metadata?.fileName || 'Shared image'} onError={(event) => { event.currentTarget.style.display = 'none'; }} className="max-w-full max-h-80 rounded-lg object-contain" />
                    <span className="text-xs underline">Open image</span>
                </a>;
            case 'video':
                return <div className="max-w-full">
                    <video controls playsInline preload="metadata" src={fileUrl} className="max-w-full max-h-80 rounded-lg" onError={(event) => { event.currentTarget.style.display = 'none'; }} />
                    <a href={fileUrl} target="_blank" rel="noopener noreferrer" className="text-xs underline">Open video</a>
                </div>;
            case 'audio':
            case 'voice':
                return <div className="min-w-[220px] max-w-[280px]">
                    <audio controls preload="metadata" src={fileUrl} className="w-full" onError={(event) => { event.currentTarget.style.display = 'none'; }} />
                    <div className="text-[11px] mt-1 opacity-70">
                        {message.metadata?.fileName || (message.type === 'voice' ? 'Voice message' : 'Audio')}
                        {Number(message.metadata?.duration) > 0 ? ` · ${Math.floor(Number(message.metadata.duration) / 60)}:${String(Number(message.metadata.duration) % 60).padStart(2, '0')}` : ''}
                    </div>
                    <a href={fileUrl} target="_blank" rel="noopener noreferrer" className="text-xs underline">Open audio</a>
                </div>;
            case 'file':
            case 'document':
                return <div className="flex items-center gap-3 p-2 rounded-lg bg-black/5 dark:bg-white/5 min-w-[190px] max-w-[270px]">
                    <div className="w-10 h-10 shrink-0 bg-blue-500/10 rounded-lg flex items-center justify-center text-blue-500"><FileText size={20} /></div>
                    <div className="flex-1 min-w-0"><p className="text-sm font-bold truncate">{message.metadata?.fileName || 'Attachment'}</p><p className="text-[10px] opacity-70">{message.metadata?.fileSize ? (message.metadata.fileSize / 1048576).toFixed(2) + ' MB' : message.metadata?.mimeType || ''}</p></div>
                    <a href={fileUrl} download={message.metadata?.fileName || true} target="_blank" rel="noopener noreferrer" className="p-2 rounded-full hover:bg-black/10" aria-label="Download attachment"><Download size={17} /></a>
                </div>;
            default:
                return <p className="text-sm break-all">{message.content || message.metadata?.fileName || 'Attachment'}</p>;
        }
    };

    return <div className={`flex w-full mb-3 ${isMe ? 'justify-end' : 'justify-start'}`}>
        <div className={`relative max-w-[88%] md:max-w-[70%] p-3 rounded-2xl shadow-sm ${isMe ? 'bg-blue-600 text-white rounded-tr-none' : 'bg-white dark:bg-[#1e293b] text-gray-900 dark:text-gray-100 rounded-tl-none border border-gray-100 dark:border-gray-800'}`}>
            <div className="mb-1">{renderContent()}</div>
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

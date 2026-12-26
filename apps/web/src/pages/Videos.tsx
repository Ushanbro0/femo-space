import { useState, useRef, useEffect, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import {
    Heart,
    MessageCircle,
    Share2,
    Music,
    Play,
    Pause,
    ChevronDown,
    Filter,
    Search,
    Video as VideoIcon,
    Radio,
    Upload,
    MoreVertical,
    Volume2,
    VolumeX,
    Maximize,
    Flame,
    Clock,
    UserPlus,
    CheckCircle2,
    Bookmark,
    Eye,
    X,
    Send,
    Pencil,
    Trash2
} from 'lucide-react';
import { Room, RoomEvent, Track } from 'livekit-client';
import { useAuth } from '../contexts/AuthContext';
import { API_BASE_URL } from '../config';
import api from '../lib/api';
import { VideoUpload } from '../components/videos/VideoUpload';
import { FollowButton } from '../components/FollowButton';
import { GoLive } from '../components/videos/GoLive';
import { UserBadge } from '../components/common/UserBadge';

interface Video {
    _id: string;
    title: string;
    description?: string;
    videoUrl: string;
    thumbnailUrl?: string;
    type: 'reel' | 'video' | 'live';
    creator: {
        _id: string;
        username: string;
        firstName: string;
        lastName: string;
        avatarUrl?: string;
        isVerified?: boolean;
        isVip?: boolean;
        isCreatorCertified?: boolean;
    };
    likes: string[];
    commentsCount: number;
    sharesCount: number;
    views: number;
    musicName?: string;
    isLive?: boolean;
    liveStreamId?: string;
    viewerCount?: number;
    isSaved?: boolean;
    createdAt: string;
}

export const Videos = () => {
    const { t } = useTranslation();
    const location = useLocation();
    const navigate = useNavigate();
    const { user, token, authReady } = useAuth();
    const [activeTab, setActiveTab] = useState<'reels' | 'videos' | 'live'>('reels');
    const [videos, setVideos] = useState<Video[]>([]);
    const [loading, setLoading] = useState(true);
    const [muted, setMuted] = useState(true);
    const [currentIndex, setCurrentIndex] = useState(0);
    const [uploadOpen, setUploadOpen] = useState(false);
    const [goLiveOpen, setGoLiveOpen] = useState(false);
    const [selectedLive, setSelectedLive] = useState<Video | null>(null);
    const [selectedVideo, setSelectedVideo] = useState<Video | null>(null);
    const [commentsVideo, setCommentsVideo] = useState<Video | null>(null);
    const [comments, setComments] = useState<any[]>([]);
    const [commentText, setCommentText] = useState('');
    const [commentsLoading, setCommentsLoading] = useState(false);

    const videoRefs = useRef<Record<string, HTMLVideoElement | null>>({});

    // Count one qualified view per video per page session. The backend is the
    // source of truth; a view is recorded only after the media has played while
    // its card/reel is visible for at least two seconds.
    const recordedVideoViewsRef = useRef<Set<string>>(new Set());
    const recordVideoView = useCallback(async (videoId: string) => {
        if (!videoId || recordedVideoViewsRef.current.has(videoId)) return;
        recordedVideoViewsRef.current.add(videoId);
        try {
            const response = await fetch(`${API_BASE_URL}/videos/${videoId}/view`, {
                method: 'POST',
                headers: token ? { Authorization: `Bearer ${token}` } : {},
            });
            if (!response.ok) throw new Error(`View tracking failed (${response.status})`);
            const result = await response.json();
            const views = Number(result?.metrics?.views ?? result?.views);
            setVideos(prev => prev.map(item => item._id === videoId
                ? { ...item, views: Number.isFinite(views) ? views : item.views + 1 }
                : item));
        } catch (error) {
            recordedVideoViewsRef.current.delete(videoId);
            console.error('Record video view failed:', error);
        }
    }, [token]);

    useEffect(() => {
        const params = new URLSearchParams(location.search);
        const requestedTab = params.get('tab');
        if (requestedTab === 'videos' || requestedTab === 'reels' || requestedTab === 'live') setActiveTab(requestedTab);
    }, [location.search]);

    useEffect(() => { if (authReady) void fetchVideos(activeTab); }, [activeTab, authReady, token]);

    // Open the exact feed video after navigation to /videos?video=<id>.
    useEffect(() => {
        const requestedVideoId = new URLSearchParams(location.search).get('video');
        if (!requestedVideoId || !videos.length) return;
        const match = videos.find(item => item._id === requestedVideoId);
        if (match) {
            if (match.isLive) setSelectedLive(match);
            else setSelectedVideo(match);
        }
    }, [videos, location.search]);

    const fetchVideos = async (type: string) => {
        // Wait until AuthProvider has restored the stored session. A request sent
        // before token hydration can receive 401 and leave the tab permanently empty.
        if (!authReady) return;
        setLoading(true);
        try {
            const endpoint = type === 'reels' ? '/videos/reels' : type === 'videos' ? '/videos' : '/videos/live';
            const response = await api.get(endpoint, {
                params: type === 'videos' ? { type: 'video' } : undefined,
            });
            const payload = response.data;
            const unwrapRows = (value: any, depth = 0): any[] => {
                if (depth > 8 || value == null) return [];
                if (Array.isArray(value)) return value;
                for (const key of ['data', 'videos', 'items', 'results', 'records', 'docs']) {
                    if (Array.isArray(value[key])) return value[key];
                }
                for (const key of ['data', 'result', 'payload']) {
                    if (value[key] && typeof value[key] === 'object') {
                        const nested = unwrapRows(value[key], depth + 1);
                        if (nested.length) return nested;
                    }
                }
                return [];
            };
            const rows = unwrapRows(payload);
            const resolveMediaUrl = (value: any) => {
                if (typeof value !== 'string' || !value) return '';
                const base = API_BASE_URL.replace(/\/$/, '');
                if (value.startsWith('/')) return base + value;
                if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//i.test(value)) {
                    return base + value.replace(/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i, '');
                }
                return value;
            };
            const expectedType = type === 'reels' ? 'reel' : type === 'videos' ? 'video' : 'live';
            const normalized = rows.map((row: any) => {
                const creatorRow = row.creator || (row.creatorId && typeof row.creatorId === 'object' ? row.creatorId : {});
                const profile = creatorRow.profile || {};
                const mediaUrl = row.videoUrl || row.url || row.mediaUrl || row.fileUrl || '';
                const metrics = row.metrics || {};
                return {
                    ...row,
                    type: String(row.type || row.mediaType || '').toLowerCase(),
                    videoUrl: resolveMediaUrl(mediaUrl),
                    thumbnailUrl: resolveMediaUrl(row.thumbnailUrl || row.thumbnail || ''),
                    creator: {
                        _id: creatorRow._id || row.creatorId || '',
                        username: creatorRow.username || 'femo-user',
                        firstName: creatorRow.firstName || profile.firstName || '',
                        lastName: creatorRow.lastName || profile.lastName || '',
                        avatarUrl: creatorRow.avatarUrl || profile.avatarUrl || '',
                        isVerified: Boolean(creatorRow.isVerified || creatorRow.verified),
                        isVip: Boolean((creatorRow.isVip || creatorRow.roles?.includes('vip') || row.creatorEntity?.isVip) && (!(creatorRow.vipExpiresAt || row.creatorEntity?.vipExpiresAt) || new Date(creatorRow.vipExpiresAt || row.creatorEntity?.vipExpiresAt).getTime() > Date.now())),
                        isCreatorCertified: Boolean(creatorRow.isCreatorCertified || creatorRow.roles?.includes('creator') || row.ownerIsCreatorCertified || row.creatorEntity?.isCreatorCertified),
                    },
                    likes: Array.isArray(row.likes) ? row.likes.map((id: any) => String(id?._id || id)) : [],
                    commentsCount: Number(row.commentsCount ?? metrics.comments ?? 0),
                    sharesCount: Number(row.sharesCount ?? metrics.shares ?? 0),
                    views: Number(row.views ?? metrics.views ?? 0),
                    isLive: Boolean(row.isLive),
                };
            });
            const visibleRows = normalized.filter((row: Video) =>
                row.type === expectedType && (Boolean(row.videoUrl) || row.isLive)
            );
            setVideos(visibleRows);
        } catch (err) {
            console.error('Fetch videos error:', err);
            setVideos([]);
        } finally {
            setLoading(false);
        }
    };

    const toggleLike = async (videoId: string) => {
        try {
            await fetch(`${API_BASE_URL}/videos/${videoId}/like`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            setVideos(prev => prev.map(v => {
                if (v._id === videoId) {
                    const liked = v.likes.includes(user?.id || '');
                    return {
                        ...v,
                        likes: liked
                            ? v.likes.filter(id => id !== user?.id)
                            : [...v.likes, user?.id || '']
                    };
                }
                return v;
            }));
        } catch (err) {
            console.error(err);
        }
    };

    const openComments = async (video: Video) => {
        setCommentsVideo(video); setComments([]); setCommentsLoading(true);
        try { const response = await fetch(API_BASE_URL + '/videos/' + video._id + '/comments', { headers: { Authorization: 'Bearer ' + token } }); if (response.ok) setComments(await response.json()); }
        catch (error) { console.error('Load comments failed', error); } finally { setCommentsLoading(false); }
    };
    const sendComment = async () => {
        if (!commentsVideo || !commentText.trim()) return;
        try {
            const response = await fetch(API_BASE_URL + '/videos/' + commentsVideo._id + '/comments', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ content: commentText.trim() }) });
            if (!response.ok) throw new Error('Comment could not be posted');
            setCommentText(''); await openComments(commentsVideo);
            setVideos(prev => prev.map(item => item._id === commentsVideo._id ? { ...item, commentsCount: item.commentsCount + 1 } : item));
        } catch (error) { console.error(error); }
    };
    const editVideo = async (video: Video) => {
        const title = window.prompt('Edit video title', video.title);
        if (title === null || !title.trim()) return;
        const description = window.prompt('Edit video description', video.description || '');
        if (description === null) return;
        const tagsInput = window.prompt('Edit tags (comma separated)', (video as any).tags?.join(', ') || '');
        if (tagsInput === null) return;
        const category = window.prompt('Edit category', (video as any).category || 'entertainment');
        if (category === null) return;
        const visibilityInput = window.prompt('Visibility: public, unlisted, or private', (video as any).visibility || 'public');
        if (visibilityInput === null) return;
        const visibility = ['public', 'unlisted', 'private'].includes(visibilityInput.trim().toLowerCase()) ? visibilityInput.trim().toLowerCase() : 'public';
        const chooseThumbnail = window.confirm('Would you like to add or replace this video thumbnail now? Choose Cancel to save text changes only.');
        let thumbnailUrl: string | undefined;
        if (chooseThumbnail) {
            const file = await new Promise<File | null>(resolve => {
                const input = document.createElement('input');
                input.type = 'file';
                input.accept = 'image/jpeg,image/png,image/webp';
                input.onchange = () => resolve(input.files?.[0] || null);
                input.click();
            });
            if (file) {
                if (file.size > 5 * 1024 * 1024) { alert('Thumbnail must be 5MB or smaller.'); return; }
                const form = new FormData();
                form.append('file', file, file.name);
                try {
                    const { data } = await api.post('/videos/upload', form);
                    thumbnailUrl = data?.url || data?.fileUrl || data?.path || data?.location;
                    if (!thumbnailUrl) throw new Error('Thumbnail upload did not return a URL.');
                } catch (error: any) {
                    alert(error?.response?.data?.message || 'Thumbnail upload failed. Your video was not changed.');
                    return;
                }
            }
        }
        try {
            const response = await fetch(API_BASE_URL + '/videos/' + video._id, {
                method: 'PATCH',
                headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
                body: JSON.stringify({ title: title.trim(), description, tags: tagsInput.split(',').map(tag => tag.trim()).filter(Boolean), category: category.trim(), visibility, ...(thumbnailUrl ? { thumbnailUrl } : {}) })
            });
            if (!response.ok) throw new Error('Update failed');
            await fetchVideos(activeTab);
        } catch (error) { console.error(error); alert('Unable to update this video.'); }
    };

    const deleteVideo = async (video: Video) => {
        if (!window.confirm('Delete this video permanently?')) return;
        try {
            const response = await fetch(API_BASE_URL + '/videos/' + video._id, { method: 'DELETE', headers: { Authorization: 'Bearer ' + token } });
            if (!response.ok) throw new Error('Delete failed');
            setVideos(prev => prev.filter(item => item._id !== video._id));
        } catch (error) { console.error(error); alert('Unable to delete this video.'); }
    };
    const saveVideo = async (videoId: string) => {
        try {
            const response = await fetch(API_BASE_URL + '/videos/' + videoId + '/save', { method: 'POST', headers: { Authorization: 'Bearer ' + token } });
            if (!response.ok) throw new Error('Save action failed');
            const result = await response.json();
            setVideos(prev => prev.map(item => item._id === videoId ? { ...item, isSaved: Boolean(result.saved) } : item));
        } catch (error) { console.error(error); }
    };

    const shareVideo = async (video: Video) => {
        try {
            const response = await fetch(API_BASE_URL + '/videos/' + video._id + '/share', { method: 'POST', headers: { Authorization: 'Bearer ' + token } });
            if (!response.ok) throw new Error('Share failed');
            setVideos(prev => prev.map(item => item._id === video._id ? { ...item, sharesCount: item.sharesCount + 1 } : item));
            if (navigator.share) await navigator.share({ title: video.title, text: video.description || video.title, url: window.location.href });
        } catch (error) { console.error(error); }
    };
    const tabs = [
        { id: 'reels', label: t('video.reels', 'Reels'), icon: Play },
        { id: 'videos', label: t('video.videos', 'Videos'), icon: VideoIcon },
        { id: 'live', label: t('video.live', 'Live'), icon: Radio },
    ];

    return (
        <div className="fixed inset-x-0 top-[58px] bottom-[calc(64px+env(safe-area-inset-bottom))] md:top-16 md:bottom-24 z-40 flex min-h-0 w-full max-w-full flex-col overflow-hidden bg-[#f8fafc] text-slate-900 dark:bg-[#0f172a] dark:text-white">
            {/* Compact, touch-friendly video navigation */}
            <div className="relative z-30 w-full shrink-0 border-b border-gray-200 bg-white/90 dark:border-gray-700/60 dark:bg-gray-900/90 px-3 py-2 backdrop-blur-xl sm:px-5 sm:py-3">
                <div className="mx-auto flex w-full max-w-7xl items-center gap-2 sm:gap-3">
                    <div className="flex min-w-0 flex-1 items-center gap-1 rounded-2xl border border-gray-100 bg-gray-100 dark:border-gray-700 dark:bg-gray-800 p-1">
                        {tabs.map((tab) => (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setActiveTab(tab.id as any)}
                                aria-pressed={activeTab === tab.id}
                                className={`flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-[11px] font-semibold transition-colors sm:gap-2 sm:px-4 sm:text-sm ${activeTab === tab.id
                                    ? 'bg-blue-600 text-white shadow-sm shadow-blue-500/20'
                                    : 'text-gray-600 hover:bg-white hover:text-gray-900 dark:text-gray-300 dark:hover:bg-gray-700 dark:hover:text-white'
                                    }`}
                            >
                                <tab.icon size={15} strokeWidth={2.2} />
                                <span className="truncate">{tab.label}</span>
                            </button>
                        ))}
                    </div>
                    <button type="button" onClick={() => setGoLiveOpen(true)} aria-label={t('video.goLive', 'Go Live')}
                        className="flex h-9 w-9 shrink-0 items-center justify-center gap-2 rounded-xl bg-rose-600 sm:h-10 sm:w-auto text-white shadow-md shadow-rose-950/30 transition-colors hover:bg-rose-500 sm:w-auto sm:px-4">
                        <Radio size={17} />
                        <span className="hidden text-sm font-semibold sm:inline">{t('video.goLive', 'Go Live')}</span>
                    </button>
                    <button type="button" onClick={() => setUploadOpen(true)} aria-label={t('video.upload', 'Upload')}
                        className="flex h-9 w-9 shrink-0 items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-white sm:h-10 sm:w-auto transition-colors hover:bg-white/[0.13] sm:w-auto sm:px-4">
                        <Upload size={17} />
                        <span className="hidden text-sm font-semibold sm:inline">{t('video.upload', 'Upload')}</span>
                    </button>
                </div>
            </div>

            {/* Main Content Area */}
            <div className="flex-1 min-h-0 min-w-0 w-full relative overflow-hidden">
                {activeTab === 'reels' ? (
                    <div className="h-full min-h-0 w-full overflow-y-auto overflow-x-hidden snap-y snap-mandatory overscroll-y-contain bg-[#f8fafc] dark:bg-[#0f172a] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                        {loading && videos.length === 0 ? (
                            <div className="h-full flex items-center justify-center bg-[#f8fafc] dark:bg-[#0f172a]">
                                <div className="space-y-4 text-center">
                                    <div className="w-16 h-16 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto" />
                                    <p className="text-gray-400 font-bold tracking-widest uppercase text-xs">{t('auth.common.loading', 'Loading...')}</p>
                                </div>
                            </div>
                        ) : (
                            videos.map((video, index) => (
                                <ReelItem
                                    key={video._id}
                                    video={video}
                                    isMuted={muted}
                                    onToggleMute={() => setMuted(!muted)}
                                    onLike={() => toggleLike(video._id)}
                                    onComments={() => openComments(video)}
                                    onShare={() => shareVideo(video)}
                                    onSave={() => saveVideo(video._id)}
                                    onOpenProfile={() => video.creator.username && navigate('/profile/' + encodeURIComponent(video.creator.username))}
                                    onView={recordVideoView}
                                    isLiked={video.likes.includes(user?.id || '')}
                                />
                            ))
                        )}
                    </div>
                ) : (
                    <div className="h-full min-h-0 w-full overflow-y-auto overflow-x-hidden bg-[#f8fafc] dark:bg-[#0f172a] px-3 py-4 sm:px-5 md:px-8 md:py-8">
                        <div className="w-full max-w-7xl mx-auto space-y-5 md:space-y-10">
                            {/* Featured Header */}
                            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                                <div className="space-y-2">
                                    <h2 className="text-2xl font-bold text-gray-900 tracking-tight dark:text-white sm:text-3xl">
                                        {activeTab === 'videos' ? t('video.videos', 'Videos') : t('video.live', 'Live')}
                                    </h2>
                                    <div className="w-20 h-1.5 bg-blue-600 rounded-full" />
                                </div>
                                <div className="flex gap-2">
                                    <button className="p-2.5 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 rounded-xl text-gray-600 dark:text-gray-200 border border-gray-100 dark:border-gray-700 transition-all"><Filter size={18} /></button>
                                    <div className="relative">
                                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500" size={18} />
                                        <input
                                            type="text"
                                            placeholder={t('marketplace.searchPlaceholder', 'Search...')}
                                            className="pl-12 pr-4 py-3 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-gray-900 dark:text-white placeholder:text-gray-400 w-full md:w-64"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Grid Layout */}
                            {loading ? (
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                                    {[1, 2, 3, 4, 5, 6].map(i => (
                                        <div key={i} className="aspect-video bg-white/5 rounded-3xl animate-pulse" />
                                    ))}
                                </div>
                            ) : videos.length > 0 ? (
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-8 min-w-0">
                                    {videos.map(video => (
                                        <VideoCard key={video._id} video={video} onView={recordVideoView} onJoin={() => video.isLive && setSelectedLive(video)} onLike={() => toggleLike(video._id)} onComments={() => openComments(video)} onShare={() => shareVideo(video)} onSave={() => saveVideo(video._id)} onEdit={() => editVideo(video)} onDelete={() => deleteVideo(video)} onOpenProfile={() => video.creator.username && navigate('/profile/' + encodeURIComponent(video.creator.username))} isOwner={video.creator._id === user?.id} isLiked={video.likes.includes(user?.id || '')} />
                                    ))}
                                </div>
                            ) : (
                                <div className="py-32 text-center space-y-6">
                                    <div className="w-24 h-24 bg-white/5 rounded-full flex items-center justify-center mx-auto text-gray-700">
                                        <VideoIcon size={48} />
                                    </div>
                                    <div className="space-y-2">
                                        <p className="text-xl font-bold text-gray-900 dark:text-white uppercase tracking-wider">{t('video.noContent', 'No content found')}</p>
                                        <p className="text-gray-500 max-w-xs mx-auto">{t('video.noContentSubtitle', { type: activeTab === 'videos' ? 'videos' : 'live streams' })}</p>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>
            <VideoUpload
                isOpen={uploadOpen}
                onClose={() => setUploadOpen(false)}
                onSuccess={() => fetchVideos(activeTab)}
                defaultType={activeTab === 'reels' ? 'reel' : 'video'}
            />
            {selectedVideo && <div className="fixed inset-0 z-[100] bg-black/95 flex items-center justify-center p-3 sm:p-6" onClick={() => { setSelectedVideo(null); navigate('/videos?tab=' + activeTab, { replace: true }); }}><button className="absolute top-4 right-4 z-10 rounded-full bg-white/10 p-3 text-white" onClick={() => { setSelectedVideo(null); navigate('/videos?tab=' + activeTab, { replace: true }); }} aria-label="Close video"><X size={24} /></button><div className="w-full max-w-5xl" onClick={e => e.stopPropagation()}><video key={selectedVideo._id} src={selectedVideo.videoUrl} poster={selectedVideo.thumbnailUrl || undefined} controls autoPlay playsInline className="w-full max-h-[82dvh] rounded-xl bg-black" /><h2 className="mt-3 text-white text-lg font-bold">{selectedVideo.title}</h2><p className="text-gray-300 text-sm">{selectedVideo.description}</p></div></div>}
            <LiveViewer video={selectedLive} token={token || ''} onClose={() => setSelectedLive(null)} />
            {commentsVideo && <div className="fixed inset-0 z-[80] bg-black/80 flex items-end sm:items-center justify-center p-0 sm:p-4">
                <div className="w-full sm:max-w-lg max-h-[85dvh] bg-[#111827] rounded-t-2xl sm:rounded-2xl border border-white/10 flex flex-col">
                    <div className="p-4 border-b border-white/10 flex items-center justify-between text-white font-bold"><span>Comments · {commentsVideo.title}</span><button onClick={() => setCommentsVideo(null)} aria-label="Close comments"><X size={20} /></button></div>
                    <div className="flex-1 overflow-y-auto p-4 space-y-4 min-h-[180px]">
                        {commentsLoading && <p className="text-gray-400 text-sm">Loading comments…</p>}
                        {!commentsLoading && comments.length === 0 && <p className="text-gray-500 text-sm">No comments yet. Be the first.</p>}
                        {comments.map((comment: any) => <div key={comment._id} className="text-sm"><p className="text-blue-300 font-semibold">{comment.userId?.username || 'User'}</p><p className="text-white break-words">{comment.content}</p></div>)}
                    </div>
                    <div className="p-3 border-t border-white/10 flex gap-2"><input value={commentText} onChange={e => setCommentText(e.target.value)} onKeyDown={e => e.key === 'Enter' && void sendComment()} maxLength={2000} placeholder="Write a comment…" className="min-w-0 flex-1 rounded-lg bg-white/10 px-3 py-2 text-white text-sm" /><button onClick={() => void sendComment()} className="p-2 rounded-lg bg-blue-600 text-white" aria-label="Post comment"><Send size={17} /></button></div>
                </div>
            </div>}
            <GoLive
                isOpen={goLiveOpen}
                onClose={() => setGoLiveOpen(false)}
                onSuccess={() => { setActiveTab('live'); fetchVideos('live'); }}
                onRecordingSaved={() => { setActiveTab('videos'); fetchVideos('videos'); }}
            />
        </div>
    );
};

const ReelItem = ({ video, isMuted, onToggleMute, onLike, onComments, onShare, onSave, onOpenProfile, onView, isLiked }: any) => {
    const { t } = useTranslation();
    const [playing, setPlaying] = useState(false);
    const videoRef = useRef<HTMLVideoElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const viewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    // Count a reel view only after it is substantially visible and playing.
    useEffect(() => {
        const el = containerRef.current;
        if (!el) return;
        const observer = new IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
                    videoRef.current?.play().then(() => {
                        setPlaying(true);
                        if (!viewTimerRef.current) {
                            viewTimerRef.current = setTimeout(() => {
                                viewTimerRef.current = null;
                                onView?.(video._id);
                            }, 2000);
                        }
                    }).catch(() => {});
                } else {
                    if (viewTimerRef.current) clearTimeout(viewTimerRef.current);
                    viewTimerRef.current = null;
                    videoRef.current?.pause();
                    setPlaying(false);
                }
            },
            { threshold: [0, 0.6] }
        );
        observer.observe(el);
        return () => {
            observer.disconnect();
            if (viewTimerRef.current) clearTimeout(viewTimerRef.current);
        };
    }, [onView]);

    const togglePlay = () => {
        if (!videoRef.current) return;
        if (playing) {
            videoRef.current.pause();
            setPlaying(false);
        } else {
            videoRef.current.play().then(() => setPlaying(true)).catch(() => {});
        }
    };

    return (
        <div ref={containerRef} className="relative mx-auto flex h-full min-h-full w-full max-w-[480px] snap-start snap-always items-center justify-center overflow-hidden bg-[#f8fafc] dark:bg-[#0b1220]">
            <video
                ref={videoRef}
                src={video.videoUrl || (video as any).url}
                poster={video.thumbnailUrl || undefined}
                preload="metadata"
                onCanPlay={() => { if (containerRef.current && videoRef.current && containerRef.current.getBoundingClientRect().top < window.innerHeight) void videoRef.current.play().catch(() => undefined); }}
                className="absolute inset-0 h-full w-full object-cover"
                loop
                muted={isMuted}
                onClick={togglePlay}
                playsInline
            />

            {/* Interaction Overlay */}
            <div className="absolute right-3 bottom-28 z-20 flex flex-col items-center gap-3 sm:right-4 sm:bottom-32 sm:gap-4">
                <div className="flex flex-col items-center gap-1 group">
                    <button
                        onClick={onLike}
                        className={`h-9 w-9 sm:h-10 sm:w-10 rounded-full flex items-center justify-center transition-all ${isLiked ? 'bg-red-500 text-white' : 'bg-black/35 backdrop-blur-md text-white hover:bg-white/20'}`}
                    >
                        <Heart size={19} className={isLiked ? 'fill-white' : ''} />
                    </button>
                    <span className="text-xs font-bold text-white shadow-sm">{video.likes.length}</span>
                </div>

                <div className="flex flex-col items-center gap-1">
                    <button onClick={onComments} className="h-10 w-10 sm:h-11 sm:w-11 bg-black/35 backdrop-blur-md rounded-full flex items-center justify-center text-white hover:bg-white/20 transition-all">
                        <MessageCircle size={21} />
                    </button>
                    <span className="text-xs font-bold text-white">{video.commentsCount}</span>
                </div>

                <div className="flex flex-col items-center gap-1">
                    <button onClick={onShare} className="h-10 w-10 sm:h-11 sm:w-11 bg-black/35 backdrop-blur-md rounded-full flex items-center justify-center text-white hover:bg-white/20 transition-all">
                        <Share2 size={21} />
                    </button>
                    <span className="text-xs font-bold text-white">{video.sharesCount}</span>
                </div>

                <button onClick={onSave} className={'h-10 w-10 sm:h-11 sm:w-11 rounded-full flex items-center justify-center transition-all ' + (video.isSaved ? 'bg-blue-600 text-white' : 'bg-black/35 backdrop-blur-md text-white hover:bg-white/20')} aria-label="Save reel">
                    <Bookmark size={20} className={video.isSaved ? 'fill-white' : ''} />
                </button>
                <button
                    onClick={onToggleMute}
                    className="h-10 w-10 sm:h-11 sm:w-11 bg-black/35 backdrop-blur-md rounded-full flex items-center justify-center text-white hover:bg-white/20 transition-all"
                >
                    {isMuted ? <VolumeX size={21} /> : <Volume2 size={21} />}
                </button>
            </div>

            {/* Creator Info Overlay */}
            <div className="absolute bottom-0 left-0 right-14 z-10 bg-gradient-to-t from-black/90 via-black/35 to-transparent p-4 pb-5 sm:right-16 sm:p-6">
                <div className="flex items-center gap-3 mb-4">
                    <div className="relative">
                        <img
                            src={video.creator.avatarUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${video.creator.username}`}
                            className="h-10 w-10 rounded-full border border-white/30 object-cover sm:h-11 sm:w-11 cursor-pointer"
                            alt={video.creator.username}
                            onClick={onOpenProfile}
                            onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onOpenProfile(); } }}
                            role="button"
                            tabIndex={0}
                        />
                        <div className="absolute -bottom-1 -right-1 p-1 bg-blue-500 rounded-full border-2 border-black">
                            <CheckCircle2 size={10} className="text-white" />
                        </div>
                    </div>
                    <div>
                        <h3 className="flex items-center gap-1 text-sm font-bold text-white sm:text-base">
                            <button type="button" onClick={onOpenProfile} className="hover:text-blue-300 focus-visible:underline">@{video.creator.username}</button>
                                {video.creator.isVip && <UserBadge type="vip" size={16} />}
                                {video.creator.isCreatorCertified && <UserBadge type="creator" size={16} />}
                            <span className="ml-2 inline-flex" onClick={event => event.stopPropagation()}>
                                <FollowButton userId={video.creator._id} size="sm" variant="outline" />
                            </span>
                        </h3>
                    </div>
                </div>

                <div className="space-y-3">
                    <p className="line-clamp-2 text-[13px] font-medium leading-relaxed text-white/90 sm:text-sm">
                        {video.description || video.title}
                    </p>
                    <div className="flex items-center gap-4">
                        <div className="flex items-center gap-2 bg-white/10 backdrop-blur-md px-3 py-1.5 rounded-lg border border-white/10">
                            <Music size={14} className="text-blue-400 rotate-12" />
                            <span className="text-xs text-white uppercase font-black tracking-tighter truncate max-w-[150px]">
                                {video.musicName || t('video.originalAudio', 'Original Audio')}
                            </span>
                        </div>
                        <div className="flex items-center gap-2 bg-red-600/20 backdrop-blur-md px-3 py-1.5 rounded-lg border border-red-500/30">
                            <Eye size={14} className="text-red-500" />
                            <span className="text-xs text-red-500 font-black">{video.views} {t('video.views', 'views')}</span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Play/Pause Large Indicator Overlay */}
            <AnimatePresence>
                {!playing && (
                    <motion.div
                        initial={{ opacity: 0, scale: 0.5 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 1.5 }}
                        className="absolute inset-0 flex items-center justify-center pointer-events-none"
                    >
                        <div className="flex h-14 w-14 items-center justify-center rounded-full border border-white/20 bg-black/40 backdrop-blur-md sm:h-16 sm:w-16">
                            <Play size={25} className="ml-1 fill-white text-white sm:h-7 sm:w-7" />
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

const LiveViewer = ({ video, token, onClose }: { video: Video | null; token: string; onClose: () => void }) => {
    const [error, setError] = useState('');
    const [chat, setChat] = useState<Array<{ id: string; user: string; message: string }>>([]);
    const [message, setMessage] = useState('');
    const [viewers, setViewers] = useState(0);
    const mediaRef = useRef<HTMLDivElement>(null);
    const roomRef = useRef<Room | null>(null);

    useEffect(() => {
        if (!video?.liveStreamId || !token) return;
        let active = true;
        const room = new Room({ adaptiveStream: true, dynacast: true });
        roomRef.current = room;
        const updateViewers = () => setViewers(Math.max(0, room.remoteParticipants.size - 1));
        room.on(RoomEvent.ParticipantConnected, updateViewers);
        room.on(RoomEvent.ParticipantDisconnected, updateViewers);
        room.on(RoomEvent.TrackSubscribed, (track) => {
            if (!mediaRef.current) return;
            const element = track.attach();
            if (track.kind === Track.Kind.Video) {
                element.className = 'w-full h-full object-contain';
                mediaRef.current.prepend(element);
            } else {
                (element as HTMLMediaElement).autoplay = true;
                element.className = 'hidden';
                mediaRef.current.append(element);
            }
        });
        room.on(RoomEvent.TrackUnsubscribed, (track) => track.detach().forEach(element => element.remove()));
        room.on(RoomEvent.DataReceived, (payload, participant) => {
            try {
                const item = JSON.parse(new TextDecoder().decode(payload));
                if (item?.type === 'chat' && typeof item.message === 'string') {
                    setChat(prev => [...prev, { id: item.id || String(Date.now()), user: item.user || participant?.identity || 'Creator', message: item.message.slice(0, 500) }]);
                }
            } catch { /* Ignore unrelated data messages. */ }
        });
        (async () => {
            try {
                const response = await fetch(`${API_BASE_URL}/videos/live/${video.liveStreamId}/token`, {
                    method: 'POST', headers: { Authorization: `Bearer ${token}` }
                });
                if (!response.ok) throw new Error('This live stream is no longer available.');
                const credentials = await response.json();
                await room.connect(credentials.serverUrl, credentials.token);
                if (!active) { await room.disconnect(); return; }
                updateViewers();
            } catch (err: any) {
                if (active) setError(err?.message || 'Unable to join this live stream.');
            }
        })();
        return () => {
            active = false;
            room.removeAllListeners();
            void room.disconnect();
            roomRef.current = null;
            mediaRef.current?.replaceChildren();
        };
    }, [video?._id, video?.liveStreamId, token]);

    const sendChat = async () => {
        if (!video) return;
        const text = message.trim();
        if (!text || !roomRef.current) return;
        const item = { id: crypto.randomUUID(), user: 'You', message: text };
        try {
            const response = await fetch(API_BASE_URL + '/videos/' + video._id + '/comments', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ content: text }) });
            if (!response.ok) setError('Message sent, but chat history could not be saved.');
            await roomRef.current.localParticipant.publishData(new TextEncoder().encode(JSON.stringify({ type: 'chat', ...item })), { reliable: true });
            setChat(prev => [...prev, item]);
            setMessage('');
        } catch { setError('Could not send chat message.'); }
    };

    if (!video) return null;
    return (
        <div className="fixed inset-0 z-[70] bg-black/95 flex items-center justify-center p-2 sm:p-5">
            <div className="w-full max-w-6xl max-h-[95dvh] bg-[#101827] rounded-2xl overflow-hidden flex flex-col md:flex-row border border-white/10">
                <div className="flex-1 min-h-[240px] md:min-h-[65vh] bg-black relative">
                    <div ref={mediaRef} className="w-full h-full min-h-[240px] flex items-center justify-center" />
                    <div className="absolute top-3 left-3 flex items-center gap-2 bg-red-600 px-3 py-1.5 rounded-lg text-white text-xs font-black"><span className="w-2 h-2 rounded-full bg-white animate-pulse" /> LIVE</div>
                    <div className="absolute top-3 right-3 flex items-center gap-2 bg-black/70 px-3 py-1.5 rounded-lg text-white text-xs"><Eye size={14} /> {viewers} watching</div>
                    <button onClick={onClose} className="absolute bottom-3 right-3 p-3 rounded-full bg-black/70 text-white" aria-label="Leave live stream"><X size={20} /></button>
                    {error && <div role="alert" className="absolute bottom-3 left-3 right-16 p-3 rounded-lg bg-red-950/90 text-red-200 text-sm">{error}</div>}
                </div>
                <aside className="w-full md:w-80 h-[38dvh] md:h-auto flex flex-col border-t md:border-t-0 md:border-l border-white/10">
                    <div className="p-4 border-b border-white/10 text-white font-bold">{video.title}</div>
                    <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
                        {chat.map(item => <p key={item.id} className="text-sm break-words"><span className="text-blue-300 font-semibold">{item.user}: </span><span className="text-white">{item.message}</span></p>)}
                        {chat.length === 0 && <p className="text-gray-500 text-sm text-center">Live chat is open</p>}
                    </div>
                    <div className="p-3 border-t border-white/10 flex gap-2">
                        <input value={message} onChange={e => setMessage(e.target.value)} onKeyDown={e => e.key === 'Enter' && void sendChat()} maxLength={500} placeholder="Write a comment…" className="min-w-0 flex-1 rounded-lg bg-white/10 px-3 py-2 text-white text-sm" />
                        <button onClick={() => void sendChat()} className="p-2 rounded-lg bg-blue-600 text-white" aria-label="Send chat"><Send size={17} /></button>
                    </div>
                </aside>
            </div>
        </div>
    );
};

const VideoCard = ({ video, onView, onJoin, onLike, onComments, onShare, onSave, onEdit, onDelete, onOpenProfile, isOwner, isLiked }: { video: Video; onView: (videoId: string) => void; onJoin: () => void; onLike: () => void; onComments: () => void; onShare: () => void; onSave: () => void; onEdit: () => void; onDelete: () => void; onOpenProfile: () => void; isOwner: boolean; isLiked: boolean }) => {
    const { t } = useTranslation();
    const videoRef = useRef<HTMLVideoElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const [isInView, setIsInView] = useState(false);
    const viewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    // IntersectionObserver: track if card is in the viewport
    useEffect(() => {
        const el = containerRef.current;
        if (!el) return;
        const observer = new IntersectionObserver(
            ([entry]) => setIsInView(entry.isIntersecting),
            { threshold: 0.5 }
        );
        observer.observe(el);
        return () => observer.disconnect();
    }, []);

    // Count a normal video preview once after two seconds of actual playback
    // while the card is at least half visible. Leaving the viewport cancels it.
    useEffect(() => {
        const media = videoRef.current;
        if (!media) return;
        if (isInView) {
            void media.play().then(() => {
                if (!viewTimerRef.current) {
                    viewTimerRef.current = setTimeout(() => {
                        viewTimerRef.current = null;
                        onView(video._id);
                    }, 2000);
                }
            }).catch(() => undefined);
        } else {
            if (viewTimerRef.current) clearTimeout(viewTimerRef.current);
            viewTimerRef.current = null;
            media.pause();
        }
        return () => {
            if (viewTimerRef.current) clearTimeout(viewTimerRef.current);
            viewTimerRef.current = null;
        };
    }, [isInView, video.videoUrl, onView]);

    return (
        <motion.div
            ref={containerRef}
            whileHover={{ y: -3 }}
            onClick={video.isLive ? onJoin : () => { const url = new URL(window.location.href); url.searchParams.set('video', video._id); window.history.replaceState({}, '', url.toString()); window.dispatchEvent(new PopStateEvent('popstate')); }}
            className="group relative bg-white dark:bg-slate-900 rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-700 hover:border-blue-400 transition-all cursor-pointer shadow-sm hover:shadow-md"
        >
            <div className="relative aspect-[4/3] sm:aspect-video bg-gray-100 dark:bg-gray-950">
                {/* Use the creator's thumbnail only when one exists; otherwise the real video is the preview. */}
                {!video.isLive && <video
                    ref={videoRef}
                    src={video.videoUrl}
                    poster={video.thumbnailUrl || undefined}
                    className="absolute inset-0 w-full h-full object-cover"
                    muted
                    autoPlay
                    loop
                    playsInline
                    preload="metadata"
                    onCanPlay={() => { if (isInView && videoRef.current) void videoRef.current.play().catch(() => undefined); }}
                />}
                {video.isLive && video.thumbnailUrl && <img src={video.thumbnailUrl} alt={video.title} className="absolute inset-0 w-full h-full object-cover" />}
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-transparent opacity-60 group-hover:opacity-40 transition-opacity" />

                {/* Badge Overlay */}
                <div className="absolute top-4 left-4 flex gap-2">
                    {video.isLive ? (
                        <div className="bg-red-600 px-4 py-1.5 rounded-xl flex items-center gap-2 shadow-2xl">
                            <span className="w-2 h-2 bg-white rounded-full animate-pulse" />
                            <span className="text-[10px] font-black text-white uppercase tracking-widest">{t('video.live', 'Live')}</span>
                        </div>
                    ) : (
                        <div className="bg-black/50 backdrop-blur-md px-4 py-1.5 rounded-xl border border-white/10">
                            <span className="text-[10px] font-black text-white uppercase tracking-widest">{video.type}</span>
                        </div>
                    )}
                </div>

                {/* Viewer Count Overlay */}
                {video.isLive && (
                    <div className="absolute top-4 right-4 bg-black/50 backdrop-blur-md px-3 py-1.5 rounded-xl border border-white/10 flex items-center gap-2">
                        <Eye size={14} className="text-white" />
                        <span className="text-[10px] font-black text-white">{video.viewerCount} {t('video.watching', 'watching')}</span>
                    </div>
                )}

            </div>

            <div className="space-y-3 p-3 sm:p-5">
                <div className="flex gap-4">
                    <img
                        src={video.creator.avatarUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${video.creator.username}`}
                        className="h-10 w-10 shrink-0 rounded-full border border-white/10 object-cover sm:h-11 sm:w-11 cursor-pointer"
                        alt={video.creator.username}
                        onClick={event => { event.stopPropagation(); onOpenProfile(); }}
                        onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); event.stopPropagation(); onOpenProfile(); } }}
                        role="button"
                        tabIndex={0}
                    />
                    <div className="flex-1 min-w-0">
                        <h3 className="truncate text-sm font-bold tracking-tight text-gray-900 dark:text-white transition-colors group-hover:text-blue-500 sm:text-base">
                            {video.title}
                        </h3>
                        <div className="flex flex-wrap items-center gap-2">
                            <p className="text-gray-600 dark:text-gray-400 text-sm font-medium flex items-center gap-1">
                                <button type="button" onClick={event => { event.stopPropagation(); onOpenProfile(); }} className="text-left hover:text-blue-600 dark:hover:text-blue-400">{video.creator.firstName} {video.creator.lastName}</button>
                                {video.creator.isVerified && <CheckCircle2 size={12} className="text-blue-500" />}
                                {video.creator.isVip && <UserBadge type="vip" size={16} />}
                                {video.creator.isCreatorCertified && <UserBadge type="creator" size={16} />}
                            </p>
                            <span onClick={event => event.stopPropagation()}>
                                <FollowButton userId={video.creator._id} size="sm" variant="outline" />
                            </span>
                        </div>
                    </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-gray-100 dark:border-gray-700">
                    <div className="flex items-center gap-4 text-gray-500 dark:text-gray-400">
                        <span className="flex items-center gap-2 text-xs font-black">
                            <Eye size={14} /> {video.views}
                        </span>
                        <span className="flex items-center gap-2 text-xs font-black">
                            <Clock size={14} /> {new Date(video.createdAt).toLocaleDateString()}
                        </span>
                    </div>
                    {video.isLive && (
                        <button className="px-6 py-2 bg-blue-600 hover:bg-white hover:text-blue-600 text-white rounded-xl text-xs font-black transition-all shadow-lg uppercase tracking-widest">
                            {t('video.joinStream', 'Join Stream')}
                        </button>
                    )}
                </div>
                <div className="flex items-center justify-between border-t border-gray-100 dark:border-gray-700 pt-3" onClick={event => event.stopPropagation()}>
                    <div className="flex items-center gap-4">
                        <button onClick={onLike} className={'flex items-center gap-1.5 text-xs font-semibold ' + (isLiked ? 'text-red-500' : 'text-gray-600 dark:text-gray-400 hover:text-red-500')} aria-label="Like video"><Heart size={17} className={isLiked ? 'fill-current' : ''} /> {video.likes.length}</button>
                        <button onClick={onComments} className="flex items-center gap-1.5 text-xs font-semibold text-gray-600 dark:text-gray-400 hover:text-blue-500" aria-label="Video comments"><MessageCircle size={17} /> {video.commentsCount}</button>
                        <button onClick={onShare} className="flex items-center gap-1.5 text-xs font-bold text-gray-400 hover:text-blue-400" aria-label="Share video"><Share2 size={17} /> {video.sharesCount}</button>
                    </div>
                    <div className="flex items-center gap-1">
                        <button onClick={onSave} className={'p-2 rounded-lg ' + (video.isSaved ? 'text-blue-500' : 'text-gray-600 dark:text-gray-400 hover:text-blue-500')} aria-label="Save video"><Bookmark size={17} className={video.isSaved ? 'fill-current' : ''} /></button>
                        {isOwner && <button onClick={onEdit} className="p-2 rounded-lg text-gray-600 dark:text-gray-400 hover:text-blue-500" aria-label="Edit video"><Pencil size={17} /></button>}
                        {isOwner && <button onClick={onDelete} className="p-2 rounded-lg text-gray-600 dark:text-gray-400 hover:text-red-500" aria-label="Delete video"><Trash2 size={17} /></button>}
                    </div>
                </div>
            </div>
        </motion.div>
    );
};

import React, { useState, useRef, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Heart, MessageCircle, Share2, Bookmark,
    CheckCircle, Globe, Lock,
    Users, UserPlus, UserCheck, Send, Play, Volume2, VolumeX, Maximize2,
    X, Link2, Facebook, Twitter, Copy, Check,
    ChevronLeft, ChevronRight, ZoomIn, MoreVertical, EyeOff, Trash2
} from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import api from '../../lib/api';
import { API_BASE_URL } from '../../config';
import { useAuth } from '../../contexts/AuthContext';
import { FollowButton } from '../FollowButton';
import { UserBadge } from '../common/UserBadge';
import { LiveStreamPlayer } from '../videos/LiveStreamPlayer';

const hasActiveVipBadge = (account: any) => Boolean(account && (account.isVip || account.roles?.includes('vip') || account.vip) && (!account.vipExpiresAt || new Date(account.vipExpiresAt).getTime() > Date.now()));
const hasCreatorBadge = (account: any) => Boolean(account && (account.isCreatorCertified || account.creatorCertified || account.roles?.includes('creator')));

interface PostCardProps {
    post: any;
    onUpdate?: () => void;
}

const CreatorEntityActionButton: React.FC<{ entity: any; currentUserId: string; size?: 'sm' | 'md' }> = ({ entity, currentUserId, size = 'sm' }) => {
    const entityId = String(entity?._id || entity?.id || '');
    const [membership, setMembership] = useState<'none' | 'active' | 'pending'>('none');
    const [count, setCount] = useState<number>(Number(entity?.stats?.followersCount ?? entity?.stats?.membersCount ?? entity?.stats?.subscribersCount ?? 0));
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const type = entity?.type === 'group' ? 'group' : entity?.type === 'channel' ? 'channel' : 'page';
    const label = type === 'channel' ? 'Subscribe' : type === 'group' ? 'Join' : 'Follow';
    const activeLabel = type === 'channel' ? 'Subscribed' : type === 'group' ? 'Joined' : 'Following';
    const countLabel = type === 'channel' ? 'subscribers' : type === 'group' ? 'members' : 'followers';
    const ownerId = String(entity?.ownerId?._id || entity?.ownerId || '');

    const refresh = async () => {
        if (!entityId) { setLoading(false); return; }
        try {
            const response = await api.get('/creator-studio/entity/' + encodeURIComponent(entityId));
            const data = response.data || {};
            const me = (data.members || []).find((member: any) => String(member.userId?._id || member.userId) === currentUserId);
            setMembership(me?.status === 'active' ? 'active' : me?.status === 'pending' ? 'pending' : 'none');
            const stats = data.stats || {};
            const actualCount = type === 'channel' ? stats.subscribersCount : type === 'group' ? stats.membersCount : stats.followersCount;
            if (Number.isFinite(Number(actualCount))) setCount(Number(actualCount));
        } catch (error) { console.error('Could not load creator-space membership', error); }
        finally { setLoading(false); }
    };

    useEffect(() => { void refresh(); }, [entityId, currentUserId, type]);

    const toggle = async () => {
        if (!entityId || busy || loading) return;
        setBusy(true);
        try {
            if (membership !== 'none') await api.delete('/creator-studio/entity/' + encodeURIComponent(entityId) + '/membership');
            else await api.post('/creator-studio/entity/' + encodeURIComponent(entityId) + '/join');
            await refresh();
            window.dispatchEvent(new CustomEvent('femo:creator-entity-membership', { detail: { entityId } }));
        } catch (error: any) {
            console.error('Could not update creator-space membership', error);
            window.alert(error?.response?.data?.message || 'Could not update membership. Please try again.');
        } finally { setBusy(false); }
    };

    if (!entityId || !currentUserId || currentUserId === ownerId) return null;
    const buttonSize = size === 'sm' ? 'px-3 py-1.5 text-xs gap-1' : 'px-4 py-2 text-sm gap-1.5';
    const buttonLabel = membership === 'pending' ? 'Requested' : membership === 'active' ? activeLabel : label;
    const buttonClass = membership === 'active' || membership === 'pending'
        ? 'border-blue-500 text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-900/20'
        : 'border-gray-300 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:border-blue-500 hover:text-blue-500';
    return (
        <button type="button" onClick={() => void toggle()} disabled={loading || busy} aria-pressed={membership === 'active'}
            aria-label={buttonLabel}
            className={'inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-xl border-2 font-bold transition-all disabled:opacity-50 ' + buttonSize + ' ' + buttonClass}>
            {loading || busy
                ? <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current/30 border-t-current" />
                : <>{membership === 'active' ? <UserCheck size={16} /> : <UserPlus size={16} />}<span>{buttonLabel}</span></>}
        </button>
    );
};

// ─── Image Lightbox ─────────────────────────────────────────────────────────
const ImageLightbox: React.FC<{
    images: string[];
    startIndex: number;
    onClose: () => void;
}> = ({ images, startIndex, onClose }) => {
    const [current, setCurrent] = useState(startIndex);

    const prev = () => setCurrent(i => (i - 1 + images.length) % images.length);
    const next = () => setCurrent(i => (i + 1) % images.length);

    useEffect(() => {
        const handleKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
            if (e.key === 'ArrowLeft') prev();
            if (e.key === 'ArrowRight') next();
        };
        document.addEventListener('keydown', handleKey);
        document.body.style.overflow = 'hidden';
        return () => {
            document.removeEventListener('keydown', handleKey);
            document.body.style.overflow = '';
        };
    }, []);

    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[9999] bg-black/95 backdrop-blur-xl flex items-center justify-center"
            onClick={onClose}
        >
            {/* Close */}
            <button
                className="absolute top-4 right-4 p-2 bg-white/10 hover:bg-white/20 text-white rounded-full transition-all z-10"
                onClick={onClose}
            >
                <X size={24} />
            </button>

            {/* Counter */}
            {images.length > 1 && (
                <div className="absolute top-4 left-1/2 -translate-x-1/2 px-3 py-1 bg-black/50 text-white text-xs font-bold rounded-full">
                    {current + 1} / {images.length}
                </div>
            )}

            {/* Image */}
            <motion.img
                key={current}
                initial={{ scale: 0.92, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', damping: 25 }}
                src={images[current]}
                alt="Full screen"
                className="max-w-[90vw] max-h-[90vh] object-contain rounded-xl shadow-2xl select-none"
                onClick={e => e.stopPropagation()}
                draggable={false}
            />

            {/* Prev / Next */}
            {images.length > 1 && (
                <>
                    <button
                        className="absolute left-4 p-3 bg-white/10 hover:bg-white/25 text-white rounded-full transition-all"
                        onClick={e => { e.stopPropagation(); prev(); }}
                    >
                        <ChevronLeft size={24} />
                    </button>
                    <button
                        className="absolute right-4 p-3 bg-white/10 hover:bg-white/25 text-white rounded-full transition-all"
                        onClick={e => { e.stopPropagation(); next(); }}
                    >
                        <ChevronRight size={24} />
                    </button>
                </>
            )}
        </motion.div>
    );
};

// ─── Share Menu ──────────────────────────────────────────────────────────────
const ShareMenu: React.FC<{
    postId: string;
    content: string;
    onClose: () => void;
    anchorRef: React.RefObject<HTMLButtonElement | null>;
}> = ({ postId, content, onClose, anchorRef }) => {
    const [copied, setCopied] = useState(false);
    const menuRef = useRef<HTMLDivElement>(null);
    const shareUrl = `${window.location.origin}/post/${postId}`;
    const shareText = content ? content.slice(0, 80) + (content.length > 80 ? '…' : '') : 'Check this out on Femo Space!';

    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (
                menuRef.current && !menuRef.current.contains(e.target as Node) &&
                anchorRef.current && !anchorRef.current.contains(e.target as Node)
            ) {
                onClose();
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const copyLink = async () => {
        try {
            await navigator.clipboard.writeText(shareUrl);
            setCopied(true);
            setTimeout(() => { setCopied(false); onClose(); }, 1500);
        } catch {
            // fallback
            const el = document.createElement('input');
            el.value = shareUrl;
            document.body.appendChild(el);
            el.select();
            document.execCommand('copy');
            document.body.removeChild(el);
            setCopied(true);
            setTimeout(() => { setCopied(false); onClose(); }, 1500);
        }
    };

    const shareVia = (platform: 'facebook' | 'twitter' | 'whatsapp' | 'native') => {
        const encodedUrl = encodeURIComponent(shareUrl);
        const encodedText = encodeURIComponent(shareText);
        const urls: Record<string, string> = {
            facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`,
            twitter: `https://twitter.com/intent/tweet?url=${encodedUrl}&text=${encodedText}`,
            whatsapp: `https://wa.me/?text=${encodedText}%20${encodedUrl}`,
        };
        if (platform === 'native' && typeof navigator.share === 'function') {
            navigator.share({ title: 'Femo Space', text: shareText, url: shareUrl }).catch(() => {});
            onClose();
            return;
        }
        if (urls[platform]) {
            api.post(`/posts/${postId}/share`).catch(() => {});
            window.open(urls[platform], '_blank', 'width=600,height=400');
            onClose();
        }
    };

    const shareOptions = [
        ...(typeof navigator.share === 'function' ? [{ id: 'native', label: 'Share…', icon: <Share2 size={18} />, color: 'text-blue-400', bg: 'bg-blue-500/10 hover:bg-blue-500/20' }] : []),
        { id: 'facebook', label: 'Facebook', icon: <Facebook size={18} />, color: 'text-blue-600', bg: 'bg-blue-600/10 hover:bg-blue-600/20' },
        { id: 'twitter', label: 'X (Twitter)', icon: <Twitter size={18} />, color: 'text-sky-400', bg: 'bg-sky-400/10 hover:bg-sky-400/20' },
        { id: 'whatsapp', label: 'WhatsApp', icon: (
            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
        ), color: 'text-green-500', bg: 'bg-green-500/10 hover:bg-green-500/20' },
    ];

    return (
        <motion.div
            ref={menuRef}
            initial={{ opacity: 0, scale: 0.92, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 8 }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            className="absolute bottom-full left-0 mb-2 w-64 bg-white dark:bg-[#1e293b] rounded-2xl shadow-2xl border border-gray-100 dark:border-gray-700 overflow-hidden z-50 p-2"
        >
            <p className="text-[10px] font-black uppercase tracking-widest text-gray-400 px-2 pb-1">Share this post</p>
            <div className="space-y-1">
                {shareOptions.map(opt => (
                    <button
                        key={opt.id}
                        onClick={() => shareVia(opt.id as any)}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all text-left ${opt.bg} ${opt.color}`}
                    >
                        <span className={opt.color}>{opt.icon}</span>
                        <span className="text-sm font-bold text-gray-800 dark:text-gray-200">{opt.label}</span>
                    </button>
                ))}
                {/* Copy Link */}
                <button
                    onClick={copyLink}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all text-left bg-gray-50 hover:bg-gray-100 dark:bg-white/5 dark:hover:bg-white/10"
                >
                    <span className="text-gray-500">{copied ? <Check size={18} className="text-green-500" /> : <Link2 size={18} />}</span>
                    <span className={`text-sm font-bold ${copied ? 'text-green-500' : 'text-gray-800 dark:text-gray-200'}`}>
                        {copied ? 'Link Copied!' : 'Copy Link'}
                    </span>
                </button>
            </div>
        </motion.div>
    );
};

// One qualified feed playback view per video per browser page session.
const recordedFeedVideoViews = new Set<string>();

// ─── Video Player (inline, click to play/pause) ──────────────────────────────
const InlineVideo: React.FC<{ src: string; videoId?: string; postId?: string; onOpen?: () => void }> = ({ src, videoId, postId, onOpen }) => {
    const videoRef = useRef<HTMLVideoElement>(null);
    const [playing, setPlaying] = useState(false);
    const [visible, setVisible] = useState(false);
    const [muted, setMuted] = useState(true);
    const [videoFailed, setVideoFailed] = useState(false);
    const viewTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        const el = videoRef.current;
        if (!el) return;
        const tryAutoplay = () => {
            if (!visible || !el.isConnected || el.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
            el.muted = true;
            void el.play().catch(() => setPlaying(false));
        };
        const onLoaded = () => tryAutoplay();
        const onError = () => setVideoFailed(true);
        el.addEventListener('loadeddata', onLoaded);
        el.addEventListener('canplay', onLoaded);
        el.addEventListener('error', onError);
        const observer = new IntersectionObserver(entries => {
            const entry = entries[0];
            const nowVisible = Boolean(entry?.isIntersecting && entry.intersectionRatio >= 0.5);
            setVisible(nowVisible);
            if (nowVisible) tryAutoplay();
            else { el.pause(); setPlaying(false); }
        }, { threshold: [0, 0.35, 0.5, 0.6, 1] });
        observer.observe(el);
        return () => {
            observer.disconnect();
            el.removeEventListener('loadeddata', onLoaded);
            el.removeEventListener('canplay', onLoaded);
            el.removeEventListener('error', onError);
        };
    }, [src, visible]);

    useEffect(() => {
        const trackingId = videoId || (postId ? 'post:' + postId : '');
        if (!trackingId || !playing || !visible || recordedFeedVideoViews.has(trackingId)) {
            if (viewTimer.current) clearTimeout(viewTimer.current);
            viewTimer.current = null;
            return;
        }
        viewTimer.current = setTimeout(async () => {
            viewTimer.current = null;
            if (recordedFeedVideoViews.has(trackingId)) return;
            try {
                if (videoId) await api.post('/videos/' + encodeURIComponent(videoId) + '/view');
                else await api.post('/videos/post/' + encodeURIComponent(postId || '') + '/view');
                recordedFeedVideoViews.add(trackingId);
                window.dispatchEvent(new CustomEvent('femo:video-view-recorded', { detail: { videoId: videoId || postId } }));
            } catch (error) {
                console.error('Feed video view tracking failed:', error);
            }
        }, 2000);
        return () => {
            if (viewTimer.current) clearTimeout(viewTimer.current);
            viewTimer.current = null;
        };
    }, [videoId, postId, playing, visible]);

    const toggle = (e: React.MouseEvent) => {
        e.stopPropagation();
        if (!videoRef.current) return;
        if (playing) {
            videoRef.current.pause();
            setPlaying(false);
        } else {
            videoRef.current.play();
            setPlaying(true);
        }
    };

    const toggleMute = (e: React.MouseEvent) => {
        e.stopPropagation();
        if (!videoRef.current) return;
        videoRef.current.muted = !muted;
        setMuted(!muted);
    };

    return (
        <div className="relative aspect-video group cursor-pointer" onClick={onOpen}>
            <video
                ref={videoRef}
                key={src}
                src={src}
                className="w-full h-full object-cover"
                muted={muted}
                autoPlay
                preload="auto"
                loop
                playsInline
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
            />
            {videoFailed && (
                <div className="absolute inset-0 flex items-center justify-center bg-gray-900 text-white text-sm">
                    This video could not be loaded. Please try again.
                </div>
            )}
            {/* Play/Pause overlay */}
            <AnimatePresence>
                {!playing && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="absolute inset-0 flex items-center justify-center bg-black/25"
                    >
                        <div className="w-14 h-14 rounded-full bg-white/20 backdrop-blur-md flex items-center justify-center border border-white/30">
                            <Play size={24} className="text-white fill-white ml-1" />
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
            {/* Controls */}
            <div className="absolute bottom-3 right-3 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                <button
                    onClick={toggleMute}
                    className="p-2 bg-black/60 text-white rounded-lg backdrop-blur-md hover:bg-black/80 transition-all"
                >
                    {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
                </button>
            </div>
        </div>
    );
};

// ─── Main PostCard ────────────────────────────────────────────────────────────
const recordedTextPostViews = new Set<string>();

export const PostCard: React.FC<PostCardProps> = ({ post, onUpdate }) => {
    const { user: currentUser } = useAuth();
    const navigate = useNavigate();
    const [isLiked, setIsLiked] = useState(Boolean(post.isLiked || post.viewerReaction === 'like'));
    const [likesCount, setLikesCount] = useState(post.stats?.likes || 0);
    useEffect(() => { setIsLiked(Boolean(post.isLiked || post.viewerReaction === 'like')); setLikesCount(post.stats?.likes || 0); }, [post._id, post.isLiked, post.viewerReaction, post.stats?.likes]);
    const [isCommenting, setIsCommenting] = useState(false);
    const [comment, setComment] = useState('');
    const [comments, setComments] = useState<any[]>([]);
    const [commentsLoading, setCommentsLoading] = useState(false);
    const [isSaved, setIsSaved] = useState(Boolean(post.isSaved));
    useEffect(() => { setIsSaved(Boolean(post.isSaved)); }, [post._id, post.isSaved]);
    const [userVoteOption, setUserVoteOption] = useState<number | null>(null);
    const [showShareMenu, setShowShareMenu] = useState(false);
    const [showOwnerMenu, setShowOwnerMenu] = useState(false);
    const [lightboxImages, setLightboxImages] = useState<string[] | null>(null);
    const [lightboxStart, setLightboxStart] = useState(0);
    const shareButtonRef = useRef<HTMLButtonElement>(null);
    const postViewRef = useRef<HTMLElement | null>(null);

    useEffect(() => {
        const postId = String(post?._id || '');
        const media = Array.isArray(post?.media) ? post.media : [];
        const hasVideo = ['video', 'reel'].includes(String(post?.type || '').toLowerCase()) ||
            media.some((item:any) => String(item?.type || item?.mediaType || '').toLowerCase().startsWith('video'));
        if (!postId || hasVideo || recordedTextPostViews.has(postId) || typeof IntersectionObserver === 'undefined') return;
        const element = postViewRef.current;
        if (!element) return;
        let timer: ReturnType<typeof setTimeout> | null = null;
        const observer = new IntersectionObserver((entries) => {
            const visible = entries.some(entry => entry.isIntersecting && entry.intersectionRatio >= 0.5);
            if (visible && !timer && !recordedTextPostViews.has(postId)) {
                timer = setTimeout(async () => {
                    timer = null;
                    if (recordedTextPostViews.has(postId)) return;
                    try {
                        await api.post('/posts/' + encodeURIComponent(postId) + '/view');
                        recordedTextPostViews.add(postId);
                        window.dispatchEvent(new CustomEvent('femo:post-view-recorded', { detail: { postId } }));
                    } catch (error) {
                        console.error('Failed to record post view', error);
                    }
                }, 1000);
            } else if (!visible && timer) {
                clearTimeout(timer);
                timer = null;
            }
        }, { threshold: [0.5] });
        observer.observe(element);
        return () => {
            observer.disconnect();
            if (timer) clearTimeout(timer);
        };
    }, [post?._id, post?.type, post?.media]);

    const handleLike = async () => {
        try {
            const { data } = await api.post(`/posts/${post._id}/react`, { type: 'like' });
            if (data.removed) {
                setIsLiked(false);
                setLikesCount((prev: number) => Math.max(0, prev - 1));
            } else if (data.updated) {
                setIsLiked(true);
            } else {
                setIsLiked(true);
                setLikesCount((prev: number) => prev + 1);
            }
        } catch (err) {
            console.error('Failed to react to post', err);
        }
    };

    const handleSave = async () => {
        try {
            const { data } = await api.post(`/posts/${post._id}/save`);
            setIsSaved(Boolean(data.saved));
        } catch (err) {
            console.error('Failed to save post', err);
        }
    };

    const handleHidePost = () => {
        const ownerId = String(post.ownerId?._id || post.ownerId || currentUser?.id || 'unknown');
        const key = `femo:hidden-posts:${ownerId}`;
        const hidden: string[] = JSON.parse(localStorage.getItem(key) || '[]');
        if (!hidden.includes(String(post._id))) localStorage.setItem(key, JSON.stringify([...hidden, String(post._id)]));
        setShowOwnerMenu(false);
        onUpdate?.();
    };

    const handleDeletePost = async () => {
        if (!window.confirm('Delete this post permanently? This cannot be undone.')) return;
        try {
            await api.delete(`/posts/${post._id}`);
            setShowOwnerMenu(false);
            onUpdate?.();
        } catch (error) {
            console.error('Failed to delete post', error);
            alert('Could not delete this post. Please try again.');
        }
    };

    const handleReport = async () => {
        const reason = window.prompt('Please specify the reason for reporting this post:');
        if (reason) {
            try {
                await api.post(`/posts/${post._id}/report`, { reason });
                alert('Thank you. Our safety team will review this post.');
            } catch (err) {
                console.error('Failed to report post', err);
            }
        }
    };

    const handlePollVote = async (optionIndex: number) => {
        try {
            await api.post(`/posts/${post._id}/vote`, { optionIndex });
            setUserVoteOption(optionIndex);
            if (onUpdate) onUpdate();
        } catch (err) {
            console.error('Failed to vote on poll', err);
            alert('Failed to vote. You may have already voted on this poll.');
        }
    };

    const loadComments = async () => {
        setCommentsLoading(true);
        try {
            const { data } = await api.get(`/posts/${post._id}/comments`);
            setComments(Array.isArray(data) ? data : data?.data || []);
        } catch (err) {
            console.error('Failed to load comments', err);
            setComments([]);
        } finally {
            setCommentsLoading(false);
        }
    };

    useEffect(() => {
        if (isCommenting) loadComments();
    }, [isCommenting, post._id]);

    const handleComment = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!comment.trim()) return;
        try {
            await api.post(`/posts/${post._id}/comment`, { content: comment });
            setComment('');
            await loadComments();
            if (onUpdate) onUpdate();
        } catch (err) {
            console.error('Failed to add comment', err);
        }
    };

    const openLightbox = (images: string[], index: number) => {
        setLightboxImages(images);
        setLightboxStart(index);
    };

    const renderOwnerInfo = () => {
        const owner = post.ownerId;
        const creator = post.creatorEntity;
        const creatorPost = Boolean(creator && ['page','group','channel'].includes(creator.type));
        const avatar = creatorPost ? (creator.avatarUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${creator.slug || creator.id}`) : (owner?.profile?.avatarUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${owner?.username}`);
        const name = creatorPost ? creator.name : (owner?.profile ? `${owner.profile.firstName} ${owner.profile.lastName}` : owner?.username || 'Femo User');
        const creatorOwner = creator?.ownerId && typeof creator.ownerId === 'object' ? creator.ownerId : creator?.owner;
        const ownerLink = creatorPost ? `/creator/entity/${creator.id}` : `/profile/${owner?.username}`;
        const isOwner = Boolean(currentUser && (creatorPost ? String((currentUser as any).id || (currentUser as any)._id) === String(owner?._id || creator.id) : (currentUser.username === owner?.username || String((currentUser as any).id || (currentUser as any)._id) === String(owner?._id))));

        return (
            <div className="flex items-center justify-between w-full">
                <div className="flex items-center gap-3">
                    <Link to={ownerLink} className="relative group cursor-pointer">
                        <img src={avatar} alt={name} className="w-10 h-10 rounded-full border border-gray-100 dark:border-gray-700 object-cover" />
                        <div className="absolute inset-0 rounded-full border-2 border-transparent group-hover:border-blue-500/50 transition-all" />
                    </Link>
                    <div className="flex-1">
                        <div className="flex items-center gap-1.5">
                            <Link to={ownerLink} className="font-bold text-gray-900 dark:text-white hover:underline decoration-blue-500/50 underline-offset-2">
                                {name}
                            </Link>
                            {(hasActiveVipBadge(owner) || hasActiveVipBadge(creator) || hasActiveVipBadge(creatorOwner)) && <UserBadge type="vip" size={16} />}
                            {(hasCreatorBadge(owner) || hasCreatorBadge(creator) || hasCreatorBadge(creatorOwner) || creator?.ownerIsCreatorCertified) && <UserBadge type="creator" size={16} />}
                            {(owner?.verified || creatorOwner?.verified) && <CheckCircle size={14} className="text-blue-500 fill-blue-500 text-white" />}
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] text-gray-500 font-medium">
                            <span>{formatDistanceToNow(new Date(post.createdAt))} ago</span>
                            <span>•</span>
                            {post.visibility === 'public' ? <Globe size={12} /> : post.visibility === 'friends' ? <Users size={12} /> : <Lock size={12} />}
                        </div>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    {isOwner && (
                        <div className="relative">
                            <button type="button" aria-label="Post options" onClick={() => setShowOwnerMenu(value => !value)} className="p-2 rounded-full text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"><MoreVertical size={19} /></button>
                            <AnimatePresence>
                                {showOwnerMenu && <motion.div initial={{opacity:0, y:6}} animate={{opacity:1, y:0}} exit={{opacity:0, y:6}} className="absolute right-0 top-full mt-1 w-44 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-[#1e293b] shadow-xl z-50 p-1">
                                    <button type="button" onClick={handleHidePost} className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800"><EyeOff size={16}/> Hide post</button>
                                    <button type="button" onClick={handleDeletePost} className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10"><Trash2 size={16}/> Delete post</button>
                                </motion.div>}
                            </AnimatePresence>
                        </div>
                    )}
                    {!isOwner && currentUser && (
                        creatorPost
                            ? <CreatorEntityActionButton entity={creator} currentUserId={String((currentUser as any).id || (currentUser as any)._id || '')} />
                            : <FollowButton userId={owner?._id} size="sm" variant="outline" />
                    )}
                    <button
                        onClick={handleReport}
                        className="p-1 px-2 text-[10px] font-bold text-gray-300 hover:text-red-400 transition-colors uppercase tracking-tighter"
                    >
                        Report
                    </button>
                </div>
            </div>
        );
    };

    const renderMedia = () => {
        // Support current, legacy and nested upload shapes returned by the API.
        const source = Array.isArray(post?.media) ? post.media
            : post?.media ? [post.media]
                : Array.isArray(post?.attachments) ? post.attachments
                    : Array.isArray(post?.files) ? post.files : [];
        const candidates = [...source];
        const postLevelUrl = post?.videoUrl || post?.mediaUrl || post?.imageUrl || post?.url || post?.attachmentUrl;
        if (postLevelUrl) candidates.push({ url: postLevelUrl, type: post?.type || post?.mediaType || '' });
        if (post?.thumbnailUrl && !candidates.length) candidates.push({ url: post.thumbnailUrl, type: 'image' });

        const normalizedMedia = candidates.map((item: any) => {
            const nested = item?.media || item?.file || item?.asset || item;
            const mediaItem = typeof nested === 'string' ? { url: nested } : (nested || {});
            const rawUrl = mediaItem.url || mediaItem.src || mediaItem.fileUrl || mediaItem.mediaUrl || mediaItem.location || mediaItem.path || item?.url || item?.src || item?.fileUrl || item?.mediaUrl || item?.attachmentUrl || '';
            const rawType = String(mediaItem.type || mediaItem.mediaType || mediaItem.mimetype || mediaItem.mimeType || item?.type || item?.mediaType || item?.mimeType || post?.mediaType || '').toLowerCase();
            const apiBase = API_BASE_URL.replace(/\/$/, '');
            const url = typeof rawUrl === 'string' && rawUrl
                ? rawUrl.startsWith('/') ? apiBase + rawUrl
                    : /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//i.test(rawUrl) ? apiBase + rawUrl.replace(/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i, '')
                        : rawUrl
                : '';
            const inferred = rawType.startsWith('image/') || ['image', 'photo', 'picture'].includes(rawType) ? 'image'
                : rawType.startsWith('video/') || ['video', 'reel'].includes(rawType) ? 'video'
                    : /\.(jpe?g|png|gif|webp|avif)(\?|$)/i.test(url) ? 'image'
                        : /\.(mp4|webm|mov|m4v|mkv|ogv|3gp)(\?|$)/i.test(url) ? 'video'
                            : ['video', 'reel'].includes(String(post?.type || '').toLowerCase()) ? 'video' : rawType;
            return { ...((typeof item === 'object' && item) || {}), ...mediaItem, url, type: inferred };
        }).filter((item: any) => Boolean(item.url));

        const imageMedia = normalizedMedia.filter((m: any) => m.type === 'image');
        const videoMedia = normalizedMedia.filter((m: any) => m.type === 'video');
        const liveMedia = videoMedia.filter((m: any) => m.metadata?.liveStreamId || m.liveStreamId);
        const regularVideoMedia = videoMedia.filter((m: any) => !m.metadata?.liveStreamId && !m.liveStreamId);
        const imageUrls = imageMedia.map((m: any) => m.url);

        if (!normalizedMedia.length) return null;
        return (
            <div className="mt-3 rounded-2xl overflow-hidden border border-gray-100 dark:border-gray-800 bg-gray-50 dark:bg-black/20">
                {liveMedia.map((m: any, i: number) => (
                    <LiveStreamPlayer key={'live-' + i} streamId={m.metadata?.liveStreamId || m.liveStreamId} title={post.content || 'Live Stream'} />
                ))}
                {regularVideoMedia.map((m: any, i: number) => (
                    <InlineVideo key={'v-' + i} src={m.url} videoId={m.videoId || m.metadata?.videoId} postId={post._id}
                        onOpen={() => navigate('/videos?video=' + encodeURIComponent(m.videoId || m.metadata?.videoId || '') + '&tab=' + (String(post?.type).toLowerCase() === 'reel' ? 'reels' : 'videos'))} />
                ))}
                {imageUrls.length > 0 && (
                    <div className={`grid gap-0.5 ${imageUrls.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>
                        {imageUrls.slice(0, 4).map((url: string, i: number) => {
                            const isLast = i === 3 && imageUrls.length > 4;
                            return (
                                <div key={i} className="relative group cursor-zoom-in overflow-hidden"
                                    style={{ aspectRatio: imageUrls.length === 1 ? 'auto' : '1 / 1' }}
                                    onClick={() => openLightbox(imageUrls, i)}>
                                    <img src={url} alt="Post content"
                                        className={`w-full h-full ${imageUrls.length === 1 ? 'max-h-[600px] object-contain' : 'object-cover'} transition-transform duration-300 group-hover:scale-105`} />
                                    <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-all flex items-center justify-center">
                                        <ZoomIn size={24} className="text-white opacity-0 group-hover:opacity-100 transition-opacity drop-shadow-lg" />
                                    </div>
                                    {isLast && <div className="absolute inset-0 bg-black/60 flex items-center justify-center"><span className="text-white text-2xl font-black">+{imageUrls.length - 4}</span></div>}
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        );
    };

    const totalPollVotes = post.poll?.options?.reduce((sum: number, opt: any) => sum + (opt.votes || 0), 0) || 0;

    return (
        <>
            <motion.article
                ref={postViewRef as any}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-white dark:bg-[#1e293b] rounded-2xl shadow-sm border border-gray-100 dark:border-gray-800 overflow-hidden"
            >
                {/* Header */}
                <div className="p-4 flex items-center justify-between">
                    {renderOwnerInfo()}
                </div>

                {/* Content */}
                <div className="px-4 pb-1">
                    {post.content && (
                        <p className="text-[15px] leading-relaxed text-gray-800 dark:text-gray-200 whitespace-pre-wrap">
                            {post.content}
                        </p>
                    )}

                    {post.hashtags?.length > 0 && (
                        <div className="flex flex-wrap gap-2 mt-2">
                            {post.hashtags.map((tag: string) => (
                                <span key={tag} className="text-blue-500 hover:underline cursor-pointer font-medium text-sm">
                                    #{tag}
                                </span>
                            ))}
                        </div>
                    )}
                </div>

                {/* Media */}
                {renderMedia()}

                {/* Poll Display */}
                {post.type === 'poll' && post.poll?.options && post.poll.options.length > 0 && (
                    <div className="p-4 space-y-2">
                        <div className="space-y-3">
                            {post.poll.options.map((opt: any, i: number) => {
                                const percentage = totalPollVotes > 0 ? (opt.votes / totalPollVotes) * 100 : 0;
                                const hasVoted = userVoteOption === i;

                                return (
                                    <motion.button
                                        key={i}
                                        onClick={() => handlePollVote(i)}
                                        whileHover={{ scale: 1.02 }}
                                        whileTap={{ scale: 0.98 }}
                                        className="w-full p-3 rounded-xl border border-gray-100 dark:border-gray-700 hover:border-blue-500/50 transition-all relative overflow-hidden group text-left"
                                    >
                                        <div className="relative z-10 flex justify-between items-center">
                                            <span className={`font-semibold ${hasVoted ? 'text-blue-600 dark:text-blue-400' : 'text-gray-700 dark:text-gray-300'}`}>
                                                {opt.text}
                                            </span>
                                            <span className={`text-xs font-bold ${hasVoted ? 'text-blue-600 dark:text-blue-400' : 'text-gray-500'}`}>
                                                {Math.round(percentage)}% ({opt.votes} votes)
                                            </span>
                                        </div>
                                        <motion.div
                                            initial={{ width: '0%' }}
                                            animate={{ width: `${percentage}%` }}
                                            transition={{ duration: 0.5 }}
                                            className={`absolute inset-y-0 left-0 rounded-lg ${hasVoted ? 'bg-blue-500/20' : 'bg-blue-500/10'} group-hover:bg-blue-500/20`}
                                        />
                                    </motion.button>
                                );
                            })}
                        </div>
                        <div className="flex justify-between items-center text-[10px] text-gray-500 uppercase font-bold tracking-wider pt-2 border-t border-gray-100 dark:border-gray-800">
                            <span>Total: {totalPollVotes} votes</span>
                            <span>{post.poll?.expiresAt ? `Ends ${formatDistanceToNow(new Date(post.poll.expiresAt))}` : 'Active'}</span>
                        </div>
                    </div>
                )}

                {/* Stats Summary */}
                <div className="px-4 py-2 flex items-center justify-between border-b border-gray-50 dark:border-gray-800">
                    <div className="flex items-center -space-x-1">
                        <div className="w-5 h-5 rounded-full bg-blue-500 flex items-center justify-center border-2 border-white dark:border-gray-900">
                            <Heart size={10} className="text-white fill-white" />
                        </div>
                        <span className="ml-2 text-xs text-gray-500 font-medium">
                            {likesCount > 0 ? `${likesCount} likes` : 'Be the first to like'}
                        </span>
                    </div>
                    <div className="flex gap-3 text-xs text-gray-500 font-medium">
                        <span>{post.stats?.comments || 0} comments</span>
                        <span>{post.stats?.shares || 0} shares</span>
                    </div>
                </div>

                {/* Actions */}
                <div className="px-2 py-1 flex items-center justify-between">
                    <div className="flex items-center gap-1">
                        <button
                            onClick={handleLike}
                            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl transition-all ${isLiked ? 'text-red-500 bg-red-50 dark:bg-red-500/10' : 'text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800'}`}
                        >
                            <Heart size={20} className={isLiked ? 'fill-current scale-110' : ''} />
                            <span className="text-sm font-bold">Like</span>
                        </button>
                        <button
                            onClick={() => setIsCommenting(!isCommenting)}
                            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 transition-all font-bold"
                        >
                            <MessageCircle size={20} />
                            <span className="text-sm">Comment</span>
                        </button>

                        {/* Share Button with dropdown */}
                        <div className="relative">
                            <button
                                ref={shareButtonRef}
                                onClick={() => setShowShareMenu(v => !v)}
                                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl transition-all font-bold ${showShareMenu ? 'text-blue-500 bg-blue-50 dark:bg-blue-500/10' : 'text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800'}`}
                            >
                                <Share2 size={20} />
                                <span className="text-sm">Share</span>
                            </button>
                            <AnimatePresence>
                                {showShareMenu && (
                                    <ShareMenu
                                        postId={post._id}
                                        content={post.content || ''}
                                        onClose={() => setShowShareMenu(false)}
                                        anchorRef={shareButtonRef}
                                    />
                                )}
                            </AnimatePresence>
                        </div>
                    </div>
                    <button
                        onClick={handleSave}
                        className={`p-2 rounded-xl transition-all ${isSaved ? 'text-blue-500 bg-blue-50 dark:bg-blue-500/10' : 'text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800'}`}
                    >
                        <Bookmark size={20} className={isSaved ? 'fill-current' : ''} />
                    </button>
                </div>

                {/* Comment Section */}
                <AnimatePresence>
                    {isCommenting && (
                        <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            className="px-4 pb-4 overflow-hidden"
                        >
                            <form onSubmit={handleComment} className="flex gap-2 mt-2">
                                <img src={currentUser?.avatarUrl} className="w-8 h-8 rounded-full" alt="Me" />
                                <div className="flex-1 relative">
                                    <input
                                        type="text"
                                        placeholder="Add a comment..."
                                        className="w-full bg-gray-50 dark:bg-black/20 border-none rounded-xl py-2 px-4 text-sm dark:text-white placeholder-gray-500 focus:ring-1 focus:ring-blue-500"
                                        value={comment}
                                        onChange={(e) => setComment(e.target.value)}
                                    />
                                    <button type="submit" className="absolute right-2 top-1.5 text-blue-500 hover:text-blue-600 font-bold p-1">
                                        <Send size={16} />
                                    </button>
                                </div>
                            </form>
                            <div className="mt-4 space-y-3">
                                {commentsLoading ? (
                                    <p className="text-xs text-gray-500">Loading comments…</p>
                                ) : comments.length === 0 ? (
                                    <p className="text-xs text-gray-500">No comments yet.</p>
                                ) : comments.map((item: any) => {
                                    const author = item.userId || {};
                                    const authorName = [author.profile?.firstName, author.profile?.lastName].filter(Boolean).join(' ') || author.username || 'Femo User';
                                    return (
                                        <div key={item._id} className="flex items-start gap-2">
                                            <img src={author.profile?.avatarUrl || author.avatarUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${author.username || item.userId?._id}`} className="w-8 h-8 rounded-full object-cover" alt={authorName} />
                                            <div className="min-w-0 flex-1 rounded-xl bg-gray-50 dark:bg-black/20 px-3 py-2">
                                                <p className="text-xs font-bold text-gray-800 dark:text-gray-200">{authorName}</p>
                                                <p className="text-sm text-gray-700 dark:text-gray-300 whitespace-pre-wrap break-words">{item.content}</p>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>
            </motion.article>

            {/* Image Lightbox Portal */}
            <AnimatePresence>
                {lightboxImages && (
                    <ImageLightbox
                        images={lightboxImages}
                        startIndex={lightboxStart}
                        onClose={() => setLightboxImages(null)}
                    />
                )}
            </AnimatePresence>
        </>
    );
};

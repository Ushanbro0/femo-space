import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import styles from './Profile.module.css';
import { useAuth } from '../contexts/AuthContext';
import { useSocket } from '../contexts/SocketContext';
import { profileService } from '../services/profile.service';
import { motion, AnimatePresence } from 'framer-motion';
import api from '../lib/api';
import { API_BASE_URL } from '../config';
import { PostCard } from '../components/posts/PostCard';
import { FollowButton } from '../components/FollowButton';
import { PostComposer } from '../components/posts/PostComposer';
import {
    Calendar, CheckCircle, Edit3, Globe, Image, Info, MapPin,
    MessageCircle, MoreHorizontal, Share2, Video, Bookmark,
    PenTool, Zap, Award, ShieldCheck, Mail
} from 'lucide-react';
import { UserBadge } from '../components/common/UserBadge';

export const Profile: React.FC = () => {
    const { username: urlUsername } = useParams<{ username: string }>();
    const navigate = useNavigate();
    const { user: currentUser } = useAuth();
    const { onlineUserIds, lastSeenByUser } = useSocket();
    const [presenceNow, setPresenceNow] = useState(Date.now());
    useEffect(() => { const timer = window.setInterval(() => setPresenceNow(Date.now()), 30000); return () => window.clearInterval(timer); }, []);
    const [activeTab, setActiveTab] = useState('posts');
    const [profile, setProfile] = useState<any>(null);
    const [posts, setPosts] = useState<any[]>([]);
    const [profileVideos, setProfileVideos] = useState<any[]>([]);
    const [savedPosts, setSavedPosts] = useState<any[]>([]);
    const [savedVideos, setSavedVideos] = useState<any[]>([]);
    const [savedLoading, setSavedLoading] = useState(false);
    const [savedError, setSavedError] = useState<string | null>(null);
    const [stories, setStories] = useState<any[]>([]);
    const [followStats, setFollowStats] = useState({ followersCount: 0, followingCount: 0 });

    const loadFollowStats = async (userId: string) => {
        try {
            const response = await api.get(`/follows/${userId}/follow-stats`);
            const payload = response.data?.data?.data ?? response.data?.data ?? response.data?.stats ?? response.data;
            setFollowStats({
                followersCount: Number(payload?.followersCount ?? 0),
                followingCount: Number(payload?.followingCount ?? 0),
            });
        } catch (err) {
            console.error('Failed to load follow stats:', err);
            setFollowStats({ followersCount: 0, followingCount: 0 });
        }
    };
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [uploadingAvatar, setUploadingAvatar] = useState(false);
    const [uploadingCover, setUploadingCover] = useState(false);
    const avatarInputRef = React.useRef<HTMLInputElement>(null);
    const coverInputRef = React.useRef<HTMLInputElement>(null);

    const [showPostComposer, setShowPostComposer] = useState(false);
    const [showProfileActions, setShowProfileActions] = useState(false); // To toggle composer if needed
    // Or simpler: just navigate to home with query param? No, better to have a button.
    // Actually, Profile page usually doesn't have a composer INLINE, but maybe a button.

    // Clean username - remove @ if present
    const cleanUsername = urlUsername?.replace(/^@/, '');
    const normalizedProfileKey = String(cleanUsername || '').replace(/^@/, '').trim().toLowerCase();
    const currentUserKeys = [
        (currentUser as any)?.username,
        (currentUser as any)?._id,
        (currentUser as any)?.id,
        (currentUser as any)?.userId,
        (currentUser as any)?.femoId,
    ].filter(Boolean).map((value: any) => String(value).replace(/^@/, '').trim().toLowerCase());
    const loadedProfileKeys = [
        profile?.username,
        profile?._id,
        profile?.id,
        profile?.userId,
        profile?.femoId,
    ].filter(Boolean).map((value: any) => String(value).replace(/^@/, '').trim().toLowerCase());
    const isOwnProfile = !cleanUsername
        || (Boolean(normalizedProfileKey) && currentUserKeys.includes(normalizedProfileKey))
        || (currentUserKeys.length > 0 && loadedProfileKeys.some((key: string) => currentUserKeys.includes(key)));

    const loadSavedItems = async () => {
        setSavedLoading(true);
        setSavedError(null);

        // API deployments have returned several envelope shapes over time.
        // Walk the complete response tree instead of assuming a single wrapper.
        const extractList = (input: any, preferredKeys: string[], depth = 0, seen = new Set<any>()): any[] => {
            if (depth > 12 || input == null || typeof input !== 'object' || seen.has(input)) return [];
            if (Array.isArray(input)) return input;
            seen.add(input);

            for (const key of preferredKeys) {
                const value = input[key];
                if (Array.isArray(value)) return value;
            }
            for (const value of Object.values(input)) {
                if (Array.isArray(value) && value.length > 0 && value.every(item => item && typeof item === 'object')) return value;
            }
            for (const value of Object.values(input)) {
                const nested = extractList(value, preferredKeys, depth + 1, seen);
                if (nested.length > 0) return nested;
            }
            return [];
        };

        const failures: string[] = [];
        const [postsResult, videosResult] = await Promise.allSettled([
            api.get('/posts/saved?page=1&limit=100'),
            api.get('/videos/saved'),
        ]);

        if (postsResult.status === 'fulfilled') {
            const rows = extractList(postsResult.value?.data, ['savedPosts', 'posts', 'items', 'results', 'records', 'docs']);
            setSavedPosts(rows);
            if (!Array.isArray(postsResult.value?.data) && rows.length === 0) {
                console.warn('Saved posts API returned an unrecognized/empty response:', postsResult.value?.data);
            }
        } else {
            console.error('Failed to load saved posts:', postsResult.reason);
            setSavedPosts([]);
            failures.push('Saved posts could not be loaded');
        }

        if (videosResult.status === 'fulfilled') {
            const rows = extractList(videosResult.value?.data, ['savedVideos', 'videos', 'items', 'results', 'records', 'docs']);
            setSavedVideos(rows);
            if (!Array.isArray(videosResult.value?.data) && rows.length === 0) {
                console.warn('Saved videos API returned an unrecognized/empty response:', videosResult.value?.data);
            }
        } else {
            console.error('Failed to load saved videos:', videosResult.reason);
            setSavedVideos([]);
            failures.push('Saved videos could not be loaded');
        }

        if (failures.length) setSavedError(failures.join(' and ') + '. Please refresh and try again.');
        setSavedLoading(false);
    };

    useEffect(() => {
        const fetchProfileData = async () => {
            setLoading(true);
            setError(null);
            try {
                // 1. Fetch Profile
                let profileData;
                if (isOwnProfile && currentUser) {
                    // Always hydrate the profile from the authenticated API so registration
                    // and Profile Setup values are not limited to stale AuthContext data.
                    try {
                        const response = await api.get('/users/me');
                        const payload = response.data?.data?.data ?? response.data?.data ?? response.data;
                        const savedUser = payload?.user ?? payload;
                        profileData = { ...currentUser, ...savedUser };
                    } catch (loadError) {
                        console.error('Could not refresh own profile from /users/me:', loadError);
                        profileData = currentUser;
                    }
                } else if (cleanUsername) {
                    profileData = await profileService.getProfile(cleanUsername);
                }

                if (!profileData) throw new Error('Profile not found');
                setProfile(profileData);

                // 2. Fetch Posts & Stories for this user
                // Use the profile username as the stable lookup key first. The auth
                // context can contain a public/Femo ID in `id`, while the API
                // accepts username, Femo ID, or MongoDB ObjectId.
                const ownerId = profileData._id || profileData.id || profileData.femoId;
                const statsLookupKey = profileData.username || profileData.femoId || ownerId;
                if (statsLookupKey) await loadFollowStats(String(statsLookupKey));
                try {
                    const { data: postsData } = await api.get(`/posts/by/user/${ownerId}`);
                    const hiddenIds = new Set<string>(JSON.parse(localStorage.getItem(`femo:hidden-posts:${String(ownerId)}`) || '[]'));
                    setPosts((Array.isArray(postsData) ? postsData : []).filter((post: any) => !hiddenIds.has(String(post._id))));
                } catch (err) {
                    console.error('Failed to fetch posts:', err);
                    setPosts([]);
                }

                // Load the owner's complete video library once, then split it into Reels and Videos
                // in this profile only. The main Videos tab is intentionally not changed.
                try {
                    const videosResponse = await api.get('/videos', { params: { creatorId: String(ownerId), page: 1, limit: 30 } });
                    const unwrapRows = (value: any, depth = 0): any[] => {
                        if (depth > 5 || value == null) return [];
                        if (Array.isArray(value)) return value;
                        if (Array.isArray(value.data)) return value.data;
                        if (Array.isArray(value.videos)) return value.videos;
                        if (Array.isArray(value.items)) return value.items;
                        if (Array.isArray(value.results)) return value.results;
                        if (value.data && typeof value.data === 'object') return unwrapRows(value.data, depth + 1);
                        if (value.result && typeof value.result === 'object') return unwrapRows(value.result, depth + 1);
                        return [];
                    };
                    const rows = unwrapRows(videosResponse?.data);
                    const ownerKey = String(ownerId || '');
                    const ownerVideos = rows.map((item: any) => {
                        const creator = item.creatorId?._id || item.creatorId || item.creator?._id || item.creator?.id || item.creatorId?.id;
                        const mediaUrl = item.videoUrl || item.url || item.mediaUrl || item.fileUrl || item.media?.url || item.media?.src || '';
                        const thumbnail = item.thumbnailUrl || item.thumbnail || '';
                        return {
                            ...item,
                            type: String(item.type || item.mediaType || (/\.(mp4|webm|mov|m4v)(\?|$)/i.test(mediaUrl) ? 'video' : '')).toLowerCase(),
                            videoUrl: typeof mediaUrl === 'string' ? resolveProfileVideoUrl(mediaUrl) : '',
                            thumbnailUrl: typeof thumbnail === 'string' ? resolveProfileVideoUrl(thumbnail) : '',
                            _creatorKey: String(creator || item.ownerId?._id || item.ownerId || ''),
                        };
                    }).filter((item: any) =>
                        (item._creatorKey === ownerKey || String(item.ownerId?._id || item.ownerId || '') === ownerKey)
                        && !item.isLive
                        && ['video', 'reel'].includes(item.type)
                        && Boolean(item.videoUrl)
                    ).map(({ _creatorKey, ...item }: any) => item);
                    setProfileVideos(ownerVideos);
                } catch (videoError) {
                    console.error('Failed to load profile Reels/Videos:', videoError);
                    setProfileVideos([]);
                }

                // Fetch stories
                try {
                    const { data: storiesData } = await api.get(`/stories/by/user/${ownerId}`);
                    setStories(storiesData);
                } catch (err) {
                    console.error('Failed to fetch stories:', err);
                    setStories([]);
                }

            } catch (err: any) {
                console.error('Failed to fetch profile data:', err);
                setError('Profile not found');
            } finally {
                setLoading(false);
            }
        };

        fetchProfileData();
    }, [cleanUsername, isOwnProfile, currentUser]);

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>, type: 'avatar' | 'cover') => {
        const file = e.target.files?.[0];
        if (!file) return;

        type === 'avatar' ? setUploadingAvatar(true) : setUploadingCover(true);
        const formData = new FormData();
        formData.append('file', file);

        try {
            const endpoint = type === 'avatar' ? '/users/avatar' : '/users/cover';
            const { data } = await api.post(endpoint, formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });

            // Update profile state locally
            setProfile((prev: any) => ({
                ...prev,
                [type === 'avatar' ? 'avatarUrl' : 'coverUrl']: data.data[type === 'avatar' ? 'avatarUrl' : 'coverUrl'] || data.data[type + 'Url']
            }));

            // Also update Auth Context if own profile
            if (isOwnProfile) {
                // In a real app we might reload auth user or update context
                window.location.reload(); // Simple refresh to sync everywhere
            }
        } catch (error) {
            console.error(`Failed to upload ${type}`, error);
            alert(`Failed to upload ${type}`);
        } finally {
            type === 'avatar' ? setUploadingAvatar(false) : setUploadingCover(false);
        }
    };

    const getDirectChat = async () => {
        const targetUserId = String(profile?._id || profile?.id || '');
        if (!targetUserId) {
            alert('මෙම පරිශීලකයාගේ ගිණුම සොයාගත නොහැක.');
            return;
        }
        try {
            const response = await api.post('/chat', { participants: [targetUserId], type: 'direct' });
            const payload = response.data?.data?.data ?? response.data?.data ?? response.data;
            const chatId = payload?._id || payload?.id;
            if (!chatId) throw new Error('Chat could not be created or retrieved');
            navigate(`/chat?chatId=${encodeURIComponent(String(chatId))}`);
        } catch (err) {
            console.error('Could not open direct chat:', err);
            alert('Chat එක විවෘත කළ නොහැක. නැවත උත්සාහ කරන්න.');
        }
    };

    const copyProfileLink = async () => {
        try {
            await navigator.clipboard.writeText(window.location.href);
            setShowProfileActions(false);
            alert('Profile link copied!');
        } catch (err) {
            console.error('Could not copy profile link:', err);
            handleShare();
        }
    };

    const handleShare = async () => {
        const shareData = {
            title: `Check out ${profile.profile?.firstName}'s space on Femo`,
            text: `Follow @${profile.username} on Femo Space!`,
            url: window.location.href
        };
        try {
            if (navigator.share) {
                await navigator.share(shareData);
            } else {
                await navigator.clipboard.writeText(window.location.href);
                alert('Profile link copied to clipboard!');
            }
        } catch (err) {
            console.error('Share failed', err);
        }
    };

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-screen animate-pulse">
                <div className="w-full h-64 bg-gray-200 dark:bg-gray-800" />
                <div className="w-32 h-32 -mt-16 bg-gray-300 dark:bg-gray-700 rounded-full border-4 border-white dark:border-gray-900" />
                <div className="mt-4 h-8 w-48 bg-gray-200 dark:bg-gray-800 rounded" />
            </div>
        );
    }

    if (error || !profile) {
        return (
            <div className="flex flex-col items-center justify-center min-h-screen text-center p-6">
                <div className="w-20 h-20 bg-red-100 rounded-full flex items-center justify-center mb-4">
                    <Info className="text-red-500" size={40} />
                </div>
                <h1 className="text-2xl font-bold mb-2">{error || 'Profile not found'}</h1>
                <button onClick={() => navigate('/home')} className="text-blue-500 font-bold hover:underline">Back to Home</button>
            </div>
        );
    }

    const profilePresenceId = String(profile?._id || profile?.id || profile?.userId || '');
    const profileOnline = Boolean(profilePresenceId && onlineUserIds.has(profilePresenceId));
    const profileLastSeen = lastSeenByUser[profilePresenceId] || profile?.lastSeenAt;
    const profileOfflineLabel = (() => { if (!profileLastSeen) return 'Offline'; const mins = Math.floor(Math.max(0, presenceNow - new Date(profileLastSeen).getTime()) / 60000); if (mins < 1) return 'Offline just now'; if (mins < 60) return `Offline ${mins}m ago`; const hours = Math.floor(mins / 60); if (hours < 24) return `Offline ${hours}h ago`; return `Offline ${Math.floor(hours / 24)}d ago`; })();

    const resolveProfileVideoUrl = (value: string) => {
        if (!value) return '';
        const base = API_BASE_URL.replace(/\/$/, '');
        if (value.startsWith('/')) return base + value;
        if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//i.test(value)) {
            return base + value.replace(/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i, '');
        }
        return value;
    };

    const tabs = [
        { id: 'posts', label: 'Posts', icon: <Image size={18} /> },
        { id: 'stories', label: 'Stories', icon: <Video size={18} /> },
        { id: 'videos', label: 'Videos', icon: <Video size={18} /> },
        { id: 'reels', label: 'Reels', icon: <Video size={18} /> },
    ];

    if (isOwnProfile) {
        tabs.push({ id: 'saved', label: 'Saved', icon: <Bookmark size={18} /> });
    }

    return (
        <div className={styles.profileContainer}>
            {/* Cover Section */}
            <div className={styles.coverSection}>
                {profile.profile?.coverImage || profile.coverUrl ? (
                    <img src={profile.profile?.coverImage || profile.coverUrl} className={styles.coverImage} alt="Cover" />
                ) : (
                    <div className={styles.coverPlaceholder} />
                )}
                {isOwnProfile && (
                    <>
                        <input type="file" ref={coverInputRef} className="hidden" accept="image/*" onChange={(e) => handleFileChange(e, 'cover')} />
                        <button
                            className={styles.editCoverBtn}
                            onClick={() => coverInputRef.current?.click()}
                            disabled={uploadingCover}
                            title="Edit Cover"
                        >
                            {uploadingCover ? <div className="animate-spin w-4 h-4 border-2 border-white rounded-full border-t-transparent" /> : <Edit3 size={18} />}
                        </button>
                    </>
                )}
            </div>

            {/* Main Profile Header */}
            <div className={styles.profileHeader}>
                <div className={styles.avatarWrapper}>
                    <div className="relative">
                        <img
                            src={profile.profile?.avatarUrl || profile.avatarUrl || `https://ui-avatars.com/api/?name=${profile.profile?.firstName || profile.firstName}+${profile.profile?.lastName || profile.lastName}&background=3b82f6&color=fff`}
                            className={styles.avatar + (uploadingAvatar ? ' opacity-50' : '')}
                            alt={profile.username}
                            onClick={() => isOwnProfile && avatarInputRef.current?.click()}
                        />
                    </div>
                    {isOwnProfile && (
                        <>
                            <input type="file" ref={avatarInputRef} className="hidden" accept="image/*" onChange={(e) => handleFileChange(e, 'avatar')} />
                            <button
                                className={styles.editAvatarBtn}
                                onClick={() => avatarInputRef.current?.click()}
                                disabled={uploadingAvatar}
                                title="Edit Avatar"
                            >
                                {uploadingAvatar ? <div className="animate-spin w-4 h-4 border-2 border-white rounded-full border-t-transparent" /> : <Edit3 size={18} />}
                            </button>
                        </>
                    )}
                </div>

                <div className={styles.profileInfo}>
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div>
                            <div className={styles.nameRow}>
                                <h1 className={styles.displayName}>
                                    {profile.profile?.firstName || profile.firstName} {profile.profile?.lastName || profile.lastName}
                                </h1>
                                {(profile.isVip || profile.roles?.includes('vip')) && (!profile.vipExpiresAt || new Date(profile.vipExpiresAt).getTime() > Date.now()) && <UserBadge type="vip" size={24} />}
                                {(profile.isCreatorCertified || profile.roles?.includes('creator')) && <UserBadge type="creator" size={24} />}
                                <div className="ml-2">
                                    {profile.verified && <CheckCircle className="text-blue-500 shadow-sm" size={20} />}
                                </div>
                            </div>
                            <p className={styles.username}>@{profile.username}</p>
                            <p className={`mt-1 text-xs font-semibold flex items-center gap-1 ${profileOnline ? 'text-green-500' : 'text-gray-400'}`}>{profileOnline && <span className="inline-block w-2 h-2 rounded-full bg-green-500" />}{profileOnline ? 'Online' : profileOfflineLabel}</p>
                        </div>
                        <div className="flex gap-2">
                            {isOwnProfile ? (
                                <>
                                    <button onClick={() => navigate('/profile/edit')} className={styles.primaryBtn}>
                                        <Edit3 size={18} /> Edit Profile
                                    </button>
                                    <button onClick={() => navigate('/mail')} className={styles.secondaryBtn} title="Femo Mail">
                                        <Mail size={18} />
                                    </button>
                                    <button className={styles.secondaryBtn} onClick={handleShare} title="Share Profile">
                                        <Share2 size={18} />
                                    </button>
                                    <button className={styles.secondaryBtn} onClick={() => setShowPostComposer(!showPostComposer)} title="Create Post">
                                        <PenTool size={18} />
                                    </button>
                                    <button className={styles.secondaryBtn} onClick={() => navigate('/creator')} title="Creator Tools">
                                        <Zap size={18} />
                                    </button>
                                </>
                            ) : (
                                <>
                                    <FollowButton userId={profile._id || profile.id} size="md" variant="solid" onFollowChange={() => loadFollowStats(String(profile.username || profile.femoId || profile._id || profile.id))} />
                                    <button type="button" className={styles.secondaryBtn} onClick={getDirectChat} title="Message" aria-label="Message">
                                        <MessageCircle size={18} />
                                    </button>
                                    <div className="relative">
                                        <button type="button" className={styles.secondaryBtn} onClick={() => setShowProfileActions(value => !value)} title="More profile actions" aria-label="More profile actions" aria-expanded={showProfileActions}>
                                            <MoreHorizontal size={18} />
                                        </button>
                                        {showProfileActions && (
                                            <div className="absolute right-0 top-full mt-2 z-50 min-w-48 rounded-xl border border-gray-200 bg-white p-2 text-gray-800 shadow-xl dark:border-gray-700 dark:bg-gray-900 dark:text-white">
                                                <button type="button" onClick={() => { setShowProfileActions(false); void handleShare(); }} className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-gray-100 dark:hover:bg-gray-800">Share profile</button>
                                                <button type="button" onClick={() => void copyProfileLink()} className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-gray-100 dark:hover:bg-gray-800">Copy profile link</button>
                                            </div>
                                        )}
                                    </div>
                                </>
                            )}
                        </div>
                    </div>

                    {isOwnProfile && (
                        <div className="flex flex-wrap gap-2 mt-4">
                            {!profile.isVip && (
                                <button
                                    onClick={() => navigate('/vip-badge')}
                                    className="flex items-center gap-2 py-2 px-4 bg-gradient-to-r from-yellow-500 to-amber-600 text-white rounded-xl font-bold text-sm shadow-lg shadow-yellow-500/20"
                                >
                                    <Award size={16} /> Get VIP Badge
                                </button>
                            )}
                            {!profile.isCreatorCertified && (
                                <button
                                    onClick={() => navigate('/creator-certification')}
                                    className="flex items-center gap-2 py-2 px-4 bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-white rounded-xl font-bold text-sm border border-gray-200 dark:border-gray-700"
                                >
                                    <ShieldCheck size={16} /> Creator Certification
                                </button>
                            )}
                            {currentUser?.roles?.includes('admin') && (
                                <button
                                    onClick={() => navigate('/admin/creator-applications')}
                                    className="flex items-center gap-2 py-2 px-4 bg-red-100 dark:bg-red-900/20 text-red-600 rounded-xl font-bold text-sm border border-red-200 dark:border-red-900/30"
                                >
                                    <ShieldCheck size={16} /> Admin: Review Creators
                                </button>
                            )}
                        </div>
                    )}

                    {(profile.profile?.bio || profile.bio) && (isOwnProfile || profile.profile?.fieldVisibility?.bio !== false) && <p className={styles.bio}>{profile.profile?.bio || profile.bio}</p>}

                    <div className="flex flex-wrap gap-4 mt-4 text-sm text-gray-500 dark:text-gray-400">
                        {(profile.profile?.country || profile.location) && (isOwnProfile || profile.profile?.fieldVisibility?.country !== false) && (
                            <span className="flex items-center gap-1"><MapPin size={16} /> {profile.profile?.country || profile.location}</span>
                        )}
                        {profile.website && (isOwnProfile || profile.profile?.fieldVisibility?.website !== false) && (
                            <a href={profile.website} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-blue-500 hover:underline">
                                <Globe size={16} /> {profile.website.replace(/^https?:\/\//, '')}
                            </a>
                        )}
                        {profile.createdAt && (
                            <span className="flex items-center gap-1">
                                <Calendar size={16} /> Joined {new Date(profile.createdAt).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
                            </span>
                        )}
                    </div>

                    {(isOwnProfile || (profile.profile?.skillsPublic !== false && profile.profile?.fieldVisibility?.skills !== false)) && (profile.profile?.skills || []).length > 0 && (
                        <div className="flex flex-wrap gap-2 mt-4" aria-label="Skills">
                            {profile.profile.skills.map((skill: string) => (
                                <span key={skill} className="px-3 py-1 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-300 text-xs font-semibold">{skill}</span>
                            ))}
                        </div>
                    )}
                    {profile.profile?.socials && (isOwnProfile || profile.profile?.fieldVisibility?.socials !== false) && Object.entries(profile.profile.socials).some(([, value]) => Boolean(value)) && (
                        <div className="flex flex-wrap gap-3 mt-3 text-sm">
                            {Object.entries(profile.profile.socials).filter(([, value]) => Boolean(value)).map(([network, value]) => (
                                <a key={network} href={String(value).startsWith('http') ? String(value) : `https://${String(value)}`} target="_blank" rel="noopener noreferrer" className="text-blue-500 hover:underline capitalize">{network}</a>
                            ))}
                        </div>
                    )}
                    <section className={styles.personalDetails} aria-label="Personal information">
                        <div className={styles.detailItem}><span>Femo ID</span><strong>{profile.femoId ?? '—'}</strong></div>
                        {(isOwnProfile || profile.profile?.fieldVisibility?.femoMail !== false) && <div className={styles.detailItem}><span>Femo Mail</span><strong className={styles.breakValue}>{profile.femoMail ?? '—'}</strong></div>}
                        {(isOwnProfile || profile.profile?.fieldVisibility?.birthday !== false) && <div className={styles.detailItem}><span>Birthday</span><strong>{profile.profile?.birthday ? new Date(profile.profile.birthday).toLocaleDateString() : '—'}</strong></div>}
                        {(isOwnProfile || profile.profile?.fieldVisibility?.gender !== false) && <div className={styles.detailItem}><span>Gender</span><strong>{profile.profile?.gender ?? '—'}</strong></div>}
                        {(isOwnProfile || profile.profile?.fieldVisibility?.country !== false) && <div className={styles.detailItem}><span>Country</span><strong>{profile.profile?.country ?? '—'}</strong></div>}
                        {(isOwnProfile || profile.profile?.fieldVisibility?.city !== false) && <div className={styles.detailItem}><span>City</span><strong>{profile.profile?.city ?? '—'}</strong></div>}
                    </section>

                    {/* CLICKABLE STATS SECTION */}
                    <div className={styles.statsRow}>
                        <div className={styles.statItem}>
                            <span className={styles.statValue}>{posts.length || profile.stats?.postsCount || 0}</span>
                            <span className={styles.statLabel}>Posts</span>
                        </div>
                        <div className={styles.statItem}>
                            <span className={styles.statValue}>{followStats.followersCount.toLocaleString()}</span>
                            <span className={styles.statLabel}>Followers</span>
                        </div>
                        <div className={styles.statItem}>
                            <span className={styles.statValue}>{followStats.followingCount.toLocaleString()}</span>
                            <span className={styles.statLabel}>Following</span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Create Post Section (Collapsible) */}
            {isOwnProfile && showPostComposer && (
                <div className="max-w-2xl mx-auto px-4 mb-6">
                    <PostComposer onSuccess={() => {
                        window.location.reload();
                        setShowPostComposer(false);
                    }} />
                </div>
            )}

            {/* TAB SECTION */}
            <div className={styles.tabsContainer}>
                <div className={styles.tabsScroll}>
                    {tabs.map(tab => (
                        <div
                            key={tab.id}
                            className={`${styles.tab} ${activeTab === tab.id ? styles.activeTab : ''}`}
                            onClick={() => {
                                setActiveTab(tab.id);
                                if (tab.id === 'saved' && isOwnProfile) void loadSavedItems();
                            }}
                        >
                            <span className="flex items-center gap-2">{tab.icon} {tab.label}</span>
                        </div>
                    ))}
                </div>
            </div>

            {/* CONTENT SECTION */}
            <main className={styles.contentSection}>
                <AnimatePresence mode="wait">
                    <motion.div
                        key={activeTab}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        transition={{ duration: 0.2 }}
                    >
                        {activeTab === 'posts' && (
                            <div className="space-y-6">
                                {posts.length > 0 ? (
                                    posts.map(post => (
                                        <PostCard key={post._id} post={post} onUpdate={() => setPosts(current => current.filter(item => String(item._id) !== String(post._id)))} />
                                    ))
                                ) : (
                                    <div className={styles.gridPlaceholder}>
                                        <p>No posts yet</p>
                                    </div>
                                )}
                            </div>
                        )}
                        {activeTab === 'stories' && (
                            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2">
                                {stories.length > 0 ? (
                                    stories.map((story: any) => (
                                        <div key={story._id} className="relative aspect-[9/16] rounded-xl overflow-hidden border border-gray-200 dark:border-gray-700 cursor-pointer hover:scale-105 transition-transform">
                                            {story.media.type === 'video' ? (
                                                <video src={story.media.url} className="w-full h-full object-cover" />
                                            ) : (
                                                <img src={story.media.url} alt="Story" className="w-full h-full object-cover" />
                                            )}
                                            <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
                                            <div className="absolute bottom-2 left-2 text-white text-[10px] font-bold">
                                                {new Date(story.createdAt).toLocaleDateString()}
                                            </div>
                                        </div>
                                    ))
                                ) : (
                                    <div className={styles.gridPlaceholder + " col-span-full"}>
                                        <p>No active stories</p>
                                    </div>
                                )}
                            </div>
                        )}
                        {activeTab === 'videos' && (
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                                {profileVideos.filter((item: any) => item.type === 'video' && !item.isLive && (item.videoUrl || item.url)).length ? profileVideos.filter((item: any) => item.type === 'video' && !item.isLive && (item.videoUrl || item.url)).map((item: any) => (
                                    <button key={item._id} onClick={() => navigate(`/videos?video=${encodeURIComponent(item._id)}&tab=videos`)} className="relative aspect-video rounded-xl overflow-hidden bg-black text-left">
                                        <video src={resolveProfileVideoUrl(item.videoUrl || item.url)} muted playsInline preload="metadata" className="w-full h-full object-cover" />
                                        <span className="absolute bottom-2 left-2 right-2 text-white text-xs font-bold drop-shadow truncate">{item.title || 'Video'}</span>
                                    </button>
                                )) : <div className={styles.gridPlaceholder + ' col-span-full'}><p>No videos yet</p></div>}
                            </div>
                        )}
                        {activeTab === 'reels' && (
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                                {profileVideos.filter((item: any) => item.type === 'reel' && !item.isLive && (item.videoUrl || item.url)).length ? profileVideos.filter((item: any) => item.type === 'reel' && !item.isLive && (item.videoUrl || item.url)).map((item: any) => (
                                    <button key={item._id} onClick={() => navigate(`/videos?video=${encodeURIComponent(item._id)}&tab=reels`)} className="relative aspect-[9/16] rounded-xl overflow-hidden bg-black text-left">
                                        <video src={resolveProfileVideoUrl(item.videoUrl || item.url)} poster={item.thumbnailUrl || undefined} muted playsInline preload="metadata" className="w-full h-full object-cover" />
                                        <span className="absolute bottom-2 left-2 right-2 text-white text-xs font-bold drop-shadow truncate">{item.title || 'Reel'}</span>
                                    </button>
                                )) : <div className={styles.gridPlaceholder + ' col-span-full'}><p>No reels yet</p></div>}
                            </div>
                        )}
                        {activeTab === 'saved' && (
                            <div className="space-y-6">
                                {savedLoading ? (
                                    <div className={styles.gridPlaceholder}><p>Loading saved items...</p></div>
                                ) : (!savedPosts.length && !savedVideos.length) ? (
                                    <div className={styles.gridPlaceholder}>
                                        <p>{savedError || 'No saved items yet'}</p>
                                        <button type="button" onClick={() => void loadSavedItems()} className="mt-3 text-blue-500 font-semibold">Try again</button>
                                    </div>
                                ) : (
                                    <>
                                        {savedPosts.length > 0 && (
                                            <section>
                                                <h3 className="font-semibold text-base mb-3">Saved Posts</h3>
                                                <div className="flex flex-col gap-4">
                                                    {savedPosts.map((item: any) => <PostCard key={item._id} post={item} />)}
                                                </div>
                                            </section>
                                        )}
                                        {savedVideos.length > 0 && (
                                            <section>
                                                <h3 className="font-semibold text-base mb-3">Saved Videos & Reels</h3>
                                                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                                                    {savedVideos.map((item: any) => (
                                                        <button key={item._id} onClick={() => navigate(`/videos?video=${encodeURIComponent(item._id)}&tab=${item.type === 'reel' ? 'reels' : item.type === 'live' ? 'live' : 'videos'}`)} className="relative aspect-[9/16] rounded-xl overflow-hidden bg-black text-left">
                                                            <video src={resolveProfileVideoUrl(item.videoUrl || item.url)} muted playsInline preload="metadata" className="w-full h-full object-cover" />
                                                            <span className="absolute bottom-2 left-2 right-2 text-white text-xs font-bold drop-shadow truncate">{item.title || (item.type === 'reel' ? 'Reel' : 'Video')}</span>
                                                        </button>
                                                    ))}
                                                </div>
                                            </section>
                                        )}
                                    </>
                                )}
                            </div>
                        )}
                    </motion.div>
                </AnimatePresence>
            </main>
        </div>
    );
};

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { LayoutDashboard, Video, BarChart2, DollarSign, Users, Settings, Bell, Plus, Search, Eye, MessageCircle, RefreshCw, AlertCircle, Trash2, ArrowLeft, Bookmark, Award, Crown, Heart, Share2, Play } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { PageWrapper } from '../../components/common/PageWrapper';
import { useTheme } from '../../contexts/ThemeContext';
import { CreatorCreationModal } from '../../components/creator/CreatorCreationModal';
import { UserBadge } from '../../components/common/UserBadge';
import api from '../../lib/api';

type ContentItem = { _id: string; postId?: string; title?: string; content?: string; type?: string; createdAt?: string; status?: string; visibility?: string; stats?: any; metrics?: any; url?: string; thumbnailUrl?: string; };
const unwrap = (value: any): any[] => {
    if (Array.isArray(value)) return value;
    if (Array.isArray(value?.data)) return value.data;
    if (Array.isArray(value?.posts)) return value.posts;
    if (value?.data && typeof value.data === 'object') return unwrap(value.data);
    if (value?.result && typeof value.result === 'object') return unwrap(value.result);
    return [];
};
const number = (value: any) => Number.isFinite(Number(value)) ? Number(value) : 0;
const compact = (value: number) => new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(value);
const fetchAllCreatorVideos = async (creatorId: string) => {
    const all: any[] = [];
    for (let page = 1; page <= 100; page += 1) {
        const response: any = await api.get('/videos', { params: { creatorId, limit: 30, page } });
        const payload: any = response?.data ?? response;
        const rows = unwrap(payload);
        all.push(...rows);
        if (!payload?.meta?.hasMore || !rows.length) break;
    }
    return all;
};

export const CreatorDashboard = () => {
    const { t } = useTranslation();
    const { user } = useAuth();
    const { theme } = useTheme();
    const isDark = theme === 'dark';
    const navigate = useNavigate();
    const userId = String((user as any)?.id || (user as any)?._id || '');
    const [activeTab, setActiveTab] = useState('overview');
    const [showCreationModal, setShowCreationModal] = useState(false);
    const [posts, setPosts] = useState<ContentItem[]>([]);
    const [videos, setVideos] = useState<ContentItem[]>([]);
    const [entities, setEntities] = useState<any[]>([]);
    const [selectedAccountId, setSelectedAccountId] = useState('profile');
    const [selectedEntity, setSelectedEntity] = useState<any>(null);
    const [entityPosts, setEntityPosts] = useState<ContentItem[]>([]);
    const [entityLoading, setEntityLoading] = useState(false);
    const [followers, setFollowers] = useState(0);
    const [unread, setUnread] = useState(0);
    const [creatorNotifications, setCreatorNotifications] = useState<any[]>([]);
    const [creatorSettings, setCreatorSettings] = useState<any>({});
    const [authorInvites, setAuthorInvites] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [search, setSearch] = useState('');

    const load = useCallback(async () => {
        if (!userId) return;
        setLoading(true); setError('');
        const results = await Promise.allSettled([
            api.get('/posts/by/user/' + encodeURIComponent(userId)),
            fetchAllCreatorVideos(userId),
            api.get('/follows/' + encodeURIComponent(userId) + '/follow-stats'),
            api.get('/creator-studio/notifications/unread-count'),
            api.get('/creator-studio/notifications'),
            api.get('/creator-studio/settings'),
            api.get('/creator-studio/mine'),
            api.get('/creator-studio/author-invites'),
        ]);
        const failed: string[] = [];
        if (results[0].status === 'fulfilled') setPosts(unwrap(results[0].value)); else failed.push('posts');
        if (results[1].status === 'fulfilled') setVideos(unwrap(results[1].value)); else failed.push('videos');
        if (results[2].status === 'fulfilled') {
            const d = results[2].value.data?.data || results[2].value.data || {};
            setFollowers(number(d.followersCount ?? d.followers ?? d.totalFollowers));
        } else failed.push('audience');
        if (results[3].status === 'fulfilled') setUnread(number(results[3].value.data?.count)); else failed.push('creator notifications');
        if (results[4].status === 'fulfilled') setCreatorNotifications(unwrap(results[4].value.data)); else failed.push('creator notification list');
        if (results[5].status === 'fulfilled') setCreatorSettings(results[5].value.data || {}); else failed.push('creator settings');
        if (results[6].status === 'fulfilled') setEntities(Array.isArray(results[6].value.data) ? results[6].value.data : Array.isArray(results[6].value.data?.data) ? results[6].value.data.data : []); else failed.push('pages/groups/channels');
        if (results[7].status === 'fulfilled') setAuthorInvites(unwrap(results[7].value.data)); else failed.push('author invitations');
        if (failed.length === 8) setError('Creator data could not be loaded. Please retry.');
        else if (failed.length) setError('Some live metrics are temporarily unavailable: ' + failed.join(', ') + '.');
        setLoading(false);
    }, [userId]);

    useEffect(() => { void load(); const timer = window.setInterval(() => { void load(); }, 60000); return () => window.clearInterval(timer); }, [load]);

    useEffect(() => {
        if (selectedAccountId === 'profile') {
            setSelectedEntity(null);
            setEntityPosts([]);
            return;
        }
        let active = true;
        setEntityLoading(true);
        setError('');
        Promise.all([
            api.get('/creator-studio/entity/' + encodeURIComponent(selectedAccountId)),
            api.get('/posts/by/' + encodeURIComponent(entities.find(e => String(e._id) === selectedAccountId)?.type || 'page') + '/' + encodeURIComponent(selectedAccountId))
        ]).then(([space, publications]) => {
            if (!active) return;
            setSelectedEntity(space.data);
            setEntityPosts(unwrap(publications.data));
        }).catch((e:any) => {
            if (!active) return;
            setSelectedEntity(null);
            setEntityPosts([]);
            setError(e?.response?.data?.message || 'Could not load this Creator Space.');
        }).finally(() => { if (active) setEntityLoading(false); });
        return () => { active = false; };
    }, [selectedAccountId, entities]);

    const content = useMemo(() => {
        const source = selectedAccountId === 'profile' ? [
            ...posts.filter(p => !videos.some(v => v.postId && String(v.postId) === String(p._id)))
                .map(p => ({ ...p, _kind: p.type === 'reel' ? 'Reel' : p.type === 'video' ? 'Video post' : 'Post', _views: number(p.stats?.views), _comments: number(p.stats?.comments) })),
            ...videos.map(v => ({ ...v, _kind: v.type === 'reel' ? 'Reel' : v.type === 'live' ? 'Live' : 'Video', _views: number(v.metrics?.views), _comments: number(v.metrics?.comments) })),
        ] : entityPosts.map(p => ({ ...p, _kind: p.type === 'reel' ? 'Reel' : p.type === 'video' ? 'Video post' : 'Post', _views: number(p.stats?.views), _comments: number(p.stats?.comments) }));
        return source.filter(item => !search || (item.title || item.content || '').toLowerCase().includes(search.toLowerCase()))
            .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
    }, [posts, videos, search, selectedAccountId, entityPosts]);
    const totalViews = content.reduce((sum, item) => sum + item._views, 0);
    const totalComments = content.reduce((sum, item) => sum + item._comments, 0);
    const activeFollowers = selectedAccountId === 'profile' ? followers : number(selectedEntity?.stats?.followersCount ?? (selectedEntity?.members || []).filter((m:any) => m.status === 'active' && (selectedEntity?.type === 'channel' ? m.role === 'subscriber' : selectedEntity?.type === 'group' ? true : m.role !== 'owner' && m.role !== 'admin')).length);
    const totalLikes = content.reduce((sum, item) => sum + number(item.stats?.likes ?? item.metrics?.likes), 0);
    // Badge status belongs to the currently selected account: the personal profile
    // uses the authenticated user record, while a Page/Group/Channel uses its own
    // certification and VIP fields returned by Creator Studio.
    const selectedAccount = selectedAccountId === 'profile' ? user : selectedEntity;
    const hasVipBadge = Boolean(selectedAccount?.isVip && (!selectedAccount?.vipExpiresAt || new Date(selectedAccount.vipExpiresAt).getTime() > Date.now()));
    const hasCreatorBadge = Boolean(selectedAccount?.isCreatorCertified);
    const activeBadgeLabels = [
        ...(hasCreatorBadge ? ['Creator Certified'] : []),
        ...(hasVipBadge ? ['VIP'] : []),
    ];

    const card = isDark ? 'bg-[#1e293b] border-gray-800 text-white' : 'bg-white border-slate-100 text-slate-900';
    const muted = isDark ? 'text-gray-400' : 'text-slate-500';
    const tabs = [
        ['overview', LayoutDashboard, 'Overview'], ['content', Video, 'Content'], ['analytics', BarChart2, 'Analytics'],
        ['monetization', DollarSign, 'Monetization'], ['audience', Users, 'Audience'], ['notifications', Bell, 'Notifications'], ['settings', Settings, 'Settings'],
    ] as const;

    return <PageWrapper className="flex min-h-[100dvh] w-full flex-col md:flex-row overflow-hidden">
        <aside className={`w-full shrink-0 border-b md:w-64 md:border-b-0 md:border-r ${card}`}>
            <div className="flex items-center gap-2 px-3 py-4">
                <button type="button" onClick={() => navigate('/menu')} aria-label="Back to menu" title="Back to menu" className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition hover:bg-slate-100 dark:hover:bg-slate-800 ${isDark ? 'border-slate-700 text-slate-200' : 'border-slate-200 text-slate-700'}`}>
                    <ArrowLeft size={20}/>
                </button>
                <button type="button" onClick={() => navigate('/home')} className="flex min-w-0 items-center gap-2 text-left">
                    <img src="/icons/PWA_icon.png" alt="FemoSpace" className="h-10 w-10 shrink-0 rounded-xl object-cover" />
                    <span className="truncate text-lg font-bold">Creator Studio</span>
                </button>
            </div>
            <nav className="grid grid-cols-3 gap-2 p-3 md:flex md:flex-col">
                {tabs.map(([id, Icon, label]) => <button key={id} onClick={() => setActiveTab(id)} className={`flex min-w-0 items-center justify-center gap-2 rounded-xl px-2 py-3 text-xs font-semibold md:justify-start md:px-4 md:text-sm ${activeTab === id ? 'bg-blue-600 text-white' : muted}`}><Icon size={18}/><span>{label}</span></button>)}
            </nav>
        </aside>
        <section className="flex min-w-0 flex-1 flex-col">
            <header className={`flex flex-wrap items-center justify-between gap-3 border-b px-4 py-4 md:px-8 ${card}`}>
                <h1 className="text-xl font-bold capitalize">{activeTab}</h1>
                <div className="flex flex-wrap items-center gap-2">
                    <label className="flex items-center gap-2 text-xs font-semibold">
                        <span className={muted}>Account</span>
                        <select value={selectedAccountId} onChange={e=>{setSelectedAccountId(e.target.value);setActiveTab('overview');}} aria-label="Select Creator Studio account" className={`max-w-[230px] rounded-xl border px-3 py-2 text-xs font-semibold outline-none focus:border-blue-500 ${isDark?'border-slate-700 bg-slate-900 text-white':'border-slate-200 bg-white text-slate-900'}`}>
                            <option value="profile">👤 Original Account Profile</option>
                            {entities.map(entity=><option key={entity._id} value={entity._id}>{entity.type==='page'?'📄 Page':entity.type==='group'?'👥 Group':'▶️ Channel'} — {entity.name}</option>)}
                        </select>
                    </label>
                    <button type="button" onClick={() => navigate('/creator-certification?accountId=' + encodeURIComponent(selectedAccountId))} className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700 transition hover:bg-blue-100 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-300 dark:hover:bg-blue-950">
                        <Award size={16}/> <span>Creator Certification</span>
                    </button>
                    <button type="button" onClick={() => navigate('/vip-badge?accountId=' + encodeURIComponent(selectedAccountId))} className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800 transition hover:bg-amber-100 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300 dark:hover:bg-amber-950">
                        <Crown size={16}/> <span>VIP Badge</span>
                    </button>
                    <label className="relative"><Search className="absolute left-3 top-2.5 text-gray-400" size={16}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search your content" className="w-44 rounded-full bg-slate-100 py-2 pl-9 pr-3 text-sm text-slate-900 dark:bg-slate-800 dark:text-white"/></label>
                    <button onClick={() => setActiveTab('notifications')} className={`relative rounded-full p-2 ${muted}`} aria-label="Notifications"><Bell size={20}/>{unread > 0 && <span className="absolute -right-1 -top-1 rounded-full bg-red-500 px-1.5 text-[10px] text-white">{unread > 99 ? '99+' : unread}</span>}</button>
                    <button onClick={() => setShowCreationModal(true)} className="flex items-center gap-2 rounded-full bg-blue-600 px-4 py-2 text-sm font-bold text-white"><Plus size={18}/>Create</button>
                    <button onClick={() => void load()} className={`rounded-full p-2 ${muted}`} aria-label="Refresh"><RefreshCw size={18}/></button>
                </div>
            </header>
            <main className="w-full flex-1 space-y-5 overflow-auto p-3 sm:p-5 md:p-8">
                {error && <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800"><AlertCircle size={18}/>{error}</div>}
                {loading ? <div className={`rounded-2xl border p-8 text-center ${card}`}>Loading live Creator Studio data…</div> : <>
                    {activeTab === 'overview' && <div className={`flex flex-wrap items-center gap-3 rounded-2xl border p-4 ${card}`}>
                        <div className="min-w-0 flex-1">
                            <p className={`text-sm font-bold ${muted}`}>{selectedAccountId === 'profile' ? 'Personal account badges' : 'Selected account badges'}</p>
                            <p className={`mt-1 text-xs ${muted}`}>{activeBadgeLabels.length ? 'Active badges on this account' : 'No active badges on this account yet'}</p>
                        </div>
                        {hasCreatorBadge && <span className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-300"><UserBadge type="creator" size={22}/> Creator Certified</span>}
                        {hasVipBadge && <span className="inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300"><UserBadge type="vip" size={22}/> VIP</span>}
                        {!hasCreatorBadge && !hasVipBadge && <span className={`text-xs ${muted}`}>Badges appear here after Admin approval or successful VIP activation.</span>}
                    </div>}
                    {selectedAccountId !== 'profile' && selectedEntity && <div className={`flex items-center gap-3 rounded-2xl border p-4 ${card}`}><img src={selectedEntity.avatarUrl || '/icons/PWA_icon.png'} alt="" className="h-12 w-12 rounded-xl object-cover"/><div className="min-w-0"><strong className="block truncate">{selectedEntity.name}</strong><span className={`text-xs ${muted}`}>{selectedEntity.type?.toUpperCase()} · {selectedEntity.visibility} · {activeFollowers.toLocaleString()} {selectedEntity.type==='group'?'members':selectedEntity.type==='channel'?'subscribers':'followers'}</span></div><button onClick={()=>navigate('/creator/entity/'+encodeURIComponent(selectedAccountId))} className="ml-auto rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white">Open Space</button></div>}
                    {entityLoading ? <div className={`rounded-2xl border p-8 text-center ${card}`}>Loading selected account…</div> : <>
                    {(activeTab === 'overview' || activeTab === 'analytics') && <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                        {[
                            ['Published content', compact(content.length), 'Posts, reels and videos'],
                            ['Total views', compact(totalViews), 'Recorded views on your content'],
                            ['Followers', compact(activeFollowers), selectedAccountId === 'profile' ? 'Current audience count' : selectedEntity?.type === 'group' ? 'Group members' : selectedEntity?.type === 'channel' ? 'Channel subscribers' : 'Page followers'],
                            ['Engagement', compact(totalLikes + totalComments), 'Likes and comments recorded'],
                        ].map(([label, value, note]) => <div key={label} className={`rounded-2xl border p-5 ${card}`}><p className={`text-sm ${muted}`}>{label}</p><p className="mt-2 text-3xl font-bold">{value}</p><p className={`mt-2 text-xs ${muted}`}>{note}</p></div>)}
                    </div>}
                    {activeTab === 'overview' && <>
                        <div className={`rounded-2xl border p-5 ${card}`}><div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-bold">Recent content</h2><button onClick={() => setActiveTab('content')} className="text-sm font-semibold text-blue-500">View all</button></div><ContentTable items={content.slice(0, 8)} muted={muted} onDelete={async id => { await api.delete('/posts/' + id).catch(() => api.delete('/videos/' + id)); await load(); }}/></div>

                    </>}
                    {activeTab === 'content' && <div className={`rounded-2xl border p-5 ${card}`}><h2 className="mb-4 text-lg font-bold">Your published content</h2><ContentTable items={content} muted={muted} onDelete={async id => { await api.delete('/posts/' + id).catch(() => api.delete('/videos/' + id)); await load(); }}/></div>}
                    {activeTab === 'analytics' && <div className={`rounded-2xl border p-5 ${card}`}><h2 className="mb-2 text-lg font-bold">Analytics</h2><p className={muted}>These totals are calculated from the view, like and comment counters currently stored against your published posts and videos. Historical daily trend and watch-duration tracking are not exposed by the current API, so no estimated chart or invented watch-time value is shown.</p></div>}
                    {activeTab === 'audience' && <div className={`rounded-2xl border p-5 ${card}`}><h2 className="text-lg font-bold">Audience</h2><p className="mt-3 text-3xl font-bold">{compact(followers)}</p><p className={muted}>Current followers from FemoSpace follow records.</p></div>}
                    {activeTab === 'monetization' && <div className={`rounded-2xl border p-5 ${card}`}><h2 className="text-lg font-bold">Monetization</h2><p className={`mt-2 ${muted}`}>Open the live monetization dashboard to review eligibility, balances and payout records.</p><button onClick={() => navigate('/monetization')} className="mt-4 rounded-xl bg-blue-600 px-4 py-2 font-semibold text-white">Open Monetization</button></div>}
                    {activeTab === 'overview' && authorInvites.length>0 && <section className={`mb-4 rounded-2xl border p-5 ${card}`}><h2 className="mb-3 text-lg font-bold">Author invitations</h2>{authorInvites.map((invite:any)=><div key={invite._id} className="mb-2 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700"><div className="flex items-center gap-3">{invite.avatarUrl&&<img src={invite.avatarUrl} alt="" className="h-10 w-10 rounded-xl object-cover"/>}<div><strong>{invite.name}</strong><p className={`text-xs ${muted}`}>{invite.type} · invited to publish posts, videos and reels</p></div></div><div className="flex gap-2"><button onClick={async()=>{await api.post('/creator-studio/entity/'+invite._id+'/author-invite-response',{decision:'accept'});setAuthorInvites(old=>old.filter(x=>x._id!==invite._id));void load();}} className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white">Approve</button><button onClick={async()=>{await api.post('/creator-studio/entity/'+invite._id+'/author-invite-response',{decision:'decline'});setAuthorInvites(old=>old.filter(x=>x._id!==invite._id));}} className="rounded-lg border px-3 py-2 text-xs font-bold">Decline</button></div></div>)}</section>}
                    {activeTab === 'notifications' && selectedAccountId === 'profile' && <div className={`rounded-2xl border p-5 ${card}`}><h2 className="mb-4 text-lg font-bold">Creator Studio notifications</h2>{creatorNotifications.length ? creatorNotifications.map((item:any)=><button key={item._id} onClick={async()=>{await api.patch('/creator-studio/notifications/'+item._id+'/read').catch(()=>{});setCreatorNotifications((old:any[])=>old.map(n=>n._id===item._id?{...n,read:true}:n));setUnread((n:number)=>Math.max(0,n-(item.read?0:1)));if(item.targetUrl)navigate(item.targetUrl);}} className={`mb-2 block w-full rounded-xl border p-3 text-left ${item.read?'border-slate-100 dark:border-slate-700':'border-blue-200 bg-blue-50 dark:border-blue-900 dark:bg-blue-950/30'}`}><strong className="block text-sm">{item.title}</strong><span className={`text-xs ${muted}`}>{item.message}</span></button>):<p className={muted}>No Creator Studio notifications yet.</p>}</div>}
                    {activeTab === 'settings' && selectedAccountId === 'profile' && <div className={`rounded-2xl border p-5 ${card}`}><h2 className="text-lg font-bold">Creator Studio settings</h2><p className={`mb-4 mt-2 text-sm ${muted}`}>Separate from your main FemoSpace settings and notifications.</p>{[['inAppNotifications','In-app notifications'],['emailNotifications','Email notifications'],['memberRequests','Member requests'],['newMembers','New members and subscribers'],['comments','Comments'],['reactions','Reactions'],['contentPerformance','Content performance'],['allowMemberPosts','Allow member posts'],['requireApprovalForMemberPosts','Require approval for member posts']].map(([key,label])=><label key={key} className="mb-2 flex items-center justify-between rounded-xl border border-slate-100 p-3 text-sm dark:border-slate-700">{label}<input type="checkbox" checked={Boolean(creatorSettings[key])} onChange={async e=>{const value=e.target.checked;setCreatorSettings((s:any)=>({...s,[key]:value}));try{const {data}=await api.patch('/creator-studio/settings',{[key]:value});setCreatorSettings((s:any)=>({...s,...data}));}catch{setCreatorSettings((s:any)=>({...s,[key]:!value}));}}}/></label>)}</div>}
                    </>}
                </>}
            </main>
        </section>
        <CreatorCreationModal isOpen={showCreationModal} onClose={() => setShowCreationModal(false)} onSuccess={() => { void load(); setShowCreationModal(false); }}/>
    </PageWrapper>;
};

function ContentTable({ items, muted, onDelete }: { items: any[]; muted: string; onDelete: (id: string) => Promise<void> }) {
    if (!items.length) return <div className={`flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 px-5 py-12 text-center dark:border-slate-700 ${muted}`}><Video size={30} className="mb-3 opacity-50"/><p className="font-semibold">No published content yet</p><p className="mt-1 text-xs">Your posts, reels and videos will appear here.</p></div>;
    const mediaFor = (item: any) => {
        const media = Array.isArray(item.media) ? item.media : [];
        const first = media.find((m:any) => m?.thumbnailUrl || m?.url || m?.src || m?.fileUrl) || {};
        const mediaUrl = first.url || first.src || first.fileUrl || first.mediaUrl || '';
        const mediaType = String(first.type || first.mediaType || first.mimeType || '').toLowerCase();
        const isVideo = item._kind === 'Video' || item._kind === 'Reel' || item._kind === 'Live' || mediaType.startsWith('video');
        const image = item.thumbnailUrl || first.thumbnailUrl || (mediaType.startsWith('image') || (!mediaType && /\.(jpe?g|png|gif|webp|avif)(\?|$)/i.test(mediaUrl)) ? mediaUrl : '');
        const video = item.url || (isVideo ? mediaUrl : '');
        return { image, video, isVideo };
    };
    return <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {items.map(item => {
            const media = mediaFor(item);
            const title = String(item.title || item.content || 'Untitled content').replace(/\\s+/g, ' ').trim();
            return <article key={item._id} className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg dark:border-slate-700 dark:bg-slate-900">
                <div className="relative aspect-video overflow-hidden bg-slate-100 dark:bg-slate-800">
                    {media.image ? <img src={media.image} alt="" loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]" onError={e=>{e.currentTarget.style.display='none';}}/> : media.video ? <video src={media.video} muted playsInline preload="metadata" className="h-full w-full object-cover"/> : <div className="flex h-full items-center justify-center bg-gradient-to-br from-blue-50 via-slate-100 to-indigo-100 px-6 text-center dark:from-slate-800 dark:via-slate-800 dark:to-indigo-950"><div><span className="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-white/80 text-blue-500 shadow-sm dark:bg-slate-700"><MessageCircle size={21}/></span><p className="line-clamp-4 text-sm font-medium text-slate-600 dark:text-slate-300">{String(item.content || 'Text post').slice(0,180)}</p></div></div>}
                    {media.isVideo && <span className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-lg bg-black/75 px-2 py-1 text-[11px] font-bold text-white"><Play size={11} fill="currentColor"/>{item._kind}</span>}
                    {!media.isVideo && <span className="absolute bottom-3 right-3 rounded-lg bg-black/65 px-2 py-1 text-[11px] font-semibold text-white">{item._kind}</span>}
                </div>
                <div className="p-4">
                    <h3 className="line-clamp-2 min-h-[2.75rem] text-sm font-bold leading-5 text-slate-900 dark:text-white" title={title}>{title}</h3>
                    <p className={`mt-2 text-[11px] ${muted}`}>{item.createdAt ? new Date(item.createdAt).toLocaleDateString() : 'Publication date unavailable'}{item.status ? ' · '+item.status : ''}</p>
                    <div className="mt-4 grid grid-cols-5 gap-2 border-t border-slate-100 pt-3 dark:border-slate-700">
                        <Metric icon={<Eye size={14}/>} label="Views" value={item._views}/>
                        <Metric icon={<Heart size={14}/>} label="Likes" value={number(item.stats?.likes ?? item.metrics?.likes)}/>
                        <Metric icon={<MessageCircle size={14}/>} label="Comments" value={item._comments}/>
                        <Metric icon={<Share2 size={14}/>} label="Shares" value={number(item.stats?.shares ?? item.metrics?.shares)}/>
                        <Metric icon={<Bookmark size={14}/>} label="Saves" value={number(item.stats?.saves ?? item.metrics?.saves)}/>
                    </div>
                    <div className="mt-3 flex justify-end"><button title="Delete content" aria-label="Delete content" onClick={() => { if (window.confirm('Delete this content? This cannot be undone.')) void onDelete(item._id); }} className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-red-500 transition hover:bg-red-50 dark:hover:bg-red-950/30"><Trash2 size={14}/> Delete</button></div>
                </div>
            </article>;
        })}
    </div>;
}

function Metric({ icon, label, value }: { icon: React.ReactNode; label: string; value: number }) {
    return <div className="min-w-0 text-center">
        <span className="mx-auto mb-1 flex items-center justify-center gap-1 text-slate-400">{icon}</span>
        <strong className="block truncate text-xs font-extrabold text-slate-800 dark:text-slate-100">{compact(value)}</strong>
        <span className="block truncate text-[10px] text-slate-500">{label}</span>
    </div>;
}

import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, FileText, Video, Play, Layout, Users, Radio, ChevronRight, ArrowLeft, AlertCircle, Search, Check } from 'lucide-react';
import clsx from 'clsx';
import { useTheme } from '../../contexts/ThemeContext';
import { PostComposer } from '../posts/PostComposer';
import { VideoUpload } from '../videos/VideoUpload';
import api from '../../lib/api';
import { useAuth } from '../../contexts/AuthContext';
import { CreatorImageCropField } from './CreatorImageCropField';
import { COUNTRIES } from '../../data/countries';

interface CreatorCreationModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess?: () => void;
}
type CreationType = 'post' | 'video' | 'reel' | 'page' | 'group' | 'channel' | null;

export const CreatorCreationModal: React.FC<CreatorCreationModalProps> = ({ isOpen, onClose, onSuccess }) => {
    const { theme } = useTheme();
    const { user } = useAuth();
    const userId = String((user as any)?.id || (user as any)?._id || '');
    const isDark = theme === 'dark';
    const [selectedType, setSelectedType] = useState<CreationType>(null);
    const [videoOpen, setVideoOpen] = useState(false);
    const [notice, setNotice] = useState('');
    const [formName, setFormName] = useState('');
    const [formDescription, setFormDescription] = useState('');
    const [formAvatarUrl, setFormAvatarUrl] = useState('');
    const [formCoverUrl, setFormCoverUrl] = useState('');
    const [formBio, setFormBio] = useState('');
    const [targetCountries, setTargetCountries] = useState<string[]>([]);
    const [authorIds, setAuthorIds] = useState<string[]>([]);
    const [authorCandidates, setAuthorCandidates] = useState<any[]>([]);
    const [authorSearch, setAuthorSearch] = useState('');
    const [countrySearch, setCountrySearch] = useState('');
    const [formVisibility, setFormVisibility] = useState('public');
    const [formBusy, setFormBusy] = useState(false);
    const [formError, setFormError] = useState('');
    useEffect(() => {
        if (!isOpen || !userId || !['page','group','channel'].includes(String(selectedType))) return;
        let cancelled = false;
        (async () => {
            try {
                const [followersRes, followingRes] = await Promise.all([
                    api.get('/follows/' + encodeURIComponent(userId) + '/followers'),
                    api.get('/follows/' + encodeURIComponent(userId) + '/following'),
                ]);
                const rows = (value: any) => {
                    const payload = value?.data?.data ?? value?.data?.users ?? value?.data ?? value;
                    return Array.isArray(payload) ? payload : Array.isArray(payload?.items) ? payload.items : [];
                };
                const idOf = (value: any): string => {
                    const candidate = value?.userId ?? value?.followerId ?? value?.followingId ?? value?._id ?? value?.id ?? value;
                    if (candidate && typeof candidate === 'object') return String(candidate._id ?? candidate.id ?? candidate.userId ?? '');
                    return String(candidate ?? '');
                };
                const followerIds = new Set(rows(followersRes).map((row:any)=>idOf(row?.followerId ?? row?.user ?? row)).filter(Boolean));
                const followingUsers = rows(followingRes).map((row:any)=>row?.followingId ?? row?.user ?? row).filter(Boolean);
                const mutual = followingUsers.filter((person:any)=>{const id=idOf(person);return !!id&&followerIds.has(id);}).map((person:any)=>{
                    const profile=person.profile ?? person.user?.profile ?? {};
                    const profileName=[profile.firstName,profile.lastName].filter(Boolean).join(' ').trim() || profile.name || person.displayName || person.fullName || person.name || '';
                    return { id:idOf(person), profileName:profileName || 'Profile name unavailable', avatarUrl:profile.avatarUrl || person.avatarUrl || '' };
                }).filter((person:any)=>person.id);
                if (!cancelled) setAuthorCandidates(mutual);
            } catch (error) {
                console.error('Unable to load mutual friends for Creator Studio author selection', error);
                if (!cancelled) setAuthorCandidates([]);
            }
        })();
        return () => { cancelled = true; };
    }, [isOpen, userId, selectedType]);
    const options = [
        { id: 'post', label: 'Feed Post', icon: FileText, desc: 'Publish text, photos, polls and supported media.', color: 'bg-blue-500' },
        { id: 'video', label: 'Long Video', icon: Video, desc: 'Upload and publish a long-form video.', color: 'bg-indigo-500' },
        { id: 'reel', label: 'Short Reel', icon: Play, desc: 'Upload and publish a short video.', color: 'bg-pink-500' },
        { id: 'page', label: 'Official Page', icon: Layout, desc: 'Create a managed public page.', color: 'bg-orange-500' },
        { id: 'group', label: 'Community Group', icon: Users, desc: 'Create a community and manage members.', color: 'bg-green-500' },
        { id: 'channel', label: 'Broadcast Channel', icon: Radio, desc: 'Create a channel and manage subscribers.', color: 'bg-purple-500' },
    ];
    const close = () => { setSelectedType(null); setNotice(''); setFormError(''); setFormName(''); setFormDescription(''); setFormAvatarUrl(''); setFormCoverUrl(''); setFormBio(''); setTargetCountries([]); setAuthorIds([]); setAuthorSearch(''); setCountrySearch(''); setAuthorCandidates([]); setAuthorSearch(''); setCountrySearch(''); setFormVisibility('public'); onClose(); };
    const choose = (type: CreationType) => {
        setNotice('');
        setSelectedType(type);
        setFormName(''); setFormDescription(''); setFormAvatarUrl(''); setFormCoverUrl(''); setFormBio(''); setTargetCountries([]); setAuthorIds([]);
        if (type === 'group') setFormVisibility('private'); else setFormVisibility('public');
        if (type === 'video' || type === 'reel') { setVideoOpen(true); return; }
    };
    const isUnsupported = selectedType === 'page' || selectedType === 'group' || selectedType === 'channel';
    const createEntity = async () => {
        if (!selectedType || !isUnsupported || formBusy) return;
        if (formName.trim().length < 2) { setFormError('Enter a name with at least 2 characters.'); return; }
        setFormBusy(true); setFormError('');
        try {
            if (formDescription.trim().split(/\s+/).filter(Boolean).length > 750) { setFormError('Description must be 750 words or fewer.'); return; }
            if (formBio.trim().split(/\s+/).filter(Boolean).length > 100) { setFormError('Bio must be 100 words or fewer.'); return; }
            await api.post('/creator-studio/' + selectedType, { name: formName.trim(), description: formDescription.trim(), bio:formBio.trim(), avatarUrl: formAvatarUrl, coverUrl:formCoverUrl, visibility: formVisibility, targetCountries, authorIds });
            onSuccess?.(); close();
        } catch (error: any) {
            setFormError(error?.response?.data?.message || 'Could not create this space. Please try again.');
        } finally { setFormBusy(false); }
    };

    return <>
        <AnimatePresence>
            {isOpen && !videoOpen && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-5">
                    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={close} className="absolute inset-0 bg-black/60 backdrop-blur-sm"/>
                    <motion.div initial={{ opacity: 0, scale: .96, y: 12 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: .96 }} className={clsx("relative w-full max-w-3xl max-h-[92dvh] overflow-y-auto rounded-3xl border shadow-2xl", isDark ? "bg-[#0f172a] border-white/10" : "bg-white border-slate-200")}>
                        <header className={clsx("sticky top-0 z-10 flex items-center justify-between border-b px-5 py-4", isDark ? "bg-[#0f172a] border-white/10" : "bg-white border-slate-100")}>
                            <div className="flex items-center gap-3">
                                {selectedType && <button onClick={() => setSelectedType(null)} className="rounded-full p-2 hover:bg-slate-100 dark:hover:bg-slate-800"><ArrowLeft size={19}/></button>}
                                <div><h2 className={clsx("text-lg font-bold", isDark ? "text-white" : "text-slate-900")}>{selectedType === 'post' ? 'Create Feed Post' : isUnsupported ? 'Create ' + selectedType : 'Create on FemoSpace'}</h2><p className={clsx("text-xs", isDark ? "text-slate-400" : "text-slate-500")}>Publish using your FemoSpace account</p></div>
                            </div>
                            <button onClick={close} className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><X size={20}/></button>
                        </header>
                        <div className="p-4 sm:p-6">
                            {!selectedType ? <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{options.map(opt => <button key={opt.id} onClick={() => choose(opt.id as CreationType)} className={clsx("flex items-center gap-4 rounded-2xl border p-4 text-left transition-colors", isDark ? "border-white/10 bg-white/5 hover:bg-white/10" : "border-slate-100 bg-slate-50 hover:bg-blue-50")}>
                                <span className={clsx("flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-white", opt.color)}><opt.icon size={22}/></span><span className="min-w-0 flex-1"><strong className={clsx("block", isDark ? "text-white" : "text-slate-900")}>{opt.label}</strong><span className={clsx("mt-1 block text-xs", isDark ? "text-slate-400" : "text-slate-500")}>{opt.desc}</span></span><ChevronRight size={18} className="shrink-0 text-slate-400"/>
                            </button>)}</div> : selectedType === 'post' ? <PostComposer onSuccess={() => { onSuccess?.(); close(); }}/> : isUnsupported ? <div className="space-y-4">
                                <div className={clsx("rounded-2xl border p-4", isDark ? "border-white/10 bg-white/5 text-slate-300" : "border-slate-200 bg-slate-50 text-slate-600")}><p className="text-sm">{selectedType === 'page' ? 'Create a public identity for your brand, organization or public presence.' : selectedType === 'group' ? 'Create a community. Private groups require approval before people can join.' : 'Create a broadcast channel for your followers and subscribers.'}</p></div>
                                <label className="block text-sm font-semibold">Name<input value={formName} onChange={e=>setFormName(e.target.value)} maxLength={80} placeholder={selectedType === 'page' ? 'Page name' : selectedType === 'group' ? 'Group name' : 'Channel name'} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-slate-900 outline-none focus:border-blue-500"/></label>
                                <CreatorImageCropField label={selectedType === 'page' ? 'Page profile image' : selectedType === 'group' ? 'Group profile image' : 'Channel profile image'} shape="circle" value={formAvatarUrl} onCroppedFile={async file=>{setFormError('');try{const data=new FormData();data.append('file',file);const response=await api.post('/videos/upload',data);const url=response.data?.url||response.data?.fileUrl||response.data?.path||response.data?.location;if(!url)throw new Error('Upload returned no image URL');setFormAvatarUrl(url);}catch(error:any){setFormError(error?.response?.data?.message||error.message||'Could not upload profile image.');}}}/>
                                <CreatorImageCropField label="Cover image" shape="cover" value={formCoverUrl} onCroppedFile={async file=>{setFormError('');try{const data=new FormData();data.append('file',file);const response=await api.post('/videos/upload',data);const url=response.data?.url||response.data?.fileUrl||response.data?.path||response.data?.location;if(!url)throw new Error('Upload returned no image URL');setFormCoverUrl(url);}catch(error:any){setFormError(error?.response?.data?.message||error.message||'Could not upload cover image.');}}}/>
                                <label className="block text-sm font-semibold">Description <span className="font-normal text-slate-500">(up to 750 words)</span><textarea value={formDescription} onChange={e=>setFormDescription(e.target.value)} rows={4} placeholder="What is this space about?" className="mt-2 w-full resize-y rounded-xl border border-slate-200 bg-white px-4 py-3 text-slate-900 outline-none focus:border-blue-500"/><span className="text-xs font-normal text-slate-500">{formDescription.trim()?formDescription.trim().split(/\s+/).length:0}/750 words</span></label>
                                <label className="block text-sm font-semibold">Bio <span className="font-normal text-slate-500">(up to 100 words)</span><textarea value={formBio} onChange={e=>setFormBio(e.target.value)} rows={2} placeholder="A short introduction" className="mt-2 w-full resize-y rounded-xl border border-slate-200 bg-white px-4 py-3 text-slate-900 outline-none focus:border-blue-500"/><span className="text-xs font-normal text-slate-500">{formBio.trim()?formBio.trim().split(/\s+/).length:0}/100 words</span></label>
                                <label className="block text-sm font-semibold">Visibility<select value={formVisibility} onChange={e=>setFormVisibility(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-slate-900"><option value="public">Public</option><option value="private">Private</option><option value="hidden">Hidden / invite only</option></select></label>
                                <section className="rounded-xl border border-slate-200 p-3"><h3 className="font-semibold">Admin</h3><p className="mt-1 text-xs text-slate-500">You will be shown as the primary owner on your main account profile.</p><label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked readOnly/> Primary admin (you)</label></section>
                                <section className="rounded-xl border border-slate-200 p-3"><h3 className="font-semibold">Author control</h3><p className="mt-1 text-xs text-slate-500">Search your mutual friends by profile name and select up to five. Each person must approve before publishing.</p><label className="relative mt-3 block"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/><input value={authorSearch} onChange={e=>setAuthorSearch(e.target.value)} placeholder="Search friends by profile name…" className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-blue-500"/></label><div className="mt-3 max-h-56 space-y-2 overflow-y-auto">{[...authorCandidates.filter((friend:any)=>authorIds.includes(friend.id)),...authorCandidates.filter((friend:any)=>!authorIds.includes(friend.id)&&(!authorSearch.trim()||friend.profileName.trim().toLocaleLowerCase().startsWith(authorSearch.trim().toLocaleLowerCase())))].length ? [...authorCandidates.filter((friend:any)=>authorIds.includes(friend.id)),...authorCandidates.filter((friend:any)=>!authorIds.includes(friend.id)&&(!authorSearch.trim()||friend.profileName.trim().toLocaleLowerCase().startsWith(authorSearch.trim().toLocaleLowerCase())))].map((friend:any)=><label key={friend.id} className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-100 p-2.5 text-sm hover:border-blue-300"><input type="checkbox" checked={authorIds.includes(friend.id)} disabled={!authorIds.includes(friend.id)&&authorIds.length>=5} onChange={e=>setAuthorIds(old=>e.target.checked?[...old,friend.id].slice(0,5):old.filter(id=>id!==friend.id))}/><img src={friend.avatarUrl||('https://api.dicebear.com/7.x/initials/svg?seed='+encodeURIComponent(friend.profileName))} alt="" className="h-9 w-9 rounded-full object-cover"/><span className="min-w-0 flex-1 truncate font-medium">{friend.profileName}</span>{authorIds.includes(friend.id)&&<Check size={17} className="text-blue-600"/>}</label>) : <p className="py-3 text-sm text-slate-500">{authorCandidates.length?'No friends start with that profile name.':'No mutual friends found yet.'}</p>}</div><span className="text-xs text-slate-500">{authorIds.length}/5 selected</span></section>
                                <section className="rounded-xl border border-slate-200 p-3"><h3 className="font-semibold">Audience country</h3><p className="mb-2 mt-1 text-xs text-slate-500">Choose one country to prioritize. You can change it later.</p><label className="relative block"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/><input value={countrySearch} onChange={e=>setCountrySearch(e.target.value)} placeholder="Search all countries…" className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-blue-500"/></label><div className="mt-2 max-h-52 space-y-1 overflow-y-auto">{COUNTRIES.filter(country=>country.name.toLowerCase().includes(countrySearch.trim().toLowerCase())||country.code.toLowerCase().includes(countrySearch.trim().toLowerCase())).map(country=><button type="button" key={country.code} onClick={()=>setTargetCountries([country.code])} className={'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm '+(targetCountries[0]===country.code?'bg-blue-50 font-semibold text-blue-700':'hover:bg-slate-50')}><span className="text-lg">{country.flag}</span><span className="flex-1">{country.name}</span>{targetCountries[0]===country.code&&<Check size={17}/>}</button>)}</div><p className="mt-2 text-xs text-slate-500">{targetCountries.length?('Selected: '+(COUNTRIES.find(country=>country.code===targetCountries[0])?.flag||'')+' '+(COUNTRIES.find(country=>country.code===targetCountries[0])?.name||targetCountries[0])):'No priority country selected'}</p></section>
                                {formError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{formError}</p>}
                                <button type="button" disabled={formBusy} onClick={()=>void createEntity()} className="w-full rounded-xl bg-blue-600 px-4 py-3 font-bold text-white disabled:opacity-60">{formBusy ? 'Creating…' : 'Create ' + selectedType}</button>
                            </div> : null}
                        </div>
                    </motion.div>
                </div>
            )}
        </AnimatePresence>
        <VideoUpload isOpen={videoOpen} defaultType={selectedType === 'reel' ? 'reel' : 'video'} onClose={() => { setVideoOpen(false); setSelectedType(null); }} onSuccess={() => { setVideoOpen(false); setSelectedType(null); onSuccess?.(); }}/>
    </>;
};

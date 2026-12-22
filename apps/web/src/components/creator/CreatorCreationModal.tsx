import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, FileText, Video, Play, Layout, Users, Radio, ChevronRight, ArrowLeft, AlertCircle } from 'lucide-react';
import clsx from 'clsx';
import { useTheme } from '../../contexts/ThemeContext';
import { PostComposer } from '../posts/PostComposer';
import { VideoUpload } from '../videos/VideoUpload';
import api from '../../lib/api';
import { useAuth } from '../../contexts/AuthContext';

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
                const rows = (value: any) => Array.isArray(value?.data?.data) ? value.data.data : Array.isArray(value?.data) ? value.data : [];
                const followerRows = rows(followersRes);
                const followingRows = rows(followingRes);
                const followerIds = new Set(followerRows.map((r:any) => String(r.followerId?._id || r.followerId || '')));
                const mutual = followingRows.map((r:any) => r.followingId).filter((u:any) => u && followerIds.has(String(u._id || u.id || ''))).map((u:any) => ({ id:String(u._id || u.id), username:u.username || 'FemoSpace user', avatarUrl:u.profile?.avatarUrl || u.avatarUrl || '' }));
                if (!cancelled) setAuthorCandidates(mutual);
            } catch { if (!cancelled) setAuthorCandidates([]); }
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
    const close = () => { setSelectedType(null); setNotice(''); setFormError(''); setFormName(''); setFormDescription(''); setFormAvatarUrl(''); setFormCoverUrl(''); setFormBio(''); setTargetCountries([]); setAuthorIds([]); setAuthorCandidates([]); setFormVisibility('public'); onClose(); };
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
                                <label className="block text-sm font-semibold">{selectedType === 'page' ? 'Page profile image' : selectedType === 'group' ? 'Group profile image' : 'Channel profile image'}<input type="file" accept="image/*" onChange={async e=>{const file=e.target.files?.[0];if(!file)return;setFormError('');try{const data=new FormData();data.append('file',file);const response=await api.post('/videos/upload',data);const url=response.data?.url||response.data?.fileUrl||response.data?.path||response.data?.location;if(!url)throw new Error('Upload returned no image URL');setFormAvatarUrl(url);}catch(error:any){setFormError(error?.response?.data?.message||error.message||'Could not upload profile image.');}}} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-slate-700"/></label>{formAvatarUrl&&<img src={formAvatarUrl} alt="Profile preview" className="h-20 w-20 rounded-2xl border object-cover"/>}
                                <label className="block text-sm font-semibold">Cover image<input type="file" accept="image/*" onChange={async e=>{const file=e.target.files?.[0];if(!file)return;setFormError('');try{const data=new FormData();data.append('file',file);const response=await api.post('/videos/upload',data);const url=response.data?.url||response.data?.fileUrl||response.data?.path||response.data?.location;if(!url)throw new Error('Upload returned no image URL');setFormCoverUrl(url);}catch(error:any){setFormError(error?.response?.data?.message||error.message||'Could not upload cover image.');}}} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-slate-700"/></label>{formCoverUrl&&<img src={formCoverUrl} alt="Cover preview" className="h-28 w-full rounded-xl border object-cover"/>}
                                <label className="block text-sm font-semibold">Description <span className="font-normal text-slate-500">(up to 750 words)</span><textarea value={formDescription} onChange={e=>setFormDescription(e.target.value)} rows={4} placeholder="What is this space about?" className="mt-2 w-full resize-y rounded-xl border border-slate-200 bg-white px-4 py-3 text-slate-900 outline-none focus:border-blue-500"/><span className="text-xs font-normal text-slate-500">{formDescription.trim()?formDescription.trim().split(/\s+/).length:0}/750 words</span></label>
                                <label className="block text-sm font-semibold">Bio <span className="font-normal text-slate-500">(up to 100 words)</span><textarea value={formBio} onChange={e=>setFormBio(e.target.value)} rows={2} placeholder="A short introduction" className="mt-2 w-full resize-y rounded-xl border border-slate-200 bg-white px-4 py-3 text-slate-900 outline-none focus:border-blue-500"/><span className="text-xs font-normal text-slate-500">{formBio.trim()?formBio.trim().split(/\s+/).length:0}/100 words</span></label>
                                <label className="block text-sm font-semibold">Visibility<select value={formVisibility} onChange={e=>setFormVisibility(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-slate-900"><option value="public">Public</option><option value="private">Private</option><option value="hidden">Hidden / invite only</option></select></label>
                                <section className="rounded-xl border border-slate-200 p-3"><h3 className="font-semibold">Admin</h3><p className="mt-1 text-xs text-slate-500">You will be shown as the primary owner on your main account profile.</p><label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked readOnly/> Primary admin (you)</label></section>
                                <section className="rounded-xl border border-slate-200 p-3"><h3 className="font-semibold">Author control</h3><p className="mt-1 text-xs text-slate-500">Select up to five mutual friends. Each person must approve before publishing.</p><div className="mt-3 max-h-48 space-y-2 overflow-y-auto">{authorCandidates.length ? authorCandidates.map((friend:any)=><label key={friend.id} className="flex items-center gap-3 rounded-lg border border-slate-100 p-2 text-sm"><input type="checkbox" checked={authorIds.includes(friend.id)} disabled={!authorIds.includes(friend.id)&&authorIds.length>=5} onChange={e=>setAuthorIds(old=>e.target.checked?[...old,friend.id].slice(0,5):old.filter(id=>id!==friend.id))}/>{friend.avatarUrl&&<img src={friend.avatarUrl} alt="" className="h-8 w-8 rounded-full object-cover"/>}<span>{friend.username}</span></label>) : <p className="text-sm text-slate-500">No mutual friends found yet.</p>}</div><span className="text-xs text-slate-500">{authorIds.length}/5 selected</span></section>
                                <section className="rounded-xl border border-slate-200 p-3"><h3 className="font-semibold">Audience countries</h3><p className="mb-2 mt-1 text-xs text-slate-500">Choose countries to prioritize. Your content can still be shown to people in every country.</p><div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{[['LK','Sri Lanka'],['IN','India'],['US','United States'],['GB','United Kingdom'],['AU','Australia'],['CA','Canada'],['AE','United Arab Emirates'],['SG','Singapore'],['PK','Pakistan'],['BD','Bangladesh'],['MY','Malaysia'],['DE','Germany'],['FR','France'],['IT','Italy'],['JP','Japan'],['KR','South Korea'],['NZ','New Zealand'],['ZA','South Africa'],['NG','Nigeria'],['BR','Brazil'],['PH','Philippines'],['TH','Thailand'],['ID','Indonesia'],['SA','Saudi Arabia'],['QA','Qatar'],['KW','Kuwait']].map(([code,label])=><label key={code} className="flex items-center gap-2 text-xs"><input type="checkbox" checked={targetCountries.includes(code)} onChange={e=>setTargetCountries(old=>e.target.checked?[...old,code]:old.filter(v=>v!==code))}/>{label}</label>)}</div></section>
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

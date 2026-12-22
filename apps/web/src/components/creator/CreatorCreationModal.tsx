import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, FileText, Video, Play, Layout, Users, Radio, ChevronRight, ArrowLeft, AlertCircle } from 'lucide-react';
import clsx from 'clsx';
import { useTheme } from '../../contexts/ThemeContext';
import { PostComposer } from '../posts/PostComposer';
import { VideoUpload } from '../videos/VideoUpload';

interface CreatorCreationModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess?: () => void;
}
type CreationType = 'post' | 'video' | 'reel' | 'page' | 'group' | 'channel' | null;

export const CreatorCreationModal: React.FC<CreatorCreationModalProps> = ({ isOpen, onClose, onSuccess }) => {
    const { theme } = useTheme();
    const isDark = theme === 'dark';
    const [selectedType, setSelectedType] = useState<CreationType>(null);
    const [videoOpen, setVideoOpen] = useState(false);
    const [notice, setNotice] = useState('');
    const options = [
        { id: 'post', label: 'Feed Post', icon: FileText, desc: 'Publish text, photos, polls and supported media.', color: 'bg-blue-500' },
        { id: 'video', label: 'Long Video', icon: Video, desc: 'Upload and publish a long-form video.', color: 'bg-indigo-500' },
        { id: 'reel', label: 'Short Reel', icon: Play, desc: 'Upload and publish a short video.', color: 'bg-pink-500' },
        { id: 'page', label: 'Official Page', icon: Layout, desc: 'Create a managed public page.', color: 'bg-orange-500' },
        { id: 'group', label: 'Community Group', icon: Users, desc: 'Create a community and manage members.', color: 'bg-green-500' },
        { id: 'channel', label: 'Broadcast Channel', icon: Radio, desc: 'Create a channel and manage subscribers.', color: 'bg-purple-500' },
    ];
    const close = () => { setSelectedType(null); setNotice(''); onClose(); };
    const choose = (type: CreationType) => {
        setNotice('');
        setSelectedType(type);
        if (type === 'video' || type === 'reel') { setVideoOpen(true); return; }
    };
    const isUnsupported = selectedType === 'page' || selectedType === 'group' || selectedType === 'channel';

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
                            </button>)}</div> : selectedType === 'post' ? <PostComposer onSuccess={() => { onSuccess?.(); close(); }}/> : isUnsupported ? <div className={clsx("rounded-2xl border p-5", isDark ? "border-amber-500/20 bg-amber-500/10 text-amber-100" : "border-amber-200 bg-amber-50 text-amber-900")}><div className="flex items-center gap-2 font-semibold"><AlertCircle size={18}/>This feature is not connected to a working backend yet.</div><p className="mt-2 text-sm">No page, group or channel will be created until FemoSpace has the required ownership, membership, privacy and publishing APIs. This prevents showing a fake success message or losing your data.</p></div> : null}
                        </div>
                    </motion.div>
                </div>
            )}
        </AnimatePresence>
        <VideoUpload isOpen={videoOpen} defaultType={selectedType === 'reel' ? 'reel' : 'video'} onClose={() => { setVideoOpen(false); setSelectedType(null); }} onSuccess={() => { setVideoOpen(false); setSelectedType(null); onSuccess?.(); }}/>
    </>;
};

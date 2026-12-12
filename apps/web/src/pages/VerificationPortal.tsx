import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ShieldCheck, Phone, Mail, Star, Briefcase, ChevronRight, AlertCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { API_BASE_URL } from '../config';

type Status = { email?:{verified?:boolean;requestStatus?:string}; phone?:{verified?:boolean;requestStatus?:string}; kyc?:{requestStatus?:string} };
export const VerificationPortal = () => {
    const navigate = useNavigate();
    const { token } = useAuth();
    const [status,setStatus] = useState<Status>({});
    useEffect(()=>{
        let active=true;
        fetch(`${API_BASE_URL}/verification/status`,{headers:{Authorization:`Bearer ${token}`}})
            .then(r=>r.ok?r.json():Promise.reject(new Error('status unavailable')))
            .then(data=>{if(active)setStatus(data);})
            .catch(()=>{if(active)setStatus({});});
        return()=>{active=false;};
    },[token]);
    const label=(verified?:boolean,requestStatus?:string)=>{
        if(verified||requestStatus==='VERIFIED')return 'VERIFIED';
        if(requestStatus==='PENDING')return 'ACTION REQUIRED';
        if(requestStatus==='REJECTED')return 'REJECTED';
        return 'NOT REQUESTED';
    };
    const modules = [
        {id:'email-verify',title:'Email Verification',desc:'Confirm the registered email address using a six-digit code.',icon:<Mail className="text-blue-500"/>,status:label(status.email?.verified,status.email?.requestStatus),path:'/verify/contact?type=email'},
        {id:'phone-verify',title:'Phone Verification',desc:'Confirm your registered mobile number using an SMS code.',icon:<Phone className="text-emerald-500"/>,status:label(status.phone?.verified,status.phone?.requestStatus),path:'/verify/contact?type=phone'},
        {id:'id-verify',title:'Identity Verification',desc:'Submit an identity document and a camera selfie for administrator review.',icon:<ShieldCheck className="text-blue-500"/>,status:label(false,status.kyc?.requestStatus),path:'/monetization/kyc'},
        {id:'creator-verify',title:'Creator Certification',desc:'Get the exclusive star badge and unlock creator tools.',icon:<Star className="text-amber-500"/>,status:'AVAILABLE',path:'/creator-certification'},
        {id:'business-verify',title:'Business Verification',desc:'Verify your brand or company for commerce tools.',icon:<Briefcase className="text-indigo-500"/>,status:'NOT AVAILABLE',path:'#'}
    ];
    return (
        <div className="min-h-screen bg-black px-4 pb-20 pt-24 text-white">
            <div className="mx-auto max-w-4xl space-y-12">
                <div className="space-y-4 text-center">
                    <h1 className="text-4xl font-black uppercase italic tracking-tight">Verification Center</h1>
                    <p className="mx-auto max-w-lg font-medium text-white/40">Complete the verification tasks requested by FemoSpace administration.</p>
                </div>
                <div className="grid gap-6">
                    {modules.map((module,i)=>(
                        <motion.div key={module.id} initial={{opacity:0,y:20}} animate={{opacity:1,y:0}} transition={{delay:i*0.08}}
                            onClick={()=>module.path!=='#'&&navigate(module.path)}
                            className={`group flex flex-col items-center justify-between gap-6 rounded-[32px] border border-white/5 bg-neutral-900 p-6 transition-all md:flex-row md:p-8 ${module.path==='#'?'cursor-not-allowed opacity-60':'cursor-pointer hover:bg-neutral-800/60'}`}>
                            <div className="flex flex-col items-center gap-5 text-center md:flex-row md:text-left">
                                <div className="flex h-16 w-16 items-center justify-center rounded-3xl border border-white/10 bg-white/5 transition-transform group-hover:scale-110">{module.icon}</div>
                                <div><h3 className="text-xl font-black italic uppercase tracking-tight">{module.title}</h3><p className="mt-1 text-sm font-medium text-white/40">{module.desc}</p></div>
                            </div>
                            <div className="flex items-center gap-5"><span className={`rounded-full border px-4 py-1.5 text-[10px] font-black uppercase tracking-widest ${module.status==='VERIFIED'?'border-emerald-500/20 bg-emerald-500/10 text-emerald-400':module.status==='ACTION REQUIRED'?'border-amber-500/20 bg-amber-500/10 text-amber-300':'border-white/10 bg-white/5 text-white/50'}`}>{module.status.replace(/_/g,' ')}</span>{module.path!=='#'&&<ChevronRight className="text-white/20 transition-colors group-hover:text-white"/>}</div>
                        </motion.div>
                    ))}
                </div>
                <div className="flex gap-5 rounded-[32px] border border-blue-600/20 bg-blue-600/5 p-6 sm:p-8">
                    <AlertCircle className="shrink-0 text-blue-500" size={24}/>
                    <div className="space-y-2"><h4 className="text-sm font-black italic uppercase tracking-wider">Security information</h4><p className="text-[11px] font-medium leading-relaxed text-white/40">Only a valid OTP can verify your email or phone. KYC is verified only after an authorized administrator reviews the identity document and selfie. Uploading files alone does not approve KYC.</p></div>
                </div>
            </div>
        </div>
    );
};

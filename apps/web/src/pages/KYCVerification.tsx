import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, FileText, Loader2, ShieldCheck, Upload, X } from 'lucide-react';
import { kycService, KYCProfile } from '../services/kyc.service';

type KycView = KYCProfile & { documents?: { _id?:string; type:string; status?:string; uploadedAt?:string; originalName?:string }[]; requestedDocuments?:string[]; requestReason?:string; requestStatus?:string };
const documentLabels:Record<string,string> = {
  DRIVING_LICENSE_FRONT:'Driving License — Front', DRIVING_LICENSE_BACK:'Driving License — Back',
  PASSPORT:'Passport', NIC_FRONT:'National Identity Card — Front', NIC_BACK:'National Identity Card — Back',
  SELFIE:'Live selfie', TAX_FORM:'Tax Form', BANK_STATEMENT:'Bank Statement', UTILITY_BILL:'Utility Bill',
};
const statusText:Record<string,string> = {
  NOT_STARTED:'Not started', PENDING:'Pending', DOCUMENTS_SUBMITTED:'Documents submitted',
  ADDITIONAL_DOCUMENTS_REQUESTED:'Additional documents requested', IN_REVIEW:'Under review',
  APPROVED:'Verified', REJECTED:'Rejected', REQUIRES_RESUBMISSION:'Requires resubmission',
};
export const KYCVerification = () => {
  const [profile,setProfile] = useState<KycView|null>(null);
  const [identity,setIdentity] = useState<'DRIVING_LICENSE'|'PASSPORT'|'NIC'>('NIC');
  const [loading,setLoading] = useState(true);
  const [busy,setBusy] = useState('');
  const [error,setError] = useState('');
  const [message,setMessage] = useState('');
  const [cameraOpen,setCameraOpen] = useState(false);
  const [cameraMode,setCameraMode] = useState<'selfie'|'document'>('selfie');
  const [documentTarget,setDocumentTarget] = useState('');
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream|null>(null);
  const load = useCallback(async()=>{
    setLoading(true);setError('');
    try { const result=await kycService.getProfile() as KycView; setProfile(result); }
    catch(e:any){setError(e?.response?.data?.message||e?.message||'Could not load KYC status');}
    finally{setLoading(false);}
  },[]);
  useEffect(()=>{void load();},[load]);
  useEffect(()=>{
    if(!cameraOpen)return;
    let active=true;
    navigator.mediaDevices?.getUserMedia({video:{facingMode:cameraMode==='selfie'?'user':{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}},audio:false}).then(stream=>{
      if(!active){stream.getTracks().forEach(t=>t.stop());return;}
      streamRef.current=stream;
      if(videoRef.current){videoRef.current.srcObject=stream;void videoRef.current.play();}
    }).catch(()=>{setError('Camera access is required for the selfie. Allow camera permission and try again.');setCameraOpen(false);});
    return()=>{active=false;streamRef.current?.getTracks().forEach(t=>t.stop());streamRef.current=null;};
  },[cameraOpen,cameraMode]);
  const upload = async(type:string,file:File)=>{
    setBusy(type);setError('');setMessage('');
    try{await kycService.uploadDocument(type,file);setMessage(`${documentLabels[type]||type} uploaded securely. It is awaiting admin review.`);await load();}
    catch(e:any){setError(e?.response?.data?.message||e?.message||'Secure upload failed.');}
    finally{setBusy('');}
  };
  const openCamera = (mode:'selfie'|'document', target='') => {
    setError(''); setMessage(''); setCameraMode(mode); setDocumentTarget(target); setCameraOpen(true);
  };
  const closeCamera = () => {
    streamRef.current?.getTracks().forEach(t=>t.stop()); streamRef.current=null; setCameraOpen(false);
  };
  const captureLiveImage = async()=>{
    const video=videoRef.current;
    if(!video||!video.videoWidth){setError('Camera is not ready yet. Please wait a moment.');return;}
    const canvas=document.createElement('canvas');canvas.width=video.videoWidth;canvas.height=video.videoHeight;
    const context=canvas.getContext('2d');if(!context){setError('Could not capture image.');return;}
    context.drawImage(video,0,0,canvas.width,canvas.height);
    canvas.toBlob(async blob=>{
      if(!blob){setError('Could not capture image.');return;}
      const type=cameraMode==='selfie'?'SELFIE':documentTarget;
      const prefix=cameraMode==='selfie'?'selfie':documentTarget.toLowerCase().replaceAll('_','-');
      const file=new File([blob],`femospace-${prefix}-${Date.now()}.jpg`,{type:'image/jpeg'});
      closeCamera();
      await upload(type,file);
    },'image/jpeg',0.92);
  };
  const docs=profile?.documents||[];
  const has=(type:string)=>docs.some(doc=>doc.type===type);
  const identityUploads = identity==='DRIVING_LICENSE'?['DRIVING_LICENSE_FRONT','DRIVING_LICENSE_BACK']:identity==='PASSPORT'?['PASSPORT']:['NIC_FRONT','NIC_BACK'];
  const canUpload=profile?.requestStatus==='PENDING' && profile?.status!=='APPROVED';
  if(loading)return <div className="flex min-h-screen items-center justify-center bg-slate-50 text-slate-900 dark:bg-[#080d19] dark:text-white"><Loader2 className="animate-spin" size={36}/></div>;
  return <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 dark:bg-[#080d19] dark:text-white sm:py-12">
    <section className="mx-auto max-w-2xl space-y-6">
      <header className="text-center"><div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-100 to-indigo-100 text-blue-700 ring-1 ring-blue-200 dark:from-blue-500/20 dark:to-indigo-500/10 dark:text-blue-300 dark:ring-0"><ShieldCheck size={34}/></div><h1 className="text-3xl font-black">KYC Verification</h1><p className="mt-2 text-sm text-slate-600 dark:text-slate-400">Submit one valid identity document and a selfie taken with your camera. An administrator reviews every submission.</p></header>
      {profile&&<div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-white/10 dark:bg-[#111a2b] dark:shadow-none p-4"><div><p className="text-xs uppercase tracking-wider text-slate-600 dark:text-slate-500">Current status</p><p className="mt-1 font-bold">{statusText[profile.status]||profile.status}</p></div><span className={`rounded-full px-3 py-1 text-xs font-bold ${profile.status==='APPROVED'?'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300':'bg-amber-500/15 text-amber-200'}`}>{profile.status==='APPROVED'?'VERIFIED':profile.status||'PENDING'}</span></div>}
      {profile?.requestReason&&<div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-100">Admin note: {profile.requestReason}</div>}
      {error&&<p className="rounded-xl bg-rose-500/10 p-4 text-sm text-rose-300">{error}</p>}
      {message&&<p className="rounded-xl bg-emerald-500/10 p-4 text-sm text-emerald-300">{message}</p>}
      {!canUpload&&profile?.status!=='APPROVED'&&<div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-800 dark:border-amber-500/20 dark:bg-[#111a2b] dark:text-amber-100">There is no pending KYC request from an administrator. You can upload documents after FemoSpace Admin requests KYC verification.</div>}
      {profile?.status==='APPROVED'&&<div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-200"><CheckCircle2 className="mb-2" size={22}/>Your KYC has been approved by an administrator.</div>}
      {canUpload&&<div className="space-y-5 rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-white/10 dark:bg-[#111a2b] dark:shadow-none p-5 sm:p-7">
        <div><h2 className="flex items-center gap-2 text-lg font-black"><FileText size={20}/>1. Identity document</h2><p className="mt-1 text-xs text-slate-600 dark:text-slate-400">Choose one document type. Driving License and NIC require front and back images; Passport requires the identity page.</p></div>
        <div className="grid grid-cols-3 gap-2">{(['DRIVING_LICENSE','PASSPORT','NIC'] as const).map(type=><button key={type} onClick={()=>setIdentity(type)} className={`rounded-xl border px-2 py-3 text-xs font-bold ${identity===type?'border-blue-400 bg-blue-600 text-white':'border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-black/20 text-slate-700 dark:text-slate-300'}`}>{type==='DRIVING_LICENSE'?'Driving License':type==='PASSPORT'?'Passport':'NIC'}</button>)}</div>
        <div className="space-y-3">{identityUploads.map(type=><div key={type} className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-4 dark:border-white/15 dark:bg-black/20"><div className="mb-3 flex items-center justify-between gap-3"><span className="text-sm font-bold">{documentLabels[type]}</span>{has(type)&&<span className="rounded-full bg-emerald-100 px-2 py-1 text-[10px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">CAPTURED</span>}</div><p className="mb-3 text-xs text-slate-600 dark:text-slate-400">Use your phone camera to capture this document now. Previously saved photos cannot be selected here.</p><button type="button" onClick={()=>openCamera('document',type)} disabled={!!busy} className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white disabled:opacity-50">{busy===type?<Loader2 className="animate-spin" size={18}/>:<Camera size={18}/>} {has(type)?'Retake with camera':'Capture live with camera'}</button></div>)}</div>
        <div className="border-t border-slate-200 pt-5 dark:border-white/10"><h2 className="flex items-center gap-2 text-lg font-black"><Camera size={20}/>2. Selfie verification</h2><p className="mt-1 text-xs text-slate-600 dark:text-slate-400">Take a fresh selfie using your device camera. The admin will manually compare it with your identity document.</p>
          {!(cameraOpen&&cameraMode==='selfie')?<button onClick={()=>openCamera('selfie')} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 font-bold text-white"><Camera size={18}/>Open front camera for live selfie</button>:null}
          {has('SELFIE')&&<p className="mt-2 text-xs text-emerald-300">Selfie uploaded.</p>}
        </div>
        {cameraOpen&&<div className="space-y-3 rounded-2xl border border-blue-200 bg-blue-50 p-4 dark:border-blue-500/20 dark:bg-[#0d1728]"><div className="flex items-center justify-between gap-2"><div><h3 className="font-bold text-slate-900 dark:text-white">{cameraMode==='selfie'?'Live selfie camera':`Live document camera · ${documentLabels[documentTarget]||'Document'}`}</h3><p className="text-xs text-slate-600 dark:text-slate-400">Take a new photo now. Keep the full document inside the frame.</p></div><button type="button" onClick={closeCamera} className="rounded-lg p-2 text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-white/10"><X size={18}/></button></div><video ref={videoRef} autoPlay muted playsInline className="aspect-[4/3] w-full rounded-xl bg-black object-cover"/><div className="flex gap-2"><button type="button" onClick={()=>void captureLiveImage()} disabled={!!busy} className="flex-1 rounded-xl bg-emerald-600 px-4 py-3 font-bold text-white disabled:opacity-50"><Camera size={18} className="mr-2 inline"/>Capture and submit</button><button type="button" onClick={closeCamera} className="rounded-xl border border-slate-300 px-4 py-3 font-bold text-slate-700 dark:border-white/10 dark:text-slate-200">Cancel</button></div></div>}
      </div>}
      {canUpload&&(profile?.requestedDocuments?.length ?? 0)>0&&<div className="space-y-3 rounded-2xl border border-indigo-200 bg-indigo-50 p-5 dark:border-indigo-500/20 dark:bg-[#111a2b]"><h2 className="text-lg font-black">3. Additional documents requested by Admin</h2>{(profile.requestedDocuments ?? []).map(type=><label key={type} className="block rounded-xl border border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-black/20 p-4"><span className="mb-2 block text-sm font-bold">{documentLabels[type]||type}</span><span className="text-xs text-slate-600 dark:text-slate-400">{has(type)?'Previously uploaded':'Upload requested document'}</span><input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="mt-3 block w-full text-xs text-slate-700 dark:text-slate-300" disabled={!!busy} onChange={e=>{const file=e.target.files?.[0];if(file)void upload(type,file);e.currentTarget.value='';}}/></label>)}</div>}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-white/10 dark:bg-[#111a2b] dark:shadow-none p-5"><h2 className="mb-3 font-black">Submitted documents</h2>{docs.length?docs.map((doc,i)=><div key={doc._id||i} className="flex flex-wrap justify-between gap-2 border-b border-slate-100 dark:border-white/5 py-3 text-sm last:border-0"><span>{documentLabels[doc.type]||doc.type}</span><span className="text-xs text-slate-600 dark:text-slate-400">{doc.status||'PENDING'} · {doc.uploadedAt?new Date(doc.uploadedAt).toLocaleString():'—'}</span></div>):<p className="text-sm text-slate-600 dark:text-slate-500">No documents submitted yet.</p>}</div>
      <p className="text-center text-[11px] leading-relaxed text-slate-600 dark:text-slate-500">Documents are encrypted before being stored securely in MongoDB. They are visible only to you and authorized FemoSpace administrators. Uploads do not automatically approve KYC.</p>
      <button onClick={()=>void load()} className="w-full rounded-xl border border-white/10 px-4 py-3 text-sm font-bold text-slate-700 dark:text-slate-300 hover:bg-white/5">Refresh KYC status</button>
    </section>
  </main>;
};

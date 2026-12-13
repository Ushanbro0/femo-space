import { useCallback, useEffect, useRef, useState } from 'react';
import { FaceMesh } from '@mediapipe/face_mesh';
import { Camera, CheckCircle2, FileText, Loader2, ShieldCheck, X, RotateCcw, UploadCloud, Lightbulb, ScanLine, CircleCheck, CircleX } from 'lucide-react';
import { kycService, KYCProfile } from '../services/kyc.service';

type KycView = KYCProfile & { documents?: { _id?:string; type:string; status?:string; uploadedAt?:string; originalName?:string }[]; requestedDocuments?:string[]; requestReason?:string; requestStatus?:string };
type Quality = { good:boolean; light:boolean; sharp:boolean; documentPresent:boolean; facePresent:boolean; brightness:number; sharpness:number; message:string };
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
const initialQuality:Quality={good:false,light:false,sharp:false,documentPresent:false,facePresent:false,brightness:0,sharpness:0,message:'Position the camera and wait for the quality check.'};

/**
 * Conservative document-outline detector. A document capture is accepted only
 * when four long, straight, high-contrast edges form a plausible rectangle.
 * This is a capture-quality gate, not identity/authenticity verification.
 */
function detectDocumentOutline(data:Uint8ClampedArray,width:number,height:number):boolean {
  // Tolerant local-gradient quadrilateral detector. Edges are sampled with a
  // small neighbourhood so camera noise, perspective and slight rotation do
  // not make a genuine ID card flicker red.
  const gray=new Float32Array(width*height);
  for(let i=0,p=0;i<data.length;i+=4,p++) gray[p]=data[i]*0.299+data[i+1]*0.587+data[i+2]*0.114;
  const gx=new Float32Array(width*height),gy=new Float32Array(width*height);
  for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){
    const p=y*width+x;
    gx[p]=Math.abs(gray[p+1]-gray[p-1]);
    gy[p]=Math.abs(gray[p+width]-gray[p-width]);
  }
  const threshold=17;
  const verticalScore=(x:number,y1:number,y2:number)=>{
    let hits=0,total=0;
    for(let y=y1+3;y<y2-3;y+=2){
      let best=0;for(let dx=-3;dx<=3;dx++)best=Math.max(best,gx[y*width+x+dx]||0);
      if(best>threshold)hits++;total++;
    }
    return hits/Math.max(1,total);
  };
  const horizontalScore=(y:number,x1:number,x2:number)=>{
    let hits=0,total=0;
    for(let x=x1+3;x<x2-3;x+=2){
      let best=0;for(let dy=-3;dy<=3;dy++)best=Math.max(best,gy[(y+dy)*width+x]||0);
      if(best>threshold)hits++;total++;
    }
    return hits/Math.max(1,total);
  };
  const candidates=(axis:'x'|'y')=>{
    const max=axis==='x'?width:height,values:{pos:number;score:number}[]=[];
    for(let pos=Math.floor(max*0.06);pos<max*0.94;pos+=2){
      let hits=0,total=0;
      if(axis==='x'){
        for(let y=Math.floor(height*.12);y<height*.88;y+=3){let best=0;for(let d=-2;d<=2;d++)best=Math.max(best,gx[y*width+pos+d]||0);if(best>threshold)hits++;total++;}
      }else{
        for(let x=Math.floor(width*.08);x<width*.92;x+=3){let best=0;for(let d=-2;d<=2;d++)best=Math.max(best,gy[(pos+d)*width+x]||0);if(best>threshold)hits++;total++;}
      }
      values.push({pos,score:hits/Math.max(1,total)});
    }
    return values.sort((a,b)=>b.score-a.score).slice(0,16).map(v=>v.pos);
  };
  const xs=candidates('x'),ys=candidates('y');
  const corner=(x:number,y:number)=>{
    let vx=0,hy=0;
    for(let dy=-7;dy<=7;dy+=2)for(let dx=-7;dx<=7;dx+=2){
      const p=(y+dy)*width+(x+dx);if(p<0||p>=gray.length)continue;
      if(gx[p]>threshold)vx++;if(gy[p]>threshold)hy++;
    }
    return vx>=3&&hy>=3;
  };
  for(let i=0;i<xs.length;i++)for(let j=i+1;j<xs.length;j++){
    const left=Math.min(xs[i],xs[j]),right=Math.max(xs[i],xs[j]),w=right-left;
    if(w<width*.34||w>width*.94)continue;
    for(let a=0;a<ys.length;a++)for(let b=a+1;b<ys.length;b++){
      const top=Math.min(ys[a],ys[b]),bottom=Math.max(ys[a],ys[b]),h=bottom-top;
      if(h<height*.22||h>height*.88)continue;
      const ratio=w/h;if(ratio<1.05||ratio>2.25)continue;
      if(left<width*.025||right>width*.975||top<height*.025||bottom>height*.975)continue;
      const edges=[
        verticalScore(left,top,bottom),verticalScore(right,top,bottom),
        horizontalScore(top,left,right),horizontalScore(bottom,left,right),
      ];
      if(edges.every(score=>score>=.20)&&[
        corner(left,top),corner(right,top),corner(left,bottom),corner(right,bottom),
      ].filter(Boolean).length>=3)return true;
    }
  }
  return false;
}
function faceIsLargeAndCentered(landmarks:any[]|undefined):boolean {
  if(!landmarks||landmarks.length<100)return false;
  const xs=landmarks.map(p=>p.x),ys=landmarks.map(p=>p.y);
  const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
  const w=maxX-minX,h=maxY-minY,cx=(minX+maxX)/2,cy=(minY+maxY)/2;
  return w>=0.22&&h>=0.25&&w<=0.88&&h<=0.95&&cx>=0.2&&cx<=0.8&&cy>=0.2&&cy<=0.82;
}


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
  const [capturedFile,setCapturedFile] = useState<File|null>(null);
  const [capturedPreview,setCapturedPreview] = useState('');
  const [quality,setQuality] = useState<Quality>(initialQuality);
  const [autoReady,setAutoReady] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream|null>(null);
  const stableSinceRef = useRef<number|null>(null);
  const captureLockRef = useRef(false);
  const faceMeshRef = useRef<any>(null);
  const faceDetectedRef = useRef(false);
  const load = useCallback(async()=>{
    setLoading(true);setError('');
    try { const result=await kycService.getProfile() as KycView; setProfile(result); }
    catch(e:any){setError(e?.response?.data?.message||e?.message||'Could not load KYC status');}
    finally{setLoading(false);}
  },[]);
  useEffect(()=>{void load();},[load]);

  const stopStream=useCallback(()=>{
    streamRef.current?.getTracks().forEach(track=>track.stop());
    streamRef.current=null;
  },[]);
  const closeCamera=useCallback(()=>{
    stopStream();faceMeshRef.current?.close?.();faceMeshRef.current=null;faceDetectedRef.current=false;setCameraOpen(false);setCapturedFile(null);setCapturedPreview('');
    setQuality(initialQuality);setAutoReady(false);stableSinceRef.current=null;captureLockRef.current=false;
  },[stopStream]);

  const captureFromVideo=useCallback(()=>{
    const video=videoRef.current;
    if(!video||!video.videoWidth||captureLockRef.current)return;
    captureLockRef.current=true;
    const canvas=document.createElement('canvas');
    canvas.width=video.videoWidth;canvas.height=video.videoHeight;
    const context=canvas.getContext('2d');
    if(!context){captureLockRef.current=false;setError('Camera image could not be prepared.');return;}
    context.drawImage(video,0,0,canvas.width,canvas.height);
    canvas.toBlob(blob=>{
      if(!blob){captureLockRef.current=false;setError('Camera image could not be captured.');return;}
      const type=cameraMode==='selfie'?'SELFIE':documentTarget;
      const prefix=cameraMode==='selfie'?'selfie':documentTarget.toLowerCase().replace(/_/g,'-');
      const file=new File([blob],`femospace-${prefix}-${Date.now()}.jpg`,{type:'image/jpeg'});
      setCapturedFile(file);setCapturedPreview(URL.createObjectURL(file));setAutoReady(false);stopStream();
    },'image/jpeg',0.94);
  },[cameraMode,documentTarget,stopStream]);

  useEffect(()=>{
    if(!cameraOpen||capturedFile)return;
    let active=true;
    let timer:ReturnType<typeof setInterval>|undefined;
    let faceCheckBusy=false;
    navigator.mediaDevices?.getUserMedia({
      video:{facingMode:cameraMode==='selfie'?'user':{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}},
      audio:false,
    }).then(async stream=>{
      if(!active){stream.getTracks().forEach(t=>t.stop());return;}
      streamRef.current=stream;
      const video=videoRef.current;
      if(!video){stream.getTracks().forEach(t=>t.stop());return;}
      video.srcObject=stream;
      await video.play().catch(()=>{});
      if(cameraMode==='selfie'){
        // Use the documented FaceMesh send() initialization path and retry
        // from a second CDN. The old explicit initialize() call failed on
        // some Android browsers before the first camera frame was processed.
        const cdnBases=[
          'https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh@0.4.1633559619',
          'https://unpkg.com/@mediapipe/face_mesh@0.4.1633559619',
        ];
        let readyMesh:any=null;
        for(const base of cdnBases){
          if(!active)break;
          const candidate=new FaceMesh({locateFile:(file:string)=>`${base}/${file}`});
          candidate.setOptions({maxNumFaces:1,refineLandmarks:false,minDetectionConfidence:0.5,minTrackingConfidence:0.5});
          candidate.onResults((results:any)=>{
            const points=results?.multiFaceLandmarks?.[0];
            faceDetectedRef.current=faceIsLargeAndCentered(points);
          });
          try{
            await candidate.send({image:video});
            readyMesh=candidate;
            break;
          }catch{
            candidate.close?.();
          }
        }
        if(!active){readyMesh?.close?.();return;}
        if(!readyMesh){
          faceDetectedRef.current=false;
          setError('FemoSpace face detection could not load. Check mobile data/Wi-Fi, then reopen the selfie camera.');
          stream.getTracks().forEach(t=>t.stop());streamRef.current=null;
          return;
        }
        faceMeshRef.current=readyMesh;
      }else{
        faceDetectedRef.current=false;
      }
      const sample=document.createElement('canvas');
      sample.width=320;sample.height=240;
      const ctx=sample.getContext('2d',{willReadFrequently:true});
      timer=setInterval(async()=>{
        const v=videoRef.current;
        if(!active||!v||!ctx||!v.videoWidth||v.readyState<2)return;
        if(cameraMode==='selfie'&&faceMeshRef.current&&!faceCheckBusy){
          faceCheckBusy=true;
          try{await faceMeshRef.current.send({image:v});}catch{faceDetectedRef.current=false;}
          finally{faceCheckBusy=false;}
        }
        ctx.drawImage(v,0,0,sample.width,sample.height);
        const pixels=ctx.getImageData(0,0,sample.width,sample.height).data;
        let sum=0,count=0,edge=0,edgeCount=0,previous=-1;
        for(let y=4;y<236;y+=3){
          for(let x=4;x<316;x+=3){
            const i=(y*sample.width+x)*4;
            const gray=(pixels[i]*0.299+pixels[i+1]*0.587+pixels[i+2]*0.114);
            sum+=gray;count++;
            if(previous>=0){edge+=Math.abs(gray-previous);edgeCount++;}
            previous=gray;
          }
        }
        const brightness=sum/Math.max(1,count);
        const sharpness=edge/Math.max(1,edgeCount);
        const light=brightness>=42&&brightness<=220;
        const sharp=sharpness>=(cameraMode==='selfie'?4.5:5.2);
        const facePresent=cameraMode==='selfie'&&faceDetectedRef.current;
        const documentPresent=cameraMode==='document'&&detectDocumentOutline(pixels,sample.width,sample.height);
        const subjectPresent=cameraMode==='selfie'?facePresent:documentPresent;
        const good=light&&sharp&&subjectPresent;
        const message=!light?(brightness<42?'Too dark — move to brighter light.':'Too bright — avoid direct glare.')
          :!sharp?'Image looks blurry — hold your phone steady.'
          :cameraMode==='selfie'&&!facePresent?'No face detected — place one real human face inside the oval guide.'
          :cameraMode==='document'&&!documentPresent?'No identity document detected — show the full ID/passport, not a table or other object.'
          :'Subject detected and image quality looks good. Hold still for automatic capture.';
        setQuality({good,light,sharp,documentPresent,facePresent,brightness,sharpness,message});
        if(good){
          if(stableSinceRef.current===null)stableSinceRef.current=Date.now();
          if(Date.now()-stableSinceRef.current>=1800&&!captureLockRef.current){
            setAutoReady(true);
            captureLockRef.current=true;
            const full=document.createElement('canvas');
            full.width=v.videoWidth;full.height=v.videoHeight;
            const fullCtx=full.getContext('2d');
            if(fullCtx){
              fullCtx.drawImage(v,0,0,full.width,full.height);
              full.toBlob(blob=>{
                if(!blob){captureLockRef.current=false;return;}
                const type=cameraMode==='selfie'?'SELFIE':documentTarget;
                const prefix=cameraMode==='selfie'?'selfie':documentTarget.toLowerCase().replace(/_/g,'-');
                const file=new File([blob],`femospace-${prefix}-${Date.now()}.jpg`,{type:'image/jpeg'});
                setCapturedFile(file);setCapturedPreview(URL.createObjectURL(file));stopStream();
              },'image/jpeg',0.94);
            }else captureLockRef.current=false;
          }
        }else{stableSinceRef.current=null;setAutoReady(false);}
      },550);
    }).catch(()=>{
      if(active){setError('Camera access is required. Please allow camera permission in your browser and try again.');setCameraOpen(false);}
    });
    return()=>{active=false;if(timer)clearInterval(timer);faceMeshRef.current?.close?.();faceMeshRef.current=null;faceDetectedRef.current=false;stopStream();};
  },[cameraOpen,cameraMode,capturedFile,documentTarget,stopStream]);

  useEffect(()=>()=>{if(capturedPreview)URL.revokeObjectURL(capturedPreview);},[capturedPreview]);

  const upload = async(type:string,file:File)=>{
    setBusy(type);setError('');setMessage('');
    try{await kycService.uploadDocument(type,file);setMessage(`${documentLabels[type]||type} uploaded securely. It is awaiting admin review.`);await load();return true;}
    catch(e:any){setError(e?.response?.data?.message||e?.message||'Secure upload failed.');return false;}
    finally{setBusy('');}
  };
  const openCamera=(mode:'selfie'|'document',target='')=>{
    if(!canUpload){setError('FemoSpace Admin has not requested KYC verification for this account. Camera capture is disabled.');return;}
    setError('');setMessage('');setCameraMode(mode);setDocumentTarget(target);
    setCapturedFile(null);setCapturedPreview('');setQuality(initialQuality);
    stableSinceRef.current=null;captureLockRef.current=false;setAutoReady(false);setCameraOpen(true);
  };
  const submitCapture=async()=>{
    if(!canUpload){setError('KYC capture cannot be submitted because there is no active administrator request.');closeCamera();return;}
    if(!capturedFile)return;
    if(cameraMode==='document'){
      try{
        const bitmap=await createImageBitmap(capturedFile);
        const check=document.createElement('canvas');check.width=160;check.height=120;
        const ctx=check.getContext('2d',{willReadFrequently:true});
        if(!ctx){setError('Could not validate the captured document. Please retake it.');return;}
        ctx.drawImage(bitmap,0,0,160,120);bitmap.close();
        const frame=ctx.getImageData(0,0,160,120);
        if(!detectDocumentOutline(frame.data,160,120)){
          setError('No identity document was detected in this capture. A real, complete ID card or passport identity page must be visible. Please retake the photo.');
          return;
        }
      }catch{setError('Could not validate the document image. Please retake it.');return;}
    }
    const type=cameraMode==='selfie'?'SELFIE':documentTarget;
    if(await upload(type,capturedFile))closeCamera();
  };

  const docs=profile?.documents||[];
  const has=(type:string)=>docs.some(doc=>doc.type===type);
  const identityUploads=identity==='DRIVING_LICENSE'?['DRIVING_LICENSE_FRONT','DRIVING_LICENSE_BACK']:identity==='PASSPORT'?['PASSPORT']:['NIC_FRONT','NIC_BACK'];
  // Fail closed: only an explicit pending KYC request or a resubmission request may open the camera.
  // A newly-created NOT_STARTED profile is not permission to capture or submit documents.
  const canUpload=profile?.requestStatus==='PENDING'&&profile?.status!=='APPROVED'&&profile?.status!=='REJECTED';
  if(loading)return <div className="flex min-h-screen items-center justify-center bg-slate-50 text-slate-900 dark:bg-[#080d19] dark:text-white"><Loader2 className="animate-spin" size={36}/></div>;
  return <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 dark:bg-[#080d19] dark:text-white sm:py-12">
    <section className="mx-auto max-w-2xl space-y-6">
      <header className="text-center"><div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-100 to-indigo-100 text-blue-700 ring-1 ring-blue-200 dark:from-blue-500/20 dark:to-indigo-500/10 dark:text-blue-300 dark:ring-0"><ShieldCheck size={34}/></div><h1 className="text-3xl font-black">KYC Verification</h1><p className="mt-2 text-sm text-slate-600 dark:text-slate-400">Capture your identity document and a fresh selfie using the FemoSpace live camera. Each capture is checked before you submit it.</p></header>
      {profile&&<div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-[#111a2b] dark:shadow-none"><div><p className="text-xs uppercase tracking-wider text-slate-600 dark:text-slate-500">Current status</p><p className="mt-1 font-bold">{statusText[profile.status]||profile.status}</p></div><span className={`rounded-full px-3 py-1 text-xs font-bold ${profile.status==='APPROVED'?'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300':'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200'}`}>{profile.status==='APPROVED'?'VERIFIED':profile.status||'PENDING'}</span></div>}
      {profile?.requestReason&&<div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-100">Admin note: {profile.requestReason}</div>}
      {error&&<p className="rounded-xl bg-rose-500/10 p-4 text-sm text-rose-700 dark:text-rose-300">{error}</p>}
      {message&&<p className="rounded-xl bg-emerald-500/10 p-4 text-sm text-emerald-700 dark:text-emerald-300">{message}</p>}
      {!canUpload&&profile?.status!=='APPROVED'&&<div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-800 dark:border-amber-500/20 dark:bg-[#111a2b] dark:text-amber-100">There is no active KYC request from FemoSpace Admin. Live camera capture and document submission are disabled until an administrator requests verification.</div>}
      {profile?.status==='APPROVED'&&<div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-200"><CheckCircle2 className="mb-2" size={22}/>Your KYC has been approved by an administrator.</div>}
      {canUpload&&<div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#111a2b] dark:shadow-none sm:p-7">
        <div><h2 className="flex items-center gap-2 text-lg font-black"><FileText size={20}/>1. Identity document</h2><p className="mt-1 text-xs text-slate-600 dark:text-slate-400">Choose one document type. Driving License and NIC require front and back captures; Passport requires its identity page.</p></div>
        <div className="grid grid-cols-3 gap-2">{(['DRIVING_LICENSE','PASSPORT','NIC'] as const).map(type=><button key={type} onClick={()=>setIdentity(type)} className={`rounded-xl border px-2 py-3 text-xs font-bold ${identity===type?'border-blue-400 bg-blue-600 text-white':'border-slate-200 bg-slate-50 text-slate-700 dark:border-white/10 dark:bg-black/20 dark:text-slate-300'}`}>{type==='DRIVING_LICENSE'?'Driving License':type==='PASSPORT'?'Passport':'NIC'}</button>)}</div>
        <div className="space-y-3">{identityUploads.map(type=><div key={type} className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-4 dark:border-white/15 dark:bg-black/20"><div className="mb-3 flex items-center justify-between gap-3"><span className="text-sm font-bold">{documentLabels[type]}</span>{has(type)&&<span className="rounded-full bg-emerald-100 px-2 py-1 text-[10px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">CAPTURED</span>}</div><p className="mb-3 text-xs text-slate-600 dark:text-slate-400">Open the FemoSpace camera. The camera will check lighting and focus, then capture automatically when the image is clear.</p><button type="button" onClick={()=>openCamera('document',type)} disabled={!!busy} className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white disabled:opacity-50">{busy===type?<Loader2 className="animate-spin" size={18}/>:<Camera size={18}/>} {has(type)?'Retake with FemoSpace camera':'Open FemoSpace live camera'}</button></div>)}</div>
        <div className="border-t border-slate-200 pt-5 dark:border-white/10"><h2 className="flex items-center gap-2 text-lg font-black"><Camera size={20}/>2. Selfie verification</h2><p className="mt-1 text-xs text-slate-600 dark:text-slate-400">Use the front camera. Keep your face centered and hold still until the quality indicator turns green and captures your selfie.</p><button type="button" onClick={()=>openCamera('selfie')} disabled={!!busy} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 font-bold text-white disabled:opacity-50"><Camera size={18}/>Open FemoSpace live selfie camera</button>{has('SELFIE')&&<p className="mt-2 text-xs text-emerald-700 dark:text-emerald-300">Selfie captured and uploaded.</p>}</div>
      </div>}
      {canUpload&&(profile?.requestedDocuments?.length??0)>0&&<div className="space-y-3 rounded-2xl border border-indigo-200 bg-indigo-50 p-5 dark:border-indigo-500/20 dark:bg-[#111a2b]"><h2 className="text-lg font-black">3. Additional documents requested by Admin</h2>{(profile.requestedDocuments??[]).map(type=><div key={type} className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-black/20"><span className="mb-2 block text-sm font-bold">{documentLabels[type]||type}</span><span className="text-xs text-slate-600 dark:text-slate-400">{has(type)?'Previously captured':'Capture this document with the live camera'}</span><button type="button" onClick={()=>openCamera('document',type)} className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white"><Camera size={17}/>Open live camera</button></div>)}</div>}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#111a2b] dark:shadow-none"><h2 className="mb-3 font-black">Submitted documents</h2>{docs.length?docs.map((doc,i)=><div key={doc._id||i} className="flex flex-wrap justify-between gap-2 border-b border-slate-100 py-3 text-sm last:border-0 dark:border-white/5"><span>{documentLabels[doc.type]||doc.type}</span><span className="text-xs text-slate-600 dark:text-slate-400">{doc.status||'PENDING'} · {doc.uploadedAt?new Date(doc.uploadedAt).toLocaleString():'—'}</span></div>):<p className="text-sm text-slate-600 dark:text-slate-500">No documents submitted yet.</p>}</div>
      <p className="text-center text-[11px] leading-relaxed text-slate-600 dark:text-slate-500">Images are encrypted before being stored securely in MongoDB. Only authorized FemoSpace administrators can review identity documents. A clear capture does not itself approve KYC.</p>
      <button onClick={()=>void load()} className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm font-bold text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/5">Refresh KYC status</button>
    </section>

    {cameraOpen&&<div className="fixed inset-0 z-[9999] flex flex-col bg-[#070b14] text-white" role="dialog" aria-modal="true" aria-label="FemoSpace live verification camera">
      <header className="flex shrink-0 items-center justify-between border-b border-white/10 px-4 py-3 pt-[max(12px,env(safe-area-inset-top))]"><div><p className="text-[10px] font-bold uppercase tracking-[0.22em] text-blue-300">FemoSpace Secure Capture</p><h2 className="mt-1 text-base font-bold">{cameraMode==='selfie'?'Live selfie verification':documentLabels[documentTarget]||'Identity document'}</h2></div><button onClick={closeCamera} aria-label="Close camera" className="rounded-full bg-white/10 p-2.5 text-white"><X size={21}/></button></header>
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 overflow-y-auto px-4 py-4">
        <div className="w-full max-w-xl">
          <div className="mb-3 flex items-center justify-between gap-2"><div className="flex items-center gap-2 text-sm font-semibold"><ScanLine size={17} className="text-blue-300"/>{capturedFile?'Capture preview':'Align inside the guide'}</div><span className={`rounded-full px-3 py-1 text-xs font-bold ${capturedFile?'bg-emerald-500/20 text-emerald-300':quality.good?'bg-emerald-500/20 text-emerald-300':'bg-rose-500/20 text-rose-300'}`}>{capturedFile?'CAPTURED':quality.good?'GOOD QUALITY':'ADJUST CAMERA'}</span></div>
          <div className={`relative mx-auto w-full overflow-hidden border-2 border-white/15 bg-black shadow-2xl ${cameraMode==='selfie'?'aspect-[3/4] max-w-sm rounded-[2rem]':'aspect-[4/3] rounded-3xl'}`}>
            {capturedPreview?<img src={capturedPreview} alt="Captured verification preview" className="h-full w-full object-contain"/>:<video ref={videoRef} autoPlay muted playsInline className={`h-full w-full object-cover ${cameraMode==='selfie'?'scale-x-[-1]':''}`}/>}
            {!capturedFile&&<><div className={cameraMode==='selfie'?`pointer-events-none absolute left-[16%] right-[16%] top-[9%] bottom-[13%] rounded-[48%] border-[3px] border-dashed ${quality.good?'border-emerald-400':'border-rose-400'}`:`pointer-events-none absolute inset-[8%] rounded-2xl border-[3px] border-dashed ${quality.good?'border-emerald-400':'border-rose-400'}`}/><div className="pointer-events-none absolute inset-x-0 bottom-3 text-center"><span className="rounded-full bg-black/65 px-3 py-1.5 text-[11px] font-semibold text-white">{cameraMode==='selfie'?'Keep your full face inside the oval guide':'Fit all four document corners inside the frame'}</span></div></>}
          </div>
        </div>
        {!capturedFile?<div className="w-full max-w-xl space-y-3">
          <div className={`rounded-2xl border p-4 ${quality.good?'border-emerald-400/40 bg-emerald-400/10':'border-rose-400/40 bg-rose-400/10'}`}>
            <div className="flex items-center gap-2"><span className={`h-3 w-3 rounded-full ${quality.good?'bg-emerald-400 shadow-[0_0_12px_#34d399]':'bg-rose-500 shadow-[0_0_12px_#f43f5e]'}`}/><p className={`text-sm font-bold ${quality.good?'text-emerald-200':'text-rose-200'}`}>{quality.message}</p></div>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3"><div className="flex items-center gap-2 rounded-xl bg-black/20 p-2 text-xs">{quality.light?<CircleCheck className="text-emerald-400" size={16}/>:<CircleX className="text-rose-400" size={16}/>}Lighting {quality.light?'Good':'Needs adjustment'}</div><div className="flex items-center gap-2 rounded-xl bg-black/20 p-2 text-xs">{quality.sharp?<CircleCheck className="text-emerald-400" size={16}/>:<CircleX className="text-rose-400" size={16}/>}Focus {quality.sharp?'Clear':'Blurry'}</div>{cameraMode==='document'?<div className="flex items-center gap-2 rounded-xl bg-black/20 p-2 text-xs">{quality.documentPresent?<CircleCheck className="text-emerald-400" size={16}/>:<CircleX className="text-rose-400" size={16}/>}Identity document {quality.documentPresent?'Detected':'Not detected'}</div>:<div className="flex items-center gap-2 rounded-xl bg-black/20 p-2 text-xs">{quality.facePresent?<CircleCheck className="text-emerald-400" size={16}/>:<CircleX className="text-rose-400" size={16}/>}Human face {quality.facePresent?'Detected':'Not detected'}</div>}</div>
          </div>
          <div className="flex items-start gap-2 rounded-xl bg-white/5 p-3 text-xs leading-relaxed text-slate-300"><Lightbulb size={17} className="mt-0.5 shrink-0 text-amber-300"/>Use bright, even light. Avoid glare and shadows. Keep the whole document visible and hold your phone steady. Automatic capture starts after the quality stays green.</div>
          <p className="text-center text-[11px] text-slate-400">Automatic capture runs on this device. Review the image before submitting it to FemoSpace.</p>
        </div>:<div className="w-full max-w-xl space-y-3"><div className="rounded-2xl border border-emerald-400/30 bg-emerald-400/10 p-4"><div className="flex items-center gap-2 font-bold text-emerald-200"><CheckCircle2 size={19}/>Capture complete</div><p className="mt-1 text-xs text-emerald-100/80">Check that the image is readable and all required edges are visible. It has not been uploaded yet.</p></div><div className="grid grid-cols-2 gap-3"><button onClick={()=>{setCapturedFile(null);if(capturedPreview)URL.revokeObjectURL(capturedPreview);setCapturedPreview('');setQuality(initialQuality);stableSinceRef.current=null;captureLockRef.current=false;}} className="flex items-center justify-center gap-2 rounded-xl border border-white/15 px-3 py-3 text-sm font-bold"><RotateCcw size={17}/>Retake</button><button onClick={()=>void submitCapture()} disabled={!!busy} className="flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-3 py-3 text-sm font-bold text-[#062014] disabled:opacity-50">{busy?<Loader2 className="animate-spin" size={17}/>:<UploadCloud size={17}/>}Submit capture</button></div></div>}
      </div>
      <footer className="shrink-0 border-t border-white/10 px-4 py-3 pb-[max(12px,env(safe-area-inset-bottom))] text-center text-[10px] text-slate-500">FemoSpace · Secure identity verification · Encrypted upload</footer>
    </div>}
  </main>;
};

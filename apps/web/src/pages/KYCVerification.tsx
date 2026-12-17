import { useCallback, useEffect, useRef, useState } from 'react';

import { Camera, CheckCircle2, FileText, Loader2, ShieldCheck, X, RotateCcw, UploadCloud, Lightbulb, ScanLine, CircleCheck, CircleX } from 'lucide-react';
import { kycService, KYCProfile } from '../services/kyc.service';

// Load the MediaPipe legacy browser bundle directly. This avoids the
// Vite/ESM named-export mismatch that produced "FaceMesh is not a constructor"
// on Android Chrome. The bundle exposes the constructor on window.FaceMesh.
let faceMeshConstructorPromise: Promise<any> | null = null;
const loadFaceMeshConstructor = (): Promise<any> => {
  const w = window as any;
  if (typeof w.FaceMesh === 'function') return Promise.resolve(w.FaceMesh);
  if (!faceMeshConstructorPromise) {
    faceMeshConstructorPromise = (async () => {
      const cdns = [
        'https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh@0.4.1633559619/face_mesh.js',
        'https://unpkg.com/@mediapipe/face_mesh@0.4.1633559619/face_mesh.js',
      ];
      let lastError: any;
      for (const src of cdns) {
        try {
          await new Promise<void>((resolve, reject) => {
            const existing = document.querySelector(`script[data-femospace-facemesh="${src}"]`) as HTMLScriptElement | null;
            if (existing?.dataset.loaded === 'true' && typeof w.FaceMesh === 'function') return resolve();
            const script = existing || document.createElement('script');
            const timeout = window.setTimeout(() => reject(new Error('MediaPipe script load timed out')), 15000);
            const done = () => { window.clearTimeout(timeout); resolve(); };
            const fail = () => { window.clearTimeout(timeout); script.remove(); reject(new Error('Could not load MediaPipe FaceMesh script')); };
            script.onload = () => { script.dataset.loaded = 'true'; done(); };
            script.onerror = fail;
            if (!existing) {
              script.src = src;
              script.async = true;
              script.dataset.femospaceFacemesh = src;
              document.head.appendChild(script);
            }
          });
          if (typeof w.FaceMesh === 'function') return w.FaceMesh;
          throw new Error('MediaPipe script loaded but window.FaceMesh constructor is unavailable');
        } catch (error) { lastError = error; }
      }
      throw lastError || new Error('Unable to load MediaPipe FaceMesh');
    })().catch(error => {
      faceMeshConstructorPromise = null;
      throw error;
    });
  }
  return faceMeshConstructorPromise;
};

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
function detectDocumentOutline(data:Uint8ClampedArray,width:number,height:number,expectedType=''):boolean {
  // Lightweight on-device document-shape + printed-content check.
  // It is intentionally tolerant of ordinary phone cameras, but a random
  // textured object/table edge must not qualify as an identity document.
  const gray=new Float32Array(width*height);
  for(let i=0,p=0;i<data.length;i+=4,p++)gray[p]=data[i]*.299+data[i+1]*.587+data[i+2]*.114;
  const gx=(x:number,y:number)=>Math.abs(gray[y*width+x+1]-gray[y*width+x-1]);
  const gy=(x:number,y:number)=>Math.abs(gray[(y+1)*width+x]-gray[(y-1)*width+x]);
  const xs:{p:number;s:number}[]=[],ys:{p:number;s:number}[]=[];
  for(let x=Math.floor(width*.04);x<width*.96;x+=2){
    let hits=0,n=0;
    for(let y=Math.floor(height*.06);y<height*.94;y+=3){let g=0;for(let d=-2;d<=2;d++)g=Math.max(g,gx(x+d,y));if(g>15)hits++;n++;}
    xs.push({p:x,s:hits/Math.max(1,n)});
  }
  for(let y=Math.floor(height*.04);y<height*.96;y+=2){
    let hits=0,n=0;
    for(let x=Math.floor(width*.04);x<width*.96;x+=3){let g=0;for(let d=-2;d<=2;d++)g=Math.max(g,gy(x,y+d));if(g>15)hits++;n++;}
    ys.push({p:y,s:hits/Math.max(1,n)});
  }
  // Non-maximum suppression is essential on mobile: without it, the top
  // 24 positions often all come from the same strong card edge, so the
  // detector never even tests the opposite edge of a real licence/NIC.
  const spacedPeaks=(items:{p:number;s:number}[],minimumGap:number,limit:number)=>{
    const selected:{p:number;s:number}[]=[];
    for(const item of items.sort((a,b)=>b.s-a.s)){
      if(selected.every(chosen=>Math.abs(chosen.p-item.p)>=minimumGap)){
        selected.push(item);
        if(selected.length>=limit)break;
      }
    }
    return selected.map(item=>item.p);
  };
  const xCandidates=spacedPeaks(xs,Math.max(8,Math.floor(width*.055)),16);
  const yCandidates=spacedPeaks(ys,Math.max(6,Math.floor(height*.055)),16);
  const vScore=(x:number,t:number,b:number)=>{
    let hits=0,n=0;for(let y=t+4;y<b-4;y+=2){let g=0;for(let d=-2;d<=2;d++)g=Math.max(g,gx(x+d,y));if(g>15)hits++;n++;}
    return hits/Math.max(1,n);
  };
  const hScore=(y:number,l:number,r:number)=>{
    let hits=0,n=0;for(let x=l+4;x<r-4;x+=2){let g=0;for(let d=-2;d<=2;d++)g=Math.max(g,gy(x,y+d));if(g>15)hits++;n++;}
    return hits/Math.max(1,n);
  };
  const passport=expectedType==='PASSPORT';
  for(let i=0;i<xCandidates.length;i++)for(let j=i+1;j<xCandidates.length;j++){
    const left=Math.min(xCandidates[i],xCandidates[j]),right=Math.max(xCandidates[i],xCandidates[j]),w=right-left;
    if(w<width*.55||w>width*.94)continue;
    for(let a=0;a<yCandidates.length;a++)for(let b=a+1;b<yCandidates.length;b++){
      const top=Math.min(yCandidates[a],yCandidates[b]),bottom=Math.max(yCandidates[a],yCandidates[b]),h=bottom-top,ratio=w/h;
      if(h<height*.14||h>height*.58)continue;
      const centerX=(left+right)/(2*width),centerY=(top+bottom)/(2*height);
      if(centerX<.18||centerX>.82||centerY<.12||centerY>.88)continue;
      // ID cards are landscape; passport identity pages may be closer to square/portrait.
      if(passport?(ratio<.55||ratio>1.85):(ratio<1.30||ratio>1.90))continue;
      const sides=[vScore(left,top,bottom),vScore(right,top,bottom),hScore(top,left,right),hScore(bottom,left,right)];
      if(sides.some(s=>s<.40)||sides.reduce((sum,s)=>sum+s,0)/4<.50)continue;
      if((w*h)/(width*height)<.13)continue;
      // Look for several printed-text-like horizontal bands inside the document.
      // This helps reject tables, bags, clothing and other plain rectangular objects.
      let textRows=0,texture=0,samples=0;
      const innerL=left+Math.floor(w*.10),innerR=right-Math.floor(w*.10);
      for(let band=0;band<9;band++){
        const y=top+Math.floor(h*(.22+band*.07));
        let rowEdges=0,rowSamples=0;
        for(let x=innerL;x<innerR;x+=2){if(gx(x,y)>13)rowEdges++;rowSamples++;}
        const density=rowEdges/Math.max(1,rowSamples);
        if(density>.025&&density<.62)textRows++;
      }
      for(let y=top+Math.floor(h*.16);y<bottom-Math.floor(h*.14);y+=3){
        for(let x=innerL;x<innerR;x+=3){
          const g=gx(x,y)+gy(x,y);if(g>10)texture++;samples++;
        }
      }
      if(textRows>=4&&texture/Math.max(1,samples)>.065)return true;
    }
  }
  return false;
}
let tesseractModulePromise:Promise<any>|null=null;
let tesseractWorkerPromise:Promise<any>|null=null;
async function readDocumentText(blob:Blob):Promise<string>{
  // OCR is required in addition to a rectangular outline. Geometry/texture
  // alone falsely accepted tables, cloth and floor patterns as identity cards.
  if(!tesseractModulePromise){
    const importFromUrl=new Function('url','return import(url)') as (url:string)=>Promise<any>;
    tesseractModulePromise=importFromUrl('https://esm.sh/tesseract.js@5.1.1');
  }
  const Tesseract=await tesseractModulePromise;
  // Reuse one OCR worker instead of creating/downloading a worker for every
  // camera frame. This removes the repeated multi-second startup delay.
  if(!tesseractWorkerPromise){
    tesseractWorkerPromise=Tesseract.createWorker('eng',1).catch((error:any)=>{
      tesseractWorkerPromise=null;
      throw error;
    });
  }
  const worker=await tesseractWorkerPromise;
  const result=await worker.recognize(blob);
  return String(result?.data?.text||'').toUpperCase().replace(/[^A-Z0-9\s]/g,' ').replace(/\s+/g,' ').trim();
}
function hasExpectedDocumentText(text:string,expectedType:string):boolean{
  const words=text.split(/\s+/).filter(Boolean);
  if(words.length<4||text.replace(/\D/g,'').length<2)return false;
  const has=(...terms:string[])=>terms.some(term=>text.includes(term));
  if(expectedType==='DRIVING_LICENSE_FRONT')return has('DRIVING')&&has('LICENCE','LICENSE');
  if(expectedType==='DRIVING_LICENSE_BACK'){
    const evidence=['LICENCE','LICENSE','VALID','CLASS','CONDITION','RESTRICTION','MOTOR','VEHICLE','DRIVING','DATE'].filter(term=>text.includes(term)).length;
    return evidence>=2;
  }
  if(expectedType==='NIC_FRONT')return has('IDENTITY','NATIONAL')&&has('CARD','SRI LANKA');
  if(expectedType==='NIC_BACK'){
    const digits=text.replace(/\D/g,'').length;
    const alpha=words.join('').replace(/[^A-Z]/g,'').length;
    return digits>=8&&alpha>=5;
  }
  if(expectedType==='PASSPORT')return has('PASSPORT')&&(has('NAME','SURNAME','NATIONALITY','DATE')||words.length>=7);
  // Additional admin-requested supporting documents must still contain
  // substantial readable text; no blank/texture-only image is accepted.
  return words.length>=12&&text.replace(/\D/g,'').length>=3;
}
async function imageContainsDocument(blob:Blob,expectedType:string):Promise<boolean> {
  const bitmap=await createImageBitmap(blob);
  try {
    // Preserve camera aspect ratio and require a plausible document outline.
    const width=640;
    const height=Math.max(240,Math.round(width*bitmap.height/bitmap.width));
    const canvas=document.createElement('canvas');
    canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    if(!ctx)return false;
    ctx.drawImage(bitmap,0,0,width,height);
    if(!detectDocumentOutline(ctx.getImageData(0,0,width,height).data,width,height,expectedType))return false;
    // OCR does not need the full 1080p/4K camera frame. A normalized
    // 1280px copy is faster on mid-range Android phones and remains readable.
    const ocrWidth=Math.min(1280,bitmap.width);
    const ocrHeight=Math.max(240,Math.round(ocrWidth*bitmap.height/bitmap.width));
    const ocrCanvas=document.createElement('canvas');
    ocrCanvas.width=ocrWidth;ocrCanvas.height=ocrHeight;
    const ocrCtx=ocrCanvas.getContext('2d');
    if(!ocrCtx)return false;
    ocrCtx.drawImage(bitmap,0,0,ocrWidth,ocrHeight);
    const ocrBlob=await new Promise<Blob|null>(resolve=>ocrCanvas.toBlob(resolve,'image/jpeg',0.88));
    if(!ocrBlob)return false;
    const text=await readDocumentText(ocrBlob);
    return hasExpectedDocumentText(text,expectedType);
  } finally { bitmap.close(); }
}

function faceIsLargeAndCentered(landmarks:any[]|undefined):boolean {
  if(!landmarks||landmarks.length<100)return false;
  const xs=landmarks.map(p=>p.x),ys=landmarks.map(p=>p.y);
  const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
  const w=maxX-minX,h=maxY-minY,cx=(minX+maxX)/2,cy=(minY+maxY)/2;
  // Allow typical Android front-camera framing while still rejecting distant/background faces.
  return w>=0.045&&h>=0.08&&w<=0.99&&h<=0.995&&cx>=0.02&&cx<=0.98&&cy>=0.02&&cy<=0.98;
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
  const [cameraError,setCameraError] = useState('');
  const [cameraAspectRatio,setCameraAspectRatio] = useState(4/3);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream|null>(null);
  const stableSinceRef = useRef<number|null>(null);
  const captureLockRef = useRef(false);
  const faceMeshRef = useRef<any>(null);
  const faceDetectedRef = useRef(false);
  const faceHistoryRef = useRef<boolean[]>([]);
  const documentHistoryRef = useRef<boolean[]>([]);
  const documentOcrPresentRef=useRef(false);
  const documentOcrBusyRef=useRef(false);
  const documentOcrLastCheckRef=useRef(0);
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
    // Remove the stopped stream so Android Chrome cannot display a frozen
    // frame from an earlier camera attempt when a retry fails.
    const video=videoRef.current;
    if(video){video.pause();video.srcObject=null;}
  },[]);
  const closeCamera=useCallback(()=>{
    stopStream();faceMeshRef.current?.close?.();faceMeshRef.current=null;faceDetectedRef.current=false;faceHistoryRef.current=[];documentHistoryRef.current=[];documentOcrPresentRef.current=false;documentOcrBusyRef.current=false;documentOcrLastCheckRef.current=0;setCameraOpen(false);setCapturedFile(null);setCapturedPreview('');
    setQuality(initialQuality);setAutoReady(false);setCameraError('');setCameraAspectRatio(4/3);stableSinceRef.current=null;captureLockRef.current=false;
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
    canvas.toBlob(async blob=>{
      if(!blob){captureLockRef.current=false;setError('Camera image could not be captured.');return;}
      if(cameraMode==='document'){
        let valid=false;
        try{valid=await imageContainsDocument(blob,documentTarget);}catch{valid=false;}
        if(!valid){
          captureLockRef.current=false;
          setError('A complete identity document was not detected. Place the actual ID/passport inside the guide and try again.');
          return;
        }
      }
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
    let startupStage='requesting camera';
    if(!navigator.mediaDevices?.getUserMedia){
      setCameraError('This browser does not provide secure camera access. Open FemoSpace in the latest Chrome browser over HTTPS and allow camera permission.');
      return ()=>{active=false;stopStream();};
    }
    navigator.mediaDevices.getUserMedia({
      video:{facingMode:cameraMode==='selfie'?'user':{ideal:'environment'},width:{ideal:1280},height:{ideal:720}},
      audio:false,
    }).then(async stream=>{
      startupStage='attaching camera stream';
      if(!active){stream.getTracks().forEach(t=>t.stop());return;}
      streamRef.current=stream;
      const video=videoRef.current;
      if(!video){stream.getTracks().forEach(t=>t.stop());return;}
      video.srcObject=stream;
      startupStage='starting camera preview';
      try{await video.play();}catch{
        setCameraError('The camera preview could not start. Check browser camera permission and tap Try camera again.');
        stream.getTracks().forEach(t=>t.stop());streamRef.current=null;return;
      }
      startupStage='waiting for camera frame';
      // Wait for a real decoded camera frame before initializing FaceMesh.
      // Starting inference while videoWidth is still zero made Android selfie
      // startup fail intermittently and bounce users out of the capture flow.
      let frameReady=false;
      for(let attempt=0;attempt<30&&active;attempt++){
        if(video.readyState>=2&&video.videoWidth>0&&video.videoHeight>0){frameReady=true;break;}
        await new Promise(resolve=>window.setTimeout(resolve,100));
      }
      if(!active)return;
      if(!frameReady){
        setCameraError('The camera did not provide a video frame. Close other camera apps, check permission, then retry.');
        stream.getTracks().forEach(t=>t.stop());streamRef.current=null;return;
      }
      // Match the document preview viewport to the camera sensor orientation.
      // Many Android rear cameras provide portrait frames even when the guide
      // was landscape; object-contain inside a 4:3 box created huge black bars.
      if(cameraMode==='document')setCameraAspectRatio(video.videoWidth/video.videoHeight);
      startupStage='preparing face-detection frame';
      // Run face inference on a small, aspect-ratio-preserving frame. Sending
      // the full 720p/1080p camera stream to FaceMesh every half-second can
      // stall WebGL/WASM on older Android phones (including Android 8.x).
      const faceInputCanvas=document.createElement('canvas');
      faceInputCanvas.width=480;
      faceInputCanvas.height=Math.max(270,Math.round(480*video.videoHeight/video.videoWidth));
      const faceInputContext=faceInputCanvas.getContext('2d');
      if(cameraMode==='selfie'&&!faceInputContext){
        setCameraError('Face detection could not prepare the camera frame. Please reload FemoSpace and try again.');
        stream.getTracks().forEach(t=>t.stop());streamRef.current=null;return;
      }
      if(cameraMode==='selfie'){
        startupStage='initializing MediaPipe FaceMesh';
        // Use a lightweight camera frame for FaceMesh and retry from a second CDN.
        const cdnBases=[
          'https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh@0.4.1633559619',
          'https://unpkg.com/@mediapipe/face_mesh@0.4.1633559619',
        ];
        let readyMesh:any=null;
        let FaceMeshCtor:any;
        try {
          startupStage='loading MediaPipe FaceMesh browser runtime';
          FaceMeshCtor=await loadFaceMeshConstructor();
        } catch (loadError:any) {
          throw new Error(`MediaPipe runtime load failed: ${loadError?.message||loadError}`);
        }
        for(const base of cdnBases){
          if(!active)break;
          const candidate=new FaceMeshCtor({locateFile:(file:string)=>`${base}/${file}`});
          startupStage='configuring MediaPipe FaceMesh';
          candidate.setOptions({maxNumFaces:1,refineLandmarks:false,selfieMode:true,minDetectionConfidence:0.35,minTrackingConfidence:0.35});
          startupStage='registering face-detection callback';
          candidate.onResults((results:any)=>{
            const points=results?.multiFaceLandmarks?.[0];
            const detected=faceIsLargeAndCentered(points);
            faceHistoryRef.current=[...faceHistoryRef.current,detected].slice(-3);
            // Ignore one-frame MediaPipe tracking drops on Android front cameras.
            faceDetectedRef.current=faceHistoryRef.current.some(Boolean);
          });
          try{
            startupStage='running first face-detection frame';
            faceInputContext!.drawImage(video,0,0,faceInputCanvas.width,faceInputCanvas.height);
            await candidate.send({image:faceInputCanvas});
            readyMesh=candidate;
            break;
          }catch{
            candidate.close?.();
          }
        }
        if(!active){readyMesh?.close?.();return;}
        if(!readyMesh){
          faceDetectedRef.current=false;
          setCameraError('FemoSpace face detection could not start. Check your internet connection and tap Try camera again.');
          stream.getTracks().forEach(t=>t.stop());streamRef.current=null;
          return;
        }
        faceMeshRef.current=readyMesh;
        startupStage='starting image-quality checks';
      }else{
        faceDetectedRef.current=false;
      }
      const sample=document.createElement('canvas');
      sample.width=320;
      // Keep portrait/landscape sensor geometry intact for document detection.
      sample.height=Math.max(180,Math.round(320*video.videoHeight/video.videoWidth));
      const ctx=sample.getContext('2d',{willReadFrequently:true});
      timer=setInterval(async()=>{
        const v=videoRef.current;
        if(!active||!v||!ctx||!v.videoWidth||v.readyState<2)return;
        if(cameraMode==='selfie'&&faceMeshRef.current&&!faceCheckBusy){
          faceCheckBusy=true;
          try{
            faceInputContext?.drawImage(v,0,0,faceInputCanvas.width,faceInputCanvas.height);
            await faceMeshRef.current.send({image:faceInputCanvas});
          }catch{faceDetectedRef.current=false;}
          finally{faceCheckBusy=false;}
        }
        ctx.drawImage(v,0,0,sample.width,sample.height);
        const pixels=ctx.getImageData(0,0,sample.width,sample.height).data;
        let sum=0,count=0,edge=0,edgeCount=0;
        const grayAt=(x:number,y:number)=>{const i=(y*sample.width+x)*4;return pixels[i]*.299+pixels[i+1]*.587+pixels[i+2]*.114;};
        for(let y=3;y<sample.height-3;y+=3){
          for(let x=3;x<sample.width-3;x+=3){
            const gray=grayAt(x,y);sum+=gray;count++;
            // Real local horizontal/vertical gradients; avoid row-wrap jumps
            // that made the old focus score unstable on mobile camera frames.
            edge+=Math.abs(grayAt(x+1,y)-grayAt(x-1,y));
            edge+=Math.abs(grayAt(x,y+1)-grayAt(x,y-1));
            edgeCount+=2;
          }
        }
        const brightness=sum/Math.max(1,count);
        const sharpness=edge/Math.max(1,edgeCount);
        const light=brightness>=18&&brightness<=245;
        const sharp=sharpness>=(cameraMode==='selfie'?0.45:1.65);
        const rawFacePresent=cameraMode==='selfie'&&faceDetectedRef.current;
        const rawDocumentPresent=cameraMode==='document'&&detectDocumentOutline(pixels,sample.width,sample.height,documentTarget);
        if(cameraMode==='document'){
          documentHistoryRef.current=[...documentHistoryRef.current,rawDocumentPresent].slice(-4);
          const outlineStable=documentHistoryRef.current.filter(Boolean).length>=2;
          if(!outlineStable){
            documentOcrPresentRef.current=false;
          }else if(!documentOcrBusyRef.current&&Date.now()-documentOcrLastCheckRef.current>1400){
            // A rectangle is only a candidate. Keep the status RED until OCR
            // recognizes text expected on the selected Sri Lankan document.
            documentOcrBusyRef.current=true;
            documentOcrLastCheckRef.current=Date.now();
            const ocrCanvas=document.createElement('canvas');
            const ocrScale=Math.min(1,960/v.videoWidth);ocrCanvas.width=Math.round(v.videoWidth*ocrScale);ocrCanvas.height=Math.round(v.videoHeight*ocrScale);
            const ocrContext=ocrCanvas.getContext('2d');
            if(ocrContext){
              ocrContext.drawImage(v,0,0,ocrCanvas.width,ocrCanvas.height);
              ocrCanvas.toBlob(async blob=>{
                try{documentOcrPresentRef.current=!!blob&&await imageContainsDocument(blob,documentTarget);}
                catch{documentOcrPresentRef.current=false;}
                finally{documentOcrBusyRef.current=false;}
              },'image/jpeg',0.88);
            }else documentOcrBusyRef.current=false;
          }
        }
        const facePresent=rawFacePresent;
        // OCR-confirmed document text, not an outline/texture, is required
        // before the green indicator or automatic capture can activate.
        const documentPresent=cameraMode==='document'&&documentOcrPresentRef.current;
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
          if(Date.now()-stableSinceRef.current>=950&&!captureLockRef.current){
            captureLockRef.current=true;
            const full=document.createElement('canvas');
            full.width=v.videoWidth;full.height=v.videoHeight;
            const fullCtx=full.getContext('2d');
            if(fullCtx){
              fullCtx.drawImage(v,0,0,full.width,full.height);
              full.toBlob(async blob=>{
                if(!blob){captureLockRef.current=false;return;}
                const type=cameraMode==='selfie'?'SELFIE':documentTarget;
                const prefix=cameraMode==='selfie'?'selfie':documentTarget.toLowerCase().replace(/_/g,'-');
                const file=new File([blob],`femospace-${prefix}-${Date.now()}.jpg`,{type:'image/jpeg'});
                // A green quality lamp alone is not enough: re-check the actual
                // full-resolution capture before showing CAPTURED or enabling Submit.
                if(cameraMode==='document'){
                  let valid=false;
                  try{valid=await imageContainsDocument(blob,documentTarget);}catch{valid=false;}
                  if(!valid){
                    captureLockRef.current=false;stableSinceRef.current=null;setAutoReady(false);
                    setQuality(q=>({...q,good:false,documentPresent:false,message:'Document check failed on the final photo. Reposition the full card inside the guide and hold steady.'}));
                    return;
                  }
                }
                setAutoReady(true);setCapturedFile(file);setCapturedPreview(URL.createObjectURL(file));stopStream();
              },'image/jpeg',0.94);
            }else captureLockRef.current=false;
          }
        }else{stableSinceRef.current=null;setAutoReady(false);}
      },550);
    }).catch((cameraStartError:any)=>{
      if(active){
        const reason=cameraStartError?.message||cameraStartError?.name||'Unknown error';
        // Stop every partially-started resource. The previous handler left
        // the stream attached, so Android kept showing a frozen camera frame.
        if(timer)clearInterval(timer);
        faceMeshRef.current?.close?.();faceMeshRef.current=null;
        streamRef.current?.getTracks().forEach(track=>track.stop());streamRef.current=null;
        const video=videoRef.current;
        if(video){video.pause();video.srcObject=null;}
        faceDetectedRef.current=false;
        setQuality(initialQuality);
        setCameraError(`Selfie camera setup failed during ${startupStage}: ${reason}. Tap Try camera again. If it repeats, this stage identifies the failing component.`);
      }
    });
    return()=>{active=false;if(timer)clearInterval(timer);faceMeshRef.current?.close?.();faceMeshRef.current=null;faceDetectedRef.current=false;stopStream();};
  },[cameraOpen,cameraMode,capturedFile,documentTarget,stopStream]);

  useEffect(()=>()=>{if(capturedPreview)URL.revokeObjectURL(capturedPreview);},[capturedPreview]);

  const upload = async(type:string,file:File)=>{
    setBusy(type);setError('');setMessage('Uploading securely to FemoSpace…');
    try{
      await kycService.uploadDocument(type,file);
      setMessage(`${documentLabels[type]||type} uploaded successfully. Returning to your KYC page…`);
      // Upload success is authoritative. A later status-refresh failure must
      // not turn a successful upload into a false failure or keep the camera open.
      void load().catch(()=>undefined);
      return true;
    }catch(e:any){
      setMessage('');
      setError(e?.response?.data?.message||e?.response?.data?.error||e?.message||'Secure upload failed. Please try again.');
      return false;
    }finally{setBusy('');}
  };
  const openCamera=(mode:'selfie'|'document',target='')=>{
    if(!canUpload){setError('FemoSpace Admin has not requested KYC verification for this account. Camera capture is disabled.');return;}
    setError('');setMessage('');setCameraError('');setCameraMode(mode);setDocumentTarget(target);
    setCapturedFile(null);setCapturedPreview('');setQuality(initialQuality);setCameraAspectRatio(4/3);
    stableSinceRef.current=null;captureLockRef.current=false;faceHistoryRef.current=[];documentHistoryRef.current=[];documentOcrPresentRef.current=false;documentOcrBusyRef.current=false;documentOcrLastCheckRef.current=0;setAutoReady(false);setCameraOpen(true);
  };
  const submitCapture=async()=>{
    if(!canUpload){setError('KYC capture cannot be submitted because there is no active administrator request.');closeCamera();return;}
    if(!capturedFile)return;
    if(cameraMode==='document'){
      try{
        if(!(await imageContainsDocument(capturedFile,documentTarget))){
          setError('No complete identity document was detected. A real ID card/passport page must be fully visible inside the guide. Please retake the photo.');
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
          <div style={cameraMode==='document'?{aspectRatio:cameraAspectRatio,height:`min(44vh, ${100/cameraAspectRatio}vw)`,maxWidth:'100%'}:undefined} className={`relative mx-auto overflow-hidden border-2 border-white/15 bg-black shadow-2xl ${cameraMode==='selfie'?'w-full aspect-[3/4] max-w-sm rounded-[2rem]':'w-auto rounded-3xl'}`}>
            {capturedPreview?<img src={capturedPreview} alt="Captured verification preview" className="h-full w-full object-contain"/>:<video ref={videoRef} autoPlay muted playsInline className={`h-full w-full object-contain bg-black ${cameraMode==='selfie'?'scale-x-[-1]':''}`}/>}
            {!capturedFile&&<><div className={cameraMode==='selfie'?`pointer-events-none absolute left-[16%] right-[16%] top-[9%] bottom-[13%] rounded-[48%] border-[3px] border-dashed ${quality.good?'border-emerald-400':'border-rose-400'}`:`pointer-events-none absolute ${cameraAspectRatio<1?'left-[7%] right-[7%] top-[34%] bottom-[34%]':'inset-[8%]'} rounded-2xl border-[3px] border-dashed ${quality.good?'border-emerald-400':'border-rose-400'}`}/><div className="pointer-events-none absolute inset-x-0 bottom-3 text-center"><span className="rounded-full bg-black/65 px-3 py-1.5 text-[11px] font-semibold text-white">{cameraMode==='selfie'?'Keep your full face inside the oval guide':'Fit all four document corners inside the frame'}</span></div></>}
          </div>
        </div>
        {cameraError&&!capturedFile&&<div className="w-full max-w-xl rounded-2xl border border-rose-400/40 bg-rose-400/10 p-4 text-sm text-rose-100"><p>{cameraError}</p><button type="button" onClick={()=>{setCameraError('');setQuality(initialQuality);stableSinceRef.current=null;captureLockRef.current=false;setCameraOpen(false);window.setTimeout(()=>setCameraOpen(true),80);}} className="mt-3 rounded-xl bg-rose-500 px-4 py-2 font-bold text-white">Try camera again</button></div>}
        {!capturedFile?<div className="w-full max-w-xl space-y-3">
          <div className={`rounded-2xl border p-4 ${quality.good?'border-emerald-400/40 bg-emerald-400/10':'border-rose-400/40 bg-rose-400/10'}`}>
            <div className="flex items-center gap-2"><span className={`h-3 w-3 rounded-full ${quality.good?'bg-emerald-400 shadow-[0_0_12px_#34d399]':'bg-rose-500 shadow-[0_0_12px_#f43f5e]'}`}/><p className={`text-sm font-bold ${quality.good?'text-emerald-200':'text-rose-200'}`}>{quality.message}</p></div>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3"><div className="flex items-center gap-2 rounded-xl bg-black/20 p-2 text-xs">{quality.light?<CircleCheck className="text-emerald-400" size={16}/>:<CircleX className="text-rose-400" size={16}/>}Lighting {quality.light?'Good':'Needs adjustment'}</div><div className="flex items-center gap-2 rounded-xl bg-black/20 p-2 text-xs">{quality.sharp?<CircleCheck className="text-emerald-400" size={16}/>:<CircleX className="text-rose-400" size={16}/>}Focus {quality.sharp?'Clear':'Blurry'}</div>{cameraMode==='document'?<div className="flex items-center gap-2 rounded-xl bg-black/20 p-2 text-xs">{quality.documentPresent?<CircleCheck className="text-emerald-400" size={16}/>:<CircleX className="text-rose-400" size={16}/>}Identity document {quality.documentPresent?'Detected':'Not detected'}</div>:<div className="flex items-center gap-2 rounded-xl bg-black/20 p-2 text-xs">{quality.facePresent?<CircleCheck className="text-emerald-400" size={16}/>:<CircleX className="text-rose-400" size={16}/>}Human face {quality.facePresent?'Detected':'Not detected'}</div>}</div>
          </div>
          <div className="flex items-start gap-2 rounded-xl bg-white/5 p-3 text-xs leading-relaxed text-slate-300"><Lightbulb size={17} className="mt-0.5 shrink-0 text-amber-300"/>Use bright, even light. Avoid glare and shadows. Keep the whole document visible and hold your phone steady. Automatic capture starts after the quality stays green.</div>
          <p className="text-center text-[11px] text-slate-400">Automatic capture runs on this device. Review the image before submitting it to FemoSpace.</p>
        </div>:<div className="w-full max-w-xl space-y-3"><div className="rounded-2xl border border-emerald-400/30 bg-emerald-400/10 p-4"><div className="flex items-center gap-2 font-bold text-emerald-200"><CheckCircle2 size={19}/>Capture complete</div><p className="mt-1 text-xs text-emerald-100/80">{busy?'Uploading your verified capture. Please keep this page open…':'Check that the image is readable and all required edges are visible. Submit to upload and return to your KYC page.'}</p></div><div className="grid grid-cols-2 gap-3"><button onClick={()=>{setCapturedFile(null);if(capturedPreview)URL.revokeObjectURL(capturedPreview);setCapturedPreview('');setQuality(initialQuality);stableSinceRef.current=null;captureLockRef.current=false;}} className="flex items-center justify-center gap-2 rounded-xl border border-white/15 px-3 py-3 text-sm font-bold"><RotateCcw size={17}/>Retake</button><button type="button" onClick={()=>void submitCapture()} disabled={!!busy||!capturedFile} aria-busy={!!busy} className="flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-3 py-3 text-sm font-bold text-[#062014] disabled:opacity-50">{busy?<Loader2 className="animate-spin" size={17}/>:<UploadCloud size={17}/>} {busy?'Uploading…':'Submit & return'}</button></div></div>}
      </div>
      <footer className="shrink-0 border-t border-white/10 px-4 py-3 pb-[max(12px,env(safe-area-inset-bottom))] text-center text-[10px] text-slate-500">FemoSpace · Secure identity verification · Encrypted upload</footer>
    </div>}
  </main>;
};

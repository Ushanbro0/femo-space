import React, { useEffect, useRef, useState } from 'react';
import { X, Loader2, AlertCircle, Download } from 'lucide-react';
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { API_BASE_URL } from '../config';
GlobalWorkerOptions.workerSrc = workerUrl;
type Props = { url: string; title: string; subtitle?: string; onClose: () => void };
const resolveProofUrl = (value: string) => {
 const raw=String(value||'').trim();if(!raw)throw new Error('No uploaded receipt file is attached to this payment.');
 const resolved=new URL(raw,API_BASE_URL.endsWith('/')?API_BASE_URL:API_BASE_URL+'/');
 if(resolved.protocol!=='https:'&&resolved.hostname!=='localhost')throw new Error('The receipt URL is not secure.');
 return resolved.toString();
};
const sniffMime=async(blob:Blob)=>{const b=new Uint8Array(await blob.slice(0,16).arrayBuffer());if(b[0]===37&&b[1]===80&&b[2]===68&&b[3]===70)return'application/pdf';if(b[0]===137&&b[1]===80&&b[2]===78&&b[3]===71)return'image/png';if(b[0]===255&&b[1]===216&&b[2]===255)return'image/jpeg';if(String.fromCharCode(...b.slice(0,6)).startsWith('GIF8'))return'image/gif';if(String.fromCharCode(...b.slice(0,4))==='RIFF'&&String.fromCharCode(...b.slice(8,12))==='WEBP')return'image/webp';return'';};
export const PaymentProofPreview:React.FC<Props>=({url,title,subtitle,onClose})=>{
 const [blobUrl,setBlobUrl]=useState(''),[mime,setMime]=useState(''),[error,setError]=useState(''),[loading,setLoading]=useState(true);const pagesRef=useRef<HTMLDivElement>(null);
 useEffect(()=>{let active=true,objectUrl='',pdf:any;const load=async()=>{setLoading(true);setError('');setBlobUrl('');setMime('');try{
  const response=await fetch(resolveProofUrl(url),{credentials:'omit',headers:{Accept:'application/pdf,image/*'}});if(!response.ok)throw new Error('Receipt server returned HTTP '+response.status+'.');
  const blob=await response.blob();if(!blob.size)throw new Error('The uploaded receipt file is empty.');
  const declared=(response.headers.get('content-type')||blob.type||'').split(';')[0].trim().toLowerCase();const kind=declared==='application/pdf'||declared.startsWith('image/')?declared:await sniffMime(blob);if(!kind)throw new Error('The uploaded file is not a supported PDF or image. Server returned '+(declared||'unknown file type')+'.');
  objectUrl=URL.createObjectURL(new Blob([blob],{type:kind}));if(!active)return;setBlobUrl(objectUrl);setMime(kind);
  if(kind==='application/pdf'){pdf=await getDocument({data:new Uint8Array(await blob.arrayBuffer())}).promise;if(!active)return;const host=pagesRef.current;if(!host)throw new Error('Unable to create PDF viewer.');host.innerHTML='';
   for(let n=1;n<=pdf.numPages;n++){if(!active)break;const page=await pdf.getPage(n),base=page.getViewport({scale:1}),width=Math.min(host.clientWidth-16,900),viewport=page.getViewport({scale:Math.max(.75,Math.min(2,width/base.width))}),canvas=document.createElement('canvas');canvas.className='mx-auto mb-4 block max-w-full rounded-md bg-white shadow-lg';canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Unable to draw PDF page.');host.appendChild(canvas);await page.render({canvas,canvasContext:ctx,viewport}).promise;}
  }if(active)setLoading(false);
 }catch(e){if(active){setError(e instanceof Error?e.message:'Unable to load uploaded receipt.');setLoading(false);}}};void load();return()=>{active=false;if(pdf)void pdf.destroy();if(objectUrl)URL.revokeObjectURL(objectUrl);};},[url]);
 return <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/90 p-2 sm:p-3 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Payment proof preview"><div className="flex max-h-[96dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-950 shadow-2xl">
 <div className="flex items-center justify-between gap-3 border-b border-slate-800 p-3 sm:p-4"><div className="min-w-0"><h2 className="font-black text-white">{title}</h2>{subtitle&&<p className="mt-1 break-all text-xs text-slate-400">{subtitle}</p>}<p className="mt-1 text-xs text-slate-500">Previewed inside FemoSpace Admin</p></div><div className="flex shrink-0 items-center gap-2"><a href={blobUrl||'#'} onClick={e=>{if(!blobUrl)e.preventDefault();}} download className="rounded-lg border border-slate-700 p-2 text-slate-200" title="Download receipt"><Download size={17}/></a><button onClick={onClose} className="rounded-lg border border-slate-700 p-2 text-slate-200" aria-label="Close preview"><X size={18}/></button></div></div>
 <div className="min-h-[55vh] flex-1 overflow-auto bg-slate-900 p-2 sm:p-3">{loading&&<div className="flex min-h-[50vh] items-center justify-center gap-2 text-sm text-slate-300"><Loader2 className="animate-spin" size={20}/>Loading uploaded proof…</div>}{!loading&&error&&<div className="flex min-h-[50vh] flex-col items-center justify-center text-center text-rose-200"><AlertCircle className="mb-3" size={28}/><p className="text-sm">{error}</p></div>}{!loading&&!error&&mime.startsWith('image/')&&<div className="flex min-h-[50vh] items-center justify-center"><img src={blobUrl} alt="Uploaded payment proof" className="max-h-[78dvh] max-w-full rounded-lg object-contain"/></div>}{mime==='application/pdf'&&<div ref={pagesRef} className="mx-auto w-full max-w-4xl" aria-label="PDF pages"/>}</div>
 </div></div>;
};
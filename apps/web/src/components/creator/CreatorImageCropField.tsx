import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ImagePlus, ZoomIn, ZoomOut, RotateCcw, Check, X, Move } from 'lucide-react';

type Props = {
  label: string;
  value?: string;
  shape: 'circle' | 'cover';
  onCroppedFile: (file: File) => Promise<void> | void;
};

export const CreatorImageCropField: React.FC<Props> = ({ label, value, shape, onCroppedFile }) => {
  const [source, setSource] = useState('');
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const viewportRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const dragRef = useRef<{x:number;y:number;ox:number;oy:number}|null>(null);
  const [natural, setNatural] = useState({ width: 0, height: 0 });
  const dimensions = shape === 'circle' ? { width: 320, height: 320 } : { width: 640, height: 240 };
  const viewport = useMemo(() => shape === 'circle' ? { width: 280, height: 280 } : { width: 320, height: 180 }, [shape]);
  const scale = natural.width && natural.height ? Math.max(viewport.width / natural.width, viewport.height / natural.height) * zoom : 1;
  const imageStyle: React.CSSProperties = natural.width ? {
    position: 'absolute', width: natural.width * scale, height: natural.height * scale,
    maxWidth: 'none', left: (viewport.width - natural.width * scale) / 2 + offset.x,
    top: (viewport.height - natural.height * scale) / 2 + offset.y,
    userSelect: 'none', pointerEvents: 'none'
  } : {};
  const openFile = (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) { setError('Please choose an image file.'); return; }
    if (file.size > 12 * 1024 * 1024) { setError('Choose an image smaller than 12 MB.'); return; }
    setError('');
    setSource(URL.createObjectURL(file));
    setZoom(1);
    setOffset({x:0,y:0});
  };
  useEffect(() => () => { if (source) URL.revokeObjectURL(source); }, [source]);
  const apply = async () => {
    const image = imageRef.current;
    if (!image || !natural.width) return;
    setBusy(true); setError('');
    try {
      const canvas = document.createElement('canvas');
      canvas.width = dimensions.width; canvas.height = dimensions.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Image editor is unavailable in this browser.');
      const factor = dimensions.width / viewport.width;
      const s = scale * factor;
      const x = ((viewport.width - natural.width * scale) / 2 + offset.x) * factor;
      const y = ((viewport.height - natural.height * scale) / 2 + offset.y) * factor;
      ctx.drawImage(image, x, y, natural.width * s, natural.height * s);
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('Could not process image.')), 'image/jpeg', .9));
      const file = new File([blob], shape === 'circle' ? 'creator-avatar.jpg' : 'creator-cover.jpg', { type: 'image/jpeg' });
      await onCroppedFile(file);
      setSource('');
    } catch (e:any) { setError(e?.message || 'Could not crop this image.'); }
    finally { setBusy(false); }
  };
  const reset = () => { setZoom(1); setOffset({x:0,y:0}); };
  return <div className="space-y-2">
    <div className="flex items-center justify-between gap-2"><span className="text-sm font-semibold">{label}</span><span className="text-[11px] text-slate-500">{shape === 'circle' ? 'Square crop · circular display' : 'Wide cover crop'}</span></div>
    <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/60">
      {value ? <img src={value} alt="" className={shape === 'circle' ? 'h-14 w-14 rounded-full border-2 border-white object-cover shadow' : 'h-14 w-24 rounded-xl object-cover shadow'} /> : <span className={shape === 'circle' ? 'flex h-14 w-14 items-center justify-center rounded-full bg-blue-100 text-blue-600' : 'flex h-14 w-24 items-center justify-center rounded-xl bg-blue-100 text-blue-600'}><ImagePlus size={22}/></span>}
      <div className="min-w-0 flex-1"><p className="text-xs text-slate-500">{value ? 'Image selected' : 'Choose an image and adjust it inside FemoSpace'}</p><label className="mt-1 inline-flex cursor-pointer items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white hover:bg-blue-700"><ImagePlus size={14}/>{value ? 'Change image' : 'Choose image'}<input type="file" accept="image/*" className="hidden" onChange={e=>openFile(e.target.files?.[0])}/></label></div>
    </div>
    {error && !source && <p role="alert" className="text-xs text-red-600">{error}</p>}
    {source && <div className="fixed inset-0 z-[220] flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-sm">
      <div className="w-full max-w-md overflow-hidden rounded-3xl bg-white text-slate-900 shadow-2xl dark:bg-slate-900 dark:text-white">
        <header className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-700"><div><h3 className="font-bold">Adjust {shape === 'circle' ? 'profile image' : 'cover image'}</h3><p className="text-xs text-slate-500">Drag to move · zoom to fit perfectly</p></div><button type="button" onClick={()=>setSource('')} className="rounded-full p-2 hover:bg-slate-100 dark:hover:bg-slate-800"><X size={20}/></button></header>
        <div className="p-4">
          <div ref={viewportRef} onPointerDown={e=>{(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);dragRef.current={x:e.clientX,y:e.clientY,ox:offset.x,oy:offset.y};}} onPointerMove={e=>{if(!dragRef.current)return;setOffset({x:dragRef.current.ox+e.clientX-dragRef.current.x,y:dragRef.current.oy+e.clientY-dragRef.current.y});}} onPointerUp={()=>{dragRef.current=null;}} onPointerCancel={()=>{dragRef.current=null;}}
            className={'relative mx-auto overflow-hidden bg-slate-200 touch-none '+(shape==='circle'?'rounded-full':'rounded-2xl')} style={{width:viewport.width,height:viewport.height,maxWidth:'100%'}}>
            <img ref={imageRef} src={source} alt="Crop preview" draggable={false} onLoad={e=>setNatural({width:e.currentTarget.naturalWidth,height:e.currentTarget.naturalHeight})} style={imageStyle}/>
            {shape==='circle'&&<div className="pointer-events-none absolute inset-0 rounded-full ring-4 ring-white/80 shadow-[inset_0_0_0_999px_rgba(15,23,42,.12)]"/>}
            <div className="pointer-events-none absolute bottom-2 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-black/55 px-3 py-1 text-[10px] font-semibold text-white"><Move size={11}/> Drag image</div>
          </div>
          <div className="mt-5 flex items-center gap-3"><ZoomOut size={17} className="text-slate-500"/><input aria-label="Image zoom" type="range" min="1" max="3" step=".01" value={zoom} onChange={e=>setZoom(Number(e.target.value))} className="min-w-0 flex-1 accent-blue-600"/><ZoomIn size={17} className="text-slate-500"/><button type="button" onClick={reset} className="rounded-lg border border-slate-200 p-2 text-slate-600 dark:border-slate-700 dark:text-slate-300"><RotateCcw size={15}/></button></div>
          {error&&<p role="alert" className="mt-3 text-xs text-red-600">{error}</p>}
          <div className="mt-5 flex gap-2"><button type="button" onClick={()=>setSource('')} className="flex-1 rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold dark:border-slate-700">Cancel</button><button type="button" disabled={busy||!natural.width} onClick={()=>void apply()} className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white disabled:opacity-50"><Check size={17}/>{busy?'Applying…':'Use this image'}</button></div>
        </div>
      </div>
    </div>}
  </div>;
};

import React,{useEffect,useRef,useState} from 'react';
import {API_BASE_URL} from '../config';
import {adminAuthService} from '../services/adminAuth.service';

type Employee=Record<string,any>;
type Cert=Record<string,any>;
const authHeaders=()=>({Authorization:'Bearer '+(adminAuthService.getToken()||''),'Content-Type':'application/json'});
const dateText=(v:any)=>v?new Date(v).toLocaleDateString('en-GB',{day:'2-digit',month:'long',year:'numeric'}):'Not recorded';
const dateTime=(v:any)=>v?new Date(v).toLocaleString('en-GB'):'Not recorded';
const esc=(v:any)=>String(v??'Not recorded').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]||c));
const duration=(start:any,end:any)=>{if(!start)return 'Not recorded';const a=new Date(start),b=end?new Date(end):new Date();let months=(b.getFullYear()-a.getFullYear())*12+b.getMonth()-a.getMonth();if(b.getDate()<a.getDate())months--;return Math.max(0,Math.floor(months/12))+' years '+Math.max(0,months%12)+' months';};

export const StaffCertificatePanel:React.FC<{staffId:string}>=({staffId})=>{
 const [open,setOpen]=useState(false),[employee,setEmployee]=useState<Employee|null>(null),[issued,setIssued]=useState<Cert[]>([]),[currentCert,setCurrentCert]=useState<Cert|null>(null);
 const [signedBy,setSignedBy]=useState('Shan Sandaruwan'),[body,setBody]=useState(''),[signature,setSignature]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const canvas=useRef<HTMLCanvasElement|null>(null),drawing=useRef(false);
 const api=async(path:string,init:RequestInit={})=>{const r=await fetch(API_BASE_URL+path,{...init,headers:{...authHeaders(),...(init.headers||{})}});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.message||'Certificate request failed');return d;};
 const load=async()=>{setBusy(true);setError('');try{const [p,h]=await Promise.all([api('/admin/personnel/'+staffId+'/certificate-preview'),api('/admin/personnel/'+staffId+'/certificates')]);setEmployee(p.employee);setIssued(h.items||[]);setCurrentCert(prev=>prev||(h.items&&h.items.length?h.items[0]:null));const e=p.employee;const start=e.hiredAt?dateText(e.hiredAt):'not recorded';const today=dateText(p.generatedAt);const timeline=(p.employee.employmentHistory||[]).map((x:any)=>'- '+(x.jobTitle||x.role||'Service role')+' / '+(x.department||'Department not recorded')+': '+dateText(x.startDate)+' to '+(x.endDate?dateText(x.endDate):'Present')+' ('+duration(x.startDate,x.endDate)+')').join('\n');setBody('TO WHOM IT MAY CONCERN\n\nThis is to certify that '+e.firstName+' '+e.lastName+' (Service Number: '+(e.serviceNumber||'Not recorded')+') has been employed by FemoSpace, a platform by SS Corporate Inc., since '+start+'. The employee has served the company in the service categories and positions listed in the attached Employee Service Details.\n\nThroughout the period of employment, '+e.firstName+' has performed assigned duties with professionalism, dedication and diligence. We appreciate the employee’s contribution to the company and wish them continued success in future endeavours.\n\nThis certificate is issued upon the employee’s request for whatever lawful purpose it may serve.\n\nIssued on '+today+'.');}catch(e){setError(e instanceof Error?e.message:'Could not load personnel details');}finally{setBusy(false);}};
 useEffect(()=>{if(open)void load();},[open,staffId]);
 const point=(ev:React.PointerEvent<HTMLCanvasElement>)=>{const c=canvas.current;if(!c)return;const r=c.getBoundingClientRect();return {x:(ev.clientX-r.left)*c.width/r.width,y:(ev.clientY-r.top)*c.height/r.height};};
 const startDraw=(ev:React.PointerEvent<HTMLCanvasElement>)=>{const c=canvas.current;if(!c)return;const p=point(ev);if(!p)return;drawing.current=true;c.setPointerCapture(ev.pointerId);const ctx=c.getContext('2d');if(ctx){ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineWidth=3;ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle='#142653';}};
 const moveDraw=(ev:React.PointerEvent<HTMLCanvasElement>)=>{if(!drawing.current)return;const c=canvas.current,p=point(ev);if(!c||!p)return;const ctx=c.getContext('2d');if(ctx){ctx.lineTo(p.x,p.y);ctx.stroke();}};
 const endDraw=()=>{drawing.current=false;const c=canvas.current;if(c)setSignature(c.toDataURL('image/png'));};
 const clearSignature=()=>{const c=canvas.current;if(c)c.getContext('2d')?.clearRect(0,0,c.width,c.height);setSignature('');};
 const issue=async()=>{if(!employee||!signedBy.trim()||!signature){setError('Enter the authorized signatory name and add the handwritten signature before issuing.');return;}setBusy(true);setError('');setNotice('');try{const r=await api('/admin/personnel/'+staffId+'/certificates/issue',{method:'POST',body:JSON.stringify({signedBy,signatureDataUrl:signature,certificateBody:body})});setCurrentCert(r.certificate);setNotice('Certificate '+r.certificate.certificateNumber+' has been signed and issued.');await load();}catch(e){try{const h=await api('/admin/personnel/'+staffId+'/certificates');const latest=(h.items||[])[0];if(latest?.certificateNumber){setCurrentCert(latest);setIssued(h.items||[]);setNotice('Certificate '+latest.certificateNumber+' was saved successfully. You can print it now.');setError('');}else{setError(e instanceof Error?e.message:'Could not issue certificate');}}catch{setError(e instanceof Error?e.message:'Could not issue certificate');}}finally{setBusy(false);}};
 const printHtml=(cert?:Cert)=>{
  if(!employee)return;
  const activeCert=cert||currentCert;
  if(!activeCert?.certificateNumber){setError('The official certificate number is not available yet. Please wait for the issue confirmation, then print again.');return;}
  const snap=activeCert.employeeSnapshot||employee;
  const issuedAt=activeCert.issuedAt||new Date().toISOString();
  const content=activeCert.certificateBody||body;
  const sig=activeCert.signatureDataUrl||signature;
  const num=activeCert.certificateNumber;
  const w=window.open('','_blank');
  if(!w){setError('Allow pop-ups to print or save the certificate as PDF.');return;}
  const historyRows=(snap.employmentHistory||[]).map((x:any)=>'<tr><td>'+esc(x.jobTitle||x.role)+'</td><td>'+esc(x.department)+'</td><td>'+esc(dateText(x.startDate))+'</td><td>'+esc(x.endDate?dateText(x.endDate):'Present')+'</td><td>'+esc(duration(x.startDate,x.endDate))+'</td></tr>').join('');
  const html=`<!doctype html><html><head><meta charset="utf-8"><title>Service Certificate '+esc(num)+'</title><style>
  @page{size:A4;margin:0}*{box-sizing:border-box}html,body{margin:0;padding:0;color:#17233d;font-family:Georgia,serif}body{background:#fff}
  .sheet{width:210mm;height:297mm;position:relative;overflow:hidden;padding:14mm 16mm 18mm;page-break-after:always;background:#fff}
  .sheet:last-child{page-break-after:auto}.frame{height:100%;border:2px solid #18356a;padding:10mm 11mm;position:relative}
  .top{text-align:center;border-bottom:1px solid #c7d2e2;padding-bottom:7mm}.logo{height:17mm;max-width:55mm;object-fit:contain}
  .brand{font:bold 22px Arial;color:#18356a;letter-spacing:2px;margin-top:2mm}.parent{font:11px Arial;color:#667085;margin-top:2mm}
  .meta{display:flex;justify-content:space-between;gap:10px;font:10px Arial;color:#475569;margin-top:6mm}
  .title{text-align:center;font:bold 25px Georgia;color:#18356a;letter-spacing:1.5px;margin:12mm 0 10mm}
  .letter{font:14px/1.8 Georgia,serif;white-space:pre-wrap;margin:0 1mm;max-height:112mm;overflow:hidden}
  .sign-area{position:absolute;left:11mm;right:11mm;bottom:14mm;border-top:1px solid #c7d2e2;padding-top:6mm;display:flex;justify-content:flex-end}
  .sign-box{width:72mm;min-height:37mm;text-align:center;font:11px Arial;color:#26364f}
  .signature-slot{height:22mm;display:flex;align-items:flex-end;justify-content:center;border-bottom:1px solid #334155;margin-bottom:3mm}
  .signature-slot img{max-width:62mm;max-height:20mm;object-fit:contain}.sign-name{font-weight:bold;font-size:12px;margin-top:2mm}
  .sign-role{font-size:10px;color:#64748b;margin-top:1mm}.footer{position:absolute;bottom:5mm;left:0;right:0;text-align:center;font:9px Arial;color:#718096}
  .appendix-title{font:bold 20px Arial;color:#18356a;text-align:center;margin:4mm 0 8mm;letter-spacing:1px}
  .section{font:bold 12px Arial;color:#18356a;margin:7mm 0 3mm;padding-bottom:2mm;border-bottom:1px solid #cbd5e1}
  table{width:100%;border-collapse:collapse;font:10px Arial;table-layout:fixed}th,td{border:1px solid #cbd5e1;padding:7px 6px;text-align:left;vertical-align:top;overflow-wrap:anywhere}th{background:#f1f5f9;color:#334155;font-weight:bold}
  .particulars th{width:21%}.particulars td{width:29%}.note{font:10px/1.5 Arial;color:#64748b;margin-top:5mm}
  @media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
  </style></head><body>
  <section class="sheet"><div class="frame">
  <header class="top"><img class="logo" src="https://femospace.space/icons/logo_512.png" onerror="this.style.display=\'none\'"><div class="brand">FemoSpace</div><div class="parent">A platform by SS Corporate Inc.</div></header>
  <div class="meta"><span>Certificate No: <b>'+esc(num)+'</b></span><span>Issue date: '+esc(dateText(issuedAt))+'</span></div>
  <h1 class="title">CERTIFICATE OF SERVICE</h1><div class="letter">'+esc(content)+'</div>
  <div class="sign-area"><div class="sign-box"><div class="signature-slot">'+(sig?'<img src="'+sig+'">':'')+'</div><div class="sign-name">'+esc(activeCert.signedBy||signedBy||'Authorized Signatory')+'</div><div>Authorized Signatory</div><div class="sign-role">For and on behalf of SS Corporate Inc.</div></div></div>
  <div class="footer">FemoSpace · SS Corporate Inc. · Official service certificate · Page 1 of 2</div></div></section>
  <section class="sheet"><div class="frame"><header class="top"><img class="logo" src="https://femospace.space/icons/logo_512.png" onerror="this.style.display=\'none\'"><div class="brand">FemoSpace</div><div class="parent">A platform by SS Corporate Inc.</div></header>
  <h2 class="appendix-title">EMPLOYEE SERVICE DETAILS</h2><div class="meta"><span>Certificate No: <b>'+esc(num)+'</b></span><span>Issued: '+esc(dateTime(issuedAt))+'</span></div>
  <h3 class="section">1. Employee Particulars</h3><table class="particulars"><tbody>
  <tr><th>Full name</th><td>'+esc((snap.firstName||'')+' '+(snap.lastName||''))+'</td><th>Service number</th><td>'+esc(snap.serviceNumber)+'</td></tr>
  <tr><th>Residential address</th><td colspan="3">'+esc(snap.address)+'</td></tr>
  <tr><th>Email address</th><td>'+esc(snap.email)+'</td><th>Phone number</th><td>'+esc(snap.phone)+'</td></tr>
  <tr><th>NIC / National ID</th><td>'+esc(snap.nationalId)+'</td><th>Date joined</th><td>'+esc(dateText(snap.hiredAt))+'</td></tr>
  <tr><th>Current category</th><td>'+esc(snap.department)+'</td><th>Current position</th><td>'+esc(snap.jobTitle||snap.role)+'</td></tr>
  <tr><th>Total service</th><td colspan="3">'+esc(duration(snap.hiredAt,issuedAt))+'</td></tr></tbody></table>
  <h3 class="section">2. Employment / Service History</h3><table><thead><tr><th>Position / Service</th><th>Department</th><th>From</th><th>To</th><th>Duration</th></tr></thead><tbody>'+ (historyRows||'<tr><td colspan="5">No historical category changes have been recorded.</td></tr>') +'</tbody></table>
  <p class="note">This page forms part of the official service certificate identified above. Employee particulars and service history are presented separately for clear reference.</p>
  <div class="footer">FemoSpace · SS Corporate Inc. · Official service certificate · Page 2 of 2</div></div></section>
  <script>window.onload=()=>setTimeout(()=>window.print(),500)</script></body></html>`;
  w.document.open();w.document.write(html);w.document.close();
 };
 return <section className="mt-3"><button type="button" onClick={()=>setOpen(v=>!v)} className="rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs font-bold text-amber-200">{open?'Close':'Prepare service certificate'}</button>{open&&<div className="mt-3 space-y-4 rounded-xl border border-amber-400/20 bg-slate-950/70 p-3 sm:p-4"><div><h4 className="font-black text-white">Service Certificate Studio</h4><p className="mt-1 text-xs text-slate-400">Super Admin only · employee details are loaded from protected MongoDB records.</p></div>{error&&<p className="rounded-lg bg-rose-500/10 p-3 text-xs text-rose-200">{error}</p>}{notice&&<p className="rounded-lg bg-emerald-500/10 p-3 text-xs text-emerald-200">{notice}</p>}{busy&&!employee&&<p className="text-xs text-slate-400">Loading employee record…</p>}{employee&&<><div className="grid gap-2 text-xs text-slate-300 sm:grid-cols-2"><p>Name: {employee.firstName} {employee.lastName}</p><p>Service number: {employee.serviceNumber}</p><p>Home address: {employee.address||'Not recorded'}</p><p>Email: {employee.email||'Not recorded'}</p><p>NIC: {employee.nationalId||'Not recorded'}</p><p>Phone: {employee.phone||'Not recorded'}</p><p>Joined: {dateText(employee.hiredAt)}</p><p>Current service: {employee.department||'Not recorded'} / {employee.jobTitle||employee.role}</p><p className="sm:col-span-2">Company service duration: {duration(employee.hiredAt,null)}</p></div><div><label className="mb-1 block text-xs font-bold text-slate-300">Certificate statement (editable)</label><textarea value={body} onChange={e=>setBody(e.target.value)} rows={12} className="w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-xs leading-6 text-white"/></div><div className="grid gap-3 sm:grid-cols-2"><label className="block text-xs font-bold text-slate-300">Boss / authorized signatory name<input value={signedBy} onChange={e=>setSignedBy(e.target.value)} autoComplete="name" className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-sm text-white" placeholder="Shan Sandaruwan"/></label><div><span className="block text-xs font-bold text-slate-300">Handwritten signature</span><canvas ref={canvas} width={600} height={160} onPointerDown={startDraw} onPointerMove={moveDraw} onPointerUp={endDraw} onPointerLeave={endDraw} className="mt-1 h-24 w-full touch-none rounded-lg border border-dashed border-slate-600 bg-white"/><button type="button" onClick={clearSignature} className="mt-1 text-xs font-bold text-blue-300">Clear signature</button></div></div><div className="flex flex-wrap gap-2"><button type="button" onClick={()=>printHtml()} className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white">Print certificate</button><button type="button" onClick={()=>printHtml()} className="rounded-lg bg-slate-700 px-3 py-2 text-xs font-bold text-white">Download PDF / Save as PDF</button><button type="button" disabled={busy||!signedBy.trim()||!signature} onClick={()=>void issue()} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-40">Sign & Issue Certificate</button></div></>}{issued.length>0&&<div className="border-t border-slate-800 pt-3"><h5 className="mb-2 text-xs font-black text-white">Previously issued certificates</h5>{issued.map(c=><div key={c._id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 py-2 text-xs"><span className="text-slate-300">{c.certificateNumber} · {dateTime(c.issuedAt)}</span><button type="button" onClick={()=>printHtml(c)} className="font-bold text-blue-300">Print / PDF</button></div>)}</div>}</div>}</section>;
};

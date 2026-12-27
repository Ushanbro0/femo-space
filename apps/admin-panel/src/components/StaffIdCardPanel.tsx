import React,{useEffect,useState} from 'react';
import {API_BASE_URL} from '../config';
import {adminAuthService} from '../services/adminAuth.service';

type Employee=Record<string,any>;
const headers=()=>({Authorization:'Bearer '+(adminAuthService.getToken()||''),'Content-Type':'application/json'});
const esc=(v:any)=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]||c));
const logoUrl='https://femospace.space/icons/logo_512.png';

export const StaffIdCardPanel:React.FC<{staffId:string}>=({staffId})=>{
 const admin=adminAuthService.getCurrentUser();
 const [open,setOpen]=useState(false),[employee,setEmployee]=useState<Employee|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const isSuperAdmin=admin?.role==='SUPER_ADMIN';
 useEffect(()=>{if(!open||!isSuperAdmin)return;let live=true;setBusy(true);setError('');
  fetch(API_BASE_URL+'/admin/personnel/'+encodeURIComponent(staffId)+'/certificate-preview',{headers:headers()})
   .then(async r=>{const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.message||'Could not load employee details');return d;})
   .then(d=>{if(live)setEmployee(d.employee||null);})
   .catch(e=>{if(live)setError(e instanceof Error?e.message:'Could not load employee details');})
   .finally(()=>{if(live)setBusy(false);});
  return()=>{live=false;};
 },[open,staffId,isSuperAdmin]);
 if(!isSuperAdmin)return null;
 const print=()=>{
  if(!employee)return;
  const name=[employee.firstName,employee.lastName].filter(Boolean).join(' ');
  const services=(employee.serviceCategories||[employee.department].filter(Boolean)).join(' · ')||'Service categories not assigned';
  const photo=employee.profileImageUrl||employee.avatarUrl||employee.photoUrl||employee.imageUrl||employee.profileImage||'';
  const w=window.open('','_blank');if(!w){setError('Allow pop-ups to print or save as PDF.');return;}
  const html='<!doctype html><html><head><meta charset="utf-8"><title>FemoSpace Employee ID - '+esc(employee.serviceNumber)+'</title><style>'+
   '@page{size:85.6mm 54mm;margin:0}*{box-sizing:border-box}html,body{margin:0;width:85.6mm;height:54mm;font-family:Arial,sans-serif;color:#14213d;-webkit-print-color-adjust:exact;print-color-adjust:exact}'+
   '.card{position:relative;width:85.6mm;height:54mm;overflow:hidden;background:linear-gradient(135deg,#fff 0%,#f3f7ff 100%);border:.35mm solid #17366b;border-radius:2mm;padding:3mm 3.5mm}'+
   '.top{height:10mm;display:flex;align-items:center;gap:2mm;border-bottom:.25mm solid #cbd5e1;padding-bottom:1.5mm}.logo{width:9mm;height:9mm;object-fit:contain}.brand{font-size:12pt;font-weight:900;letter-spacing:1.2px;color:#17366b}.parent{font-size:5.3pt;color:#64748b;margin-top:.6mm}'+
   '.body{display:flex;gap:3mm;padding-top:2mm}.photo{width:19mm;height:24mm;object-fit:cover;border:.35mm solid #17366b;border-radius:1mm;background:#e2e8f0}.info{flex:1;min-width:0}.label{font-size:5pt;letter-spacing:.8px;color:#64748b;font-weight:bold}.name{font-size:10pt;font-weight:900;line-height:1.1;margin:.8mm 0 1.3mm;color:#14213d;overflow-wrap:anywhere}.number{font-size:8pt;font-weight:900;color:#17366b;letter-spacing:.3px}.services{font-size:5.5pt;line-height:1.25;margin-top:1.2mm;max-height:8mm;overflow:hidden;color:#334155}.role-status{font-size:5.2pt;line-height:1.2;margin-top:.8mm;color:#334155}.bottom{position:absolute;left:3.5mm;right:3.5mm;bottom:2mm;display:flex;align-items:flex-end;justify-content:space-between;gap:3mm}.sig{width:34mm;border-top:.25mm solid #64748b;padding-top:.7mm;font-size:5pt;color:#475569;text-align:center}.company{font-size:5pt;color:#64748b;text-align:right;line-height:1.2}.missing{display:flex;align-items:center;justify-content:center;font-size:5pt;color:#64748b;text-align:center}'+
   '</style></head><body><section class="card"><header class="top"><img class="logo" src="'+logoUrl+'" onerror="this.style.display=\'none\'"><div><div class="brand">FemoSpace</div><div class="parent">A platform by SS Corporate Inc.</div></div></header><div class="body"><div>'+ (photo?'<img class="photo" src="'+esc(photo)+'">':'<div class="photo missing">Employee photo</div>')+'</div><div class="info"><div class="label">EMPLOYEE IDENTIFICATION</div><div class="name">'+esc(name)+'</div><div class="label">EMPLOYEE / SERVICE ID</div><div class="number">'+esc(employee.serviceNumber||'Not assigned')+'</div><div class="services"><b>Service categories:</b> '+esc(services)+'</div><div class="role-status"><b>Role:</b> '+esc(employee.role||employee.jobTitle||'Not recorded')+' &nbsp; <b>Status:</b> '+esc(employee.status||'Not recorded')+'</div></div></div><footer class="bottom"><div class="sig">Employee signature</div><div class="company">SS Corporate Inc.<br>FemoSpace Employee ID</div></footer></section><script>window.onload=()=>setTimeout(()=>window.print(),350)</script></body></html>';
  w.document.open();w.document.write(html);w.document.close();
 };
 return <section className="mt-2"><button type="button" onClick={()=>setOpen(v=>!v)} className="rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-3 py-2 text-xs font-bold text-cyan-200">{open?'Close employee ID card':'Print / PDF employee ID card'}</button>{open&&<div className="mt-3 space-y-3 rounded-xl border border-cyan-400/20 bg-slate-950/70 p-3"><div><h4 className="font-bold text-white">Employee ID Card · CR80</h4><p className="text-xs text-slate-400">85.6 × 54 mm · Super Admin only · Employee signs the printed card.</p></div>{busy&&<p className="text-xs text-slate-400">Loading employee record…</p>}{error&&<p className="rounded-lg bg-rose-500/10 p-2 text-xs text-rose-200">{error}</p>}{employee&&<><div className="flex items-center gap-3 rounded-lg border border-slate-700 p-3"><img src={employee.profileImageUrl||employee.avatarUrl||employee.photoUrl||employee.imageUrl||employee.profileImage||logoUrl} alt="" className="h-16 w-12 rounded object-cover"/><div className="min-w-0 text-xs text-slate-300"><p className="font-bold text-white">{employee.firstName} {employee.lastName}</p><p className="mt-1">Service ID: {employee.serviceNumber}</p><p className="mt-1 break-words">Categories: {(employee.serviceCategories||[employee.department].filter(Boolean)).join(', ')||'Not assigned'}</p><p className="mt-1">Role: {employee.role||employee.jobTitle||'Not recorded'} · Status: {employee.status||'Not recorded'}</p></div></div><button type="button" onClick={print} className="rounded-lg bg-cyan-600 px-4 py-2 text-xs font-bold text-white">Print ID / Save as PDF</button></>}</div>}</section>;
};

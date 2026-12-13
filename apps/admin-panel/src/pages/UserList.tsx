import React, { useEffect, useState } from 'react';
import { Search, RefreshCw, ShieldCheck, ShieldAlert, Mail, Phone, UserRound, CalendarDays, Pencil, Save, X } from 'lucide-react';
import { API_BASE_URL } from '../config';
import { adminAuthService } from '../services/adminAuth.service';

type AdminUserRow = {
  _id: string; femoId: number; username: string; email: string; femoMail: string;
  profile?: { firstName?: string; lastName?: string; avatarUrl?: string; coverImage?: string; skills?: string[]; socials?: Record<string,string>; fieldVisibility?: Record<string,boolean>; city?: string; country?: string; gender?: string; birthday?: string; bio?: string };
  phone?: { countryCode?: string; number?: string; verified?: boolean };
  roles?: string[]; status?: string; isEmailVerified?: boolean; isPhoneVerified?: boolean;
  createdAt?: string; updatedAt?: string; lastSeenAt?: string; isVip?: boolean; vipExpiresAt?: string;
  isCreatorCertified?: boolean; isOnboardingCompleted?: boolean; termsAccepted?: boolean; privacyAccepted?: boolean;
  kyc?: { status?: string; level?: number | null; approvedAt?: string | null; recordedSubmissions?: number | null; documentCount?: number };
  preferences?: { languageCode?: string; theme?: string; emailNotifications?: boolean; pushNotifications?: boolean };
};
type Result = { source: string; items: AdminUserRow[]; total: number; page: number; pages: number };
const date = (value?: string | null) => value ? new Date(value).toLocaleString() : 'Not recorded';
const Badge = ({ok,yes='Verified',no='Not verified'}:{ok:boolean;yes?:string;no?:string}) =>
  <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${ok?'bg-emerald-500/15 text-emerald-300':'bg-amber-500/15 text-amber-200'}`}>
    {ok?<ShieldCheck size={13}/>:<ShieldAlert size={13}/>} {ok?yes:no}
  </span>;

export const UserList: React.FC = () => {
  const [query,setQuery] = useState('');
  const [data,setData] = useState<Result|null>(null);
  const [error,setError] = useState('');
  const [loading,setLoading] = useState(false);
  const [selectedUser,setSelectedUser] = useState<string|null>(null);
  const [actionState,setActionState] = useState<Record<string,string>>({});
  const [editUser,setEditUser] = useState<AdminUserRow|null>(null);
  const [editForm,setEditForm] = useState<Record<string,any>>({});
  const [editBusy,setEditBusy] = useState(false);
  const [editError,setEditError] = useState('');
  const [editSuccess,setEditSuccess] = useState('');
  const requestVerification = async (userId:string, verificationType:'EMAIL'|'PHONE'|'KYC') => {
    const key = userId + ':' + verificationType;
    setActionState(prev=>({...prev,[key]:'Sending request…'}));
    try {
      const response = await fetch(`${API_BASE_URL}/admin/users/${userId}/verification-request`, { method:'POST', headers:{ Authorization:`Bearer ${adminAuthService.getToken()||''}`, 'Content-Type':'application/json' }, body:JSON.stringify({verificationType}) });
      const result = await response.json().catch(()=>({}));
      if(!response.ok) throw new Error(result.message || `Request failed (${response.status})`);
      setActionState(prev=>({...prev,[key]:'Request sent · notification created'}));
    } catch(e) { setActionState(prev=>({...prev,[key]:e instanceof Error?e.message:'Request failed'})); }
  };

  const openEditor = (user:AdminUserRow) => {
    setEditUser(user); setEditError(''); setEditSuccess('');
    setEditForm({
      email:user.email||'', username:(user.username||'').replace(/^@/,''), femoMail:user.femoMail||'',
      status:user.status||'active', roles:(user.roles||['user']).join(', '),
      isEmailVerified:!!user.isEmailVerified, isPhoneVerified:!!(user.isPhoneVerified||user.phone?.verified),
      phoneVerified:!!user.phone?.verified, isVip:!!user.isVip, vipExpiresAt:user.vipExpiresAt?user.vipExpiresAt.slice(0,10):'',
      isCreatorCertified:!!user.isCreatorCertified, isOnboardingCompleted:!!user.isOnboardingCompleted,
      termsAccepted:!!user.termsAccepted, privacyAccepted:!!user.privacyAccepted,
      firstName:user.profile?.firstName||'', lastName:user.profile?.lastName||'', bio:user.profile?.bio||'',
      city:user.profile?.city||'', country:user.profile?.country||'', gender:user.profile?.gender||'Prefer not to say',
      birthday:user.profile?.birthday?user.profile.birthday.slice(0,10):'', avatarUrl:user.profile?.avatarUrl||'',
      coverImage:user.profile?.coverImage||'', skills:(user.profile?.skills||[]).join(', '),\n      socialsJson:JSON.stringify(user.profile?.socials||{},null,2), visibilityJson:JSON.stringify(user.profile?.fieldVisibility||{},null,2),
      countryCode:user.phone?.countryCode||'', phoneNumber:user.phone?.number||'',
      languageCode:user.preferences?.languageCode||'en', theme:user.preferences?.theme||'light',
      emailNotifications:user.preferences?.emailNotifications!==false, pushNotifications:user.preferences?.pushNotifications!==false,
    });
  };
  const setEditValue = (key:string,value:any) => setEditForm((prev)=>({...prev,[key]:value}));
  const textField = (label:string,key:string,type='text') => <label key={key} className="block min-w-0"><span className="mb-1 block text-xs font-semibold text-slate-400">{label}</span><input type={type} value={editForm[key]??''} onChange={e=>setEditValue(key,e.target.value)} className="w-full min-w-0 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-blue-500"/></label>;
  const checkField = (label:string,key:string) => <label key={key} className="flex items-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-xs text-slate-200"><input type="checkbox" checked={!!editForm[key]} onChange={e=>setEditValue(key,e.target.checked)} className="h-4 w-4 accent-blue-500"/>{label}</label>;
  const saveUser = async () => {
    if(!editUser) return;
    setEditBusy(true); setEditError(''); setEditSuccess('');
    try {
      let socials:any, fieldVisibility:any;\n      try { socials=JSON.parse(editForm.socialsJson||'{}'); fieldVisibility=JSON.parse(editForm.visibilityJson||'{}'); }\n      catch { throw new Error('Social links and field visibility must contain valid JSON objects.'); }\n      if(!socials||typeof socials!=='object'||Array.isArray(socials)||!fieldVisibility||typeof fieldVisibility!=='object'||Array.isArray(fieldVisibility)) throw new Error('Social links and field visibility must be JSON objects.');\n      const payload = {
        email:String(editForm.email||'').trim(), username:String(editForm.username||'').trim(),
        femoMail:String(editForm.femoMail||'').trim(), status:editForm.status,
        roles:String(editForm.roles||'').split(',').map((v:string)=>v.trim().toLowerCase()).filter(Boolean),
        isEmailVerified:!!editForm.isEmailVerified, isPhoneVerified:!!editForm.isPhoneVerified,
        isVip:!!editForm.isVip, vipExpiresAt:editForm.vipExpiresAt||null,
        isCreatorCertified:!!editForm.isCreatorCertified, isOnboardingCompleted:!!editForm.isOnboardingCompleted,
        termsAccepted:!!editForm.termsAccepted, privacyAccepted:!!editForm.privacyAccepted,
        profile:{firstName:editForm.firstName,lastName:editForm.lastName,bio:editForm.bio,city:editForm.city,country:editForm.country,gender:editForm.gender,birthday:editForm.birthday||null,avatarUrl:editForm.avatarUrl,coverImage:editForm.coverImage,skills:String(editForm.skills||'').split(',').map((v:string)=>v.trim()).filter(Boolean),socials,fieldVisibility},
        phone:{countryCode:editForm.countryCode,number:editForm.phoneNumber,verified:!!editForm.phoneVerified},
        preferences:{languageCode:editForm.languageCode,theme:editForm.theme,emailNotifications:!!editForm.emailNotifications,pushNotifications:!!editForm.pushNotifications},
      };
      const response=await fetch(API_BASE_URL+'/admin/users/'+editUser._id,{
        method:'PATCH',headers:{Authorization:'Bearer '+(adminAuthService.getToken()||''),'Content-Type':'application/json'},
        body:JSON.stringify(payload),
      });
      const result=await response.json().catch(()=>({}));
      if(!response.ok) throw new Error(result.message||'Update failed ('+response.status+')');
      const updated=result.user||{};
      setData(prev=>prev?{...prev,items:prev.items.map(item=>item._id===editUser._id?({...item,...updated} as AdminUserRow):item)}:prev);
      setEditSuccess('User profile updated and saved to MongoDB.');
      setEditUser(null);
    } catch(e) { setEditError(e instanceof Error?e.message:'Unable to update user'); }
    finally { setEditBusy(false); }
  };
  const load = async (q=query) => {
    setLoading(true); setError('');
    try {
      const params = new URLSearchParams({ q, page:'1', limit:'50' });
      const response = await fetch(`${API_BASE_URL}/admin/users?${params}`, { headers:{ Authorization:`Bearer ${adminAuthService.getToken()||''}` } });
      if(!response.ok) throw new Error(`User list request failed (${response.status})`);
      const result = await response.json();
      if(result.source!=='mongodb') throw new Error('Unexpected data source');
      setData(result);
    } catch(e) { setData(null); setError(e instanceof Error?e.message:'Unable to load users'); }
    finally { setLoading(false); }
  };
  useEffect(()=>{void load('');},[]);
  useEffect(()=>{const timer=setTimeout(()=>{void load(query);},300);return()=>clearTimeout(timer);},[query]);
  return <div className="space-y-5 animate-fade-in min-w-0">
    <div><h2 className="text-2xl font-black text-white">Real user records</h2><p className="mt-1 text-sm text-slate-400">Live records from the production MongoDB users and KYC collections. No demo or generated values.</p></div>
    <div className="flex flex-col gap-3 sm:flex-row">
      <div className="relative min-w-0 flex-1"><Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" size={18}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search username, email, FemoMail, phone or Femo ID…" className="w-full rounded-xl border border-slate-700 bg-slate-900 py-3 pl-11 pr-4 text-sm text-white outline-none focus:border-blue-500"/></div>
      <button onClick={()=>void load()} disabled={loading} className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white disabled:opacity-50"><RefreshCw size={16}/>Refresh</button>
    </div>
    {loading && <p className="rounded-xl bg-slate-900 p-5 text-slate-300">Loading database records…</p>}
    {error && <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-5 text-amber-200">{error}</p>}
    {data && <div className="space-y-3">
      <div className="rounded-xl border border-slate-700/60 bg-slate-900/80 p-4 text-sm font-bold text-slate-300">{data.total.toLocaleString()} real records · Page {data.page} of {Math.max(data.pages,1)}</div>
      {data.items.map(user=><article key={user._id} className="min-w-0 overflow-hidden rounded-2xl border border-slate-700/60 bg-slate-900/80 p-4 sm:p-5">
        <div className="flex min-w-0 items-start gap-3">
          {user.profile?.avatarUrl?<button type="button" onClick={()=>setSelectedUser(selectedUser===user._id?null:user._id)} className="h-12 w-12 shrink-0 overflow-hidden rounded-full ring-1 ring-slate-600 hover:ring-2 hover:ring-blue-400"><img src={user.profile.avatarUrl} alt="" className="h-full w-full object-cover"/></button>:<button type="button" onClick={()=>setSelectedUser(selectedUser===user._id?null:user._id)} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-slate-800 text-slate-400 hover:ring-2 hover:ring-blue-400"><UserRound/></button>}
          <div className="min-w-0 flex-1"><button type="button" onClick={()=>setSelectedUser(selectedUser===user._id?null:user._id)} className="break-words text-left font-bold text-white hover:text-blue-300 hover:underline">{[user.profile?.firstName,user.profile?.lastName].filter(Boolean).join(' ')||user.username}</button><p className="break-all text-sm text-slate-400">@{user.username?.replace(/^@/,'')}</p><p className="mt-1 font-mono text-sm text-blue-300">Femo ID: {user.femoId}</p></div>
          <span className="shrink-0 rounded-full bg-slate-800 px-2.5 py-1 text-xs text-slate-200">{user.status||'Unknown'}</span>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={()=>void requestVerification(user._id,'EMAIL')} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-600">Email Verify</button>
          <button type="button" onClick={()=>void requestVerification(user._id,'PHONE')} className="rounded-lg bg-amber-700 px-3 py-2 text-xs font-bold text-white hover:bg-amber-600">Phone Verify</button>
          <button type="button" onClick={()=>void requestVerification(user._id,'KYC')} className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white hover:bg-blue-500">KYC Verify</button>
          <a href="/verifications" className="rounded-lg border border-slate-600 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-200 hover:border-blue-400">Verification Queue</a>
          <button type="button" onClick={()=>openEditor(user)} className="inline-flex items-center gap-1 rounded-lg bg-violet-700 px-3 py-2 text-xs font-bold text-white hover:bg-violet-600"><Pencil size={13}/> Edit user profile</button>
        </div>
        {(['EMAIL','PHONE','KYC'] as const).map(type=>actionState[user._id+':'+type]?<p key={type} className="mt-2 break-words text-xs text-slate-300">{type}: {actionState[user._id+':'+type]}</p>:null)}
        {selectedUser===user._id && <div className="mt-4 rounded-xl border border-blue-500/30 bg-slate-950 p-4">
          <div className="mb-3 flex items-center justify-between"><h4 className="font-bold text-blue-200">Real user profile</h4><button onClick={()=>setSelectedUser(null)} className="rounded-lg bg-slate-800 px-3 py-1 text-xs text-white">Close</button></div>
          {user.profile?.coverImage && <img src={user.profile.coverImage} alt="" className="mb-3 h-28 w-full rounded-lg object-cover"/>}
          <p className="whitespace-pre-wrap break-words text-sm text-slate-200">{user.profile?.bio||'No bio provided'}</p>
          <div className="mt-3 grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
            <p className="text-slate-300">Location: {[user.profile?.city,user.profile?.country].filter(Boolean).join(', ')||'Not provided'}</p>
            <p className="text-slate-300">Gender: {user.profile?.gender||'Not provided'}</p>
            <p className="text-slate-300">Birthday: {user.profile?.birthday?new Date(user.profile.birthday).toLocaleDateString():'Not provided'}</p>
            <p className="text-slate-300">Joined: {date(user.createdAt)}</p>
            <p className="text-slate-300">Last active: {date(user.lastSeenAt)}</p>
            <p className="text-slate-300">KYC: {user.kyc?.status||'NOT_STARTED'}</p>
          </div>
          {user.profile?.skills?.length ? <div className="mt-3 flex flex-wrap gap-2">{user.profile.skills.map(skill=><span key={skill} className="rounded-full bg-blue-500/10 px-3 py-1 text-xs text-blue-200">{skill}</span>)}</div>:null}
        </div>}
        {selectedUser===user._id && <div className="mt-4 rounded-xl border border-blue-500/20 bg-blue-950/20 p-3">
          <p className="mb-2 text-xs font-bold uppercase tracking-wider text-blue-200">Request verification</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {(['EMAIL','PHONE','KYC'] as const).map(type=><button key={type} type="button" onClick={()=>void requestVerification(user._id,type)} className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:border-blue-400 hover:bg-blue-950/50">Request {type==='KYC'?'KYC':type==='EMAIL'?'Email':'Phone'} Verification</button>)}
          </div>
          {(['EMAIL','PHONE','KYC'] as const).map(type=>actionState[user._id+':'+type]?<p key={type} className="mt-2 break-words text-xs text-slate-300">{type}: {actionState[user._id+':'+type]}</p>:null)}
        </div>}
        <div className="mt-4 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="min-w-0 rounded-xl bg-slate-950/70 p-3"><div className="mb-1 flex items-center gap-2 text-xs text-slate-500"><Mail size={14}/> Email</div><p className="break-all text-sm text-slate-200">{user.email||'Not provided'}</p><div className="mt-2"><Badge ok={!!user.isEmailVerified} yes="Email verified" no="Email not verified"/></div></div>
          <div className="min-w-0 rounded-xl bg-slate-950/70 p-3"><div className="mb-1 text-xs text-slate-500">FemoMail</div><p className="break-all text-sm text-slate-200">{user.femoMail||'Not assigned'}</p></div>
          <div className="min-w-0 rounded-xl bg-slate-950/70 p-3"><div className="mb-1 flex items-center gap-2 text-xs text-slate-500"><Phone size={14}/> Phone number</div><p className="break-all text-sm text-slate-200">{user.phone?.number? `${user.phone.countryCode||''} ${user.phone.number}`.trim():'Not provided'}</p><div className="mt-2"><Badge ok={!!(user.isPhoneVerified||user.phone?.verified)} yes="Phone verified" no="Phone not verified"/></div></div>
          <div className="min-w-0 rounded-xl bg-slate-950/70 p-3"><div className="mb-1 text-xs text-slate-500">KYC verification</div><p className="text-sm font-semibold text-slate-200">{user.kyc?.status||'NOT_STARTED'}</p><p className="mt-1 text-xs text-slate-400">Level: {user.kyc?.level??'Not assigned'} · Documents: {user.kyc?.documentCount??0}</p><p className="mt-1 text-xs text-slate-400">Recorded submissions: {user.kyc?.recordedSubmissions??'Historical count unavailable'}</p><p className="mt-1 text-xs text-slate-400">Approved at: {date(user.kyc?.approvedAt)}</p></div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
          <div className="rounded-lg bg-slate-800/70 p-2 text-slate-300">Roles: {(user.roles||[]).join(', ')||'—'}</div>
          <div className="rounded-lg bg-slate-800/70 p-2 text-slate-300">VIP: {user.isVip?'Yes':'No'}</div>
          <div className="rounded-lg bg-slate-800/70 p-2 text-slate-300">Creator certified: {user.isCreatorCertified?'Yes':'No'}</div>
          <div className="rounded-lg bg-slate-800/70 p-2 text-slate-300">Onboarding: {user.isOnboardingCompleted?'Complete':'Incomplete'}</div>
          <div className="rounded-lg bg-slate-800/70 p-2 text-slate-300">Terms: {user.termsAccepted?'Accepted':'Not accepted'}</div>
          <div className="rounded-lg bg-slate-800/70 p-2 text-slate-300">Privacy: {user.privacyAccepted?'Accepted':'Not accepted'}</div>
        </div>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500"><span className="inline-flex items-center gap-1"><CalendarDays size={13}/> Joined: {date(user.createdAt)}</span><span>Last active: {date(user.lastSeenAt)}</span><span>VIP expires: {date(user.vipExpiresAt)}</span></div>
        {(user.profile?.city||user.profile?.country||user.profile?.gender||user.profile?.birthday)&&<p className="mt-2 break-words text-xs text-slate-400">Profile: {[user.profile?.city,user.profile?.country,user.profile?.gender,user.profile?.birthday?new Date(user.profile.birthday).toLocaleDateString():null].filter(Boolean).join(' · ')}</p>}
      </article>)}
      {data.items.length===0&&<p className="rounded-xl bg-slate-900 p-8 text-center text-slate-400">No matching users in the database.</p>}
    </div>}

    {editUser && <div className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-black/80 p-3 sm:p-6">
      <div className="my-auto w-full max-w-4xl rounded-2xl border border-slate-700 bg-slate-950 p-4 shadow-2xl sm:p-6">
        <div className="mb-5 flex items-start justify-between gap-3"><div><h3 className="text-xl font-black text-white">Edit user profile</h3><p className="mt-1 text-xs text-slate-400">Femo ID {editUser.femoId} · Changes are saved to the production MongoDB user record.</p></div><button type="button" onClick={()=>setEditUser(null)} className="rounded-lg bg-slate-800 p-2 text-slate-300 hover:text-white"><X size={18}/></button></div>
        <div className="space-y-5">
          <section><h4 className="mb-3 text-sm font-bold text-blue-200">Account details</h4><div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{textField('Email','email','email')}{textField('Username','username')}{textField('FemoMail','femoMail')}{textField('Roles (user, creator, vip, moderator)','roles')}</div><div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2"><label className="block"><span className="mb-1 block text-xs text-slate-400">Account status</span><select value={editForm.status} onChange={e=>setEditValue('status',e.target.value)} className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"><option value="active">Active</option><option value="suspended">Suspended</option><option value="deleted">Deleted</option></select></label>{textField('VIP expiry date','vipExpiresAt','date')}</div></section>
          <section><h4 className="mb-3 text-sm font-bold text-blue-200">Personal profile</h4><div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{textField('First name','firstName')}{textField('Last name','lastName')}{textField('City','city')}{textField('Country','country')}{textField('Birthday','birthday','date')}<label className="block"><span className="mb-1 block text-xs text-slate-400">Gender</span><select value={editForm.gender} onChange={e=>setEditValue('gender',e.target.value)} className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white">{['Male','Female','Non-binary','Other','Prefer not to say'].map(v=><option key={v}>{v}</option>)}</select></label>{textField('Avatar image URL','avatarUrl')}{textField('Cover image URL','coverImage')}{textField('Skills (comma separated)','skills')}</div><div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2"><label className="block"><span className="mb-1 block text-xs text-slate-400">Social links (JSON object)</span><textarea value={editForm.socialsJson||'{}'} onChange={e=>setEditValue('socialsJson',e.target.value)} rows={3} className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-xs text-white"/></label><label className="block"><span className="mb-1 block text-xs text-slate-400">Profile field visibility (JSON object)</span><textarea value={editForm.visibilityJson||'{}'} onChange={e=>setEditValue('visibilityJson',e.target.value)} rows={3} className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-xs text-white"/></label></div><label className="mt-3 block"><span className="mb-1 block text-xs text-slate-400">Bio</span><textarea value={editForm.bio} onChange={e=>setEditValue('bio',e.target.value)} rows={3} className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-blue-500"/></label></section>
          <section><h4 className="mb-3 text-sm font-bold text-blue-200">Contact information</h4><div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{textField('Phone country code','countryCode')}{textField('Phone number','phoneNumber')}</div></section>
          <section><h4 className="mb-3 text-sm font-bold text-blue-200">Verification and account controls</h4><div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">{checkField('Email verified','isEmailVerified')}{checkField('Phone verified (account)','isPhoneVerified')}{checkField('Phone verified (phone record)','phoneVerified')}{checkField('VIP enabled','isVip')}{checkField('Creator certified','isCreatorCertified')}{checkField('Onboarding completed','isOnboardingCompleted')}{checkField('Terms accepted','termsAccepted')}{checkField('Privacy accepted','privacyAccepted')}</div></section>
          <section><h4 className="mb-3 text-sm font-bold text-blue-200">Preferences</h4><div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{textField('Language code','languageCode')}<label className="block"><span className="mb-1 block text-xs text-slate-400">Theme</span><select value={editForm.theme} onChange={e=>setEditValue('theme',e.target.value)} className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"><option value="light">Light</option><option value="dark">Dark</option><option value="auto">Auto</option></select></label></div><div className="mt-3 flex flex-wrap gap-2">{checkField('Email notifications','emailNotifications')}{checkField('Push notifications','pushNotifications')}</div></section>
        </div>
        {editError&&<p className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200">{editError}</p>}
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button type="button" onClick={()=>setEditUser(null)} className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-300">Cancel</button><button type="button" disabled={editBusy} onClick={()=>void saveUser()} className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2 text-sm font-bold text-white hover:bg-blue-500 disabled:opacity-50"><Save size={15}/>{editBusy?'Saving…':'Save user changes'}</button></div>
      </div>
    </div>}
    {editSuccess&&<div className="fixed bottom-4 right-4 z-[110] rounded-xl border border-emerald-500/30 bg-emerald-950 px-4 py-3 text-sm text-emerald-200 shadow-xl">{editSuccess}<button onClick={()=>setEditSuccess('')} className="ml-3 font-bold">×</button></div>}
  </div>;
};

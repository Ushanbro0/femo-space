import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, RefreshCw, ShieldCheck, ShieldAlert, Mail, Phone, UserRound, CalendarDays, Pencil, Save, X, Globe, Users, Radio, Ban, Trash2, RotateCcw, Eye } from 'lucide-react';
import { API_BASE_URL } from '../config';
import { adminAuthService } from '../services/adminAuth.service';
import { COUNTRIES } from '../data/countries';

type AdminUserRow = {
  _id: string; femoId: number; username: string; email: string; femoMail: string;
  profile?: { firstName?: string; lastName?: string; avatarUrl?: string; coverImage?: string; skills?: string[]; socials?: Record<string,string>; fieldVisibility?: Record<string,boolean>; city?: string; country?: string; gender?: string; birthday?: string; bio?: string };
  phone?: { countryCode?: string; number?: string; verified?: boolean };
  roles?: string[]; status?: string; isEmailVerified?: boolean; isPhoneVerified?: boolean;
  createdAt?: string; updatedAt?: string; lastSeenAt?: string; isVip?: boolean; vipExpiresAt?: string;
  isCreatorCertified?: boolean; isOnboardingCompleted?: boolean; termsAccepted?: boolean; privacyAccepted?: boolean;
  kyc?: { status?: string; level?: number | null; approvedAt?: string | null; recordedSubmissions?: number | null; documentCount?: number };
  preferences?: { languageCode?: string; theme?: string; emailNotifications?: boolean; pushNotifications?: boolean };
  accountRestriction?: { type?: string; startedAt?: string; expiresAt?: string; reason?: string } | null;
};
type Result = { source: string; items: AdminUserRow[]; total: number; page: number; pages: number };
type CreatorSpacePerson = { _id?: string; username?: string; femoId?: number; femoMail?: string; email?: string; profile?: { firstName?: string; lastName?: string; avatarUrl?: string } };
type CreatorSpace = { _id: string; type: 'page'|'group'|'channel'; name: string; slug?: string; description?: string; bio?: string; avatarUrl?: string; coverUrl?: string; location?: string; visibility?: string; status?: string; restrictionType?: string; restrictionReason?: string; restrictionStartedAt?: string; restrictionExpiresAt?: string; targetCountries?: string[]; categories?: string[]; socialLinks?: Record<string,string>; createdAt?: string; updatedAt?: string; isCreatorCertified?: boolean; creatorBadgeRequested?: boolean; isVip?: boolean; ownerId?: CreatorSpacePerson|string|null; primaryAdmin?: CreatorSpacePerson|null; admins?: Array<{userId:CreatorSpacePerson;role:string;status:string;joinedAt?:string}>; authors?: Array<{userId:CreatorSpacePerson;role:string;status:string;joinedAt?:string}>; members?: Array<{userId:CreatorSpacePerson;role:string;status:string;joinedAt?:string}>; authorInvites?: Array<{userId:CreatorSpacePerson;status:string;createdAt?:string}>; stats?: Record<string,number>; userRelationship?: string; adminModerationHistory?: Array<{action:string;reason?:string;adminName?:string;createdAt?:string}> };
const CREATOR_SPACE_CATEGORIES = ['Art & Design','Automotive','Beauty','Business','Community','Education','Entertainment','Fashion','Food & Drink','Gaming','Health & Fitness','Lifestyle','Music','News & Media','Nonprofit','Photography','Science & Technology','Shopping & Retail','Sports','Travel'];
const COUNTRY_CODES = 'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW'.split(' ');
const COUNTRY_NAMES = new Intl.DisplayNames(['en'], { type: 'region' });
const countryLabel = (code: string) => COUNTRY_NAMES.of(code) || code;
const normalizeCountry = (value: string) => { const raw=String(value||'').trim(); if(!raw) return ''; const upper=raw.toUpperCase(); if(COUNTRY_CODES.includes(upper)) return upper; return COUNTRY_CODES.find(code=>countryLabel(code).toLowerCase()===raw.toLowerCase()) || raw; };
const date = (value?: string | null) => value ? new Date(value).toLocaleString() : 'Not recorded';
const Badge = ({ok,yes='Verified',no='Not verified'}:{ok:boolean;yes?:string;no?:string}) =>
  <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${ok?'bg-emerald-500/15 text-emerald-300':'bg-amber-500/15 text-amber-200'}`}>
    {ok?<ShieldCheck size={13}/>:<ShieldAlert size={13}/>} {ok?yes:no}
  </span>;

export const UserList: React.FC = () => {
  const [searchParams] = useSearchParams();
  const [query,setQuery] = useState(searchParams.get('q')||'');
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
  const [restrictionUser,setRestrictionUser] = useState<AdminUserRow|null>(null);
  const [restrictionType,setRestrictionType] = useState<'BANNED'|'SUSPENDED'|'BLOCKED'|'ACTIVE'>('BANNED');
  const [restrictionDuration,setRestrictionDuration] = useState('d:7');
  const [restrictionReason,setRestrictionReason] = useState('');
  const [actionBusy,setActionBusy] = useState(false);
  const [actionError,setActionError] = useState('');
  const [femoIdUser,setFemoIdUser] = useState<AdminUserRow|null>(null);
  const [femoIdValue,setFemoIdValue] = useState('');
  const [creatorSpaces,setCreatorSpaces] = useState<CreatorSpace[]>([]);
  const [creatorSpacesLoading,setCreatorSpacesLoading] = useState(false);
  const [creatorSpacesError,setCreatorSpacesError] = useState('');
  const [selectedCreatorSpace,setSelectedCreatorSpace] = useState<CreatorSpace|null>(null);
  const [creatorSpaceDetailLoading,setCreatorSpaceDetailLoading] = useState(false);
  const [creatorSpaceActionBusy,setCreatorSpaceActionBusy] = useState(false);
  const [creatorSpaceActionError,setCreatorSpaceActionError] = useState('');
  const [creatorSpaceSaving,setCreatorSpaceSaving] = useState(false);
  const [creatorSpaceEditPeople,setCreatorSpaceEditPeople] = useState({ownerFemoId:'',adminsFemoIds:'',authorsFemoIds:''});
  const [adminFemoIdInput,setAdminFemoIdInput] = useState('');
  const [authorFemoIdInput,setAuthorFemoIdInput] = useState('');
  const [creatorBadgeRequest,setCreatorBadgeRequest] = useState(false);
  const [creatorSpaceModeration,setCreatorSpaceModeration] = useState<{entity:CreatorSpace;action:'block'|'suspend'|'restore'|'delete'}|null>(null);
  const [creatorSpaceDuration,setCreatorSpaceDuration] = useState('7');
  const [creatorSpaceReason,setCreatorSpaceReason] = useState('');
  const [creatorSpaceDeleteConfirm,setCreatorSpaceDeleteConfirm] = useState('');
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
      status:user.status||'active', roles:(user.roles?.length?user.roles:['user']),
      isEmailVerified:!!user.isEmailVerified, isPhoneVerified:!!(user.isPhoneVerified||user.phone?.verified),
      phoneVerified:!!user.phone?.verified, isVip:!!user.isVip, vipExpiresAt:user.vipExpiresAt?user.vipExpiresAt.slice(0,10):'',
      isCreatorCertified:!!user.isCreatorCertified, isOnboardingCompleted:!!user.isOnboardingCompleted,
      termsAccepted:!!user.termsAccepted, privacyAccepted:!!user.privacyAccepted,
      firstName:user.profile?.firstName||'', lastName:user.profile?.lastName||'', bio:user.profile?.bio||'',
      city:user.profile?.city||'', country:normalizeCountry(user.profile?.country||''), gender:user.profile?.gender||'Prefer not to say',
      birthday:user.profile?.birthday?user.profile.birthday.slice(0,10):'', avatarUrl:user.profile?.avatarUrl||'',
      coverImage:user.profile?.coverImage||'', skills:(user.profile?.skills||[]).join(', '),
      socialsJson:JSON.stringify(user.profile?.socials||{},null,2), visibilityJson:JSON.stringify(user.profile?.fieldVisibility||{},null,2),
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
      let socials:any, fieldVisibility:any;
      try { socials=JSON.parse(editForm.socialsJson||'{}'); fieldVisibility=JSON.parse(editForm.visibilityJson||'{}'); }
      catch { throw new Error('Social links and field visibility must contain valid JSON objects.'); }
      if(!socials||typeof socials!=='object'||Array.isArray(socials)||!fieldVisibility||typeof fieldVisibility!=='object'||Array.isArray(fieldVisibility)) throw new Error('Social links and field visibility must be JSON objects.');
      const payload = {
        email:String(editForm.email||'').trim().toLowerCase(), username:String(editForm.username||'').trim(),
        femoMail:String(editForm.femoMail||'').trim(), roles:Array.isArray(editForm.roles)?editForm.roles.filter((v:string)=>['user','creator','vip','moderator'].includes(v)):['user'],
        // Changing the login email invalidates its previous verification.
        isEmailVerified:String(editForm.email||'').trim().toLowerCase()===String(editUser.email||'').trim().toLowerCase() ? !!editForm.isEmailVerified : false,
        isPhoneVerified:!!editForm.isPhoneVerified,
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

  const openRestriction = (user:AdminUserRow, type:'BANNED'|'SUSPENDED'|'BLOCKED'|'ACTIVE') => {
    setRestrictionUser(user); setRestrictionType(type); setRestrictionReason(''); setActionError('');
    setRestrictionDuration(type==='BANNED'?'d:7':type==='SUSPENDED'?'y:1':'m:30');
  };
  const saveRestriction = async () => {
    if(!restrictionUser) return;
    setActionBusy(true); setActionError('');
    try {
      const body:any={action:restrictionType,reason:restrictionReason.trim()};
      if(restrictionType==='BANNED') body.durationDays=Number(restrictionDuration.split(':')[1]);
      if(restrictionType==='SUSPENDED') body.durationYears=Number(restrictionDuration.split(':')[1]);
      if(restrictionType==='BLOCKED') {
        const [unit,value]=restrictionDuration.split(':');
        if(unit==='m') body.durationMinutes=Number(value); else body.durationDays=Number(value);
      }
      const response=await fetch(API_BASE_URL+'/admin/users/'+restrictionUser._id+'/status',{
        method:'PATCH',headers:{Authorization:'Bearer '+(adminAuthService.getToken()||''),'Content-Type':'application/json'},body:JSON.stringify(body),
      });
      const result=await response.json().catch(()=>({}));
      if(!response.ok) throw new Error(result.message||'Account status update failed');
      setRestrictionUser(null); await load(query);
      setEditSuccess(restrictionType==='ACTIVE'?'Account reactivated.':'Account restriction saved.');
    } catch(e) { setActionError(e instanceof Error?e.message:'Unable to update account status'); }
    finally { setActionBusy(false); }
  };
  const permanentlyDeleteUser = async (user:AdminUserRow) => {
    const confirmation=window.prompt('PERMANENT DELETE: This permanently removes the user account and associated KYC/verification records. Type DELETE to continue.');
    if(confirmation!=='DELETE') return;
    setActionBusy(true); setActionError('');
    try {
      const response=await fetch(API_BASE_URL+'/admin/users/'+user._id,{
        method:'DELETE',headers:{Authorization:'Bearer '+(adminAuthService.getToken()||''),'Content-Type':'application/json'},body:JSON.stringify({confirm:'DELETE'}),
      });
      const result=await response.json().catch(()=>({}));
      if(!response.ok) throw new Error(result.message||'Permanent deletion failed');
      await load(query); setEditSuccess('User account permanently deleted.');
    } catch(e) { window.alert(e instanceof Error?e.message:'Unable to delete account'); }
    finally { setActionBusy(false); }
  };
  const saveFemoId = async () => {
    if(!femoIdUser) return;
    setActionBusy(true); setActionError('');
    try {
      const response=await fetch(API_BASE_URL+'/admin/users/'+femoIdUser._id+'/femo-id',{
        method:'PATCH',headers:{Authorization:'Bearer '+(adminAuthService.getToken()||''),'Content-Type':'application/json'},body:JSON.stringify({femoId:Number(femoIdValue)}),
      });
      const result=await response.json().catch(()=>({}));
      if(!response.ok) throw new Error(result.message||'Femo ID update failed. Only Super Admin can change Femo IDs.');
      setFemoIdUser(null); await load(query); setEditSuccess('Femo ID changed successfully.');
    } catch(e) { setActionError(e instanceof Error?e.message:'Unable to change Femo ID'); }
    finally { setActionBusy(false); }
  };


  const loadCreatorSpaces = async (userId:string) => {
    setCreatorSpacesLoading(true); setCreatorSpacesError('');
    try {
      const response=await fetch(API_BASE_URL+'/creator-studio/admin/users/'+userId+'/entities',{headers:{Authorization:'Bearer '+(adminAuthService.getToken()||'')}});
      const result=await response.json().catch(()=>[]);
      if(!response.ok) throw new Error(result.message||'Unable to load Pages, Channels and Groups');
      setCreatorSpaces(Array.isArray(result)?result:[]);
    } catch(e) { setCreatorSpaces([]); setCreatorSpacesError(e instanceof Error?e.message:'Unable to load creator spaces'); }
    finally { setCreatorSpacesLoading(false); }
  };
  const openCreatorSpace = async (id:string) => {
    const existing=creatorSpaces.find(item=>item._id===id);
    if(existing) setSelectedCreatorSpace(existing);
    setCreatorSpaceDetailLoading(true); setCreatorSpaceActionError('');
    try {
      const response=await fetch(API_BASE_URL+'/creator-studio/admin/entities/'+id,{headers:{Authorization:'Bearer '+(adminAuthService.getToken()||'')}});
      const result=await response.json().catch(()=>({}));
      if(!response.ok) throw new Error(result.message||'Unable to load creator-space details');
      setSelectedCreatorSpace(result);
      setCreatorSpaceEditPeople({ownerFemoId:String(result.primaryAdmin?.femoId||result.ownerId?.femoId||''),adminsFemoIds:(result.admins||[]).filter((p:any)=>p.role!=='owner').map((p:any)=>String(p.userId?.femoId||'')).filter(Boolean).join(','),authorsFemoIds:(result.authors||[]).map((p:any)=>String(p.userId?.femoId||'')).filter(Boolean).join(',')}); setAdminFemoIdInput(''); setAuthorFemoIdInput(''); setCreatorBadgeRequest(false);
    } catch(e) { setCreatorSpaceActionError(e instanceof Error?e.message:'Unable to load details'); }
    finally { setCreatorSpaceDetailLoading(false); }
  };
  const saveCreatorSpace = async () => {
    if(!selectedCreatorSpace) return;
    setCreatorSpaceSaving(true); setCreatorSpaceActionError('');
    const parseFemoIds=(value:string)=>value.split(',').map(v=>v.trim()).filter(Boolean);
    try {
      const resolveFemoIds=async(values:string[])=>Promise.all(values.map(async value=>{
        if(!/^\d+$/.test(value)) throw new Error('Enter numeric Femo IDs only.');
        const lookup=await fetch(API_BASE_URL+'/creator-studio/admin/users/lookup/'+encodeURIComponent(value),{headers:{Authorization:'Bearer '+(adminAuthService.getToken()||'')}});
        const data=await lookup.json().catch(()=>({}));
        if(!lookup.ok) throw new Error(data.message||('No user found for Femo ID '+value));
        return data._id as string;
      }));
      const ownerIds=await resolveFemoIds([creatorSpaceEditPeople.ownerFemoId.trim()]);
      if(!creatorSpaceEditPeople.ownerFemoId.trim()) throw new Error('Primary owner Femo ID is required.');
      const adminIds=await resolveFemoIds(parseFemoIds(creatorSpaceEditPeople.adminsFemoIds));
      const authorIds=await resolveFemoIds(parseFemoIds(creatorSpaceEditPeople.authorsFemoIds));
      const response=await fetch(API_BASE_URL+'/creator-studio/admin/entities/'+selectedCreatorSpace._id,{
        method:'PATCH',headers:{Authorization:'Bearer '+(adminAuthService.getToken()||''),'Content-Type':'application/json'},
        body:JSON.stringify({
          name:selectedCreatorSpace.name,bio:selectedCreatorSpace.bio||'',location:selectedCreatorSpace.location||'',
          avatarUrl:selectedCreatorSpace.avatarUrl||'',coverUrl:selectedCreatorSpace.coverUrl||'',
          visibility:selectedCreatorSpace.visibility||'public',description:selectedCreatorSpace.description||'',
          categories:selectedCreatorSpace.categories||[],targetCountries:selectedCreatorSpace.targetCountries||[],
          primaryAdminId:ownerIds[0],admins:adminIds,authors:authorIds,
          isCreatorCertified:!!selectedCreatorSpace.isCreatorCertified,isVip:!!selectedCreatorSpace.isVip,
          requestCreatorBadge:creatorBadgeRequest,
        }),
      });
      const result=await response.json().catch(()=>({}));
      if(!response.ok) throw new Error(result.message||'Creator space update failed');
      setSelectedCreatorSpace(result.entity||selectedCreatorSpace);
      if(selectedUser) await loadCreatorSpaces(selectedUser);
      setCreatorSpaceActionError('');
      setEditSuccess('Creator space updated. Notifications sent to the primary owner, admins and authors.');
    } catch(e) { setCreatorSpaceActionError(e instanceof Error?e.message:'Creator space update failed'); }
    finally { setCreatorSpaceSaving(false); }
  };
  const moderateCreatorSpace = async (entity:CreatorSpace,action:'block'|'suspend'|'restore'|'delete') => {
    setCreatorSpaceDuration(action==='block'?'7':'1');
    setCreatorSpaceReason('');
    setCreatorSpaceDeleteConfirm('');
    setCreatorSpaceActionError('');
    setCreatorSpaceModeration({entity,action});
  };
  const submitCreatorSpaceModeration = async (entity:CreatorSpace,action:'block'|'suspend'|'restore'|'delete',duration:number,reason:string) => {
    if(action==='delete' && creatorSpaceDeleteConfirm!=='DELETE') {
      setCreatorSpaceActionError('Type DELETE to confirm permanent deletion.');
      return;
    }
    setCreatorSpaceActionBusy(true); setCreatorSpaceActionError('');
    try {
      const response=await fetch(API_BASE_URL+'/creator-studio/admin/entities/'+entity._id+'/status',{method:'PATCH',headers:{Authorization:'Bearer '+(adminAuthService.getToken()||''),'Content-Type':'application/json'},body:JSON.stringify({action,reason,durationDays:action==='block'?duration:undefined,durationMonths:action==='suspend'?duration:undefined})});
      const result=await response.json().catch(()=>({}));
      if(!response.ok) throw new Error(result.message||'Creator-space action failed');
      setCreatorSpaceModeration(null);
      if(selectedUser) await loadCreatorSpaces(selectedUser);
      if(action==='delete') setSelectedCreatorSpace(null);
      else if(result.entity) setSelectedCreatorSpace(result.entity);
      setEditSuccess(action==='delete'?'Creator space permanently deleted.':'Creator space '+action+' applied and notifications sent.');
    } catch(e) { setCreatorSpaceActionError(e instanceof Error?e.message:'Creator-space action failed'); }
    finally { setCreatorSpaceActionBusy(false); }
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
  useEffect(()=>{const initial=searchParams.get('q')||'';if(initial)setQuery(initial);void load(initial);},[]);
  useEffect(()=>{if(selectedUser) void loadCreatorSpaces(selectedUser); else {setCreatorSpaces([]);setCreatorSpacesError('');}},[selectedUser]);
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
          <div className="shrink-0 text-right"><span className="rounded-full bg-slate-800 px-2.5 py-1 text-xs text-slate-200">{user.status||'Unknown'}</span>{user.accountRestriction?.expiresAt&&<p className="mt-1 text-[10px] text-amber-300">Until {new Date(user.accountRestriction.expiresAt).toLocaleDateString()}</p>}</div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={()=>void requestVerification(user._id,'EMAIL')} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-600">Email Verify</button>
          <button type="button" onClick={()=>void requestVerification(user._id,'PHONE')} className="rounded-lg bg-amber-700 px-3 py-2 text-xs font-bold text-white hover:bg-amber-600">Phone Verify</button>
          <button type="button" onClick={()=>void requestVerification(user._id,'KYC')} className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white hover:bg-blue-500">KYC Verify</button>
          <a href="/verifications" className="rounded-lg border border-slate-600 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-200 hover:border-blue-400">Verification Queue</a>
          <button type="button" onClick={()=>openEditor(user)} className="inline-flex items-center gap-1 rounded-lg bg-violet-700 px-3 py-2 text-xs font-bold text-white hover:bg-violet-600"><Pencil size={13}/> Edit user profile</button>
          <button type="button" onClick={()=>setSelectedUser(selectedUser===user._id?null:user._id)} className="inline-flex items-center gap-1 rounded-lg border border-violet-400/40 bg-violet-950/70 px-3 py-2 text-xs font-bold text-violet-200 hover:bg-violet-900">{selectedUser===user._id?'Hide creator spaces':'Pages / Channels / Groups'}</button>
          <button type="button" onClick={()=>openRestriction(user,'BANNED')} className="rounded-lg bg-orange-700 px-3 py-2 text-xs font-bold text-white hover:bg-orange-600">Banned</button>
          <button type="button" onClick={()=>openRestriction(user,'SUSPENDED')} className="rounded-lg bg-red-800 px-3 py-2 text-xs font-bold text-white hover:bg-red-700">Suspended</button>
          <button type="button" onClick={()=>openRestriction(user,'BLOCKED')} className="rounded-lg bg-rose-700 px-3 py-2 text-xs font-bold text-white hover:bg-rose-600">Block</button>
          <button type="button" onClick={()=>openRestriction(user,'ACTIVE')} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-600">Active</button>
          {adminAuthService.getCurrentUser()?.role==='SUPER_ADMIN' && <button type="button" onClick={()=>{setFemoIdUser(user);setFemoIdValue(String(user.femoId));setActionError('');}} className="rounded-lg border border-cyan-500/40 bg-cyan-950/50 px-3 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-900">Change Femo ID</button>}
          <button type="button" onClick={()=>void permanentlyDeleteUser(user)} disabled={actionBusy} className="rounded-lg bg-black px-3 py-2 text-xs font-bold text-red-300 ring-1 ring-red-700 hover:bg-red-950 disabled:opacity-50">Delete permanently</button>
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

        {selectedUser===user._id && <section className="mt-4 rounded-xl border border-violet-500/30 bg-violet-950/15 p-3 sm:p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div><h4 className="font-bold text-violet-200">Pages · Channels · Groups</h4><p className="mt-1 text-xs text-slate-400">Real creator spaces owned, administered or authored by this user.</p></div><button type="button" onClick={()=>void loadCreatorSpaces(user._id)} className="rounded-lg border border-violet-500/30 bg-slate-900 px-3 py-2 text-xs font-bold text-violet-200">Refresh spaces</button></div>
            {creatorSpacesLoading&&<p className="text-sm text-slate-400">Loading real creator spaces…</p>}
            {creatorSpacesError&&<p className="rounded-lg bg-red-950/50 p-3 text-xs text-red-200">{creatorSpacesError}</p>}
            {!creatorSpacesLoading&&!creatorSpacesError&&creatorSpaces.length===0&&<p className="rounded-lg bg-slate-900 p-3 text-sm text-slate-400">No Pages, Channels or Groups are linked to this user.</p>}
            <div className="space-y-3">{creatorSpaces.map(space=>{
              const Icon=space.type==='page'?Globe:space.type==='channel'?Radio:Users;
              const owner=(space.primaryAdmin||space.ownerId) as CreatorSpacePerson|null;
              const people=[...(space.admins||[]),...(space.authors||[])];
              const uniquePeople=people.filter((p,i)=>p.userId&&people.findIndex(x=>String(x.userId?._id)===String(p.userId?._id))===i);
              return <article key={space._id} className="rounded-xl border border-slate-700 bg-slate-950/80 p-3">
                <div className="flex items-start gap-3">
                  <button type="button" onClick={()=>void openCreatorSpace(space._id)} className="h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-slate-700 bg-slate-800" aria-label={'Open '+space.type+' details'}>{space.avatarUrl?<img src={space.avatarUrl} alt="" className="h-full w-full object-cover"/>:<span className="flex h-full w-full items-center justify-center text-violet-300"><Icon size={22}/></span>}</button>
                  <div className="min-w-0 flex-1"><button type="button" onClick={()=>void openCreatorSpace(space._id)} className="break-words text-left font-bold text-white hover:text-violet-300 hover:underline">{space.name}</button><p className="mt-0.5 text-xs capitalize text-violet-300">{space.type} · {space.userRelationship||'member'} · {space.status||'active'}</p><p className="mt-1 break-all text-xs text-slate-500">{space.slug||space._id}</p><p className="mt-1 text-[11px] text-slate-500">Created: {date(space.createdAt)}</p></div>
                  <button type="button" onClick={()=>void openCreatorSpace(space._id)} className="rounded-lg bg-slate-800 p-2 text-slate-300 hover:text-white" title="Open full details"><Eye size={16}/></button>
                </div>
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="rounded-lg bg-slate-900 p-2"><p className="mb-1 text-[10px] font-bold uppercase text-slate-500">Primary admin / owner</p>{owner&&typeof owner==='object'?<button type="button" onClick={()=>owner._id&&window.open('/users?q='+encodeURIComponent(owner.username||String(owner._id)),'_blank','noopener')} className="flex items-center gap-2 text-left text-xs text-slate-200 hover:text-blue-300">{owner.profile?.avatarUrl?<img src={owner.profile.avatarUrl} alt="" className="h-7 w-7 rounded-full object-cover"/>:<span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-800"><UserRound size={14}/></span>}<span>{[owner.profile?.firstName,owner.profile?.lastName].filter(Boolean).join(' ')||owner.username||'Unknown'}<span className="block text-[10px] text-slate-500">Femo ID: {owner.femoId??'—'}</span></span></button>:<span className="text-xs text-slate-500">Not available</span>}</div>
                  <div className="rounded-lg bg-slate-900 p-2"><p className="mb-1 text-[10px] font-bold uppercase text-slate-500">Admins and authors</p>{uniquePeople.length?uniquePeople.map((person,i)=><div key={i} className="mb-1 flex items-center gap-2 text-xs text-slate-300">{person.userId?.profile?.avatarUrl?<img src={person.userId.profile.avatarUrl} alt="" className="h-6 w-6 rounded-full object-cover"/>:<span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-800"><UserRound size={12}/></span>}<span className="min-w-0 truncate">{[person.userId?.profile?.firstName,person.userId?.profile?.lastName].filter(Boolean).join(' ')||person.userId?.username||'Unknown'} <span className="text-slate-500">({person.role})</span></span></div>):<span className="text-xs text-slate-500">No additional admins/authors</span>}</div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" onClick={()=>void openCreatorSpace(space._id)} className="rounded-lg bg-violet-700 px-3 py-2 text-xs font-bold text-white">Open full details</button>
                  {space.status==='restricted'||space.status==='deleted'?<button type="button" disabled={creatorSpaceActionBusy} onClick={()=>void moderateCreatorSpace(space,'restore')} className="inline-flex items-center gap-1 rounded-lg bg-emerald-800 px-3 py-2 text-xs font-bold text-white"><RotateCcw size={13}/> Restore</button>:<><button type="button" disabled={creatorSpaceActionBusy} onClick={()=>void moderateCreatorSpace(space,'block')} className="inline-flex items-center gap-1 rounded-lg bg-amber-800 px-3 py-2 text-xs font-bold text-white"><Ban size={13}/> Block</button><button type="button" disabled={creatorSpaceActionBusy} onClick={()=>void moderateCreatorSpace(space,'suspend')} className="rounded-lg bg-orange-800 px-3 py-2 text-xs font-bold text-white">Suspend</button></>}
                  {space.status!=='deleted'&&<button type="button" disabled={creatorSpaceActionBusy} onClick={()=>void moderateCreatorSpace(space,'delete')} className="inline-flex items-center gap-1 rounded-lg bg-black px-3 py-2 text-xs font-bold text-red-300 ring-1 ring-red-800"><Trash2 size={13}/> Delete {space.type}</button>}
                </div>
              </article>;
            })}</div>
          </section>}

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



    {selectedCreatorSpace && <div className="fixed inset-0 z-[180] flex items-start justify-center overflow-y-auto bg-black/85 p-3 sm:p-6">
      <div className="my-auto w-full max-w-4xl rounded-2xl border border-violet-500/30 bg-slate-950 p-4 shadow-2xl sm:p-6">
        <div className="mb-4 flex items-start justify-between gap-3"><div className="flex min-w-0 items-center gap-3">{selectedCreatorSpace.avatarUrl?<img src={selectedCreatorSpace.avatarUrl} alt="" className="h-14 w-14 rounded-xl object-cover"/>:<div className="flex h-14 w-14 items-center justify-center rounded-xl bg-slate-800 text-violet-300">{selectedCreatorSpace.type==='page'?<Globe/>:selectedCreatorSpace.type==='channel'?<Radio/>:<Users/>}</div>}<div className="min-w-0"><h3 className="break-words text-xl font-black capitalize text-white">{selectedCreatorSpace.name}</h3><p className="text-xs capitalize text-violet-300">{selectedCreatorSpace.type} · {selectedCreatorSpace.status||'active'} · {selectedCreatorSpace.visibility||'visibility unknown'}</p></div></div><button type="button" onClick={()=>setSelectedCreatorSpace(null)} className="rounded-lg bg-slate-800 p-2 text-white"><X size={18}/></button></div>
        {creatorSpaceDetailLoading&&<p className="text-sm text-slate-400">Loading full record…</p>}
        {creatorSpaceActionError&&<p className="mb-3 rounded-lg bg-red-950 p-3 text-sm text-red-200">{creatorSpaceActionError}</p>}
        {selectedCreatorSpace.coverUrl&&<img src={selectedCreatorSpace.coverUrl} alt="" className="mb-4 h-36 w-full rounded-xl object-cover"/>}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-xl bg-slate-900 p-3"><p className="text-xs font-bold uppercase text-slate-500">Record and timestamps</p><p className="mt-2 break-all text-sm text-slate-200">ID: {selectedCreatorSpace._id}</p><p className="mt-1 text-sm text-slate-300">Slug: {selectedCreatorSpace.slug||'—'}</p><p className="mt-1 text-sm text-slate-300">Created: {date(selectedCreatorSpace.createdAt)}</p><p className="mt-1 text-sm text-slate-300">Last updated: {date(selectedCreatorSpace.updatedAt)}</p><p className="mt-1 text-sm text-slate-300">Name last changed: {date((selectedCreatorSpace as any).nameChangedAt)}</p></div>
          <div className="rounded-xl bg-slate-900 p-3"><p className="text-xs font-bold uppercase text-slate-500">Visibility and metrics</p><p className="mt-2 text-sm text-slate-300">Visibility: {selectedCreatorSpace.visibility||'—'}</p><p className="mt-1 text-sm text-slate-300">Status: {selectedCreatorSpace.status||'—'} {selectedCreatorSpace.restrictionType?'('+selectedCreatorSpace.restrictionType+')':''}</p><p className="mt-1 text-sm text-slate-300">Members: {selectedCreatorSpace.stats?.membersCount??selectedCreatorSpace.members?.length??0} · Followers: {selectedCreatorSpace.stats?.followersCount??0} · Subscribers: {selectedCreatorSpace.stats?.subscribersCount??0}</p><p className="mt-1 text-sm text-slate-300">Posts: {(selectedCreatorSpace as any).postCount??0}</p><p className="mt-1 text-sm text-slate-300">Location: {selectedCreatorSpace.location||'—'}</p></div>
        </div>
        <div className="mt-3 rounded-xl bg-slate-900 p-3"><p className="text-xs font-bold uppercase text-slate-500">Description and profile</p><p className="mt-2 whitespace-pre-wrap break-words text-sm text-slate-200">{selectedCreatorSpace.description||'No description'}</p><p className="mt-2 whitespace-pre-wrap break-words text-sm text-slate-400">{selectedCreatorSpace.bio||'No bio'}</p><p className="mt-2 text-xs text-slate-400">Categories: {(selectedCreatorSpace.categories||[]).join(', ')||'—'}</p><p className="mt-1 text-xs text-slate-400">Target countries: {(selectedCreatorSpace.targetCountries||[]).join(', ')||'—'}</p><div className="mt-2 flex flex-wrap gap-3">{Object.entries(selectedCreatorSpace.socialLinks||{}).map(([k,v])=><span key={k} className="break-all text-xs text-slate-400">{k}: {String(v)}</span>)}</div></div>
        <section className="mt-4 rounded-xl border border-violet-500/30 bg-violet-950/20 p-3">
          <h4 className="mb-3 text-sm font-bold text-violet-200">Admin editing — Pages / Groups / Channels</h4>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="text-xs text-slate-300">Name<input value={selectedCreatorSpace.name||''} onChange={e=>setSelectedCreatorSpace({...selectedCreatorSpace,name:e.target.value})} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 p-2 text-sm text-white"/></label>
            <label className="text-xs text-slate-300">Location<input value={selectedCreatorSpace.location||''} onChange={e=>setSelectedCreatorSpace({...selectedCreatorSpace,location:e.target.value})} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 p-2 text-sm text-white"/></label>
            <label className="text-xs text-slate-300">Profile image URL<input value={selectedCreatorSpace.avatarUrl||''} onChange={e=>setSelectedCreatorSpace({...selectedCreatorSpace,avatarUrl:e.target.value})} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 p-2 text-sm text-white"/></label>
            <label className="text-xs text-slate-300">Cover image URL<input value={selectedCreatorSpace.coverUrl||''} onChange={e=>setSelectedCreatorSpace({...selectedCreatorSpace,coverUrl:e.target.value})} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 p-2 text-sm text-white"/></label>
            <label className="text-xs text-slate-300">Visibility<select value={selectedCreatorSpace.visibility||'public'} onChange={e=>setSelectedCreatorSpace({...selectedCreatorSpace,visibility:e.target.value})} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 p-2 text-sm text-white"><option value="public">Public</option><option value="private">Private</option><option value="hidden">Hidden</option></select></label>
            <label className="text-xs text-slate-300">Status (use moderation actions below)<input readOnly value={selectedCreatorSpace.status||'active'} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-800 p-2 text-sm text-slate-400"/></label>
          </div>
          <label className="mt-3 block text-xs text-slate-300">Bio<textarea value={selectedCreatorSpace.bio||''} onChange={e=>setSelectedCreatorSpace({...selectedCreatorSpace,bio:e.target.value})} rows={2} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 p-2 text-sm text-white"/></label>
          <label className="mt-3 block text-xs text-slate-300">Description<textarea value={selectedCreatorSpace.description||''} onChange={e=>setSelectedCreatorSpace({...selectedCreatorSpace,description:e.target.value})} rows={3} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 p-2 text-sm text-white"/></label>
          <div className="mt-3"><p className="mb-2 text-xs font-semibold text-slate-300">Categories — select all that apply</p><div className="grid max-h-48 grid-cols-1 gap-2 overflow-y-auto rounded-lg border border-slate-700 bg-slate-900 p-3 sm:grid-cols-2">{CREATOR_SPACE_CATEGORIES.map(category=><label key={category} className="flex items-center gap-2 text-xs text-slate-200"><input type="checkbox" checked={(selectedCreatorSpace.categories||[]).includes(category)} onChange={e=>setSelectedCreatorSpace({...selectedCreatorSpace,categories:e.target.checked?[...(selectedCreatorSpace.categories||[]),category]:(selectedCreatorSpace.categories||[]).filter(v=>v!==category)})} className="h-4 w-4 accent-violet-500"/>{category}</label>)}</div><p className="mt-1 text-[11px] text-slate-500">Selected: {(selectedCreatorSpace.categories||[]).join(', ')||'None'}</p></div>
          <div className="mt-3"><p className="mb-2 text-xs font-semibold text-slate-300">Target countries — select from registration country list</p><details className="rounded-lg border border-slate-700 bg-slate-900 p-3"><summary className="cursor-pointer text-sm text-white">{(selectedCreatorSpace.targetCountries||[]).length} countries selected — choose countries</summary><div className="mt-3 grid max-h-56 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">{COUNTRIES.map(country=><label key={country.code} className="flex items-center gap-2 text-xs text-slate-200"><input type="checkbox" checked={(selectedCreatorSpace.targetCountries||[]).includes(country.code)} onChange={e=>setSelectedCreatorSpace({...selectedCreatorSpace,targetCountries:e.target.checked?[...(selectedCreatorSpace.targetCountries||[]),country.code]:(selectedCreatorSpace.targetCountries||[]).filter(v=>v!==country.code)})} className="h-4 w-4 accent-violet-500"/><span>{country.flag} {country.name} ({country.code})</span></label>)}</div></details></div>
          <div className="mt-3 grid grid-cols-1 gap-3">
            <label className="text-xs text-slate-300">Primary admin / owner — Femo ID<input inputMode="numeric" pattern="[0-9]*" value={creatorSpaceEditPeople.ownerFemoId} onChange={e=>setCreatorSpaceEditPeople({...creatorSpaceEditPeople,ownerFemoId:e.target.value.replace(/[^0-9]/g,'')})} placeholder="Enter user's Femo ID" className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 p-2 text-sm text-white"/></label>
            <div className="text-xs text-slate-300"><label>Admins — add users by Femo ID<input type="text" inputMode="numeric" pattern="[0-9]*" value={adminFemoIdInput} onChange={e=>setAdminFemoIdInput(e.target.value.replace(/[^0-9]/g,''))} placeholder="Enter one Femo ID" className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 p-2 text-sm text-white"/></label><button type="button" onClick={()=>{const id=adminFemoIdInput.trim();if(id&&!creatorSpaceEditPeople.adminsFemoIds.split(',').includes(id)){setCreatorSpaceEditPeople(p=>({...p,adminsFemoIds:[p.adminsFemoIds,id].filter(Boolean).join(',')}));setAdminFemoIdInput('');}}} className="mt-2 rounded-lg border border-violet-500 px-3 py-2 text-xs font-semibold text-violet-200">+ Add Admin</button><div className="mt-2 flex flex-wrap gap-2">{creatorSpaceEditPeople.adminsFemoIds.split(',').filter(Boolean).map(id=><span key={id} className="inline-flex items-center gap-2 rounded-full bg-slate-800 px-3 py-1">{id}<button type="button" aria-label={'Remove admin '+id} onClick={()=>setCreatorSpaceEditPeople(p=>({...p,adminsFemoIds:p.adminsFemoIds.split(',').filter(v=>v!==id).join(',')}))}>×</button></span>)}</div></div>
            <div className="text-xs text-slate-300"><label>Authors — add users by Femo ID<input type="text" inputMode="numeric" pattern="[0-9]*" value={authorFemoIdInput} onChange={e=>setAuthorFemoIdInput(e.target.value.replace(/[^0-9]/g,''))} placeholder="Enter one Femo ID" className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 p-2 text-sm text-white"/></label><button type="button" onClick={()=>{const id=authorFemoIdInput.trim();if(id&&!creatorSpaceEditPeople.authorsFemoIds.split(',').includes(id)){setCreatorSpaceEditPeople(p=>({...p,authorsFemoIds:[p.authorsFemoIds,id].filter(Boolean).join(',')}));setAuthorFemoIdInput('');}}} className="mt-2 rounded-lg border border-violet-500 px-3 py-2 text-xs font-semibold text-violet-200">+ Add Author</button><div className="mt-2 flex flex-wrap gap-2">{creatorSpaceEditPeople.authorsFemoIds.split(',').filter(Boolean).map(id=><span key={id} className="inline-flex items-center gap-2 rounded-full bg-slate-800 px-3 py-1">{id}<button type="button" aria-label={'Remove author '+id} onClick={()=>setCreatorSpaceEditPeople(p=>({...p,authorsFemoIds:p.authorsFemoIds.split(',').filter(v=>v!==id).join(',')}))}>×</button></span>)}</div></div>
          </div>
          <div className="mt-4 space-y-3 rounded-lg border border-amber-500/30 bg-amber-950/20 p-3">
            <label className="flex items-start gap-2 text-xs text-amber-100"><input type="checkbox" checked={creatorBadgeRequest} onChange={e=>setCreatorBadgeRequest(e.target.checked)} className="mt-0.5 h-4 w-4 accent-amber-500"/> <span><strong>Send Creator Badge request notification</strong><span className="mt-1 block text-amber-200/70">Notifies the eligible owner, admins and authors in Creator Studio and FemoSpace notifications, with this {selectedCreatorSpace.type} name and request details.</span></span></label>
            <label className="flex items-center gap-2 text-xs text-slate-200"><input type="checkbox" checked={!!selectedCreatorSpace.isCreatorCertified} onChange={e=>setSelectedCreatorSpace({...selectedCreatorSpace,isCreatorCertified:e.target.checked})} className="h-4 w-4 accent-violet-500"/> Grant Creator badge</label>
            <label className="flex items-center gap-2 text-xs text-slate-200"><input type="checkbox" checked={!!selectedCreatorSpace.isVip} onChange={e=>setSelectedCreatorSpace({...selectedCreatorSpace,isVip:e.target.checked})} className="h-4 w-4 accent-amber-500"/> Grant VIP badge</label>
          </div>
          <button type="button" disabled={creatorSpaceSaving||creatorSpaceDetailLoading} onClick={()=>void saveCreatorSpace()} className="mt-4 rounded-lg bg-violet-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{creatorSpaceSaving?'Saving…':'Save all creator-space changes'}</button>
        </section>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-xl bg-slate-900 p-3"><p className="mb-2 text-xs font-bold uppercase text-slate-500">Primary admin / owner</p>{selectedCreatorSpace.primaryAdmin&&typeof selectedCreatorSpace.primaryAdmin==='object'?<div className="flex items-center gap-2">{selectedCreatorSpace.primaryAdmin.profile?.avatarUrl?<img src={selectedCreatorSpace.primaryAdmin.profile.avatarUrl} alt="" className="h-10 w-10 rounded-full object-cover"/>:<UserRound/>}<div className="text-sm text-slate-200">{[selectedCreatorSpace.primaryAdmin.profile?.firstName,selectedCreatorSpace.primaryAdmin.profile?.lastName].filter(Boolean).join(' ')||selectedCreatorSpace.primaryAdmin.username}<p className="text-xs text-slate-500">@{selectedCreatorSpace.primaryAdmin.username} · Femo ID {selectedCreatorSpace.primaryAdmin.femoId??'—'}</p><p className="text-xs text-slate-500">{selectedCreatorSpace.primaryAdmin.email||selectedCreatorSpace.primaryAdmin.femoMail||''}</p></div></div>:<p className="text-sm text-slate-500">Not available</p>}</div>
          <div className="rounded-xl bg-slate-900 p-3"><p className="mb-2 text-xs font-bold uppercase text-slate-500">Admins and authors</p>{[...(selectedCreatorSpace.admins||[]),...(selectedCreatorSpace.authors||[])].map((p,i)=><div key={i} className="mb-2 flex items-center gap-2 text-sm text-slate-200">{p.userId?.profile?.avatarUrl?<img src={p.userId.profile.avatarUrl} alt="" className="h-8 w-8 rounded-full object-cover"/>:<UserRound size={18}/>}<span>{[p.userId?.profile?.firstName,p.userId?.profile?.lastName].filter(Boolean).join(' ')||p.userId?.username||'Unknown'}<span className="block text-xs text-slate-500">{p.role} · {p.status} · joined {date(p.joinedAt)}</span></span></div>)}</div>
        </div>
        <div className="mt-3 rounded-xl bg-slate-900 p-3"><p className="mb-2 text-xs font-bold uppercase text-slate-500">All members and author invitations</p>{(selectedCreatorSpace.members||[]).map((m,i)=><div key={i} className="flex items-center gap-2 border-b border-slate-800 py-2 text-xs text-slate-300">{m.userId?.profile?.avatarUrl?<img src={m.userId.profile.avatarUrl} alt="" className="h-7 w-7 rounded-full object-cover"/>:<UserRound size={15}/>}<span>{[m.userId?.profile?.firstName,m.userId?.profile?.lastName].filter(Boolean).join(' ')||m.userId?.username||'Unknown'} · {m.role} · {m.status} · {date(m.joinedAt)}</span></div>)}{(selectedCreatorSpace.authorInvites||[]).map((m,i)=><div key={'invite'+i} className="py-1 text-xs text-slate-400">Author invite: {m.userId?.username||'Unknown'} · {m.status} · {date(m.createdAt)}</div>)}</div>
        {(selectedCreatorSpace.restrictionReason||selectedCreatorSpace.adminModerationHistory?.length)&&<div className="mt-3 rounded-xl border border-amber-500/20 bg-amber-950/20 p-3"><p className="text-xs font-bold uppercase text-amber-200">Moderation history</p><p className="mt-1 text-xs text-slate-300">{selectedCreatorSpace.restrictionType||''} · {selectedCreatorSpace.restrictionReason||''} · {date(selectedCreatorSpace.restrictionStartedAt)}</p>{(selectedCreatorSpace.adminModerationHistory||[]).map((h,i)=><p key={i} className="mt-2 text-xs text-slate-400">{h.action} by {h.adminName||'Admin'} · {date(h.createdAt)} · {h.reason||'No reason'}</p>)}</div>}
        <div className="mt-4 flex flex-wrap justify-end gap-2">{selectedCreatorSpace.status==='restricted'||selectedCreatorSpace.status==='deleted'?<button type="button" disabled={creatorSpaceActionBusy} onClick={()=>void moderateCreatorSpace(selectedCreatorSpace,'restore')} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white">Restore</button>:<><button type="button" disabled={creatorSpaceActionBusy} onClick={()=>void moderateCreatorSpace(selectedCreatorSpace,'block')} className="rounded-lg bg-amber-700 px-4 py-2 text-sm font-bold text-white">Block</button><button type="button" disabled={creatorSpaceActionBusy} onClick={()=>void moderateCreatorSpace(selectedCreatorSpace,'suspend')} className="rounded-lg bg-orange-700 px-4 py-2 text-sm font-bold text-white">Suspend</button></>}{selectedCreatorSpace.status!=='deleted'&&<button type="button" disabled={creatorSpaceActionBusy} onClick={()=>void moderateCreatorSpace(selectedCreatorSpace,'delete')} className="rounded-lg bg-black px-4 py-2 text-sm font-bold text-red-300 ring-1 ring-red-800">Delete {selectedCreatorSpace.type}</button>}</div>
      </div>
    </div>}

    {creatorSpaceModeration && <div className="fixed inset-0 z-[190] flex items-center justify-center bg-black/85 p-3"><div className="w-full max-w-md rounded-2xl border border-violet-500/30 bg-slate-950 p-5">
      <h3 className="text-lg font-black capitalize text-white">{creatorSpaceModeration.action} {creatorSpaceModeration.entity.type}</h3>
      {creatorSpaceModeration.action==='block'&&<label className="mt-4 block text-xs text-slate-300">Block duration<select value={creatorSpaceDuration} onChange={e=>setCreatorSpaceDuration(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 p-2 text-sm text-white">{Array.from({length:60},(_,i)=>i+1).map(n=><option key={n} value={n}>{n} day{n===1?'':'s'} (maximum 60 days)</option>)}</select></label>}
      {creatorSpaceModeration.action==='suspend'&&<label className="mt-4 block text-xs text-slate-300">Suspension duration<select value={creatorSpaceDuration} onChange={e=>setCreatorSpaceDuration(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 p-2 text-sm text-white">{Array.from({length:60},(_,i)=>i+1).map(n=><option key={n} value={n}>{n} month{n===1?'':'s'} (maximum 5 years)</option>)}</select></label>}
      {(creatorSpaceModeration.action==='block'||creatorSpaceModeration.action==='suspend')&&<label className="mt-3 block text-xs text-slate-300">Reason<textarea value={creatorSpaceReason} onChange={e=>setCreatorSpaceReason(e.target.value)} rows={3} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 p-2 text-sm text-white"/></label>}
      {creatorSpaceModeration.action==='restore'&&<p className="mt-3 text-sm text-slate-300">Are you sure you want to restore this {creatorSpaceModeration.entity.type} to Active? This action will be completed within FemoSpace.</p>}
      {creatorSpaceModeration.action==='delete'&&<><p className="mt-3 text-sm text-red-300">To permanently delete this {creatorSpaceModeration.entity.type}, type DELETE below.</p><input value={creatorSpaceDeleteConfirm} onChange={e=>setCreatorSpaceDeleteConfirm(e.target.value)} placeholder="Type DELETE" className="mt-2 w-full rounded-lg border border-red-800 bg-slate-900 p-2 text-sm text-white"/></>}
      {creatorSpaceActionError&&<p className="mt-3 rounded-lg bg-red-950 p-3 text-sm text-red-200">{creatorSpaceActionError}</p>}
      <div className="mt-4 flex justify-end gap-2"><button onClick={()=>{setCreatorSpaceModeration(null);setCreatorSpaceDeleteConfirm('');setCreatorSpaceActionError('');}} className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300">Cancel</button><button disabled={creatorSpaceActionBusy||(creatorSpaceModeration.action==='delete'&&creatorSpaceDeleteConfirm!=='DELETE')} onClick={()=>void submitCreatorSpaceModeration(creatorSpaceModeration.entity,creatorSpaceModeration.action,Number(creatorSpaceDuration),creatorSpaceReason)} className="rounded-lg bg-violet-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{creatorSpaceActionBusy?'Saving…':creatorSpaceModeration.action==='restore'?'Restore now':creatorSpaceModeration.action==='delete'?'Permanently delete':'Confirm'}</button></div>
    </div></div>}
    {restrictionUser && <div className="fixed inset-0 z-[120] flex items-center justify-center overflow-y-auto bg-black/80 p-3">
      <div className="w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-950 p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between"><h3 className="text-lg font-black text-white">{restrictionType==='BANNED'?'Temporary ban':restrictionType==='SUSPENDED'?'Long-term suspension':restrictionType==='BLOCKED'?'Temporary block':'Reactivate account'}</h3><button onClick={()=>setRestrictionUser(null)} className="rounded-lg bg-slate-800 p-2 text-white"><X size={17}/></button></div>
        <p className="mb-3 text-xs text-slate-400">{restrictionUser.username} · Femo ID {restrictionUser.femoId}</p>
        {restrictionType!=='ACTIVE' && <>
          <label className="mb-3 block"><span className="mb-1 block text-xs text-slate-400">Duration</span>
            <select value={restrictionDuration} onChange={e=>setRestrictionDuration(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white">
              {restrictionType==='BANNED' && Array.from({length:365},(_,i)=>i+1).map(n=><option key={n} value={'d:'+n}>{n} day{n===1?'':'s'} (maximum 1 year)</option>)}
              {restrictionType==='SUSPENDED' && [1,2,3,4,5].map(n=><option key={n} value={'y:'+n}>{n} year{n===1?'':'s'} (maximum 5 years)</option>)}
              {restrictionType==='BLOCKED' && <>{Array.from({length:48},(_,i)=>(i+1)*30).map(n=><option key={n} value={'m:'+n}>{n<60?n+' minutes':n%60===0?(n/60)+' hour'+(n===60?'':'s'):(Math.floor(n/60)+' hour '+(n%60)+' minutes')} </option>)}{[2,3,4,5].map(n=><option key={n} value={'d:'+n}>{n} days</option>)}</>}
            </select>
          </label>
          <label className="mb-4 block"><span className="mb-1 block text-xs text-slate-400">Reason (optional)</span><textarea value={restrictionReason} onChange={e=>setRestrictionReason(e.target.value)} rows={3} className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"/></label>
        </>}
        {actionError&&<p className="mb-3 rounded-lg bg-red-950 p-3 text-sm text-red-200">{actionError}</p>}
        <div className="flex justify-end gap-2"><button onClick={()=>setRestrictionUser(null)} className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300">Cancel</button><button disabled={actionBusy} onClick={()=>void saveRestriction()} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{actionBusy?'Saving…':restrictionType==='ACTIVE'?'Reactivate':'Apply restriction'}</button></div>
      </div>
    </div>}
    {femoIdUser && <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 p-3"><div className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-950 p-5">
      <h3 className="text-lg font-black text-white">Change Femo ID</h3><p className="my-2 text-xs text-slate-400">Only the Super Admin can save this change. Existing ID: {femoIdUser.femoId}</p>
      <input type="number" min="1" step="1" value={femoIdValue||String(femoIdUser.femoId)} onChange={e=>setFemoIdValue(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"/>
      {actionError&&<p className="mt-3 rounded-lg bg-red-950 p-3 text-sm text-red-200">{actionError}</p>}
      <div className="mt-4 flex justify-end gap-2"><button onClick={()=>{setFemoIdUser(null);setFemoIdValue('');setActionError('');}} className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300">Cancel</button><button disabled={actionBusy} onClick={()=>void saveFemoId()} className="rounded-lg bg-cyan-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{actionBusy?'Saving…':'Save Femo ID'}</button></div>
    </div></div>}

    {editUser && <div className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-black/80 p-3 sm:p-6">
      <div className="my-auto w-full max-w-4xl rounded-2xl border border-slate-700 bg-slate-950 p-4 shadow-2xl sm:p-6">
        <div className="mb-5 flex items-start justify-between gap-3"><div><h3 className="text-xl font-black text-white">Edit user profile</h3><p className="mt-1 text-xs text-slate-400">Femo ID {editUser.femoId} · Changes are saved to the production MongoDB user record.</p></div><button type="button" onClick={()=>setEditUser(null)} className="rounded-lg bg-slate-800 p-2 text-slate-300 hover:text-white"><X size={18}/></button></div>
        <div className="space-y-5">
          <section><h4 className="mb-3 text-sm font-bold text-blue-200">Account details</h4><div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{textField('Email','email','email')}{textField('Username','username')}{textField('FemoMail','femoMail')}<div className="rounded-lg border border-slate-700 bg-slate-900 p-3"><span className="mb-2 block text-xs font-semibold text-slate-400">Roles (select one or more)</span><div className="grid grid-cols-2 gap-2">{(['user','creator','vip','moderator'] as const).map(role=><label key={role} className="flex items-center gap-2 rounded-md bg-slate-800 px-3 py-2 text-sm capitalize text-slate-200"><input type="checkbox" checked={(editForm.roles||[]).includes(role)} onChange={e=>setEditValue('roles',e.target.checked?[...(editForm.roles||[]),role]:(editForm.roles||[]).filter((v:string)=>v!==role))} className="h-4 w-4 accent-blue-500"/>{role}</label>)}</div><p className="mt-2 text-[11px] text-slate-500">Admin access cannot be assigned from user profile editing.</p></div></div><div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2"><div className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2"><span className="block text-xs text-slate-400">Account status (use status action buttons)</span><span className="text-sm font-bold text-white">{editUser.status||'active'}</span></div>{textField('VIP expiry date','vipExpiresAt','date')}</div></section>
          <section><h4 className="mb-3 text-sm font-bold text-blue-200">Personal profile</h4><div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{textField('First name','firstName')}{textField('Last name','lastName')}{textField('City','city')}<label className="block min-w-0"><span className="mb-1 block text-xs font-semibold text-slate-400">Country</span><select value={editForm.country||''} onChange={e=>setEditValue('country',e.target.value)} className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-blue-500"><option value="">Select a country</option>{editForm.country&&!COUNTRY_CODES.includes(editForm.country)&&<option value={editForm.country}>{editForm.country} (existing value)</option>}{COUNTRY_CODES.map(code=><option key={code} value={code}>{countryLabel(code)}</option>)}</select><span className="mt-1 block text-[11px] text-slate-500">All available countries and territories · saved as ISO country code.</span></label>{textField('Birthday','birthday','date')}<label className="block"><span className="mb-1 block text-xs text-slate-400">Gender</span><select value={editForm.gender} onChange={e=>setEditValue('gender',e.target.value)} className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white">{['Male','Female','Non-binary','Other','Prefer not to say'].map(v=><option key={v}>{v}</option>)}</select></label>{textField('Avatar image URL','avatarUrl')}{textField('Cover image URL','coverImage')}{textField('Skills (comma separated)','skills')}</div><div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2"><label className="block"><span className="mb-1 block text-xs text-slate-400">Social links (JSON object)</span><textarea value={editForm.socialsJson||'{}'} onChange={e=>setEditValue('socialsJson',e.target.value)} rows={3} className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-xs text-white"/></label><label className="block"><span className="mb-1 block text-xs text-slate-400">Profile field visibility (JSON object)</span><textarea value={editForm.visibilityJson||'{}'} onChange={e=>setEditValue('visibilityJson',e.target.value)} rows={3} className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-xs text-white"/></label></div><label className="mt-3 block"><span className="mb-1 block text-xs text-slate-400">Bio</span><textarea value={editForm.bio} onChange={e=>setEditValue('bio',e.target.value)} rows={3} className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-blue-500"/></label></section>
          <section><h4 className="mb-3 text-sm font-bold text-blue-200">Contact information</h4><div className="grid grid-cols-1 gap-3 sm:grid-cols-2"><label className="block min-w-0"><span className="mb-1 block text-xs font-semibold text-slate-400">Phone country code</span><select value={editForm.countryCode||''} onChange={e=>setEditValue('countryCode',e.target.value)} className="w-full min-w-0 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-blue-500"><option value="">Select country calling code</option>{editForm.countryCode&&!COUNTRIES.some(c=>c.dialCode===editForm.countryCode)&&<option value={editForm.countryCode}>{editForm.countryCode} (existing value)</option>}{COUNTRIES.map(country=><option key={country.code} value={country.dialCode}>{country.flag} {country.name} ({country.dialCode})</option>)}</select><span className="mt-1 block text-[11px] text-slate-500">All listed countries and territories · flag, country and calling code.</span></label>{textField('Phone number','phoneNumber')}</div></section>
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

// Keep the admin user editor deployment aligned with the current production source.

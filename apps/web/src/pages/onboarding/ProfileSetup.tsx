import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import api from '../../lib/api';
import { motion, AnimatePresence } from 'framer-motion';
import { COUNTRIES } from '../../data/countries';
import { compressProfileImage } from '../../utils/compressProfileImage';
import styles from './ProfileSetup.module.css';
import { Upload, User, MapPin, Link as LinkIcon, X, CheckCircle, AlertCircle, Facebook, Linkedin, Youtube, Twitter, Instagram } from 'lucide-react';

const SOCIAL_PLATFORMS = [
  { id: 'linkedin', placeholder: 'https://linkedin.com/in/username', icon: Linkedin },
  { id: 'facebook', placeholder: 'https://facebook.com/username', icon: Facebook },
  { id: 'youtube', placeholder: 'https://youtube.com/@channel', icon: Youtube },
  { id: 'tiktok', placeholder: 'https://tiktok.com/@username', icon: LinkIcon },
  { id: 'twitter', placeholder: 'https://x.com/username', icon: Twitter },
  { id: 'instagram', placeholder: 'https://instagram.com/username', icon: Instagram },
];

export const ProfileSetup = () => {
  const { user, refreshUser } = useAuth();
  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [usernameStatus, setUsernameStatus] = useState<'idle'|'checking'|'available'|'taken'>('idle');
  const [tagInput, setTagInput] = useState('');
  const [avatarFile, setAvatarFile] = useState<File|null>(null);
  const [coverFile, setCoverFile] = useState<File|null>(null);
  const [accountData, setAccountData] = useState<any>(user || null);
  const [cityOptions, setCityOptions] = useState<string[]>([]);
  const [cityLoading, setCityLoading] = useState(false);
  const [cityOpen, setCityOpen] = useState(false);
  const [avatarPreview, setAvatarPreview] = useState<string|null>(user?.avatarUrl || user?.profile?.avatarUrl || null);
  const [coverPreview, setCoverPreview] = useState<string|null>(user?.coverUrl || user?.profile?.coverImage || null);
  const [formData, setFormData] = useState({
    username: (user?.username || '').replace(/^@/, ''),
    bio: user?.bio || '',
    country: user?.profile?.country || '',
    city: '',
    skills: [] as string[],
    socials: {} as Record<string,string>,
    skillsPublic: true,
  });
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    const hydrateProfile = async () => {
      try {
        await refreshUser();
        const { data } = await api.get('/users/me');
        const saved = data?.user || data?.data || data;
        if (!active || !saved) return;
        const profile = saved.profile || {};
        setAccountData(saved);
        setFormData(current => ({
          ...current,
          username: (saved.username || current.username || '').replace(/^@/, ''),
          bio: profile.bio ?? saved.bio ?? current.bio,
          country: profile.country ?? saved.country ?? current.country,
          city: profile.city ?? saved.city ?? current.city,
          skills: profile.skills || current.skills,
          socials: profile.socials || current.socials,
          skillsPublic: profile.skillsPublic ?? current.skillsPublic,
        }));
        setAvatarPreview(profile.avatarUrl || saved.avatarUrl || null);
        setCoverPreview(profile.coverImage || saved.coverUrl || null);
      } catch (e) {
        console.error('Could not load saved registration profile data', e);
      }
    };
    void hydrateProfile();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const username = formData.username.trim().toLowerCase();
    if (username.length < 3) { setUsernameStatus('idle'); return; }
    const currentUsername = (user?.username || '').replace(/^@/, '').toLowerCase();
    if (username === currentUsername) { setUsernameStatus('available'); return; }
    let active = true;
    setUsernameStatus('checking');
    const timer = window.setTimeout(async () => {
      try {
        const { data } = await api.get(`/users/username-available/${encodeURIComponent(username)}`);
        if (!active) return;
        setUsernameStatus(data?.available === true ? 'available' : 'taken');
      } catch (e: any) {
        if (!active) return;
        setUsernameStatus(e?.response?.status === 404 ? 'available' : 'idle');
      }
    }, 450);
    return () => { active = false; window.clearTimeout(timer); };
  }, [formData.username, user?.id]);

  const chooseImage = async (e: React.ChangeEvent<HTMLInputElement>, type: 'avatar'|'cover') => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressProfileImage(file);
      setError('');
      const preview = URL.createObjectURL(compressed);
      if (type === 'avatar') { setAvatarFile(compressed); setAvatarPreview(preview); }
      else { setCoverFile(compressed); setCoverPreview(preview); }
    } catch (imageError: any) { setError(imageError?.message || 'Could not process this image.'); }
  };

  useEffect(() => {
    const query = formData.city.trim();
    const countryName = COUNTRIES.find(c => c.code === formData.country)?.name;
    if (query.length < 2 || !countryName) { setCityOptions([]); return; }
    let active = true;
    const timer = window.setTimeout(async () => {
      setCityLoading(true);
      try {
        const response = await fetch('https://countriesnow.space/api/v0.1/countries/cities', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ country: countryName }),
        });
        const json = await response.json();
        const list = Array.isArray(json.data)
          ? json.data.filter((name: string) => name.toLowerCase().includes(query.toLowerCase())).slice(0, 12)
          : [];
        if (active) setCityOptions(list);
      } catch { if (active) setCityOptions([]); }
      finally { if (active) setCityLoading(false); }
    }, 350);
    return () => { active = false; window.clearTimeout(timer); };
  }, [formData.city, formData.country]);

  const addSkill = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && tagInput.trim()) {
      e.preventDefault();
      const skill = tagInput.trim().slice(0, 40);
      if (!formData.skills.some(s => s.toLowerCase() === skill.toLowerCase())) {
        setFormData(p => ({ ...p, skills: [...p.skills, skill] }));
      }
      setTagInput('');
    }
  };

  const finish = async () => {
    if (saving) return;
    const username = formData.username.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,30}$/.test(username)) {
      setStep(2); setError('Username must be 3–30 characters and contain only letters, numbers or underscores.'); return;
    }
    if (!formData.country) { setStep(2); setError('Your registered country is missing. Please contact support.'); return; }
    if (!(avatarFile || avatarPreview)) { setStep(1); setError('A profile picture is required to continue.'); return; }
    if (formData.bio.trim() && formData.bio.trim().split(/\s+/).length > 120) { setStep(2); setError('Bio cannot exceed 120 words.'); return; }
    if (usernameStatus === 'taken' || usernameStatus === 'checking' || usernameStatus === 'idle') {
      setStep(2); setError('Please choose a username and wait for the availability check.'); return;
    }
    setSaving(true); setError('');
    try {
      let avatarUrl = user?.avatarUrl || user?.profile?.avatarUrl || '';
      let coverImage = user?.coverUrl || user?.profile?.coverImage || '';
      if (avatarFile) {
        const body = new FormData(); body.append('file', avatarFile);
        const { data } = await api.post('/users/avatar', body);
        avatarUrl = data?.data?.avatarUrl || '';
        if (!avatarUrl) throw new Error('Profile photo upload did not return a saved image URL.');
      }
      if (coverFile) {
        const body = new FormData(); body.append('file', coverFile);
        const { data } = await api.post('/users/cover', body);
        coverImage = data?.data?.coverUrl || '';
        if (!coverImage) throw new Error('Cover photo upload did not return a saved image URL.');
      }
      const payload: Record<string, any> = {
        username,
        'profile.bio': formData.bio.trim(),
        'profile.country': formData.country,
        'profile.city': formData.city.trim(),
        'profile.skills': formData.skills,
        'profile.socials': formData.socials,
        'profile.skillsPublic': formData.skillsPublic,
        isOnboardingCompleted: true,
      };
      // Avatar/cover endpoints persist images directly. Never resend their large
      // base64 data URIs in this JSON request (avoids HTTP 413 / entity too large).
      const { data } = await api.patch('/users/me/profile', payload);
      if (data?.success !== true || !data?.data) throw new Error('The server did not confirm that your profile was saved.');
      await refreshUser();
      window.location.assign('/home');
    } catch (e: any) {
      setError(e?.response?.data?.message || e?.message || 'Could not save your profile. Please try again.');
      setSaving(false);
    }
  };

  const next = () => {
    setError('');
    if (step === 1 && !(avatarFile || avatarPreview)) { setError('A profile picture is required.'); return; }
    if (step === 2 && usernameStatus !== 'available') {
      setError('Please select an available username before continuing.'); return;
    }
    if (step < 4) setStep(s => s + 1);
    else void finish();
  };

  return (
    <div className={styles.pageContainer}>
      <div className={styles.backgroundOrb} /><div className={styles.backgroundOrb2} />
      <div className={styles.contentContainer}>
        <header className={styles.header}>
          <h1 className={styles.title}>Welcome to Femo Space</h1>
          <p className={styles.subtitle}>Let's set up your digital identity</p>
        </header>
        <motion.div className={styles.card} initial={{opacity:0,y:20}} animate={{opacity:1,y:0}} transition={{duration:.5}}>
          <div className={styles.progressContainer}>
            <div className={styles.progressBar}><div className={styles.progressFill} style={{width:`${step*25}%`}} /></div>
            <div className={styles.steps}><span>Step {step} of 4</span><span>{['Profile Images','Basic Info','Skills & Interests (Optional)','Social Links (Optional)'][step-1]}</span></div>
          </div>
          {error && <div role="alert" style={{color:'#fca5a5',background:'rgba(127,29,29,.25)',padding:12,borderRadius:10,marginBottom:16}}>{error}</div>}
          <AnimatePresence mode="wait">
            <motion.div key={step} className={styles.formArea} initial={{opacity:0,x:20}} animate={{opacity:1,x:0}} exit={{opacity:0,x:-20}}>
              {step===1 && <div className={styles.stepContent}>
                <h2 className={styles.sectionTitle}>Profile Images</h2>
                <div className={styles.uploadArea} role="button" tabIndex={0} onClick={()=>avatarInputRef.current?.click()}>
                  <input ref={avatarInputRef} type="file" accept="image/*" className={styles.hiddenInput} onChange={e=>void chooseImage(e,'avatar')} />
                  <div className={styles.avatarPreview}>{avatarPreview?<img src={avatarPreview} alt="Profile preview" className={styles.avatarImage}/>:<User size={48} color="#64748b"/>}</div>
                  <div><div className={styles.label}>Profile Picture</div><div style={{fontSize:'.8rem',color:'#64748b'}}>Choose a profile picture (required; large images are compressed automatically)</div></div>
                </div>
                <div className={styles.uploadArea} role="button" tabIndex={0} onClick={()=>coverInputRef.current?.click()} style={{marginTop:'1rem',height:120}}>
                  <input ref={coverInputRef} type="file" accept="image/*" className={styles.hiddenInput} onChange={e=>void chooseImage(e,'cover')}/>
                  {coverPreview?<img src={coverPreview} alt="Cover preview" style={{width:'100%',height:'100%',objectFit:'cover',borderRadius:12}}/>:<div style={{display:'flex',flexDirection:'column',alignItems:'center',color:'#64748b'}}><Upload size={24}/><span>Upload Cover Photo</span></div>}
                </div>
              </div>}
              {step===2 && <div className={styles.stepContent}>
                <h2 className={styles.sectionTitle}>Basic Information</h2>
                <div className={styles.inputGroup}><label className={styles.label}>Registered Name</label><input className={styles.input} value={[`${accountData?.profile?.firstName || accountData?.firstName || ''}`, `${accountData?.profile?.lastName || accountData?.lastName || ''}`].filter(Boolean).join(' ')} readOnly /></div>
                <div className={styles.inputGroup}><label className={styles.label}>Birthday</label><input className={styles.input} value={accountData?.profile?.birthday || accountData?.birthday ? new Date(accountData?.profile?.birthday || accountData?.birthday || '').toLocaleDateString() : 'Not available'} readOnly /></div>
                <div className={styles.inputGroup}><label className={styles.label}>Gender</label><input className={styles.input} value={accountData?.profile?.gender || accountData?.gender || 'Not available'} readOnly /></div>
                <div className={styles.inputGroup}><label className={styles.label}>Femo ID</label><input className={styles.input} value={accountData?.femoId ? String(accountData.femoId) : 'Loading from account'} readOnly /></div>
                <div className={styles.inputGroup}><label className={styles.label}>Femo Mail</label><input className={styles.input} value={accountData?.femoMail || 'Loading from account'} readOnly /></div>
                <div className={styles.inputGroup}><label className={styles.label}>Username</label><div style={{position:'relative'}}>
                  <input className={styles.input} value={formData.username} onChange={e=>setFormData(p=>({...p,username:e.target.value.replace(/[^a-zA-Z0-9_]/g,'').slice(0,30)}))} placeholder="@username" style={{width:'100%'}}/>
                  <div style={{position:'absolute',right:'1rem',top:'50%',transform:'translateY(-50%)'}}>{usernameStatus==='checking'?<span>…</span>:usernameStatus==='available'?<CheckCircle size={18} color="#22c55e"/>:usernameStatus==='taken'?<AlertCircle size={18} color="#ef4444"/>:null}</div>
                </div>{usernameStatus==='available'&&<span style={{color:'#22c55e',fontSize:'.8rem'}}>Username available</span>}{usernameStatus==='taken'&&<span style={{color:'#ef4444',fontSize:'.8rem'}}>Username is already taken</span>}</div>
                <div className={styles.inputGroup}><label className={styles.label}>Bio</label><textarea className={`${styles.input} ${styles.textarea}`} value={formData.bio} onChange={e=>{const value=e.target.value;if((value.trim()?value.trim().split(/\s+/).length:0)<=120)setFormData(p=>({...p,bio:value}));}} placeholder="Tell us a bit about yourself..."/><div style={{textAlign:'right',fontSize:'.8rem',color:'#64748b'}}>{formData.bio.trim()?formData.bio.trim().split(/\s+/).length:0}/120 words</div></div>
                <div className={styles.inputGroup}><label className={styles.label}>Country</label><input className={styles.input} value={COUNTRIES.find(c=>c.code===formData.country)?.name || formData.country || 'Loading registered country…'} readOnly aria-readonly="true" /></div>
                <div className={styles.inputGroup}><label className={styles.label}>City</label><div style={{position:'relative'}}><MapPin size={18} style={{position:'absolute',left:'1rem',top:'50%',transform:'translateY(-50%)',color:'#94a3b8'}}/><input className={styles.input} value={formData.city} onFocus={()=>setCityOpen(true)} onChange={e=>{setFormData(p=>({...p,city:e.target.value.slice(0,80)}));setCityOpen(true);}} placeholder="Type to search cities worldwide" style={{paddingLeft:'3rem',width:'100%'}}/><div style={{fontSize:'.75rem',color:'#94a3b8',marginTop:4}}>{cityLoading?'Searching cities…':'Choose a city from the suggestions'}</div>{cityOpen&&cityOptions.length>0&&<div role="listbox" style={{position:'absolute',zIndex:30,top:'100%',left:0,right:0,maxHeight:220,overflowY:'auto',background:'#111827',border:'1px solid #475569',borderRadius:10}}>{cityOptions.map(city=><button type="button" key={city} onClick={()=>{setFormData(p=>({...p,city}));setCityOpen(false);setCityOptions([])}} style={{display:'block',width:'100%',textAlign:'left',padding:'10px 14px',color:'white'}}>{city}</button>)}</div>}</div></div>
              </div>}
              {step===3 && <div className={styles.stepContent}><h2 className={styles.sectionTitle}>Skills & Specialities</h2>
                <div className={styles.inputGroup}><label className={styles.label}>Add Skills (Press Enter)</label><input className={styles.input} value={tagInput} onChange={e=>setTagInput(e.target.value)} onKeyDown={addSkill} placeholder="e.g. Photography, Coding, Design"/><div className={styles.tagContainer}>{formData.skills.map(skill=><motion.div key={skill} className={styles.tag} initial={{scale:0}} animate={{scale:1}}>{skill}<X size={14} className={styles.removeTag} role="button" onClick={()=>setFormData(p=>({...p,skills:p.skills.filter(s=>s!==skill)}))}/></motion.div>)}</div></div>
                <label className={styles.toggleLabel}><input type="checkbox" checked={formData.skillsPublic} onChange={e=>setFormData(p=>({...p,skillsPublic:e.target.checked}))}/><div className={styles.toggleSwitch}><div className={styles.toggleSlider}/></div><span style={{color:'#e2e8f0'}}>Make Skills Public</span></label>
              </div>}
              {step===4 && <div className={styles.stepContent}><h2 className={styles.sectionTitle}>Social Links</h2><p className={styles.subtitle} style={{marginBottom:'1.5rem'}}>Connect your other profiles (Optional)</p>
                {SOCIAL_PLATFORMS.map(platform=><div key={platform.id} className={`${styles.inputGroup} ${styles.socialInputGroup}`}><platform.icon className={styles.socialIcon} size={18}/><input className={`${styles.input} ${styles.socialInput}`} placeholder={platform.placeholder} value={formData.socials[platform.id]||''} onChange={e=>setFormData(p=>({...p,socials:{...p.socials,[platform.id]:e.target.value.slice(0,200)}}))}/></div>)}
              </div>}
            </motion.div>
          </AnimatePresence>
          <div className={styles.buttonRow}>
            {step>1?<button className={`${styles.button} ${styles.secondaryButton}`} disabled={saving} onClick={()=>{setError('');setStep(s=>s-1)}}>Back</button>:<span />}
            <button className={`${styles.button} ${styles.primaryButton}`} disabled={saving} onClick={next}>{saving?'Saving…':step===4?'Finish Profile':'Continue'}</button>
          </div>
        </motion.div>
      </div>
    </div>
  );
};

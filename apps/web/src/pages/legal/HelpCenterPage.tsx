import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, Search, ChevronDown, UserRound, LockKeyhole,
  ShieldCheck, FileText, Image, Video, Radio, MessageCircle, Bell,
  Wallet, CreditCard, Store, BadgeCheck, Settings, Globe, HelpCircle,
  Bot, Headset, BookOpen, LifeBuoy, AlertTriangle, Mail, LogIn, UserPlus,
  KeyRound, CircleHelp
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { LanguageSelector } from '../../components/LanguageSelector';

type Article = {
  id: string;
  category: string;
  question: string;
  answer: string;
  path?: string;
  action?: string;
};

const categories = [
  { id: 'Getting started', icon: <BookOpen size={20} />, description: 'Join Femo Space and learn the basics.' },
  { id: 'Account & profile', icon: <UserRound size={20} />, description: 'Profile details, username and account access.' },
  { id: 'Login & security', icon: <LockKeyhole size={20} />, description: 'Sign in, password recovery and account safety.' },
  { id: 'Posts & community', icon: <Image size={20} />, description: 'Posts, comments, reactions and community tools.' },
  { id: 'Videos & live', icon: <Video size={20} />, description: 'Videos, Reels, live streams and creator studio.' },
  { id: 'Chat & notifications', icon: <MessageCircle size={20} />, description: 'Messages, Femo Mail and notifications.' },
  { id: 'VIP & verification', icon: <BadgeCheck size={20} />, description: 'VIP membership, badges and verification.' },
  { id: 'Wallet & earnings', icon: <Wallet size={20} />, description: 'Wallet, deposits, withdrawals and creator earnings.' },
  { id: 'Marketplace', icon: <Store size={20} />, description: 'Shopping, sellers, orders and checkout.' },
  { id: 'Privacy & safety', icon: <ShieldCheck size={20} />, description: 'Privacy settings, reporting and staying safe.' },
  { id: 'Troubleshooting', icon: <Settings size={20} />, description: 'Fix common browser, camera and loading issues.' },
];

const articles: Article[] = [
  { id:'start-1', category:'Getting started', question:'How do I create a Femo Space account?', answer:'Open the registration page, complete the identity details, provide the requested contact and account information, then follow the verification steps shown on screen. Use details you can access because verification messages may be sent to your registered contact.', path:'/auth/register/step1', action:'Create an account' },
  { id:'start-2', category:'Getting started', question:'How do I sign in?', answer:'Use the Login page and enter the identifier and password associated with your account. If the login is rejected, check the spelling and try password recovery if needed.', path:'/auth/login', action:'Go to Login' },
  { id:'start-3', category:'Getting started', question:'I am new to Femo Space. Where should I start?', answer:'After registration and sign-in, complete your profile, explore the Home feed, follow people, and use the bottom navigation to open Videos, Chat, Notifications, Marketplace and Menu.', path:'/welcome', action:'Welcome page' },
  { id:'account-1', category:'Account & profile', question:'How do I edit my profile information?', answer:'Sign in, open your profile and choose Edit Profile. Review your changes before saving. Some identity details may require a separate verification process.', path:'/profile/edit', action:'Edit Profile' },
  { id:'account-2', category:'Account & profile', question:'How do I view my profile?', answer:'Open the Profile section from the app navigation or your account menu. Your public profile displays the profile information and content you have chosen to share.', path:'/profile', action:'Open Profile' },
  { id:'account-3', category:'Account & profile', question:'How do I change my account settings?', answer:'Open Settings from the Menu to review the available account, privacy and notification preferences.', path:'/settings', action:'Open Settings' },
  { id:'login-1', category:'Login & security', question:'I forgot my password. How can I reset it?', answer:'Open Forgot Password, enter the email or supported Femo identifier linked to your account, request a reset code, verify the code and set a new password. Follow the on-screen instructions and check your inbox and spam folder.', path:'/auth/forgot-password', action:'Reset Password' },
  { id:'login-2', category:'Login & security', question:'I did not receive my password reset code.', answer:'Check that you entered the correct registered identifier, then check Inbox, Spam and Junk folders. Use the resend option on the recovery page. If it still does not arrive, contact support without sharing your password or verification code.', path:'/auth/forgot-password', action:'Try password recovery' },
  { id:'login-3', category:'Login & security', question:'How can I protect my account?', answer:'Use a unique strong password, keep your email and phone secure, never share one-time verification codes, avoid unknown links and sign out from devices you do not recognize.', path:'/security', action:'Security Center' },
  { id:'login-4', category:'Login & security', question:'How do I complete email, phone or identity verification?', answer:'Open Verification Center while signed in and select the verification type you need. Identity verification may ask for an identity document and a live camera selfie. Submit genuine, readable information only.', path:'/verify', action:'Verification Center' },
  { id:'post-1', category:'Posts & community', question:'How do I create a post?', answer:'Open Home and use the post composer. Add your text or media, review the audience and publish. Make sure you have rights to share any media you upload.', path:'/home', action:'Open Home' },
  { id:'post-2', category:'Posts & community', question:'How do I react, comment or share a post?', answer:'Use the action buttons on the relevant post. Comments and shares may be visible according to the post audience and your privacy settings.', path:'/home', action:'Open Feed' },
  { id:'post-3', category:'Posts & community', question:'How do I report inappropriate content or an account?', answer:'Use the Report option on the relevant content or profile, select the closest reason and provide clear details. Report genuine concerns and do not post private information publicly.', path:'/home', action:'Go to Feed' },
  { id:'video-1', category:'Videos & live', question:'Where can I watch videos and Reels?', answer:'Open the Videos tab and choose the available video or Reels experience. If playback fails, refresh the page and check your internet connection.', path:'/videos', action:'Open Videos' },
  { id:'video-2', category:'Videos & live', question:'How do I upload a video?', answer:'Open Videos and use the upload or create option available to your account. Select your media, add the requested details and review it before publishing.', path:'/videos', action:'Open Videos' },
  { id:'video-3', category:'Videos & live', question:'How do I start a live stream?', answer:'Open the Videos area and use the Live or Studio option available to your account. Check camera and microphone permissions, network quality and stream settings before going live.', path:'/videos/live/studio', action:'Open Live Studio' },
  { id:'video-4', category:'Videos & live', question:'My camera or microphone is not working.', answer:'Use a supported browser, allow camera and microphone permissions for femospace.space, close other apps using the camera, check that the correct device is selected and reload the page. On mobile, check browser and phone privacy settings.', path:'/videos', action:'Open Videos' },
  { id:'chat-1', category:'Chat & notifications', question:'How do I send a message?', answer:'Open Chat, select a conversation or available contact, write your message and send it. Only message people in a respectful and safe way.', path:'/chat', action:'Open Chat' },
  { id:'chat-2', category:'Chat & notifications', question:'Where can I find my notifications?', answer:'Open Notifications from the bottom navigation. Available filters help you review social, system, following and monetization updates.', path:'/notifications', action:'Open Notifications' },
  { id:'chat-3', category:'Chat & notifications', question:'What is Femo Mail?', answer:'Femo Mail is the mail area available in your signed-in account. Open it from the app navigation or Menu if you need to access it.', path:'/mail', action:'Open Femo Mail' },
  { id:'vip-1', category:'VIP & verification', question:'How do I apply for VIP or manage my VIP badge?', answer:'Open the VIP area from your account menu and review the current membership options and status shown there. Availability and eligibility are determined by the options presented in your account.', path:'/vip-badge', action:'Open VIP' },
  { id:'vip-2', category:'VIP & verification', question:'How do I apply for Creator Certification?', answer:'Open Creator Certification, review the displayed requirements and submit the requested information. Applications may require review before a creator badge is granted.', path:'/creator-certification', action:'Creator Certification' },
  { id:'vip-3', category:'VIP & verification', question:'Where can I check verification status?', answer:'Open Verification Center to review the status of the email, phone and identity verification steps available to your account.', path:'/verify', action:'Check verification' },
  { id:'wallet-1', category:'Wallet & earnings', question:'Where can I see my wallet balance and transactions?', answer:'Open Wallet to view the balance and transaction history available to your account.', path:'/wallet', action:'Open Wallet' },
  { id:'wallet-2', category:'Wallet & earnings', question:'How do I deposit funds?', answer:'Open Wallet and select Deposit. Follow the payment instructions displayed for your account and keep the transaction reference until the payment is reflected.', path:'/wallet/deposit', action:'Deposit funds' },
  { id:'wallet-3', category:'Wallet & earnings', question:'How do I request a withdrawal?', answer:'Open Wallet and select Withdraw. Review the displayed requirements and enter accurate payout details. A request may be subject to verification and review.', path:'/wallet/withdraw', action:'Withdraw funds' },
  { id:'wallet-4', category:'Wallet & earnings', question:'Where can creators review earnings and payouts?', answer:'Open the Monetization area to review available creator earnings, transactions, payout information and monetization tools. Some sections may depend on eligibility and verification.', path:'/monetization', action:'Creator Monetization' },
  { id:'market-1', category:'Marketplace', question:'How do I browse products and stores?', answer:'Open Marketplace to browse available products and seller stores. Product availability and delivery details are shown on the relevant listing.', path:'/marketplace', action:'Open Marketplace' },
  { id:'market-2', category:'Marketplace', question:'Where can I see my cart and orders?', answer:'Open Marketplace and use the Cart or My Orders area to review your shopping activity. Check the order details for the latest status available.', path:'/marketplace/orders', action:'My Orders' },
  { id:'privacy-1', category:'Privacy & safety', question:'How do I review privacy and security options?', answer:'Open Settings and Security Center to review the controls available for your account. Avoid sharing passwords, verification codes, financial details or identity documents in public posts or chats.', path:'/security', action:'Security Center' },
  { id:'privacy-2', category:'Privacy & safety', question:'What should I do if someone is harassing or impersonating me?', answer:'Do not engage with threatening messages. Save relevant evidence, use the report option on the account or content and contact support for help. If you are in immediate danger, contact local emergency services.', path:'/support-ai', action:'Get Support' },
  { id:'trouble-1', category:'Troubleshooting', question:'Femo Space is not loading correctly. What can I try?', answer:'Check your connection, reload the page, update your browser, clear the site cache if needed and try again. If the problem continues, tell support which page failed, what you expected and what happened. Do not send passwords or one-time codes.', path:'/support-ai', action:'Ask Femo AI' },
  { id:'trouble-2', category:'Troubleshooting', question:'Why do I see an old version after an update?', answer:'Close and reopen the browser tab, then refresh the page. If the old version remains, clear the site cache for femospace.space and reopen the site.', path:'/support-ai', action:'Get help' },
];

export const HelpCenterPage: React.FC = () => {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All topics');
  const [expanded, setExpanded] = useState<string | null>('start-1');
  const [showLanguage, setShowLanguage] = useState(false);

  const visibleArticles = useMemo(() => {
    const q = query.trim().toLowerCase();
    return articles.filter(article =>
      (selectedCategory === 'All topics' || article.category === selectedCategory) &&
      (!q || [article.question, article.answer, article.category].join(' ').toLowerCase().includes(q))
    );
  }, [query, selectedCategory]);

  const openSupportChat = () => {
    if (isAuthenticated) navigate('/chat?support=true');
    else navigate('/support-ai');
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-16 text-slate-900 dark:bg-[#0b1220] dark:text-white">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-xl dark:border-white/10 dark:bg-[#0b1220]/90">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <button onClick={() => navigate(-1)} className="inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10"><ArrowLeft size={18}/> Back</button>
          <div className="flex items-center gap-2 font-bold"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white"><LifeBuoy size={20}/></span><span>Femo Space Help Center</span></div>
          <button onClick={() => setShowLanguage(true)} className="inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10"><Globe size={18}/><span>Language</span></button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-7 sm:px-6 sm:py-10">
        <section className="overflow-hidden rounded-[28px] bg-gradient-to-br from-[#102b55] via-[#174b91] to-[#572c91] p-6 text-white shadow-xl sm:p-10">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold"><Headset size={15}/> Femo Space Customer Support</div>
          <h1 className="max-w-3xl text-3xl font-black leading-tight sm:text-5xl">How can we help you today?</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-blue-100 sm:text-base">Find step-by-step guidance for your account, community, videos, messages, payments, marketplace and safety.</p>
          <div className="relative mt-6 max-w-2xl">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={20}/>
            <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search help articles, e.g. reset password, upload video..." className="w-full rounded-2xl border border-white/30 bg-white py-4 pl-12 pr-4 text-sm text-slate-900 outline-none placeholder:text-slate-500 focus:ring-4 focus:ring-blue-200/40"/>
          </div>
          <div className="mt-5 flex flex-wrap gap-2 text-xs">
            <span className="text-blue-100">Quick links:</span>
            <Link to="/auth/register/step1" className="rounded-full bg-white/15 px-3 py-1.5 hover:bg-white/25">Register</Link>
            <Link to="/auth/login" className="rounded-full bg-white/15 px-3 py-1.5 hover:bg-white/25">Login</Link>
            <Link to="/auth/forgot-password" className="rounded-full bg-white/15 px-3 py-1.5 hover:bg-white/25">Reset password</Link>
          </div>
        </section>

        <section className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map(category => (
            <button key={category.id} onClick={() => { setSelectedCategory(category.id); setExpanded(null); document.getElementById('help-articles')?.scrollIntoView({behavior:'smooth',block:'start'}); }}
              className={`flex min-h-28 items-start gap-3 rounded-2xl border p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md ${selectedCategory===category.id?'border-blue-400 bg-blue-50 dark:bg-blue-950/40':'border-slate-200 bg-white dark:border-white/10 dark:bg-white/[0.04]'}`}>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">{category.icon}</span>
              <span><span className="block font-bold">{category.id}</span><span className="mt-1 block text-xs leading-5 text-slate-500 dark:text-slate-400">{category.description}</span></span>
            </button>
          ))}
        </section>

        <section id="help-articles" className="mt-10 scroll-mt-24">
          <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div><p className="text-xs font-bold uppercase tracking-widest text-blue-600 dark:text-blue-400">Help library</p><h2 className="mt-1 text-2xl font-black">Browse help articles</h2><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{visibleArticles.length} articles found</p></div>
            <select value={selectedCategory} onChange={e => {setSelectedCategory(e.target.value);setExpanded(null);}} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm dark:border-white/10 dark:bg-slate-900">
              <option>All topics</option>{categories.map(c=><option key={c.id}>{c.id}</option>)}
            </select>
          </div>
          <div className="space-y-3">
            {visibleArticles.map(article => (
              <article key={article.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-white/10 dark:bg-white/[0.04]">
                <button onClick={() => setExpanded(expanded===article.id?null:article.id)} aria-expanded={expanded===article.id} className="flex w-full items-center justify-between gap-4 p-4 text-left sm:p-5">
                  <span><span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">{article.category}</span><span className="font-semibold">{article.question}</span></span>
                  <ChevronDown size={19} className={`shrink-0 text-slate-400 transition-transform ${expanded===article.id?'rotate-180':''}`}/>
                </button>
                {expanded===article.id && <div className="border-t border-slate-100 px-4 pb-5 pt-4 dark:border-white/10 sm:px-5"><p className="text-sm leading-7 text-slate-600 dark:text-slate-300">{article.answer}</p>{article.path && <Link to={article.path} className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-blue-700 hover:text-blue-500 dark:text-blue-300">{article.action || 'Open page'} <ArrowRight size={16}/></Link>}</div>}
              </article>
            ))}
            {!visibleArticles.length && <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center dark:border-white/20"><CircleHelp size={30} className="mx-auto text-slate-400"/><p className="mt-3 font-bold">No matching articles</p><p className="mt-1 text-sm text-slate-500">Try a different keyword or choose another topic.</p><button onClick={()=>{setQuery('');setSelectedCategory('All topics');}} className="mt-4 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white">Clear filters</button></div>}
          </div>
        </section>

        <section className="mt-10 grid gap-4 md:grid-cols-3">
          <Link to="/auth/register/step1" className="rounded-2xl border border-slate-200 bg-white p-5 transition hover:shadow-md dark:border-white/10 dark:bg-white/[0.04]"><UserPlus className="text-blue-600 dark:text-blue-300"/><h3 className="mt-3 font-bold">Create an account</h3><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">New to Femo Space? Start registration.</p><span className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-blue-700 dark:text-blue-300">Register <ArrowRight size={16}/></span></Link>
          <Link to="/auth/login" className="rounded-2xl border border-slate-200 bg-white p-5 transition hover:shadow-md dark:border-white/10 dark:bg-white/[0.04]"><LogIn className="text-blue-600 dark:text-blue-300"/><h3 className="mt-3 font-bold">Sign in to your account</h3><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Continue to your Femo Space account.</p><span className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-blue-700 dark:text-blue-300">Login <ArrowRight size={16}/></span></Link>
          <Link to="/auth/forgot-password" className="rounded-2xl border border-slate-200 bg-white p-5 transition hover:shadow-md dark:border-white/10 dark:bg-white/[0.04]"><KeyRound className="text-blue-600 dark:text-blue-300"/><h3 className="mt-3 font-bold">Recover your password</h3><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Request a reset code and choose a new password.</p><span className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-blue-700 dark:text-blue-300">Reset password <ArrowRight size={16}/></span></Link>
        </section>

        <section className="mt-10 rounded-[28px] border border-blue-200 bg-blue-50 p-6 dark:border-blue-900/50 dark:bg-blue-950/30 sm:p-8">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-600 text-white"><Headset size={24}/></div>
          <h2 className="mt-4 text-center text-2xl font-black">Still need a hand?</h2>
          <p className="mx-auto mt-2 max-w-xl text-center text-sm leading-6 text-slate-600 dark:text-slate-300">Ask Femo AI for help any time, or open a support conversation from your signed-in account.</p>
          <div className="mt-5 flex flex-col justify-center gap-3 sm:flex-row">
            <Link to="/support-ai" className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 font-bold text-white hover:bg-blue-700"><Bot size={18}/> Ask Femo AI</Link>
            <button onClick={openSupportChat} className="inline-flex items-center justify-center gap-2 rounded-xl border border-blue-300 bg-white px-5 py-3 font-bold text-blue-700 hover:bg-blue-100 dark:border-blue-800 dark:bg-slate-900 dark:text-blue-300"><MessageCircle size={18}/> {isAuthenticated?'Open Support Chat':'Support Chat'}</button>
            <Link to="/terms" className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-white dark:border-white/20 dark:text-slate-200 dark:hover:bg-white/10"><FileText size={17}/> Terms</Link>
          </div>
        </section>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-4 text-sm text-slate-500 dark:text-slate-400">
          <Link to="/privacy" className="hover:text-blue-600">Privacy Policy</Link><span>·</span><Link to="/terms" className="hover:text-blue-600">Terms & Conditions</Link><span>·</span><button onClick={()=>navigate('/support-ai')} className="hover:text-blue-600">Contact Support</button>
        </div>
      </main>
      {showLanguage && <LanguageSelector onClose={()=>setShowLanguage(false)}/>}
    </div>
  );
};

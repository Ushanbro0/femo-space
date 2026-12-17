import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Globe, Search, ChevronDown, MessageCircle, Bot, ShieldCheck, BookOpen, CreditCard, Video, UserRound, LockKeyhole } from 'lucide-react';
import { LanguageSelector } from '../../components/LanguageSelector';
import { useAuth } from '../../contexts/AuthContext';
import './LegalPage.css';

export const LegalPage: React.FC<{ type: 'terms' | 'privacy' | 'help' }> = ({ type }) => {
    const { t, i18n } = useTranslation();
    const navigate = useNavigate();
    // Simplified without fetching for now
    // const [doc, setDoc] = useState<LegalDoc | null>(null);
    // const [loading, setLoading] = useState(true);

    const { isAuthenticated } = useAuth();
    const [showLangSelector, setShowLangSelector] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [activeFaq, setActiveFaq] = useState<number | null>(0);

    const title = type === 'terms' ? t('legal.termsTitle', 'Terms & Conditions') :
        type === 'privacy' ? t('legal.privacyTitle', 'Privacy Policy') :
            'Help Center';

    const handleLiveChat = () => {
        if (!isAuthenticated) {
            localStorage.setItem('pendingSupportAction', 'chat');
            navigate('/auth/login');
        } else {
            navigate('/chat?support=true');
        }
    };
    return (
        <div className="legal-page">
            <header className="legal-header">
                <div className="header-content">
                    <button className="back-btn" onClick={() => navigate(-1)}>
                        <ArrowLeft size={20} />
                        <span>{t('common.back', 'Back')}</span>
                    </button>
                    <h1>{title}</h1>
                    <button className="lang-toggle" onClick={() => setShowLangSelector(true)}>
                        <Globe size={20} />
                        <span>{i18n.language.toUpperCase()}</span>
                    </button>
                </div>
            </header>

            <main className="legal-content">
                <div className="doc-wrapper">
                    <div className="doc-meta">
                        {t('legal.lastUpdated', 'Last Updated')}: {new Date().toLocaleDateString()}
                        <span className="version">v1.0.0</span>
                    </div>
                    <div className="rich-text">
                        {type === 'terms' ? (
                            <div>
                                <h2>Terms of Service</h2>
                                <p>Welcome to Femo Space. By accessing or using our platform, you agree to be bound by these Terms of Service.</p>
                                <h3>1. Acceptance of Terms</h3>
                                <p>By accessing or using our services, you confirm that you accept these terms and conditions.</p>
                                <h3>2. User Conduct</h3>
                                <p>You agree to use Femo Space only for lawful purposes and properly.</p>
                                <h3>3. Content</h3>
                                <p>Users are responsible for the content they post on Femo Space.</p>
                            </div>
                        ) : type === 'privacy' ? (
                            <div>
                                <h2>Privacy Policy</h2>
                                <p>Your privacy is important to us. This policy explains how we collect, use, and protect your data.</p>
                                <h3>1. Information Collection</h3>
                                <p>We collect information you provide directly to us, such as when you create an account.</p>
                                <h3>2. Data Usage</h3>
                                <p>We use your data to provide and improve our services.</p>
                                <h3>3. Data Protection</h3>
                                <p>We implement security measures to protect your personal information.</p>
                            </div>
                        ) : (
                            <div className="help-center-content">
<section className="mb-8 overflow-hidden rounded-3xl bg-gradient-to-br from-[#102b55] via-[#174b91] to-[#572c91] p-6 text-white shadow-xl sm:p-8">
<div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15"><BookOpen size={25}/></div>
<p className="mb-2 text-sm font-semibold uppercase tracking-[0.18em] text-blue-100">Femo Space Support</p>
<h2 className="mb-3 mt-0 text-3xl font-extrabold sm:text-4xl">How can we help?</h2>
<p className="mb-6 max-w-xl text-sm leading-6 text-blue-100 sm:text-base">Find answers about your account, security, posts, videos, creator tools and using Femo Space.</p>
<div className="relative"><Search size={19} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"/><input type="search" aria-label="Search Help Center" placeholder="Search help articles and questions..." value={searchQuery} onChange={(e) => { setSearchQuery(e.target.value); setActiveFaq(null); }} className="w-full rounded-2xl border border-white/30 bg-white py-4 pl-12 pr-4 text-sm text-slate-900 shadow-lg outline-none placeholder:text-slate-500 focus:ring-4 focus:ring-blue-200/40"/></div>
</section>
<div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
{[
{label:'Account & Profile',icon:<UserRound size={19}/>},
{label:'Login & Security',icon:<LockKeyhole size={19}/>},
{label:'Posts & Videos',icon:<Video size={19}/>},
{label:'VIP & Creator',icon:<ShieldCheck size={19}/>},
{label:'Payments',icon:<CreditCard size={19}/>},
{label:'Using Femo Space',icon:<BookOpen size={19}/>},
].map((item) => <button key={item.label} onClick={() => setSearchQuery(item.label.split(' ')[0])} className="flex min-h-24 flex-col items-start justify-center gap-3 rounded-2xl border border-gray-200 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md dark:border-slate-700 dark:bg-slate-900"><span className="text-blue-600 dark:text-blue-400">{item.icon}</span><span className="text-sm font-semibold text-slate-800 dark:text-slate-100">{item.label}</span></button>)}
</div>
<div className="mb-4 flex items-center justify-between gap-3"><div><h3 className="m-0 text-xl font-bold text-slate-900 dark:text-white">Frequently asked questions</h3><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Quick answers to common questions.</p></div><span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 dark:bg-blue-900/30 dark:text-blue-300">Help articles</span></div>
{(() => {
const faqs = [
{category:'Account & Profile',q:'How do I create or update my profile?',a:'Open your profile and choose Edit Profile to update the information and profile details available to your account. Save your changes before leaving the page.'},
{category:'Login & Security',q:'I cannot log in. What should I do?',a:'Check that your email, username or phone number and password are entered correctly. If you forgot your password, use Forgot Password on the login page and follow the instructions sent to your registered contact method.'},
{category:'Login & Security',q:'How can I keep my account secure?',a:'Use a unique password, keep your email and phone access secure, never share login codes, and sign out on devices you do not trust. Femo Space support will never need your password.'},
{category:'Account & Profile',q:'How do I report a fake or harmful account?',a:'Use the report option available on the relevant profile or content and provide a clear reason. Do not share private information publicly.'},
{category:'Posts & Videos',q:'How do I publish a post, photo or video?',a:'Sign in and use the create option in the main app. Choose the content type, add your caption or details, review the audience and publish when ready.'},
{category:'Posts & Videos',q:'Why is my video or Reel not playing?',a:'Check your internet connection, refresh the page and try again. If the issue continues, note the device, browser and video link before contacting support.'},
{category:'VIP & Creator',q:'Where can I check my VIP membership?',a:'Open your account menu and visit the VIP or membership area. It shows the membership information available to your account.'},
{category:'VIP & Creator',q:'How do I apply for Creator Certification?',a:'Open the Creator Certification area while signed in, review the displayed eligibility and verification requirements, then submit the application if you meet them.'},
{category:'Payments',q:'Where can I check a payment or wallet transaction?',a:'Open Wallet or the relevant payment area in your account and review the transaction status and details. Keep your transaction reference when contacting support.'},
{category:'Using Femo Space',q:'How do I contact the Femo Space support team?',a:'You can start a support chat after signing in. If you are not signed in, use Femo AI Support for general help or sign in to continue to the support chat.'},
];
const filtered = faqs.filter((item) => (item.q+' '+item.a+' '+item.category).toLowerCase().includes(searchQuery.toLowerCase()));
return filtered.length ? <div className="space-y-3">{filtered.map((item,index) => <article key={item.q} className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900"><button aria-expanded={activeFaq===index} onClick={() => setActiveFaq(activeFaq===index ? null : index)} className="flex w-full items-center justify-between gap-4 p-4 text-left sm:p-5"><span><span className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-blue-600 dark:text-blue-400">{item.category}</span><span className="font-semibold text-slate-900 dark:text-white">{item.q}</span></span><ChevronDown size={19} className={'shrink-0 text-slate-400 transition-transform ' + (activeFaq===index ? 'rotate-180' : '')}/></button>{activeFaq===index && <div className="border-t border-gray-100 px-4 pb-5 pt-3 text-sm leading-6 text-slate-600 dark:border-slate-700 dark:text-slate-300 sm:px-5">{item.a}</div>}</article>)}</div> : <div className="rounded-2xl border border-dashed border-gray-300 p-8 text-center dark:border-slate-700"><Search className="mx-auto mb-3 text-slate-400"/><p className="font-semibold text-slate-800 dark:text-white">No matching help articles</p><p className="mt-1 text-sm text-slate-500">Try another search term or contact support.</p></div>;
})()}
<section className="mt-8 rounded-3xl border border-blue-200 bg-blue-50 p-5 dark:border-blue-900/60 dark:bg-blue-950/30 sm:p-7">
<div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-600 text-white"><MessageCircle size={23}/></div>
<h3 className="m-0 text-center text-xl font-bold text-slate-900 dark:text-white">Still need help?</h3>
<p className="mx-auto mb-5 mt-2 max-w-lg text-center text-sm leading-6 text-slate-600 dark:text-slate-300">Get quick guidance from Femo AI or connect with the Femo Space support team.</p>
<div className="flex flex-col justify-center gap-3 sm:flex-row"><button onClick={() => navigate('/support-ai')} className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-700"><Bot size={18}/> Ask Femo AI</button><button onClick={handleLiveChat} className="inline-flex items-center justify-center gap-2 rounded-xl border border-blue-300 bg-white px-5 py-3 font-semibold text-blue-700 transition hover:bg-blue-100 dark:border-blue-800 dark:bg-slate-900 dark:text-blue-300 dark:hover:bg-slate-800"><MessageCircle size={18}/> Contact Support</button></div>
</section>
</div>
                        )}
                    </div>
                </div>
            </main>

            {showLangSelector && (
                <LanguageSelector onClose={() => setShowLangSelector(false)} />
            )}

            <footer className="legal-footer">
                <div className="footer-links">
                    <button onClick={() => i18n.changeLanguage('en')} className="english-switch">
                        Switch to English
                    </button>
                    <span>&copy; {new Date().getFullYear()} SS Corporate Inc</span>
                </div>
            </footer>
        </div>
    );
};

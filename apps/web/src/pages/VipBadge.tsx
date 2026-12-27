import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { ChevronLeft, Zap, Shield, Star, Rocket, Check } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { vipService } from '../services/badge.service';
import { UserBadge } from '../components/common/UserBadge';
import { useAuth } from '../contexts/AuthContext';
import api from '../lib/api';

export const VipBadge: React.FC = () => {
    const navigate = useNavigate();
    const { user, refreshUser } = useAuth();
    const [loading, setLoading] = useState(true);
    const [buying, setBuying] = useState(false);
    const selectedPlan = 1;
    const [pricing, setPricing] = useState<any>(null);
    const [accounts, setAccounts] = useState<any[]>([]);
    const [selectedAccountIds, setSelectedAccountIds] = useState<string[]>(['profile']);
    const [selectedMethod, setSelectedMethod] = useState('bank-transfer');
    const [proofUrl, setProofUrl] = useState('');
    const [transactionId, setTransactionId] = useState('');
    const [proofFile, setProofFile] = useState<File | null>(null);
    const [uploadingProof, setUploadingProof] = useState(false);
    const [proofError, setProofError] = useState('');
    const [success, setSuccess] = useState(false);

    useEffect(() => {
        const loadAccounts = async () => {
            try {
                const list = await vipService.getManageableAccounts();
                setAccounts(list);
                const requested = new URLSearchParams(window.location.search).get('accountId');
                if (requested && (requested === 'profile' || list.some((a: any) => String(a._id) === requested))) setSelectedAccountIds([requested]);
            } catch (error) { console.error('Creator account list failed', error); }
        };
        loadAccounts();
    }, []);

    useEffect(() => { if (selectedAccountIds.length) fetchPricing(); }, [selectedAccountIds.join(',')]);

    const fetchPricing = async () => {
        try { setPricing(await vipService.getPricing(selectedAccountIds)); }
        catch (error) { console.error('VIP pricing load failed', error); }
        finally { setLoading(false); }
    };

    const handleBuy = async () => {
        setBuying(true);
        try {
            if (selectedMethod === 'stripe') {
                const checkout = await vipService.createStripeCheckout(selectedPlan, selectedAccountIds);
                if (!checkout?.url) throw new Error('Secure checkout URL unavailable');
                window.location.href = checkout.url;
                return;
            }
            const submittedPaymentUrl = proofUrl.trim();
            let uploadedProofFileUrl = '';
            if (proofFile) {
                const form = new FormData();
                form.append('file', proofFile);
                form.append('purpose', 'vip');
                setUploadingProof(true);
                const uploaded = await api.post('/upload/payment-proof', form);
                const findSecureProofUrl = (input: any): string | undefined => {
                    const visited = new Set<any>();
                    const visit = (value: any): string | undefined => {
                        if (value == null) return undefined;
                        if (typeof value === 'string') {
                            const candidate = value.trim();
                            if (/^https:\/\//i.test(candidate)) {
                                try { const parsed = new URL(candidate); return parsed.protocol === 'https:' ? parsed.toString() : undefined; }
                                catch { return undefined; }
                            }
                            if ((candidate.startsWith('{') && candidate.endsWith('}')) || (candidate.startsWith('[') && candidate.endsWith(']'))) {
                                try { return visit(JSON.parse(candidate)); } catch { return undefined; }
                            }
                            return undefined;
                        }
                        if (typeof value !== 'object' || visited.has(value)) return undefined;
                        visited.add(value);
                        for (const key of ['proofUrl','proof_url','secureUrl','secure_url','fileUrl','file_url','downloadUrl','download_url','url','href','location']) {
                            const found = visit(value[key]);
                            if (found) return found;
                        }
                        for (const nested of Object.values(value)) {
                            const found = visit(nested);
                            if (found) return found;
                        }
                        return undefined;
                    };
                    return visit(input);
                };
                const payload = uploaded?.data?.data ?? uploaded?.data ?? uploaded;
                // Accept only the explicit URL fields returned by the payment-proof endpoint.
                // Never recursively pick an unrelated API/base URL (e.g. https://...onrender.com/).
                const uploadedUrl = [payload?.proofUrl, payload?.fileUrl, payload?.url].find((candidate: any) => {
                    if (typeof candidate !== 'string') return false;
                    try {
                        const parsed = new URL(candidate);
                        return parsed.protocol === 'https:' && parsed.pathname.startsWith('/upload/payment-proof/') && /^[a-f0-9]{64}$/.test(parsed.pathname.slice('/upload/payment-proof/'.length));
                    } catch { return false; }
                });
                if (!uploadedUrl) {
                    console.error('Payment proof upload response did not contain a readable HTTPS URL', { status: uploaded?.status, responseKeys: Object.keys(uploaded?.data || {}) });
                    throw new Error('The receipt was uploaded, but the secure link could not be read from the server response. Please retry.');
                }
                uploadedProofFileUrl = uploadedUrl;
                setUploadingProof(false);
            }
            if (!submittedPaymentUrl && !uploadedProofFileUrl) throw new Error('Enter a secure payment URL or upload a receipt file.');
            await vipService.buyVip(selectedPlan, selectedMethod, submittedPaymentUrl, transactionId, selectedAccountIds, uploadedProofFileUrl);
            setSuccess(true);
            if (refreshUser) refreshUser();
        } catch (error) {
            console.error('Buy failed', error);
            setProofError(error instanceof Error ? error.message : 'Purchase failed. Please try again.');
            setUploadingProof(false);
        } finally {
            setBuying(false);
        }
    };

    const benefits = [
        { icon: <Star className="text-yellow-400" />, title: 'Exclusive VIP Badge', desc: 'Show your premium status everywhere.' },
        { icon: <Zap className="text-blue-400" />, title: 'Priority Support', desc: 'Get your issues resolved faster.' },
        { icon: <Shield className="text-green-400" />, title: 'Advanced Protection', desc: 'Enhanced security features for your account.' },
        { icon: <Rocket className="text-purple-400" />, title: 'Early Access', desc: 'Be the first to try new features.' },
    ];

    if (loading) return (
        <div className="min-h-screen flex items-center justify-center bg-[#f8fafc] dark:bg-[#0f172a]">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500"></div>
        </div>
    );

    if (success) return (
        <div className="min-h-screen flex flex-col items-center justify-center bg-[#f8fafc] dark:bg-[#0f172a] p-6 text-center">
            <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                className="w-24 h-24 bg-green-500 rounded-full flex items-center justify-center mb-6 shadow-lg shadow-green-500/30"
            >
                <Check size={48} className="text-white" />
            </motion.div>
            <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-2">Payment submitted!</h1>
            <p className="text-gray-500 dark:text-gray-400 max-w-md">Your payment proof has been submitted successfully. Your request is pending Admin review. The VIP badge will activate only after the payment is approved.</p>
        </div>
    );

    return (
        <div className="min-h-screen bg-[#f8fafc] dark:bg-[#0f172a] pb-20">
            <header className="sticky top-0 z-40 bg-white/80 dark:bg-[#0f172a]/80 backdrop-blur-xl border-b border-gray-100 dark:border-gray-800 px-6 py-4">
                <div className="max-w-2xl mx-auto flex items-center gap-4">
                    <button onClick={() => navigate(-1)} className="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full transition-colors">
                        <ChevronLeft size={24} className="text-gray-600 dark:text-gray-400" />
                    </button>
                    <h1 className="text-xl font-extrabold text-gray-900 dark:text-white tracking-tight">VIP Badge</h1>
                </div>
            </header>

            <main className="max-w-2xl mx-auto px-6 pt-8">
                <section className="bg-white dark:bg-[#1e293b] rounded-3xl p-6 border border-gray-100 dark:border-gray-800 shadow-sm mb-8">
                    <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-2">Select accounts for VIP</h3>
                    <p className="text-sm text-gray-500 mb-4">Choose your profile and any Pages, Groups or Channels you own or administer.</p>
                    <div className="space-y-2">
                        {[{ _id: 'profile', name: 'Original Profile', type: 'Personal account' }, ...accounts].map((account: any) => {
                            const id = String(account._id);
                            const checked = selectedAccountIds.includes(id);
                            return <label key={id} className="flex items-center gap-3 p-3 rounded-xl border border-gray-100 dark:border-gray-700 cursor-pointer">
                                <input type="checkbox" checked={checked} onChange={() => setSelectedAccountIds(prev => checked ? (prev.length > 1 ? prev.filter(v => v !== id) : prev) : [...prev, id])} />
                                <span className="flex-1 text-sm font-semibold text-gray-800 dark:text-gray-100">{account.name}</span>
                                <span className="text-xs text-gray-500 capitalize">{account.type}</span>
                            </label>;
                        })}
                    </div>
                    <p className="mt-3 text-xs text-gray-500">Selected accounts: {selectedAccountIds.length}</p>
                </section>
                {/* Badge Preview */}
                <div className="bg-white dark:bg-[#1e293b] rounded-3xl p-8 border border-gray-100 dark:border-gray-800 shadow-sm text-center mb-8">
                    <div className="inline-block p-4 bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-blue-900/10 dark:to-indigo-900/10 rounded-2xl mb-6">
                        <UserBadge type="vip" size={80} />
                    </div>
                    <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">Elevate Your Profile</h2>
                    <p className="text-gray-500 dark:text-gray-400">Join the exclusive circle of VIP members on Femo Space.</p>
                </div>

                {/* Benefits Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
                    {benefits.map((b, i) => (
                        <div key={i} className="flex gap-4 p-5 bg-white dark:bg-[#1e293b] rounded-2xl border border-gray-100 dark:border-gray-800 shadow-sm">
                            <div className="w-12 h-12 rounded-xl bg-gray-50 dark:bg-gray-800 flex items-center justify-center flex-shrink-0">
                                {b.icon}
                            </div>
                            <div>
                                <h3 className="font-bold text-gray-900 dark:text-white">{b.title}</h3>
                                <p className="text-sm text-gray-500 dark:text-gray-400">{b.desc}</p>
                            </div>
                        </div>
                    ))}
                </div>

                {/* Pricing Selection */}
                <div className="bg-white dark:bg-[#1e293b] rounded-3xl p-6 border border-gray-100 dark:border-gray-800 shadow-sm mb-8">
                    <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-6">Monthly VIP Subscription</h3>
                    <div className="rounded-2xl border-2 border-blue-500 bg-blue-50/50 dark:bg-blue-900/10 p-6">
                        <div className="flex flex-wrap items-center justify-between gap-4">
                            <div>
                                <p className="font-bold text-gray-900 dark:text-white text-xl">1 Month VIP Access</p>
                                <p className="text-sm text-gray-500">Premium Verification & All Benefits</p>
                            </div>
                            <div className="text-right">
                                {(pricing?.isFirstPurchaseEligible || pricing?.offerPending) ? <>
                                    <p className="text-sm text-gray-400 line-through font-bold">${Number(pricing?.totalMonthlyPrice ?? 8).toFixed(2)}</p>
                                    <p className="text-3xl font-black text-blue-600">${Number(pricing?.totalFirstMonthPrice ?? 0.99).toFixed(2)}</p>
                                    <span className="text-[10px] bg-blue-500 text-white px-2 py-1 rounded-full font-black uppercase">{pricing?.offerPending ? 'Offer reserved' : 'First purchase only'}</span>
                                </> : <>
                                    <p className="text-3xl font-black text-blue-600">${Number(pricing?.totalMonthlyPrice ?? 8).toFixed(2)}</p>
                                    <span className="text-xs text-gray-500">per month</span>
                                </>}
                            </div>
                        </div>
                        <p className="mt-4 text-sm text-gray-600 dark:text-gray-300">
                            {pricing?.offerPending ? 'Your first-month offer is reserved for a pending payment or Admin review.' :
                                pricing?.isFirstPurchaseEligible ? 'One-time introductory price for the selected accounts. Future monthly purchases are charged at the regular per-account rate.' :
                                'Your first-purchase offer has already been used. VIP access is $8.00 per selected account per month.'}
                        </p>
                    </div>

                    <h3 className="text-lg font-bold text-gray-900 dark:text-white mt-8 mb-4">Payment Methods</h3>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                        {[
                            { id: 'bank-transfer', name: 'Bank Transfer' },
                            { id: 'card', name: 'Debit Card' },
                            { id: 'paypal', name: 'PayPal' },
                            { id: 'payoneer', name: 'Payoneer' },
                            { id: 'binance', name: 'Binance Tripto (bit, usdt)' },
                            { id: 'skrill', name: 'skriil' },
                            { id: 'google', name: 'Google Play' }
                        ].map((method) => (
                            <button
                                key={method.id}
                                onClick={() => setSelectedMethod(method.id === 'card' ? 'stripe' : method.id === 'binance' ? 'binance' : method.id)}
                                className={`p-3 border rounded-xl transition-all text-xs font-bold text-center ${selectedMethod === (method.id === 'card' ? 'stripe' : method.id === 'binance' ? 'binance' : method.id) ? 'border-blue-500 bg-blue-50/20 text-blue-600' : 'border-gray-100 dark:border-gray-800 text-gray-600 dark:text-gray-400'}`}
                            >
                                {method.name}
                            </button>
                        ))}
                    </div>

                    {selectedMethod !== 'stripe' && (
                        <div className="mt-5 space-y-3">
                            <input value={transactionId} onChange={e => setTransactionId(e.target.value)} placeholder="Payment reference / transaction ID" className="w-full p-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-transparent text-sm" />
                            <input value={proofUrl} onChange={e => setProofUrl(e.target.value)} placeholder="HTTPS payment receipt / proof URL (optional if file uploaded)" className="w-full p-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-transparent text-sm" />
                            <label className="block rounded-xl border border-dashed border-blue-400/60 bg-blue-50/40 dark:bg-blue-900/10 p-4 text-sm">
                                <span className="font-bold text-gray-800 dark:text-gray-100">Upload payment proof file</span>
                                <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={e => setProofFile(e.target.files?.[0] || null)} className="mt-2 block w-full text-xs" />
                                <span className="mt-1 block text-xs text-gray-500">JPG, PNG, WebP or PDF · maximum 5 MB. {proofFile ? 'Selected: ' + proofFile.name : 'You can provide a link instead.'}</span>
                            </label>
                            {proofError && <p className="text-xs text-red-600">{proofError}</p>}
                            <p className="text-xs text-gray-500">Manual payments remain pending until Admin verifies the proof.</p>
                        </div>
                    )}
                    <button
                        disabled={buying || !selectedAccountIds.length || !pricing || pricing?.offerPending || (selectedMethod !== 'stripe' && ((!proofUrl.startsWith('https://') && !proofFile) || transactionId.trim().length < 3 || (proofFile && proofFile.size > 5 * 1024 * 1024)))}
                        onClick={handleBuy}
                        className="w-full mt-8 py-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-2xl font-bold text-lg shadow-xl shadow-blue-500/20 transition-all disabled:opacity-50 flex items-center justify-center gap-3"
                    >
                        {buying || uploadingProof ? (
                            <div className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        ) : selectedMethod === 'stripe' ? `Pay securely - ${Number(pricing?.totalFirstMonthPrice ?? pricing?.totalMonthlyPrice ?? 8).toFixed(2)}` : `Submit ${Number(pricing?.totalFirstMonthPrice ?? pricing?.totalMonthlyPrice ?? 8).toFixed(2)} payment for review`}
                    </button>
                </div>
            </main>
        </div>
    );
};

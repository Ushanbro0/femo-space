import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import api from '../../lib/api';
import {
    Wallet as WalletIcon,
    ArrowUpRight,
    ArrowDownLeft,
    RefreshCcw,
    ShieldCheck,
    History,
    Plus,
    CreditCard,
    Cpu,
    TrendingUp,
    ChevronRight,
    Clock,
    CheckCircle2,
    AlertCircle,
    ArrowLeft,
    Send
} from 'lucide-react';

export const WalletDashboard = () => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const [wallet, setWallet] = useState<any>(null);
    const [transactions, setTransactions] = useState<any[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState('');
    const [showAllTransactions, setShowAllTransactions] = useState(false);
    const [selectedTransaction, setSelectedTransaction] = useState<any>(null);
    const [transferOpen, setTransferOpen] = useState(false);
    const [recipientFemoId, setRecipientFemoId] = useState('');
    const [transferAmount, setTransferAmount] = useState('');
    const [transferNote, setTransferNote] = useState('');
    const [transferBusy, setTransferBusy] = useState(false);
    const [transferMessage, setTransferMessage] = useState('');
    const [transferError, setTransferError] = useState('');

    useEffect(() => {
        let active = true;
        const fetchWalletData = async (silent = false) => {
            if (!silent) { setIsLoading(true); setError(''); }
            try {
                const [walletRes, txRes] = await Promise.all([
                    api.get('/wallet/me'),
                    api.get('/wallet/transactions')
                ]);
                if (!active) return;
                setWallet(walletRes.data);
                setTransactions(txRes.data || []);
            } catch (err: any) {
                if (!active) return;
                console.error('Wallet Error:', err);
                if (err.response?.status === 401) {
                    localStorage.removeItem('femo_access_token');
                    window.location.href = '/';
                    return;
                }
                if (!silent) setError(err.response?.data?.message || t('wallet.error.loadFailed', 'Failed to load wallet data. Please check your connection.'));
            } finally {
                if (active && !silent) setIsLoading(false);
            }
        };
        void fetchWalletData();
        const timer = window.setInterval(() => {
            if (document.visibilityState === 'visible') void fetchWalletData(true);
        }, 30000);
        const onFocus = () => void fetchWalletData(true);
        window.addEventListener('focus', onFocus);
        return () => { active = false; window.clearInterval(timer); window.removeEventListener('focus', onFocus); };
    }, [t]);

    const sendMoney = async (event: any) => {
        event.preventDefault();
        if (transferBusy) return;
        setTransferBusy(true); setTransferError(''); setTransferMessage('');
        try {
            const amount = Number(transferAmount);
            if (!/^\d{7,}$/.test(recipientFemoId.trim())) throw new Error('Enter a valid Femo ID.');
            if (!Number.isFinite(amount) || amount <= 0 || Math.round(amount * 100) !== amount * 100) throw new Error('Enter a valid amount with up to 2 decimal places.');
            await api.post('/wallet/transfer', { recipientFemoId: Number(recipientFemoId), amount, note: transferNote.trim() });
            setTransferMessage('Transfer request sent. The amount is held in Pending Balance until the recipient accepts.');
            setRecipientFemoId(''); setTransferAmount(''); setTransferNote('');
            const [walletRes, txRes] = await Promise.all([api.get('/wallet/me'), api.get('/wallet/transactions')]);
            setWallet(walletRes.data); setTransactions(txRes.data || []);
        } catch (err: any) {
            setTransferError(err.response?.data?.message || err.message || 'Transfer failed.');
        } finally { setTransferBusy(false); }
    };

    if (isLoading) {
        return (
            <div className="min-h-screen bg-gray-50 dark:bg-[#0f172a] flex items-center justify-center">
                <div className="flex flex-col items-center gap-4">
                    <div className="w-12 h-12 border-4 border-blue-600 border-t-white rounded-full animate-spin" />
                    <p className="font-black text-gray-400 uppercase tracking-widest text-xs">{t('wallet.loading', 'Loading Wallet...')}</p>
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className="min-h-screen bg-gray-50 dark:bg-[#0f172a] flex items-center justify-center p-6">
                <div className="bg-white dark:bg-gray-800 p-8 rounded-3xl shadow-xl border border-red-100 dark:border-red-900/30 text-center max-w-md">
                    <AlertCircle className="text-red-500 mx-auto mb-4" size={48} />
                    <h2 className="text-xl font-black text-gray-900 dark:text-white uppercase tracking-tighter mb-2">{t('common.error.title', 'Something went wrong')}</h2>
                    <p className="text-gray-500 mb-6 text-sm">{error}</p>
                    <button onClick={() => window.location.reload()} className="w-full py-4 bg-gray-900 dark:bg-white text-white dark:text-gray-900 font-black rounded-2xl uppercase tracking-widest text-xs">{t('common.retry', 'Retry')}</button>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-gray-50 dark:bg-[#0f172a] pb-32">
            {/* Header / Summary */}
            <div className="bg-white dark:bg-[#1e293b] border-b border-gray-100 dark:border-gray-800 px-4 sm:px-6 py-5 sm:py-8">
                <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
                    <div className="flex min-w-0 items-start gap-3"><button type="button" onClick={() => navigate("/menu")} aria-label="Back to Menu" title="Back to Menu" className="mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-gray-200 text-gray-700 dark:border-gray-700 dark:text-gray-200"><ArrowLeft size={20}/></button><div className="min-w-0">
                        <h1 className="text-2xl sm:text-3xl font-black text-gray-900 dark:text-white uppercase tracking-tighter flex items-center gap-3">
                            <WalletIcon className="text-blue-600" size={32} /> {t('wallet.title', 'Femo Wallet')}
                        </h1>
                        <p className="text-gray-500 dark:text-gray-400 font-medium">{t('wallet.subtitle', 'Manage your global payments and creator earnings.')}</p>
                        </div></div>
                    <div className="flex gap-3 w-full md:w-auto">
                        <button
                            onClick={() => navigate('/wallet/deposit')}
                            className="flex-1 md:flex-none px-8 py-4 bg-blue-600 text-white font-black rounded-2xl shadow-xl shadow-blue-500/30 flex items-center justify-center gap-2 hover:scale-105 transition-transform"
                        >
                            <Plus size={20} /> {t('wallet.deposit', 'Deposit')}
                        </button>
                        <button type="button" onClick={() => { setTransferOpen(v => !v); setTransferError(''); setTransferMessage(''); }} className="flex-1 md:flex-none px-6 py-4 bg-emerald-600 text-white font-black rounded-2xl shadow-xl flex items-center justify-center gap-2 hover:scale-105 transition-transform">
                            <Send size={18}/> Transfer
                        </button>
                        <button
                            onClick={() => navigate('/wallet/withdraw')}
                            className="flex-1 md:flex-none px-8 py-4 bg-gray-900 dark:bg-white text-white dark:text-gray-900 font-black rounded-2xl shadow-xl hover:scale-105 transition-transform"
                        >
                            {t('wallet.withdraw', 'Withdraw')}
                        </button>
                    </div>
                </div>
            </div>

            <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 mt-6 sm:mt-10">
                {transferOpen && <form onSubmit={sendMoney} className="mb-8 rounded-3xl border border-emerald-200 dark:border-emerald-900/50 bg-white dark:bg-[#1e293b] p-5 sm:p-7 shadow-lg">
                    <div className="flex items-center justify-between gap-3"><div><h2 className="text-xl font-black text-gray-900 dark:text-white">Send money by Femo ID</h2><p className="mt-1 text-xs text-gray-500">The amount moves to Pending Balance and is paid only after the recipient accepts.</p></div><button type="button" onClick={() => setTransferOpen(false)} className="rounded-xl px-3 py-2 text-sm text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800">Close</button></div>
                    <div className="mt-5 grid gap-3 md:grid-cols-3">
                        <label className="text-xs font-bold text-gray-500">Recipient Femo ID<input required inputMode="numeric" value={recipientFemoId} onChange={e => setRecipientFemoId(e.target.value.replace(/[^0-9]/g,''))} placeholder="e.g. 1000001" className="mt-2 w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-transparent p-3 text-sm text-gray-900 dark:text-white"/></label>
                        <label className="text-xs font-bold text-gray-500">Amount (USD)<input required type="number" min="0.01" max="5000" step="0.01" value={transferAmount} onChange={e => setTransferAmount(e.target.value)} placeholder="0.00" className="mt-2 w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-transparent p-3 text-sm text-gray-900 dark:text-white"/></label>
                        <label className="text-xs font-bold text-gray-500">Note (optional)<input maxLength={200} value={transferNote} onChange={e => setTransferNote(e.target.value)} placeholder="Transfer note" className="mt-2 w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-transparent p-3 text-sm text-gray-900 dark:text-white"/></label>
                    </div>
                    {transferError && <p className="mt-3 text-sm text-red-500">{transferError}</p>}{transferMessage && <p className="mt-3 text-sm text-emerald-600">{transferMessage}</p>}
                    <button disabled={transferBusy} className="mt-4 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-black text-white disabled:opacity-50">{transferBusy ? 'Transferring…' : 'Confirm transfer'}</button>
                </form>}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                    {/* Main Stats */}
                    <div className="lg:col-span-2 space-y-8">
                        {/* Balance Cards */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div className="bg-gradient-to-br from-blue-600 to-indigo-800 rounded-3xl sm:rounded-[40px] p-5 sm:p-8 text-white relative overflow-hidden shadow-2xl">
                                <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full -mr-16 -mt-16 blur-3xl" />
                                <div className="space-y-1 relative z-10">
                                    <p className="text-sm font-black uppercase tracking-widest opacity-70">{t('wallet.availableBalance', 'Available Balance')}</p>
                                    <h2 className="text-4xl sm:text-5xl font-black break-words">${wallet?.availableBalance?.toLocaleString() || '0'}</h2>
                                </div>
                                <div className="mt-8 flex items-center gap-4 relative z-10">
                                    <div className="flex flex-col">
                                        <span className="text-[10px] font-black uppercase opacity-60">{t('wallet.withdrawable', 'Withdrawable')}</span>
                                        <span className="font-bold">${wallet?.withdrawableBalance?.toLocaleString() || '0'}</span>
                                    </div>
                                    <div className="w-px h-8 bg-white/20" />

                                </div>
                            </div>

                            <div className="grid grid-cols-1 gap-6">
                                <div className="bg-white dark:bg-[#1e293b] rounded-3xl p-6 border border-gray-100 dark:border-gray-800 shadow-sm flex items-center justify-between">
                                    <div className="flex items-center gap-4">
                                        <div className="w-12 h-12 rounded-2xl bg-yellow-50 dark:bg-yellow-900/20 flex items-center justify-center text-yellow-600">
                                            <Clock size={24} />
                                        </div>
                                        <div>
                                            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest leading-none mb-1">{t('wallet.pendingBalance', 'Pending Balance')}</p>
                                            <h4 className="text-xl font-black text-gray-900 dark:text-white">${wallet?.pendingBalance?.toLocaleString() || '0'}</h4>
                                        </div>
                                    </div>
                                    <ChevronRight size={20} className="text-gray-300" />
                                </div>

                                <div className="bg-white dark:bg-[#1e293b] rounded-3xl p-6 border border-gray-100 dark:border-gray-800 shadow-sm flex items-center justify-between">
                                    <div className="flex items-center gap-4">
                                        <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-900/20 flex items-center justify-center text-indigo-600">
                                            <ShieldCheck size={24} />
                                        </div>
                                        <div>
                                            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest leading-none mb-1">{t('wallet.escrowFunds', 'Escrow Funds')}</p>
                                            <h4 className="text-xl font-black text-gray-900 dark:text-white">${wallet?.escrowBalance?.toLocaleString() || '0'}</h4>
                                        </div>
                                    </div>
                                    <ChevronRight size={20} className="text-gray-300" />
                                </div>
                            </div>
                        </div>

                        {/* Transaction History */}
                        <div className="bg-white dark:bg-[#1e293b] rounded-[40px] border border-gray-100 dark:border-gray-800 shadow-xl overflow-hidden">
                            <div className="p-4 sm:p-8 border-b border-gray-100 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3">
                                <h3 className="text-xl font-black text-gray-900 dark:text-white uppercase tracking-tighter flex items-center gap-2">
                                    <History size={20} className="text-blue-500" /> {t('wallet.txHistory', 'Transaction History')}
                                </h3>
                                <button type="button" onClick={() => setShowAllTransactions((value) => !value)} className="text-xs font-black text-blue-500 uppercase tracking-widest hover:underline">{showAllTransactions ? 'Show Less' : t('common.viewAll', 'View All')}</button>
                            </div>
                            <div className="divide-y divide-gray-50 dark:divide-gray-800">
                                {(showAllTransactions ? transactions : transactions.slice(0, 5)).map((tx) => (
                                    <button type="button" key={tx?._id} onClick={() => setSelectedTransaction(tx)} className="w-full text-left p-4 sm:p-6 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors flex flex-wrap items-center justify-between gap-3">
                                        <div className="flex items-center gap-4">
                                            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${tx?.type === 'deposit' ? 'bg-green-100 dark:bg-green-900/30 text-green-600' :
                                                tx?.type === 'purchase' || tx?.type === 'vip' || tx?.type === 'subscription' || tx?.type === 'advertising' ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-600' :
                                                    tx?.type === 'withdraw' ? 'bg-red-100 dark:bg-red-900/30 text-red-600' :
                                                        'bg-gray-100 dark:bg-gray-800 text-gray-400'
                                                }`}>
                                                {tx?.type === 'deposit' ? <ArrowDownLeft size={20} /> :
                                                    tx?.type === 'withdraw' ? <ArrowUpRight size={20} /> :
                                                        tx?.type === 'escrow' ? <ShieldCheck size={20} /> :
                                                            tx?.type === 'transfer' ? (tx?.metadata?.direction === 'received' ? <ArrowDownLeft size={20} /> : <Send size={20} />) :
                                                            <RefreshCcw size={20} />}
                                            </div>
                                            <div>
                                                <h4 className="font-bold text-gray-900 dark:text-white text-sm uppercase">{tx?.description || t('wallet.transaction', 'Transaction')}</h4>
                                                <div className="flex items-center gap-2 text-[10px] font-bold text-gray-500 uppercase">
                                                    <span>{tx?.createdAt ? new Date(tx.createdAt).toLocaleDateString() : t('common.recent', 'Recent')}</span>
                                                    <span className="w-1 h-1 bg-gray-300 rounded-full" />
                                                    <span>{tx?.method}</span>
                                                </div>
                                            </div>
                                        </div>
                                        <div className="text-right">
                                            <p className={`text-lg font-black ${(tx?.amount || 0) > 0 && tx?.type === 'deposit' ? 'text-green-500' : 'text-gray-900 dark:text-white'}`}>
                                                {tx?.type === 'deposit' || tx?.type === 'refund' || (tx?.type === 'transfer' && tx?.metadata?.direction === 'received') || (tx?.type === 'purchase' && tx?.metadata?.direction === 'received') ? `+${tx?.amount}` : `-${tx?.amount}`}
                                            </p>
                                            <div className="flex items-center justify-end gap-1">
                                                {tx?.status === 'completed' || tx?.status === 'refunded' ? <CheckCircle2 size={12} className="text-green-500" /> : tx?.status === 'failed' || tx?.status === 'cancelled' ? <AlertCircle size={12} className="text-red-500" /> : <Clock size={12} className="text-yellow-500" />}
                                                <span className={`text-[9px] font-black uppercase tracking-widest ${tx?.status === 'completed' || tx?.status === 'refunded' ? 'text-green-500' : tx?.status === 'failed' || tx?.status === 'cancelled' ? 'text-red-500' : 'text-yellow-500'}`}>{tx?.status || 'pending'}</span>
                                            </div>
                                        </div>
                                    </button>
                                ))}
                                {transactions.length === 0 && <div className="p-8 text-center text-sm text-gray-500">No transactions yet.</div>}
                            </div>
                        </div>
                    </div>

                    {/* Sidebar: AI Credits & Payment Methods */}
                    <div className="space-y-8">
                        {/* Live daily AI credit allowance */}
                        <div className="bg-gradient-to-br from-indigo-900 to-purple-900 rounded-[40px] p-8 text-white">
                            <h3 className="text-lg font-black uppercase tracking-widest mb-4 flex items-center gap-2"><Cpu size={18} className="text-blue-400" />AI Credits</h3>
                            <p className="text-3xl font-black">{Number(wallet?.dailyFreeAICredits || 0).toFixed(2)}</p>
                            <p className="mt-2 text-xs opacity-70">Current daily free allowance from your wallet record.</p>
                        </div>
                        <div className="bg-white dark:bg-[#1e293b] rounded-[40px] p-8 border border-gray-100 dark:border-gray-800 shadow-sm">
                            <h3 className="text-lg font-black text-gray-900 dark:text-white uppercase tracking-widest">Payment methods</h3>
                            <p className="mt-3 text-sm text-gray-500">No saved card or payout account is currently connected to this wallet.</p>
                            <p className="mt-2 text-xs text-gray-400">Only payment methods verified and enabled by FemoSpace will be available.</p>
                        </div>

                        {/* Security Badge */}
                        <div className="p-6 rounded-3xl bg-green-50 dark:bg-green-900/10 border border-green-100 dark:border-green-900/30 flex items-center gap-4">
                            <ShieldCheck className="text-green-500" size={32} />
                            <div>
                                <h4 className="font-black text-gray-900 dark:text-white text-xs uppercase tracking-tight">{t('wallet.shieldTitle', 'Enterprise Shield')}</h4>
                                <p className="text-[10px] text-gray-500 font-bold uppercase">{t('wallet.shieldDesc', 'All transactions are 256-bit encrypted and monitored for fraud.')}</p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {selectedTransaction && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-3 sm:p-6" role="dialog" aria-modal="true" aria-labelledby="wallet-transaction-title" onClick={() => setSelectedTransaction(null)}>
                    <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl bg-white dark:bg-[#1e293b] shadow-2xl" onClick={(event) => event.stopPropagation()}>
                        <div className="sticky top-0 flex items-center justify-between gap-4 border-b border-gray-100 dark:border-gray-700 bg-white dark:bg-[#1e293b] p-5 sm:p-7">
                            <div><p className="text-xs font-black uppercase tracking-widest text-blue-500">Transaction details</p><h2 id="wallet-transaction-title" className="mt-1 text-xl font-black text-gray-900 dark:text-white">{selectedTransaction.description || selectedTransaction.type || 'Transaction'}</h2></div>
                            <button type="button" onClick={() => setSelectedTransaction(null)} aria-label="Close details" className="rounded-xl p-2 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800">✕</button>
                        </div>
                        <div className="space-y-5 p-5 sm:p-7">
                            <div className="grid grid-cols-2 gap-3">
                                <div className="rounded-2xl bg-gray-50 dark:bg-gray-800 p-4"><p className="text-[10px] font-black uppercase tracking-widest text-gray-400">Amount</p><p className="mt-1 text-xl font-black text-gray-900 dark:text-white">{Number(selectedTransaction.amount || 0).toFixed(2)} {selectedTransaction.currency || 'USD'}</p></div>
                                <div className="rounded-2xl bg-gray-50 dark:bg-gray-800 p-4"><p className="text-[10px] font-black uppercase tracking-widest text-gray-400">Status</p><p className="mt-1 text-lg font-black uppercase">{selectedTransaction.status || 'pending'}</p></div>
                            </div>
                            <div className="space-y-3">
                                <h3 className="text-sm font-black uppercase tracking-widest text-gray-500">Transaction information</h3>
                                {[
                                    ['Transaction ID', selectedTransaction._id],
                                    ['Type', selectedTransaction.type],
                                    ['Payment method', selectedTransaction.method],
                                    ['Reference', selectedTransaction.referenceId],
                                    ['Description', selectedTransaction.description],
                                    ['Payment URL', selectedTransaction.metadata?.paymentUrl || selectedTransaction.metadata?.proofUrl],
                                    ['Receipt file', selectedTransaction.metadata?.proofFileUrl],
                                    ['Transfer direction', selectedTransaction.metadata?.direction],
                                    ['Sender Femo ID', selectedTransaction.metadata?.senderFemoId],
                                    ['Recipient Femo ID', selectedTransaction.metadata?.recipientFemoId],
                                    ['Transfer note', selectedTransaction.metadata?.note],
                                    ['Advertising campaign ID', selectedTransaction.metadata?.campaignId],
                                    ['Reserved ad budget', selectedTransaction.metadata?.reservedBudget],
                                    ['VIP accounts', Array.isArray(selectedTransaction.metadata?.accountIds) ? selectedTransaction.metadata.accountIds.join(', ') : undefined],
                                    ['VIP expiry', selectedTransaction.metadata?.expiresAt ? new Date(selectedTransaction.metadata.expiresAt).toLocaleString() : undefined],
                                    ['Review reason', selectedTransaction.metadata?.reviewReason]
                                ].filter(([, value]) => value !== undefined && value !== null && value !== '').map(([label, value]) => <div key={String(label)} className="flex flex-col gap-1 border-b border-gray-100 dark:border-gray-700 pb-3 sm:flex-row sm:justify-between"><span className="text-xs font-bold text-gray-500">{label}</span><span className="max-w-full break-all text-sm font-semibold text-gray-900 dark:text-gray-100 sm:max-w-[65%] sm:text-right">{String(value)}</span></div>)}
                            </div>
                            <div className="space-y-3">
                                <h3 className="text-sm font-black uppercase tracking-widest text-gray-500">Activity timeline</h3>
                                <div className="rounded-2xl border border-blue-100 dark:border-blue-900/40 p-4"><p className="text-sm font-black text-gray-900 dark:text-white">Submitted</p><p className="mt-1 text-sm text-gray-600 dark:text-gray-300">{selectedTransaction.createdAt ? new Date(selectedTransaction.createdAt).toLocaleString() : 'Submission time unavailable'}</p></div>
                                {selectedTransaction.metadata?.review?.reviewedAt || selectedTransaction.metadata?.approvedAt || selectedTransaction.metadata?.rejectedAt ? <div className="rounded-2xl border border-gray-200 dark:border-gray-700 p-4"><p className="text-sm font-black text-gray-900 dark:text-white">{selectedTransaction.status === 'completed' ? 'Payment approved / completed' : 'Payment rejected'}</p><p className="mt-1 text-sm text-gray-600 dark:text-gray-300">{new Date(selectedTransaction.metadata?.review?.reviewedAt || selectedTransaction.metadata?.approvedAt || selectedTransaction.metadata?.rejectedAt).toLocaleString()}</p>{(selectedTransaction.metadata?.review?.reviewedByName || selectedTransaction.metadata?.reviewedByName) && <p className="mt-1 text-xs text-gray-500">Reviewed by: {selectedTransaction.metadata?.review?.reviewedByName || selectedTransaction.metadata?.reviewedByName}</p>}{(selectedTransaction.metadata?.review?.reason || selectedTransaction.metadata?.reviewReason) && <p className="mt-3 rounded-xl bg-red-50 dark:bg-red-900/20 p-3 text-sm text-red-700 dark:text-red-300"><strong>Reason:</strong> {selectedTransaction.metadata?.review?.reason || selectedTransaction.metadata?.reviewReason}</p>}</div> : selectedTransaction.status === 'pending' || selectedTransaction.status === 'on-hold' ? <div className="rounded-2xl border border-amber-200 dark:border-amber-900/40 p-4"><p className="text-sm font-black text-amber-600">Awaiting Admin review</p><p className="mt-1 text-xs text-gray-500">No approval or rejection has been recorded yet.</p></div> : <div className="rounded-2xl border border-gray-200 dark:border-gray-700 p-4"><p className="text-sm font-black text-gray-900 dark:text-white">Transaction status: {selectedTransaction.status}</p></div>}
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

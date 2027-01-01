import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, Banknote, AlertCircle, CheckCircle2, ShieldCheck } from 'lucide-react';
import { monetizationService } from '../../services/monetization.service';

export const WithdrawFunds = () => {
    const navigate = useNavigate();
    const [wallet, setWallet] = useState<any>(null);
    const [amount, setAmount] = useState('');
    const [bankName, setBankName] = useState('');
    const [accountName, setAccountName] = useState('');
    const [accountNumber, setAccountNumber] = useState('');
    const [branch, setBranch] = useState('');
    const [swiftCode, setSwiftCode] = useState('');
    const [country, setCountry] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');

    useEffect(() => {
        monetizationService.getWallet().then(data => setWallet(data)).catch((err: any) => {
            setError(err.response?.data?.message || err.message || 'Unable to load creator earnings balance.');
        });
    }, []);

    const balance = Number(wallet?.cashBalance || 0);
    const formattedBalance = new Intl.NumberFormat(undefined, {
        style: 'currency',
        currency: wallet?.currency || 'USD',
    }).format(balance);

    const submitWithdrawal = async () => {
        setError('');
        const value = Number(amount);
        if (!Number.isFinite(value) || value < 50 || value > 5000) {
            setError('Enter an amount between $50 and $5,000.');
            return;
        }
        if (value > balance) {
            setError('Amount exceeds your withdrawable balance.');
            return;
        }
        if (!bankName.trim() || !accountName.trim() || accountNumber.trim().length < 4) {
            setError('Bank name, account holder and account number are required.');
            return;
        }
        setLoading(true);
        try {
            await monetizationService.withdraw({
                amount: value,
                method: 'bank',
                methodDetails: { bankName, accountName, accountNumber, branch, swiftCode, country },
            });
            setSuccess('Withdrawal request submitted. Funds are reserved until admin approval.');
        } catch (err: any) {
            setError(err.response?.data?.message || 'Withdrawal request failed.');
        } finally {
            setLoading(false);
        }
    };

    const fields = [
        { label: 'Bank name', value: bankName, set: setBankName },
        { label: 'Account holder name', value: accountName, set: setAccountName },
        { label: 'Account number', value: accountNumber, set: setAccountNumber },
        { label: 'Branch (optional)', value: branch, set: setBranch },
        { label: 'SWIFT code (optional)', value: swiftCode, set: setSwiftCode },
        { label: 'Country', value: country, set: setCountry },
    ];

    return (
        <div className="min-h-screen bg-gray-50 dark:bg-[#0f172a] pb-24">
            <header className="sticky top-0 z-40 bg-white/90 dark:bg-[#0f172a]/90 backdrop-blur-xl border-b border-gray-100 dark:border-gray-800 px-5 py-4 flex items-center gap-4">
                <button onClick={() => navigate(-1)} className="p-2 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800"><ChevronLeft size={23} /></button>
                <div><h1 className="font-black text-gray-900 dark:text-white uppercase">Withdraw Funds</h1><p className="text-xs text-gray-400">Creator earnings payout · admin review</p></div>
            </header>
            <main className="max-w-2xl mx-auto p-5 mt-5 space-y-6">
                <section className="rounded-3xl bg-white dark:bg-[#1e293b] p-6 border border-gray-100 dark:border-gray-800">
                    <p className="text-xs font-black uppercase tracking-widest text-gray-400">Available creator earnings</p>
                    <p className="mt-2 text-4xl font-black text-gray-900 dark:text-white">{formattedBalance}</p>
                    <p className="mt-2 text-xs text-gray-500">Pending review and reserved earnings are not available for another withdrawal.</p>
                </section>
                <section className="rounded-3xl bg-white dark:bg-[#1e293b] p-6 border border-gray-100 dark:border-gray-800 space-y-4">
                    <h2 className="font-black text-gray-900 dark:text-white flex items-center gap-2"><Banknote className="text-green-600" />Bank payout details</h2>
                    <label className="block text-sm font-bold text-gray-600 dark:text-gray-300">Amount (USD)
                        <input type="number" min="50" max="5000" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className="mt-2 w-full rounded-xl bg-gray-50 dark:bg-gray-800 p-3 text-xl font-bold text-gray-900 dark:text-white" />
                    </label>
                    <div className="grid sm:grid-cols-2 gap-3">
                        {fields.map((field) => (
                            <label key={field.label} className="block text-xs font-bold text-gray-500">{field.label}
                                <input value={field.value} onChange={(e) => field.set(e.target.value)} className="mt-2 w-full rounded-xl bg-gray-50 dark:bg-gray-800 p-3 text-gray-900 dark:text-white" />
                            </label>
                        ))}
                    </div>
                    {error && <p className="text-sm text-red-600 flex gap-2"><AlertCircle size={17} />{error}</p>}
                    {success && <div className="text-sm text-green-600 flex gap-2"><CheckCircle2 size={18} />{success}<button onClick={() => navigate('/wallet')} className="underline font-bold">Wallet</button></div>}
                    <button disabled={loading || !wallet || !!success} onClick={submitWithdrawal} className="w-full rounded-xl bg-blue-600 p-4 font-black text-white disabled:opacity-50">{loading ? 'Submitting…' : 'Submit withdrawal request'}</button>
                    <p className="text-xs text-gray-500 flex gap-2"><ShieldCheck size={16} />Funds are reserved immediately. If rejected, they are returned to your withdrawable balance.</p>
                </section>
            </main>
        </div>
    );
};

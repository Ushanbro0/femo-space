import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, Package, Truck, CheckCircle2, Loader2, ShoppingBag, AlertCircle } from 'lucide-react';
import api from '../../lib/api';

type Order = { _id: string; createdAt?: string; totalAmount: number; currency?: string; status: string; paymentStatus?: string; trackingNumber?: string; items?: Array<{ title: string; quantity: number; imageUrl?: string }> };

const money = (value: number, currency = 'LKR') => new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(Number(value || 0));

export const MyOrders = () => {
    const navigate = useNavigate();
    const [orders, setOrders] = useState<Order[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const loadOrders = useCallback(async () => {
        setLoading(true); setError('');
        try {
            const { data } = await api.get('/marketplace/orders/history');
            setOrders(Array.isArray(data?.data) ? data.data : []);
        } catch (err: any) {
            setError(err?.response?.data?.message || 'Your orders could not be loaded. Please sign in and try again.');
        } finally { setLoading(false); }
    }, []);
    useEffect(() => { void loadOrders(); }, [loadOrders]);

    const statusIcon = (status: string) => status === 'shipped' ? <Truck size={15} /> : status === 'delivered' ? <CheckCircle2 size={15} /> : <Package size={15} />;
    const statusClass = (status: string) => status === 'delivered' ? 'bg-green-100 text-green-700' : status === 'shipped' ? 'bg-blue-100 text-blue-700' : status === 'cancelled' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700';

    return <div className="min-h-screen bg-gray-50 dark:bg-[#0f172a] pb-32">
        <header className="sticky top-0 z-40 bg-white/90 dark:bg-[#0f172a]/90 backdrop-blur-xl border-b border-gray-100 dark:border-gray-800 px-5 py-4 flex items-center gap-4">
            <button onClick={() => navigate('/marketplace')} aria-label="Back" className="p-2 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800"><ChevronLeft size={24} /></button>
            <h1 className="text-xl font-black text-gray-900 dark:text-white">My Orders</h1>
        </header>
        <main className="max-w-4xl mx-auto p-4 md:p-6 space-y-4">
            {error && <div role="alert" className="p-4 rounded-2xl bg-red-50 dark:bg-red-900/20 text-red-600 flex items-center gap-2"><AlertCircle size={18} />{error}<button onClick={() => void loadOrders()} className="ml-auto underline font-bold">Retry</button></div>}
            {loading ? <div className="py-20 flex justify-center"><Loader2 size={30} className="animate-spin text-blue-600" /></div> : orders.length ? orders.map(order => <article key={order._id} className="bg-white dark:bg-[#1e293b] rounded-3xl border border-gray-100 dark:border-gray-800 overflow-hidden">
                <div className="p-5 flex items-center justify-between border-b border-gray-100 dark:border-gray-800 gap-3"><div><p className="text-xs text-gray-500">Order reference</p><p className="font-bold text-gray-900 dark:text-white">{order._id}</p><p className="text-xs text-gray-500 mt-1">{order.createdAt ? new Date(order.createdAt).toLocaleString() : 'Date unavailable'}</p></div><span className={`px-3 py-2 rounded-full text-xs font-bold flex items-center gap-2 ${statusClass(order.status)}`}>{statusIcon(order.status)}{order.status}</span></div>
                <div className="p-5 space-y-3">{(order.items || []).map((item,index) => <div key={index} className="flex items-center gap-3"><div className="w-14 h-14 rounded-xl bg-gray-100 dark:bg-gray-800 overflow-hidden shrink-0">{item.imageUrl && <img src={item.imageUrl} alt="" className="w-full h-full object-cover" />}</div><div className="flex-1 min-w-0"><p className="font-semibold text-sm text-gray-900 dark:text-white">{item.title}</p><p className="text-xs text-gray-500">Quantity: {item.quantity}</p></div></div>)}</div>
                <div className="px-5 py-4 bg-gray-50 dark:bg-gray-800/50 flex justify-between items-center"><div><p className="text-xs text-gray-500">Payment: {order.paymentStatus || 'pending'}</p>{order.trackingNumber && <p className="text-xs text-gray-500">Tracking: {order.trackingNumber}</p>}</div><p className="font-black text-lg text-gray-900 dark:text-white">{money(order.totalAmount, order.currency || 'LKR')}</p></div>
            </article>) : !error && <div className="py-20 px-6 text-center bg-white dark:bg-[#1e293b] rounded-3xl"><ShoppingBag size={46} className="mx-auto text-gray-300 mb-4" /><h2 className="font-bold text-gray-900 dark:text-white text-lg">No orders yet</h2><p className="text-sm text-gray-500 mt-2">Your real Marketplace orders will appear here.</p><button onClick={() => navigate('/marketplace')} className="mt-6 px-6 py-3 bg-blue-600 text-white rounded-xl font-bold">Explore Marketplace</button></div>}
        </main>
    </div>;
};

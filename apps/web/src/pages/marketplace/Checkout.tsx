import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, LockKeyhole, ShieldAlert, ShoppingBag, Loader2 } from 'lucide-react';
import api from '../../lib/api';

type CartLine = { productId: { _id: string; title: string; price: number; currency?: string } | string; quantity: number };

export const Checkout = () => {
    const navigate = useNavigate();
    const [items, setItems] = useState<CartLine[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        let active = true;
        api.get('/marketplace/cart')
            .then(({ data }) => { if (active) setItems(Array.isArray(data?.data?.items) ? data.data.items : []); })
            .catch(err => { if (active) setError(err?.response?.data?.message || 'Could not load your cart.'); })
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, []);

    return <div className="min-h-screen bg-gray-50 dark:bg-[#0f172a] pb-32">
        <header className="sticky top-0 z-40 bg-white/90 dark:bg-[#0f172a]/90 backdrop-blur-xl border-b border-gray-100 dark:border-gray-800 px-5 py-4 flex items-center gap-4">
            <button onClick={() => navigate('/marketplace/cart')} aria-label="Back to cart" className="p-2 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800"><ChevronLeft size={24} /></button>
            <h1 className="text-xl font-black text-gray-900 dark:text-white">Checkout</h1>
        </header>
        <main className="max-w-2xl mx-auto p-4 md:p-6 space-y-5">
            {loading ? <div className="py-20 flex justify-center"><Loader2 className="animate-spin text-blue-600" size={32} /></div> : <>
                <section className="bg-white dark:bg-[#1e293b] rounded-3xl p-6 border border-gray-100 dark:border-gray-800">
                    <div className="flex items-center gap-3 mb-4"><ShoppingBag className="text-blue-600" /><h2 className="font-black text-gray-900 dark:text-white">Your cart</h2></div>
                    {error ? <p className="text-red-500 text-sm">{error}</p> : items.length ? items.map((item,index) => { const product = typeof item.productId === 'object' ? item.productId : null; return <div key={product?._id || index} className="flex justify-between gap-4 py-2 text-sm"><span className="text-gray-600 dark:text-gray-300">{product?.title || 'Unavailable product'} × {item.quantity}</span><strong className="text-gray-900 dark:text-white">{product ? `${product.currency || 'LKR'} ${(product.price * item.quantity).toLocaleString()}` : 'Unavailable'}</strong></div>; }) : <p className="text-gray-500 text-sm">Your cart is empty.</p>}
                </section>
                <section className="rounded-3xl p-6 border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-900/10 space-y-3">
                    <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300"><ShieldAlert size={20} /><h2 className="font-black">Checkout is not enabled yet</h2></div>
                    <p className="text-sm leading-relaxed text-amber-900 dark:text-amber-200">Femo Space does not currently have a verified Marketplace payment and order-confirmation flow connected. To protect buyers and sellers, this page will not create a pretend order, charge a payment method, or show a false “Order Confirmed” message.</p>
                    <p className="text-sm text-amber-900 dark:text-amber-200">Your cart is saved in your account. You can return to it while the secure payment, stock validation, seller fulfilment, and order tracking systems are completed.</p>
                </section>
                <div className="flex items-center justify-center gap-2 text-xs text-gray-500"><LockKeyhole size={15} /> No payment has been taken and no order has been placed.</div>
                <button onClick={() => navigate('/marketplace/cart')} className="w-full py-4 rounded-2xl bg-blue-600 text-white font-black">Return to cart</button>
            </>}
        </main>
    </div>;
};

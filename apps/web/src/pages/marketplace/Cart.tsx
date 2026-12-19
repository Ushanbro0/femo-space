import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, Trash2, Plus, Minus, ShoppingBag, Loader2, AlertCircle } from 'lucide-react';
import api from '../../lib/api';

type CartProduct = { _id: string; title: string; price: number; currency?: string; images?: Array<{ url: string; type?: string }>; inventory?: { inStock?: boolean; quantity?: number }; storeId?: { name?: string } };
type CartItem = { productId: CartProduct | string; quantity: number };

const formatMoney = (amount: number, currency = 'LKR') => new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(amount);

export const Cart = () => {
    const navigate = useNavigate();
    const [items, setItems] = useState<CartItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [busyId, setBusyId] = useState('');
    const [error, setError] = useState('');

    const loadCart = useCallback(async () => {
        setLoading(true); setError('');
        try {
            const { data } = await api.get('/marketplace/cart');
            setItems(Array.isArray(data?.data?.items) ? data.data.items : []);
        } catch (err: any) {
            setError(err?.response?.data?.message || 'Your cart could not be loaded. Please sign in and try again.');
        } finally { setLoading(false); }
    }, []);

    useEffect(() => { void loadCart(); }, [loadCart]);

    const changeQuantity = async (productId: string, quantity: number) => {
        if (!productId) return;
        setBusyId(productId); setError('');
        try {
            await api.put('/marketplace/cart/update', { productId, quantity });
            await loadCart();
        } catch (err: any) { setError(err?.response?.data?.message || 'Could not update cart item.'); }
        finally { setBusyId(''); }
    };

    const removeItem = async (productId: string) => {
        if (!productId) return;
        setBusyId(productId); setError('');
        try {
            await api.delete(`/marketplace/cart/item/${encodeURIComponent(productId)}`);
            await loadCart();
        } catch (err: any) { setError(err?.response?.data?.message || 'Could not remove this item.'); }
        finally { setBusyId(''); }
    };

    const validItems = items.map(item => ({ item, product: typeof item.productId === 'object' ? item.productId : null }))
        .filter((entry): entry is { item: CartItem; product: CartProduct } => !!entry.product && !!entry.product._id);
    const subtotal = validItems.reduce((sum, entry) => sum + Number(entry.product.price || 0) * Number(entry.item.quantity || 0), 0);
    const currency = validItems[0]?.product.currency || 'LKR';
    const mixedCurrency = validItems.some(entry => (entry.product.currency || 'LKR') !== currency);

    if (loading) return <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-[#0f172a]"><Loader2 className="animate-spin text-blue-600" size={32} /></div>;

    return (
        <div className="min-h-screen bg-gray-50 dark:bg-[#0f172a] pb-32">
            <header className="sticky top-0 z-40 bg-white/90 dark:bg-[#0f172a]/90 backdrop-blur-xl border-b border-gray-100 dark:border-gray-800 px-5 py-4 flex items-center gap-4">
                <button onClick={() => navigate('/marketplace')} aria-label="Back to Marketplace" className="p-2 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800"><ChevronLeft size={24} /></button>
                <h1 className="text-xl font-black text-gray-900 dark:text-white">Shopping Cart</h1>
                <span className="ml-auto text-xs font-bold text-gray-500">{validItems.length} items</span>
            </header>
            <main className="max-w-4xl mx-auto p-4 md:p-6 space-y-6">
                {error && <div role="alert" className="p-4 rounded-2xl bg-red-50 dark:bg-red-900/20 text-red-600 flex items-center gap-2"><AlertCircle size={18} />{error}<button onClick={() => void loadCart()} className="ml-auto underline font-bold">Retry</button></div>}
                {!validItems.length ? <div className="py-20 px-6 text-center bg-white dark:bg-[#1e293b] rounded-3xl"><ShoppingBag size={48} className="mx-auto text-gray-300 mb-4" /><h2 className="text-xl font-bold text-gray-900 dark:text-white">Your cart is empty</h2><p className="text-sm text-gray-500 mt-2">Products you add from Femo Space sellers will appear here.</p><button onClick={() => navigate('/marketplace')} className="mt-6 px-7 py-3 bg-blue-600 text-white rounded-xl font-bold">Browse products</button></div> :
                    <>
                        <div className="space-y-3">
                            {validItems.map(({ item, product }) => {
                                const id = product._id;
                                const image = product.images?.find(img => img.type !== 'video')?.url || product.images?.[0]?.url;
                                return <article key={id} className="bg-white dark:bg-[#1e293b] p-4 rounded-3xl border border-gray-100 dark:border-gray-800 flex gap-4">
                                    <div className="w-24 h-24 shrink-0 rounded-2xl overflow-hidden bg-gray-100 dark:bg-gray-800">{image && <img src={image} alt={product.title} className="w-full h-full object-cover" />}</div>
                                    <div className="flex-1 min-w-0 space-y-2">
                                        <div className="flex justify-between gap-2"><h3 className="font-bold text-gray-900 dark:text-white text-sm">{product.title}</h3><button disabled={busyId === id} onClick={() => void removeItem(id)} aria-label="Remove item" className="text-gray-400 hover:text-red-500"><Trash2 size={18} /></button></div>
                                        <p className="text-xs text-gray-500">{product.storeId?.name || 'Femo Space seller'}</p>
                                        <div className="flex items-center justify-between gap-3"><span className="font-black text-gray-900 dark:text-white">{formatMoney(product.price, product.currency || 'LKR')}</span><div className="flex items-center gap-3 bg-gray-50 dark:bg-gray-800 rounded-xl p-1"><button disabled={busyId === id || item.quantity <= 1} onClick={() => void changeQuantity(id, item.quantity - 1)} className="p-2 disabled:opacity-30"><Minus size={14} /></button><span className="text-sm font-bold min-w-4 text-center">{item.quantity}</span><button disabled={busyId === id || (product.inventory?.quantity !== undefined && item.quantity >= product.inventory.quantity)} onClick={() => void changeQuantity(id, item.quantity + 1)} className="p-2 disabled:opacity-30"><Plus size={14} /></button></div></div>
                                    </div>
                                </article>;
                            })}
                        </div>
                        <section className="bg-white dark:bg-[#1e293b] rounded-3xl p-6 border border-gray-100 dark:border-gray-800 space-y-4">
                            <h2 className="font-black text-gray-900 dark:text-white">Order summary</h2>
                            <div className="flex justify-between text-gray-500"><span>Subtotal</span><strong className="text-gray-900 dark:text-white">{formatMoney(subtotal, currency)}</strong></div>
                            {mixedCurrency && <p className="text-sm text-amber-600">Your cart contains multiple currencies. Checkout totals require seller/payment confirmation.</p>}
                            <p className="text-xs text-gray-500">Shipping and final charges are confirmed by the seller before payment.</p>
                            <button onClick={() => navigate('/marketplace/checkout')} disabled={!validItems.length || mixedCurrency} className="w-full py-4 bg-blue-600 text-white rounded-2xl font-black disabled:opacity-50">Continue to checkout</button>
                        </section>
                    </>}
            </main>
        </div>
    );
};

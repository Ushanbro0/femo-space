import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ChevronLeft, ShoppingCart, Star, ShieldCheck, Truck, Loader2, AlertCircle, ShoppingBag, Plus, Minus } from 'lucide-react';
import api from '../../lib/api';
import { useAuth } from '../../contexts/AuthContext';

type Product = {
    _id: string; title: string; description?: string; price: number; currency?: string;
    images?: Array<{ url: string; type?: string; thumbnailUrl?: string }>;
    rating?: number; reviewCount?: number; category?: string;
    inventory?: { inStock?: boolean; quantity?: number };
    storeId?: { _id?: string; name?: string; slug?: string; logoUrl?: string; rating?: number; isVerified?: boolean } | string;
};

const money = (amount: number, currency = 'LKR') => new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(Number(amount || 0));

export const ProductDetails = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const { isAuthenticated } = useAuth();
    const [product, setProduct] = useState<Product | null>(null);
    const [quantity, setQuantity] = useState(1);
    const [activeImage, setActiveImage] = useState(0);
    const [loading, setLoading] = useState(true);
    const [adding, setAdding] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (!id) return;
        let active = true;
        setLoading(true);
        api.get(`/marketplace/products/${encodeURIComponent(id)}`)
            .then(({ data }) => { if (active) setProduct(data?.data || null); })
            .catch(err => { if (active) setError(err?.response?.data?.message || 'This product could not be loaded.'); })
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [id]);

    const addToCart = async (buyNow = false) => {
        if (!product) return;
        if (!isAuthenticated) { navigate('/login'); return; }
        setAdding(true); setError('');
        try {
            await api.post('/marketplace/cart/add', { productId: product._id, quantity });
            if (buyNow) navigate('/marketplace/cart');
            else setError('Added to your cart.');
        } catch (err: any) {
            setError(err?.response?.data?.message || 'Could not add this product to your cart.');
        } finally { setAdding(false); }
    };

    if (loading) return <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-[#0f172a]"><Loader2 className="animate-spin text-blue-600" size={32} /></div>;
    if (!product) return <div className="min-h-screen bg-gray-50 dark:bg-[#0f172a] p-6 flex flex-col items-center justify-center text-center"><ShoppingBag size={42} className="text-gray-300 mb-4" /><h1 className="text-xl font-bold text-gray-900 dark:text-white">Product unavailable</h1><p className="text-gray-500 mt-2">{error || 'This listing may have been removed or is no longer available.'}</p><button onClick={() => navigate('/marketplace')} className="mt-6 px-6 py-3 bg-blue-600 text-white rounded-xl font-bold">Back to Marketplace</button></div>;

    const images = (product.images || []).filter(image => image.url && image.type !== 'video');
    const store = typeof product.storeId === 'object' ? product.storeId : null;
    const image = images[activeImage]?.url || images[0]?.url;

    return (
        <div className="min-h-screen bg-white dark:bg-[#0f172a] pb-32">
            <header className="sticky top-0 z-40 bg-white/90 dark:bg-[#0f172a]/90 backdrop-blur-xl border-b border-gray-100 dark:border-gray-800 px-5 py-4 flex items-center justify-between">
                <button onClick={() => navigate(-1)} aria-label="Go back" className="p-2 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800"><ChevronLeft size={24} className="text-gray-900 dark:text-white" /></button>
                <button onClick={() => navigate('/marketplace/cart')} aria-label="Open cart" className="p-2 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800"><ShoppingCart size={22} className="text-gray-700 dark:text-gray-300" /></button>
            </header>
            <main className="max-w-6xl mx-auto p-4 md:p-10 flex flex-col md:flex-row gap-10">
                <section className="flex-1 space-y-4">
                    <div className="aspect-square rounded-3xl overflow-hidden bg-gray-100 dark:bg-gray-800 flex items-center justify-center">
                        {image ? <img src={image} alt={product.title} className="w-full h-full object-contain" /> : <ShoppingBag size={52} className="text-gray-300" />}
                    </div>
                    {images.length > 1 && <div className="flex gap-3 overflow-x-auto">{images.map((item, index) => <button key={item.url + index} onClick={() => setActiveImage(index)} className={`w-20 h-20 shrink-0 rounded-xl overflow-hidden border-2 ${activeImage === index ? 'border-blue-600' : 'border-transparent'}`}><img src={item.url} alt="" className="w-full h-full object-cover" /></button>)}</div>}
                </section>
                <section className="flex-1 px-1 md:px-0 space-y-6">
                    {product.category && <span className="inline-flex px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-900/20 text-blue-600 text-xs font-bold">{product.category}</span>}
                    <h1 className="text-3xl font-black text-gray-900 dark:text-white">{product.title}</h1>
                    <div className="flex items-center gap-2 text-sm text-gray-500"><Star size={16} className="text-yellow-500 fill-yellow-500" /> {Number(product.rating || 0).toFixed(1)} ({product.reviewCount || 0} reviews)</div>
                    <p className="text-3xl font-black text-gray-900 dark:text-white">{money(product.price, product.currency || 'LKR')}</p>
                    <p className="text-gray-600 dark:text-gray-300 leading-relaxed whitespace-pre-wrap">{product.description || 'No description provided by the seller.'}</p>
                    {store && <button onClick={() => store.slug && navigate(`/marketplace/store/${store.slug}`)} className="w-full p-4 rounded-2xl bg-gray-50 dark:bg-gray-800 border border-gray-100 dark:border-gray-700 flex items-center gap-3 text-left">
                        {store.logoUrl ? <img src={store.logoUrl} alt="" className="w-12 h-12 rounded-xl object-cover" /> : <div className="w-12 h-12 rounded-xl bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center"><ShoppingBag className="text-blue-600" /></div>}
                        <div className="flex-1"><div className="flex items-center gap-2 font-bold text-gray-900 dark:text-white">{store.name || 'Seller'}{store.isVerified && <ShieldCheck size={16} className="text-blue-500" />}</div><p className="text-xs text-gray-500">Seller store</p></div>
                    </button>}
                    <div className="flex items-center justify-between p-4 bg-gray-100 dark:bg-gray-800 rounded-2xl">
                        <span className="text-sm font-bold text-gray-700 dark:text-gray-200">Quantity</span>
                        <div className="flex items-center gap-5"><button disabled={quantity <= 1} onClick={() => setQuantity(value => Math.max(1, value - 1))} className="p-2 rounded-lg bg-white dark:bg-gray-700 disabled:opacity-40"><Minus size={16} /></button><span className="font-black">{quantity}</span><button disabled={product.inventory?.quantity !== undefined && quantity >= product.inventory.quantity} onClick={() => setQuantity(value => value + 1)} className="p-2 rounded-lg bg-white dark:bg-gray-700 disabled:opacity-40"><Plus size={16} /></button></div>
                    </div>
                    {product.inventory?.inStock === false && <p className="text-red-500 text-sm font-bold">Currently out of stock</p>}
                    {error && <p role="status" className={`text-sm ${error.startsWith('Added') ? 'text-green-600' : 'text-red-500'}`}>{error}</p>}
                    <div className="grid grid-cols-2 gap-3">
                        <button disabled={adding || product.inventory?.inStock === false} onClick={() => void addToCart(true)} className="py-4 rounded-xl bg-gray-900 dark:bg-white text-white dark:text-gray-900 font-black disabled:opacity-50">{adding ? <Loader2 className="animate-spin mx-auto" /> : 'Buy via Cart'}</button>
                        <button disabled={adding || product.inventory?.inStock === false} onClick={() => void addToCart(false)} className="py-4 rounded-xl bg-blue-600 text-white font-black flex items-center justify-center gap-2 disabled:opacity-50">{adding ? <Loader2 className="animate-spin" /> : <ShoppingCart size={18} />} Add to Cart</button>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-gray-500"><Truck size={16} /> Shipping options are confirmed by the seller before order placement.</div>
                    {error && !error.startsWith('Added') && <div className="flex items-center gap-2 text-xs text-red-500"><AlertCircle size={14} /> Please retry or contact support.</div>}
                </section>
            </main>
        </div>
    );
};

import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ChevronLeft, ShieldCheck, ShoppingBag, Star, Loader2, AlertCircle } from 'lucide-react';
import api from '../../lib/api';

type Store = { _id: string; name: string; slug: string; description?: string; logoUrl?: string; bannerUrl?: string; rating?: number; reviewCount?: number; followerCount?: number; isVerified?: boolean; status?: string };
type Product = { _id: string; title: string; price: number; currency?: string; images?: Array<{ url: string; type?: string }>; rating?: number };

const money = (amount: number, currency = 'LKR') => new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(Number(amount || 0));

export const StorePage = () => {
    const { slug } = useParams();
    const navigate = useNavigate();
    const [store, setStore] = useState<Store | null>(null);
    const [products, setProducts] = useState<Product[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        if (!slug) return;
        let active = true;
        (async () => {
            setLoading(true); setError('');
            try {
                const { data } = await api.get(`/marketplace/stores/${encodeURIComponent(slug)}`);
                const currentStore = data?.data;
                if (!currentStore) throw new Error('This store is not available.');
                const productResponse = await api.get(`/marketplace/products/store/${encodeURIComponent(currentStore._id)}`);
                if (active) {
                    setStore(currentStore);
                    const list = productResponse.data?.data?.products || [];
                    setProducts(Array.isArray(list) ? list.filter((product: Product & { status?: string }) => !product.status || product.status === 'active') : []);
                }
            } catch (err: any) {
                if (active) setError(err?.response?.data?.message || err.message || 'Store could not be loaded.');
            } finally { if (active) setLoading(false); }
        })();
        return () => { active = false; };
    }, [slug]);

    if (loading) return <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-[#0f172a]"><Loader2 size={32} className="animate-spin text-blue-600" /></div>;
    if (!store) return <div className="min-h-screen bg-gray-50 dark:bg-[#0f172a] flex flex-col items-center justify-center p-6 text-center"><AlertCircle size={40} className="text-gray-300 mb-3" /><h1 className="text-xl font-bold text-gray-900 dark:text-white">Store unavailable</h1><p className="text-gray-500 mt-2">{error || 'This seller store could not be found.'}</p><button onClick={() => navigate('/marketplace')} className="mt-5 px-6 py-3 bg-blue-600 text-white rounded-xl font-bold">Back to Marketplace</button></div>;

    return <div className="min-h-screen bg-gray-50 dark:bg-[#0f172a] pb-24">
        <div className="relative h-44 md:h-64 bg-gray-200 dark:bg-gray-800">{store.bannerUrl && <img src={store.bannerUrl} alt="" className="w-full h-full object-cover" />}<div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" /><button onClick={() => navigate(-1)} className="absolute top-5 left-5 p-2 rounded-full bg-black/30 text-white"><ChevronLeft size={24} /></button></div>
        <main className="max-w-6xl mx-auto px-4 md:px-6 -mt-10 relative space-y-8">
            <section className="bg-white dark:bg-[#1e293b] rounded-3xl p-5 md:p-7 shadow-lg border border-gray-100 dark:border-gray-800 flex items-center gap-4">
                <div className="w-20 h-20 rounded-2xl overflow-hidden bg-gray-100 dark:bg-gray-800 shrink-0">{store.logoUrl ? <img src={store.logoUrl} alt="" className="w-full h-full object-cover" /> : <ShoppingBag size={32} className="m-6 text-gray-400" />}</div>
                <div className="min-w-0"><div className="flex items-center gap-2"><h1 className="text-xl md:text-2xl font-black text-gray-900 dark:text-white">{store.name}</h1>{store.isVerified && <ShieldCheck size={20} className="text-blue-500" />}</div><p className="text-sm text-gray-500 mt-1 flex items-center gap-1"><Star size={14} className="text-yellow-500 fill-yellow-500" />{Number(store.rating || 0).toFixed(1)} · {store.reviewCount || 0} reviews · {store.followerCount || 0} followers</p><p className="text-xs text-gray-500 mt-1">Seller status: {store.status || 'unknown'}</p></div>
            </section>
            {error && <div role="alert" className="p-4 rounded-2xl bg-red-50 text-red-600">{error}</div>}
            <section className="space-y-4"><div><h2 className="text-xl font-black text-gray-900 dark:text-white">Products</h2><p className="text-sm text-gray-500">{products.length} live listings</p></div>
                {products.length ? <div className="grid grid-cols-2 md:grid-cols-4 gap-4">{products.map(product => { const image = product.images?.find(item => item.type !== 'video')?.url || product.images?.[0]?.url; return <button key={product._id} onClick={() => navigate(`/marketplace/product/${product._id}`)} className="text-left bg-white dark:bg-[#1e293b] rounded-2xl overflow-hidden border border-gray-100 dark:border-gray-800"><div className="aspect-square bg-gray-100 dark:bg-gray-800">{image && <img src={image} alt={product.title} className="w-full h-full object-cover" />}</div><div className="p-3"><p className="font-bold text-sm text-gray-900 dark:text-white line-clamp-2">{product.title}</p><p className="mt-2 font-black text-blue-600">{money(product.price, product.currency || 'LKR')}</p></div></button>; })}</div> : <div className="py-14 text-center bg-white dark:bg-[#1e293b] rounded-3xl"><ShoppingBag className="mx-auto text-gray-300 mb-3" size={36} /><p className="font-semibold text-gray-800 dark:text-white">No active products from this store yet.</p></div>}
            </section>
            {store.description && <section className="bg-white dark:bg-[#1e293b] rounded-3xl p-6"><h2 className="font-black text-gray-900 dark:text-white mb-2">About this store</h2><p className="text-gray-600 dark:text-gray-300 whitespace-pre-wrap">{store.description}</p></section>}
        </main>
    </div>;
};

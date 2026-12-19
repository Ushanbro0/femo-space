import { useCallback, useEffect, useMemo, useState } from 'react';
import type { MouseEvent } from 'react';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { Search, ShoppingCart, ChevronRight, Star, Zap, ShoppingBag, Grid, List as ListIcon, Loader2, Store, AlertCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import api from '../../lib/api';
import { useAuth } from '../../contexts/AuthContext';

type Product = {
    _id: string;
    title: string;
    description?: string;
    price: number;
    currency?: string;
    category?: string;
    images?: Array<{ url: string; type?: string; thumbnailUrl?: string }>;
    rating?: number;
    reviewCount?: number;
    inventory?: { inStock?: boolean; quantity?: number };
    storeId?: { _id?: string; name?: string; slug?: string; logoUrl?: string } | string;
};

const productImage = (product: Product) => product.images?.find(image => image.type !== 'video')?.url || product.images?.[0]?.thumbnailUrl || '';
const storeName = (product: Product) => typeof product.storeId === 'object' ? product.storeId?.name || 'Femo Space seller' : 'Femo Space seller';
const money = (amount: number, currency = 'LKR') => new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(Number(amount || 0));

export const MarketplaceHome = () => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const { isAuthenticated } = useAuth();
    const [searchQuery, setSearchQuery] = useState('');
    const [activeCategory, setActiveCategory] = useState('All');
    const [products, setProducts] = useState<Product[]>([]);
    const [featured, setFeatured] = useState<Product[]>([]);
    const [cartCount, setCartCount] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [addingId, setAddingId] = useState('');

    const categories = [
        { name: t('marketplace.categories.all', 'All'), id: 'All', icon: Grid },
        { name: t('marketplace.categories.fashion', 'Fashion'), id: 'Fashion', icon: ShoppingBag },
        { name: t('marketplace.categories.electronics', 'Electronics'), id: 'Electronics', icon: Zap },
        { name: t('marketplace.categories.home', 'Home'), id: 'Home', icon: Store },
        { name: t('marketplace.categories.beauty', 'Beauty'), id: 'Beauty', icon: ShoppingBag },
        { name: t('marketplace.categories.gaming', 'Gaming'), id: 'Gaming', icon: ListIcon },
    ];

    const loadProducts = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const params: Record<string, string | number> = { limit: 48, skip: 0 };
            if (searchQuery.trim()) params.q = searchQuery.trim();
            if (activeCategory !== 'All') params.category = activeCategory;
            const [searchResponse, discoveryResponse] = await Promise.all([
                api.get('/marketplace/search', { params }),
                !searchQuery.trim() && activeCategory === 'All'
                    ? api.get('/marketplace/discovery')
                    : Promise.resolve(null),
            ]);
            const result = searchResponse.data?.data;
            setProducts(Array.isArray(result?.products) ? result.products : []);
            const discovery = discoveryResponse?.data?.data;
            setFeatured(Array.isArray(discovery?.featured) ? discovery.featured : []);
        } catch (err: any) {
            console.error('Marketplace products could not be loaded:', err);
            setError(err?.response?.data?.message || 'Products could not be loaded. Please try again.');
            setProducts([]);
            setFeatured([]);
        } finally {
            setLoading(false);
        }
    }, [searchQuery, activeCategory]);

    useEffect(() => {
        const timer = window.setTimeout(() => void loadProducts(), 250);
        return () => window.clearTimeout(timer);
    }, [loadProducts]);

    useEffect(() => {
        if (!isAuthenticated) { setCartCount(0); return; }
        api.get('/marketplace/cart')
            .then(({ data }) => setCartCount(Array.isArray(data?.data?.items) ? data.data.items.reduce((sum: number, item: any) => sum + Number(item.quantity || 0), 0) : 0))
            .catch(err => console.error('Marketplace cart count could not be loaded:', err));
    }, [isAuthenticated]);

    const addToCart = async (event: MouseEvent, product: Product) => {
        event.stopPropagation();
        if (!isAuthenticated) { navigate('/login'); return; }
        setAddingId(product._id);
        try {
            await api.post('/marketplace/cart/add', { productId: product._id, quantity: 1 });
            setCartCount(count => count + 1);
        } catch (err: any) {
            setError(err?.response?.data?.message || 'Could not add this product to your cart.');
        } finally {
            setAddingId('');
        }
    };

    const displayedProducts = useMemo(() => products, [products]);
    const featuredProducts = useMemo(() => featured.length ? featured : displayedProducts.slice(0, 4), [featured, displayedProducts]);

    const ProductCard = ({ product, index }: { product: Product; index: number }) => {
        const image = productImage(product);
        return (
            <motion.article
                initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(index * 0.04, 0.2) }}
                onClick={() => navigate(`/marketplace/product/${product._id}`)}
                className="group bg-white dark:bg-[#1e293b] rounded-3xl overflow-hidden border border-gray-100 dark:border-gray-800 shadow-sm hover:shadow-xl transition-all cursor-pointer"
            >
                <div className="relative aspect-square overflow-hidden bg-gray-100 dark:bg-gray-800">
                    {image ? <img src={image} alt={product.title} loading="lazy" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" /> : <div className="w-full h-full flex items-center justify-center text-gray-400"><ShoppingBag size={36} /></div>}
                    {product.inventory?.inStock === false && <span className="absolute left-3 top-3 bg-red-600 text-white text-[10px] font-bold px-2 py-1 rounded-full">Out of stock</span>}
                </div>
                <div className="p-4 space-y-2">
                    <p className="text-[10px] font-bold text-blue-500 uppercase tracking-widest truncate">{storeName(product)}</p>
                    <h4 className="font-bold text-gray-900 dark:text-white line-clamp-2 text-sm min-h-10">{product.title}</h4>
                    <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-base font-black text-gray-900 dark:text-white">{money(product.price, product.currency || 'LKR')}</span>
                        <button aria-label="Add to cart" disabled={addingId === product._id || product.inventory?.inStock === false} onClick={event => void addToCart(event, product)} className="w-9 h-9 shrink-0 rounded-full bg-blue-600 disabled:opacity-50 text-white flex items-center justify-center">
                            {addingId === product._id ? <Loader2 size={16} className="animate-spin" /> : <ShoppingCart size={16} />}
                        </button>
                    </div>
                    <div className="flex items-center gap-1 text-xs text-gray-500"><Star size={13} className="text-yellow-500 fill-yellow-500" /> {Number(product.rating || 0).toFixed(1)} <span>({product.reviewCount || 0})</span></div>
                </div>
            </motion.article>
        );
    };

    return (
        <div className="min-h-screen bg-gray-50 dark:bg-[#0f172a] pb-24">
            <header className="bg-white dark:bg-[#1e293b] p-5 shadow-sm sticky top-0 z-30">
                <div className="max-w-7xl mx-auto space-y-4">
                    <div className="flex items-center justify-between">
                        <h1 className="text-2xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-purple-600">{t('marketplace.title', 'Marketplace')}</h1>
                        <button onClick={() => navigate('/marketplace/cart')} aria-label="Shopping cart" className="relative p-2 rounded-full bg-gray-100 dark:bg-gray-800">
                            <ShoppingCart size={24} className="text-gray-700 dark:text-gray-300" />
                            {cartCount > 0 && <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 bg-red-500 text-white text-[10px] font-bold flex items-center justify-center rounded-full">{cartCount > 99 ? '99+' : cartCount}</span>}
                        </button>
                    </div>
                    <div className="relative">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
                        <input type="search" placeholder={t('marketplace.searchPlaceholder', 'Search products...')} className="w-full pl-12 pr-4 py-3 bg-gray-100 dark:bg-gray-800 rounded-2xl outline-none text-gray-900 dark:text-white" value={searchQuery} onChange={event => setSearchQuery(event.target.value)} />
                    </div>
                </div>
            </header>

            <main className="max-w-7xl mx-auto px-4 md:px-6 pt-6 space-y-8">
                <div className="flex gap-3 overflow-x-auto pb-2 no-scrollbar">
                    {categories.map(category => (
                        <button key={category.id} onClick={() => setActiveCategory(category.id)} className={`flex flex-col items-center gap-2 min-w-[76px] p-3 rounded-2xl transition-all ${activeCategory === category.id ? 'bg-blue-600 text-white shadow-lg' : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300'}`}>
                            <category.icon size={22} /><span className="text-xs font-bold">{category.name}</span>
                        </button>
                    ))}
                </div>

                {error && <div role="alert" className="p-4 rounded-2xl bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300 flex items-center gap-2"><AlertCircle size={18} />{error}<button onClick={() => void loadProducts()} className="ml-auto underline font-bold">Retry</button></div>}

                {!searchQuery && activeCategory === 'All' && featuredProducts.length > 0 && (
                    <section className="space-y-4">
                        <div className="flex items-center justify-between"><h2 className="text-xl font-bold text-gray-900 dark:text-white">{t('marketplace.featuredProducts', 'Featured Products')}</h2><button onClick={() => { setSearchQuery(''); setActiveCategory('All'); }} className="text-sm font-bold text-blue-500 flex items-center gap-1">{t('marketplace.seeAll', 'See All')}<ChevronRight size={16} /></button></div>
                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">{featuredProducts.slice(0, 4).map((product, index) => <ProductCard key={product._id} product={product} index={index} />)}</div>
                    </section>
                )}

                <section className="space-y-4">
                    <h2 className="text-xl font-bold text-gray-900 dark:text-white">{searchQuery ? 'Search results' : activeCategory === 'All' ? 'All products' : activeCategory}</h2>
                    {loading ? <div className="py-16 flex justify-center"><Loader2 className="animate-spin text-blue-600" size={32} /></div>
                        : displayedProducts.length ? <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">{displayedProducts.map((product, index) => <ProductCard key={product._id} product={product} index={index} />)}</div>
                        : !error && <div className="py-16 px-6 text-center bg-white dark:bg-[#1e293b] rounded-3xl border border-gray-100 dark:border-gray-800"><ShoppingBag size={42} className="mx-auto text-gray-300 mb-4" /><h3 className="font-bold text-gray-900 dark:text-white text-lg">No products available yet</h3><p className="text-sm text-gray-500 mt-2">Products published by Femo Space sellers will appear here. No sample products are displayed.</p></div>}
                </section>
            </main>
        </div>
    );
};

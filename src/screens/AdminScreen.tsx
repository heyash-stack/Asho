import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  ClipboardList,
  Edit3,
  ExternalLink,
  Eye,
  IndianRupee,
  KeyRound,
  Lock,
  MapPin,
  Package,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CATEGORIES } from '../data/catalog';
import { CategoryId, OrderStage, Product } from '../types';

const ADMIN_SESSION_KEY = 'asho_admin_unlocked_v1';

const STAGE_OPTIONS: { id: OrderStage; label: { en: string; hi: string }; badgeCls: string }[] = [
  { id: 'placed', label: { en: 'Placed', hi: 'प्राप्त (Placed)' }, badgeCls: 'bg-amber-100 text-amber-800' },
  {
    id: 'packed',
    label: { en: 'Packed at Local Store', hi: 'दुकान पर पैक (Packed)' },
    badgeCls: 'bg-sky-100 text-sky-800',
  },
  {
    id: 'out_for_delivery',
    label: { en: 'Out for Delivery', hi: 'डिलीवरी पर (Out)' },
    badgeCls: 'bg-indigo-100 text-indigo-800',
  },
  {
    id: 'delivered',
    label: { en: 'Delivered', hi: 'डिलीवर (Delivered)' },
    badgeCls: 'bg-emerald-100 text-emerald-800',
  },
];

const QUICK_EMOJIS = ['🌾', '🥛', '🧅', '💊', '🧴', '🍛', '🥟', '👕', '👗', '🧼'];

const CATEGORY_TINTS: Record<CategoryId, string> = {
  kirana: 'bg-amber-50',
  medicines: 'bg-rose-50',
  food: 'bg-orange-50',
  fashion: 'bg-indigo-50',
};

interface ProductFormState {
  id: string;
  category: CategoryId;
  nameEn: string;
  nameHi: string;
  unitEn: string;
  unitHi: string;
  price: string;
  mrp: string;
  emoji: string;
  isBestseller: boolean;
  isUrgent: boolean;
  rxRequired: boolean;
  inStock: boolean;
}

const EMPTY_FORM: ProductFormState = {
  id: '',
  category: 'kirana',
  nameEn: '',
  nameHi: '',
  unitEn: '',
  unitHi: '',
  price: '',
  mrp: '',
  emoji: '🛒',
  isBestseller: false,
  isUrgent: false,
  rxRequired: false,
  inStock: true,
};

function productToForm(p: Product): ProductFormState {
  return {
    id: p.id,
    category: p.category,
    nameEn: p.name.en,
    nameHi: p.name.hi,
    unitEn: p.unit.en,
    unitHi: p.unit.hi,
    price: String(p.price),
    mrp: String(p.mrp),
    emoji: p.emoji,
    isBestseller: Boolean(p.isBestseller),
    isUrgent: Boolean(p.isUrgent),
    rxRequired: Boolean(p.rxRequired),
    inStock: p.inStock !== false,
  };
}

export const AdminScreen: React.FC = () => {
  const {
    lang,
    locations,
    products,
    orders,
    updateOrderStage,
    updateOrderPaymentStatus,
    setPhotoOrderBill,
    refreshOrdersFromSupabase,
    setActiveTrackerOrderId,
    saveProduct,
    deleteProduct,
    toggleProductStock,
    catalogSource,
    authUser,
    openAccountVerification,
  } = useApp();

  // ---------------- PROTECTED ADMIN ACCESS GATE ----------------
  const configuredPasscode = import.meta.env.VITE_ADMIN_PASSCODE?.trim() || '1234';
  const hasCustomPasscode = Boolean(import.meta.env.VITE_ADMIN_PASSCODE?.trim());
  const allowedEmails = useMemo(() => {
    const raw = import.meta.env.VITE_ADMIN_EMAILS?.trim();
    if (!raw) return [];
    return raw
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);
  }, []);

  const [passcodeUnlocked, setPasscodeUnlocked] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(ADMIN_SESSION_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [passcodeInput, setPasscodeInput] = useState('');
  const [authError, setAuthError] = useState('');

  const isAuthUserAdmin = useMemo(() => {
    if (!authUser) return false;
    if (authUser.app_metadata?.role === 'admin') return true;
    if (allowedEmails.length === 0) return true;
    return Boolean(authUser.email && allowedEmails.includes(authUser.email.toLowerCase()));
  }, [authUser, allowedEmails]);

  const isAuthorized = passcodeUnlocked || isAuthUserAdmin;

  // ---------------- ADMIN TABS & ORDERS STATE ----------------
  const [activeTab, setActiveTab] = useState<'orders' | 'products'>('orders');
  const [villageFilter, setVillageFilter] = useState<string>('all');
  const [stageFilter, setStageFilter] = useState<OrderStage | 'all'>('all');
  const [orderTypeFilter, setOrderTypeFilter] = useState<'all' | 'cart' | 'photo'>('all');
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Per-order bill draft for Photo Orders
  const [billDrafts, setBillDrafts] = useState<Record<string, string>>({});
  const [lightboxImage, setLightboxImage] = useState<{ src: string; title: string } | null>(null);

  // ---------------- PRODUCTS CRUD STATE ----------------
  const [prodSearch, setProdSearch] = useState('');
  const [prodCatFilter, setProdCatFilter] = useState<CategoryId | 'all'>('all');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formState, setFormState] = useState<ProductFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [isSavingProduct, setIsSavingProduct] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (villageFilter !== 'all' && o.villageId !== villageFilter) return false;
      if (stageFilter !== 'all' && o.stage !== stageFilter) return false;
      if (orderTypeFilter !== 'all' && o.type !== orderTypeFilter) return false;
      return true;
    });
  }, [orders, villageFilter, stageFilter, orderTypeFilter]);

  const filteredProducts = useMemo(() => {
    const q = prodSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (prodCatFilter !== 'all' && p.category !== prodCatFilter) return false;
      if (!q) return true;
      return (
        p.name.en.toLowerCase().includes(q) ||
        p.name.hi.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q)
      );
    });
  }, [products, prodSearch, prodCatFilter]);

  const stats = useMemo(() => {
    const active = orders.filter((o) => o.stage !== 'delivered').length;
    const photoCount = orders.filter((o) => o.type === 'photo').length;
    const outOfStock = products.filter((p) => p.inStock === false).length;
    const revenue = orders.reduce((sum, o) => sum + o.total, 0);
    return { active, photoCount, outOfStock, revenue };
  }, [orders, products]);

  const handleUnlockPasscode = (e: React.FormEvent) => {
    e.preventDefault();
    if (passcodeInput.trim() === configuredPasscode) {
      setPasscodeUnlocked(true);
      setAuthError('');
      setPasscodeInput('');
      try {
        sessionStorage.setItem(ADMIN_SESSION_KEY, 'true');
      } catch {
        // ignore
      }
    } else {
      setAuthError(
        lang === 'hi' ? 'गलत एडमिन पासकोड। कृपया दोबारा प्रयास करें।' : 'Incorrect admin passcode.'
      );
    }
  };

  const handleLockAdmin = () => {
    setPasscodeUnlocked(false);
    try {
      sessionStorage.removeItem(ADMIN_SESSION_KEY);
    } catch {
      // ignore
    }
  };

  const handleRefreshOrders = async () => {
    setIsRefreshing(true);
    try {
      await refreshOrdersFromSupabase();
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleSavePhotoBill = async (orderId: string, currentSubtotal: number) => {
    const raw = billDrafts[orderId] ?? String(currentSubtotal || '');
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < 0) return;
    await setPhotoOrderBill(orderId, parsed);
  };

  const openAddProduct = () => {
    setFormState(EMPTY_FORM);
    setFormError('');
    setIsFormOpen(true);
  };

  const openEditProduct = (p: Product) => {
    setFormState(productToForm(p));
    setFormError('');
    setIsFormOpen(true);
  };

  const handleSaveProductForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const priceNum = Number(formState.price);
    const mrpNum = Number(formState.mrp || formState.price);

    if (!formState.nameEn.trim() || !formState.unitEn.trim()) {
      setFormError(
        lang === 'hi'
          ? 'कृपया प्रोडक्ट का नाम और यूनिट भरें।'
          : 'Please enter product name and unit.'
      );
      return;
    }
    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      setFormError(lang === 'hi' ? 'सही दाम (₹) दर्ज करें।' : 'Please enter a valid price in ₹.');
      return;
    }

    setFormError('');
    setIsSavingProduct(true);
    try {
      const slug = formState.nameEn
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 24);
      const id =
        formState.id ||
        `${formState.category[0]}-${slug || 'item'}-${Math.floor(100 + Math.random() * 900)}`;

      const productPayload: Product = {
        id,
        category: formState.category,
        name: {
          en: formState.nameEn.trim(),
          hi: formState.nameHi.trim() || formState.nameEn.trim(),
        },
        unit: {
          en: formState.unitEn.trim(),
          hi: formState.unitHi.trim() || formState.unitEn.trim(),
        },
        price: Math.round(priceNum),
        mrp: Math.max(Math.round(priceNum), Math.round(mrpNum)),
        emoji: formState.emoji.trim() || '🛒',
        bgTint: CATEGORY_TINTS[formState.category],
        isBestseller: formState.isBestseller,
        isUrgent: formState.isUrgent,
        rxRequired: formState.rxRequired,
        inStock: formState.inStock,
        searchKeywords: [
          formState.nameEn.trim().toLowerCase(),
          formState.nameHi.trim().toLowerCase(),
          formState.category,
        ].filter(Boolean),
      };

      await saveProduct(productPayload);
      setIsFormOpen(false);
      setFormState(EMPTY_FORM);
    } finally {
      setIsSavingProduct(false);
    }
  };

  // ==================== PROTECTED ACCESS GATE UI ====================
  if (!isAuthorized) {
    return (
      <div className="px-4 pt-6 pb-28">
        <div className="bg-white rounded-3xl border border-slate-200 shadow-lg overflow-hidden">
          <div className="bg-slate-900 text-white p-5">
            <Link
              to="/"
              className="inline-flex items-center gap-1 text-xs font-bold text-slate-300 hover:text-white mb-3"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{lang === 'hi' ? 'होम पर वापस जाएँ' : 'Back to Home'}</span>
            </Link>
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center mb-3">
              <Lock className="w-6 h-6" />
            </div>
            <h1 className="text-lg font-extrabold">
              {lang === 'hi' ? 'प्रोटेक्टेड एडमिन पैनल' : 'Protected Admin Console'}
            </h1>
            <p className="text-xs text-slate-300 mt-1 leading-relaxed">
              {lang === 'hi'
                ? 'ऑर्डर मैनेज करने और प्रोडक्ट जोड़ने के लिए एडमिन साइन इन या पासकोड दर्ज करें।'
                : 'Sign in with an authorized Supabase Admin account or enter your Admin Passcode.'}
            </p>
          </div>

          <div className="p-5 space-y-4">
            {/* Option 1: Supabase Auth Sign In */}
            <button
              type="button"
              onClick={openAccountVerification}
              className="w-full py-3 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm inline-flex items-center justify-center gap-2 shadow-md transition"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>
                {lang === 'hi' ? 'Supabase Auth से साइन इन करें' : 'Sign In with Supabase Auth'}
              </span>
            </button>

            <div className="relative flex items-center justify-center">
              <div className="border-t border-slate-200 w-full" />
              <span className="bg-white px-3 text-[10px] font-extrabold text-slate-400 uppercase">
                {lang === 'hi' ? 'या पासकोड से खोलें' : 'OR PASSCODE'}
              </span>
              <div className="border-t border-slate-200 w-full" />
            </div>

            {/* Option 2: Admin Passcode */}
            <form onSubmit={handleUnlockPasscode} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  {lang === 'hi' ? 'एडमिन पासकोड' : 'Admin Passcode'}
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    inputMode="numeric"
                    value={passcodeInput}
                    onChange={(e) => {
                      setPasscodeInput(e.target.value);
                      setAuthError('');
                    }}
                    placeholder="••••"
                    className="w-full pl-10 pr-3 py-3 rounded-xl border border-slate-200 text-sm font-extrabold tracking-widest focus:outline-none focus:border-emerald-500"
                  />
                </div>
                {!hasCustomPasscode && (
                  <p className="text-[11px] text-slate-400 mt-1">
                    {lang === 'hi'
                      ? 'डेमो पासकोड: 1234 (.env.local में VITE_ADMIN_PASSCODE से बदलें)'
                      : 'Local demo passcode: 1234 (set VITE_ADMIN_PASSCODE in .env.local)'}
                  </p>
                )}
              </div>

              {authError && (
                <p className="text-xs font-bold text-rose-600 bg-rose-50 border border-rose-200 px-3 py-2 rounded-xl">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                className="w-full py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-sm transition"
              >
                {lang === 'hi' ? 'एडमिन पैनल अनलॉक करें' : 'Unlock Admin Console'}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // ==================== AUTHORIZED ADMIN CONSOLE ====================
  return (
    <div className="px-3.5 pt-3 pb-28 space-y-4">
      {/* Header Banner */}
      <div className="rounded-3xl bg-slate-900 text-white p-4 space-y-3 shadow-md">
        <div className="flex items-center justify-between gap-2">
          <Link
            to="/account"
            className="inline-flex items-center gap-1 text-xs font-bold text-slate-300 hover:text-white transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{lang === 'hi' ? 'अकाउंट' : 'Account'}</span>
          </Link>

          <div className="flex items-center gap-1.5">
            <span
              className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                catalogSource === 'supabase'
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-white/10 text-slate-300'
              }`}
            >
              {catalogSource === 'supabase' ? 'SUPABASE LIVE' : 'LOCAL MODE'}
            </span>
            {passcodeUnlocked && !isAuthUserAdmin && (
              <button
                type="button"
                onClick={handleLockAdmin}
                className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 hover:bg-rose-500/30 inline-flex items-center gap-1"
              >
                <Lock className="w-2.5 h-2.5" />
                <span>{lang === 'hi' ? 'लॉक' : 'Lock'}</span>
              </button>
            )}
          </div>
        </div>

        <div>
          <div className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-400">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{lang === 'hi' ? 'प्रोटेक्टेड एडमिन पैनल' : 'PROTECTED ADMIN CONSOLE'}</span>
          </div>
          <h1 className="text-lg font-extrabold mt-0.5">
            {lang === 'hi' ? 'ऑर्डर और प्रोडक्ट कंट्रोल' : 'Orders & Products Control'}
          </h1>
        </div>

        {/* KPI Strip */}
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-2xl bg-white/10 p-2.5">
            <p className="text-[10px] font-bold text-slate-300">
              {lang === 'hi' ? 'सक्रिय ऑर्डर' : 'Active Orders'}
            </p>
            <p className="text-base font-extrabold text-amber-300">
              {stats.active}{' '}
              <span className="text-[10px] text-slate-300 font-semibold">
                ({stats.photoCount} 📸)
              </span>
            </p>
          </div>
          <div className="rounded-2xl bg-white/10 p-2.5">
            <p className="text-[10px] font-bold text-slate-300">
              {lang === 'hi' ? 'प्रोडक्ट्स' : 'Products'}
            </p>
            <p className="text-base font-extrabold text-emerald-300">
              {products.length}{' '}
              {stats.outOfStock > 0 && (
                <span className="text-[10px] text-rose-300 font-semibold">
                  ({stats.outOfStock} out)
                </span>
              )}
            </p>
          </div>
          <div className="rounded-2xl bg-white/10 p-2.5">
            <p className="text-[10px] font-bold text-slate-300">
              {lang === 'hi' ? 'कुल बिक्री' : 'Revenue'}
            </p>
            <p className="text-base font-extrabold text-white">₹{stats.revenue}</p>
          </div>
        </div>

        {/* 2 Primary Tabs: 1) Orders  2) Products */}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={() => setActiveTab('orders')}
            className={`py-2.5 px-3 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition ${
              activeTab === 'orders'
                ? 'bg-emerald-500 text-slate-950 shadow-sm'
                : 'bg-white/10 text-white hover:bg-white/15'
            }`}
          >
            <ClipboardList className="w-4 h-4" />
            <span>
              {lang === 'hi' ? '1. ऑर्डर' : '1. Orders'} ({orders.length})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('products')}
            className={`py-2.5 px-3 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition ${
              activeTab === 'products'
                ? 'bg-emerald-500 text-slate-950 shadow-sm'
                : 'bg-white/10 text-white hover:bg-white/15'
            }`}
          >
            <ShoppingBag className="w-4 h-4" />
            <span>
              {lang === 'hi' ? '2. प्रोडक्ट्स' : '2. Products'} ({products.length})
            </span>
          </button>
        </div>
      </div>

      {/* ==================== TAB 1: ORDERS ==================== */}
      {activeTab === 'orders' && (
        <div className="space-y-3">
          {/* Filters + Refresh */}
          <div className="bg-white rounded-2xl border border-slate-200 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex gap-1.5">
                {(
                  [
                    { id: 'all', label: lang === 'hi' ? 'सभी' : 'All' },
                    { id: 'cart', label: lang === 'hi' ? '🛒 कार्ट' : '🛒 Normal' },
                    { id: 'photo', label: lang === 'hi' ? '📸 पर्ची' : '📸 Photo' },
                  ] as const
                ).map((tOpt) => (
                  <button
                    key={tOpt.id}
                    type="button"
                    onClick={() => setOrderTypeFilter(tOpt.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition ${
                      orderTypeFilter === tOpt.id
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {tOpt.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={isRefreshing}
                onClick={() => void handleRefreshOrders()}
                className="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-[11px] font-bold text-slate-700 inline-flex items-center gap-1"
              >
                <RefreshCw className={`w-3 h-3 ${isRefreshing ? 'animate-spin' : ''}`} />
                <span>{lang === 'hi' ? 'रिफ्रेश' : 'Sync'}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={villageFilter}
                onChange={(e) => setVillageFilter(e.target.value)}
                aria-label="Filter orders by village"
                className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-emerald-500"
              >
                <option value="all">
                  {lang === 'hi' ? 'सभी 13 गाँव' : 'All 13 Service Areas'}
                </option>
                {locations.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name[lang]}
                  </option>
                ))}
              </select>

              <select
                value={stageFilter}
                onChange={(e) => setStageFilter(e.target.value as OrderStage | 'all')}
                aria-label="Filter orders by stage"
                className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-emerald-500"
              >
                <option value="all">{lang === 'hi' ? 'सभी स्टेटस' : 'All Stages'}</option>
                {STAGE_OPTIONS.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.label[lang]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filteredOrders.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
              <Package className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-xs font-bold text-slate-600">
                {lang === 'hi'
                  ? 'अभी कोई ऑर्डर नहीं है। होम या पर्ची ऑर्डर से नया ऑर्डर करें!'
                  : 'No orders found for this filter yet.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredOrders.map((order) => {
                const stageMeta =
                  STAGE_OPTIONS.find((s) => s.id === order.stage) ?? STAGE_OPTIONS[0];
                const photoSrc =
                  order.photoOrder?.publicImageUrl || order.photoOrder?.imageDataUrl || '';
                const billInputValue =
                  billDrafts[order.id] !== undefined
                    ? billDrafts[order.id]
                    : order.subtotal > 0
                    ? String(order.subtotal)
                    : '';

                return (
                  <div
                    key={order.id}
                    className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-3 shadow-2xs"
                  >
                    {/* Top Row */}
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-extrabold text-slate-900">{order.id}</span>
                          <span
                            className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${stageMeta.badgeCls}`}
                          >
                            {stageMeta.label[lang]}
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 uppercase">
                            {order.type === 'photo' ? '📸 Photo' : '🛒 Cart'} • {order.paymentMode}
                          </span>
                          <span
                            className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full uppercase ${
                              order.paymentStatus === 'paid'
                                ? 'bg-emerald-100 text-emerald-800'
                                : order.paymentStatus === 'upi_initiated'
                                ? 'bg-indigo-100 text-indigo-800'
                                : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            {order.paymentStatus === 'paid'
                              ? 'PAID ✓'
                              : order.paymentStatus.replace('_', ' ')}
                          </span>
                        </div>
                        <p className="text-[11px] font-semibold text-slate-500 mt-1 flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-emerald-600" />
                          {order.villageName[lang]} • {order.createdAt}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-extrabold text-slate-900">
                          {order.total > 0 ? `₹${order.total}` : '₹ Pending'}
                        </p>
                        {order.deliveryFee > 0 && order.total > 0 && (
                          <p className="text-[10px] text-slate-400">
                            incl. ₹{order.deliveryFee} del
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Customer Details */}
                    <div className="bg-slate-50 rounded-xl p-2.5 text-[11px] space-y-1">
                      <p className="font-bold text-slate-800">
                        {order.customerName} •{' '}
                        <a
                          href={`tel:${order.customerPhone}`}
                          className="text-emerald-700 hover:underline inline-flex items-center gap-0.5"
                        >
                          <Phone className="w-2.5 h-2.5" />
                          {order.customerPhone}
                        </a>
                      </p>
                      <p className="text-slate-600">{order.landmark}</p>
                    </div>

                    {/* Photo Order: Parchi Preview + Final Bill Amount Editor */}
                    {order.type === 'photo' && order.photoOrder ? (
                      <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-3 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-amber-950">
                            📸 {order.photoOrder.storeName[lang]}
                          </span>
                          {order.photoOrder.publicImageUrl && (
                            <a
                              href={order.photoOrder.publicImageUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[11px] font-bold text-emerald-700 hover:underline inline-flex items-center gap-1"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>{lang === 'hi' ? 'खोलें' : 'Open URL'}</span>
                            </a>
                          )}
                        </div>

                        {photoSrc && (
                          <button
                            type="button"
                            onClick={() =>
                              setLightboxImage({
                                src: photoSrc,
                                title: `${order.id} — ${order.photoOrder?.fileName ?? 'Parchi'}`,
                              })
                            }
                            className="relative w-full rounded-xl overflow-hidden border border-amber-200 bg-white group"
                          >
                            <img
                              src={photoSrc}
                              alt="Uploaded parchi"
                              className="w-full max-h-40 object-contain"
                            />
                            <span className="absolute bottom-2 right-2 bg-slate-900/80 text-white text-[10px] font-bold px-2 py-1 rounded-lg inline-flex items-center gap-1">
                              <Eye className="w-3 h-3" />
                              {lang === 'hi' ? 'बड़ा देखें' : 'Preview Full'}
                            </span>
                          </button>
                        )}

                        {order.photoOrder.note && (
                          <p className="text-[11px] text-slate-700 bg-white rounded-lg px-2.5 py-1.5 border border-amber-200/70">
                            💬 {order.photoOrder.note}
                          </p>
                        )}

                        {/* Set Final Bill Amount for Photo Order */}
                        <div className="pt-1">
                          <label className="block text-[11px] font-extrabold text-slate-700 mb-1">
                            {lang === 'hi'
                              ? `सामान का अंतिम बिल (₹) + ₹${order.deliveryFee} डिलीवरी:`
                              : `Set Final Items Bill (₹) + ₹${order.deliveryFee} delivery:`}
                          </label>
                          <div className="flex items-center gap-2">
                            <div className="relative flex-1">
                              <IndianRupee className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                              <input
                                type="number"
                                min={0}
                                value={billInputValue}
                                onChange={(e) =>
                                  setBillDrafts((prev) => ({
                                    ...prev,
                                    [order.id]: e.target.value,
                                  }))
                                }
                                placeholder="e.g., 320"
                                className="w-full pl-8 pr-2.5 py-2 rounded-xl border border-amber-300 bg-white text-xs font-extrabold text-slate-900 focus:outline-none focus:border-emerald-500"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleSavePhotoBill(order.id, order.subtotal)}
                              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1 shadow-xs transition shrink-0"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>{lang === 'hi' ? 'बिल सेव करें' : 'Save Bill'}</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      /* Normal Cart Order Items */
                      <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 space-y-1 text-[11px]">
                        {order.items.map((item) => (
                          <div
                            key={`${order.id}-${item.productId}`}
                            className="flex justify-between gap-2 text-slate-700"
                          >
                            <span className="truncate">
                              {item.name[lang]} × {item.quantity}{' '}
                              <span className="text-slate-400">({item.storeName[lang]})</span>
                            </span>
                            <span className="font-bold shrink-0">
                              ₹{item.price * item.quantity}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Live Order Status Selector + Open Live Tracker */}
                    <div className="flex items-center gap-2 pt-1">
                      <select
                        value={order.stage}
                        onChange={(e) =>
                          void updateOrderStage(order.id, e.target.value as OrderStage)
                        }
                        aria-label={`Update status for ${order.id}`}
                        className="flex-1 rounded-xl border-2 border-emerald-500 bg-emerald-50/40 px-2.5 py-2 text-xs font-extrabold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      >
                        {STAGE_OPTIONS.map((st) => (
                          <option key={st.id} value={st.id}>
                            {st.label[lang]}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() =>
                          void updateOrderPaymentStatus(
                            order.id,
                            order.paymentStatus === 'paid'
                              ? order.paymentMode === 'cod'
                                ? 'cod_pending'
                                : 'pending'
                              : 'paid'
                          )
                        }
                        className={`px-2.5 py-2 rounded-xl text-xs font-extrabold transition shrink-0 ${
                          order.paymentStatus === 'paid'
                            ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                            : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                        }`}
                      >
                        {order.paymentStatus === 'paid' ? 'Paid ✓' : 'Mark Paid'}
                      </button>

                      <button
                        type="button"
                        onClick={() => setActiveTrackerOrderId(order.id)}
                        className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold inline-flex items-center gap-1 transition shrink-0"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>{lang === 'hi' ? 'ट्रैकर' : 'Tracker'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 2: PRODUCTS (CRUD + STOCK TOGGLE) ==================== */}
      {activeTab === 'products' && (
        <div className="space-y-3">
          {/* Search, Category Filter & Add Button */}
          <div className="bg-white rounded-2xl border border-slate-200 p-3 space-y-2.5">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={prodSearch}
                  onChange={(e) => setProdSearch(e.target.value)}
                  placeholder={lang === 'hi' ? 'प्रोडक्ट खोजें...' : 'Search products...'}
                  className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold focus:bg-white focus:outline-none focus:border-emerald-500"
                />
              </div>
              <button
                type="button"
                onClick={openAddProduct}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1 shadow-xs shrink-0 transition"
              >
                <Plus className="w-4 h-4" />
                <span>{lang === 'hi' ? 'नया जोड़ें' : 'Add Product'}</span>
              </button>
            </div>

            <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => setProdCatFilter('all')}
                className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold shrink-0 ${
                  prodCatFilter === 'all'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {lang === 'hi' ? 'सभी' : 'All'} ({products.length})
              </button>
              {CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setProdCatFilter(c.id)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold shrink-0 ${
                    prodCatFilter === c.id
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {c.emoji} {c.shortName[lang]}
                </button>
              ))}
            </div>
          </div>

          {/* Add / Edit Product Form */}
          {isFormOpen && (
            <form
              onSubmit={(e) => void handleSaveProductForm(e)}
              className="bg-white rounded-2xl border-2 border-emerald-500 p-4 space-y-3 shadow-md"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-extrabold text-slate-900 inline-flex items-center gap-1.5">
                  <Edit3 className="w-4 h-4 text-emerald-600" />
                  <span>
                    {formState.id
                      ? lang === 'hi'
                        ? 'प्रोडक्ट एडिट करें'
                        : 'Edit Product'
                      : lang === 'hi'
                      ? 'नया प्रोडक्ट जोड़ें'
                      : 'Add New Product'}
                  </span>
                </h2>
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Name (English) *
                  </label>
                  <input
                    type="text"
                    required
                    value={formState.nameEn}
                    onChange={(e) => setFormState((s) => ({ ...s, nameEn: e.target.value }))}
                    placeholder="e.g., Amul Butter"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    नाम (हिंदी)
                  </label>
                  <input
                    type="text"
                    value={formState.nameHi}
                    onChange={(e) => setFormState((s) => ({ ...s, nameHi: e.target.value }))}
                    placeholder="अमूल मक्खन"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Unit (English) *
                  </label>
                  <input
                    type="text"
                    required
                    value={formState.unitEn}
                    onChange={(e) => setFormState((s) => ({ ...s, unitEn: e.target.value }))}
                    placeholder="100 g Pack"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    यूनिट (हिंदी)
                  </label>
                  <input
                    type="text"
                    value={formState.unitHi}
                    onChange={(e) => setFormState((s) => ({ ...s, unitHi: e.target.value }))}
                    placeholder="100 ग्राम पैक"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Category</label>
                  <select
                    value={formState.category}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, category: e.target.value as CategoryId }))
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-xs font-bold focus:outline-none focus:border-emerald-500"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.shortName.en}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Price (₹) *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={formState.price}
                    onChange={(e) => setFormState((s) => ({ ...s, price: e.target.value }))}
                    placeholder="56"
                    className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs font-extrabold focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">MRP (₹)</label>
                  <input
                    type="number"
                    min={1}
                    value={formState.mrp}
                    onChange={(e) => setFormState((s) => ({ ...s, mrp: e.target.value }))}
                    placeholder="60"
                    className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs font-semibold focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {/* Emoji Picker */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Icon / Emoji
                </label>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <input
                    type="text"
                    value={formState.emoji}
                    onChange={(e) => setFormState((s) => ({ ...s, emoji: e.target.value }))}
                    className="w-11 text-center rounded-xl border border-slate-200 py-1.5 text-base"
                  />
                  {QUICK_EMOJIS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => setFormState((s) => ({ ...s, emoji: em }))}
                      className={`w-8 h-8 rounded-lg text-base flex items-center justify-center border ${
                        formState.emoji === em
                          ? 'border-emerald-600 bg-emerald-50'
                          : 'border-slate-200 bg-slate-50'
                      }`}
                    >
                      {em}
                    </button>
                  ))}
                </div>
              </div>

              {/* Checkboxes */}
              <div className="flex flex-wrap gap-3 text-xs font-bold text-slate-700 pt-1">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formState.inStock}
                    onChange={(e) => setFormState((s) => ({ ...s, inStock: e.target.checked }))}
                    className="accent-emerald-600 w-4 h-4"
                  />
                  In Stock
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formState.isBestseller}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, isBestseller: e.target.checked }))
                    }
                    className="accent-emerald-600 w-4 h-4"
                  />
                  Bestseller
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formState.rxRequired}
                    onChange={(e) => setFormState((s) => ({ ...s, rxRequired: e.target.checked }))}
                    className="accent-purple-600 w-4 h-4"
                  />
                  Rx Required
                </label>
              </div>

              {formError && (
                <p className="text-xs font-bold text-rose-600 bg-rose-50 px-3 py-2 rounded-xl">
                  {formError}
                </p>
              )}

              <div className="flex gap-2 pt-1">
                <button
                  type="submit"
                  disabled={isSavingProduct}
                  className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-extrabold transition"
                >
                  {isSavingProduct
                    ? lang === 'hi'
                      ? 'सेव हो रहा है...'
                      : 'Saving...'
                    : formState.id
                    ? lang === 'hi'
                      ? 'बदलाव सेव करें'
                      : 'Update Product'
                    : lang === 'hi'
                    ? 'प्रोडक्ट जोड़ें'
                    : 'Save Product'}
                </button>
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 text-xs font-bold"
                >
                  {lang === 'hi' ? 'रद्द करें' : 'Cancel'}
                </button>
              </div>
            </form>
          )}

          {/* Product Rows */}
          <div className="space-y-2">
            {filteredProducts.map((product) => {
              const inStock = product.inStock !== false;
              return (
                <div
                  key={product.id}
                  className={`bg-white rounded-2xl border p-3 flex items-center justify-between gap-2.5 transition ${
                    inStock ? 'border-slate-200' : 'border-rose-200 bg-rose-50/30 opacity-85'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl ${product.bgTint} flex items-center justify-center text-xl shrink-0`}
                    >
                      {product.emoji}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-slate-900 truncate">
                        {product.name[lang]}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        ₹{product.price}{' '}
                        {product.mrp > product.price && (
                          <span className="line-through text-slate-400">₹{product.mrp}</span>
                        )}{' '}
                        • {product.unit[lang]}
                      </p>
                      <span
                        className={`inline-block mt-0.5 text-[9px] font-extrabold px-1.5 py-0.5 rounded-full ${
                          inStock
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-700'
                        }`}
                      >
                        {inStock
                          ? lang === 'hi'
                            ? 'स्टॉक में'
                            : 'IN STOCK'
                          : lang === 'hi'
                          ? 'स्टॉक खत्म'
                          : 'OUT OF STOCK'}
                      </span>
                    </div>
                  </div>

                  {/* Controls: Stock Switch + Edit + Delete */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={inStock}
                      aria-label={`Toggle stock for ${product.name.en}`}
                      onClick={() => void toggleProductStock(product.id)}
                      className={`w-10 h-6 rounded-full transition relative ${
                        inStock ? 'bg-emerald-600' : 'bg-slate-300'
                      }`}
                    >
                      <span
                        className={`block w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                          inStock ? 'translate-x-5' : 'translate-x-1'
                        }`}
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditProduct(product)}
                      aria-label={`Edit ${product.name.en}`}
                      className="w-8 h-8 rounded-xl border border-slate-200 hover:border-emerald-400 hover:bg-emerald-50 text-slate-700 flex items-center justify-center transition"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>

                    {confirmDeleteId === product.id ? (
                      <button
                        type="button"
                        onClick={() => {
                          void deleteProduct(product.id);
                          setConfirmDeleteId(null);
                        }}
                        className="px-2 py-1.5 rounded-xl bg-rose-600 text-white text-[10px] font-extrabold"
                      >
                        {lang === 'hi' ? 'हटाएँ?' : 'Confirm'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(product.id)}
                        aria-label={`Delete ${product.name.en}`}
                        className="w-8 h-8 rounded-xl border border-slate-200 hover:border-rose-400 hover:bg-rose-50 text-rose-600 flex items-center justify-center transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Full-Size Parchi Lightbox Modal */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="w-full max-w-[440px] bg-white rounded-3xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-slate-900 text-white px-4 py-3 flex items-center justify-between gap-2">
              <p className="text-xs font-extrabold truncate">{lightboxImage.title}</p>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                className="w-7 h-7 rounded-full bg-white/15 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 bg-slate-50">
              <img
                src={lightboxImage.src}
                alt={lightboxImage.title}
                className="w-full max-h-[70vh] object-contain rounded-xl"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

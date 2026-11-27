import React, { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Bike,
  Camera,
  ClipboardList,
  Coffee,
  Eye,
  KeyRound,
  Loader2,
  Lock,
  MapPin,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Star,
  Store as StoreIcon,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CAFE_MENU_CATEGORIES } from '../data/cafeCatalog';
import { uploadMenuImage } from '../lib/supabaseService';
import { isSupabaseConfigured } from '../lib/supabase';
import { OrderStatus, Product, Store } from '../types';
import { NewOrderAlertModal } from '../components/NewOrderAlertModal';
import { playOrderBeepOnce } from '../utils/soundAlert';

const ADMIN_SESSION_KEY = 'asho_admin_unlocked_v1';

const ORDER_STATUSES: { id: OrderStatus; label: string; cls: string }[] = [
  { id: 'pending', label: 'Pending', cls: 'bg-amber-100 text-amber-800' },
  { id: 'accepted', label: 'Accepted', cls: 'bg-sky-100 text-sky-800' },
  { id: 'preparing', label: 'Preparing', cls: 'bg-orange-100 text-orange-800' },
  { id: 'out_for_delivery', label: 'Out for Delivery', cls: 'bg-indigo-100 text-indigo-800' },
  { id: 'delivered', label: 'Delivered', cls: 'bg-emerald-100 text-emerald-800' },
  { id: 'cancelled', label: 'Cancelled', cls: 'bg-rose-100 text-rose-700' },
];

export const AdminScreen: React.FC = () => {
  const {
    locations,
    stores,
    activeCafeStore,
    products,
    orders,
    deliveryPartners,
    customers,
    customerRatings,
    latestIncomingOrder,
    dismissIncomingOrder,
    getCustomerByPhone,
    updateOrderStatus,
    assignOrderDeliveryPartner,
    assignOrderStore,
    updateOrderPaymentStatus,
    refreshOrdersFromSupabase,
    setActiveTrackerOrderId,
    toggleStoreOpen,
    saveStore,
    saveProduct,
    deleteProduct,
    toggleProductStock,
    saveDeliveryPartner,
    deleteDeliveryPartner,
    toggleCustomerDefaulter,
    catalogSource,
    authUser,
    openAccountVerification,
    showToast,
  } = useApp();

  // ---------------- ADMIN LOGIN GATE ----------------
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

  // ---------------- TABS & FILTERS ----------------
  const [tab, setTab] = useState<'orders' | 'stores' | 'delivery' | 'defaulters'>('orders');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [villageFilter, setVillageFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'all'>('all');
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Store Form State
  const [storeFormOpen, setStoreFormOpen] = useState(false);
  const [storeDraft, setStoreDraft] = useState({
    id: '',
    name: '',
    ownerName: '',
    ownerEmail: '',
    passcode: '1234',
    phone: '',
    address: '',
    isOpen: true,
  });

  // Menu Item Form State (in Stores tab)
  const menuFileRef = useRef<HTMLInputElement>(null);
  const [menuFormOpen, setMenuFormOpen] = useState(false);
  const [menuDraft, setMenuDraft] = useState({
    id: '',
    storeId: activeCafeStore.id,
    name: '',
    price: '',
    category: 'Snacks',
    unit: '1 Serving',
    inStock: true,
    existingImageUrl: '',
  });
  const [menuFile, setMenuFile] = useState<File | null>(null);
  const [menuPreview, setMenuPreview] = useState('');
  const [isSavingMenu, setIsSavingMenu] = useState(false);

  // Delivery Boy Form State
  const [dpForm, setDpForm] = useState({ name: '', phone: '', passcode: '1234' });
  const [dpError, setDpError] = useState('');

  // Manual Defaulter Flag Form
  const [flagPhone, setFlagPhone] = useState('');
  const [flagName, setFlagName] = useState('');
  const [flagReason, setFlagReason] = useState('');

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (villageFilter !== 'all' && o.villageId !== villageFilter) return false;
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      return true;
    });
  }, [orders, villageFilter, statusFilter]);

  const defaultersCount = useMemo(
    () => customers.filter((c) => c.isDefaulter).length,
    [customers]
  );

  const handleUnlock = (e: React.FormEvent) => {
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
      if (soundEnabled) playOrderBeepOnce();
    } else {
      setAuthError('Incorrect admin passcode.');
    }
  };

  const handleLock = () => {
    setPasscodeUnlocked(false);
    try {
      sessionStorage.removeItem(ADMIN_SESSION_KEY);
    } catch {
      // ignore
    }
  };

  const handleSaveStoreForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!storeDraft.name.trim()) return;
    const cleanPhone = storeDraft.phone.replace(/\D/g, '') || '9000000301';
    const slug = storeDraft.name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 20);

    const payload: Store = {
      id: storeDraft.id || `cafe-${slug}-${Math.floor(100 + Math.random() * 900)}`,
      category: 'cafe',
      name: { en: storeDraft.name.trim(), hi: storeDraft.name.trim() },
      ownerName: storeDraft.ownerName.trim() || 'Cafe Owner',
      ownerEmail: storeDraft.ownerEmail.trim() || 'cafe@asho.in',
      passcode: storeDraft.passcode.trim() || '1234',
      address: {
        en: storeDraft.address.trim() || 'Main Market, Awala Kot',
        hi: storeDraft.address.trim() || 'मेन मार्केट, अवला कोट',
      },
      phone: cleanPhone,
      whatsapp: cleanPhone.startsWith('91') ? cleanPhone : `91${cleanPhone}`,
      rating: 4.8,
      reviewsCount: 0,
      etaMins: '15–25 mins',
      distanceByVillage: {},
      isOpen: storeDraft.isOpen,
      verified: true,
    };

    await saveStore(payload);
    setStoreFormOpen(false);
  };

  const handleSaveMenuForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const priceNum = Number(menuDraft.price);
    if (!menuDraft.name.trim() || !Number.isFinite(priceNum) || priceNum <= 0) return;

    setIsSavingMenu(true);
    try {
      let imageUrl = menuDraft.existingImageUrl || undefined;
      if (menuFile) {
        if (isSupabaseConfigured) {
          const uploaded = await uploadMenuImage(menuFile, menuDraft.storeId || activeCafeStore.id);
          imageUrl = uploaded.publicUrl ?? menuPreview;
        } else {
          imageUrl = menuPreview;
        }
      }

      const slug = menuDraft.name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 20);

      const prod: Product = {
        id: menuDraft.id || `cafe-${slug}-${Math.floor(100 + Math.random() * 900)}`,
        storeId: menuDraft.storeId || activeCafeStore.id,
        category: menuDraft.category,
        name: { en: menuDraft.name.trim(), hi: menuDraft.name.trim() },
        unit: { en: menuDraft.unit.trim() || '1 Serving', hi: menuDraft.unit.trim() || '1 सर्विंग' },
        price: Math.round(priceNum),
        mrp: Math.round(priceNum),
        emoji: '☕',
        imageUrl,
        bgTint: 'bg-amber-50',
        inStock: menuDraft.inStock,
        searchKeywords: [menuDraft.name.trim().toLowerCase(), menuDraft.category.toLowerCase()],
      };

      await saveProduct(prod);
      setMenuFormOpen(false);
      setMenuFile(null);
      setMenuPreview('');
    } finally {
      setIsSavingMenu(false);
    }
  };

  const handleAddDeliveryBoy = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone = dpForm.phone.replace(/\D/g, '').slice(-10);
    if (!dpForm.name.trim() || cleanPhone.length !== 10 || !dpForm.passcode.trim()) {
      setDpError('Enter name, valid 10-digit phone, and passcode.');
      return;
    }
    setDpError('');
    await saveDeliveryPartner({
      name: dpForm.name.trim(),
      phone: cleanPhone,
      passcode: dpForm.passcode.trim(),
      avgRating: 5.0,
      totalRatings: 0,
      isActive: true,
    });
    setDpForm({ name: '', phone: '', passcode: '1234' });
  };

  const handleManualFlagDefaulter = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = flagPhone.replace(/\D/g, '').slice(-10);
    if (clean.length !== 10) {
      showToast('Enter a valid 10-digit phone number.');
      return;
    }
    await toggleCustomerDefaulter(
      clean,
      flagName.trim() || 'Customer',
      true,
      flagReason.trim() || 'Manually flagged by Admin'
    );
    setFlagPhone('');
    setFlagName('');
    setFlagReason('');
  };

  // ==================== PROTECTED ADMIN LOGIN GATE ====================
  if (!isAuthorized) {
    return (
      <div className="px-4 pt-8 pb-16">
        <div className="bg-white rounded-3xl border border-slate-200 shadow-lg overflow-hidden">
          <div className="bg-slate-900 text-white p-5">
            <Link
              to="/"
              className="inline-flex items-center gap-1 text-xs font-bold text-slate-300 hover:text-white mb-3"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Home</span>
            </Link>
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center mb-3">
              <Lock className="w-6 h-6" />
            </div>
            <h1 className="text-lg font-extrabold">Asho Admin Panel</h1>
            <p className="text-xs text-slate-300 mt-1">
              Sign in via Supabase Admin account or enter your Admin Passcode.
            </p>
          </div>

          <div className="p-5 space-y-4">
            <button
              type="button"
              onClick={openAccountVerification}
              className="w-full py-3 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm inline-flex items-center justify-center gap-2 shadow-md"
            >
              <ShieldCheck className="w-4 h-4" />
              Sign In with Supabase Auth
            </button>

            <div className="relative flex items-center justify-center">
              <div className="border-t border-slate-200 w-full" />
              <span className="bg-white px-3 text-[10px] font-extrabold text-slate-400 uppercase">
                OR PASSCODE
              </span>
              <div className="border-t border-slate-200 w-full" />
            </div>

            <form onSubmit={handleUnlock} className="space-y-3">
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
                  placeholder="Admin Passcode"
                  className="w-full pl-10 pr-3 py-3 rounded-xl border border-slate-200 text-sm font-extrabold tracking-widest focus:outline-none focus:border-emerald-500"
                />
              </div>
              {!hasCustomPasscode && (
                <p className="text-[11px] text-slate-400">
                  Demo passcode: <span className="font-mono font-bold">1234</span> (configure
                  VITE_ADMIN_PASSCODE in .env)
                </p>
              )}
              {authError && (
                <p className="text-xs font-bold text-rose-600 bg-rose-50 px-3 py-2 rounded-xl">
                  {authError}
                </p>
              )}
              <button
                type="submit"
                className="w-full py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-sm"
              >
                Unlock Admin Panel
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  const popupIsDefaulter = latestIncomingOrder
    ? Boolean(getCustomerByPhone(latestIncomingOrder.customerPhone)?.isDefaulter)
    : false;

  // ==================== ADMIN CONSOLE ====================
  return (
    <div className="pb-12">
      <header className="sticky top-0 z-30 bg-slate-900 text-white px-4 py-3.5 shadow-md space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5">
              <Link to="/" className="text-xs font-bold text-slate-400 hover:text-white">
                ← App
              </Link>
              <span className="text-slate-600">•</span>
              <span
                className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded-full ${
                  catalogSource === 'supabase'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-white/10 text-slate-300'
                }`}
              >
                {catalogSource === 'supabase' ? 'SUPABASE LIVE' : 'LOCAL'}
              </span>
            </div>
            <h1 className="text-base font-extrabold mt-0.5">Asho Admin Oversight</h1>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                const next = !soundEnabled;
                setSoundEnabled(next);
                if (next) playOrderBeepOnce();
              }}
              className={`px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold inline-flex items-center gap-1 ${
                soundEnabled ? 'bg-white/15 text-emerald-300' : 'bg-white/10 text-slate-400'
              }`}
            >
              {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            </button>

            {passcodeUnlocked && !isAuthUserAdmin && (
              <button
                type="button"
                onClick={handleLock}
                className="px-2.5 py-1.5 rounded-xl bg-rose-500/20 text-rose-300 text-[11px] font-extrabold inline-flex items-center gap-1"
              >
                <Lock className="w-3 h-3" />
                Lock
              </button>
            )}
          </div>
        </div>

        {/* 4 Admin Tabs */}
        <div className="grid grid-cols-4 gap-1.5">
          {(
            [
              { id: 'orders', label: 'Orders', icon: ClipboardList, count: orders.length },
              { id: 'stores', label: 'Cafe', icon: Coffee, count: stores.length },
              { id: 'delivery', label: 'Riders', icon: Bike, count: deliveryPartners.length },
              { id: 'defaulters', label: 'Flags', icon: ShieldAlert, count: defaultersCount },
            ] as const
          ).map((tItem) => {
            const Icon = tItem.icon;
            const active = tab === tItem.id;
            return (
              <button
                key={tItem.id}
                type="button"
                onClick={() => setTab(tItem.id)}
                className={`py-2 px-1.5 rounded-xl text-[11px] font-extrabold flex flex-col items-center gap-0.5 transition ${
                  active ? 'bg-emerald-500 text-slate-950' : 'bg-white/10 text-white hover:bg-white/15'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>
                  {tItem.label} ({tItem.count})
                </span>
              </button>
            );
          })}
        </div>
      </header>

      <div className="p-3.5 space-y-3">
        {/* ==================== TAB 1: ORDERS ==================== */}
        {tab === 'orders' && (
          <div className="space-y-3">
            <div className="bg-white rounded-2xl border border-slate-200 p-3 flex items-center gap-2">
              <select
                value={villageFilter}
                onChange={(e) => setVillageFilter(e.target.value)}
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-xs font-bold"
              >
                <option value="all">All 13 Areas</option>
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name.en}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as OrderStatus | 'all')}
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-xs font-bold"
              >
                <option value="all">All Statuses</option>
                {ORDER_STATUSES.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={async () => {
                  setIsRefreshing(true);
                  await refreshOrdersFromSupabase();
                  setIsRefreshing(false);
                }}
                className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50"
                aria-label="Sync orders"
              >
                <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {filteredOrders.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs font-bold text-slate-500">
                No orders yet.
              </div>
            ) : (
              filteredOrders.map((order) => {
                const stMeta =
                  ORDER_STATUSES.find((s) => s.id === order.status) ?? ORDER_STATUSES[0];
                const isDefaulter = Boolean(getCustomerByPhone(order.customerPhone)?.isDefaulter);

                return (
                  <div
                    key={order.id}
                    className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-2.5 shadow-2xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-extrabold text-slate-900">{order.id}</span>
                          <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${stMeta.cls}`}>
                            {stMeta.label}
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 uppercase">
                            {order.paymentMode} • {order.paymentStatus.replace('_', ' ')}
                          </span>
                          {isDefaulter && (
                            <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-rose-600 text-white">
                              DEFAULTER
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-emerald-600" />
                          {order.villageName.en} • {order.createdAt}
                        </p>
                      </div>
                      <span className="text-sm font-extrabold text-slate-900">₹{order.total}</span>
                    </div>

                    <div className="bg-slate-50 rounded-xl p-2.5 text-[11px] space-y-1">
                      <p className="font-bold text-slate-800">
                        {order.customerName} •{' '}
                        <a href={`tel:${order.customerPhone}`} className="text-emerald-700 underline">
                          {order.customerPhone}
                        </a>
                      </p>
                      <p className="text-slate-600">{order.landmark}</p>
                      <p className="text-slate-700 font-medium">
                        {order.items.map((i) => `${i.name.en} ×${i.quantity}`).join(', ')}
                      </p>
                    </div>

                    {/* Assign Store & Delivery Boy */}
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={order.storeId}
                        onChange={(e) => void assignOrderStore(order.id, e.target.value)}
                        aria-label="Assign store"
                        className="rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-[11px] font-bold"
                      >
                        {stores.map((s) => (
                          <option key={s.id} value={s.id}>
                            🏪 {s.name.en}
                          </option>
                        ))}
                      </select>

                      <select
                        value={order.deliveryPartnerId || ''}
                        onChange={(e) =>
                          void assignOrderDeliveryPartner(order.id, e.target.value || null)
                        }
                        aria-label="Assign delivery partner"
                        className="rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-[11px] font-bold"
                      >
                        <option value="">🛵 Assign Rider</option>
                        {deliveryPartners.map((dp) => (
                          <option key={dp.id} value={dp.id}>
                            {dp.name} (★{dp.avgRating.toFixed(1)})
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Status Dropdown + Paid Toggle + Tracker */}
                    <div className="flex items-center gap-1.5">
                      <select
                        value={order.status}
                        onChange={(e) =>
                          void updateOrderStatus(order.id, e.target.value as OrderStatus)
                        }
                        className="flex-1 rounded-xl border-2 border-emerald-500 bg-emerald-50/40 px-2 py-2 text-xs font-extrabold"
                      >
                        {ORDER_STATUSES.map((st) => (
                          <option key={st.id} value={st.id}>
                            {st.label}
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
                        className={`px-2.5 py-2 rounded-xl text-[11px] font-extrabold ${
                          order.paymentStatus === 'paid'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-indigo-600 text-white'
                        }`}
                      >
                        {order.paymentStatus === 'paid' ? 'Paid ✓' : 'Mark Paid'}
                      </button>

                      <button
                        type="button"
                        onClick={() => setActiveTrackerOrderId(order.id)}
                        className="p-2 rounded-xl bg-slate-900 text-white"
                        aria-label="Open tracker"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* ==================== TAB 2: CAFE / STORES & MENU ==================== */}
        {tab === 'stores' && (
          <div className="space-y-4">
            {/* Stores Section */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                  <StoreIcon className="w-4 h-4 text-emerald-600" />
                  Cafe Stores ({stores.length})
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setStoreDraft({
                      id: '',
                      name: '',
                      ownerName: '',
                      ownerEmail: '',
                      passcode: '1234',
                      phone: '',
                      address: '',
                      isOpen: true,
                    });
                    setStoreFormOpen(true);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-extrabold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Store
                </button>
              </div>

              {storeFormOpen && (
                <form
                  onSubmit={(e) => void handleSaveStoreForm(e)}
                  className="bg-white rounded-2xl border-2 border-emerald-500 p-4 space-y-2.5"
                >
                  <div className="flex justify-between items-center">
                    <h3 className="text-xs font-extrabold">
                      {storeDraft.id ? 'Edit Store' : 'Add Cafe Store'}
                    </h3>
                    <button type="button" onClick={() => setStoreFormOpen(false)}>
                      <X className="w-4 h-4 text-slate-500" />
                    </button>
                  </div>
                  <input
                    required
                    value={storeDraft.name}
                    onChange={(e) => setStoreDraft((s) => ({ ...s, name: e.target.value }))}
                    placeholder="Store Name *"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      value={storeDraft.ownerEmail}
                      onChange={(e) => setStoreDraft((s) => ({ ...s, ownerEmail: e.target.value }))}
                      placeholder="Owner Email (/shop login)"
                      className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
                    />
                    <input
                      value={storeDraft.passcode}
                      onChange={(e) => setStoreDraft((s) => ({ ...s, passcode: e.target.value }))}
                      placeholder="Passcode (e.g. 1234)"
                      className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      value={storeDraft.phone}
                      onChange={(e) => setStoreDraft((s) => ({ ...s, phone: e.target.value }))}
                      placeholder="Phone"
                      className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
                    />
                    <input
                      value={storeDraft.address}
                      onChange={(e) => setStoreDraft((s) => ({ ...s, address: e.target.value }))}
                      placeholder="Address"
                      className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-extrabold"
                  >
                    Save Store
                  </button>
                </form>
              )}

              {stores.map((st) => (
                <div
                  key={st.id}
                  className="bg-white rounded-2xl border border-slate-200 p-3 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-slate-900 truncate">{st.name.en}</p>
                    <p className="text-[11px] text-slate-500 truncate">
                      Login: {st.ownerEmail || 'cafe@asho.in'} / {st.passcode || '1234'}
                    </p>
                    <p className="text-[10px] text-slate-400 truncate">{st.address.en}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void toggleStoreOpen(st.id)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold ${
                        st.isOpen ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {st.isOpen ? 'OPEN' : 'CLOSED'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setStoreDraft({
                          id: st.id,
                          name: st.name.en,
                          ownerName: st.ownerName,
                          ownerEmail: st.ownerEmail || '',
                          passcode: st.passcode || '1234',
                          phone: st.phone,
                          address: st.address.en,
                          isOpen: st.isOpen,
                        });
                        setStoreFormOpen(true);
                      }}
                      className="w-8 h-8 rounded-xl border border-slate-200 flex items-center justify-center"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Cafe Menu Items Management */}
            <div className="space-y-2.5 pt-2 border-t border-slate-200">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-extrabold text-slate-900">
                  Cafe Menu Items ({products.length})
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setMenuDraft({
                      id: '',
                      storeId: activeCafeStore.id,
                      name: '',
                      price: '',
                      category: 'Snacks',
                      unit: '1 Serving',
                      inStock: true,
                      existingImageUrl: '',
                    });
                    setMenuFile(null);
                    setMenuPreview('');
                    setMenuFormOpen(true);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-amber-500 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Menu Item
                </button>
              </div>

              {menuFormOpen && (
                <form
                  onSubmit={(e) => void handleSaveMenuForm(e)}
                  className="bg-white rounded-2xl border-2 border-amber-400 p-4 space-y-2.5"
                >
                  <div className="flex justify-between items-center">
                    <h3 className="text-xs font-extrabold">
                      {menuDraft.id ? 'Edit Menu Item' : 'Add Cafe Menu Item'}
                    </h3>
                    <button type="button" onClick={() => setMenuFormOpen(false)}>
                      <X className="w-4 h-4 text-slate-500" />
                    </button>
                  </div>
                  <input
                    required
                    value={menuDraft.name}
                    onChange={(e) => setMenuDraft((m) => ({ ...m, name: e.target.value }))}
                    placeholder="Item Name *"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      required
                      type="number"
                      min={1}
                      value={menuDraft.price}
                      onChange={(e) => setMenuDraft((m) => ({ ...m, price: e.target.value }))}
                      placeholder="Price ₹ *"
                      className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-extrabold"
                    />
                    <select
                      value={menuDraft.category}
                      onChange={(e) => setMenuDraft((m) => ({ ...m, category: e.target.value }))}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-xs font-bold"
                    >
                      {CAFE_MENU_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <input
                    ref={menuFileRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      setMenuFile(f);
                      const reader = new FileReader();
                      reader.onload = () => setMenuPreview(String(reader.result || ''));
                      reader.readAsDataURL(f);
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => menuFileRef.current?.click()}
                    className="w-full py-2.5 rounded-xl border-2 border-dashed border-amber-300 bg-amber-50/50 text-amber-900 text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                  >
                    <Camera className="w-4 h-4" />
                    <span>{menuPreview ? 'Change Uploaded Photo' : 'Upload Item Photo'}</span>
                  </button>
                  {menuPreview && (
                    <img
                      src={menuPreview}
                      alt="Preview"
                      className="w-full h-28 object-cover rounded-xl border border-slate-200"
                    />
                  )}
                  <button
                    type="submit"
                    disabled={isSavingMenu}
                    className="w-full py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                  >
                    {isSavingMenu && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Save Menu Item
                  </button>
                </form>
              )}

              {products.map((p) => (
                <div
                  key={p.id}
                  className="bg-white rounded-2xl border border-slate-200 p-2.5 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-amber-50 flex items-center justify-center text-lg overflow-hidden shrink-0">
                      {p.imageUrl ? (
                        <img src={p.imageUrl} alt={p.name.en} className="w-full h-full object-cover" />
                      ) : (
                        p.emoji
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-slate-900 truncate">{p.name.en}</p>
                      <p className="text-[11px] text-slate-500">
                        ₹{p.price} • {p.category}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void toggleProductStock(p.id)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-extrabold ${
                        p.inStock ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {p.inStock ? 'In Stock' : 'Out'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuDraft({
                          id: p.id,
                          storeId: p.storeId,
                          name: p.name.en,
                          price: String(p.price),
                          category: p.category,
                          unit: p.unit.en,
                          inStock: p.inStock,
                          existingImageUrl: p.imageUrl || '',
                        });
                        setMenuPreview(p.imageUrl || '');
                        setMenuFormOpen(true);
                      }}
                      className="w-7 h-7 rounded-lg border border-slate-200 flex items-center justify-center"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteProduct(p.id)}
                      className="w-7 h-7 rounded-lg border border-rose-200 text-rose-600 flex items-center justify-center"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ==================== TAB 3: DELIVERY BOYS ==================== */}
        {tab === 'delivery' && (
          <div className="space-y-3">
            <form
              onSubmit={(e) => void handleAddDeliveryBoy(e)}
              className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5"
            >
              <h2 className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                <Bike className="w-4 h-4 text-sky-600" />
                Add Delivery Partner (/delivery login)
              </h2>
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  value={dpForm.name}
                  onChange={(e) => setDpForm((s) => ({ ...s, name: e.target.value }))}
                  placeholder="Rider Name *"
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
                />
                <input
                  required
                  type="tel"
                  maxLength={10}
                  value={dpForm.phone}
                  onChange={(e) =>
                    setDpForm((s) => ({ ...s, phone: e.target.value.replace(/\D/g, '') }))
                  }
                  placeholder="10-Digit Phone *"
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
                />
              </div>
              <div className="flex gap-2">
                <input
                  required
                  value={dpForm.passcode}
                  onChange={(e) => setDpForm((s) => ({ ...s, passcode: e.target.value }))}
                  placeholder="Login Passcode *"
                  className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold"
                >
                  Add Rider
                </button>
              </div>
              {dpError && <p className="text-xs font-bold text-rose-600">{dpError}</p>}
            </form>

            {deliveryPartners.map((dp) => {
              const deliveredCount = orders.filter(
                (o) =>
                  (o.deliveryPartnerId === dp.id || o.rider?.phone === dp.phone) &&
                  o.status === 'delivered'
              ).length;

              return (
                <div
                  key={dp.id}
                  className="bg-white rounded-2xl border border-slate-200 p-3.5 flex items-center justify-between gap-2"
                >
                  <div>
                    <p className="text-xs font-extrabold text-slate-900">{dp.name}</p>
                    <p className="text-[11px] text-slate-600 flex items-center gap-2 mt-0.5">
                      <a href={`tel:${dp.phone}`} className="text-emerald-700 font-bold inline-flex items-center gap-0.5">
                        <Phone className="w-3 h-3" />
                        {dp.phone}
                      </a>
                      <span>• Pass: {dp.passcode}</span>
                    </p>
                    <div className="flex items-center gap-2 mt-1 text-[11px] font-bold">
                      <span className="inline-flex items-center gap-0.5 text-amber-600">
                        <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                        {dp.avgRating.toFixed(1)} ({dp.totalRatings} ratings)
                      </span>
                      <span className="text-slate-400">•</span>
                      <span className="text-slate-600">{deliveredCount} delivered</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void deleteDeliveryPartner(dp.id)}
                    aria-label={`Remove ${dp.name}`}
                    className="w-8 h-8 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 flex items-center justify-center shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* ==================== TAB 4: DEFAULTERS / CUSTOMERS ==================== */}
        {tab === 'defaulters' && (
          <div className="space-y-3">
            {/* Manual Flag Form */}
            <form
              onSubmit={(e) => void handleManualFlagDefaulter(e)}
              className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5"
            >
              <h2 className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-rose-600" />
                Manually Flag Phone as Defaulter (Blocks COD)
              </h2>
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  type="tel"
                  maxLength={10}
                  value={flagPhone}
                  onChange={(e) => setFlagPhone(e.target.value.replace(/\D/g, ''))}
                  placeholder="10-Digit Phone *"
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
                />
                <input
                  value={flagName}
                  onChange={(e) => setFlagName(e.target.value)}
                  placeholder="Customer Name"
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
                />
              </div>
              <div className="flex gap-2">
                <input
                  value={flagReason}
                  onChange={(e) => setFlagReason(e.target.value)}
                  placeholder="Reason (e.g., Refused COD)"
                  className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
                />
                <button
                  type="submit"
                  className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold shrink-0"
                >
                  Flag COD
                </button>
              </div>
            </form>

            {/* Customers & Defaulters List */}
            <div className="space-y-2">
              <h3 className="text-xs font-extrabold text-slate-700 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" />
                Customers ({customers.length}) • Flagged Defaulters ({defaultersCount})
              </h3>

              {customers.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-xs font-bold text-slate-500">
                  No customers recorded yet.
                </div>
              ) : (
                customers.map((c) => {
                  const recent = customerRatings.filter((r) => r.customerPhone === c.phone).slice(0, 2);
                  return (
                    <div
                      key={c.phone}
                      className={`bg-white rounded-2xl border p-3.5 space-y-2 ${
                        c.isDefaulter ? 'border-rose-300 bg-rose-50/30' : 'border-slate-200'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-extrabold text-slate-900">
                              {c.name || 'Customer'}
                            </span>
                            {c.isDefaulter && (
                              <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-rose-600 text-white">
                                DEFAULTER • COD OFF
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] font-bold text-slate-600 mt-0.5">
                            {c.phone} • ★ {c.avgRating.toFixed(1)} ({c.totalRatings} ratings)
                          </p>
                          {c.defaulterReason && (
                            <p className="text-[11px] text-rose-700 font-semibold mt-0.5">
                              Reason: {c.defaulterReason}
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            void toggleCustomerDefaulter(
                              c.phone,
                              c.name || 'Customer',
                              !c.isDefaulter,
                              c.defaulterReason || 'Flagged by Admin'
                            )
                          }
                          className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold shrink-0 ${
                            c.isDefaulter
                              ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                              : 'bg-rose-600 hover:bg-rose-700 text-white'
                          }`}
                        >
                          {c.isDefaulter ? 'Unflag' : 'Flag'}
                        </button>
                      </div>

                      {recent.length > 0 && (
                        <div className="pt-1.5 border-t border-slate-100 space-y-1">
                          {recent.map((r) => (
                            <p key={r.id} className="text-[10px] text-slate-600">
                              ★{r.rating} ({r.orderId}): {r.reason}
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>

      {/* Real-Time New Order Popup Alert for Admin */}
      <NewOrderAlertModal
        order={latestIncomingOrder}
        isDefaulter={popupIsDefaulter}
        soundEnabled={soundEnabled}
        onToggleSound={() => setSoundEnabled((s) => !s)}
        onAccept={(orderId) => {
          void updateOrderStatus(orderId, 'accepted');
          dismissIncomingOrder();
        }}
        onViewOnly={() => {
          dismissIncomingOrder();
          setTab('orders');
        }}
      />
    </div>
  );
};

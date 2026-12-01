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
  { id: 'pending', label: 'Pending', cls: 'bg-[#FFF7ED] text-[#C2410C]' },
  { id: 'accepted', label: 'Accepted', cls: 'bg-blue-50 text-blue-700' },
  { id: 'preparing', label: 'Preparing', cls: 'bg-[#FFF7ED] text-[#EA580C]' },
  { id: 'out_for_delivery', label: 'Out for Delivery', cls: 'bg-indigo-50 text-indigo-700' },
  { id: 'delivered', label: 'Delivered', cls: 'bg-[#F0FDF4] text-[#15803D]' },
  { id: 'cancelled', label: 'Cancelled', cls: 'bg-[#FEF2F2] text-[#991B1B]' },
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

  const [tab, setTab] = useState<'orders' | 'stores' | 'delivery' | 'defaulters'>('orders');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [villageFilter, setVillageFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'all'>('all');
  const [isRefreshing, setIsRefreshing] = useState(false);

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

  const [dpForm, setDpForm] = useState({ name: '', phone: '', passcode: '1234' });
  const [dpError, setDpError] = useState('');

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
      etaMins: '20 mins',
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
        bgTint: 'bg-[#FDF6EE]',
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
      flagReason.trim() || 'Flagged by Admin'
    );
    setFlagPhone('');
    setFlagName('');
    setFlagReason('');
  };

  // ==================== CLEAN PROTECTED LOGIN GATE ====================
  if (!isAuthorized) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md card-surface rounded-2xl p-6 space-y-5">
          <div>
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#6B7280] hover:text-[#111827] mb-4"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Home
            </Link>
            <div className="w-11 h-11 rounded-xl bg-[#F5F7FA] text-[#111827] border border-[#E8ECF0] flex items-center justify-center mb-3">
              <Lock className="w-5 h-5" />
            </div>
            <h1 className="font-heading text-[20px] font-bold text-[#111827]">
              Asho Admin Panel
            </h1>
            <p className="text-[13px] text-[#6B7280] mt-1">
              Sign in with an authorized admin account or unlock with passcode.
            </p>
          </div>

          <div className="space-y-4">
            <button
              type="button"
              onClick={openAccountVerification}
              className="w-full py-3 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white font-semibold text-[14px] inline-flex items-center justify-center gap-2 transition"
            >
              <ShieldCheck className="w-4 h-4" />
              Sign In with Supabase Auth
            </button>

            <div className="relative flex items-center justify-center">
              <div className="border-t border-[#E8ECF0] w-full" />
              <span className="bg-white px-3 text-[10px] font-semibold text-[#6B7280] uppercase">
                Or Passcode
              </span>
              <div className="border-t border-[#E8ECF0] w-full" />
            </div>

            <form onSubmit={handleUnlock} className="space-y-3">
              <div className="relative">
                <KeyRound className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  inputMode="numeric"
                  value={passcodeInput}
                  onChange={(e) => {
                    setPasscodeInput(e.target.value);
                    setAuthError('');
                  }}
                  placeholder="Admin Passcode"
                  className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-[#E8ECF0] text-[14px] font-bold tracking-widest focus:outline-none focus:border-[#EA580C]"
                />
              </div>
              {!hasCustomPasscode && (
                <p className="text-[11px] text-[#6B7280]">
                  Default dev passcode: <span className="font-mono font-semibold">1234</span>
                </p>
              )}
              {authError && (
                <p className="text-[12px] text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 rounded-xl">
                  {authError}
                </p>
              )}
              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-[#111827] hover:bg-slate-800 text-white font-semibold text-[14px]"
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

  // ==================== RESPONSIVE ADMIN WORKSPACE ====================
  return (
    <div className="pb-12">
      <header className="sticky top-0 z-30 bg-white border-b border-[#E8ECF0] px-4 lg:px-6 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#111827] text-white flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-heading text-[16px] font-bold text-[#111827]">
                  Asho Admin Console
                </h1>
                <span
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                    catalogSource === 'supabase'
                      ? 'bg-[#F0FDF4] text-[#15803D]'
                      : 'bg-[#F5F7FA] text-[#6B7280]'
                  }`}
                >
                  {catalogSource === 'supabase' ? 'Live DB' : 'Local'}
                </span>
              </div>
              <p className="text-[11px] text-[#6B7280]">
                Orders, Cafe Stores, Riders & Defaulter Oversight
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const next = !soundEnabled;
                setSoundEnabled(next);
                if (next) playOrderBeepOnce();
              }}
              className="px-3 py-1.5 rounded-full border border-[#E8ECF0] text-[12px] font-semibold text-[#111827] inline-flex items-center gap-1.5"
            >
              {soundEnabled ? (
                <Volume2 className="w-3.5 h-3.5 text-[#15803D]" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 text-[#6B7280]" />
              )}
              <span>{soundEnabled ? 'Sound On' : 'Muted'}</span>
            </button>

            {passcodeUnlocked && !isAuthUserAdmin && (
              <button
                type="button"
                onClick={handleLock}
                className="px-3 py-1.5 rounded-full border border-[#FECACA] bg-[#FEF2F2] text-[#991B1B] text-[12px] font-semibold inline-flex items-center gap-1"
              >
                <Lock className="w-3 h-3" />
                Lock
              </button>
            )}

            <Link
              to="/"
              className="text-[12px] font-medium text-[#6B7280] hover:text-[#111827] pl-1"
            >
              App →
            </Link>
          </div>
        </div>

        {/* 4 Clean Responsive Navigation Tabs */}
        <div className="mt-3 flex items-center gap-2 overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'orders', label: 'Orders', icon: ClipboardList, count: orders.length },
              { id: 'stores', label: 'Cafe & Menu', icon: Coffee, count: stores.length },
              { id: 'delivery', label: 'Delivery Boys', icon: Bike, count: deliveryPartners.length },
              { id: 'defaulters', label: 'Defaulters', icon: ShieldAlert, count: defaultersCount },
            ] as const
          ).map((tItem) => {
            const Icon = tItem.icon;
            const active = tab === tItem.id;
            return (
              <button
                key={tItem.id}
                type="button"
                onClick={() => setTab(tItem.id)}
                className={`shrink-0 px-3.5 py-2 rounded-xl text-[13px] font-semibold inline-flex items-center gap-1.5 transition ${
                  active
                    ? 'bg-[#111827] text-white'
                    : 'bg-[#F5F7FA] text-[#6B7280] hover:text-[#111827]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>
                  {tItem.label} ({tItem.count})
                </span>
              </button>
            );
          })}
        </div>
      </header>

      <div className="p-4 lg:p-6">
        {/* ==================== TAB 1: ORDERS ==================== */}
        {tab === 'orders' && (
          <div className="space-y-4">
            <div className="card-surface rounded-2xl p-3 flex flex-wrap items-center gap-2.5">
              <select
                value={villageFilter}
                onChange={(e) => setVillageFilter(e.target.value)}
                className="flex-1 min-w-[140px] rounded-xl border border-[#E8ECF0] bg-white px-3 py-2 text-[12px] font-medium text-[#111827]"
              >
                <option value="all">All 13 Service Areas</option>
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name.en}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as OrderStatus | 'all')}
                className="flex-1 min-w-[140px] rounded-xl border border-[#E8ECF0] bg-white px-3 py-2 text-[12px] font-medium text-[#111827]"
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
                className="px-3.5 py-2 rounded-xl border border-[#E8ECF0] bg-white hover:bg-[#F5F7FA] text-[12px] font-semibold inline-flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                Sync
              </button>
            </div>

            {filteredOrders.length === 0 ? (
              <div className="card-surface rounded-2xl p-10 text-center text-[13px] text-[#6B7280]">
                No orders match this filter.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredOrders.map((order) => {
                  const stMeta =
                    ORDER_STATUSES.find((s) => s.id === order.status) ?? ORDER_STATUSES[0];
                  const isDefaulter = Boolean(getCustomerByPhone(order.customerPhone)?.isDefaulter);

                  return (
                    <div
                      key={order.id}
                      className="card-surface rounded-2xl p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-heading text-[14px] font-bold text-[#111827]">
                                {order.id}
                              </span>
                              <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${stMeta.cls}`}>
                                {stMeta.label}
                              </span>
                              {isDefaulter && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA]">
                                  DEFAULTER
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-[#6B7280] mt-1">
                              {order.createdAt} • {order.paymentMode.toUpperCase()} (
                              {order.paymentStatus.replace('_', ' ')})
                            </p>
                          </div>
                          <span className="font-heading text-[16px] font-bold text-[#111827] tabular-nums">
                            ₹{order.total}
                          </span>
                        </div>

                        <div className="bg-[#F5F7FA] rounded-xl p-3 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[13px] font-semibold text-[#111827] truncate">
                              {order.customerName}
                            </span>
                            <a
                              href={`tel:${order.customerPhone}`}
                              className="px-2.5 py-1 rounded-lg bg-[#F0FDF4] border border-green-200 text-[#15803D] text-[11px] font-semibold inline-flex items-center gap-1"
                            >
                              <Phone className="w-3 h-3" />
                              {order.customerPhone}
                            </a>
                          </div>
                          <p className="text-[12px] text-[#6B7280] flex items-start gap-1">
                            <MapPin className="w-3.5 h-3.5 text-[#EA580C] shrink-0 mt-0.5" />
                            <span>
                              <strong className="text-[#111827]">{order.villageName.en}</strong> —{' '}
                              {order.landmark}
                            </span>
                          </p>
                          <p className="text-[12px] text-[#111827] pt-1 border-t border-[#E8ECF0]">
                            {order.items.map((i) => `${i.name.en} ×${i.quantity}`).join(', ')}
                          </p>
                        </div>
                      </div>

                      <div className="space-y-2 pt-2 border-t border-[#E8ECF0]">
                        <div className="grid grid-cols-2 gap-2">
                          <select
                            value={order.storeId}
                            onChange={(e) => void assignOrderStore(order.id, e.target.value)}
                            aria-label="Assign store"
                            className="rounded-xl border border-[#E8ECF0] bg-white px-2 py-2 text-[11px] font-medium text-[#111827]"
                          >
                            {stores.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name.en}
                              </option>
                            ))}
                          </select>

                          <select
                            value={order.deliveryPartnerId || ''}
                            onChange={(e) =>
                              void assignOrderDeliveryPartner(order.id, e.target.value || null)
                            }
                            aria-label="Assign rider"
                            className="rounded-xl border border-[#E8ECF0] bg-white px-2 py-2 text-[11px] font-medium text-[#111827]"
                          >
                            <option value="">Assign Rider</option>
                            {deliveryPartners.map((dp) => (
                              <option key={dp.id} value={dp.id}>
                                {dp.name} (★{dp.avgRating.toFixed(1)})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <select
                            value={order.status}
                            onChange={(e) =>
                              void updateOrderStatus(order.id, e.target.value as OrderStatus)
                            }
                            className="flex-1 rounded-xl border border-[#15803D] bg-[#F0FDF4]/50 px-2.5 py-2 text-[12px] font-semibold text-[#111827]"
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
                            className={`px-2.5 py-2 rounded-xl text-[11px] font-semibold border ${
                              order.paymentStatus === 'paid'
                                ? 'bg-[#F0FDF4] text-[#15803D] border-green-200'
                                : 'bg-white text-[#111827] border-[#E8ECF0] hover:bg-[#F5F7FA]'
                            }`}
                          >
                            {order.paymentStatus === 'paid' ? 'Paid ✓' : 'Mark Paid'}
                          </button>

                          <button
                            type="button"
                            onClick={() => setActiveTrackerOrderId(order.id)}
                            className="p-2 rounded-xl border border-[#E8ECF0] bg-white hover:bg-[#F5F7FA] text-[#111827]"
                            aria-label="View tracker"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ==================== TAB 2: CAFE STORES & MENU ==================== */}
        {tab === 'stores' && (
          <div className="space-y-6">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-heading text-[16px] font-bold text-[#111827] flex items-center gap-2">
                  <StoreIcon className="w-4 h-4 text-[#EA580C]" />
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
                  className="px-3.5 py-2 rounded-xl bg-[#111827] text-white text-[12px] font-semibold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Store
                </button>
              </div>

              {storeFormOpen && (
                <form
                  onSubmit={(e) => void handleSaveStoreForm(e)}
                  className="card-surface rounded-2xl p-4 space-y-3 max-w-xl"
                >
                  <div className="flex justify-between items-center">
                    <h3 className="font-heading text-[14px] font-bold">
                      {storeDraft.id ? 'Edit Cafe Store' : 'Add Cafe Store'}
                    </h3>
                    <button type="button" onClick={() => setStoreFormOpen(false)}>
                      <X className="w-4 h-4 text-[#6B7280]" />
                    </button>
                  </div>
                  <input
                    required
                    value={storeDraft.name}
                    onChange={(e) => setStoreDraft((s) => ({ ...s, name: e.target.value }))}
                    placeholder="Store Name *"
                    className="w-full rounded-xl border border-[#E8ECF0] px-3 py-2 text-[13px]"
                  />
                  <div className="grid grid-cols-2 gap-2.5">
                    <input
                      value={storeDraft.ownerEmail}
                      onChange={(e) => setStoreDraft((s) => ({ ...s, ownerEmail: e.target.value }))}
                      placeholder="Owner Email (/shop)"
                      className="rounded-xl border border-[#E8ECF0] px-3 py-2 text-[13px]"
                    />
                    <input
                      value={storeDraft.passcode}
                      onChange={(e) => setStoreDraft((s) => ({ ...s, passcode: e.target.value }))}
                      placeholder="Passcode"
                      className="rounded-xl border border-[#E8ECF0] px-3 py-2 text-[13px]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <input
                      value={storeDraft.phone}
                      onChange={(e) => setStoreDraft((s) => ({ ...s, phone: e.target.value }))}
                      placeholder="Phone"
                      className="rounded-xl border border-[#E8ECF0] px-3 py-2 text-[13px]"
                    />
                    <input
                      value={storeDraft.address}
                      onChange={(e) => setStoreDraft((s) => ({ ...s, address: e.target.value }))}
                      placeholder="Address"
                      className="rounded-xl border border-[#E8ECF0] px-3 py-2 text-[13px]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-[#15803D] text-white text-[13px] font-semibold"
                  >
                    Save Store
                  </button>
                </form>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {stores.map((st) => (
                  <div
                    key={st.id}
                    className="card-surface rounded-2xl p-4 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-heading text-[14px] font-bold text-[#111827] truncate">
                        {st.name.en === 'Asho Town Cafe' ? 'ChahaChillum Cafe' : st.name.en}
                      </p>
                      <p className="text-[12px] text-[#6B7280] truncate">
                        {st.ownerEmail || 'cafe@asho.in'} • Pass: {st.passcode || '1234'}
                      </p>
                      <p className="text-[11px] text-[#6B7280] truncate">{st.address.en}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void toggleStoreOpen(st.id)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                          st.isOpen
                            ? 'bg-[#F0FDF4] text-[#15803D] border-green-200'
                            : 'bg-[#FEF2F2] text-[#991B1B] border-red-200'
                        }`}
                      >
                        {st.isOpen ? 'Open' : 'Closed'}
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
                        className="w-8 h-8 rounded-lg border border-[#E8ECF0] flex items-center justify-center text-[#111827]"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Cafe Menu Section */}
            <div className="space-y-3 pt-4 border-t border-[#E8ECF0]">
              <div className="flex items-center justify-between">
                <h2 className="font-heading text-[16px] font-bold text-[#111827]">
                  Menu Items ({products.length})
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
                  className="px-3.5 py-2 rounded-xl bg-[#EA580C] text-white text-[12px] font-semibold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Menu Item
                </button>
              </div>

              {menuFormOpen && (
                <form
                  onSubmit={(e) => void handleSaveMenuForm(e)}
                  className="card-surface rounded-2xl p-4 space-y-3 max-w-xl"
                >
                  <div className="flex justify-between items-center">
                    <h3 className="font-heading text-[14px] font-bold">
                      {menuDraft.id ? 'Edit Menu Item' : 'Add Menu Item'}
                    </h3>
                    <button type="button" onClick={() => setMenuFormOpen(false)}>
                      <X className="w-4 h-4 text-[#6B7280]" />
                    </button>
                  </div>
                  <input
                    required
                    value={menuDraft.name}
                    onChange={(e) => setMenuDraft((m) => ({ ...m, name: e.target.value }))}
                    placeholder="Item Name *"
                    className="w-full rounded-xl border border-[#E8ECF0] px-3 py-2 text-[13px]"
                  />
                  <div className="grid grid-cols-2 gap-2.5">
                    <input
                      required
                      type="number"
                      min={1}
                      value={menuDraft.price}
                      onChange={(e) => setMenuDraft((m) => ({ ...m, price: e.target.value }))}
                      placeholder="Price ₹ *"
                      className="rounded-xl border border-[#E8ECF0] px-3 py-2 text-[13px] font-semibold"
                    />
                    <select
                      value={menuDraft.category}
                      onChange={(e) => setMenuDraft((m) => ({ ...m, category: e.target.value }))}
                      className="rounded-xl border border-[#E8ECF0] bg-white px-2.5 py-2 text-[13px]"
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
                    className="w-full py-3 rounded-xl border border-dashed border-slate-300 bg-[#F5F7FA] text-[#6B7280] text-[12px] font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <Camera className="w-4 h-4" />
                    <span>{menuPreview ? 'Change Photo' : 'Upload Item Photo'}</span>
                  </button>
                  {menuPreview && (
                    <img
                      src={menuPreview}
                      alt="Preview"
                      className="w-full h-32 object-cover rounded-xl border border-[#E8ECF0]"
                    />
                  )}
                  <button
                    type="submit"
                    disabled={isSavingMenu}
                    className="px-4 py-2.5 rounded-xl bg-[#15803D] text-white text-[13px] font-semibold inline-flex items-center gap-1.5"
                  >
                    {isSavingMenu && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Save Menu Item
                  </button>
                </form>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {products.map((p) => (
                  <div
                    key={p.id}
                    className="card-surface rounded-2xl p-3 flex items-center justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-11 h-11 rounded-xl bg-[#FDF6EE] border border-[#E8ECF0] flex items-center justify-center text-lg overflow-hidden shrink-0">
                        {p.imageUrl ? (
                          <img src={p.imageUrl} alt={p.name.en} className="w-full h-full object-cover" />
                        ) : (
                          p.emoji
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="font-heading text-[13px] font-bold text-[#111827] truncate">
                          {p.name.en}
                        </p>
                        <p className="text-[12px] text-[#6B7280] tabular-nums">
                          ₹{p.price} • {p.category}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void toggleProductStock(p.id)}
                        className={`px-2 py-1 rounded-full text-[10px] font-semibold ${
                          p.inStock
                            ? 'bg-[#F0FDF4] text-[#15803D]'
                            : 'bg-[#FEF2F2] text-[#991B1B]'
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
                        className="w-7 h-7 rounded-lg border border-[#E8ECF0] flex items-center justify-center"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteProduct(p.id)}
                        className="w-7 h-7 rounded-lg border border-[#E8ECF0] text-[#DC2626] flex items-center justify-center"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB 3: DELIVERY BOYS ==================== */}
        {tab === 'delivery' && (
          <div className="space-y-4">
            <form
              onSubmit={(e) => void handleAddDeliveryBoy(e)}
              className="card-surface rounded-2xl p-4 space-y-3 max-w-xl"
            >
              <h2 className="font-heading text-[14px] font-bold text-[#111827] flex items-center gap-1.5">
                <Bike className="w-4 h-4 text-[#15803D]" />
                Add Delivery Partner (/delivery login)
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  required
                  value={dpForm.name}
                  onChange={(e) => setDpForm((s) => ({ ...s, name: e.target.value }))}
                  placeholder="Rider Name *"
                  className="rounded-xl border border-[#E8ECF0] px-3 py-2 text-[13px]"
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
                  className="rounded-xl border border-[#E8ECF0] px-3 py-2 text-[13px]"
                />
                <input
                  required
                  value={dpForm.passcode}
                  onChange={(e) => setDpForm((s) => ({ ...s, passcode: e.target.value }))}
                  placeholder="Passcode *"
                  className="rounded-xl border border-[#E8ECF0] px-3 py-2 text-[13px]"
                />
              </div>
              {dpError && <p className="text-[12px] text-[#991B1B]">{dpError}</p>}
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-[13px] font-semibold"
              >
                Add Rider
              </button>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {deliveryPartners.map((dp) => {
                const deliveredCount = orders.filter(
                  (o) =>
                    (o.deliveryPartnerId === dp.id || o.rider?.phone === dp.phone) &&
                    o.status === 'delivered'
                ).length;

                return (
                  <div
                    key={dp.id}
                    className="card-surface rounded-2xl p-4 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="font-heading text-[14px] font-bold text-[#111827]">{dp.name}</p>
                      <p className="text-[12px] text-[#6B7280] mt-0.5 flex items-center gap-2">
                        <a href={`tel:${dp.phone}`} className="text-[#15803D] font-semibold">
                          {dp.phone}
                        </a>
                        <span>• Pass: {dp.passcode}</span>
                      </p>
                      <div className="flex items-center gap-2 mt-1.5 text-[12px]">
                        <span className="inline-flex items-center gap-0.5 font-bold text-[#EA580C]">
                          <Star className="w-3.5 h-3.5 fill-[#EA580C] text-[#EA580C]" />
                          {dp.avgRating.toFixed(1)} ({dp.totalRatings})
                        </span>
                        <span className="text-slate-300">•</span>
                        <span className="text-[#6B7280]">{deliveredCount} delivered</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void deleteDeliveryPartner(dp.id)}
                      aria-label={`Remove ${dp.name}`}
                      className="w-8 h-8 rounded-lg border border-[#E8ECF0] hover:bg-[#FEF2F2] text-[#DC2626] flex items-center justify-center shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ==================== TAB 4: DEFAULTERS / CUSTOMERS ==================== */}
        {tab === 'defaulters' && (
          <div className="space-y-4">
            <form
              onSubmit={(e) => void handleManualFlagDefaulter(e)}
              className="card-surface rounded-2xl p-4 space-y-3 max-w-xl"
            >
              <h2 className="font-heading text-[14px] font-bold text-[#111827] flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-[#DC2626]" />
                Flag Customer Number as Defaulter (Disables COD)
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  required
                  type="tel"
                  maxLength={10}
                  value={flagPhone}
                  onChange={(e) => setFlagPhone(e.target.value.replace(/\D/g, ''))}
                  placeholder="10-Digit Phone *"
                  className="rounded-xl border border-[#E8ECF0] px-3 py-2 text-[13px]"
                />
                <input
                  value={flagName}
                  onChange={(e) => setFlagName(e.target.value)}
                  placeholder="Customer Name"
                  className="rounded-xl border border-[#E8ECF0] px-3 py-2 text-[13px]"
                />
                <input
                  value={flagReason}
                  onChange={(e) => setFlagReason(e.target.value)}
                  placeholder="Reason (e.g., Refused COD)"
                  className="rounded-xl border border-[#E8ECF0] px-3 py-2 text-[13px]"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#DC2626] hover:bg-red-700 text-white text-[13px] font-semibold"
              >
                Flag Number
              </button>
            </form>

            {customers.length === 0 ? (
              <div className="card-surface rounded-2xl p-8 text-center text-[13px] text-[#6B7280]">
                No customer records yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {customers.map((c) => {
                  const recent = customerRatings
                    .filter((r) => r.customerPhone === c.phone)
                    .slice(0, 2);

                  return (
                    <div
                      key={c.phone}
                      className={`card-surface rounded-2xl p-4 space-y-2 ${
                        c.isDefaulter ? 'border-[#FECACA] bg-[#FEF2F2]/30' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-heading text-[14px] font-bold text-[#111827]">
                              {c.name || 'Customer'}
                            </span>
                            {c.isDefaulter && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA]">
                                DEFAULTER
                              </span>
                            )}
                          </div>
                          <p className="text-[12px] text-[#6B7280] mt-0.5 tabular-nums">
                            {c.phone} • ★ {c.avgRating.toFixed(1)} ({c.totalRatings})
                          </p>
                          {c.defaulterReason && (
                            <p className="text-[11px] font-medium text-[#991B1B] mt-1">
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
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold shrink-0 ${
                            c.isDefaulter
                              ? 'bg-[#15803D] text-white'
                              : 'bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]'
                          }`}
                        >
                          {c.isDefaulter ? 'Unflag' : 'Flag'}
                        </button>
                      </div>

                      {recent.length > 0 && (
                        <div className="pt-2 border-t border-[#E8ECF0] space-y-1">
                          {recent.map((r) => (
                            <p key={r.id} className="text-[11px] text-[#6B7280]">
                              ★{r.rating} ({r.orderId}): {r.reason}
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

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

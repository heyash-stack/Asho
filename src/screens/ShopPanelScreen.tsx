import React, { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Bike,
  Camera,
  CheckCircle2,
  ClipboardList,
  Coffee,
  Loader2,
  LogOut,
  MapPin,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Trash2,
  UtensilsCrossed,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CAFE_MENU_CATEGORIES } from '../data/cafeCatalog';
import { uploadMenuImage } from '../lib/supabaseService';
import { isSupabaseConfigured } from '../lib/supabase';
import { OrderStatus, Product } from '../types';
import { NewOrderAlertModal } from '../components/NewOrderAlertModal';
import { playOrderBeepOnce } from '../utils/soundAlert';

const SHOP_SESSION_KEY = 'asho_shop_store_id_v1';

const STATUS_FLOW: { id: OrderStatus; label: string; nextLabel?: string; nextStatus?: OrderStatus; cls: string }[] = [
  { id: 'pending', label: 'Pending', nextLabel: 'Accept Order', nextStatus: 'accepted', cls: 'bg-amber-100 text-amber-800' },
  { id: 'accepted', label: 'Accepted', nextLabel: 'Start Preparing', nextStatus: 'preparing', cls: 'bg-sky-100 text-sky-800' },
  { id: 'preparing', label: 'Preparing', nextLabel: 'Out for Delivery', nextStatus: 'out_for_delivery', cls: 'bg-orange-100 text-orange-800' },
  { id: 'out_for_delivery', label: 'Out for Delivery', nextLabel: 'Mark Delivered', nextStatus: 'delivered', cls: 'bg-indigo-100 text-indigo-800' },
  { id: 'delivered', label: 'Delivered', cls: 'bg-emerald-100 text-emerald-800' },
  { id: 'cancelled', label: 'Cancelled', cls: 'bg-rose-100 text-rose-700' },
];

interface MenuFormState {
  id: string;
  name: string;
  price: string;
  category: string;
  unit: string;
  inStock: boolean;
  existingImageUrl?: string;
}

const EMPTY_MENU_FORM: MenuFormState = {
  id: '',
  name: '',
  price: '',
  category: 'Snacks',
  unit: '1 Serving',
  inStock: true,
};

export const ShopPanelScreen: React.FC = () => {
  const {
    stores,
    products,
    orders,
    deliveryPartners,
    latestIncomingOrder,
    dismissIncomingOrder,
    getCustomerByPhone,
    toggleStoreOpen,
    updateOrderStatus,
    assignOrderDeliveryPartner,
    refreshOrdersFromSupabase,
    saveProduct,
    deleteProduct,
    toggleProductStock,
    showToast,
  } = useApp();

  // Shopkeeper Login Session
  const [loggedStoreId, setLoggedStoreId] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(SHOP_SESSION_KEY);
    } catch {
      return null;
    }
  });
  const [emailInput, setEmailInput] = useState('cafe@asho.in');
  const [passcodeInput, setPasscodeInput] = useState('');
  const [loginError, setLoginError] = useState('');

  // Panel State
  const [tab, setTab] = useState<'orders' | 'menu'>('orders');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'active' | 'all'>('active');
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Menu Editor State (Direct file upload to `menu-images`, NO URL input)
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formState, setFormState] = useState<MenuFormState>(EMPTY_MENU_FORM);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewDataUrl, setPreviewDataUrl] = useState<string>('');
  const [isSavingItem, setIsSavingItem] = useState(false);
  const [formError, setFormError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const activeStore = useMemo(
    () => (loggedStoreId ? stores.find((s) => s.id === loggedStoreId) ?? stores[0] : null),
    [loggedStoreId, stores]
  );

  const storeOrders = useMemo(() => {
    if (!activeStore) return [];
    return orders.filter((o) => {
      if (o.storeId && o.storeId !== activeStore.id && stores.length > 1) return false;
      if (statusFilter === 'active') return o.status !== 'delivered' && o.status !== 'cancelled';
      if (statusFilter === 'all') return true;
      return o.status === statusFilter;
    });
  }, [orders, activeStore, stores.length, statusFilter]);

  const storeProducts = useMemo(() => {
    if (!activeStore) return [];
    return products.filter((p) => p.storeId === activeStore.id || stores.length === 1);
  }, [products, activeStore, stores.length]);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = emailInput.trim().toLowerCase();
    const matched = stores.find(
      (s) =>
        (s.ownerEmail?.toLowerCase() === cleanEmail || cleanEmail === 'cafe@asho.in') &&
        (s.passcode || '1234') === passcodeInput.trim()
    );
    if (!matched) {
      setLoginError('Invalid owner email or passcode.');
      return;
    }
    setLoginError('');
    setLoggedStoreId(matched.id);
    try {
      sessionStorage.setItem(SHOP_SESSION_KEY, matched.id);
    } catch {
      // ignore
    }
    // Warm up Web Audio on login gesture so realtime alerts play reliably
    if (soundEnabled) playOrderBeepOnce();
  };

  const handleLogout = () => {
    setLoggedStoreId(null);
    setPasscodeInput('');
    try {
      sessionStorage.removeItem(SHOP_SESSION_KEY);
    } catch {
      // ignore
    }
  };

  const handleToggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    if (next) playOrderBeepOnce();
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFormError('Please select a valid image file.');
      return;
    }
    setSelectedFile(file);
    setFormError('');
    const reader = new FileReader();
    reader.onload = () => setPreviewDataUrl(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const openAddItem = () => {
    setFormState(EMPTY_MENU_FORM);
    setSelectedFile(null);
    setPreviewDataUrl('');
    setFormError('');
    setIsFormOpen(true);
  };

  const openEditItem = (p: Product) => {
    setFormState({
      id: p.id,
      name: p.name.en,
      price: String(p.price),
      category: p.category,
      unit: p.unit.en,
      inStock: p.inStock !== false,
      existingImageUrl: p.imageUrl,
    });
    setSelectedFile(null);
    setPreviewDataUrl(p.imageUrl || '');
    setFormError('');
    setIsFormOpen(true);
  };

  const handleSaveMenuItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStore) return;
    const priceNum = Number(formState.price);
    if (!formState.name.trim()) {
      setFormError('Enter item name.');
      return;
    }
    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      setFormError('Enter a valid price in ₹.');
      return;
    }

    setFormError('');
    setIsSavingItem(true);
    try {
      let finalImageUrl = formState.existingImageUrl;

      if (selectedFile) {
        if (isSupabaseConfigured) {
          const uploaded = await uploadMenuImage(selectedFile, activeStore.id);
          if (uploaded.publicUrl) {
            finalImageUrl = uploaded.publicUrl;
          } else {
            showToast(
              `Image upload warning (${uploaded.errorMessage}) — using local preview.`
            );
            finalImageUrl = previewDataUrl;
          }
        } else {
          finalImageUrl = previewDataUrl;
        }
      }

      const slug = formState.name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 20);

      const productPayload: Product = {
        id: formState.id || `cafe-${slug || 'item'}-${Math.floor(100 + Math.random() * 900)}`,
        storeId: activeStore.id,
        category: formState.category,
        name: { en: formState.name.trim(), hi: formState.name.trim() },
        unit: { en: formState.unit.trim() || '1 Serving', hi: formState.unit.trim() || '1 सर्विंग' },
        price: Math.round(priceNum),
        mrp: Math.round(priceNum),
        emoji: '☕',
        imageUrl: finalImageUrl,
        bgTint: 'bg-amber-50',
        isBestseller: false,
        inStock: formState.inStock,
        searchKeywords: [formState.name.trim().toLowerCase(), formState.category.toLowerCase()],
      };

      await saveProduct(productPayload);
      setIsFormOpen(false);
      setFormState(EMPTY_MENU_FORM);
      setSelectedFile(null);
      setPreviewDataUrl('');
    } finally {
      setIsSavingItem(false);
    }
  };

  // ==================== LOGIN SCREEN ====================
  if (!activeStore) {
    return (
      <div className="px-4 pt-8 pb-16">
        <div className="bg-white rounded-3xl border border-slate-200 shadow-lg overflow-hidden">
          <div className="bg-gradient-to-r from-amber-600 to-orange-600 text-white p-5">
            <Link
              to="/"
              className="inline-flex items-center gap-1 text-xs font-bold text-amber-100 hover:text-white mb-3"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Asho Customer App</span>
            </Link>
            <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center mb-3">
              <Coffee className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-extrabold">Cafe Owner Panel</h1>
            <p className="text-xs text-amber-50 mt-1">
              Manage live orders, assign delivery boys, and update your Cafe menu.
            </p>
          </div>

          <form onSubmit={handleLogin} className="p-5 space-y-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Owner Email</label>
              <input
                type="email"
                required
                value={emailInput}
                onChange={(e) => {
                  setEmailInput(e.target.value);
                  setLoginError('');
                }}
                placeholder="cafe@asho.in"
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-semibold focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Passcode</label>
              <input
                type="password"
                inputMode="numeric"
                required
                value={passcodeInput}
                onChange={(e) => {
                  setPasscodeInput(e.target.value);
                  setLoginError('');
                }}
                placeholder="••••"
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-extrabold tracking-widest focus:outline-none focus:border-amber-500"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Default seeded login: <span className="font-mono font-bold">cafe@asho.in</span> /{' '}
                <span className="font-mono font-bold">1234</span>
              </p>
            </div>

            {loginError && (
              <p className="text-xs font-bold text-rose-600 bg-rose-50 border border-rose-200 px-3 py-2 rounded-xl">
                {loginError}
              </p>
            )}

            <button
              type="submit"
              className="w-full py-3.5 rounded-2xl bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-sm shadow-lg shadow-amber-600/20 transition"
            >
              Sign In to Cafe Panel
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Incoming alert order matching this store
  const popupOrder =
    latestIncomingOrder &&
    (latestIncomingOrder.storeId === activeStore.id || stores.length === 1)
      ? latestIncomingOrder
      : null;

  const popupIsDefaulter = popupOrder
    ? Boolean(getCustomerByPhone(popupOrder.customerPhone)?.isDefaulter)
    : false;

  // ==================== CAFE OWNER DASHBOARD ====================
  return (
    <div className="pb-12">
      {/* Sticky Shopkeeper Header */}
      <header className="sticky top-0 z-30 bg-slate-900 text-white px-4 py-3.5 shadow-md space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-amber-400">
              ASHO CAFE OWNER PANEL
            </p>
            <h1 className="text-base font-extrabold truncate">{activeStore.name.en}</h1>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Store Open / Closed Toggle */}
            <button
              type="button"
              onClick={() => void toggleStoreOpen(activeStore.id)}
              className={`px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold transition ${
                activeStore.isOpen
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-rose-600 text-white'
              }`}
            >
              {activeStore.isOpen ? '● OPEN' : '● CLOSED'}
            </button>

            {/* Sound On / Off Toggle */}
            <button
              type="button"
              onClick={handleToggleSound}
              title={soundEnabled ? 'Sound Alert ON' : 'Sound Alert OFF'}
              className={`px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold inline-flex items-center gap-1 transition ${
                soundEnabled ? 'bg-white/15 text-emerald-300' : 'bg-white/10 text-slate-400'
              }`}
            >
              {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span>{soundEnabled ? 'Sound' : 'Muted'}</span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              aria-label="Logout"
              className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Orders / Menu Tab Switcher */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setTab('orders')}
            className={`py-2 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition ${
              tab === 'orders'
                ? 'bg-amber-400 text-slate-950'
                : 'bg-white/10 text-white hover:bg-white/15'
            }`}
          >
            <ClipboardList className="w-4 h-4" />
            <span>Orders ({orders.filter((o) => o.status !== 'delivered' && o.status !== 'cancelled').length} active)</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('menu')}
            className={`py-2 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition ${
              tab === 'menu'
                ? 'bg-amber-400 text-slate-950'
                : 'bg-white/10 text-white hover:bg-white/15'
            }`}
          >
            <UtensilsCrossed className="w-4 h-4" />
            <span>Menu ({storeProducts.length})</span>
          </button>
        </div>
      </header>

      {/* ==================== ORDERS TAB ==================== */}
      {tab === 'orders' && (
        <div className="p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
              {(
                [
                  { id: 'active', label: 'Active' },
                  { id: 'pending', label: 'Pending' },
                  { id: 'preparing', label: 'Preparing' },
                  { id: 'delivered', label: 'Delivered' },
                  { id: 'all', label: 'All' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold shrink-0 ${
                    statusFilter === f.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-white border border-slate-200 text-slate-600'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={async () => {
                setIsRefreshing(true);
                await refreshOrdersFromSupabase();
                setIsRefreshing(false);
              }}
              className="shrink-0 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-slate-700 inline-flex items-center gap-1"
            >
              <RefreshCw className={`w-3 h-3 ${isRefreshing ? 'animate-spin' : ''}`} />
              Sync
            </button>
          </div>

          {storeOrders.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs font-bold text-slate-500">
              No orders in this view. New orders pop up live automatically with a beep!
            </div>
          ) : (
            <div className="space-y-3">
              {storeOrders.map((order) => {
                const flow = STATUS_FLOW.find((s) => s.id === order.status) ?? STATUS_FLOW[0];
                const cust = getCustomerByPhone(order.customerPhone);
                const isDefaulter = Boolean(cust?.isDefaulter);

                return (
                  <div
                    key={order.id}
                    className={`bg-white rounded-2xl border p-3.5 space-y-3 shadow-2xs ${
                      order.status === 'pending'
                        ? 'border-amber-400 ring-2 ring-amber-100'
                        : 'border-slate-200'
                    }`}
                  >
                    {/* Header */}
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-extrabold text-slate-900">{order.id}</span>
                          <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${flow.cls}`}>
                            {flow.label}
                          </span>
                          <span
                            className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full uppercase ${
                              order.paymentMode === 'upi'
                                ? 'bg-indigo-100 text-indigo-800'
                                : 'bg-amber-50 text-amber-800'
                            }`}
                          >
                            {order.paymentMode === 'upi'
                              ? `UPI ${order.paymentStatus === 'paid' ? 'PAID ✓' : ''}`
                              : 'COD'}
                          </span>
                          {isDefaulter && (
                            <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-rose-600 text-white inline-flex items-center gap-0.5">
                              <AlertTriangle className="w-2.5 h-2.5" />
                              DEFAULTER
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 mt-1">{order.createdAt}</p>
                      </div>
                      <span className="text-base font-extrabold text-slate-900">₹{order.total}</span>
                    </div>

                    {/* Customer Info & Tap-to-Call */}
                    <div className="bg-slate-50 rounded-xl p-2.5 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-slate-900">{order.customerName}</span>
                        <a
                          href={`tel:${order.customerPhone}`}
                          className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-[11px] font-extrabold inline-flex items-center gap-1"
                        >
                          <Phone className="w-3 h-3" />
                          {order.customerPhone}
                        </a>
                      </div>
                      <p className="text-[11px] text-slate-600 flex items-start gap-1">
                        <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        <span>
                          <strong>{order.villageName.en}</strong> — {order.landmark}
                        </span>
                      </p>
                    </div>

                    {/* Items */}
                    <div className="space-y-1 text-xs border-t border-slate-100 pt-2">
                      {order.items.map((it) => (
                        <div key={`${order.id}-${it.productId}`} className="flex justify-between">
                          <span className="font-semibold text-slate-800">
                            {it.name.en} × {it.quantity}
                          </span>
                          <span className="font-bold text-slate-900">₹{it.price * it.quantity}</span>
                        </div>
                      ))}
                    </div>

                    {/* Assign Delivery Boy Dropdown */}
                    <div className="flex items-center gap-2">
                      <Bike className="w-4 h-4 text-slate-400 shrink-0" />
                      <select
                        value={order.deliveryPartnerId || ''}
                        onChange={(e) =>
                          void assignOrderDeliveryPartner(order.id, e.target.value || null)
                        }
                        aria-label={`Assign delivery boy for ${order.id}`}
                        className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-emerald-500"
                      >
                        <option value="">-- Assign Delivery Boy --</option>
                        {deliveryPartners
                          .filter((dp) => dp.isActive)
                          .map((dp) => (
                            <option key={dp.id} value={dp.id}>
                              {dp.name} ({dp.phone}) ★ {dp.avgRating.toFixed(1)}
                            </option>
                          ))}
                      </select>
                    </div>

                    {/* 1-Tap Status Progression Buttons */}
                    {order.status !== 'delivered' && order.status !== 'cancelled' && (
                      <div className="flex items-center gap-2 pt-1">
                        {flow.nextStatus && (
                          <button
                            type="button"
                            onClick={() => void updateOrderStatus(order.id, flow.nextStatus!)}
                            className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-xs transition"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            <span>{flow.nextLabel}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void updateOrderStatus(order.id, 'cancelled')}
                          className="px-3 py-2.5 rounded-xl border border-rose-200 hover:bg-rose-50 text-rose-600 text-xs font-extrabold transition"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ==================== MENU TAB ==================== */}
      {tab === 'menu' && (
        <div className="p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-slate-900">
              Cafe Menu Items ({storeProducts.length})
            </h2>
            <button
              type="button"
              onClick={openAddItem}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1 shadow-xs"
            >
              <Plus className="w-4 h-4" />
              Add Item
            </button>
          </div>

          {/* Add / Edit Item Form — Direct Camera/Gallery Upload Only (NO Image URL Input) */}
          {isFormOpen && (
            <form
              onSubmit={(e) => void handleSaveMenuItem(e)}
              className="bg-white rounded-2xl border-2 border-amber-400 p-4 space-y-3 shadow-md"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-slate-900">
                  {formState.id ? 'Edit Menu Item' : 'Add New Menu Item'}
                </h3>
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Item Name *</label>
                <input
                  type="text"
                  required
                  value={formState.name}
                  onChange={(e) => setFormState((s) => ({ ...s, name: e.target.value }))}
                  placeholder="e.g., Paneer Momos"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Price (₹) *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={formState.price}
                    onChange={(e) => setFormState((s) => ({ ...s, price: e.target.value }))}
                    placeholder="60"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-extrabold focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Category</label>
                  <select
                    value={formState.category}
                    onChange={(e) => setFormState((s) => ({ ...s, category: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-sm font-bold focus:outline-none focus:border-emerald-500"
                  >
                    {CAFE_MENU_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Serving Size / Unit
                </label>
                <input
                  type="text"
                  value={formState.unit}
                  onChange={(e) => setFormState((s) => ({ ...s, unit: e.target.value }))}
                  placeholder="e.g., 8 Pieces / 1 Cup"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold focus:outline-none focus:border-emerald-500"
                />
              </div>

              {/* Direct Phone Camera / Gallery Image Upload to `menu-images` bucket */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Item Photo (Camera / Gallery Upload)
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFilePick}
                  className="hidden"
                />
                {previewDataUrl ? (
                  <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
                    <img
                      src={previewDataUrl}
                      alt="Menu preview"
                      className="w-full h-36 object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="absolute bottom-2 right-2 px-2.5 py-1.5 rounded-lg bg-slate-900/80 text-white text-[11px] font-bold inline-flex items-center gap-1"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      Change Photo
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full py-5 rounded-xl border-2 border-dashed border-amber-300 bg-amber-50/50 hover:bg-amber-50 text-amber-900 text-xs font-extrabold flex flex-col items-center justify-center gap-1.5 transition"
                  >
                    <Camera className="w-5 h-5 text-amber-600" />
                    <span>Tap to Upload Photo from Phone / Gallery</span>
                  </button>
                )}
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formState.inStock}
                  onChange={(e) => setFormState((s) => ({ ...s, inStock: e.target.checked }))}
                  className="w-4 h-4 accent-emerald-600"
                />
                Available (In Stock)
              </label>

              {formError && (
                <p className="text-xs font-bold text-rose-600 bg-rose-50 px-3 py-2 rounded-xl">
                  {formError}
                </p>
              )}

              <button
                type="submit"
                disabled={isSavingItem}
                className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2"
              >
                {isSavingItem && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{isSavingItem ? 'Uploading & Saving...' : formState.id ? 'Update Item' : 'Add to Menu'}</span>
              </button>
            </form>
          )}

          {/* Menu Items List */}
          <div className="space-y-2">
            {storeProducts.map((item) => {
              const available = item.inStock !== false;
              return (
                <div
                  key={item.id}
                  className={`bg-white rounded-2xl border p-3 flex items-center justify-between gap-2.5 ${
                    available ? 'border-slate-200' : 'border-rose-200 bg-rose-50/30 opacity-85'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-12 h-12 rounded-xl bg-amber-50 flex items-center justify-center text-2xl shrink-0 overflow-hidden border border-slate-100">
                      {item.imageUrl ? (
                        <img
                          src={item.imageUrl}
                          alt={item.name.en}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        item.emoji
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-slate-900 truncate">
                        {item.name.en}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        ₹{item.price} • {item.category}
                      </p>
                      <span
                        className={`inline-block mt-0.5 text-[9px] font-extrabold px-1.5 py-0.5 rounded-full ${
                          available
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-700'
                        }`}
                      >
                        {available ? 'AVAILABLE' : 'OUT OF STOCK'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={available}
                      onClick={() => void toggleProductStock(item.id)}
                      className={`w-10 h-6 rounded-full transition relative ${
                        available ? 'bg-emerald-600' : 'bg-slate-300'
                      }`}
                    >
                      <span
                        className={`block w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                          available ? 'translate-x-5' : 'translate-x-1'
                        }`}
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditItem(item)}
                      aria-label={`Edit ${item.name.en}`}
                      className="w-8 h-8 rounded-xl border border-slate-200 hover:bg-emerald-50 text-slate-700 flex items-center justify-center"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>

                    {confirmDeleteId === item.id ? (
                      <button
                        type="button"
                        onClick={() => {
                          void deleteProduct(item.id);
                          setConfirmDeleteId(null);
                        }}
                        className="px-2 py-1.5 rounded-xl bg-rose-600 text-white text-[10px] font-extrabold"
                      >
                        Delete?
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        aria-label={`Delete ${item.name.en}`}
                        className="w-8 h-8 rounded-xl border border-slate-200 hover:bg-rose-50 text-rose-600 flex items-center justify-center"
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

      {/* Real-Time New Order Popup + Repeating Beep */}
      <NewOrderAlertModal
        order={popupOrder}
        isDefaulter={popupIsDefaulter}
        soundEnabled={soundEnabled}
        onToggleSound={handleToggleSound}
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

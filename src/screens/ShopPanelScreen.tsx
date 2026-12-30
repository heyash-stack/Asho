import React, { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Bike,
  CalendarClock,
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
import { CAFE_MENU_CATEGORIES, DEFAULT_CAFE_STORE_ID } from '../data/cafeCatalog';
import { isChahaChillumCafe, uploadMenuImage } from '../lib/supabaseService';
import { OrderStatus, Product } from '../types';
import { NewOrderAlertModal } from '../components/NewOrderAlertModal';
import { PendingOrderAlertBanner } from '../components/PendingOrderAlertBanner';
import { PushNotificationToggle } from '../components/PushNotificationToggle';
import { playOrderBeepOnce } from '../utils/soundAlert';
import { buildGoogleMapsUrl, isPrimaryAdminEmail } from '../config/cafeLocation';
import { formatScheduledFor } from '../utils/schedule';
import {
  sanitizePhone,
  sanitizePrice,
  sanitizeText,
  validateMenuImageFile,
} from '../utils/sanitize';

const STATUS_META: {
  id: OrderStatus;
  label: string;
  nextLabel?: string;
  nextStatus?: OrderStatus;
  cls: string;
}[] = [
  { id: 'pending', label: 'Pending', nextLabel: 'Accept Order', nextStatus: 'accepted', cls: 'bg-[#FFF7ED] text-[#C2410C]' },
  { id: 'accepted', label: 'Accepted', nextLabel: 'Mark Preparing', nextStatus: 'preparing', cls: 'bg-blue-50 text-blue-700' },
  { id: 'preparing', label: 'Preparing', nextLabel: 'Mark Ready for Pickup', nextStatus: 'ready', cls: 'bg-amber-50 text-amber-700' },
  { id: 'ready', label: 'Ready', nextLabel: 'Mark Picked Up', nextStatus: 'picked_up', cls: 'bg-teal-50 text-teal-700' },
  { id: 'picked_up', label: 'Picked Up', nextLabel: 'Mark Delivered', nextStatus: 'delivered', cls: 'bg-indigo-50 text-indigo-700' },
  { id: 'delivered', label: 'Delivered', cls: 'bg-[#F0FDF4] text-[#15803D]' },
  { id: 'cancelled', label: 'Cancelled', cls: 'bg-[#FEF2F2] text-[#991B1B]' },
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
    authUser,
    userProfile,
    signOutAuth,
  } = useApp();

  const [selectedStoreId, setSelectedStoreId] = useState<string | null>(null);
  const [tab, setTab] = useState<'orders' | 'menu'>('orders');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'active' | 'all'>('active');
  const [isRefreshing, setIsRefreshing] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formState, setFormState] = useState<MenuFormState>(EMPTY_MENU_FORM);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewDataUrl, setPreviewDataUrl] = useState<string>('');
  const [isSavingItem, setIsSavingItem] = useState(false);
  const [formError, setFormError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [togglingItemId, setTogglingItemId] = useState<string | null>(null);

  const [acceptingOrderId, setAcceptingOrderId] = useState<string | null>(null);
  const [prepTimeInput, setPrepTimeInput] = useState<string>('15');
  const [prepTimeError, setPrepTimeError] = useState<string>('');
  const [isAcceptingOrder, setIsAcceptingOrder] = useState<boolean>(false);

  const openAcceptPrompt = (orderId: string) => {
    setAcceptingOrderId(orderId);
    setPrepTimeInput('15');
    setPrepTimeError('');
  };

  const handleConfirmAcceptOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!acceptingOrderId || isAcceptingOrder) return;

    const raw = prepTimeInput.trim();
    if (!/^\d+$/.test(raw)) {
      setPrepTimeError('Enter a whole number between 1 and 120 minutes.');
      return;
    }
    const mins = Number(raw);
    if (!Number.isInteger(mins) || mins < 1 || mins > 120) {
      setPrepTimeError('Prep time must be a whole number from 1 to 120 minutes.');
      return;
    }

    setPrepTimeError('');
    setIsAcceptingOrder(true);
    try {
      await updateOrderStatus(acceptingOrderId, 'accepted', { prepTimeMinutes: mins });
      if (latestIncomingOrder?.id === acceptingOrderId) {
        dismissIncomingOrder();
      }
      setAcceptingOrderId(null);
    } finally {
      setIsAcceptingOrder(false);
    }
  };

  const isAdmin =
    isPrimaryAdminEmail(authUser?.email) || userProfile?.role === 'admin';

  // Authoritative store binding from `public.profiles.store_id` (or owner email/phone match; admins default to ChahaChillum Cafe)
  const activeStore = useMemo(() => {
    const matchByStoreId = (targetId: string) =>
      stores.find(
        (s) =>
          s.id === targetId ||
          s.cafeId === targetId ||
          (targetId === DEFAULT_CAFE_STORE_ID && isChahaChillumCafe(s))
      ) ?? null;

    if (isAdmin) {
      if (selectedStoreId) return matchByStoreId(selectedStoreId) ?? stores[0] ?? null;
      const defaultChaha = stores.find(isChahaChillumCafe);
      if (defaultChaha) return defaultChaha;
      if (userProfile?.storeId) {
        return matchByStoreId(userProfile.storeId) ?? stores[0] ?? null;
      }
      return stores[0] ?? null;
    }

    if (userProfile?.storeId) {
      const direct = matchByStoreId(userProfile.storeId);
      if (direct) return direct;
    }

    // Fallback lookup by authenticated owner's email or 10-digit phone in `public.cafes` / `public.stores`
    const ownerEmail = authUser?.email?.trim().toLowerCase();
    if (ownerEmail) {
      const byEmail = stores.find((s) => s.ownerEmail?.trim().toLowerCase() === ownerEmail);
      if (byEmail) return byEmail;
    }
    const ownerPhone = sanitizePhone(userProfile?.phone || authUser?.phone || '');
    if (ownerPhone.length === 10) {
      const byPhone = stores.find((s) => sanitizePhone(s.phone) === ownerPhone);
      if (byPhone) return byPhone;
    }

    return null;
  }, [isAdmin, selectedStoreId, stores, userProfile?.storeId, userProfile?.phone, authUser?.email, authUser?.phone]);

  const belongsToActiveStore = (itemStoreId?: string | null) => {
    if (!activeStore) return false;
    if (!itemStoreId) return true;
    if (itemStoreId === activeStore.id) return true;
    if (activeStore.cafeId && itemStoreId === activeStore.cafeId) return true;
    if (isChahaChillumCafe(activeStore) && itemStoreId === DEFAULT_CAFE_STORE_ID) return true;
    return false;
  };

  const storeOrders = useMemo(() => {
    if (!activeStore) return [];
    return orders.filter((o) => {
      if (stores.length > 1 && !belongsToActiveStore(o.storeId)) return false;
      if (statusFilter === 'active') return o.status !== 'delivered' && o.status !== 'cancelled';
      if (statusFilter === 'all') return true;
      return o.status === statusFilter;
    });
  }, [orders, activeStore, stores.length, statusFilter]);

  const storeProducts = useMemo(() => {
    if (!activeStore) return [];
    return products.filter((p) => stores.length === 1 || belongsToActiveStore(p.storeId));
  }, [products, activeStore, stores.length]);

  const handleLogout = () => {
    void signOutAuth();
  };

  const handleToggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    if (next) playOrderBeepOnce();
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const validation = validateMenuImageFile(file);
    if (!validation.valid) {
      setFormError(validation.error || 'Only JPG, PNG, or WEBP images up to 2 MB are allowed.');
      setSelectedFile(null);
      e.target.value = '';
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
    const cleanName = sanitizeText(formState.name, 80);
    const cleanUnit = sanitizeText(formState.unit, 60) || '1 Serving';
    const priceNum = sanitizePrice(formState.price, 1, 20000);
    if (!cleanName) {
      setFormError('Enter a valid item name.');
      return;
    }
    if (priceNum === null) {
      setFormError('Enter a valid price in ₹ (1 – 20,000).');
      return;
    }

    setFormError('');
    setIsSavingItem(true);
    try {
      let finalImageUrl = formState.existingImageUrl;
      if (selectedFile) {
        const uploaded = await uploadMenuImage(selectedFile, activeStore.id);
        if (!uploaded.publicUrl) {
          setFormError(
            uploaded.errorMessage || 'Image upload blocked by storage security policy.'
          );
          return;
        }
        finalImageUrl = uploaded.publicUrl;
      }

      const slug = cleanName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 20);

      const productPayload: Product = {
        id: formState.id || `cafe-${slug || 'item'}-${Math.floor(100 + Math.random() * 900)}`,
        storeId: activeStore.id,
        category: sanitizeText(formState.category, 40) || 'Snacks',
        name: { en: cleanName, hi: cleanName },
        unit: { en: cleanUnit, hi: cleanUnit },
        price: priceNum,
        mrp: priceNum,
        emoji: '☕',
        imageUrl: finalImageUrl,
        bgTint: 'bg-[#FDF6EE]',
        isBestseller: false,
        inStock: formState.inStock,
        searchKeywords: [cleanName.toLowerCase(), formState.category.toLowerCase()],
      };

      const res = await saveProduct(productPayload);
      if (!res.ok) {
        setFormError(res.errorMessage || 'Unable to save menu item.');
        return;
      }
      setIsFormOpen(false);
      setFormState(EMPTY_MENU_FORM);
      setSelectedFile(null);
      setPreviewDataUrl('');
    } finally {
      setIsSavingItem(false);
    }
  };

  // ==================== UNASSIGNED STORE NOTICE ====================
  if (!activeStore) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md card-surface rounded-2xl p-6 space-y-4">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#6B7280] hover:text-[#111827]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Customer App
          </Link>
          <div className="w-11 h-11 rounded-xl bg-[#FFF7ED] text-[#EA580C] border border-orange-100 flex items-center justify-center">
            <Coffee className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-heading text-[19px] font-bold text-[#111827]">
              No Cafe Store Linked
            </h1>
            <p className="text-[13px] text-[#6B7280] mt-1 leading-relaxed">
              Your account has <span className="font-mono font-semibold">shop_owner</span> access,
              but no <span className="font-mono font-semibold">store_id</span> is assigned yet in{' '}
              <span className="font-mono">public.profiles</span>. Ask an Admin to link your cafe.
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full py-2.5 rounded-xl border border-[#E8ECF0] hover:bg-[#F5F7FA] text-[13px] font-semibold text-[#111827]"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  const displayStoreName =
    activeStore.name.en === 'Asho Town Cafe' ? 'ChahaChillum Cafe' : activeStore.name.en;

  const popupOrder =
    latestIncomingOrder &&
    (belongsToActiveStore(latestIncomingOrder.storeId) || stores.length === 1)
      ? latestIncomingOrder
      : null;

  const popupIsDefaulter = popupOrder
    ? Boolean(getCustomerByPhone(popupOrder.customerPhone)?.isDefaulter)
    : false;

  const pendingStoreOrders = orders.filter(
    (o) =>
      o.status === 'pending' &&
      (belongsToActiveStore(o.storeId) || stores.length <= 1)
  );

  // ==================== RESPONSIVE SHOPKEEPER WORKSPACE ====================
  return (
    <div className="pb-12">
      {/* Crisp White Sticky Partner Header */}
      <header className="sticky top-0 z-30 bg-white border-b border-[#E8ECF0] px-4 lg:px-6 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#FFF7ED] text-[#EA580C] border border-orange-100 flex items-center justify-center shrink-0">
              <Coffee className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-[#6B7280] leading-none">
                Cafe Partner Panel
              </p>
              <h1 className="font-heading text-[16px] font-bold text-[#111827] truncate mt-0.5">
                {displayStoreName}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isAdmin && stores.length > 1 && (
              <select
                value={activeStore.id}
                onChange={(e) => setSelectedStoreId(e.target.value)}
                aria-label="Select cafe store"
                className="rounded-full border border-[#E8ECF0] bg-white px-2.5 py-1.5 text-[12px] font-semibold text-[#111827]"
              >
                {stores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name.en === 'Asho Town Cafe' ? 'ChahaChillum Cafe' : s.name.en}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => void toggleStoreOpen(activeStore.id)}
              className={`px-3 py-1.5 rounded-full text-[12px] font-semibold border transition ${
                activeStore.isOpen
                  ? 'bg-[#F0FDF4] text-[#15803D] border-green-200'
                  : 'bg-[#FEF2F2] text-[#991B1B] border-red-200'
              }`}
            >
              {activeStore.isOpen ? '● Open' : '● Closed'}
            </button>

            <PushNotificationToggle
              role="cafe_owner"
              storeId={activeStore.id}
              phone={activeStore.phone}
              compact
            />

            <button
              type="button"
              onClick={handleToggleSound}
              className={`px-3 py-1.5 rounded-full text-[12px] font-semibold border inline-flex items-center gap-1.5 transition ${
                soundEnabled
                  ? 'bg-white text-[#111827] border-[#E8ECF0]'
                  : 'bg-[#F5F7FA] text-[#6B7280] border-[#E8ECF0]'
              }`}
            >
              {soundEnabled ? (
                <Volume2 className="w-3.5 h-3.5 text-[#15803D]" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" />
              )}
              <span>{soundEnabled ? 'Sound On' : 'Muted'}</span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              aria-label="Logout"
              className="w-8 h-8 rounded-full border border-[#E8ECF0] text-[#6B7280] hover:text-[#111827] flex items-center justify-center"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Clean Underline / Pill Tabs */}
        <div className="mt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('orders')}
            className={`px-4 py-2 rounded-xl text-[13px] font-semibold inline-flex items-center gap-1.5 transition ${
              tab === 'orders'
                ? 'bg-[#111827] text-white'
                : 'bg-[#F5F7FA] text-[#6B7280] hover:text-[#111827]'
            }`}
          >
            <ClipboardList className="w-4 h-4" />
            <span>
              Orders (
              {orders.filter((o) => o.status !== 'delivered' && o.status !== 'cancelled').length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setTab('menu')}
            className={`px-4 py-2 rounded-xl text-[13px] font-semibold inline-flex items-center gap-1.5 transition ${
              tab === 'menu'
                ? 'bg-[#111827] text-white'
                : 'bg-[#F5F7FA] text-[#6B7280] hover:text-[#111827]'
            }`}
          >
            <UtensilsCrossed className="w-4 h-4" />
            <span>Menu ({storeProducts.length})</span>
          </button>

          <Link
            to="/"
            className="ml-auto text-[12px] font-medium text-[#6B7280] hover:text-[#111827]"
          >
            Customer App →
          </Link>
        </div>
      </header>

      {/* Persistent Realtime Alert Banner & Looping Audio until all pending orders leave `pending` */}
      <PendingOrderAlertBanner
        pendingOrders={pendingStoreOrders}
        soundEnabled={soundEnabled}
        onToggleSound={handleToggleSound}
        onAcceptOrder={(orderId) => {
          dismissIncomingOrder();
          openAcceptPrompt(orderId);
        }}
        onViewPendingOrders={() => {
          setTab('orders');
          setStatusFilter('pending');
        }}
      />

      {/* ==================== ORDERS TAB ==================== */}
      {tab === 'orders' && (
        <div className="p-4 lg:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
              {(
                [
                  { id: 'active', label: 'Active' },
                  { id: 'pending', label: 'Pending' },
                  { id: 'accepted', label: 'Accepted' },
                  { id: 'preparing', label: 'Preparing' },
                  { id: 'ready', label: 'Ready' },
                  { id: 'picked_up', label: 'Picked Up' },
                  { id: 'delivered', label: 'Delivered' },
                  { id: 'all', label: 'All Orders' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  className={`px-3 py-1.5 rounded-full text-[12px] font-semibold border shrink-0 transition ${
                    statusFilter === f.id
                      ? 'bg-[#EA580C] text-white border-[#EA580C]'
                      : 'bg-white text-[#6B7280] border-[#E8ECF0] hover:text-[#111827]'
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
              className="px-3 py-1.5 rounded-full bg-white border border-[#E8ECF0] text-[12px] font-semibold text-[#111827] inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              Sync
            </button>
          </div>

          {storeOrders.length === 0 ? (
            <div className="card-surface rounded-2xl p-10 text-center text-[13px] text-[#6B7280]">
              No orders in this filter. Incoming orders pop up live automatically with sound alert.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {storeOrders.map((order) => {
                const flow = STATUS_META.find((s) => s.id === order.status) ?? STATUS_META[0];
                const isDefaulter = Boolean(getCustomerByPhone(order.customerPhone)?.isDefaulter);

                return (
                  <div
                    key={order.id}
                    className={`card-surface rounded-2xl p-4 flex flex-col justify-between gap-3 ${
                      order.status === 'pending' ? 'border-[#EA580C]' : ''
                    }`}
                  >
                    <div className="space-y-3">
                      {order.scheduledFor && (
                        <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-3 py-2 text-[12px] font-bold text-indigo-800 flex items-center gap-2">
                          <CalendarClock className="w-4 h-4 shrink-0 text-indigo-600" />
                          <span>SCHEDULED: {formatScheduledFor(order.scheduledFor)}</span>
                        </div>
                      )}
                      {/* Order ID + Pills + Total */}
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-heading text-[14px] font-bold text-[#111827]">
                              {order.id}
                            </span>
                            <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${flow.cls}`}>
                              {flow.label}
                            </span>
                            {order.prep_time_minutes != null && (
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 tabular-nums">
                                Prep: {order.prep_time_minutes} min
                              </span>
                            )}
                            {isDefaulter && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA] inline-flex items-center gap-0.5">
                                <AlertTriangle className="w-2.5 h-2.5" />
                                DEFAULTER
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#6B7280] mt-1">
                            {order.createdAt} •{' '}
                            <span className="uppercase font-semibold text-[#111827]">
                              {order.paymentMode}
                              {order.paymentStatus === 'paid' ? ' (PAID)' : ''}
                            </span>
                          </p>
                        </div>
                        <span className="font-heading text-[16px] font-bold text-[#111827] tabular-nums">
                          ₹{order.total}
                        </span>
                      </div>

                      {/* Customer Contact + Village */}
                      <div className="bg-[#F5F7FA] rounded-xl p-3 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[13px] font-semibold text-[#111827] truncate">
                            {order.customerName}
                          </span>
                          <a
                            href={`tel:${order.customerPhone}`}
                            className="shrink-0 px-2.5 py-1 rounded-lg bg-[#F0FDF4] border border-green-200 text-[#15803D] text-[11px] font-semibold inline-flex items-center gap-1"
                          >
                            <Phone className="w-3 h-3" />
                            {order.customerPhone}
                          </a>
                        </div>
                        <p className="text-[12px] text-[#6B7280] flex items-start gap-1">
                          <MapPin className="w-3.5 h-3.5 text-[#EA580C] shrink-0 mt-0.5" />
                          <span>
                            <strong className="text-[#111827]">
                              {order.addressName || order.villageName.en}
                            </strong>{' '}
                            — {order.landmark}
                          </span>
                        </p>
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          {order.customerLat != null && order.customerLng != null && (
                            <a
                              href={buildGoogleMapsUrl(order.customerLat, order.customerLng)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[11px] font-semibold text-[#EA580C] hover:underline"
                            >
                              Customer Live Map →
                            </a>
                          )}
                          {order.upiRef && (
                            <span className="text-[10px] font-mono bg-white px-2 py-0.5 rounded border border-[#E8ECF0] text-[#111827]">
                              UTR: {order.upiRef}
                            </span>
                          )}
                          {order.paymentProofUrl && (
                            <a
                              href={order.paymentProofUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[11px] font-semibold text-[#15803D] hover:underline"
                            >
                              View UPI Screenshot →
                            </a>
                          )}
                        </div>
                      </div>

                      {/* Items List */}
                      <div className="space-y-1 text-[13px] pt-1 border-t border-[#E8ECF0] tabular-nums">
                        {order.items.map((it) => (
                          <div key={`${order.id}-${it.productId}`} className="flex justify-between">
                            <span className="text-[#111827]">
                              {it.name.en} × {it.quantity}
                            </span>
                            <span className="font-semibold text-[#111827]">
                              ₹{it.price * it.quantity}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Footer Controls: Assign Rider + 1-Tap Status */}
                    <div className="space-y-2 pt-2 border-t border-[#E8ECF0]">
                      <div className="flex items-center gap-2">
                        <Bike className="w-4 h-4 text-[#6B7280] shrink-0" />
                        <select
                          value={order.deliveryPartnerId || ''}
                          onChange={(e) =>
                            void assignOrderDeliveryPartner(order.id, e.target.value || null)
                          }
                          aria-label={`Assign delivery boy for ${order.id}`}
                          className="flex-1 rounded-xl border border-[#E8ECF0] bg-white px-2.5 py-2 text-[12px] font-medium text-[#111827] focus:outline-none focus:border-[#EA580C]"
                        >
                          <option value="">Assign Delivery Boy</option>
                          {deliveryPartners
                            .filter((dp) => dp.isActive)
                            .map((dp) => (
                              <option key={dp.id} value={dp.id}>
                                {dp.name} (★ {dp.avgRating.toFixed(1)})
                              </option>
                            ))}
                        </select>
                      </div>

                      {order.status !== 'delivered' && order.status !== 'cancelled' && (
                        <div className="flex items-center gap-2">
                          {flow.nextStatus && (
                            <button
                              type="button"
                              onClick={() => {
                                if (flow.nextStatus === 'accepted') {
                                  openAcceptPrompt(order.id);
                                } else {
                                  void updateOrderStatus(order.id, flow.nextStatus!);
                                }
                              }}
                              className="flex-1 py-2.5 px-3 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                              <span>{flow.nextLabel}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void updateOrderStatus(order.id, 'cancelled')}
                            className="px-3 py-2.5 rounded-xl border border-[#E8ECF0] hover:bg-[#FEF2F2] hover:border-[#FECACA] text-[#991B1B] text-[12px] font-semibold transition"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ==================== MENU TAB ==================== */}
      {tab === 'menu' && (
        <div className="p-4 lg:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-heading text-[16px] font-bold text-[#111827]">
              Cafe Menu ({storeProducts.length})
            </h2>
            <button
              type="button"
              onClick={openAddItem}
              className="px-4 py-2 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 transition"
            >
              <Plus className="w-4 h-4" />
              Add Item
            </button>
          </div>

          {isFormOpen && (
            <form
              onSubmit={(e) => void handleSaveMenuItem(e)}
              className="card-surface rounded-2xl p-5 space-y-3.5 max-w-xl border-[#EA580C]/40"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-heading text-[15px] font-bold text-[#111827]">
                  {formState.id ? 'Edit Menu Item' : 'Add New Menu Item'}
                </h3>
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="w-7 h-7 rounded-full bg-[#F5F7FA] flex items-center justify-center text-[#6B7280]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#6B7280] mb-1">
                    Item Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={formState.name}
                    onChange={(e) => setFormState((s) => ({ ...s, name: e.target.value }))}
                    placeholder="e.g., Paneer Momos"
                    className="w-full rounded-xl border border-[#E8ECF0] px-3 py-2 text-[13px] focus:outline-none focus:border-[#EA580C]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#6B7280] mb-1">
                    Price (₹) *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={formState.price}
                    onChange={(e) => setFormState((s) => ({ ...s, price: e.target.value }))}
                    placeholder="60"
                    className="w-full rounded-xl border border-[#E8ECF0] px-3 py-2 text-[13px] font-semibold focus:outline-none focus:border-[#EA580C]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#6B7280] mb-1">
                    Category
                  </label>
                  <select
                    value={formState.category}
                    onChange={(e) => setFormState((s) => ({ ...s, category: e.target.value }))}
                    className="w-full rounded-xl border border-[#E8ECF0] bg-white px-3 py-2 text-[13px] font-medium"
                  >
                    {CAFE_MENU_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#6B7280] mb-1">
                    Serving Unit
                  </label>
                  <input
                    type="text"
                    value={formState.unit}
                    onChange={(e) => setFormState((s) => ({ ...s, unit: e.target.value }))}
                    placeholder="8 Pieces / 1 Cup"
                    className="w-full rounded-xl border border-[#E8ECF0] px-3 py-2 text-[13px]"
                  />
                </div>
              </div>

              {/* Direct Image Upload from Phone Camera/Gallery -> Supabase Storage `menu-images` */}
              <div>
                <label className="block text-[12px] font-medium text-[#6B7280] mb-1.5">
                  Item Photo (JPG, PNG, WEBP • Max 2 MB)
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFilePick}
                  className="hidden"
                />
                {previewDataUrl ? (
                  <div className="relative rounded-xl overflow-hidden border border-[#E8ECF0] bg-[#F5F7FA]">
                    <img src={previewDataUrl} alt="Preview" className="w-full h-36 object-cover" />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="absolute bottom-2.5 right-2.5 px-3 py-1.5 rounded-lg bg-[#111827]/85 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      Change Photo
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full py-5 rounded-xl border border-dashed border-slate-300 bg-[#F5F7FA] hover:bg-[#FFF7ED] hover:border-[#EA580C] text-[#6B7280] hover:text-[#EA580C] text-[12px] font-semibold flex flex-col items-center gap-1.5 transition"
                  >
                    <Camera className="w-5 h-5" />
                    <span>Upload Photo from Phone / Gallery</span>
                  </button>
                )}
              </div>

              <label className="inline-flex items-center gap-2 text-[13px] font-medium text-[#111827] cursor-pointer">
                <input
                  type="checkbox"
                  checked={formState.inStock}
                  onChange={(e) => setFormState((s) => ({ ...s, inStock: e.target.checked }))}
                  className="w-4 h-4 accent-[#15803D]"
                />
                Available (In Stock)
              </label>

              {formError && (
                <p className="text-[12px] text-[#991B1B] bg-[#FEF2F2] px-3 py-2 rounded-xl">
                  {formError}
                </p>
              )}

              <button
                type="submit"
                disabled={isSavingItem}
                className="w-full py-2.5 rounded-xl bg-[#15803D] hover:bg-[#166534] disabled:opacity-60 text-white text-[13px] font-semibold inline-flex items-center justify-center gap-2"
              >
                {isSavingItem && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{isSavingItem ? 'Uploading & Saving...' : formState.id ? 'Update Item' : 'Add to Menu'}</span>
              </button>
            </form>
          )}

          {/* Responsive Menu Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {storeProducts.map((item) => {
              const available = item.inStock !== false;
              const isToggling = togglingItemId === item.id;
              return (
                <div
                  key={item.id}
                  className={`card-surface rounded-2xl p-3.5 flex items-center justify-between gap-3 transition ${
                    available ? '' : 'bg-[#FAFBFD] opacity-75'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-12 h-12 rounded-xl bg-[#FDF6EE] border border-[#E8ECF0] flex items-center justify-center text-xl shrink-0 overflow-hidden ${
                        available ? '' : 'grayscale opacity-65'
                      }`}
                    >
                      {item.imageUrl ? (
                        <img src={item.imageUrl} alt={item.name.en} className="w-full h-full object-cover" />
                      ) : (
                        item.emoji
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="font-heading text-[14px] font-bold text-[#111827] truncate">
                        {item.name.en}
                      </p>
                      <p className="text-[12px] text-[#6B7280] tabular-nums">
                        ₹{item.price} • {item.category}
                      </p>
                      <span
                        className={`inline-block mt-1 text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                          available
                            ? 'bg-[#F0FDF4] text-[#15803D] border border-green-200/70'
                            : 'bg-[#FEF2F2] text-[#991B1B] border border-red-200/70'
                        }`}
                      >
                        {available ? 'In Stock' : 'Out of Stock'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={available}
                      aria-label={`Mark ${item.name.en} ${available ? 'Out of Stock' : 'In Stock'}`}
                      title={available ? 'In Stock — click to mark Out of Stock' : 'Out of Stock — click to mark In Stock'}
                      disabled={isToggling}
                      onClick={async () => {
                        setTogglingItemId(item.id);
                        try {
                          await toggleProductStock(item.id);
                        } finally {
                          setTogglingItemId(null);
                        }
                      }}
                      className={`w-11 h-6 rounded-full transition relative disabled:opacity-60 ${
                        available ? 'bg-[#15803D]' : 'bg-slate-300'
                      }`}
                    >
                      <span
                        className={`block w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                          available ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditItem(item)}
                      aria-label={`Edit ${item.name.en}`}
                      className="w-8 h-8 rounded-lg border border-[#E8ECF0] hover:bg-[#F5F7FA] text-[#111827] flex items-center justify-center"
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
                        className="px-2 py-1.5 rounded-lg bg-[#DC2626] text-white text-[11px] font-semibold"
                      >
                        Delete?
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        aria-label={`Delete ${item.name.en}`}
                        className="w-8 h-8 rounded-lg border border-[#E8ECF0] hover:bg-[#FEF2F2] text-[#DC2626] flex items-center justify-center"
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

      <NewOrderAlertModal
        order={popupOrder}
        isDefaulter={popupIsDefaulter}
        soundEnabled={soundEnabled}
        manageAudio={false}
        onToggleSound={handleToggleSound}
        onAccept={(orderId) => {
          dismissIncomingOrder();
          openAcceptPrompt(orderId);
        }}
        onViewOnly={() => {
          dismissIncomingOrder();
          setTab('orders');
        }}
      />

      {/* Accept Order Preparation Time Prompt */}
      {acceptingOrderId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/55 backdrop-blur-[2px] p-4">
          <form
            noValidate
            onSubmit={(e) => void handleConfirmAcceptOrder(e)}
            className="w-full max-w-[340px] bg-white rounded-2xl shadow-xl border border-[#E8ECF0] overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#E8ECF0] flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#15803D]">
                  Accept Order
                </p>
                <h2 className="font-heading text-[16px] font-bold text-[#111827]">
                  {acceptingOrderId}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setAcceptingOrderId(null)}
                className="w-8 h-8 rounded-full bg-[#F5F7FA] hover:bg-slate-200 text-[#111827] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3">
              <div>
                <label
                  htmlFor="prep-time-input"
                  className="block text-[12px] font-semibold text-[#111827] mb-1.5"
                >
                  Preparation Time (minutes) *
                </label>
                <input
                  id="prep-time-input"
                  type="number"
                  min={1}
                  max={120}
                  step={1}
                  autoFocus
                  value={prepTimeInput}
                  onChange={(e) => {
                    setPrepTimeInput(e.target.value);
                    if (prepTimeError) setPrepTimeError('');
                  }}
                  placeholder="15"
                  className="w-full rounded-xl border border-[#E8ECF0] bg-white px-3.5 py-2.5 text-[15px] font-semibold text-[#111827] tabular-nums focus:outline-none focus:border-[#15803D]"
                />
                <p className="text-[11px] text-[#6B7280] mt-1">
                  Enter a whole number between 1 and 120 minutes.
                </p>
              </div>

              {prepTimeError && (
                <p
                  role="alert"
                  className="text-[12px] font-medium text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-3 py-2"
                >
                  {prepTimeError}
                </p>
              )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setAcceptingOrderId(null)}
                  className="flex-1 py-2.5 rounded-xl border border-[#E8ECF0] hover:bg-[#F5F7FA] text-[#111827] text-[13px] font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isAcceptingOrder}
                  className="flex-1 py-2.5 rounded-xl bg-[#15803D] hover:bg-[#166534] disabled:opacity-60 text-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  {isAcceptingOrder && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Confirm</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

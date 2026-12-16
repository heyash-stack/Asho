import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Bike,
  CalendarClock,
  Camera,
  CheckCircle2,
  ClipboardList,
  Coffee,
  ExternalLink,
  Eye,
  Loader2,
  LogOut,
  MapPin,
  MessageCircle,
  PackagePlus,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  ShieldCheck,
  Star,
  Store as StoreIcon,
  Tag,
  Trash2,
  Truck,
  UserCheck,
  Users,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CAFE_MENU_CATEGORIES } from '../data/cafeCatalog';
import { isChahaChillumCafe, uploadMenuImage } from '../lib/supabaseService';
import { CustomOrderStatus, OrderStatus, Product, PromoDiscountType, Store } from '../types';
import { NewOrderAlertModal } from '../components/NewOrderAlertModal';
import { PendingOrderAlertBanner } from '../components/PendingOrderAlertBanner';
import { playOrderBeepOnce } from '../utils/soundAlert';
import { buildGoogleMapsUrl } from '../config/cafeLocation';
import { buildCustomerStatusUpdateUrl } from '../utils/whatsapp';
import { formatScheduledFor } from '../utils/schedule';
import {
  sanitizePhone,
  sanitizePrice,
  sanitizeText,
  validateMenuImageFile,
} from '../utils/sanitize';

const ORDER_STATUSES: { id: OrderStatus; label: string; cls: string }[] = [
  { id: 'pending', label: 'Pending', cls: 'bg-[#FFF7ED] text-[#C2410C]' },
  { id: 'accepted', label: 'Accepted', cls: 'bg-blue-50 text-blue-700' },
  { id: 'picked_up', label: 'Picked Up', cls: 'bg-indigo-50 text-indigo-700' },
  { id: 'delivered', label: 'Delivered', cls: 'bg-[#F0FDF4] text-[#15803D]' },
  { id: 'cancelled', label: 'Cancelled', cls: 'bg-[#FEF2F2] text-[#991B1B]' },
];

const CUSTOM_ORDER_STATUSES: { id: CustomOrderStatus; label: string; cls: string }[] = [
  { id: 'pending', label: 'Pending', cls: 'bg-[#FFF7ED] text-[#C2410C]' },
  { id: 'confirmed', label: 'Fee Confirmed', cls: 'bg-blue-50 text-blue-700' },
  { id: 'assigned', label: 'Rider Assigned', cls: 'bg-indigo-50 text-indigo-700' },
  { id: 'picked_up', label: 'Picked Up', cls: 'bg-purple-50 text-purple-700' },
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
    userProfiles,
    partnerRegistrations,
    customOrders,
    promoCodes,
    customerRatings,
    appSettings,
    latestIncomingOrder,
    dismissIncomingOrder,
    getCustomerByPhone,
    updateOrderStatus,
    assignOrderDeliveryPartner,
    assignOrderStore,
    updateOrderPaymentStatus,
    updateCustomOrder,
    refreshCustomOrdersFromSupabase,
    createPromoCode,
    togglePromoCode,
    deletePromoCode,
    refreshPromoCodesFromSupabase,
    refreshOrdersFromSupabase,
    refreshAdminData,
    setActiveTrackerOrderId,
    toggleStoreOpen,
    saveStore,
    removeCafe,
    saveProduct,
    deleteProduct,
    toggleProductStock,
    saveDeliveryPartner,
    deleteDeliveryPartner,
    toggleCustomerDefaulter,
    activeCafeCoords,
    toggleGlobalFreeDelivery,
    updateCafeLocation,
    updateUserPrivileges,
    reviewPartnerRegistration,
    catalogSource,
    authUser,
    signOutAuth,
    showToast,
  } = useApp();

  const [tab, setTab] = useState<'orders' | 'custom' | 'promos' | 'stores' | 'delivery' | 'users' | 'approvals'>('orders');
  const [customFilter, setCustomFilter] = useState<CustomOrderStatus | 'all'>('all');
  const [feeDrafts, setFeeDrafts] = useState<Record<string, string>>({});
  const [savingFeeId, setSavingFeeId] = useState<string | null>(null);
  const [promoDraft, setPromoDraft] = useState<{
    code: string;
    discountType: PromoDiscountType;
    discountValue: string;
    minOrderValue: string;
    maxUses: string;
    firstOrderOnly: boolean;
    isActive: boolean;
  }>({
    code: '',
    discountType: 'flat',
    discountValue: '20',
    minOrderValue: '99',
    maxUses: '',
    firstOrderOnly: false,
    isActive: true,
  });
  const [promoError, setPromoError] = useState('');
  const [isSavingPromo, setIsSavingPromo] = useState(false);
  const [regFilter, setRegFilter] = useState<'pending' | 'approved' | 'rejected' | 'all'>('pending');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [villageFilter, setVillageFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'all'>('all');
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [storeFormOpen, setStoreFormOpen] = useState(false);
  const [cafeToRemove, setCafeToRemove] = useState<Store | null>(null);
  const [isRemovingCafe, setIsRemovingCafe] = useState(false);
  const [storeDraft, setStoreDraft] = useState({
    id: '',
    name: '',
    ownerName: '',
    ownerEmail: '',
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
  const [menuError, setMenuError] = useState('');
  const [isSavingMenu, setIsSavingMenu] = useState(false);

  const [dpForm, setDpForm] = useState({ name: '', phone: '' });
  const [dpError, setDpError] = useState('');

  const [flagPhone, setFlagPhone] = useState('');
  const [flagName, setFlagName] = useState('');
  const [flagReason, setFlagReason] = useState('');

  const [latDraft, setLatDraft] = useState<string>(() => String(activeCafeCoords.lat));
  const [lngDraft, setLngDraft] = useState<string>(() => String(activeCafeCoords.lng));
  const [coordsError, setCoordsError] = useState('');
  const [isSavingCoords, setIsSavingCoords] = useState(false);

  useEffect(() => {
    setLatDraft(String(activeCafeCoords.lat));
    setLngDraft(String(activeCafeCoords.lng));
  }, [activeCafeCoords.lat, activeCafeCoords.lng]);

  const handleSaveCafeCoords = async (e: React.FormEvent) => {
    e.preventDefault();
    const lat = Number(latDraft);
    const lng = Number(lngDraft);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      setCoordsError('Enter valid coordinates (Latitude -90..90, Longitude -180..180).');
      return;
    }
    setCoordsError('');
    setIsSavingCoords(true);
    try {
      const res = await updateCafeLocation(lat, lng);
      if (!res.ok) setCoordsError(res.errorMessage || 'Could not update coordinates.');
    } finally {
      setIsSavingCoords(false);
    }
  };

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (villageFilter !== 'all' && o.villageId !== villageFilter) return false;
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      return true;
    });
  }, [orders, villageFilter, statusFilter]);

  const pendingAdminOrders = useMemo(
    () => orders.filter((o) => o.status === 'pending'),
    [orders]
  );

  const filteredCustomOrders = useMemo(() => {
    if (customFilter === 'all') return customOrders;
    return customOrders.filter((c) => c.status === customFilter);
  }, [customOrders, customFilter]);

  const pendingRegsCount = useMemo(
    () => partnerRegistrations.filter((r) => r.status === 'pending').length,
    [partnerRegistrations]
  );

  const filteredRegistrations = useMemo(() => {
    if (regFilter === 'all') return partnerRegistrations;
    return partnerRegistrations.filter((r) => r.status === regFilter);
  }, [partnerRegistrations, regFilter]);

  const handleSaveStoreForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = sanitizeText(storeDraft.name, 80);
    if (!cleanName) return;
    const cleanPhone = sanitizePhone(storeDraft.phone) || '7037313650';
    const cleanAddr = sanitizeText(storeDraft.address, 160) || 'Main Market, Awala Kot';
    const slug = cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 20);

    const payload: Store = {
      id: storeDraft.id || `cafe-${slug}-${Math.floor(100 + Math.random() * 900)}`,
      category: 'cafe',
      name: { en: cleanName, hi: cleanName },
      ownerName: sanitizeText(storeDraft.ownerName, 80) || 'Cafe Owner',
      ownerEmail: sanitizeText(storeDraft.ownerEmail, 120) || 'cafe@asho.in',
      address: {
        en: cleanAddr,
        hi: cleanAddr,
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
    const cleanName = sanitizeText(menuDraft.name, 80);
    const cleanUnit = sanitizeText(menuDraft.unit, 60) || '1 Serving';
    const priceNum = sanitizePrice(menuDraft.price, 1, 20000);
    if (!cleanName || priceNum === null) {
      setMenuError('Enter a valid item name and price (₹1 – ₹20,000).');
      return;
    }

    setMenuError('');
    setIsSavingMenu(true);
    try {
      let imageUrl = menuDraft.existingImageUrl || undefined;
      if (menuFile) {
        const uploaded = await uploadMenuImage(menuFile, menuDraft.storeId || activeCafeStore.id);
        if (!uploaded.publicUrl) {
          setMenuError(uploaded.errorMessage || 'Image upload rejected by storage policy.');
          return;
        }
        imageUrl = uploaded.publicUrl;
      }

      const slug = cleanName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 20);

      const prod: Product = {
        id: menuDraft.id || `cafe-${slug}-${Math.floor(100 + Math.random() * 900)}`,
        storeId: menuDraft.storeId || activeCafeStore.id,
        category: sanitizeText(menuDraft.category, 40) || 'Snacks',
        name: { en: cleanName, hi: cleanName },
        unit: { en: cleanUnit, hi: cleanUnit },
        price: priceNum,
        mrp: priceNum,
        emoji: '☕',
        imageUrl,
        bgTint: 'bg-[#FDF6EE]',
        inStock: menuDraft.inStock,
        searchKeywords: [cleanName.toLowerCase(), menuDraft.category.toLowerCase()],
      };

      const res = await saveProduct(prod);
      if (!res.ok) {
        setMenuError(res.errorMessage || 'Unable to save menu item.');
        return;
      }
      setMenuFormOpen(false);
      setMenuFile(null);
      setMenuPreview('');
    } finally {
      setIsSavingMenu(false);
    }
  };

  const handleAddDeliveryBoy = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = sanitizeText(dpForm.name, 80);
    const cleanPhone = sanitizePhone(dpForm.phone);
    if (!cleanName || cleanPhone.length !== 10) {
      setDpError('Enter rider name and valid 10-digit phone number.');
      return;
    }
    setDpError('');
    await saveDeliveryPartner({
      name: cleanName,
      phone: cleanPhone,
      avgRating: 5.0,
      totalRatings: 0,
      isActive: true,
    });
    setDpForm({ name: '', phone: '' });
  };

  const handleManualFlagDefaulter = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = sanitizePhone(flagPhone);
    if (clean.length !== 10) {
      showToast('Enter a valid 10-digit phone number.');
      return;
    }
    await toggleCustomerDefaulter(
      clean,
      sanitizeText(flagName, 80) || 'Customer',
      true,
      sanitizeText(flagReason, 200) || 'Flagged by Admin'
    );
    setFlagPhone('');
    setFlagName('');
    setFlagReason('');
  };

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
                DB-Verified Admin • {authUser?.email || authUser?.phone || 'Authorized'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Admin-Only Global Free Delivery Toggle */}
            <button
              type="button"
              onClick={() => void toggleGlobalFreeDelivery(!appSettings.freeDeliveryEnabled)}
              className={`px-3 py-1.5 rounded-full border text-[12px] font-semibold inline-flex items-center gap-1.5 transition ${
                appSettings.freeDeliveryEnabled
                  ? 'bg-[#F0FDF4] text-[#15803D] border-green-200'
                  : 'bg-[#F5F7FA] text-[#6B7280] border-[#E8ECF0] hover:text-[#111827]'
              }`}
            >
              <Truck className="w-3.5 h-3.5" />
              <span>
                {appSettings.freeDeliveryEnabled
                  ? 'Free Delivery: ON'
                  : `Delivery: ₹${appSettings.deliveryRatePerKm}/km`}
              </span>
            </button>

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

            <button
              type="button"
              onClick={() => void signOutAuth()}
              className="px-3 py-1.5 rounded-full border border-[#E8ECF0] text-[#6B7280] hover:text-[#111827] text-[12px] font-semibold inline-flex items-center gap-1"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>

            <Link
              to="/"
              className="text-[12px] font-medium text-[#6B7280] hover:text-[#111827] pl-1"
            >
              App →
            </Link>
          </div>
        </div>

        {/* 7 Clean Responsive Navigation Tabs */}
        <div className="mt-3 flex items-center gap-2 overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'orders', label: 'Orders', icon: ClipboardList, count: orders.length },
              { id: 'custom', label: 'Kuch Bhi', icon: PackagePlus, count: customOrders.length },
              { id: 'promos', label: 'Promo Codes', icon: Tag, count: promoCodes.length },
              { id: 'stores', label: 'Cafe & Menu', icon: Coffee, count: stores.length },
              { id: 'delivery', label: 'Delivery Boys', icon: Bike, count: deliveryPartners.length },
              {
                id: 'users',
                label: 'Users & COD',
                icon: Users,
                count: userProfiles.length + customers.length,
              },
              {
                id: 'approvals',
                label: 'Partner Approvals',
                icon: UserCheck,
                count: pendingRegsCount,
              },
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

      {/* Persistent Realtime Alert Banner & Looping Audio until all pending orders leave `pending` */}
      <PendingOrderAlertBanner
        pendingOrders={pendingAdminOrders}
        soundEnabled={soundEnabled}
        onToggleSound={() => {
          const next = !soundEnabled;
          setSoundEnabled(next);
          if (next) playOrderBeepOnce();
        }}
        onAcceptOrder={(orderId) => {
          void updateOrderStatus(orderId, 'accepted');
          dismissIncomingOrder();
        }}
        onViewPendingOrders={() => {
          setTab('orders');
          setStatusFilter('pending');
        }}
      />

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
                  const assignedPartner = order.deliveryPartnerId
                    ? deliveryPartners.find((dp) => dp.id === order.deliveryPartnerId)
                    : undefined;
                  const waPartner = order.rider?.name
                    ? { name: order.rider.name, phone: order.rider.phone }
                    : assignedPartner
                    ? { name: assignedPartner.name, phone: assignedPartner.phone }
                    : null;

                  return (
                    <div
                      key={order.id}
                      className="card-surface rounded-2xl p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-3">
                        {order.scheduledFor && (
                          <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-3 py-2 text-[12px] font-bold text-indigo-800 flex items-center gap-2">
                            <CalendarClock className="w-4 h-4 shrink-0 text-indigo-600" />
                            <span>SCHEDULED: {formatScheduledFor(order.scheduledFor)}</span>
                          </div>
                        )}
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
                          {(order.customerLat != null || order.upiRef || order.paymentProofUrl) && (
                            <div className="flex flex-wrap items-center gap-2 pt-0.5">
                              {order.customerLat != null && order.customerLng != null && (
                                <a
                                  href={buildGoogleMapsUrl(order.customerLat, order.customerLng)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-[11px] font-semibold text-[#EA580C] hover:underline"
                                >
                                  Customer GPS Map →
                                </a>
                              )}
                              {order.upiRef && (
                                <span className="text-[10px] font-mono bg-white px-1.5 py-0.5 rounded border border-[#E8ECF0] text-[#111827]">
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
                                  UPI Screenshot →
                                </a>
                              )}
                            </div>
                          )}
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

                        <a
                          href={buildCustomerStatusUpdateUrl(order, waPartner)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full py-2 rounded-xl bg-[#25D366] hover:bg-[#1EBE5A] text-white text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition"
                        >
                          <MessageCircle className="w-4 h-4" />
                          <span>Send WhatsApp Update</span>
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ==================== TAB: KUCH BHI MANGWAO (CUSTOM ORDERS) ==================== */}
        {tab === 'custom' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(['all', 'pending', 'confirmed', 'assigned', 'picked_up', 'delivered', 'cancelled'] as const).map(
                  (st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setCustomFilter(st)}
                      className={`px-3 py-1.5 rounded-full text-[12px] font-semibold border capitalize transition ${
                        customFilter === st
                          ? 'bg-[#111827] text-white border-[#111827]'
                          : 'bg-white text-[#6B7280] border-[#E8ECF0]'
                      }`}
                    >
                      {st.replace('_', ' ')}
                    </button>
                  )
                )}
              </div>

              <button
                type="button"
                onClick={async () => {
                  setIsRefreshing(true);
                  await refreshCustomOrdersFromSupabase();
                  setIsRefreshing(false);
                }}
                className="px-3 py-2 rounded-xl border border-[#E8ECF0] bg-white text-[12px] font-semibold text-[#111827] inline-flex items-center gap-1"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>

            {filteredCustomOrders.length === 0 ? (
              <div className="card-surface rounded-2xl p-10 text-center text-[13px] text-[#6B7280]">
                No &quot;Kuch Bhi Mangwao&quot; custom requests found.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {filteredCustomOrders.map((req) => {
                  const stMeta =
                    CUSTOM_ORDER_STATUSES.find((s) => s.id === req.status) ??
                    CUSTOM_ORDER_STATUSES[0];
                  const feeVal =
                    feeDrafts[req.id] !== undefined
                      ? feeDrafts[req.id]
                      : req.estimatedFee != null
                      ? String(req.estimatedFee)
                      : '';
                  const createdLabel = new Date(req.createdAt).toLocaleString('en-IN', {
                    day: 'numeric',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  });

                  return (
                    <div
                      key={req.id}
                      className="card-surface rounded-2xl p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-heading text-[13px] font-bold text-[#111827] font-mono">
                                #{req.id.slice(0, 8)}
                              </span>
                              <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${stMeta.cls}`}>
                                {stMeta.label}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#6B7280] mt-0.5">{createdLabel}</p>
                          </div>
                          <span className="font-heading text-[15px] font-bold text-[#15803D] tabular-nums shrink-0">
                            {req.estimatedFee != null ? `₹${req.estimatedFee}` : 'Fee TBD'}
                          </span>
                        </div>

                        <div className="bg-[#F5F7FA] rounded-xl p-3 space-y-2 text-[12px]">
                          {(req.customerName || req.customerPhone) && (
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-[#111827] truncate">
                                {req.customerName || 'Customer'}
                              </span>
                              {req.customerPhone && (
                                <a
                                  href={`tel:${req.customerPhone}`}
                                  className="px-2.5 py-1 rounded-lg bg-[#F0FDF4] border border-green-200 text-[#15803D] text-[11px] font-semibold inline-flex items-center gap-1 shrink-0"
                                >
                                  <Phone className="w-3 h-3" />
                                  {req.customerPhone}
                                </a>
                              )}
                            </div>
                          )}

                          <div className="space-y-1">
                            <p className="text-[#6B7280]">
                              <strong className="text-[#111827]">Pickup:</strong> {req.pickupLocation}
                            </p>
                            <p className="text-[#6B7280] flex items-start gap-1">
                              <MapPin className="w-3.5 h-3.5 text-[#EA580C] shrink-0 mt-0.5" />
                              <span>
                                <strong className="text-[#111827]">Deliver:</strong>{' '}
                                {req.deliveryAddress}
                              </span>
                            </p>
                          </div>

                          <div className="pt-2 border-t border-[#E8ECF0]">
                            <p className="text-[11px] font-semibold text-[#6B7280] uppercase">
                              Requested Items
                            </p>
                            <p className="text-[#111827] mt-0.5 whitespace-pre-wrap leading-relaxed">
                              {req.itemDescription}
                            </p>
                          </div>

                          {req.imageUrl && (
                            <div className="pt-2 border-t border-[#E8ECF0] space-y-1.5">
                              <a
                                href={req.imageUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="block rounded-xl overflow-hidden border border-[#E8ECF0] bg-white"
                              >
                                <img
                                  src={req.imageUrl}
                                  alt="Customer list"
                                  className="w-full h-32 object-cover hover:opacity-95 transition"
                                />
                              </a>
                              <a
                                href={req.imageUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[11px] font-semibold text-[#EA580C] hover:underline inline-flex items-center gap-1"
                              >
                                <span>Open List Photo</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Admin Controls: Set Fee, Assign Delivery Partner, Update Status */}
                      <div className="space-y-2 pt-2 border-t border-[#E8ECF0]">
                        <div className="flex items-center gap-1.5">
                          <div className="relative flex-1">
                            <span className="absolute left-2.5 top-2 text-[12px] font-semibold text-[#6B7280]">
                              ₹
                            </span>
                            <input
                              type="number"
                              min={0}
                              max={10000}
                              value={feeVal}
                              onChange={(e) =>
                                setFeeDrafts((prev) => ({ ...prev, [req.id]: e.target.value }))
                              }
                              placeholder="Set delivery fee"
                              aria-label="Estimated delivery fee"
                              className="w-full rounded-xl border border-[#E8ECF0] bg-white pl-6 pr-2.5 py-2 text-[12px] font-semibold tabular-nums focus:outline-none focus:border-[#EA580C]"
                            />
                          </div>
                          <button
                            type="button"
                            disabled={savingFeeId === req.id || feeVal.trim() === ''}
                            onClick={async () => {
                              const parsed = Number(feeVal);
                              if (!Number.isFinite(parsed) || parsed < 0) {
                                showToast('Enter a valid non-negative fee.');
                                return;
                              }
                              setSavingFeeId(req.id);
                              try {
                                await updateCustomOrder(req.id, {
                                  estimatedFee: Math.round(parsed),
                                  ...(req.status === 'pending' ? { status: 'confirmed' } : {}),
                                });
                              } finally {
                                setSavingFeeId(null);
                              }
                            }}
                            className="px-3 py-2 rounded-xl bg-[#15803D] hover:bg-[#166534] disabled:opacity-50 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0"
                          >
                            {savingFeeId === req.id && <Loader2 className="w-3 h-3 animate-spin" />}
                            <span>Set Fee</span>
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5">
                          <select
                            value={req.deliveryPartnerId || ''}
                            onChange={(e) => {
                              const nextRiderId = e.target.value || null;
                              void updateCustomOrder(req.id, {
                                deliveryPartnerId: nextRiderId,
                                ...(nextRiderId &&
                                (req.status === 'pending' || req.status === 'confirmed')
                                  ? { status: 'assigned' }
                                  : {}),
                              });
                            }}
                            aria-label="Assign delivery partner"
                            className="rounded-xl border border-[#E8ECF0] bg-white px-2 py-2 text-[11px] font-medium text-[#111827]"
                          >
                            <option value="">Assign Rider</option>
                            {deliveryPartners.map((dp) => (
                              <option key={dp.id} value={dp.id}>
                                {dp.name} (★{dp.avgRating.toFixed(1)})
                              </option>
                            ))}
                          </select>

                          <select
                            value={req.status}
                            onChange={(e) =>
                              void updateCustomOrder(req.id, {
                                status: e.target.value as CustomOrderStatus,
                              })
                            }
                            aria-label="Update custom order status"
                            className="rounded-xl border border-[#15803D] bg-[#F0FDF4]/50 px-2 py-2 text-[11px] font-semibold text-[#111827]"
                          >
                            {CUSTOM_ORDER_STATUSES.map((st) => (
                              <option key={st.id} value={st.id}>
                                {st.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ==================== TAB: PROMO CODES ==================== */}
        {tab === 'promos' && (
          <div className="space-y-6">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setPromoError('');
                const cleanCode = promoDraft.code
                  .trim()
                  .toUpperCase()
                  .replace(/[^A-Z0-9_-]/g, '');
                if (cleanCode.length < 2) {
                  setPromoError('Enter a valid promo code (e.g. WELCOME20, FIRST50).');
                  return;
                }
                const val = Number(promoDraft.discountValue || 0);
                if (
                  promoDraft.discountType !== 'free_delivery' &&
                  (!Number.isFinite(val) || val <= 0)
                ) {
                  setPromoError('Enter a valid positive discount value.');
                  return;
                }
                if (promoDraft.discountType === 'percentage' && val > 100) {
                  setPromoError('Percentage discount cannot exceed 100%.');
                  return;
                }
                const minVal = Math.max(0, Math.round(Number(promoDraft.minOrderValue || 0)));
                const maxUsesParsed =
                  promoDraft.maxUses.trim() === '' ? null : Math.round(Number(promoDraft.maxUses));
                if (maxUsesParsed !== null && (!Number.isFinite(maxUsesParsed) || maxUsesParsed <= 0)) {
                  setPromoError('Max uses must be a positive number or left blank for unlimited.');
                  return;
                }

                setIsSavingPromo(true);
                try {
                  const res = await createPromoCode({
                    code: cleanCode,
                    discountType: promoDraft.discountType,
                    discountValue: promoDraft.discountType === 'free_delivery' ? 0 : Math.round(val),
                    minOrderValue: minVal,
                    maxUses: maxUsesParsed,
                    isActive: promoDraft.isActive,
                    firstOrderOnly: promoDraft.firstOrderOnly,
                  });
                  if (!res.ok) {
                    setPromoError(res.errorMessage || 'Could not create promo code.');
                    return;
                  }
                  setPromoDraft({
                    code: '',
                    discountType: 'flat',
                    discountValue: '20',
                    minOrderValue: '99',
                    maxUses: '',
                    firstOrderOnly: false,
                    isActive: true,
                  });
                } finally {
                  setIsSavingPromo(false);
                }
              }}
              className="card-surface rounded-2xl p-4 space-y-3 max-w-2xl"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-heading text-[15px] font-bold text-[#111827] flex items-center gap-1.5">
                  <Tag className="w-4 h-4 text-[#EA580C]" />
                  Create Promo Code
                </h2>
                <button
                  type="button"
                  onClick={async () => {
                    setIsRefreshing(true);
                    await refreshPromoCodesFromSupabase();
                    setIsRefreshing(false);
                  }}
                  className="px-2.5 py-1.5 rounded-xl border border-[#E8ECF0] bg-white text-[11px] font-semibold text-[#111827] inline-flex items-center gap-1"
                >
                  <RefreshCw className={`w-3 h-3 ${isRefreshing ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-[#6B7280] mb-1">
                    Promo Code *
                  </label>
                  <input
                    required
                    type="text"
                    value={promoDraft.code}
                    onChange={(e) =>
                      setPromoDraft((p) => ({
                        ...p,
                        code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''),
                      }))
                    }
                    placeholder="WELCOME20"
                    className="w-full rounded-xl border border-[#E8ECF0] px-3 py-2 text-[13px] font-mono font-bold uppercase focus:outline-none focus:border-[#EA580C]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[#6B7280] mb-1">
                    Discount Type
                  </label>
                  <select
                    value={promoDraft.discountType}
                    onChange={(e) =>
                      setPromoDraft((p) => ({
                        ...p,
                        discountType: e.target.value as PromoDiscountType,
                      }))
                    }
                    className="w-full rounded-xl border border-[#E8ECF0] bg-white px-3 py-2 text-[13px] font-medium"
                  >
                    <option value="flat">Flat ₹ Off</option>
                    <option value="percentage">Percentage % Off</option>
                    <option value="free_delivery">Free Delivery</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[#6B7280] mb-1">
                    {promoDraft.discountType === 'percentage'
                      ? 'Discount % *'
                      : promoDraft.discountType === 'free_delivery'
                      ? 'Value (Auto)'
                      : 'Discount ₹ *'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={promoDraft.discountType === 'percentage' ? 100 : 5000}
                    disabled={promoDraft.discountType === 'free_delivery'}
                    value={promoDraft.discountType === 'free_delivery' ? '0' : promoDraft.discountValue}
                    onChange={(e) => setPromoDraft((p) => ({ ...p, discountValue: e.target.value }))}
                    className="w-full rounded-xl border border-[#E8ECF0] px-3 py-2 text-[13px] font-semibold tabular-nums disabled:bg-[#F5F7FA]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-[#6B7280] mb-1">
                    Min Order Value (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={promoDraft.minOrderValue}
                    onChange={(e) => setPromoDraft((p) => ({ ...p, minOrderValue: e.target.value }))}
                    placeholder="0"
                    className="w-full rounded-xl border border-[#E8ECF0] px-3 py-2 text-[13px] tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#6B7280] mb-1">
                    Max Uses (blank = unlimited)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={promoDraft.maxUses}
                    onChange={(e) => setPromoDraft((p) => ({ ...p, maxUses: e.target.value }))}
                    placeholder="Unlimited"
                    className="w-full rounded-xl border border-[#E8ECF0] px-3 py-2 text-[13px] tabular-nums"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <label className="inline-flex items-center gap-2 text-[12px] font-medium text-[#111827] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={promoDraft.firstOrderOnly}
                    onChange={(e) =>
                      setPromoDraft((p) => ({ ...p, firstOrderOnly: e.target.checked }))
                    }
                    className="w-4 h-4 accent-[#EA580C]"
                  />
                  First Order Only
                </label>

                <label className="inline-flex items-center gap-2 text-[12px] font-medium text-[#111827] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={promoDraft.isActive}
                    onChange={(e) => setPromoDraft((p) => ({ ...p, isActive: e.target.checked }))}
                    className="w-4 h-4 accent-[#15803D]"
                  />
                  Active Immediately
                </label>
              </div>

              {promoError && (
                <p className="text-[12px] text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 rounded-xl">
                  {promoError}
                </p>
              )}

              <button
                type="submit"
                disabled={isSavingPromo}
                className="px-4 py-2.5 rounded-xl bg-[#15803D] hover:bg-[#166534] disabled:opacity-60 text-white text-[13px] font-semibold inline-flex items-center gap-1.5"
              >
                {isSavingPromo ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                <span>Save Promo Code</span>
              </button>
            </form>

            {promoCodes.length === 0 ? (
              <div className="card-surface rounded-2xl p-8 text-center text-[13px] text-[#6B7280]">
                No promo codes created yet. Create your first code above.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {promoCodes.map((promo) => {
                  const discountLabel =
                    promo.discountType === 'flat'
                      ? `₹${promo.discountValue} OFF`
                      : promo.discountType === 'percentage'
                      ? `${promo.discountValue}% OFF`
                      : 'FREE DELIVERY';

                  return (
                    <div
                      key={promo.code}
                      className={`card-surface rounded-2xl p-4 flex items-start justify-between gap-3 ${
                        promo.isActive ? '' : 'opacity-70 bg-[#FAFBFD]'
                      }`}
                    >
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-[14px] font-extrabold text-[#111827] bg-[#FFF7ED] border border-orange-200 px-2 py-0.5 rounded-lg">
                            {promo.code}
                          </span>
                          <span className="text-[11px] font-bold text-[#15803D] bg-[#F0FDF4] px-2 py-0.5 rounded-full">
                            {discountLabel}
                          </span>
                        </div>

                        <div className="text-[11px] text-[#6B7280] flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                          <span>Min order: ₹{promo.minOrderValue}</span>
                          <span>•</span>
                          <span>
                            Uses: {promo.currentUses}
                            {promo.maxUses != null ? ` / ${promo.maxUses}` : ' (∞)'}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                              promo.isActive
                                ? 'bg-[#F0FDF4] text-[#15803D]'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {promo.isActive ? 'Active' : 'Inactive'}
                          </span>
                          {promo.firstOrderOnly && (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700">
                              First Order Only
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={promo.isActive}
                          aria-label={`Toggle promo ${promo.code}`}
                          onClick={() => void togglePromoCode(promo.code)}
                          className={`w-10 h-6 rounded-full transition relative ${
                            promo.isActive ? 'bg-[#15803D]' : 'bg-slate-300'
                          }`}
                        >
                          <span
                            className={`block w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                              promo.isActive ? 'translate-x-5' : 'translate-x-1'
                            }`}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => void deletePromoCode(promo.code)}
                          aria-label={`Delete promo ${promo.code}`}
                          className="w-8 h-8 rounded-lg border border-[#E8ECF0] hover:bg-[#FEF2F2] text-[#DC2626] flex items-center justify-center"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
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
            {/* Cafe GPS Coordinates Editor (Haversine ₹10/km Origin + Google Maps Pin) */}
            <form
              onSubmit={(e) => void handleSaveCafeCoords(e)}
              className="card-surface rounded-2xl p-4 space-y-3 max-w-2xl"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-heading text-[15px] font-bold text-[#111827] flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-[#EA580C]" />
                    Cafe Location Coordinates (₹{appSettings.deliveryRatePerKm}/km Haversine Origin)
                  </h2>
                  <p className="text-[12px] text-[#6B7280] mt-0.5">
                    Used to calculate customer distance fees and Google Maps pickup links for ChahaChillum Cafe.
                  </p>
                </div>
                <a
                  href={buildGoogleMapsUrl(activeCafeCoords.lat, activeCafeCoords.lng)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-xl bg-[#FFF7ED] border border-orange-200 text-[#C2410C] text-[12px] font-semibold inline-flex items-center gap-1.5 hover:bg-orange-100 transition"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>View on Google Maps</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                <div>
                  <label className="block text-[11px] font-medium text-[#6B7280] mb-1">
                    Latitude
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={latDraft}
                    onChange={(e) => setLatDraft(e.target.value)}
                    placeholder="29.3942263"
                    className="w-full rounded-xl border border-[#E8ECF0] px-3 py-2 text-[13px] font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#6B7280] mb-1">
                    Longitude
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={lngDraft}
                    onChange={(e) => setLngDraft(e.target.value)}
                    placeholder="79.2919727"
                    className="w-full rounded-xl border border-[#E8ECF0] px-3 py-2 text-[13px] font-mono"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isSavingCoords}
                  className="py-2 px-4 rounded-xl bg-[#15803D] hover:bg-[#166534] disabled:opacity-60 text-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  {isSavingCoords && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Save Coordinates
                </button>
              </div>
              {coordsError && (
                <p className="text-[12px] text-[#991B1B] bg-[#FEF2F2] px-3 py-1.5 rounded-xl">
                  {coordsError}
                </p>
              )}
            </form>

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
                      value={storeDraft.ownerName}
                      onChange={(e) => setStoreDraft((s) => ({ ...s, ownerName: e.target.value }))}
                      placeholder="Owner Name"
                      className="rounded-xl border border-[#E8ECF0] px-3 py-2 text-[13px]"
                    />
                    <input
                      type="email"
                      value={storeDraft.ownerEmail}
                      onChange={(e) => setStoreDraft((s) => ({ ...s, ownerEmail: e.target.value }))}
                      placeholder="Owner Email (Supabase Auth)"
                      className="rounded-xl border border-[#E8ECF0] px-3 py-2 text-[13px]"
                    />
                  </div>
                  <p className="text-[11px] text-[#6B7280]">
                    Cafe owners sign in via Supabase Auth; link their role and{' '}
                    <span className="font-mono">store_id</span> in{' '}
                    <span className="font-mono">public.profiles</span>.
                  </p>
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
                {stores.map((st) => {
                  const displayName =
                    st.name.en === 'Asho Town Cafe' ? 'ChahaChillum Cafe' : st.name.en;
                  const isDefaultChaha = isChahaChillumCafe(st);
                  return (
                    <div
                      key={st.id}
                      className="card-surface rounded-2xl p-4 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="font-heading text-[14px] font-bold text-[#111827] truncate">
                            {displayName}
                          </p>
                          {isDefaultChaha && (
                            <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full bg-[#FFF7ED] text-[#C2410C] border border-orange-200">
                              Default
                            </span>
                          )}
                        </div>
                        <p className="text-[12px] text-[#6B7280] truncate">
                          {st.ownerEmail || 'Owner via Supabase Auth'}
                        </p>
                        <p className="text-[11px] text-[#6B7280] truncate">
                          {st.area ? `${st.area} • ` : ''}
                          {st.address.en}
                        </p>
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
                              name: displayName,
                              ownerName: st.ownerName,
                              ownerEmail: st.ownerEmail || '',
                              phone: st.phone,
                              address: st.address.en,
                              isOpen: st.isOpen,
                            });
                            setStoreFormOpen(true);
                          }}
                          aria-label={`Edit ${displayName}`}
                          className="w-8 h-8 rounded-lg border border-[#E8ECF0] hover:bg-[#F5F7FA] flex items-center justify-center text-[#111827]"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setCafeToRemove(st)}
                          aria-label={`Remove ${displayName}`}
                          title="Remove / Delete Cafe"
                          className="w-8 h-8 rounded-lg border border-[#FECACA] bg-[#FEF2F2] hover:bg-red-100 flex items-center justify-center text-[#DC2626] transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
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
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const check = validateMenuImageFile(f);
                      if (!check.valid) {
                        setMenuError(
                          check.error || 'Only JPG, PNG, or WEBP images up to 2 MB are allowed.'
                        );
                        setMenuFile(null);
                        e.target.value = '';
                        return;
                      }
                      setMenuError('');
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
                    <span>
                      {menuPreview ? 'Change Photo (JPG/PNG/WEBP ≤ 2 MB)' : 'Upload Photo (JPG/PNG/WEBP ≤ 2 MB)'}
                    </span>
                  </button>
                  {menuError && (
                    <p className="text-[12px] text-[#991B1B] bg-[#FEF2F2] px-3 py-2 rounded-xl">
                      {menuError}
                    </p>
                  )}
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
                Add Delivery Partner
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
              </div>
              <p className="text-[11px] text-[#6B7280]">
                Riders authenticate via Supabase Auth; assign{' '}
                <span className="font-mono">delivery_partner</span> role and{' '}
                <span className="font-mono">delivery_partner_id</span> in{' '}
                <span className="font-mono">public.profiles</span>.
              </p>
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
                        <span>• Auth Managed</span>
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

        {/* ==================== TAB 4: USERS, COD & FREE DELIVERY CONTROLS ==================== */}
        {tab === 'users' && (
          <div className="space-y-6">
            {/* Global Admin Free Delivery Control Card */}
            <div className="card-surface rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-heading text-[15px] font-bold text-[#111827] flex items-center gap-2">
                  <Truck className="w-4 h-4 text-[#EA580C]" />
                  Global Free Delivery Control
                </h2>
                <p className="text-[12px] text-[#6B7280] mt-0.5">
                  Public free-delivery thresholds are disabled. Default delivery fee is ₹
                  {appSettings.deliveryRatePerKm}/km (Haversine distance). Turn ON to waive delivery
                  fees for all orders.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={appSettings.freeDeliveryEnabled}
                onClick={() => void toggleGlobalFreeDelivery(!appSettings.freeDeliveryEnabled)}
                className={`px-4 py-2 rounded-xl text-[12px] font-semibold transition ${
                  appSettings.freeDeliveryEnabled
                    ? 'bg-[#15803D] text-white'
                    : 'bg-[#F5F7FA] border border-[#E8ECF0] text-[#111827]'
                }`}
              >
                {appSettings.freeDeliveryEnabled ? 'Free Delivery: ENABLED' : 'Free Delivery: OFF'}
              </button>
            </div>

            {/* Registered Auth Users (`public.profiles`) — Per-User COD & Free Delivery Toggles */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-heading text-[15px] font-bold text-[#111827]">
                  Registered Users ({userProfiles.length}) — Per-User COD Control
                </h2>
                <button
                  type="button"
                  onClick={() => void refreshAdminData()}
                  className="px-3 py-1.5 rounded-xl border border-[#E8ECF0] bg-white text-[12px] font-semibold inline-flex items-center gap-1"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Refresh
                </button>
              </div>

              {userProfiles.length === 0 ? (
                <div className="card-surface rounded-2xl p-6 text-center text-[13px] text-[#6B7280]">
                  No registered user profiles loaded yet. Users appear here once they sign up via Supabase Auth.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {userProfiles.map((u) => (
                    <div key={u.id} className="card-surface rounded-2xl p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-heading text-[13px] font-bold text-[#111827] truncate">
                            {u.email || u.phone || u.id.slice(0, 12)}
                          </p>
                          {u.phone && (
                            <p className="text-[12px] text-[#6B7280] tabular-nums">{u.phone}</p>
                          )}
                        </div>
                        <span className="shrink-0 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-[#F5F7FA] text-[#111827] border border-[#E8ECF0]">
                          {u.role.replace('_', ' ')}
                        </span>
                      </div>

                      <div className="pt-2 border-t border-[#E8ECF0] space-y-2">
                        <div className="flex items-center justify-between text-[12px]">
                          <span className="font-medium text-[#111827]">
                            Cash on Delivery (COD)
                          </span>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={u.codEnabled}
                            onClick={() =>
                              void updateUserPrivileges({
                                userId: u.id,
                                phone: u.phone,
                                codEnabled: !u.codEnabled,
                              })
                            }
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                              u.codEnabled
                                ? 'bg-[#15803D] text-white'
                                : 'bg-[#F5F7FA] text-[#6B7280] border border-[#E8ECF0]'
                            }`}
                          >
                            {u.codEnabled ? 'COD ON' : 'COD OFF'}
                          </button>
                        </div>

                        <div className="flex items-center justify-between text-[12px]">
                          <span className="font-medium text-[#111827]">User Free Delivery</span>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={u.freeDeliveryEnabled}
                            onClick={() =>
                              void updateUserPrivileges({
                                userId: u.id,
                                phone: u.phone,
                                freeDeliveryEnabled: !u.freeDeliveryEnabled,
                              })
                            }
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                              u.freeDeliveryEnabled
                                ? 'bg-[#EA580C] text-white'
                                : 'bg-[#F5F7FA] text-[#6B7280] border border-[#E8ECF0]'
                            }`}
                          >
                            {u.freeDeliveryEnabled ? 'FREE ON' : '₹10/km'}
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Customers & Defaulter Protection Section */}
            <div className="space-y-3 pt-4 border-t border-[#E8ECF0]">
              <form
                onSubmit={(e) => void handleManualFlagDefaulter(e)}
                className="card-surface rounded-2xl p-4 space-y-3 max-w-xl"
              >
                <h2 className="font-heading text-[14px] font-bold text-[#111827] flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-[#DC2626]" />
                  Flag Customer Number as Defaulter (Blocks COD)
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

              <h3 className="font-heading text-[15px] font-bold text-[#111827]">
                Customers ({customers.length}) — COD, Free Delivery & Defaulter Status
              </h3>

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
                        className={`card-surface rounded-2xl p-4 space-y-2.5 ${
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
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold shrink-0 ${
                              c.isDefaulter
                                ? 'bg-[#15803D] text-white'
                                : 'bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]'
                            }`}
                          >
                            {c.isDefaulter ? 'Unflag' : 'Flag'}
                          </button>
                        </div>

                        {/* Per-Customer COD & Free Delivery Toggles */}
                        <div className="pt-2 border-t border-[#E8ECF0] flex items-center gap-2">
                          <button
                            type="button"
                            disabled={c.isDefaulter}
                            onClick={() =>
                              void updateUserPrivileges({
                                phone: c.phone,
                                name: c.name,
                                codEnabled: !c.codEnabled,
                              })
                            }
                            className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-semibold transition disabled:opacity-45 ${
                              c.codEnabled && !c.isDefaulter
                                ? 'bg-[#15803D] text-white'
                                : 'bg-[#F5F7FA] text-[#6B7280] border border-[#E8ECF0]'
                            }`}
                          >
                            {c.codEnabled && !c.isDefaulter ? 'COD: ON' : 'COD: OFF'}
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              void updateUserPrivileges({
                                phone: c.phone,
                                name: c.name,
                                freeDeliveryEnabled: !c.freeDeliveryEnabled,
                              })
                            }
                            className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-semibold transition ${
                              c.freeDeliveryEnabled
                                ? 'bg-[#EA580C] text-white'
                                : 'bg-[#F5F7FA] text-[#6B7280] border border-[#E8ECF0]'
                            }`}
                          >
                            {c.freeDeliveryEnabled ? 'Free Del: ON' : 'Fee: ₹10/km'}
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
          </div>
        )}

        {/* ==================== TAB 5: PARTNER REGISTRATIONS APPROVAL ==================== */}
        {tab === 'approvals' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {(['pending', 'approved', 'rejected', 'all'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setRegFilter(f)}
                    className={`px-3 py-1.5 rounded-full text-[12px] font-semibold border capitalize transition ${
                      regFilter === f
                        ? 'bg-[#EA580C] text-white border-[#EA580C]'
                        : 'bg-white text-[#6B7280] border-[#E8ECF0] hover:text-[#111827]'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => void refreshAdminData()}
                className="px-3 py-1.5 rounded-full border border-[#E8ECF0] bg-white text-[12px] font-semibold inline-flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Refresh
              </button>
            </div>

            {filteredRegistrations.length === 0 ? (
              <div className="card-surface rounded-2xl p-10 text-center text-[13px] text-[#6B7280]">
                No {regFilter === 'all' ? '' : regFilter} partner registrations found. New applicants from{' '}
                <Link to="/register" className="font-semibold text-[#EA580C] hover:underline">
                  /register
                </Link>{' '}
                appear here for approval.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredRegistrations.map((reg) => (
                  <div
                    key={reg.id}
                    className="card-surface rounded-2xl p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                                reg.partnerType === 'shop_owner'
                                  ? 'bg-[#FFF7ED] text-[#C2410C]'
                                  : 'bg-[#F0FDF4] text-[#15803D]'
                              }`}
                            >
                              {reg.partnerType === 'shop_owner' ? 'Cafe Owner' : 'Delivery Partner'}
                            </span>
                            <span
                              className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                                reg.status === 'approved'
                                  ? 'bg-[#F0FDF4] text-[#15803D]'
                                  : reg.status === 'rejected'
                                  ? 'bg-[#FEF2F2] text-[#991B1B]'
                                  : 'bg-amber-50 text-amber-700'
                              }`}
                            >
                              {reg.status}
                            </span>
                          </div>
                          <h3 className="font-heading text-[15px] font-bold text-[#111827] mt-1">
                            {reg.fullName}
                          </h3>
                        </div>
                        <a
                          href={`tel:${reg.phone}`}
                          className="shrink-0 px-2.5 py-1 rounded-lg bg-[#F0FDF4] border border-green-200 text-[#15803D] text-[11px] font-semibold inline-flex items-center gap-1"
                        >
                          <Phone className="w-3 h-3" />
                          {reg.phone}
                        </a>
                      </div>

                      <div className="bg-[#F5F7FA] rounded-xl p-3 text-[12px] space-y-1 text-[#111827]">
                        {reg.email && (
                          <p className="text-[#6B7280] truncate">
                            Email: <span className="text-[#111827] font-medium">{reg.email}</span>
                          </p>
                        )}
                        {reg.partnerType === 'shop_owner' ? (
                          <>
                            <p>
                              <strong>Cafe:</strong> {reg.cafeName || '—'}
                            </p>
                            <p className="text-[#6B7280]">
                              <strong>Address:</strong> {reg.cafeAddress || '—'}
                            </p>
                          </>
                        ) : (
                          <>
                            <p>
                              <strong>Vehicle:</strong> {reg.vehicleType || '—'}
                            </p>
                            <p>
                              <strong>Reg. No:</strong>{' '}
                              <span className="font-mono font-semibold">
                                {reg.vehicleNumber || '—'}
                              </span>
                            </p>
                          </>
                        )}
                        {reg.notes && (
                          <p className="text-[#6B7280] pt-1 border-t border-[#E8ECF0]">
                            Notes: {reg.notes}
                          </p>
                        )}
                      </div>
                    </div>

                    {reg.status === 'pending' && (
                      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#E8ECF0]">
                        <button
                          type="button"
                          onClick={() => void reviewPartnerRegistration(reg.id, 'approved')}
                          className="py-2 px-3 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-[12px] font-semibold inline-flex items-center justify-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => void reviewPartnerRegistration(reg.id, 'rejected')}
                          className="py-2 px-3 rounded-xl bg-[#FEF2F2] hover:bg-red-100 border border-[#FECACA] text-[#991B1B] text-[12px] font-semibold inline-flex items-center justify-center gap-1"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Confirm Remove / Delete Cafe Modal */}
      {cafeToRemove && (
        <div className="fixed inset-0 z-50 bg-[#111827]/55 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="w-full max-w-[400px] bg-white rounded-2xl shadow-xl border border-[#E8ECF0] p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] flex items-center justify-center shrink-0">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-heading text-[16px] font-bold text-[#111827]">
                    Remove Cafe?
                  </h3>
                  <p className="text-[12px] text-[#6B7280]">
                    {cafeToRemove.name.en === 'Asho Town Cafe'
                      ? 'ChahaChillum Cafe'
                      : cafeToRemove.name.en}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !isRemovingCafe && setCafeToRemove(null)}
                aria-label="Close"
                className="w-8 h-8 rounded-full bg-[#F5F7FA] hover:bg-slate-200 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-[13px] text-[#374151] leading-relaxed">
              This will delete or deactivate{' '}
              <strong>
                {cafeToRemove.name.en === 'Asho Town Cafe'
                  ? 'ChahaChillum Cafe'
                  : cafeToRemove.name.en}
              </strong>{' '}
              in Supabase so it immediately disappears from the customer Home screen and active cafe
              switcher.
            </p>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                disabled={isRemovingCafe}
                onClick={() => setCafeToRemove(null)}
                className="py-2.5 px-3 rounded-xl border border-[#E8ECF0] hover:bg-[#F5F7FA] text-[#111827] text-[13px] font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isRemovingCafe}
                onClick={async () => {
                  setIsRemovingCafe(true);
                  try {
                    const res = await removeCafe(cafeToRemove.id);
                    if (res.ok) {
                      setCafeToRemove(null);
                    }
                  } finally {
                    setIsRemovingCafe(false);
                  }
                }}
                className="py-2.5 px-3 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] disabled:opacity-60 text-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5"
              >
                {isRemovingCafe && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Remove Cafe</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <NewOrderAlertModal
        order={latestIncomingOrder}
        isDefaulter={popupIsDefaulter}
        soundEnabled={soundEnabled}
        manageAudio={false}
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

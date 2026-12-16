import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronRight,
  Clock,
  Crosshair,
  ExternalLink,
  Loader2,
  MapPin,
  PackagePlus,
  Star,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ProductCard } from '../components/ProductCard';
import { KuchBhiMangwaoModal } from '../components/KuchBhiMangwaoModal';
import { buildGoogleMapsUrl } from '../config/cafeLocation';
import { DEFAULT_CAFE_STORE_ID } from '../data/cafeCatalog';
import { isChahaChillumCafe } from '../lib/supabaseService';
import { findNearestVillage } from '../utils/distance';
import { Store } from '../types';

const STATUS_LABELS: Record<string, { en: string; hi: string }> = {
  pending: { en: 'Order Placed', hi: 'ऑर्डर प्राप्त' },
  accepted: { en: 'Accepted by Cafe', hi: 'कैफ़े ने स्वीकार किया' },
  picked_up: { en: 'Picked Up by Rider', hi: 'डिलीवरी बॉय ने पिकअप किया' },
  delivered: { en: 'Delivered', hi: 'डिलीवर हो गया' },
  cancelled: { en: 'Cancelled', hi: 'रद्द हुआ' },
};

const LOCKED_CATEGORIES = [
  { id: 'grocery', name: { en: 'Grocery', hi: 'किराना' }, emoji: '🧺' },
  { id: 'medicine', name: { en: 'Medicine', hi: 'दवाई' }, emoji: '💊' },
  { id: 'clothes', name: { en: 'Clothes', hi: 'कपड़े' }, emoji: '👕' },
];

export const HomeScreen: React.FC = () => {
  const {
    lang,
    locations,
    stores,
    activeCafeStore,
    selectCafeStore,
    activeCafeCoords,
    products,
    isLoadingCatalog,
    selectedVillageId,
    hasChosenVillage,
    currentVillage,
    selectVillage,
    customerGpsCoords,
    setCustomerGpsCoords,
    orders,
    setActiveTrackerOrderId,
    showToast,
  } = useApp();

  const [selectedCat, setSelectedCat] = useState<string>('All');
  const [isDetectingGps, setIsDetectingGps] = useState(false);
  const [isCustomOrderOpen, setIsCustomOrderOpen] = useState(false);

  const cafeProducts = useMemo(() => {
    const scoped =
      stores.length <= 1
        ? products
        : products.filter(
            (p) =>
              p.storeId === activeCafeStore.id ||
              (activeCafeStore.cafeId && p.storeId === activeCafeStore.cafeId) ||
              (isChahaChillumCafe(activeCafeStore) && p.storeId === DEFAULT_CAFE_STORE_ID)
          );
    // Keep In Stock items first and show Out of Stock items greyed out below
    return [...scoped].sort((a, b) => Number(b.inStock !== false) - Number(a.inStock !== false));
  }, [products, stores.length, activeCafeStore]);

  const menuTabs = useMemo(() => {
    const cats = Array.from(new Set(cafeProducts.map((p) => p.category)));
    return ['All', ...cats];
  }, [cafeProducts]);

  const displayedProducts = useMemo(() => {
    if (selectedCat === 'All') return cafeProducts;
    return cafeProducts.filter((p) => p.category === selectedCat);
  }, [cafeProducts, selectedCat]);

  const activeOrder = orders.find(
    (o) => o.status !== 'delivered' && o.status !== 'cancelled'
  );

  const formatStoreName = (en: string, hi: string) =>
    en === 'Asho Town Cafe'
      ? lang === 'hi'
        ? 'चाहाचिलम कैफ़े'
        : 'ChahaChillum Cafe'
      : lang === 'hi'
      ? hi
      : en;

  const displayCafeName = formatStoreName(activeCafeStore.name.en, activeCafeStore.name.hi);

  const getShortArea = (st: Store) => {
    if (st.area?.trim()) return st.area.trim();
    const raw = st.address[lang] || st.address.en || 'Awala Kot';
    const parts = raw
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);
    return (parts.length > 1 ? parts[parts.length - 1] : parts[0]).replace(
      /\s+service\s+area$/i,
      ''
    );
  };

  const handleAutoDetectGps = () => {
    if (typeof window !== 'undefined' && !window.isSecureContext) {
      showToast('Auto-Detect GPS requires HTTPS. Select your village from the dropdown.');
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      showToast('GPS not supported on this browser. Select your village from the dropdown.');
      return;
    }

    setIsDetectingGps(true);
    const onSuccess = (pos: GeolocationPosition) => {
      const coords = {
        lat: Number(pos.coords.latitude.toFixed(6)),
        lng: Number(pos.coords.longitude.toFixed(6)),
      };
      setCustomerGpsCoords(coords);
      const nearest = findNearestVillage(coords, locations);
      if (nearest) {
        selectVillage(nearest.id);
      } else {
        showToast('Live GPS location detected!');
      }
      setIsDetectingGps(false);
    };

    const onError = (err: GeolocationPositionError) => {
      showToast(
        err.code === 1
          ? 'Location permission denied. Select your village from the dropdown.'
          : 'Could not detect GPS right now. Select your village from the dropdown.'
      );
      setIsDetectingGps(false);
    };

    navigator.geolocation.getCurrentPosition(
      onSuccess,
      (firstErr) => {
        if (firstErr.code === 1) {
          onError(firstErr);
          return;
        }
        navigator.geolocation.getCurrentPosition(onSuccess, onError, {
          enableHighAccuracy: false,
          timeout: 15000,
          maximumAge: 300000,
        });
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 }
    );
  };

  return (
    <div className="px-4 pt-3.5 pb-28 space-y-5">
      {/* Simple Village Dropdown + Auto-Detect GPS Selector */}
      <section className="card-surface rounded-2xl p-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="home-village-select"
            className="text-[11px] font-semibold text-[#6B7280] flex items-center gap-1"
          >
            <MapPin className="w-3.5 h-3.5 text-[#EA580C]" />
            <span>{lang === 'hi' ? 'अपना गाँव / क्षेत्र चुनें' : 'Delivery Village / Area'}</span>
          </label>
          {customerGpsCoords && (
            <span className="text-[10px] font-semibold text-[#15803D] bg-[#F0FDF4] border border-green-200 px-2 py-0.5 rounded-full">
              GPS Live ✓
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <select
            id="home-village-select"
            value={hasChosenVillage ? selectedVillageId : ''}
            onChange={(e) => {
              if (e.target.value) selectVillage(e.target.value);
            }}
            className="flex-1 min-w-0 rounded-xl border border-[#E8ECF0] bg-[#F5F7FA] focus:bg-white px-3 py-2 text-[13px] font-semibold text-[#111827] focus:outline-none focus:border-[#EA580C]"
          >
            <option value="">
              {lang === 'hi' ? '-- गाँव चुनें (13 क्षेत्र) --' : '-- Select Village (13 Areas) --'}
            </option>
            {locations.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name[lang]} ({v.etaRange})
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={isDetectingGps}
            onClick={handleAutoDetectGps}
            className="shrink-0 px-3 py-2 rounded-xl bg-[#FFF7ED] hover:bg-orange-100 border border-orange-200 text-[#C2410C] text-[12px] font-semibold inline-flex items-center gap-1.5 transition disabled:opacity-60"
          >
            {isDetectingGps ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Crosshair className="w-3.5 h-3.5" />
            )}
            <span>{isDetectingGps ? 'GPS...' : 'Auto GPS'}</span>
          </button>
        </div>
      </section>

      {/* Live Active Order Card */}
      {activeOrder && (
        <button
          type="button"
          onClick={() => setActiveTrackerOrderId(activeOrder.id)}
          className="w-full text-left card-surface rounded-2xl px-3.5 py-3 flex items-center justify-between gap-3 hover:border-[#EA580C]/40 transition"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="relative flex h-3 w-3 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#15803D] opacity-60" />
              <span className="relative inline-flex rounded-full h-3 w-3 bg-[#15803D]" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#15803D] leading-none">
                {lang === 'hi' ? 'लाइव ऑर्डर' : 'Live Order'} • {activeOrder.id}
              </p>
              <p className="font-heading text-[14px] font-bold text-[#111827] truncate mt-0.5">
                {STATUS_LABELS[activeOrder.status]?.[lang] ?? activeOrder.status}
              </p>
            </div>
          </div>
          <span className="shrink-0 text-xs font-semibold text-[#EA580C] inline-flex items-center gap-0.5">
            {lang === 'hi' ? 'ट्रैक करें' : 'Track'}
            <ChevronRight className="w-4 h-4" />
          </span>
        </button>
      )}

      {/* Clean 4-Column Compact Categories Grid */}
      <section>
        <div className="grid grid-cols-4 gap-2.5">
          <Link
            to="/menu"
            className="flex flex-col items-center text-center bg-white rounded-2xl border border-[#EA580C]/40 shadow-[0_2px_8px_rgba(234,88,12,0.08)] py-2.5 px-1.5 transition hover:border-[#EA580C]"
          >
            <div className="w-11 h-11 rounded-xl bg-[#FFF7ED] flex items-center justify-center text-2xl">
              ☕
            </div>
            <span className="font-heading text-[12px] font-bold text-[#111827] mt-1.5 leading-tight">
              {lang === 'hi' ? 'कैफ़े' : 'Cafe'}
            </span>
            <span className="mt-1 text-[9px] font-semibold text-[#15803D] bg-[#F0FDF4] px-1.5 py-0.5 rounded-full leading-none">
              {lang === 'hi' ? 'लाइव' : 'Open'}
            </span>
          </Link>

          {LOCKED_CATEGORIES.map((cat) => (
            <div
              key={cat.id}
              aria-disabled="true"
              className="flex flex-col items-center text-center bg-white/80 rounded-2xl border border-[#E8ECF0] py-2.5 px-1.5 opacity-60 select-none cursor-not-allowed"
            >
              <div className="w-11 h-11 rounded-xl bg-[#F5F7FA] flex items-center justify-center text-2xl grayscale">
                {cat.emoji}
              </div>
              <span className="font-heading text-[12px] font-semibold text-[#6B7280] mt-1.5 leading-tight">
                {cat.name[lang]}
              </span>
              <span className="mt-1 text-[9px] font-medium text-[#6B7280] bg-[#F5F7FA] border border-[#E8ECF0] px-1.5 py-0.5 rounded-full leading-none">
                {lang === 'hi' ? 'जल्द' : 'Soon'}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* "Kuch Bhi Mangwao" Custom Delivery Card */}
      <section>
        <button
          type="button"
          onClick={() => setIsCustomOrderOpen(true)}
          className="w-full text-left card-surface rounded-2xl p-3.5 border-[#EA580C]/30 bg-gradient-to-r from-[#FFF7ED] via-white to-white hover:border-[#EA580C] flex items-center justify-between gap-3 transition"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-[#EA580C] text-white flex items-center justify-center shrink-0 shadow-[0_2px_8px_rgba(234,88,12,0.22)]">
              <PackagePlus className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="font-heading text-[14px] font-extrabold text-[#111827] leading-tight">
                  {lang === 'hi' ? 'कुछ भी मँगवाओ' : 'Kuch Bhi Mangwao'}
                </h2>
                <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full bg-[#15803D] text-white leading-none">
                  Live
                </span>
              </div>
              <p className="text-[11px] text-[#6B7280] mt-0.5 line-clamp-1">
                {lang === 'hi'
                  ? 'दवाई, किराना या कोई भी सामान — लिस्ट लिखें या फोटो भेजें'
                  : 'Medicines, groceries & market items — type list or upload photo'}
              </p>
            </div>
          </div>
          <span className="shrink-0 px-3 py-1.5 rounded-xl bg-[#111827] text-white text-[11px] font-semibold inline-flex items-center gap-0.5">
            <span>{lang === 'hi' ? 'ऑर्डर' : 'Order'}</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </span>
        </button>
      </section>

      {/* Compact Approved Cafes Switcher Strip + Single Featured Cafe Card */}
      <section className="space-y-2.5">
        {stores.length > 0 && (
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5 px-0.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#6B7280] flex items-center gap-1.5">
                <span>
                  {stores.length > 1
                    ? lang === 'hi'
                      ? 'अन्य कैफ़े'
                      : 'More Cafes'
                    : lang === 'hi'
                    ? 'सक्रिय कैफ़े'
                    : 'Approved Cafes'}
                </span>
                <span className="inline-flex items-center justify-center min-w-[18px] h-[16px] px-1 rounded-full bg-[#FFF7ED] text-[#C2410C] text-[10px] font-bold tabular-nums">
                  {stores.length}
                </span>
              </p>
              {stores.length > 1 && (
                <span className="text-[10px] font-medium text-[#6B7280]">
                  {lang === 'hi' ? 'बदलने के लिए टैप करें' : 'Tap to switch'}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
              {stores.map((st) => {
                const selected = st.id === activeCafeStore.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      selectCafeStore(st.id);
                      setSelectedCat('All');
                    }}
                    className={`shrink-0 h-[48px] max-w-[215px] px-3 rounded-xl border flex items-center gap-2.5 text-left transition ${
                      selected
                        ? 'bg-[#111827] text-white border-[#111827] shadow-[0_2px_8px_rgba(17,24,39,0.14)]'
                        : 'bg-white text-[#111827] border-[#E8ECF0] hover:border-[#EA580C]/50 shadow-[0_1px_3px_rgba(0,0,0,0.03)]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-heading text-[12px] font-bold leading-tight truncate">
                        {formatStoreName(st.name.en, st.name.hi)}
                      </p>
                      <p
                        className={`text-[10px] leading-tight truncate mt-0.5 ${
                          selected ? 'text-slate-300' : 'text-[#6B7280]'
                        }`}
                      >
                        {getShortArea(st)}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-md tabular-nums ${
                        selected
                          ? 'bg-[#15803D] text-white'
                          : 'bg-[#F0FDF4] text-[#15803D] border border-green-200/70'
                      }`}
                    >
                      {st.rating.toFixed(1)}
                      <Star className="w-2.5 h-2.5 fill-current" />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Realistic Restaurant-Style Featured Cafe Card (Strictly from live Supabase cafes) */}
        {stores.length === 0 ? (
          <div className="card-surface rounded-2xl p-8 text-center text-[13px] text-[#6B7280] flex items-center justify-center gap-2">
            {isLoadingCatalog ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-[#EA580C]" />
                <span>{lang === 'hi' ? 'कैफ़े लोड हो रहे हैं...' : 'Loading live cafes...'}</span>
              </>
            ) : (
              <span>
                {lang === 'hi'
                  ? 'अभी कोई सक्रिय कैफ़े उपलब्ध नहीं है।'
                  : 'No active cafes available right now.'}
              </span>
            )}
          </div>
        ) : (
        <div className="card-surface rounded-2xl overflow-hidden">
        <Link to="/menu" className="block relative h-36 bg-[#291C15] overflow-hidden group">
          <svg
            viewBox="0 0 480 180"
            className="w-full h-full object-cover"
            preserveAspectRatio="xMidYMid slice"
            aria-hidden="true"
          >
            <rect width="480" height="180" fill="#2A1D16" />
            <circle cx="385" cy="90" r="115" fill="#3D281D" />
            <circle cx="385" cy="90" r="78" fill="#523524" />
            <path d="M352 84h66l-8 56c-1 7-7 12-14 12h-22c-7 0-13-5-14-12l-8-56z" fill="#EA580C" />
            <ellipse cx="385" cy="84" rx="33" ry="7" fill="#FB923C" />
            <path
              d="M372 68c0-8 7-10 7-18M387 64c0-9 7-11 7-20M401 69c0-7 6-9 6-16"
              stroke="#FED7AA"
              strokeWidth="2.5"
              strokeLinecap="round"
              fill="none"
              opacity="0.8"
            />
            <line x1="0" y1="154" x2="480" y2="154" stroke="#473124" strokeWidth="2" />
          </svg>

          <div className="absolute inset-0 bg-gradient-to-r from-[#1A120D]/90 via-[#1A120D]/55 to-transparent" />

          <div className="absolute top-3 left-3.5 right-3.5 flex items-center justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                activeCafeStore.isOpen
                  ? 'bg-[#15803D] text-white'
                  : 'bg-[#991B1B] text-white'
              }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-white" />
              {activeCafeStore.isOpen ? 'OPEN' : 'CLOSED'}
            </span>

            <span className="inline-flex items-center gap-1 bg-white/95 text-[#111827] px-2.5 py-1 rounded-full text-[11px] font-semibold">
              <MapPin className="w-3 h-3 text-[#EA580C]" />
              {currentVillage.name[lang]}
            </span>
          </div>

          <div className="absolute bottom-3 left-3.5 right-24 text-white">
            <p className="text-[11px] font-medium text-orange-200 truncate">
              {activeCafeStore.badge?.[lang]
                ? activeCafeStore.badge[lang]
                : isChahaChillumCafe(activeCafeStore)
                ? lang === 'hi'
                  ? 'गरमा-गरम चाय • मोमोज़ • स्नैक्स'
                  : 'Kulhad Chai • Momos • Fast Food'
                : `${getShortArea(activeCafeStore)} • ${lang === 'hi' ? 'ताज़ा कैफ़े मेन्यू' : 'Fresh Cafe Menu'}`}
            </p>
            <h1 className="font-heading text-[20px] font-extrabold leading-tight tracking-tight mt-0.5 truncate">
              {displayCafeName}
            </h1>
          </div>
        </Link>

        {/* Restaurant Metadata Strip + Cafe Address & Google Maps Link */}
        <div className="px-4 py-3 bg-white space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1 bg-[#15803D] text-white text-[11px] font-bold px-2 py-0.5 rounded-md tabular-nums">
                  {activeCafeStore.rating.toFixed(1)}
                  <Star className="w-3 h-3 fill-white text-white" />
                </span>
                <span className="text-[12px] font-medium text-[#111827] inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-[#6B7280]" />
                  {activeCafeStore.etaMins || '20 mins'}
                </span>
                <span className="text-slate-300">•</span>
                <span className="text-[12px] text-[#6B7280] truncate">
                  {activeCafeStore.address[lang]}
                </span>
              </div>
              <p className="text-[11px] text-[#6B7280] mt-1">
                {lang === 'hi'
                  ? 'दूरी के अनुसार डिलीवरी शुल्क (₹10/किमी) • चेकआउट पर गणना'
                  : 'Distance-based delivery (₹10/km) • Calculated at checkout'}
              </p>
            </div>

            <Link
              to="/menu"
              className="shrink-0 text-[12px] font-semibold text-[#EA580C] hover:text-[#C2410C] inline-flex items-center gap-0.5"
            >
              {lang === 'hi' ? 'मेन्यू' : 'Menu'}
              <ChevronRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="pt-2 border-t border-[#E8ECF0] flex items-center justify-between gap-2">
            <p className="text-[12px] text-[#111827] font-medium flex items-center gap-1.5 min-w-0">
              <MapPin className="w-3.5 h-3.5 text-[#EA580C] shrink-0" />
              <span className="truncate">{activeCafeStore.address[lang]}</span>
            </p>
            <a
              href={buildGoogleMapsUrl(activeCafeCoords.lat, activeCafeCoords.lng)}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 px-2.5 py-1 rounded-lg bg-[#FFF7ED] hover:bg-orange-100 border border-orange-200 text-[#C2410C] text-[11px] font-semibold inline-flex items-center gap-1 transition"
            >
              <span>{lang === 'hi' ? 'Google Maps पर देखें' : 'View on Google Maps'}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
        </div>
        )}
      </section>

      {stores.length > 0 && !activeCafeStore.isOpen && (
        <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 text-[12px] font-medium text-[#991B1B]">
          {lang === 'hi'
            ? `${displayCafeName} अभी बंद है। खुलने पर आप तुरंत ऑर्डर कर पाएंगे।`
            : `${displayCafeName} is currently closed for new orders. You can still browse the menu.`}
        </div>
      )}

      {/* Swiggy / Zomato Style Cafe Menu List */}
      {stores.length > 0 && (
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-heading text-[16px] font-bold text-[#111827]">
            {lang === 'hi' ? 'लोकप्रिय मेन्यू' : `${displayCafeName} Menu`}
          </h2>
          <span className="text-[12px] text-[#6B7280] tabular-nums">
            {displayedProducts.length} {lang === 'hi' ? 'आइटम' : 'items'}
          </span>
        </div>

        <div className="flex gap-2 overflow-x-auto no-scrollbar">
          {menuTabs.map((cat) => {
            const active = selectedCat === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCat(cat)}
                className={`shrink-0 px-3 py-1.5 rounded-full text-[12px] font-semibold border transition ${
                  active
                    ? 'bg-[#111827] text-white border-[#111827]'
                    : 'bg-white text-[#6B7280] border-[#E8ECF0] hover:text-[#111827]'
                }`}
              >
                {cat === 'All' ? (lang === 'hi' ? 'सभी' : 'All') : cat}
              </button>
            );
          })}
        </div>

        <div className="card-surface rounded-2xl overflow-hidden divide-y divide-[#E8ECF0]">
          {isLoadingCatalog && displayedProducts.length === 0 ? (
            <div className="py-10 px-4 text-center text-[#6B7280] text-[13px] flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-[#EA580C]" />
              <span>{lang === 'hi' ? 'मेन्यू लोड हो रहा है...' : 'Loading live menu...'}</span>
            </div>
          ) : displayedProducts.length === 0 ? (
            <div className="py-10 px-4 text-center text-[#6B7280] text-[13px]">
              {lang === 'hi'
                ? `${displayCafeName} के लिए अभी कोई मेन्यू आइटम उपलब्ध नहीं है।`
                : `No menu items available for ${displayCafeName} yet.`}
            </div>
          ) : (
            displayedProducts.map((prod) => <ProductCard key={prod.id} product={prod} />)
          )}
        </div>
      </section>
      )}
      <KuchBhiMangwaoModal
        isOpen={isCustomOrderOpen}
        onClose={() => setIsCustomOrderOpen(false)}
      />
    </div>
  );
};

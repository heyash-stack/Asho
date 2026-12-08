import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Clock, ExternalLink, MapPin, Star } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ProductCard } from '../components/ProductCard';
import { buildGoogleMapsUrl } from '../config/cafeLocation';

const STATUS_LABELS: Record<string, { en: string; hi: string }> = {
  pending: { en: 'Order Placed', hi: 'ऑर्डर प्राप्त' },
  accepted: { en: 'Accepted by Cafe', hi: 'कैफ़े ने स्वीकार किया' },
  preparing: { en: 'Preparing Fresh', hi: 'तैयार हो रहा है' },
  out_for_delivery: { en: 'Out for Delivery', hi: 'डिलीवरी पर निकला' },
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
    activeCafeStore,
    activeCafeCoords,
    products,
    currentVillage,
    orders,
    setActiveTrackerOrderId,
  } = useApp();

  const [selectedCat, setSelectedCat] = useState<string>('All');

  const availableProducts = useMemo(
    () => products.filter((p) => p.inStock !== false),
    [products]
  );

  const menuTabs = useMemo(() => {
    const cats = Array.from(new Set(availableProducts.map((p) => p.category)));
    return ['All', ...cats];
  }, [availableProducts]);

  const displayedProducts = useMemo(() => {
    if (selectedCat === 'All') return availableProducts;
    return availableProducts.filter((p) => p.category === selectedCat);
  }, [availableProducts, selectedCat]);

  const activeOrder = orders.find(
    (o) => o.status !== 'delivered' && o.status !== 'cancelled'
  );

  // Display ChahaChillum Cafe if default seeded name hasn't been customized
  const displayCafeName =
    activeCafeStore.name.en === 'Asho Town Cafe'
      ? lang === 'hi'
        ? 'चाहाचिलम कैफ़े'
        : 'ChahaChillum Cafe'
      : activeCafeStore.name[lang];

  return (
    <div className="px-4 pt-3.5 pb-28 space-y-5">
      {/* Subtle Live Active Order Card */}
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
          {/* Active Category: Cafe */}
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

          {/* Muted Upcoming Categories: Grocery, Medicine, Clothes */}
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

      {/* Realistic Restaurant-Style Hero Cafe Card ("ChahaChillum Cafe") */}
      <section className="card-surface rounded-2xl overflow-hidden">
        {/* Crisp Cafe Cover Banner (Editorial Culinary Illustration) */}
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
            {/* Warm steaming kulhad cup silhouette */}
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
            {/* Subtle table line */}
            <line x1="0" y1="154" x2="480" y2="154" stroke="#473124" strokeWidth="2" />
          </svg>

          {/* Subtle dark scrim for crisp text legibility */}
          <div className="absolute inset-0 bg-gradient-to-r from-[#1A120D]/90 via-[#1A120D]/55 to-transparent" />

          {/* Floating Status Pill & Village Delivery Badge */}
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

          {/* Editorial Headline inside Banner */}
          <div className="absolute bottom-3 left-3.5 right-24 text-white">
            <p className="text-[11px] font-medium text-orange-200">
              {lang === 'hi' ? 'गरमा-गरम चाय • मोमोज़ • स्नैक्स' : 'Kulhad Chai • Momos • Fast Food'}
            </p>
            <h1 className="font-heading text-[20px] font-extrabold leading-tight tracking-tight mt-0.5">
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
      </section>

      {/* Cafe Closed Notice */}
      {!activeCafeStore.isOpen && (
        <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 text-[12px] font-medium text-[#991B1B]">
          {lang === 'hi'
            ? 'चाहाचिलम कैफ़े अभी बंद है। खुलने पर आप तुरंत ऑर्डर कर पाएंगे।'
            : 'ChahaChillum Cafe is currently closed for new orders. You can still browse the menu.'}
        </div>
      )}

      {/* Swiggy / Zomato Style Cafe Menu List */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-heading text-[16px] font-bold text-[#111827]">
            {lang === 'hi' ? 'लोकप्रिय मेन्यू' : 'Recommended Menu'}
          </h2>
          <span className="text-[12px] text-[#6B7280] tabular-nums">
            {displayedProducts.length} {lang === 'hi' ? 'आइटम' : 'items'}
          </span>
        </div>

        {/* Clean Category Filter Chips */}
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

        {/* Horizontal Menu Cards inside Crisp White Container */}
        <div className="card-surface rounded-2xl overflow-hidden divide-y divide-[#E8ECF0]">
          {displayedProducts.map((prod) => (
            <ProductCard key={prod.id} product={prod} />
          ))}
        </div>
      </section>
    </div>
  );
};

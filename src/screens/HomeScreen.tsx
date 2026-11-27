import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ChevronRight,
  Clock,
  Coffee,
  Lock,
  MapPin,
  PackageCheck,
  Sparkles,
  Star,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ProductCard } from '../components/ProductCard';

const STATUS_LABELS: Record<string, { en: string; hi: string }> = {
  pending: { en: 'Pending Confirmation', hi: 'कन्फर्मेशन बाकी' },
  accepted: { en: 'Accepted by Cafe', hi: 'कैफ़े ने स्वीकार किया' },
  preparing: { en: 'Preparing Fresh', hi: 'तैयार हो रहा है' },
  out_for_delivery: { en: 'Out for Delivery', hi: 'डिलीवरी के लिए निकला' },
  delivered: { en: 'Delivered', hi: 'डिलीवर हो गया' },
  cancelled: { en: 'Cancelled', hi: 'रद्द हुआ' },
};

const LOCKED_CATEGORIES = [
  {
    id: 'grocery',
    name: { en: 'Grocery', hi: 'किराना / ग्रोसरी' },
    subtitle: { en: 'Daily essentials & ration', hi: 'रोज़मर्रा व राशन' },
    emoji: '🛒',
  },
  {
    id: 'pharmacy',
    name: { en: 'Medicine / Pharmacy', hi: 'दवाई / फार्मेसी' },
    subtitle: { en: 'Healthcare & urgent meds', hi: 'दवाइयाँ व स्वास्थ्य' },
    emoji: '💊',
  },
  {
    id: 'clothing',
    name: { en: 'Clothing', hi: 'कपड़े / फैशन' },
    subtitle: { en: 'Local garments & wear', hi: 'लोकल गारमेंट्स' },
    emoji: '👕',
  },
];

export const HomeScreen: React.FC = () => {
  const {
    lang,
    activeCafeStore,
    products,
    currentVillage,
    orders,
    setActiveTrackerOrderId,
  } = useApp();

  const availableProducts = products.filter((p) => p.inStock !== false);
  const activeOrder = orders.find(
    (o) => o.status !== 'delivered' && o.status !== 'cancelled'
  );

  return (
    <div className="px-3.5 pt-3 pb-28 space-y-5">
      {/* Live Active Order Banner */}
      {activeOrder && (
        <button
          type="button"
          onClick={() => setActiveTrackerOrderId(activeOrder.id)}
          className="w-full text-left rounded-2xl bg-slate-900 text-white p-3.5 shadow-md flex items-center justify-between gap-3 hover:bg-slate-800 transition"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
              <span className="absolute inset-0 rounded-xl border-2 border-emerald-400 animate-pulse-ring" />
              <PackageCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-400">
                {lang === 'hi' ? 'लाइव ऑर्डर' : 'LIVE ORDER'} • {activeOrder.id}
              </p>
              <p className="text-sm font-extrabold truncate">
                {STATUS_LABELS[activeOrder.status]?.[lang] ?? activeOrder.status}
              </p>
              <p className="text-[11px] text-slate-300 truncate">
                {activeOrder.etaRange} • {activeOrder.villageName[lang]}
              </p>
            </div>
          </div>
          <span className="shrink-0 text-xs font-bold bg-emerald-600 px-3 py-1.5 rounded-xl flex items-center gap-1">
            {lang === 'hi' ? 'ट्रैक' : 'Track'}
            <ChevronRight className="w-3.5 h-3.5" />
          </span>
        </button>
      )}

      {/* Minimal Cafe-First Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-700 via-emerald-600 to-teal-700 text-white p-4 shadow-lg shadow-emerald-700/20">
        <div className="absolute -right-8 -top-8 w-36 h-36 rounded-full bg-white/10 pointer-events-none" />
        <div className="absolute right-6 -bottom-10 w-28 h-28 rounded-full bg-amber-400/20 pointer-events-none" />

        <div className="relative z-10">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 bg-amber-400 text-slate-950 text-[10px] font-extrabold px-2.5 py-1 rounded-full tracking-wide">
              <Sparkles className="w-3 h-3" />
              <span>{lang === 'hi' ? 'अशो कैफ़े लाइव है' : 'ASHO CAFE IS LIVE'}</span>
            </span>
            <span
              className={`text-[10px] font-extrabold px-2.5 py-1 rounded-full ${
                activeCafeStore.isOpen
                  ? 'bg-white/20 text-white'
                  : 'bg-rose-500 text-white'
              }`}
            >
              {activeCafeStore.isOpen
                ? lang === 'hi'
                  ? '● खुला है'
                  : '● OPEN NOW'
                : lang === 'hi'
                ? '● अभी बंद है'
                : '● CLOSED'}
            </span>
          </div>

          <h1 className="text-xl font-extrabold leading-snug mt-2.5">
            {activeCafeStore.name[lang]}
          </h1>
          <p className="text-xs text-emerald-50/95 mt-1 leading-relaxed">
            {lang === 'hi'
              ? 'गरमा-गरम चाय, कॉफ़ी, मोमोज़, बर्गर और मैगी — सीधे आपके गाँव तक तेज़ डिलीवरी।'
              : 'Hot Chai, Coffee, Momos, Burgers, Maggi & Cold Drinks — delivered fresh to your doorstep.'}
          </p>

          <div className="mt-3 flex items-center gap-3 text-[11px] font-bold text-emerald-100">
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-amber-300" />
              {currentVillage.etaRange}
            </span>
            <span className="inline-flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-amber-300" />
              {currentVillage.name[lang]}
            </span>
            <span className="inline-flex items-center gap-0.5">
              <Star className="w-3.5 h-3.5 fill-amber-300 text-amber-300" />
              {activeCafeStore.rating}
            </span>
          </div>

          <div className="mt-3.5">
            <Link
              to="/menu"
              className="inline-flex items-center gap-2 bg-white text-emerald-800 hover:bg-amber-50 active:scale-[0.98] font-extrabold text-xs px-4 py-2.5 rounded-xl shadow-md transition"
            >
              <Coffee className="w-4 h-4 text-emerald-600" />
              <span>{lang === 'hi' ? 'कैफ़े मेन्यू देखें' : 'Explore Cafe Menu'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </section>

      {/* Cafe Closed Notice */}
      {!activeCafeStore.isOpen && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-3 text-xs font-bold text-rose-800">
          {lang === 'hi'
            ? '🔴 अशो कैफ़े अभी अस्थायी रूप से बंद है। कृपया कुछ देर बाद ऑर्डर करें।'
            : '🔴 Asho Cafe is currently closed for orders. Menu is view-only until the store reopens.'}
        </div>
      )}

      {/* Categories Section — Cafe Active Only, Others Locked "Coming Soon" */}
      <section>
        <div className="flex items-center justify-between mb-2.5">
          <h2 className="text-[15px] font-extrabold text-slate-900">
            {lang === 'hi' ? 'कैटेगरी' : 'Categories'}
          </h2>
          <span className="text-[11px] font-bold text-emerald-700">
            {lang === 'hi' ? 'कैफ़े चालू है' : 'Cafe Active'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {/* ONLY Active Clickable Category: CAFE */}
          <Link
            to="/menu"
            className="relative text-left rounded-2xl p-3.5 bg-gradient-to-br from-amber-50 via-orange-50 to-amber-100/90 border-2 border-amber-400 shadow-sm hover:shadow-md active:scale-[0.98] transition flex flex-col justify-between min-h-[144px]"
          >
            <span className="absolute top-2.5 right-2.5 bg-emerald-600 text-white text-[9px] font-extrabold px-2 py-0.5 rounded-full tracking-wide">
              {lang === 'hi' ? 'लाइव' : 'OPEN'}
            </span>

            <div className="w-11 h-11 rounded-2xl bg-white shadow-xs flex items-center justify-center text-2xl mb-2">
              ☕
            </div>

            <div>
              <h3 className="text-sm font-extrabold text-amber-950 leading-tight">
                {lang === 'hi' ? 'कैफ़े (Cafe)' : 'Cafe'}
              </h3>
              <p className="text-[11px] text-amber-900/80 font-medium mt-0.5">
                {lang === 'hi'
                  ? 'चाय, कॉफ़ी, मोमोज़, बर्गर, मैगी'
                  : 'Chai, Coffee, Momos, Burger'}
              </p>
              <div className="mt-2 pt-1.5 border-t border-amber-900/10 flex items-center justify-between text-[10px] font-extrabold text-emerald-800">
                <span>{availableProducts.length} items</span>
                <span>{currentVillage.etaRange}</span>
              </div>
            </div>
          </Link>

          {/* Locked Categories: Grocery, Medicine/Pharmacy, Clothing */}
          {LOCKED_CATEGORIES.map((cat) => (
            <div
              key={cat.id}
              aria-disabled="true"
              className="relative rounded-2xl p-3.5 bg-slate-100/90 border border-slate-200 flex flex-col justify-between min-h-[144px] opacity-75 select-none cursor-not-allowed"
            >
              <span className="absolute top-2.5 right-2.5 bg-slate-800 text-white text-[9px] font-extrabold px-2 py-0.5 rounded-full tracking-wide inline-flex items-center gap-1">
                <Lock className="w-2.5 h-2.5" />
                <span>{lang === 'hi' ? 'जल्द आ रहा है' : 'Coming Soon'}</span>
              </span>

              <div className="w-11 h-11 rounded-2xl bg-white/70 flex items-center justify-center text-2xl grayscale mb-2">
                {cat.emoji}
              </div>

              <div>
                <h3 className="text-[13px] font-extrabold text-slate-600 leading-tight">
                  {cat.name[lang]}
                </h3>
                <p className="text-[11px] text-slate-500 font-medium mt-0.5 line-clamp-1">
                  {cat.subtitle[lang]}
                </p>
                <div className="mt-2 pt-1.5 border-t border-slate-200/80 text-[10px] font-bold text-slate-400">
                  {lang === 'hi' ? 'लॉक्ड • जल्द शुरू होगा' : 'Locked • Launching soon'}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Popular Cafe Menu Items */}
      <section>
        <div className="flex items-center justify-between mb-2.5">
          <h2 className="text-[15px] font-extrabold text-slate-900">
            {lang === 'hi' ? 'कैफ़े मेन्यू' : 'Cafe Menu'}
          </h2>
          <Link
            to="/menu"
            className="text-xs font-bold text-emerald-700 hover:text-emerald-800 flex items-center gap-0.5"
          >
            {lang === 'hi' ? 'सभी देखें' : 'See All'}
            <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {availableProducts.map((prod) => (
            <ProductCard key={prod.id} product={prod} />
          ))}
        </div>
      </section>
    </div>
  );
};

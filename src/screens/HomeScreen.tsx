import React from 'react';
import {
  ArrowRight,
  Camera,
  ChevronRight,
  Clock,
  MapPin,
  PackageCheck,
  ShieldCheck,
  Sparkles,
  Star,
  Store,
  Zap,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CATEGORIES, PRODUCTS } from '../data/catalog';
import {
  getMappedStore,
  getMappedStoresForVillage,
  getStoreDistance,
} from '../data/locations';
import { t } from '../data/translations';
import { ProductCard } from '../components/ProductCard';

export const HomeScreen: React.FC = () => {
  const {
    lang,
    selectedVillageId,
    currentVillage,
    openCategory,
    setActiveTab,
    orders,
    setActiveTrackerOrderId,
  } = useApp();

  const mappedStores = getMappedStoresForVillage(selectedVillageId);
  const bestsellers = PRODUCTS.filter((p) => p.isBestseller);
  const activeOrder = orders.find((o) => o.stage !== 'delivered');

  const stageLabels = {
    placed: t('stagePlaced', lang),
    packed: t('stagePacked', lang),
    out_for_delivery: t('stageOut', lang),
    delivered: t('stageDelivered', lang),
  };

  return (
    <div className="px-3.5 pt-3 pb-28 space-y-5">
      {/* Active Order Live Strip */}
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
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-400">
                  {lang === 'hi' ? 'लाइव ऑर्डर' : 'LIVE ORDER'} • {activeOrder.id}
                </span>
              </div>
              <p className="text-sm font-extrabold truncate">
                {stageLabels[activeOrder.stage]}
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

      {/* Highlighted "Order via Photo (Parchi / Prescription)" Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-700 via-emerald-600 to-teal-700 text-white p-4 shadow-lg shadow-emerald-700/20">
        <div className="absolute -right-8 -top-8 w-36 h-36 rounded-full bg-white/10 pointer-events-none" />
        <div className="absolute right-6 -bottom-10 w-28 h-28 rounded-full bg-amber-400/20 pointer-events-none" />

        <div className="relative z-10">
          <div className="inline-flex items-center gap-1.5 bg-amber-400 text-slate-950 text-[10px] font-extrabold px-2.5 py-1 rounded-full tracking-wide shadow-xs">
            <Sparkles className="w-3 h-3" />
            <span>{t('photoBannerBadge', lang)}</span>
          </div>

          <h1 className="text-lg font-extrabold leading-snug mt-2.5 pr-4">
            {t('photoBannerTitle', lang)}
          </h1>
          <p className="text-xs text-emerald-50/95 mt-1 leading-relaxed max-w-[92%]">
            {t('photoBannerDesc', lang)}
          </p>

          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('photo')}
              className="inline-flex items-center gap-2 bg-white text-emerald-800 hover:bg-amber-50 active:scale-[0.98] font-extrabold text-xs px-4 py-2.5 rounded-xl shadow-md transition"
            >
              <Camera className="w-4 h-4 text-emerald-600" />
              <span>{t('photoBannerCta', lang)}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>

            <span className="text-[11px] font-semibold text-emerald-100 inline-flex items-center gap-1">
              <Zap className="w-3.5 h-3.5 text-amber-300" />
              {lang === 'hi' ? 'दवाई व किराना दोनों' : 'Kirana & Urgent Rx'}
            </span>
          </div>
        </div>
      </section>

      {/* 4 Bold Category Cards */}
      <section>
        <div className="flex items-center justify-between mb-2.5">
          <h2 className="text-[15px] font-extrabold text-slate-900">
            {t('shopByCategory', lang)}
          </h2>
          <button
            type="button"
            onClick={() => openCategory('all')}
            className="text-xs font-bold text-emerald-700 hover:text-emerald-800 flex items-center gap-0.5"
          >
            {t('viewAll', lang)}
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {CATEGORIES.map((cat) => {
            const store = getMappedStore(selectedVillageId, cat.id);
            const dist = getStoreDistance(store, selectedVillageId);
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => openCategory(cat.id)}
                className={`relative text-left rounded-2xl p-3.5 bg-gradient-to-br ${cat.gradient} border ${cat.borderTint} hover:shadow-md active:scale-[0.98] transition flex flex-col justify-between min-h-[146px]`}
              >
                {cat.urgentBadge && (
                  <span className="absolute top-2.5 right-2.5 bg-rose-600 text-white text-[9px] font-extrabold px-2 py-0.5 rounded-full tracking-wide shadow-xs">
                    {cat.urgentBadge[lang]}
                  </span>
                )}

                <div className="w-11 h-11 rounded-2xl bg-white/90 shadow-xs flex items-center justify-center text-2xl mb-2">
                  {cat.emoji}
                </div>

                <div>
                  <h3 className={`text-[13px] font-extrabold leading-tight ${cat.accentText}`}>
                    {cat.name[lang]}
                  </h3>
                  <p className="text-[11px] text-slate-600 font-medium mt-0.5 line-clamp-1">
                    {cat.subtitle[lang]}
                  </p>

                  <div className="mt-2 pt-1.5 border-t border-black/5 flex items-center justify-between text-[10px] font-bold text-slate-700">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-2.5 h-2.5 text-emerald-700" />
                      {store.etaMins}
                    </span>
                    <span className="text-slate-500">{dist}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Mapped Nearest Local Stores (Village-Wise Store Routing Highlight) */}
      <section>
        <div className="flex items-center justify-between mb-2.5">
          <div>
            <h2 className="text-[15px] font-extrabold text-slate-900">
              {t('mappedStoresTitle', lang)}
            </h2>
            <p className="text-[11px] text-slate-500 font-medium flex items-center gap-1 mt-0.5">
              <MapPin className="w-3 h-3 text-emerald-600" />
              {currentVillage.name[lang]} • {currentVillage.hubName[lang]}
            </p>
          </div>
        </div>

        <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1 -mx-3.5 px-3.5">
          {mappedStores.map((store) => {
            const cat = CATEGORIES.find((c) => c.id === store.category)!;
            const dist = getStoreDistance(store, selectedVillageId);
            return (
              <button
                key={store.id}
                type="button"
                onClick={() => openCategory(store.category)}
                className="w-[235px] shrink-0 text-left bg-white rounded-2xl border border-slate-200 p-3 shadow-xs hover:border-emerald-400 transition"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center text-lg shrink-0">
                      {cat.emoji}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-slate-900 truncate">
                        {store.name[lang]}
                      </p>
                      <p className="text-[10px] text-slate-500 truncate">{store.address[lang]}</p>
                    </div>
                  </div>
                </div>

                <div className="mt-2.5 flex items-center justify-between text-[10px] font-bold">
                  <span className="inline-flex items-center gap-1 text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                    <Clock className="w-2.5 h-2.5" />
                    {store.etaMins}
                  </span>
                  <span className="text-slate-600">
                    {dist} {t('away', lang)}
                  </span>
                  <span className="inline-flex items-center gap-0.5 text-amber-600">
                    <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-500" />
                    {store.rating}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Bestsellers & Daily Essentials */}
      <section>
        <div className="flex items-center justify-between mb-2.5">
          <h2 className="text-[15px] font-extrabold text-slate-900">
            {t('bestsellersTitle', lang)}
          </h2>
          <button
            type="button"
            onClick={() => openCategory('all')}
            className="text-xs font-bold text-emerald-700 flex items-center gap-0.5"
          >
            {t('viewAll', lang)}
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {bestsellers.map((prod) => (
            <ProductCard key={prod.id} product={prod} />
          ))}
        </div>
      </section>

      {/* Trust & Partner Onboarding Strip */}
      <section className="rounded-2xl bg-slate-900 text-white p-4 space-y-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
            <Store className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold">
              {lang === 'hi'
                ? 'क्या आपकी दुकान है या बाइक/साइकिल है?'
                : 'Own a Local Shop or Have a Bike / Cycle?'}
            </h3>
            <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
              {lang === 'hi'
                ? 'अशो से जुड़कर अपने गाँव में रोज़ कमाई करें — ज़ीरो जॉइनिंग फीस।'
                : 'Partner with Asho to grow local orders or earn daily as a village delivery rider.'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('account')}
            className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold transition"
          >
            {t('registerShopTab', lang)}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('account')}
            className="py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-extrabold transition"
          >
            {t('joinDeliveryTab', lang)}
          </button>
        </div>

        <div className="pt-2 border-t border-white/10 flex items-center justify-between text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            {lang === 'hi' ? '100% असली लोकल दुकानें' : '100% Verified Local Shops'}
          </span>
          <span>COD + UPI</span>
        </div>
      </section>
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import { Camera, Clock, MapPin, Phone, ShieldCheck, Star, Store } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CATEGORIES } from '../data/catalog';
import { CategoryId } from '../types';
import { t } from '../data/translations';
import { ProductCard } from '../components/ProductCard';

type SubFilter = 'all' | 'bestsellers' | 'under100';

export const CategoriesScreen: React.FC = () => {
  const {
    lang,
    products,
    getMappedStoreFor,
    getDistanceForStore,
    selectedVillageId,
    currentVillage,
    selectedCategory,
    setSelectedCategory,
    searchQuery,
    setSearchQuery,
    setActiveTab,
  } = useApp();

  const [subFilter, setSubFilter] = useState<SubFilter>('all');

  const activeStore =
    selectedCategory === 'all' ? null : getMappedStoreFor(selectedVillageId, selectedCategory);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (p.inStock === false) return false;
      if (selectedCategory !== 'all' && p.category !== selectedCategory) return false;
      if (subFilter === 'bestsellers' && !p.isBestseller) return false;
      if (subFilter === 'under100' && p.price > 100) return false;
      if (!q) return true;
      return (
        p.name.en.toLowerCase().includes(q) ||
        p.name.hi.toLowerCase().includes(q) ||
        p.unit.en.toLowerCase().includes(q) ||
        p.searchKeywords.some((kw) => kw.toLowerCase().includes(q))
      );
    });
  }, [products, selectedCategory, subFilter, searchQuery]);

  const catOptions: { id: CategoryId | 'all'; label: string; emoji: string }[] = [
    { id: 'all', label: lang === 'hi' ? 'सभी सामान' : 'All Items', emoji: '✨' },
    ...CATEGORIES.map((c) => ({ id: c.id, label: c.shortName[lang], emoji: c.emoji })),
  ];

  return (
    <div className="pb-28">
      {/* Category Tabs Strip */}
      <div className="sticky top-[106px] z-20 bg-white/95 backdrop-blur-md border-b border-slate-200 px-3.5 py-2.5">
        <div className="flex gap-2 overflow-x-auto no-scrollbar">
          {catOptions.map((c) => {
            const active = selectedCategory === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedCategory(c.id)}
                className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-extrabold transition ${
                  active
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <span>{c.emoji}</span>
                <span>{c.label}</span>
              </button>
            );
          })}
        </div>

        {/* Sub-filters */}
        <div className="flex items-center gap-2 mt-2">
          {(
            [
              { id: 'all', label: lang === 'hi' ? 'सब कुछ' : 'All' },
              { id: 'bestsellers', label: lang === 'hi' ? 'पॉपुलर' : 'Bestsellers' },
              { id: 'under100', label: lang === 'hi' ? '₹100 के अंदर' : 'Under ₹100' },
            ] as { id: SubFilter; label: string }[]
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setSubFilter(f.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                subFilter === f.id
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              {f.label}
            </button>
          ))}
          <span className="ml-auto text-[11px] font-semibold text-slate-400">
            {filteredProducts.length} {lang === 'hi' ? 'आइटम' : 'items'}
          </span>
        </div>
      </div>

      <div className="px-3.5 pt-3 space-y-3.5">
        {/* Mapped Local Store Attribution Card */}
        {activeStore ? (
          <div className="rounded-2xl bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200 p-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1 text-[10px] font-extrabold text-emerald-700 uppercase tracking-wide">
                  <Store className="w-3 h-3" />
                  <span>
                    {t('fulfilledBy', lang)} ({currentVillage.name[lang]})
                  </span>
                </div>
                <h2 className="text-sm font-extrabold text-slate-900 mt-0.5 truncate">
                  {activeStore.name[lang]}
                </h2>
                <p className="text-[11px] text-slate-600 flex items-center gap-1 mt-0.5">
                  <MapPin className="w-3 h-3 text-emerald-600 shrink-0" />
                  <span className="truncate">
                    {activeStore.address[lang]} • {getDistanceForStore(activeStore, selectedVillageId)}{' '}
                    {t('away', lang)}
                  </span>
                </p>
              </div>
              <a
                href={`tel:${activeStore.phone}`}
                className="shrink-0 w-9 h-9 rounded-xl bg-white border border-emerald-200 text-emerald-700 flex items-center justify-center hover:bg-emerald-600 hover:text-white transition shadow-xs"
                title={`Call ${activeStore.name.en}`}
              >
                <Phone className="w-4 h-4" />
              </a>
            </div>

            <div className="mt-2.5 pt-2 border-t border-emerald-200/70 flex flex-wrap items-center gap-2 text-[11px] font-bold">
              <span className="inline-flex items-center gap-1 bg-white px-2 py-0.5 rounded-full text-emerald-800 border border-emerald-100">
                <Clock className="w-3 h-3 text-emerald-600" />
                {activeStore.etaMins}
              </span>
              <span className="inline-flex items-center gap-1 bg-white px-2 py-0.5 rounded-full text-amber-700 border border-amber-100">
                <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                {activeStore.rating} ({activeStore.reviewsCount})
              </span>
              <span className="inline-flex items-center gap-1 text-emerald-700 ml-auto">
                <ShieldCheck className="w-3.5 h-3.5" />
                {t('verified', lang)}
              </span>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl bg-slate-100 border border-slate-200 px-3.5 py-2.5 flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700">
              {lang === 'hi'
                ? `${currentVillage.name.hi} के सभी 4 नज़दीकी स्टोर से सामान`
                : `Showing items from all 4 nearest stores for ${currentVillage.name.en}`}
            </span>
            <span className="font-extrabold text-emerald-700 shrink-0 ml-2">
              {currentVillage.etaRange}
            </span>
          </div>
        )}

        {/* Urgent Prescription Banner inside Medicines */}
        {selectedCategory === 'medicines' && (
          <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-rose-900">
                {lang === 'hi' ? '🩺 डॉक्टर का पर्चा (Prescription) है?' : '🩺 Have a Doctor Prescription?'}
              </p>
              <p className="text-[11px] text-rose-700 mt-0.5 leading-snug">{t('rxNote', lang)}</p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('photo')}
              className="shrink-0 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-xs transition"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>{t('uploadRxBtn', lang)}</span>
            </button>
          </div>
        )}

        {/* Product Grid */}
        {filteredProducts.length > 0 ? (
          <div className="grid grid-cols-2 gap-2.5">
            {filteredProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        ) : (
          <div className="text-center py-12 px-4 bg-white rounded-3xl border border-slate-200">
            <div className="text-4xl mb-2">🔍</div>
            <h3 className="text-sm font-extrabold text-slate-900">
              {lang === 'hi' ? 'कोई सामान नहीं मिला' : 'No matching items found'}
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              {lang === 'hi'
                ? 'आप सीधे पर्ची की फोटो भेजकर भी कोई भी सामान मँगवा सकते हैं!'
                : 'You can also upload a handwritten parchi photo for any unlisted local item!'}
            </p>
            <div className="mt-4 flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSubFilter('all');
                  setSelectedCategory('all');
                }}
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700"
              >
                {lang === 'hi' ? 'फ़िल्टर हटाएँ' : 'Reset Filters'}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('photo')}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-extrabold"
              >
                {t('photoBannerCta', lang)}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

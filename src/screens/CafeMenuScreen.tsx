import React, { useMemo, useState } from 'react';
import { Clock, ExternalLink, MapPin, Phone, Star } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ProductCard } from '../components/ProductCard';
import { buildGoogleMapsUrl } from '../config/cafeLocation';
import { DEFAULT_CAFE_STORE_ID } from '../data/cafeCatalog';
import { isChahaChillumCafe } from '../lib/supabaseService';

export const CafeMenuScreen: React.FC = () => {
  const {
    lang,
    stores,
    activeCafeStore,
    selectCafeStore,
    activeCafeCoords,
    products,
    currentVillage,
    searchQuery,
    setSearchQuery,
  } = useApp();

  const [selectedMenuCat, setSelectedMenuCat] = useState<string>('All');

  const availableProducts = useMemo(() => {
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

  const menuCategories = useMemo(() => {
    const unique = Array.from(new Set(availableProducts.map((p) => p.category)));
    return ['All', ...unique];
  }, [availableProducts]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return availableProducts.filter((p) => {
      if (selectedMenuCat !== 'All' && p.category !== selectedMenuCat) return false;
      if (!q) return true;
      return (
        p.name.en.toLowerCase().includes(q) ||
        p.name.hi.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.searchKeywords.some((kw) => kw.toLowerCase().includes(q))
      );
    });
  }, [availableProducts, selectedMenuCat, searchQuery]);

  const displayCafeName =
    activeCafeStore.name.en === 'Asho Town Cafe'
      ? lang === 'hi'
        ? 'चाहाचिलम कैफ़े'
        : 'ChahaChillum Cafe'
      : activeCafeStore.name[lang];

  return (
    <div className="pb-28">
      {/* Compact Cafe Switcher Strip (when multiple approved cafes exist) */}
      {stores.length > 1 && (
        <div className="px-4 pt-3">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            {stores.map((st) => {
              const selected = st.id === activeCafeStore.id;
              const label =
                st.name.en === 'Asho Town Cafe'
                  ? lang === 'hi'
                    ? 'चाहाचिलम कैफ़े'
                    : 'ChahaChillum Cafe'
                  : st.name[lang];
              return (
                <button
                  key={st.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    selectCafeStore(st.id);
                    setSelectedMenuCat('All');
                  }}
                  className={`shrink-0 h-[46px] max-w-[205px] px-3 rounded-xl border flex items-center gap-2 text-left transition ${
                    selected
                      ? 'bg-[#111827] text-white border-[#111827]'
                      : 'bg-white text-[#111827] border-[#E8ECF0] hover:border-[#EA580C]/50'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-heading text-[12px] font-bold leading-tight truncate">
                      {label}
                    </p>
                    <p
                      className={`text-[10px] leading-tight truncate mt-0.5 ${
                        selected ? 'text-slate-300' : 'text-[#6B7280]'
                      }`}
                    >
                      {st.area || st.address[lang]}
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

      {/* Restaurant Summary Header */}
      <div className="px-4 pt-3.5">
        <div className="card-surface rounded-2xl p-4 space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-heading text-[18px] font-extrabold text-[#111827] truncate">
                  {displayCafeName}
                </h1>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                    activeCafeStore.isOpen
                      ? 'bg-[#F0FDF4] text-[#15803D] border border-green-200'
                      : 'bg-[#FEF2F2] text-[#991B1B] border border-red-200'
                  }`}
                >
                  {activeCafeStore.isOpen ? 'OPEN' : 'CLOSED'}
                </span>
              </div>
              <p className="text-[12px] text-[#6B7280] flex items-center gap-1 mt-1 truncate">
                <MapPin className="w-3.5 h-3.5 text-[#EA580C] shrink-0" />
                <span className="truncate">{activeCafeStore.address[lang]}</span>
              </p>
            </div>

            <a
              href={`tel:${activeCafeStore.phone}`}
              aria-label="Call Cafe"
              className="w-9 h-9 rounded-full bg-[#F5F7FA] border border-[#E8ECF0] hover:border-[#15803D] text-[#111827] hover:text-[#15803D] flex items-center justify-center shrink-0 transition"
            >
              <Phone className="w-4 h-4" />
            </a>
          </div>

          <div className="pt-2.5 border-t border-[#E8ECF0] flex flex-wrap items-center gap-2 text-[12px]">
            <span className="inline-flex items-center gap-1 bg-[#15803D] text-white font-bold px-2 py-0.5 rounded-md text-[11px] tabular-nums">
              {activeCafeStore.rating.toFixed(1)}
              <Star className="w-3 h-3 fill-white text-white" />
            </span>
            <span className="font-medium text-[#111827] inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-[#6B7280]" />
              {currentVillage.etaRange}
            </span>
            <a
              href={buildGoogleMapsUrl(activeCafeCoords.lat, activeCafeCoords.lng)}
              target="_blank"
              rel="noopener noreferrer"
              className="ml-auto px-2.5 py-1 rounded-lg bg-[#FFF7ED] hover:bg-orange-100 border border-orange-200 text-[#C2410C] text-[11px] font-semibold inline-flex items-center gap-1 transition"
            >
              <MapPin className="w-3 h-3" />
              <span>{lang === 'hi' ? 'Google Maps पर देखें' : 'View on Google Maps'}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </div>

      {/* Sticky Category Filter Bar */}
      <div className="sticky top-[106px] z-20 bg-[#F5F7FA]/95 backdrop-blur-xs px-4 py-3">
        <div className="flex gap-2 overflow-x-auto no-scrollbar">
          {menuCategories.map((cat) => {
            const active = selectedMenuCat === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedMenuCat(cat)}
                className={`shrink-0 px-3.5 py-1.5 rounded-full text-[12px] font-semibold border transition ${
                  active
                    ? 'bg-[#111827] text-white border-[#111827]'
                    : 'bg-white text-[#6B7280] border-[#E8ECF0] hover:text-[#111827]'
                }`}
              >
                {cat === 'All' ? (lang === 'hi' ? 'सभी मेन्यू' : 'All Menu') : cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* Horizontal Swiggy/Zomato Menu List */}
      <div className="px-4">
        {filteredProducts.length > 0 ? (
          <div className="card-surface rounded-2xl overflow-hidden divide-y divide-[#E8ECF0]">
            {filteredProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        ) : (
          <div className="card-surface rounded-2xl py-12 px-4 text-center">
            <p className="text-3xl mb-2">☕</p>
            <h3 className="font-heading text-[15px] font-bold text-[#111827]">
              {lang === 'hi' ? 'कोई आइटम नहीं मिला' : 'No matching items found'}
            </h3>
            <p className="text-[12px] text-[#6B7280] mt-1">
              {lang === 'hi' ? 'कृपया कोई दूसरा शब्द खोजें।' : 'Try clearing search or picking another category.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedMenuCat('All');
              }}
              className="mt-4 px-4 py-2 rounded-xl bg-[#EA580C] text-white text-[12px] font-semibold"
            >
              {lang === 'hi' ? 'पूरा मेन्यू देखें' : 'Reset Menu Filters'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

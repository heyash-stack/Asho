import React, { useMemo, useState } from 'react';
import { Clock, Coffee, MapPin, Phone, Star } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ProductCard } from '../components/ProductCard';

export const CafeMenuScreen: React.FC = () => {
  const { lang, activeCafeStore, products, currentVillage, searchQuery, setSearchQuery } =
    useApp();

  const [selectedMenuCat, setSelectedMenuCat] = useState<string>('All');

  const availableProducts = useMemo(
    () => products.filter((p) => p.inStock !== false),
    [products]
  );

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

  return (
    <div className="pb-28">
      {/* Sticky Cafe Category Pills */}
      <div className="sticky top-[106px] z-20 bg-white/95 backdrop-blur-md border-b border-slate-200 px-3.5 py-2.5">
        <div className="flex gap-2 overflow-x-auto no-scrollbar">
          {menuCategories.map((cat) => {
            const active = selectedMenuCat === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedMenuCat(cat)}
                className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-extrabold transition ${
                  active
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {cat === 'All' ? (lang === 'hi' ? 'सभी आइटम' : 'All Menu') : cat}
              </button>
            );
          })}
        </div>
      </div>

      <div className="px-3.5 pt-3 space-y-3.5">
        {/* Cafe Store Info Card */}
        <div className="rounded-2xl bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200 p-3.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-amber-900 uppercase">
                  <Coffee className="w-3 h-3" />
                  ASHO CAFE
                </span>
                <span
                  className={`text-[9px] font-extrabold px-2 py-0.5 rounded-full ${
                    activeCafeStore.isOpen
                      ? 'bg-emerald-600 text-white'
                      : 'bg-rose-600 text-white'
                  }`}
                >
                  {activeCafeStore.isOpen ? 'OPEN' : 'CLOSED'}
                </span>
              </div>
              <h1 className="text-sm font-extrabold text-slate-900 mt-0.5 truncate">
                {activeCafeStore.name[lang]}
              </h1>
              <p className="text-[11px] text-slate-600 flex items-center gap-1 mt-0.5 truncate">
                <MapPin className="w-3 h-3 text-emerald-600 shrink-0" />
                <span className="truncate">{activeCafeStore.address[lang]}</span>
              </p>
            </div>

            <a
              href={`tel:${activeCafeStore.phone}`}
              className="shrink-0 w-9 h-9 rounded-xl bg-white border border-amber-200 text-emerald-700 flex items-center justify-center hover:bg-emerald-600 hover:text-white transition shadow-xs"
              title="Call Cafe"
            >
              <Phone className="w-4 h-4" />
            </a>
          </div>

          <div className="mt-2.5 pt-2 border-t border-amber-200/70 flex items-center gap-2 text-[11px] font-bold">
            <span className="inline-flex items-center gap-1 bg-white px-2 py-0.5 rounded-full text-emerald-800 border border-emerald-100">
              <Clock className="w-3 h-3 text-emerald-600" />
              {currentVillage.etaRange}
            </span>
            <span className="inline-flex items-center gap-1 bg-white px-2 py-0.5 rounded-full text-amber-700 border border-amber-100">
              <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
              {activeCafeStore.rating}
            </span>
            <span className="ml-auto text-[11px] text-slate-500">
              {filteredProducts.length} {lang === 'hi' ? 'आइटम' : 'items'}
            </span>
          </div>
        </div>

        {/* Product Grid */}
        {filteredProducts.length > 0 ? (
          <div className="grid grid-cols-2 gap-2.5">
            {filteredProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        ) : (
          <div className="text-center py-12 px-4 bg-white rounded-3xl border border-slate-200">
            <div className="text-4xl mb-2">☕</div>
            <h3 className="text-sm font-extrabold text-slate-900">
              {lang === 'hi' ? 'कोई आइटम नहीं मिला' : 'No cafe items found'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedMenuCat('All');
              }}
              className="mt-3 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-extrabold"
            >
              {lang === 'hi' ? 'सभी आइटम देखें' : 'Show All Menu Items'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

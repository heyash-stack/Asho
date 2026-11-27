import React from 'react';
import { Clock, Minus, Plus } from 'lucide-react';
import { Product } from '../types';
import { useApp } from '../context/AppContext';
import { t } from '../data/translations';

interface ProductCardProps {
  product: Product;
}

export const ProductCard: React.FC<ProductCardProps> = ({ product }) => {
  const { lang, activeCafeStore, currentVillage, getItemQty, addToCart, decrementCart } = useApp();
  const qty = getItemQty(product.id);
  const discountPct =
    product.mrp > product.price
      ? Math.round(((product.mrp - product.price) / product.mrp) * 100)
      : 0;
  const isClosed = !activeCafeStore.isOpen;

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 p-2.5 flex flex-col justify-between shadow-[0_1px_3px_rgba(15,23,42,0.04)] hover:border-emerald-300 transition w-full">
      <div>
        {/* Image or Crisp Emoji Box */}
        <div
          className={`relative rounded-xl ${product.bgTint} h-28 flex items-center justify-center overflow-hidden mb-2`}
        >
          {product.imageUrl ? (
            <img
              src={product.imageUrl}
              alt={product.name.en}
              loading="lazy"
              className="w-full h-full object-cover"
            />
          ) : (
            <span className="text-4xl select-none drop-shadow-xs" role="img" aria-label={product.name.en}>
              {product.emoji}
            </span>
          )}

          {discountPct > 0 && (
            <span className="absolute top-1.5 left-1.5 bg-emerald-600 text-white text-[9px] font-extrabold px-1.5 py-0.5 rounded-md shadow-xs">
              {discountPct}% OFF
            </span>
          )}

          <span className="absolute bottom-1.5 left-1.5 bg-white/90 backdrop-blur-xs text-slate-800 text-[9px] font-bold px-1.5 py-0.5 rounded-md border border-slate-200/70">
            {product.category}
          </span>
        </div>

        {/* ETA Pill */}
        <div className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded-md mb-1">
          <Clock className="w-2.5 h-2.5 text-emerald-600" />
          <span>{currentVillage.etaRange}</span>
        </div>

        {/* Title & Unit */}
        <h3 className="text-[13px] font-bold text-slate-900 leading-snug line-clamp-2 min-h-[34px]">
          {product.name[lang]}
        </h3>
        <p className="text-[11px] font-medium text-slate-500 mt-0.5 truncate">
          {product.unit[lang]}
        </p>
      </div>

      {/* Price + ADD Stepper */}
      <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between gap-1">
        <div>
          <div className="text-sm font-extrabold text-slate-900 leading-none">
            ₹{product.price}
          </div>
          {product.mrp > product.price && (
            <div className="text-[10px] text-slate-400 line-through font-medium mt-0.5">
              ₹{product.mrp}
            </div>
          )}
        </div>

        {qty === 0 ? (
          <button
            type="button"
            disabled={isClosed}
            onClick={() => addToCart(product.id)}
            className="px-3.5 py-1.5 rounded-xl border-2 border-emerald-600 bg-emerald-50/70 hover:bg-emerald-600 hover:text-white disabled:opacity-45 disabled:hover:bg-emerald-50 disabled:hover:text-emerald-700 text-emerald-700 font-extrabold text-xs tracking-wide transition active:scale-95"
          >
            {isClosed ? (lang === 'hi' ? 'बंद' : 'CLOSED') : t('add', lang)}
          </button>
        ) : (
          <div className="inline-flex items-center bg-emerald-600 text-white rounded-xl overflow-hidden shadow-xs">
            <button
              type="button"
              onClick={() => decrementCart(product.id)}
              aria-label="Decrease quantity"
              className="px-2 py-1.5 hover:bg-emerald-700 active:bg-emerald-800 transition"
            >
              <Minus className="w-3.5 h-3.5 stroke-[2.8]" />
            </button>
            <span className="px-1.5 text-xs font-extrabold min-w-[20px] text-center">{qty}</span>
            <button
              type="button"
              onClick={() => addToCart(product.id)}
              aria-label="Increase quantity"
              className="px-2 py-1.5 hover:bg-emerald-700 active:bg-emerald-800 transition"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.8]" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

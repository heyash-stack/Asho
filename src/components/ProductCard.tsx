import React, { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { Product } from '../types';
import { useApp } from '../context/AppContext';

interface ProductCardProps {
  product: Product;
}

const APPETIZING_HINTS: Record<string, { en: string; hi: string }> = {
  'cafe-chai': {
    en: 'Freshly brewed ginger & cardamom kulhad chai',
    hi: 'अदरक और इलायची की ताज़ा कुल्हड़ चाय',
  },
  'cafe-coffee': {
    en: 'Creamy frothy hot cafe coffee made to order',
    hi: 'क्रीमी और गरमा-गरम फ्रॉथी कॉफ़ी',
  },
  'cafe-momos': {
    en: '8 steamed veg momos served with spicy red chutney',
    hi: '8 गरमा-गरम वेज मोमोज़ और तीखी चटनी',
  },
  'cafe-burger': {
    en: 'Crispy spiced aloo tikki with fresh veggies & mayo',
    hi: 'क्रिस्पी आलू टिक्की, ताज़ी सब्ज़ियाँ और मेयो',
  },
  'cafe-maggi': {
    en: 'Classic hot mountain-style masala Maggi bowl',
    hi: 'गरमा-गरम पहाड़ी स्टाइल मसाला मैगी',
  },
  'cafe-cold-drink': {
    en: 'Ice-cold refreshing 300 ml chilled beverage',
    hi: 'बर्फ़ जैसा ठंडा 300 मिली कोल्ड ड्रिंक',
  },
};

export const ProductCard: React.FC<ProductCardProps> = ({ product }) => {
  const { lang, activeCafeStore, getItemQty, addToCart, decrementCart } = useApp();
  const [imgFailed, setImgFailed] = useState(false);

  const qty = getItemQty(product.id);
  const isClosed = !activeCafeStore.isOpen;
  const description =
    APPETIZING_HINTS[product.id]?.[lang] || `${product.unit[lang]} • Freshly prepared at cafe`;

  const hasValidImage = Boolean(product.imageUrl && !imgFailed);

  return (
    <div className="flex items-start justify-between gap-3.5 py-4 px-4 bg-white">
      {/* Left: Veg dot, Name, Price, Short 1-line Description */}
      <div className="flex-1 min-w-0 pr-1">
        <div className="flex items-center gap-2 mb-1">
          {/* Authentic Indian Pure Veg Symbol */}
          <span
            title="Pure Veg"
            className="w-3.5 h-3.5 rounded-[3px] border border-[#15803D] flex items-center justify-center shrink-0"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[#15803D]" />
          </span>

          {product.isBestseller && (
            <span className="text-[11px] font-semibold text-[#EA580C]">
              ★ {lang === 'hi' ? 'बेस्टसेलर' : 'Bestseller'}
            </span>
          )}
        </div>

        <h3 className="font-heading text-[15px] font-bold text-[#111827] leading-snug">
          {product.name[lang]}
        </h3>

        <div className="flex items-baseline gap-1.5 mt-1 tabular-nums">
          <span className="text-[14px] font-semibold text-[#111827]">₹{product.price}</span>
          {product.mrp > product.price && (
            <span className="text-[12px] text-[#6B7280] line-through">₹{product.mrp}</span>
          )}
        </div>

        <p className="text-[12px] text-[#6B7280] mt-1.5 line-clamp-1 leading-relaxed">
          {description}
        </p>
      </div>

      {/* Right: 88x88 Square Food Thumbnail + Overlapping White + ADD / Stepper */}
      <div className="flex flex-col items-center shrink-0 w-[92px]">
        <div className="w-[88px] h-[88px] rounded-xl overflow-hidden border border-[#E8ECF0] bg-[#FDF6EE] flex flex-col items-center justify-center relative">
          {hasValidImage ? (
            <img
              src={product.imageUrl}
              alt={product.name.en}
              loading="lazy"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center bg-[#FDF6EE] px-1">
              <span className="text-3xl leading-none select-none" role="img" aria-label={product.name.en}>
                {product.emoji || '☕'}
              </span>
              <span className="text-[9px] font-semibold text-[#9A3412]/70 mt-1 truncate max-w-full">
                {product.category}
              </span>
            </div>
          )}
        </div>

        {/* Overlapping Swiggy/Zomato Style ADD / Stepper */}
        <div className="-mt-3.5 z-10 w-[76px]">
          {qty === 0 ? (
            <button
              type="button"
              disabled={isClosed}
              onClick={() => addToCart(product.id)}
              className="w-full py-1.5 rounded-lg bg-white hover:bg-[#F0FDF4] disabled:bg-slate-50 disabled:text-slate-400 text-[#15803D] border border-[#E8ECF0] shadow-[0_2px_6px_rgba(0,0,0,0.08)] text-[12px] font-bold tracking-wide transition active:scale-95"
            >
              {isClosed ? (lang === 'hi' ? 'बंद' : 'CLOSED') : lang === 'hi' ? '+ जोड़ें' : '+ ADD'}
            </button>
          ) : (
            <div className="w-full py-1 px-1.5 rounded-lg bg-[#15803D] text-white shadow-[0_2px_6px_rgba(21,128,61,0.28)] flex items-center justify-between">
              <button
                type="button"
                onClick={() => decrementCart(product.id)}
                aria-label="Decrease quantity"
                className="p-0.5 hover:bg-white/15 rounded"
              >
                <Minus className="w-3.5 h-3.5 stroke-[2.5]" />
              </button>
              <span className="text-[12px] font-bold tabular-nums">{qty}</span>
              <button
                type="button"
                onClick={() => addToCart(product.id)}
                aria-label="Increase quantity"
                className="p-0.5 hover:bg-white/15 rounded"
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

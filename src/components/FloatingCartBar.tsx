import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, ShoppingBag } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const FloatingCartBar: React.FC = () => {
  const { cartCount, grandTotal, lang } = useApp();
  const { pathname } = useLocation();

  if (
    cartCount === 0 ||
    pathname === '/cart' ||
    pathname.startsWith('/shop') ||
    pathname.startsWith('/delivery') ||
    pathname.startsWith('/admin')
  ) {
    return null;
  }

  return (
    <div className="fixed bottom-[70px] left-1/2 -translate-x-1/2 w-full max-w-[460px] px-3.5 z-30 pointer-events-none">
      <Link
        to="/cart"
        className="pointer-events-auto w-full bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white rounded-2xl px-4 py-3 shadow-xl shadow-emerald-900/25 flex items-center justify-between transition"
      >
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-white/15 flex items-center justify-center">
            <ShoppingBag className="w-4 h-4" />
          </div>
          <div className="text-left">
            <p className="text-[11px] font-bold text-emerald-100 leading-none">
              {cartCount}{' '}
              {cartCount === 1
                ? lang === 'hi'
                  ? 'आइटम'
                  : 'item'
                : lang === 'hi'
                ? 'आइटम'
                : 'items'}
            </p>
            <p className="text-sm font-extrabold leading-tight mt-0.5">₹{grandTotal}</p>
          </div>
        </div>

        <div className="inline-flex items-center gap-1.5 text-xs font-extrabold bg-white/15 px-3 py-1.5 rounded-xl">
          <span>{lang === 'hi' ? 'कार्ट देखें' : 'View Cart'}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </div>
      </Link>
    </div>
  );
};

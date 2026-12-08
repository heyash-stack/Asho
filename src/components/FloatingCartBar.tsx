import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const FloatingCartBar: React.FC = () => {
  const { cartCount, cartSubtotal, lang } = useApp();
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
    <div className="fixed bottom-[66px] left-1/2 -translate-x-1/2 w-full max-w-[480px] px-4 z-30 pointer-events-none">
      <Link
        to="/cart"
        className="pointer-events-auto w-full bg-[#15803D] hover:bg-[#166534] active:scale-[0.99] text-white rounded-xl px-4 py-3 shadow-[0_6px_20px_rgba(21,128,61,0.28)] flex items-center justify-between transition"
      >
        <div className="flex items-center gap-2 text-[13px] font-semibold tabular-nums">
          <span>
            {cartCount}{' '}
            {cartCount === 1
              ? lang === 'hi'
                ? 'आइटम'
                : 'Item'
              : lang === 'hi'
              ? 'आइटम'
              : 'Items'}
          </span>
          <span className="opacity-45">|</span>
          <span className="font-bold text-[14px]">₹{cartSubtotal}</span>
        </div>

        <span className="inline-flex items-center gap-1.5 text-[13px] font-bold">
          <span>{lang === 'hi' ? 'कार्ट देखें' : 'View Cart'}</span>
          <ArrowRight className="w-4 h-4" />
        </span>
      </Link>
    </div>
  );
};

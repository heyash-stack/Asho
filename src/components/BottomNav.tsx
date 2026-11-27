import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { Coffee, Home, ShoppingBag, User } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const BottomNav: React.FC = () => {
  const { cartCount, lang, orders } = useApp();
  const { pathname } = useLocation();

  // Hide customer bottom nav on dedicated role panels
  if (
    pathname.startsWith('/shop') ||
    pathname.startsWith('/delivery') ||
    pathname.startsWith('/admin')
  ) {
    return null;
  }

  const activeOrdersCount = orders.filter(
    (o) => o.status !== 'delivered' && o.status !== 'cancelled'
  ).length;

  const tabs = [
    { to: '/', end: true, label: lang === 'hi' ? 'होम' : 'Home', icon: Home },
    { to: '/menu', label: lang === 'hi' ? 'कैफ़े मेन्यू' : 'Cafe Menu', icon: Coffee },
    {
      to: '/cart',
      label: lang === 'hi' ? 'कार्ट' : 'Cart',
      icon: ShoppingBag,
      badge: cartCount,
      badgeTone: 'cart' as const,
    },
    {
      to: '/account',
      label: lang === 'hi' ? 'मेरे ऑर्डर' : 'My Orders',
      icon: User,
      badge: activeOrdersCount,
      badgeTone: 'orders' as const,
    },
  ];

  return (
    <nav
      aria-label="Bottom Navigation"
      className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[460px] z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 safe-bottom shadow-[0_-6px_24px_rgba(15,23,42,0.06)]"
    >
      <div className="grid grid-cols-4 items-center px-2 py-2">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <NavLink
              key={tab.to}
              to={tab.to}
              end={tab.end}
              className={({ isActive }) =>
                `relative flex flex-col items-center justify-center py-1 rounded-xl transition ${
                  isActive ? 'text-emerald-700' : 'text-slate-500 hover:text-slate-800'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <div className="relative">
                    <Icon className={`w-5 h-5 ${isActive ? 'stroke-[2.5]' : 'stroke-[1.9]'}`} />
                    {tab.badge !== undefined && tab.badge > 0 && (
                      <span
                        className={`absolute -top-1.5 -right-2.5 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-extrabold text-white flex items-center justify-center shadow-xs ${
                          tab.badgeTone === 'cart' ? 'bg-emerald-600' : 'bg-amber-500'
                        }`}
                      >
                        {tab.badge}
                      </span>
                    )}
                  </div>
                  <span
                    className={`text-[10px] mt-1 leading-none ${
                      isActive ? 'font-extrabold text-emerald-700' : 'font-semibold'
                    }`}
                  >
                    {tab.label}
                  </span>
                </>
              )}
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
};

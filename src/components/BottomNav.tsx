import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { Coffee, Home, ShoppingBag, User } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const BottomNav: React.FC = () => {
  const { cartCount, lang, orders } = useApp();
  const { pathname } = useLocation();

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
    { to: '/menu', label: lang === 'hi' ? 'मेन्यू' : 'Cafe', icon: Coffee },
    {
      to: '/cart',
      label: lang === 'hi' ? 'कार्ट' : 'Cart',
      icon: ShoppingBag,
      badge: cartCount,
      badgeTone: 'cart' as const,
    },
    {
      to: '/account',
      label: lang === 'hi' ? 'ऑर्डर' : 'Orders',
      icon: User,
      badge: activeOrdersCount,
      badgeTone: 'orders' as const,
    },
  ];

  return (
    <nav
      aria-label="Bottom Navigation"
      className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[480px] z-40 bg-white border-t border-[#E8ECF0] safe-bottom"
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
                  isActive ? 'text-[#EA580C]' : 'text-[#6B7280] hover:text-[#111827]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <div className="relative">
                    <Icon className={`w-5 h-5 ${isActive ? 'stroke-[2.25]' : 'stroke-[1.75]'}`} />
                    {tab.badge !== undefined && tab.badge > 0 && (
                      <span
                        className={`absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full text-[9px] font-bold text-white flex items-center justify-center ${
                          tab.badgeTone === 'cart' ? 'bg-[#15803D]' : 'bg-[#EA580C]'
                        }`}
                      >
                        {tab.badge}
                      </span>
                    )}
                  </div>
                  <span
                    className={`text-[10px] mt-1 leading-none ${
                      isActive ? 'font-bold text-[#EA580C]' : 'font-medium'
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

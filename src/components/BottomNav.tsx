import React from 'react';
import { NavLink } from 'react-router-dom';
import { Camera, Home, LayoutGrid, ShoppingBag, User } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { t } from '../data/translations';

export const BottomNav: React.FC = () => {
  const { cartCount, lang, orders } = useApp();

  const activeOrdersCount = orders.filter((o) => o.stage !== 'delivered').length;

  const tabs: {
    to: string;
    end?: boolean;
    label: string;
    icon: React.FC<{ className?: string }>;
    highlight?: boolean;
    badge?: number;
    badgeTone?: 'cart' | 'orders';
  }[] = [
    { to: '/', end: true, label: t('navHome', lang), icon: Home },
    { to: '/categories', label: t('navCategories', lang), icon: LayoutGrid },
    { to: '/photo-order', label: t('navPhoto', lang), icon: Camera, highlight: true },
    { to: '/cart', label: t('navCart', lang), icon: ShoppingBag, badge: cartCount, badgeTone: 'cart' },
    {
      to: '/account',
      label: t('navAccount', lang),
      icon: User,
      badge: activeOrdersCount,
      badgeTone: 'orders',
    },
  ];

  return (
    <nav
      aria-label="Bottom Navigation"
      className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[460px] z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 safe-bottom shadow-[0_-6px_24px_rgba(15,23,42,0.06)]"
    >
      <div className="grid grid-cols-5 items-end px-1.5 pt-1.5 pb-2">
        {tabs.map((tab) => {
          const Icon = tab.icon;

          if (tab.highlight) {
            return (
              <NavLink
                key={tab.to}
                to={tab.to}
                className="flex flex-col items-center justify-center -mt-4 group"
              >
                {({ isActive }) => (
                  <>
                    <div
                      className={`w-12 h-12 rounded-2xl flex items-center justify-center shadow-lg transition-all ${
                        isActive
                          ? 'bg-amber-500 text-white scale-105 shadow-amber-500/35 ring-4 ring-amber-100'
                          : 'bg-gradient-to-br from-emerald-600 to-green-700 text-white shadow-emerald-600/30 group-hover:scale-105'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <span
                      className={`text-[10px] font-extrabold mt-1 leading-none ${
                        isActive ? 'text-amber-600' : 'text-emerald-700'
                      }`}
                    >
                      {tab.label}
                    </span>
                  </>
                )}
              </NavLink>
            );
          }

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

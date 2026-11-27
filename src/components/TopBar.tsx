import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ChevronDown, Clock, Globe, MapPin, Search, ShieldCheck, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { t } from '../data/translations';

export const TopBar: React.FC = () => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const {
    lang,
    toggleLang,
    currentVillage,
    setVillageModalOpen,
    searchQuery,
    setSearchQuery,
    authUser,
    security,
    openAccountVerification,
  } = useApp();

  // Role panels (/shop, /delivery, /admin) render their own minimal dedicated headers
  if (
    pathname.startsWith('/shop') ||
    pathname.startsWith('/delivery') ||
    pathname.startsWith('/admin')
  ) {
    return null;
  }

  const isSignedInOrVerified = Boolean(authUser || security.verifiedPhone);
  const showSearch = pathname === '/' || pathname === '/menu';

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80">
      <div className="px-3.5 pt-2.5 pb-2.5">
        <div className="flex items-center justify-between gap-2">
          {/* Location Selector Pill */}
          <button
            type="button"
            onClick={() => setVillageModalOpen(true)}
            className="flex items-center gap-2 min-w-0 text-left group rounded-xl py-1 pr-2 hover:bg-slate-50 transition"
          >
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm shadow-emerald-600/20">
              <MapPin className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-extrabold text-emerald-700 uppercase tracking-wide flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {currentVillage.etaRange}
                </span>
                <span className="text-[10px] text-slate-400">•</span>
                <span className="text-[10px] font-bold text-slate-500 truncate">
                  {t('brandName', lang)} Cafe
                </span>
              </div>
              <div className="flex items-center gap-1">
                <span className="text-sm font-extrabold text-slate-900 truncate max-w-[180px] sm:max-w-[215px]">
                  {currentVillage.name[lang]}
                </span>
                <ChevronDown className="w-4 h-4 text-slate-600 shrink-0 group-hover:translate-y-0.5 transition" />
              </div>
            </div>
          </button>

          {/* Right Controls: OTP Shield + Language Toggle */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={openAccountVerification}
              title={
                authUser
                  ? `Signed in: ${authUser.email || authUser.phone}`
                  : security.verifiedPhone
                  ? `OTP Verified: +91 ${security.verifiedPhone}`
                  : 'Sign in / Verify with OTP'
              }
              aria-label="OTP Verification Status"
              className={`w-8 h-8 rounded-xl border flex items-center justify-center transition ${
                isSignedInOrVerified
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={toggleLang}
              aria-label="Toggle language between English and Hindi"
              className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-300 transition text-xs font-bold text-slate-800"
            >
              <Globe className="w-3.5 h-3.5 text-emerald-600" />
              <span className={lang === 'en' ? 'text-emerald-700 font-extrabold' : 'text-slate-400'}>
                EN
              </span>
              <span className="text-slate-300">|</span>
              <span className={lang === 'hi' ? 'text-emerald-700 font-extrabold' : 'text-slate-400'}>
                हिं
              </span>
            </button>
          </div>
        </div>

        {/* Cafe Search Bar */}
        {showSearch && (
          <div className="mt-2.5 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onFocus={() => {
                if (pathname === '/' && searchQuery.trim().length > 0) {
                  navigate('/menu');
                }
              }}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (pathname === '/' && e.target.value.trim().length > 0) {
                  navigate('/menu');
                }
              }}
              placeholder={
                lang === 'hi'
                  ? 'चाय, कॉफ़ी, मोमोज़, बर्गर, मैगी खोजें...'
                  : 'Search chai, coffee, momos, burger, maggi...'
              }
              className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-slate-100/90 border border-slate-200/80 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-slate-200 text-slate-600 flex items-center justify-center hover:bg-slate-300"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>
    </header>
  );
};

import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Crosshair, Loader2, MapPin, Search, User, X } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const TopBar: React.FC = () => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const {
    lang,
    toggleLang,
    activeCafeStore,
    customerGpsCoords,
    detectedAddressName,
    isDetectingLocation,
    detectLiveLocation,
    computeDeliveryQuote,
    searchQuery,
    setSearchQuery,
    authUser,
    security,
    orders,
  } = useApp();

  if (
    pathname.startsWith('/shop') ||
    pathname.startsWith('/delivery') ||
    pathname.startsWith('/admin')
  ) {
    return null;
  }

  const isVerified = Boolean(authUser || security.verifiedPhone);
  const activeOrdersCount = orders.filter(
    (o) => o.status !== 'delivered' && o.status !== 'cancelled'
  ).length;
  const showSearch = pathname === '/' || pathname === '/menu';
  const liveQuote = customerGpsCoords ? computeDeliveryQuote(customerGpsCoords) : null;

  return (
    <header className="sticky top-0 z-30 bg-white border-b border-[#E8ECF0]">
      <div className="px-4 pt-3 pb-3">
        <div className="flex items-center justify-between gap-2">
          {/* Live Location Detection Button */}
          <button
            type="button"
            disabled={isDetectingLocation}
            onClick={() => void detectLiveLocation()}
            className="flex items-center gap-2 min-w-0 text-left group rounded-xl py-0.5 pr-2 hover:bg-[#F5F7FA] transition disabled:opacity-70"
          >
            <div
              className={`w-8 h-8 rounded-full border flex items-center justify-center shrink-0 ${
                customerGpsCoords
                  ? 'bg-[#F0FDF4] text-[#15803D] border-green-200'
                  : 'bg-[#FFF7ED] text-[#EA580C] border-orange-100'
              }`}
            >
              {isDetectingLocation ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : customerGpsCoords ? (
                <MapPin className="w-4 h-4" />
              ) : (
                <Crosshair className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-medium text-[#6B7280] leading-none">
                  {customerGpsCoords
                    ? lang === 'hi'
                      ? 'लाइव GPS सक्रिय'
                      : 'Live GPS Active'
                    : lang === 'hi'
                    ? 'डिलीवरी लोकेशन'
                    : 'Delivery Location'}
                </span>
                <span className="text-[10px] font-semibold text-[#15803D] bg-[#F0FDF4] px-1.5 py-0.5 rounded-md leading-none tabular-nums">
                  {liveQuote
                    ? `${liveQuote.distanceKm.toFixed(1)} km`
                    : activeCafeStore.etaMins || '20 mins'}
                </span>
              </div>
              <div className="flex items-center gap-1 mt-0.5">
                <span className="font-heading text-[13px] font-bold text-[#111827] truncate max-w-[195px] sm:max-w-[235px]">
                  {isDetectingLocation
                    ? lang === 'hi'
                      ? 'पता खोजा जा रहा है...'
                      : 'Detecting address...'
                    : customerGpsCoords
                    ? detectedAddressName ||
                      (lang === 'hi' ? 'लाइव लोकेशन सेट' : 'Live Location Set')
                    : lang === 'hi'
                    ? 'लाइव लोकेशन खोजें'
                    : 'Detect Live Location'}
                </span>
              </div>
            </div>
          </button>

          {/* Right Controls: Subtle Language Switch + Profile/Orders Icon */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleLang}
              aria-label="Switch language"
              className="px-2 py-1 rounded-full border border-[#E8ECF0] bg-[#F5F7FA] hover:bg-white text-[11px] font-semibold text-[#6B7280] transition"
            >
              <span className={lang === 'en' ? 'text-[#111827] font-bold' : ''}>EN</span>
              <span className="mx-1 text-slate-300">/</span>
              <span className={lang === 'hi' ? 'text-[#111827] font-bold' : ''}>हिं</span>
            </button>

            <Link
              to="/account"
              aria-label="Profile and Orders"
              className="relative w-9 h-9 rounded-full bg-[#F5F7FA] border border-[#E8ECF0] hover:border-slate-300 text-[#111827] flex items-center justify-center transition"
            >
              <User className="w-4 h-4" />
              {activeOrdersCount > 0 ? (
                <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#EA580C] text-white text-[9px] font-bold flex items-center justify-center">
                  {activeOrdersCount}
                </span>
              ) : isVerified ? (
                <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-[#15803D] ring-2 ring-white" />
              ) : null}
            </Link>
          </div>
        </div>

        {/* Clean Pill-Shaped Search Input */}
        {showSearch && (
          <div className="mt-2.5 relative">
            <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                  ? 'चाय, मोमोज़, बर्गर, मैगी खोजें...'
                  : 'Search chai, momos, burger...'
              }
              className="w-full pl-10 pr-9 py-2.5 rounded-full bg-[#F5F7FA] border border-[#E8ECF0] text-[13px] text-[#111827] placeholder:text-[#6B7280] focus:outline-none focus:bg-white focus:border-[#EA580C] transition"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-slate-200 text-[#111827] flex items-center justify-center"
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

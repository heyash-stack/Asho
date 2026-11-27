import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bike,
  ChevronRight,
  Coffee,
  Globe,
  KeyRound,
  Lock,
  LogOut,
  MapPin,
  Package,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Star,
  UserCheck,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { OrderStatus } from '../types';

const STATUS_STYLE: Record<OrderStatus, { label: { en: string; hi: string }; cls: string }> = {
  pending: { label: { en: 'Pending', hi: 'प्राप्त' }, cls: 'bg-amber-100 text-amber-800' },
  accepted: { label: { en: 'Accepted', hi: 'स्वीकृत' }, cls: 'bg-sky-100 text-sky-800' },
  preparing: { label: { en: 'Preparing', hi: 'तैयार हो रहा' }, cls: 'bg-orange-100 text-orange-800' },
  out_for_delivery: {
    label: { en: 'Out for Delivery', hi: 'रास्ते में' },
    cls: 'bg-indigo-100 text-indigo-800',
  },
  delivered: { label: { en: 'Delivered', hi: 'डिलीवर' }, cls: 'bg-emerald-100 text-emerald-800' },
  cancelled: { label: { en: 'Cancelled', hi: 'रद्द' }, cls: 'bg-rose-100 text-rose-700' },
};

export const AccountScreen: React.FC = () => {
  const {
    lang,
    toggleLang,
    catalogSource,
    currentVillage,
    setVillageModalOpen,
    orders,
    refreshOrdersFromSupabase,
    setActiveTrackerOrderId,
    rateDeliveryBoy,
    authUser,
    isAuthLoading,
    signOutAuth,
    security,
    toggleTwoStepEnabled,
    toggleRequireOtpEveryOrder,
    updateSecurityPin,
    clearVerifiedSession,
    openAccountVerification,
  } = useApp();

  const [pinDraft, setPinDraft] = useState('');
  const [showPinEditor, setShowPinEditor] = useState(false);
  const [pinError, setPinError] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Inline quick rating state per delivered order
  const [starDrafts, setStarDrafts] = useState<Record<string, number>>({});
  const [feedbackDrafts, setFeedbackDrafts] = useState<Record<string, string>>({});

  const handleSavePin = () => {
    if (!/^\d{4}$/.test(pinDraft)) {
      setPinError('Please enter exactly 4 digits.');
      return;
    }
    setPinError('');
    updateSecurityPin(pinDraft);
    setPinDraft('');
    setShowPinEditor(false);
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await refreshOrdersFromSupabase();
    } finally {
      setIsRefreshing(false);
    }
  };

  return (
    <div className="px-3.5 pt-3 pb-28 space-y-5">
      {/* Header & Preferences */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-2xs">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wide flex items-center gap-1.5">
              <span>Asho Cafe</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[9px] font-extrabold ${
                  catalogSource === 'supabase'
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-slate-100 text-slate-500'
                }`}
              >
                {catalogSource === 'supabase' ? 'LIVE DB' : 'LOCAL'}
              </span>
            </p>
            <h1 className="text-base font-extrabold text-slate-900 mt-0.5">
              {lang === 'hi' ? 'मेरे ऑर्डर व अकाउंट' : 'My Orders & Account'}
            </h1>
          </div>
          <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
            <UserCheck className="w-5 h-5" />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => setVillageModalOpen(true)}
            className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 hover:border-emerald-400 text-left transition"
          >
            <span className="text-[10px] font-bold text-slate-500 flex items-center gap-1">
              <MapPin className="w-3 h-3 text-emerald-600" />
              {lang === 'hi' ? 'गाँव बदलें' : 'Delivery Area'}
            </span>
            <p className="text-xs font-extrabold text-slate-900 truncate mt-0.5">
              {currentVillage.name[lang]}
            </p>
          </button>

          <button
            type="button"
            onClick={toggleLang}
            className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 hover:border-emerald-400 text-left transition"
          >
            <span className="text-[10px] font-bold text-slate-500 flex items-center gap-1">
              <Globe className="w-3 h-3 text-emerald-600" />
              {lang === 'hi' ? 'भाषा' : 'Language'}
            </span>
            <p className="text-xs font-extrabold text-slate-900 mt-0.5">
              {lang === 'hi' ? 'हिंदी (Switch EN)' : 'English (हिंदी)'}
            </p>
          </button>
        </div>
      </section>

      {/* LIVE MY ORDERS SECTION (with Inline Delivery Boy Rating) */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-[15px] font-extrabold text-slate-900 flex items-center gap-1.5">
            <Package className="w-4 h-4 text-emerald-600" />
            <span>{lang === 'hi' ? 'मेरे ऑर्डर (लाइव स्टेटस)' : 'My Orders (Live Tracking)'}</span>
          </h2>
          <button
            type="button"
            onClick={() => void handleRefresh()}
            className="text-xs font-bold text-emerald-700 inline-flex items-center gap-1"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>{lang === 'hi' ? 'रिफ्रेश' : 'Sync'}</span>
          </button>
        </div>

        {orders.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-2">
            <p className="text-xs font-bold text-slate-600">
              {lang === 'hi'
                ? 'अभी तक कोई कैफ़े ऑर्डर नहीं किया गया है।'
                : 'No orders placed yet. Order hot chai or momos from Asho Cafe!'}
            </p>
            <Link
              to="/menu"
              className="inline-block px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-extrabold"
            >
              {lang === 'hi' ? 'कैफ़े मेन्यू खोलें' : 'Order from Cafe'}
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {orders.map((order) => {
              const st = STATUS_STYLE[order.status] ?? STATUS_STYLE.pending;
              const needsRating = order.status === 'delivered' && order.deliveryBoyRating == null;
              const stars = starDrafts[order.id] ?? 5;
              const fb = feedbackDrafts[order.id] ?? '';

              return (
                <div
                  key={order.id}
                  className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-3 shadow-2xs"
                >
                  <button
                    type="button"
                    onClick={() => setActiveTrackerOrderId(order.id)}
                    className="w-full text-left flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-extrabold text-slate-900">{order.id}</span>
                        <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${st.cls}`}>
                          {st.label[lang]}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1 truncate">
                        {order.items.map((i) => `${i.name[lang]} ×${i.quantity}`).join(', ')}
                      </p>
                      <p className="text-[11px] font-bold text-slate-700 mt-0.5">
                        ₹{order.total} • {order.paymentMode.toUpperCase()} • {order.villageName[lang]}
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>

                  {/* Delivery Boy Rating Prompt on Delivered Orders */}
                  {needsRating && (
                    <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 space-y-2">
                      <p className="text-[11px] font-extrabold text-amber-950">
                        ⭐{' '}
                        {order.rider?.name
                          ? `Rate Delivery Boy (${order.rider.name})`
                          : 'Rate your Delivery Partner'}
                      </p>
                      <div className="flex items-center gap-1.5">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() =>
                              setStarDrafts((prev) => ({ ...prev, [order.id]: s }))
                            }
                            aria-label={`Rate ${s} stars`}
                            className="p-0.5"
                          >
                            <Star
                              className={`w-6 h-6 ${
                                s <= stars ? 'fill-amber-400 text-amber-500' : 'text-slate-300'
                              }`}
                            />
                          </button>
                        ))}
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={fb}
                          onChange={(e) =>
                            setFeedbackDrafts((prev) => ({ ...prev, [order.id]: e.target.value }))
                          }
                          placeholder="Optional feedback..."
                          className="flex-1 rounded-lg border border-amber-200 bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:border-emerald-500"
                        />
                        <button
                          type="button"
                          onClick={() => void rateDeliveryBoy(order.id, stars, fb)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shrink-0"
                        >
                          Submit
                        </button>
                      </div>
                    </div>
                  )}

                  {order.deliveryBoyRating != null && (
                    <div className="text-[11px] font-bold text-emerald-700 bg-emerald-50 rounded-lg px-2.5 py-1.5 flex items-center justify-between">
                      <span>Delivery Boy Rated</span>
                      <span className="inline-flex items-center gap-0.5 text-amber-600">
                        <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                        {order.deliveryBoyRating} / 5
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Account & OTP 2-Step Security */}
      <section className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs">
        <div
          className={`px-4 py-3.5 flex items-center justify-between gap-2 ${
            authUser || security.verifiedPhone
              ? 'bg-emerald-50 border-b border-emerald-200/80'
              : 'bg-amber-50 border-b border-amber-200/80'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                authUser || security.verifiedPhone
                  ? 'bg-emerald-600 text-white'
                  : 'bg-amber-500 text-white'
              }`}
            >
              {authUser || security.verifiedPhone ? (
                <ShieldCheck className="w-5 h-5" />
              ) : (
                <ShieldAlert className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold text-slate-900 truncate">
                {lang === 'hi' ? 'OTP व 2-स्टेप सुरक्षा' : 'OTP Login & 2-Step Security'}
              </h2>
              <p className="text-[11px] font-semibold text-slate-600 truncate">
                {isAuthLoading
                  ? 'Checking session...'
                  : authUser
                  ? authUser.email || authUser.phone || `+91 ${security.verifiedPhone}`
                  : security.verifiedPhone
                  ? `Verified: +91 ${security.verifiedPhone}`
                  : 'Verify with Phone OTP or Email'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={openAccountVerification}
            className="shrink-0 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-extrabold transition"
          >
            {authUser || security.verifiedPhone ? 'Switch' : 'Sign In'}
          </button>
        </div>

        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-extrabold text-slate-900">Enable 2-Step OTP Protection</p>
              <p className="text-[11px] text-slate-500">Verify unverified numbers at checkout</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={security.twoStepEnabled}
              onClick={toggleTwoStepEnabled}
              className={`w-11 h-6 rounded-full transition relative shrink-0 ${
                security.twoStepEnabled ? 'bg-emerald-600' : 'bg-slate-300'
              }`}
            >
              <span
                className={`block w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                  security.twoStepEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between gap-3 pt-2.5 border-t border-slate-100">
            <div>
              <p className="text-xs font-extrabold text-slate-900">Require OTP on Every Order</p>
              <p className="text-[11px] text-slate-500">Extra safety for shared phones</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={security.requireOtpEveryOrder}
              disabled={!security.twoStepEnabled}
              onClick={toggleRequireOtpEveryOrder}
              className={`w-11 h-6 rounded-full transition relative shrink-0 disabled:opacity-40 ${
                security.requireOtpEveryOrder ? 'bg-emerald-600' : 'bg-slate-300'
              }`}
            >
              <span
                className={`block w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                  security.requireOtpEveryOrder ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="pt-2.5 border-t border-slate-100 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-indigo-600 shrink-0" />
                <div>
                  <p className="text-xs font-extrabold text-slate-900">4-Digit Security PIN</p>
                  <p className="text-[11px] text-slate-500">
                    {security.securityPin ? 'Active' : 'Optional 2nd-factor PIN'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {security.securityPin && (
                  <button
                    type="button"
                    onClick={() => updateSecurityPin(null)}
                    className="text-[11px] font-bold text-rose-600 px-1.5"
                  >
                    Remove
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowPinEditor((s) => !s)}
                  className="px-2.5 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 text-[11px] font-extrabold"
                >
                  {security.securityPin ? 'Update' : 'Set PIN'}
                </button>
              </div>
            </div>

            {showPinEditor && (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
                <div className="flex items-center gap-2">
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={pinDraft}
                    onChange={(e) => setPinDraft(e.target.value.replace(/\D/g, ''))}
                    placeholder="Enter 4 digits"
                    className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-extrabold tracking-widest"
                  />
                  <button
                    type="button"
                    onClick={handleSavePin}
                    className="px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-extrabold inline-flex items-center gap-1"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    Save
                  </button>
                </div>
                {pinError && <p className="text-[11px] font-bold text-rose-600">{pinError}</p>}
              </div>
            )}
          </div>

          {(authUser || security.verifiedPhone) && (
            <button
              type="button"
              onClick={() => void (authUser ? signOutAuth() : clearVerifiedSession())}
              className="w-full py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-bold inline-flex items-center justify-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out / Lock Session</span>
            </button>
          )}
        </div>
      </section>

      {/* Staff & Partner Portals */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
        <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
          {lang === 'hi' ? 'पार्टनर व एडमिन पोर्टल' : 'STAFF & PARTNER PORTALS'}
        </p>

        <Link
          to="/shop"
          className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-950 transition"
        >
          <span className="inline-flex items-center gap-2 text-xs font-extrabold">
            <Coffee className="w-4 h-4 text-amber-700" />
            Cafe Owner Panel (/shop)
          </span>
          <ChevronRight className="w-4 h-4" />
        </Link>

        <Link
          to="/delivery"
          className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-950 transition"
        >
          <span className="inline-flex items-center gap-2 text-xs font-extrabold">
            <Bike className="w-4 h-4 text-sky-700" />
            Delivery Boy Panel (/delivery)
          </span>
          <ChevronRight className="w-4 h-4" />
        </Link>

        <Link
          to="/admin"
          className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white transition"
        >
          <span className="inline-flex items-center gap-2 text-xs font-extrabold">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            Admin Panel (/admin)
          </span>
          <ChevronRight className="w-4 h-4 text-slate-300" />
        </Link>
      </section>
    </div>
  );
};

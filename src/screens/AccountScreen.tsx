import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bike,
  ChevronRight,
  Coffee,
  KeyRound,
  Lock,
  LogOut,
  MapPin,
  Package,
  RefreshCw,
  ShieldCheck,
  Star,
  UserPlus,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { OrderStatus } from '../types';
import { sanitizeRating, sanitizeText } from '../utils/sanitize';

const STATUS_PILL: Record<OrderStatus, { label: { en: string; hi: string }; cls: string }> = {
  pending: { label: { en: 'Order Placed', hi: 'प्राप्त' }, cls: 'bg-[#FFF7ED] text-[#C2410C]' },
  accepted: { label: { en: 'Accepted', hi: 'स्वीकृत' }, cls: 'bg-blue-50 text-blue-700' },
  preparing: { label: { en: 'Preparing', hi: 'तैयार हो रहा' }, cls: 'bg-[#FFF7ED] text-[#EA580C]' },
  out_for_delivery: {
    label: { en: 'Out for Delivery', hi: 'रास्ते में' },
    cls: 'bg-indigo-50 text-indigo-700',
  },
  delivered: { label: { en: 'Delivered', hi: 'डिलीवर' }, cls: 'bg-[#F0FDF4] text-[#15803D]' },
  cancelled: { label: { en: 'Cancelled', hi: 'रद्द' }, cls: 'bg-[#FEF2F2] text-[#991B1B]' },
};

export const AccountScreen: React.FC = () => {
  const {
    lang,
    currentVillage,
    setVillageModalOpen,
    orders,
    refreshOrdersFromSupabase,
    setActiveTrackerOrderId,
    rateDeliveryBoy,
    authUser,
    isAuthLoading,
    userProfile,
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
  const [starDrafts, setStarDrafts] = useState<Record<string, number>>({});
  const [feedbackDrafts, setFeedbackDrafts] = useState<Record<string, string>>({});

  const handleSavePin = () => {
    if (!/^\d{4}$/.test(pinDraft)) {
      setPinError('Enter 4 digits.');
      return;
    }
    setPinError('');
    updateSecurityPin(pinDraft);
    setPinDraft('');
    setShowPinEditor(false);
  };

  return (
    <div className="px-4 pt-4 pb-28 space-y-5">
      {/* Clean Profile & Location Header Card */}
      <section className="card-surface rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-heading text-[18px] font-bold text-[#111827]">
                {lang === 'hi' ? 'मेरे ऑर्डर व अकाउंट' : 'Orders & Account'}
              </h1>
              {authUser && userProfile?.role && (
                <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-[#F0FDF4] text-[#15803D] border border-green-200">
                  {userProfile.role.replace('_', ' ')}
                </span>
              )}
            </div>
            <p className="text-[12px] text-[#6B7280] truncate mt-0.5">
              {isAuthLoading
                ? 'Checking session...'
                : authUser
                  ? authUser.email || authUser.phone
                  : security.verifiedPhone
                    ? `Verified: +91 ${security.verifiedPhone}`
                    : 'Sign in with Phone OTP or Email'}
            </p>
          </div>
          <button
            type="button"
            onClick={openAccountVerification}
            className="shrink-0 px-3.5 py-2 rounded-xl bg-[#111827] hover:bg-slate-800 text-white text-[12px] font-semibold transition"
          >
            {authUser || security.verifiedPhone ? 'Switch' : 'Sign In'}
          </button>
        </div>

        <button
          type="button"
          onClick={() => setVillageModalOpen(true)}
          className="w-full px-3 py-2.5 rounded-xl bg-[#F5F7FA] border border-[#E8ECF0] hover:border-slate-300 flex items-center justify-between text-left transition"
        >
          <span className="inline-flex items-center gap-2 text-[12px] font-medium text-[#111827]">
            <MapPin className="w-4 h-4 text-[#EA580C]" />
            <span>
              {currentVillage.name[lang]} •{' '}
              <span className="text-[#6B7280]">{currentVillage.etaRange}</span>
            </span>
          </span>
          <span className="text-[11px] font-semibold text-[#EA580C]">Change</span>
        </button>
      </section>

      {/* Live My Orders Section */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-heading text-[15px] font-bold text-[#111827] flex items-center gap-1.5">
            <Package className="w-4 h-4 text-[#EA580C]" />
            <span>{lang === 'hi' ? 'मेरे ऑर्डर' : 'My Orders'}</span>
          </h2>
          <button
            type="button"
            onClick={async () => {
              setIsRefreshing(true);
              await refreshOrdersFromSupabase();
              setIsRefreshing(false);
            }}
            className="text-[12px] font-semibold text-[#6B7280] hover:text-[#111827] inline-flex items-center gap-1"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </button>
        </div>

        {orders.length === 0 ? (
          <div className="card-surface rounded-2xl p-6 text-center space-y-2.5">
            <p className="text-[13px] font-medium text-[#6B7280]">
              {lang === 'hi'
                ? 'अभी तक कोई ऑर्डर नहीं किया गया है।'
                : 'You have not placed any orders yet.'}
            </p>
            <Link
              to="/menu"
              className="inline-block px-4 py-2 rounded-xl bg-[#EA580C] text-white text-[12px] font-semibold"
            >
              Order from ChahaChillum Cafe
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {orders.map((order) => {
              const pill = STATUS_PILL[order.status] ?? STATUS_PILL.pending;
              const needsRating = order.status === 'delivered' && order.deliveryBoyRating == null;
              const stars = starDrafts[order.id] ?? 5;
              const fb = feedbackDrafts[order.id] ?? '';

              return (
                <div key={order.id} className="card-surface rounded-2xl p-4 space-y-3">
                  <button
                    type="button"
                    onClick={() => setActiveTrackerOrderId(order.id)}
                    className="w-full text-left flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-heading text-[14px] font-bold text-[#111827]">
                          {order.id}
                        </span>
                        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${pill.cls}`}>
                          {pill.label[lang]}
                        </span>
                      </div>
                      <p className="text-[12px] text-[#6B7280] mt-1 truncate">
                        {order.items.map((i) => `${i.name[lang]} ×${i.quantity}`).join(', ')}
                      </p>
                      <p className="text-[12px] font-semibold text-[#111827] mt-1 tabular-nums">
                        ₹{order.total} • {order.paymentMode.toUpperCase()} • {order.villageName[lang]}
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#6B7280] shrink-0 mt-1" />
                  </button>

                  {needsRating && (
                    <div className="rounded-xl bg-[#FFF7ED] border border-orange-200 p-3 space-y-2">
                      <p className="text-[12px] font-semibold text-[#9A3412]">
                        {order.rider?.name
                          ? `Rate your delivery with ${order.rider.name}`
                          : 'Rate your delivery partner'}
                      </p>
                      <div className="flex items-center gap-1">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() => setStarDrafts((prev) => ({ ...prev, [order.id]: s }))}
                            className="p-0.5"
                          >
                            <Star
                              className={`w-6 h-6 ${s <= stars ? 'fill-[#EA580C] text-[#EA580C]' : 'text-slate-300'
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
                          className="flex-1 rounded-lg border border-orange-200 bg-white px-2.5 py-1.5 text-[12px] focus:outline-none focus:border-[#EA580C]"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            void rateDeliveryBoy(
                              order.id,
                              sanitizeRating(stars),
                              sanitizeText(fb, 240)
                            )
                          }
                          className="px-3 py-1.5 rounded-lg bg-[#15803D] text-white text-[12px] font-semibold shrink-0"
                        >
                          Submit
                        </button>
                      </div>
                    </div>
                  )}

                  {order.deliveryBoyRating != null && (
                    <div className="text-[11px] font-medium text-[#15803D] bg-[#F0FDF4] rounded-lg px-2.5 py-1.5 flex items-center justify-between">
                      <span>Delivery Partner Rated</span>
                      <span className="font-bold inline-flex items-center gap-0.5">
                        <Star className="w-3 h-3 fill-[#15803D] text-[#15803D]" />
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

      {/* Clean OTP Security Settings Card */}
      <section className="card-surface rounded-2xl p-4 space-y-3">
        <h2 className="font-heading text-[14px] font-bold text-[#111827] flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-[#15803D]" />
          <span>OTP & Security</span>
        </h2>

        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[13px] font-medium text-[#111827]">2-Step OTP Protection</p>
            <p className="text-[11px] text-[#6B7280]">Verify new phone numbers before checkout</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={security.twoStepEnabled}
            onClick={toggleTwoStepEnabled}
            className={`w-10 h-6 rounded-full transition relative shrink-0 ${security.twoStepEnabled ? 'bg-[#15803D]' : 'bg-slate-200'
              }`}
          >
            <span
              className={`block w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${security.twoStepEnabled ? 'translate-x-5' : 'translate-x-1'
                }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between gap-3 pt-2.5 border-t border-[#E8ECF0]">
          <div>
            <p className="text-[13px] font-medium text-[#111827]">OTP on Every Order</p>
            <p className="text-[11px] text-[#6B7280]">Recommended for shared family phones</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={security.requireOtpEveryOrder}
            disabled={!security.twoStepEnabled}
            onClick={toggleRequireOtpEveryOrder}
            className={`w-10 h-6 rounded-full transition relative shrink-0 disabled:opacity-40 ${security.requireOtpEveryOrder ? 'bg-[#15803D]' : 'bg-slate-200'
              }`}
          >
            <span
              className={`block w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${security.requireOtpEveryOrder ? 'translate-x-5' : 'translate-x-1'
                }`}
            />
          </button>
        </div>

        <div className="pt-2.5 border-t border-[#E8ECF0] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#6B7280]" />
              <span className="text-[13px] font-medium text-[#111827]">4-Digit Security PIN</span>
            </div>
            <div className="flex items-center gap-2">
              {security.securityPin && (
                <button
                  type="button"
                  onClick={() => updateSecurityPin(null)}
                  className="text-[11px] font-medium text-[#991B1B]"
                >
                  Remove
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowPinEditor((s) => !s)}
                className="px-2.5 py-1 rounded-lg bg-[#F5F7FA] border border-[#E8ECF0] text-[11px] font-semibold text-[#111827]"
              >
                {security.securityPin ? 'Update' : 'Set PIN'}
              </button>
            </div>
          </div>

          {showPinEditor && (
            <div className="flex items-center gap-2 pt-1">
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={pinDraft}
                onChange={(e) => setPinDraft(e.target.value.replace(/\D/g, ''))}
                placeholder="4 digits"
                className="flex-1 rounded-lg border border-[#E8ECF0] px-3 py-1.5 text-[12px] font-bold tracking-widest"
              />
              <button
                type="button"
                onClick={handleSavePin}
                className="px-3 py-1.5 rounded-lg bg-[#111827] text-white text-[12px] font-semibold inline-flex items-center gap-1"
              >
                <Lock className="w-3 h-3" />
                Save
              </button>
            </div>
          )}
          {pinError && <p className="text-[11px] text-[#991B1B]">{pinError}</p>}
        </div>

        {(authUser || security.verifiedPhone) && (
          <button
            type="button"
            onClick={() => void (authUser ? signOutAuth() : clearVerifiedSession())}
            className="w-full py-2 rounded-xl border border-[#E8ECF0] hover:bg-[#F5F7FA] text-[#6B7280] text-[12px] font-medium inline-flex items-center justify-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        )}
      </section>

      {/* Clean Partner & Staff Portals */}
      <section className="card-surface rounded-2xl overflow-hidden divide-y divide-[#E8ECF0]">
        <Link
          to="/register"
          className="px-4 py-3 flex items-center justify-between bg-[#FFF7ED]/50 hover:bg-[#FFF7ED] transition"
        >
          <span className="inline-flex items-center gap-2.5 text-[13px] font-semibold text-[#C2410C]">
            <UserPlus className="w-4 h-4 text-[#EA580C]" />
            Register as Cafe Owner / Delivery Partner
          </span>
          <ChevronRight className="w-4 h-4 text-[#EA580C]" />
        </Link>

        <Link
          to="/shop"
          className="px-4 py-3 flex items-center justify-between hover:bg-[#FAFBFD] transition"
        >
          <span className="inline-flex items-center gap-2.5 text-[13px] font-semibold text-[#111827]">
            <Coffee className="w-4 h-4 text-[#EA580C]" />
            Cafe Owner Panel
          </span>
          <ChevronRight className="w-4 h-4 text-[#6B7280]" />
        </Link>

        <Link
          to="/delivery"
          className="px-4 py-3 flex items-center justify-between hover:bg-[#FAFBFD] transition"
        >
          <span className="inline-flex items-center gap-2.5 text-[13px] font-semibold text-[#111827]">
            <Bike className="w-4 h-4 text-[#15803D]" />
            Delivery Partner Panel
          </span>
          <ChevronRight className="w-4 h-4 text-[#6B7280]" />
        </Link>

        <Link
          to="/admin"
          className="px-4 py-3 flex items-center justify-between hover:bg-[#FAFBFD] transition"
        >
          <span className="inline-flex items-center gap-2.5 text-[13px] font-semibold text-[#111827]">
            <ShieldCheck className="w-4 h-4 text-[#111827]" />
            Admin Panel
          </span>
          <ChevronRight className="w-4 h-4 text-[#6B7280]" />
        </Link>
      </section>
    </div>
  );
};

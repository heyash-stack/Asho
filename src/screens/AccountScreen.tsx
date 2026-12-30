import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bike,
  Check,
  ChevronRight,
  Coffee,
  Copy,
  Crosshair,
  Gift,
  KeyRound,
  Loader2,
  LogOut,
  MapPin,
  Package,
  RefreshCw,
  RotateCcw,
  Share2,
  ShieldCheck,
  Star,
  UserPlus,
  Wallet,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PushNotificationToggle } from '../components/PushNotificationToggle';
import { OrderStatus } from '../types';
import { sanitizeRating, sanitizeText } from '../utils/sanitize';

const STATUS_PILL: Record<OrderStatus, { label: { en: string; hi: string }; cls: string }> = {
  pending: { label: { en: 'Order Placed', hi: 'प्राप्त' }, cls: 'bg-[#FFF7ED] text-[#C2410C]' },
  accepted: { label: { en: 'Accepted', hi: 'स्वीकृत' }, cls: 'bg-blue-50 text-blue-700' },
  preparing: { label: { en: 'Preparing', hi: 'बन रहा है' }, cls: 'bg-amber-50 text-amber-700' },
  ready: { label: { en: 'Ready', hi: 'तैयार' }, cls: 'bg-teal-50 text-teal-700' },
  picked_up: {
    label: { en: 'Picked Up', hi: 'पिकअप हुआ' },
    cls: 'bg-indigo-50 text-indigo-700',
  },
  delivered: { label: { en: 'Delivered', hi: 'डिलीवर' }, cls: 'bg-[#F0FDF4] text-[#15803D]' },
  cancelled: { label: { en: 'Cancelled', hi: 'रद्द' }, cls: 'bg-[#FEF2F2] text-[#991B1B]' },
};

export const AccountScreen: React.FC = () => {
  const {
    lang,
    customerGpsCoords,
    detectedAddressName,
    isDetectingLocation,
    detectLiveLocation,
    orders,
    refreshOrdersFromSupabase,
    setActiveTrackerOrderId,
    rateDeliveryBoy,
    reorderFromOrder,
    authUser,
    isAuthLoading,
    userProfile,
    refreshUserProfile,
    signOutAuth,
    security,
    savedCustomer,
    clearVerifiedSession,
    openAccountVerification,
    showToast,
  } = useApp();

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isRefreshingWallet, setIsRefreshingWallet] = useState(false);
  const [copiedRef, setCopiedRef] = useState(false);
  const [reorderingOrderId, setReorderingOrderId] = useState<string | null>(null);
  const [starDrafts, setStarDrafts] = useState<Record<string, number>>({});
  const [feedbackDrafts, setFeedbackDrafts] = useState<Record<string, string>>({});

  const handleReorder = async (order: (typeof orders)[number]) => {
    setReorderingOrderId(order.id);
    try {
      await reorderFromOrder(order);
    } finally {
      setReorderingOrderId(null);
    }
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
                    : 'Sign in with Email or Phone OTP'}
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
          disabled={isDetectingLocation}
          onClick={() => void detectLiveLocation()}
          className="w-full px-3 py-2.5 rounded-xl bg-[#F5F7FA] border border-[#E8ECF0] hover:border-slate-300 flex items-center justify-between text-left transition disabled:opacity-60"
        >
          <span className="inline-flex items-center gap-2 text-[12px] font-medium text-[#111827]">
            {isDetectingLocation ? (
              <Loader2 className="w-4 h-4 text-[#EA580C] animate-spin" />
            ) : customerGpsCoords ? (
              <MapPin className="w-4 h-4 text-[#15803D]" />
            ) : (
              <Crosshair className="w-4 h-4 text-[#EA580C]" />
            )}
            <span className="truncate">
              {customerGpsCoords
                ? detectedAddressName ||
                  (lang === 'hi' ? 'लाइव लोकेशन सेट' : 'Detected Live Location')
                : lang === 'hi'
                ? 'लाइव GPS लोकेशन डिटेक्ट करें'
                : 'Detect Live GPS Location'}
            </span>
          </span>
          <span className="text-[11px] font-semibold text-[#EA580C]">
            {isDetectingLocation ? 'Detecting...' : customerGpsCoords ? 'Refresh' : 'Detect'}
          </span>
        </button>
      </section>

      {/* Background Web Push Notifications Card */}
      <PushNotificationToggle
        role="customer"
        phone={userProfile?.phone || security.verifiedPhone || savedCustomer.phone || null}
        title={lang === 'hi' ? 'लाइव ऑर्डर नोटिफिकेशन' : 'Live Order Push Alerts'}
        description={
          lang === 'hi'
            ? 'ब्राउज़र बंद होने पर भी ऑर्डर स्वीकार, तैयार और डिलीवरी के अपडेट पाएं।'
            : 'Get instant alerts when your order is accepted, out for delivery, or delivered — even when tab is closed.'
        }
      />

      {/* Asho Wallet & Refer-a-Friend Card (when signed in) */}
      {authUser && userProfile && (
        <section className="card-surface rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-[#F0FDF4] text-[#15803D] border border-green-200 flex items-center justify-center shrink-0">
                <Wallet className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-medium text-[#6B7280] leading-none">
                  {lang === 'hi' ? 'अशो वॉलेट बैलेंस' : 'Asho Wallet Balance'}
                </p>
                <p className="font-heading text-[20px] font-extrabold text-[#111827] tabular-nums leading-tight mt-0.5">
                  ₹{Math.floor(userProfile.walletBalance ?? 0)}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={async () => {
                setIsRefreshingWallet(true);
                await refreshUserProfile();
                setIsRefreshingWallet(false);
              }}
              className="px-2.5 py-1.5 rounded-xl border border-[#E8ECF0] bg-[#F5F7FA] hover:bg-slate-100 text-[11px] font-semibold text-[#6B7280] inline-flex items-center gap-1"
            >
              <RefreshCw className={`w-3 h-3 ${isRefreshingWallet ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>

          {userProfile.referralCode && (
            <div className="rounded-xl bg-[#FFF7ED] border border-orange-200/80 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Gift className="w-4 h-4 text-[#EA580C]" />
                  <span className="text-[12px] font-bold text-[#9A3412]">
                    {lang === 'hi' ? 'रेफर करें और ₹20 कमाएँ' : 'Refer & Earn ₹20 Each'}
                  </span>
                </div>
                <span className="font-mono text-[12px] font-extrabold text-[#111827] bg-white px-2.5 py-0.5 rounded-lg border border-orange-200">
                  {userProfile.referralCode}
                </span>
              </div>
              <p className="text-[11px] text-[#7C2D12] leading-snug">
                {lang === 'hi'
                  ? 'अपने दोस्त के साथ कोड शेयर करें — उनके पहले डिलीवर ऑर्डर पर दोनों को ₹20 वॉलेट कैश मिलेगा।'
                  : 'Share your code with friends — both of you get ₹20 wallet credit automatically when their 1st order is delivered.'}
              </p>
              <div className="grid grid-cols-2 gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(userProfile.referralCode || '');
                      setCopiedRef(true);
                      showToast(`Referral code ${userProfile.referralCode} copied!`);
                      setTimeout(() => setCopiedRef(false), 2000);
                    } catch {
                      showToast('Copy failed');
                    }
                  }}
                  className="py-2 px-3 rounded-xl bg-white border border-orange-200 hover:bg-orange-50 text-[#111827] text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition"
                >
                  {copiedRef ? (
                    <Check className="w-3.5 h-3.5 text-[#15803D]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-[#EA580C]" />
                  )}
                  <span>{copiedRef ? 'Copied!' : 'Copy Code'}</span>
                </button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(
                    `Order fresh chai, momos & snacks on Asho! Sign up with my referral code *${userProfile.referralCode}* and we both get ₹20 wallet cash on your first delivered order: ${
                      typeof window !== 'undefined' ? window.location.origin : ''
                    }/?ref=${userProfile.referralCode}`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-2 px-3 rounded-xl bg-[#25D366] hover:bg-[#1EBE5A] text-white text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Share</span>
                </a>
              </div>
            </div>
          )}
        </section>
      )}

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
              const isActiveOrder =
                order.status === 'pending' ||
                order.status === 'accepted' ||
                order.status === 'preparing' ||
                order.status === 'ready' ||
                order.status === 'picked_up';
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
                      <p className="text-[12px] font-semibold text-[#111827] mt-1 tabular-nums truncate">
                        ₹{order.total} • {order.paymentMode.toUpperCase()} •{' '}
                        {order.addressName || order.villageName[lang]}
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#6B7280] shrink-0 mt-1" />
                  </button>

                  {/* 4-Digit Delivery OTP (shown ONLY while order is active) */}
                  {isActiveOrder && order.deliveryOtp && (
                    <div className="rounded-xl bg-[#FFF7ED] border border-orange-200 px-3.5 py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[#C2410C]">
                          <KeyRound className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {lang === 'hi' ? 'डिलीवरी OTP' : 'Delivery OTP'}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#9A3412] mt-0.5 leading-snug">
                          {lang === 'hi'
                            ? 'ऑर्डर मिलने के बाद ही यह OTP डिलीवरी पार्टनर को बताएं।'
                            : 'Share with delivery partner only upon receiving your order.'}
                        </p>
                      </div>
                      <div className="shrink-0 px-3 py-1.5 rounded-lg bg-white border border-orange-300 font-mono text-[18px] font-extrabold tracking-[0.2em] text-[#111827] tabular-nums shadow-xs">
                        {order.deliveryOtp}
                      </div>
                    </div>
                  )}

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

                  {order.status === 'delivered' && order.items.length > 0 && (
                    <button
                      type="button"
                      disabled={reorderingOrderId === order.id}
                      onClick={() => void handleReorder(order)}
                      className="w-full py-2.5 px-3 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] disabled:opacity-60 text-white text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition"
                    >
                      {reorderingOrderId === order.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <RotateCcw className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {reorderingOrderId === order.id
                          ? lang === 'hi'
                            ? 'मेन्यू चेक हो रहा है...'
                            : 'Checking menu...'
                          : lang === 'hi'
                          ? 'दोबारा ऑर्डर करें (Reorder)'
                          : 'Reorder'}
                      </span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Sign Out Button when Signed In (2-Step Verification Disabled) */}
      {(authUser || security.verifiedPhone) && (
        <section className="card-surface rounded-2xl p-4">
          <button
            type="button"
            onClick={() => void (authUser ? signOutAuth() : clearVerifiedSession())}
            className="w-full py-2.5 rounded-xl border border-[#E8ECF0] hover:bg-[#F5F7FA] text-[#6B7280] hover:text-[#111827] text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </section>
      )}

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

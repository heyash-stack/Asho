import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Bike,
  CheckCircle2,
  LogOut,
  MapPin,
  Package,
  Phone,
  RefreshCw,
  Star,
  X,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Order } from '../types';

const DELIVERY_SESSION_KEY = 'asho_delivery_partner_id_v1';

const QUICK_REASONS = [
  'Smooth delivery',
  'Fake order',
  'Refused COD',
  'Phone not picked',
  'Rude behaviour',
];

export const DeliveryPanelScreen: React.FC = () => {
  const {
    deliveryPartners,
    orders,
    getCustomerByPhone,
    updateOrderStatus,
    submitDeliveryCustomerRating,
    refreshOrdersFromSupabase,
  } = useApp();

  const [loggedPartnerId, setLoggedPartnerId] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(DELIVERY_SESSION_KEY);
    } catch {
      return null;
    }
  });
  const [phoneInput, setPhoneInput] = useState('9000009001');
  const [passcodeInput, setPasscodeInput] = useState('');
  const [loginError, setLoginError] = useState('');
  const [filterMode, setFilterMode] = useState<'assigned' | 'completed'>('assigned');
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Mandatory Customer Rating Modal State
  const [ratingModal, setRatingModal] = useState<{
    order: Order;
    nextStatus: 'delivered' | 'cancelled';
  } | null>(null);
  const [custStars, setCustStars] = useState<number>(5);
  const [custReason, setCustReason] = useState<string>('');
  const [ratingError, setRatingError] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const partner = useMemo(
    () => (loggedPartnerId ? deliveryPartners.find((p) => p.id === loggedPartnerId) ?? null : null),
    [loggedPartnerId, deliveryPartners]
  );

  const myOrders = useMemo(() => {
    if (!partner) return [];
    return orders.filter((o) => {
      const isMine =
        o.deliveryPartnerId === partner.id ||
        o.rider?.phone === partner.phone;
      if (!isMine) return false;
      if (filterMode === 'assigned') {
        return o.status !== 'delivered' && o.status !== 'cancelled';
      }
      return o.status === 'delivered' || o.status === 'cancelled';
    });
  }, [orders, partner, filterMode]);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = phoneInput.replace(/\D/g, '').slice(-10);
    const matched = deliveryPartners.find(
      (p) => p.phone === clean && p.passcode === passcodeInput.trim() && p.isActive
    );
    if (!matched) {
      setLoginError('Invalid phone number or passcode (or inactive account).');
      return;
    }
    setLoginError('');
    setLoggedPartnerId(matched.id);
    try {
      sessionStorage.setItem(DELIVERY_SESSION_KEY, matched.id);
    } catch {
      // ignore
    }
  };

  const handleLogout = () => {
    setLoggedPartnerId(null);
    setPasscodeInput('');
    try {
      sessionStorage.removeItem(DELIVERY_SESSION_KEY);
    } catch {
      // ignore
    }
  };

  const openMandatoryRatingModal = (order: Order, nextStatus: 'delivered' | 'cancelled') => {
    setRatingModal({ order, nextStatus });
    setCustStars(nextStatus === 'delivered' ? 5 : 1);
    setCustReason(nextStatus === 'delivered' ? 'Smooth delivery' : '');
    setRatingError('');
  };

  const handleSubmitCustomerRating = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ratingModal || !partner) return;
    if (!custReason.trim()) {
      setRatingError('Please select or type a reason before submitting.');
      return;
    }
    setRatingError('');
    setIsSubmitting(true);
    try {
      await submitDeliveryCustomerRating({
        orderId: ratingModal.order.id,
        deliveryPartnerId: partner.id,
        rating: custStars,
        reason: custReason.trim(),
        nextStatus: ratingModal.nextStatus,
      });
      setRatingModal(null);
    } finally {
      setIsSubmitting(false);
    }
  };

  // ==================== LOGIN SCREEN ====================
  if (!partner) {
    return (
      <div className="px-4 pt-8 pb-16">
        <div className="bg-white rounded-3xl border border-slate-200 shadow-lg overflow-hidden">
          <div className="bg-gradient-to-r from-sky-700 to-indigo-700 text-white p-5">
            <Link
              to="/"
              className="inline-flex items-center gap-1 text-xs font-bold text-sky-100 hover:text-white mb-3"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Asho Customer App</span>
            </Link>
            <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center mb-3">
              <Bike className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-extrabold">Delivery Boy Panel</h1>
            <p className="text-xs text-sky-100 mt-1">
              View assigned deliveries, collect COD, and rate customers on completion.
            </p>
          </div>

          <form onSubmit={handleLogin} className="p-5 space-y-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Mobile Number</label>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                required
                value={phoneInput}
                onChange={(e) => {
                  setPhoneInput(e.target.value.replace(/\D/g, ''));
                  setLoginError('');
                }}
                placeholder="9000009001"
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-semibold focus:outline-none focus:border-sky-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Passcode</label>
              <input
                type="password"
                inputMode="numeric"
                required
                value={passcodeInput}
                onChange={(e) => {
                  setPasscodeInput(e.target.value);
                  setLoginError('');
                }}
                placeholder="••••"
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-extrabold tracking-widest focus:outline-none focus:border-sky-500"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Default seeded rider: <span className="font-mono font-bold">9000009001</span> /{' '}
                <span className="font-mono font-bold">1234</span>
              </p>
            </div>

            {loginError && (
              <p className="text-xs font-bold text-rose-600 bg-rose-50 border border-rose-200 px-3 py-2 rounded-xl">
                {loginError}
              </p>
            )}

            <button
              type="submit"
              className="w-full py-3.5 rounded-2xl bg-sky-600 hover:bg-sky-700 text-white font-extrabold text-sm shadow-lg shadow-sky-600/20 transition"
            >
              Sign In to Delivery Panel
            </button>
          </form>
        </div>
      </div>
    );
  }

  // ==================== DELIVERY PARTNER DASHBOARD ====================
  return (
    <div className="pb-12">
      <header className="sticky top-0 z-30 bg-slate-900 text-white px-4 py-3.5 shadow-md space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-sky-400">
              ASHO DELIVERY PARTNER
            </p>
            <h1 className="text-base font-extrabold truncate">{partner.name}</h1>
            <p className="text-[11px] text-slate-300 flex items-center gap-2">
              <span>{partner.phone}</span>
              <span className="inline-flex items-center gap-0.5 text-amber-300 font-bold">
                <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                {partner.avgRating.toFixed(1)} ({partner.totalRatings})
              </span>
            </p>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            aria-label="Logout"
            className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold inline-flex items-center gap-1"
          >
            <LogOut className="w-3.5 h-3.5" />
            Logout
          </button>
        </div>

        <div className="flex items-center gap-2">
          <div className="grid grid-cols-2 gap-2 flex-1">
            <button
              type="button"
              onClick={() => setFilterMode('assigned')}
              className={`py-2 rounded-xl text-xs font-extrabold transition ${
                filterMode === 'assigned'
                  ? 'bg-sky-400 text-slate-950'
                  : 'bg-white/10 text-white'
              }`}
            >
              Active Deliveries
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('completed')}
              className={`py-2 rounded-xl text-xs font-extrabold transition ${
                filterMode === 'completed'
                  ? 'bg-sky-400 text-slate-950'
                  : 'bg-white/10 text-white'
              }`}
            >
              Completed
            </button>
          </div>

          <button
            type="button"
            onClick={async () => {
              setIsRefreshing(true);
              await refreshOrdersFromSupabase();
              setIsRefreshing(false);
            }}
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0"
            aria-label="Refresh orders"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </header>

      <div className="p-3.5 space-y-3">
        {myOrders.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-1">
            <Package className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-xs font-bold text-slate-600">
              {filterMode === 'assigned'
                ? 'No active orders assigned to you right now.'
                : 'No completed deliveries yet.'}
            </p>
            <p className="text-[11px] text-slate-400">
              Assign orders to <strong>{partner.name}</strong> from /shop or /admin.
            </p>
          </div>
        ) : (
          myOrders.map((order) => {
            const cust = getCustomerByPhone(order.customerPhone);
            const isDefaulter = Boolean(cust?.isDefaulter);
            const isUpiPaid =
              order.paymentMode === 'upi' && order.paymentStatus === 'paid';

            return (
              <div
                key={order.id}
                className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-3 shadow-2xs"
              >
                {/* Defaulter Warning Strip */}
                {isDefaulter && (
                  <div className="rounded-xl bg-rose-600 text-white px-3 py-2 text-xs font-extrabold flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      <p>DEFAULTER WARNING</p>
                      {cust?.defaulterReason && (
                        <p className="text-[11px] font-medium text-rose-100">
                          Past issue: {cust.defaulterReason}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {/* Order Header & Exact COD / UPI Paid Box */}
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-extrabold text-slate-900">{order.id}</span>
                      <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                        {order.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Pickup: {order.storeName.en}
                    </p>
                  </div>

                  {isUpiPaid ? (
                    <span className="shrink-0 px-2.5 py-1 rounded-xl bg-emerald-100 text-emerald-800 text-xs font-extrabold">
                      UPI Paid ✓
                    </span>
                  ) : order.paymentMode === 'cod' ? (
                    <div className="shrink-0 text-right bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-xl">
                      <p className="text-[9px] font-extrabold text-amber-800 uppercase">
                        Collect COD
                      </p>
                      <p className="text-sm font-extrabold text-slate-900">₹{order.total}</p>
                    </div>
                  ) : (
                    <div className="shrink-0 text-right bg-indigo-50 border border-indigo-200 px-2.5 py-1 rounded-xl">
                      <p className="text-[9px] font-extrabold text-indigo-800 uppercase">
                        Collect UPI
                      </p>
                      <p className="text-sm font-extrabold text-slate-900">₹{order.total}</p>
                    </div>
                  )}
                </div>

                {/* Customer Name, Address & Tap-to-Call */}
                <div className="bg-slate-50 rounded-xl p-2.5 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-slate-900">{order.customerName}</span>
                    <a
                      href={`tel:${order.customerPhone}`}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1 shadow-xs"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      Call
                    </a>
                  </div>
                  <p className="text-[11px] text-slate-700 flex items-start gap-1">
                    <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span>
                      <strong>{order.villageName.en}</strong> — {order.landmark}
                    </span>
                  </p>
                </div>

                {/* Items Preview */}
                <p className="text-[11px] text-slate-600">
                  {order.items.map((i) => `${i.name.en} ×${i.quantity}`).join(', ')}
                </p>

                {/* Status Controls */}
                {order.status !== 'delivered' && order.status !== 'cancelled' && (
                  <div className="space-y-2 pt-1">
                    {order.status !== 'out_for_delivery' && (
                      <button
                        type="button"
                        onClick={() => void updateOrderStatus(order.id, 'out_for_delivery')}
                        className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                      >
                        <Bike className="w-4 h-4" />
                        Mark Out for Delivery
                      </button>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => openMandatoryRatingModal(order, 'delivered')}
                        className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        Delivered
                      </button>
                      <button
                        type="button"
                        onClick={() => openMandatoryRatingModal(order, 'cancelled')}
                        className="py-2.5 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1"
                      >
                        <XCircle className="w-4 h-4" />
                        Cancelled / Refused
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* ==================== MANDATORY CUSTOMER RATING + REASON MODAL ==================== */}
      {ratingModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-[440px] bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden">
            <div
              className={`px-5 py-4 text-white flex items-center justify-between ${
                ratingModal.nextStatus === 'delivered' ? 'bg-emerald-700' : 'bg-rose-700'
              }`}
            >
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-wider opacity-85">
                  MANDATORY CUSTOMER RATING
                </p>
                <h2 className="text-base font-extrabold">
                  {ratingModal.nextStatus === 'delivered'
                    ? `Complete Delivery • ${ratingModal.order.id}`
                    : `Cancel / Refused • ${ratingModal.order.id}`}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setRatingModal(null)}
                className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmitCustomerRating(e)} className="p-5 space-y-4">
              <div className="text-center">
                <p className="text-xs font-bold text-slate-600">
                  Rate customer <strong>{ratingModal.order.customerName}</strong> (
                  {ratingModal.order.customerPhone})
                </p>
                <div className="flex items-center justify-center gap-2 mt-2">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setCustStars(s)}
                      aria-label={`Rate customer ${s} stars`}
                      className="p-1 transition active:scale-90"
                    >
                      <Star
                        className={`w-8 h-8 ${
                          s <= custStars ? 'fill-amber-400 text-amber-500' : 'text-slate-300'
                        }`}
                      />
                    </button>
                  ))}
                </div>
                {custStars <= 2 && (
                  <p className="text-[11px] font-extrabold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3 py-1.5 mt-2">
                    ⚠️ Rating ≤ 2★ will automatically flag this customer as DEFAULTER & block COD.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Reason (Required) *
                </label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {QUICK_REASONS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => {
                        setCustReason(chip);
                        setRatingError('');
                      }}
                      className={`px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold border transition ${
                        custReason === chip
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-400'
                      }`}
                    >
                      {chip}
                    </button>
                  ))}
                </div>

                <input
                  type="text"
                  required
                  value={custReason}
                  onChange={(e) => {
                    setCustReason(e.target.value);
                    setRatingError('');
                  }}
                  placeholder="Enter reason (e.g., Refused COD at door)"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-semibold focus:outline-none focus:border-emerald-500"
                />
              </div>

              {ratingError && (
                <p className="text-xs font-bold text-rose-600 bg-rose-50 px-3 py-2 rounded-xl">
                  {ratingError}
                </p>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className={`w-full py-3.5 rounded-2xl text-white font-extrabold text-sm shadow-md transition disabled:opacity-60 ${
                  ratingModal.nextStatus === 'delivered'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {isSubmitting
                  ? 'Saving Rating & Updating...'
                  : `Submit ${custStars}★ & Mark ${
                      ratingModal.nextStatus === 'delivered' ? 'Delivered' : 'Cancelled'
                    }`}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

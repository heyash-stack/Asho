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
      const isMine = o.deliveryPartnerId === partner.id || o.rider?.phone === partner.phone;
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
      setLoginError('Invalid phone number or passcode.');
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
      setRatingError('Please choose or enter a reason.');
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

  // ==================== CLEAN LOGIN VIEW ====================
  if (!partner) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md card-surface rounded-2xl p-6 space-y-5">
          <div>
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#6B7280] hover:text-[#111827] mb-4"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Customer App
            </Link>
            <div className="w-11 h-11 rounded-xl bg-[#F0FDF4] text-[#15803D] border border-green-100 flex items-center justify-center mb-3">
              <Bike className="w-5 h-5" />
            </div>
            <h1 className="font-heading text-[20px] font-bold text-[#111827]">
              Delivery Partner Login
            </h1>
            <p className="text-[13px] text-[#6B7280] mt-1">
              View assigned deliveries, collect COD, and complete customer ratings.
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-3.5">
            <div>
              <label className="block text-[12px] font-medium text-[#6B7280] mb-1">
                Mobile Number
              </label>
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
                className="w-full rounded-xl border border-[#E8ECF0] px-3.5 py-2.5 text-[14px] tabular-nums focus:outline-none focus:border-[#15803D]"
              />
            </div>

            <div>
              <label className="block text-[12px] font-medium text-[#6B7280] mb-1">Passcode</label>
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
                className="w-full rounded-xl border border-[#E8ECF0] px-3.5 py-2.5 text-[14px] font-bold tracking-widest focus:outline-none focus:border-[#15803D]"
              />
              <p className="text-[11px] text-[#6B7280] mt-1.5">
                Default demo rider: <span className="font-mono font-semibold">9000009001</span> /{' '}
                <span className="font-mono font-semibold">1234</span>
              </p>
            </div>

            {loginError && (
              <p className="text-[12px] font-medium text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 rounded-xl">
                {loginError}
              </p>
            )}

            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white font-semibold text-[14px] transition"
            >
              Sign In
            </button>
          </form>
        </div>
      </div>
    );
  }

  // ==================== RESPONSIVE DELIVERY DASHBOARD ====================
  return (
    <div className="pb-12">
      <header className="sticky top-0 z-30 bg-white border-b border-[#E8ECF0] px-4 lg:px-6 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#F0FDF4] text-[#15803D] border border-green-100 flex items-center justify-center shrink-0">
              <Bike className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-[#6B7280] leading-none">
                Delivery Partner
              </p>
              <div className="flex items-center gap-2 mt-0.5">
                <h1 className="font-heading text-[16px] font-bold text-[#111827] truncate">
                  {partner.name}
                </h1>
                <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[#15803D] bg-[#F0FDF4] px-2 py-0.5 rounded-full">
                  <Star className="w-3 h-3 fill-[#15803D] text-[#15803D]" />
                  {partner.avgRating.toFixed(1)}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                setIsRefreshing(true);
                await refreshOrdersFromSupabase();
                setIsRefreshing(false);
              }}
              className="px-3 py-1.5 rounded-full border border-[#E8ECF0] bg-white text-[12px] font-semibold text-[#111827] inline-flex items-center gap-1"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              Sync
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="px-3 py-1.5 rounded-full border border-[#E8ECF0] text-[#6B7280] hover:text-[#111827] text-[12px] font-semibold inline-flex items-center gap-1"
            >
              <LogOut className="w-3.5 h-3.5" />
              Logout
            </button>
          </div>
        </div>

        <div className="mt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFilterMode('assigned')}
            className={`px-4 py-2 rounded-xl text-[13px] font-semibold transition ${
              filterMode === 'assigned'
                ? 'bg-[#111827] text-white'
                : 'bg-[#F5F7FA] text-[#6B7280]'
            }`}
          >
            Active Deliveries
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('completed')}
            className={`px-4 py-2 rounded-xl text-[13px] font-semibold transition ${
              filterMode === 'completed'
                ? 'bg-[#111827] text-white'
                : 'bg-[#F5F7FA] text-[#6B7280]'
            }`}
          >
            Completed
          </button>
          <Link
            to="/"
            className="ml-auto text-[12px] font-medium text-[#6B7280] hover:text-[#111827]"
          >
            Customer App →
          </Link>
        </div>
      </header>

      <div className="p-4 lg:p-6">
        {myOrders.length === 0 ? (
          <div className="card-surface rounded-2xl p-10 text-center space-y-1.5">
            <Package className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-[13px] font-semibold text-[#111827]">
              {filterMode === 'assigned'
                ? 'No active deliveries assigned right now'
                : 'No completed deliveries yet'}
            </p>
            <p className="text-[12px] text-[#6B7280]">
              Orders assigned to {partner.name} from /shop or /admin will appear here.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {myOrders.map((order) => {
              const cust = getCustomerByPhone(order.customerPhone);
              const isDefaulter = Boolean(cust?.isDefaulter);
              const isUpiPaid = order.paymentMode === 'upi' && order.paymentStatus === 'paid';

              return (
                <div
                  key={order.id}
                  className="card-surface rounded-2xl p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-3">
                    {isDefaulter && (
                      <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] px-3 py-2 text-[12px] flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#DC2626]" />
                        <div>
                          <p className="font-bold">DEFAULTER WARNING</p>
                          {cust?.defaulterReason && (
                            <p className="text-[11px]">{cust.defaulterReason}</p>
                          )}
                        </div>
                      </div>
                    )}

                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-heading text-[14px] font-bold text-[#111827]">
                            {order.id}
                          </span>
                          <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-[#F5F7FA] text-[#6B7280]">
                            {order.status.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#6B7280] mt-0.5">
                          Pickup: {order.storeName.en}
                        </p>
                      </div>

                      {isUpiPaid ? (
                        <span className="px-2.5 py-1 rounded-lg bg-[#F0FDF4] border border-green-200 text-[#15803D] text-[11px] font-bold">
                          UPI Paid ✓
                        </span>
                      ) : (
                        <div className="text-right bg-[#FFF7ED] border border-orange-200 px-2.5 py-1 rounded-lg tabular-nums">
                          <p className="text-[9px] font-semibold text-[#C2410C] uppercase">
                            {order.paymentMode === 'cod' ? 'Collect COD' : 'Collect UPI'}
                          </p>
                          <p className="text-[14px] font-bold text-[#111827]">₹{order.total}</p>
                        </div>
                      )}
                    </div>

                    <div className="bg-[#F5F7FA] rounded-xl p-3 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-semibold text-[#111827]">
                          {order.customerName}
                        </span>
                        <a
                          href={`tel:${order.customerPhone}`}
                          className="px-3 py-1.5 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-[12px] font-semibold inline-flex items-center gap-1"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          Call
                        </a>
                      </div>
                      <p className="text-[12px] text-[#6B7280] flex items-start gap-1">
                        <MapPin className="w-3.5 h-3.5 text-[#EA580C] shrink-0 mt-0.5" />
                        <span>
                          <strong className="text-[#111827]">{order.villageName.en}</strong> —{' '}
                          {order.landmark}
                        </span>
                      </p>
                    </div>

                    <p className="text-[12px] text-[#6B7280]">
                      {order.items.map((i) => `${i.name.en} ×${i.quantity}`).join(', ')}
                    </p>
                  </div>

                  {order.status !== 'delivered' && order.status !== 'cancelled' && (
                    <div className="space-y-2 pt-2 border-t border-[#E8ECF0]">
                      {order.status !== 'out_for_delivery' && (
                        <button
                          type="button"
                          onClick={() => void updateOrderStatus(order.id, 'out_for_delivery')}
                          className="w-full py-2.5 rounded-xl bg-[#111827] hover:bg-slate-800 text-white text-[12px] font-semibold inline-flex items-center justify-center gap-1.5"
                        >
                          <Bike className="w-4 h-4" />
                          Out for Delivery
                        </button>
                      )}
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => openMandatoryRatingModal(order, 'delivered')}
                          className="py-2.5 px-3 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-[12px] font-semibold inline-flex items-center justify-center gap-1"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          Delivered
                        </button>
                        <button
                          type="button"
                          onClick={() => openMandatoryRatingModal(order, 'cancelled')}
                          className="py-2.5 px-3 rounded-xl bg-[#FEF2F2] hover:bg-red-100 border border-[#FECACA] text-[#991B1B] text-[12px] font-semibold inline-flex items-center justify-center gap-1"
                        >
                          <XCircle className="w-4 h-4" />
                          Refused
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Mandatory Customer Rating + Reason Modal */}
      {ratingModal && (
        <div className="fixed inset-0 z-50 bg-[#111827]/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-[440px] bg-white rounded-t-3xl sm:rounded-2xl shadow-xl border border-[#E8ECF0] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E8ECF0] flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#EA580C]">
                  Mandatory Customer Rating
                </p>
                <h2 className="font-heading text-[16px] font-bold text-[#111827]">
                  {ratingModal.nextStatus === 'delivered'
                    ? `Complete Delivery • ${ratingModal.order.id}`
                    : `Cancelled / Refused • ${ratingModal.order.id}`}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setRatingModal(null)}
                className="w-8 h-8 rounded-full bg-[#F5F7FA] flex items-center justify-center text-[#111827]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmitCustomerRating(e)} className="p-5 space-y-4">
              <div className="text-center">
                <p className="text-[13px] text-[#6B7280]">
                  Rate <strong className="text-[#111827]">{ratingModal.order.customerName}</strong>{' '}
                  ({ratingModal.order.customerPhone})
                </p>
                <div className="flex items-center justify-center gap-2 mt-2">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setCustStars(s)}
                      aria-label={`Rate ${s} stars`}
                      className="p-1"
                    >
                      <Star
                        className={`w-8 h-8 ${
                          s <= custStars ? 'fill-[#EA580C] text-[#EA580C]' : 'text-slate-200'
                        }`}
                      />
                    </button>
                  ))}
                </div>
                {custStars <= 2 && (
                  <p className="text-[11px] font-medium text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-3 py-2 mt-2">
                    Rating ≤ 2★ automatically flags this customer as DEFAULTER and blocks COD.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#6B7280] mb-1.5">
                  Reason *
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
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition ${
                        custReason === chip
                          ? 'bg-[#111827] text-white border-[#111827]'
                          : 'bg-[#F5F7FA] text-[#111827] border-[#E8ECF0]'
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
                  placeholder="Enter reason..."
                  className="w-full rounded-xl border border-[#E8ECF0] px-3 py-2.5 text-[13px] focus:outline-none focus:border-[#EA580C]"
                />
              </div>

              {ratingError && (
                <p className="text-[12px] text-[#991B1B] bg-[#FEF2F2] px-3 py-2 rounded-xl">
                  {ratingError}
                </p>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className={`w-full py-3 rounded-xl text-white font-semibold text-[14px] transition disabled:opacity-60 ${
                  ratingModal.nextStatus === 'delivered'
                    ? 'bg-[#15803D] hover:bg-[#166534]'
                    : 'bg-[#DC2626] hover:bg-red-700'
                }`}
              >
                {isSubmitting
                  ? 'Saving...'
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

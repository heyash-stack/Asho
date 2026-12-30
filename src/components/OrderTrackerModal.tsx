import React, { useEffect, useState } from 'react';
import {
  Bike,
  CalendarClock,
  Check,
  CheckCircle2,
  ChefHat,
  ClipboardCheck,
  Clock,
  Copy,
  ExternalLink,
  Home,
  KeyRound,
  MapPin,
  MessageCircle,
  PackageCheck,
  Phone,
  Star,
  X,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { OrderStatus } from '../types';
import { buildOrderWhatsAppUrl, formatWhatsAppOrderSummary } from '../utils/whatsapp';
import { buildUpiIntentUrl, DEFAULT_UPI_ID } from '../utils/upi';
import { sanitizeRating, sanitizeText } from '../utils/sanitize';
import { formatScheduledFor } from '../utils/schedule';
import { buildGoogleMapsUrl } from '../config/cafeLocation';
import { fetchOrderRiderLocation, RiderLocationSnapshot } from '../lib/supabaseService';

const TRACKER_STEPS: {
  id: Exclude<OrderStatus, 'cancelled'>;
  icon: React.FC<{ className?: string }>;
  title: { en: string; hi: string };
  subtitle: { en: string; hi: string };
}[] = [
  {
    id: 'pending',
    icon: Clock,
    title: { en: 'Order Placed', hi: 'ऑर्डर प्राप्त' },
    subtitle: { en: 'Sent live to cafe kitchen', hi: 'कैफ़े किचन को भेजा गया' },
  },
  {
    id: 'accepted',
    icon: ClipboardCheck,
    title: { en: 'Accepted by Cafe', hi: 'कैफ़े ने स्वीकार किया' },
    subtitle: { en: 'Cafe confirmed your order', hi: 'कैफ़े ने ऑर्डर कन्फर्म किया' },
  },
  {
    id: 'preparing',
    icon: ChefHat,
    title: { en: 'Preparing', hi: 'तैयार हो रहा है' },
    subtitle: { en: 'Freshly cooking in the cafe kitchen', hi: 'कैफ़े किचन में ताज़ा बन रहा है' },
  },
  {
    id: 'ready',
    icon: PackageCheck,
    title: { en: 'Ready for Pickup', hi: 'पिकअप के लिए तैयार' },
    subtitle: { en: 'Packed & waiting for delivery partner', hi: 'पैक हो गया है, राइडर का इंतज़ार' },
  },
  {
    id: 'picked_up',
    icon: Bike,
    title: { en: 'Picked Up', hi: 'पिकअप हो गया' },
    subtitle: { en: 'Delivery boy picked up & on the way', hi: 'डिलीवरी बॉय आपके पते पर आ रहा है' },
  },
  {
    id: 'delivered',
    icon: Home,
    title: { en: 'Delivered', hi: 'डिलीवर हुआ' },
    subtitle: { en: 'Order handed over safely', hi: 'ऑर्डर सफलतापूर्वक मिल गया' },
  },
];

export const OrderTrackerModal: React.FC = () => {
  const {
    lang,
    orders,
    activeTrackerOrderId,
    setActiveTrackerOrderId,
    rateDeliveryBoy,
    showToast,
  } = useApp();

  const [copied, setCopied] = useState(false);
  const [selectedStars, setSelectedStars] = useState<number>(5);
  const [feedback, setFeedback] = useState<string>('');
  const [isSubmittingRating, setIsSubmittingRating] = useState(false);
  const [riderLocation, setRiderLocation] = useState<RiderLocationSnapshot | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const order = orders.find((o) => o.id === activeTrackerOrderId);
  const trackedOrderId = order?.id ?? null;
  const shouldPollRiderLocation = Boolean(
    order &&
      (order.deliveryPartnerId || order.rider?.name) &&
      order.status !== 'delivered' &&
      order.status !== 'cancelled'
  );

  useEffect(() => {
    if (!trackedOrderId || !shouldPollRiderLocation) {
      setRiderLocation(null);
      return;
    }

    let cancelled = false;
    const loadLocation = () => {
      void fetchOrderRiderLocation(trackedOrderId).then((loc) => {
        if (cancelled) return;
        setRiderLocation(loc);
        setNowMs(Date.now());
      });
    };

    loadLocation();
    const timer = window.setInterval(loadLocation, 15_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [trackedOrderId, shouldPollRiderLocation]);

  if (!order) return null;

  const recentRiderLocation = (() => {
    if (!riderLocation) return null;
    const ts = Date.parse(riderLocation.last_location_at);
    if (!Number.isFinite(ts)) return null;
    const ageMs = nowMs - ts;
    if (ageMs < -30_000 || ageMs > 2 * 60 * 1000) return null;
    const ageMins = Math.floor(Math.max(0, ageMs) / 60_000);
    const label = ageMins < 1 ? 'just now' : `${ageMins} min ago`;
    return {
      lat: riderLocation.last_lat,
      lng: riderLocation.last_lng,
      label,
    };
  })();

  const isCancelled = order.status === 'cancelled';
  const currentIdx = TRACKER_STEPS.findIndex((s) => s.id === order.status);
  const waSummary = formatWhatsAppOrderSummary(order, lang);
  const orderWhatsAppUrl = buildOrderWhatsAppUrl(order, lang);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(waSummary);
      setCopied(true);
      showToast('Order summary copied');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('Copy failed');
    }
  };

  const handleSubmitDeliveryRating = async () => {
    setIsSubmittingRating(true);
    try {
      await rateDeliveryBoy(
        order.id,
        sanitizeRating(selectedStars),
        sanitizeText(feedback, 240)
      );
      setFeedback('');
    } finally {
      setIsSubmittingRating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#111827]/50 backdrop-blur-[2px] p-0 sm:p-4">
      <div className="w-full max-w-[460px] bg-[#F5F7FA] rounded-t-3xl sm:rounded-2xl shadow-xl border border-[#E8ECF0] max-h-[92vh] flex flex-col overflow-hidden">
        {/* Clean White Header */}
        <div className="bg-white px-5 py-4 border-b border-[#E8ECF0] flex items-center justify-between gap-3 shrink-0">
          <div>
            <div className="flex items-center gap-2">
              <span
                className={`w-2 h-2 rounded-full ${
                  isCancelled ? 'bg-[#DC2626]' : 'bg-[#15803D]'
                }`}
              />
              <span className="text-[11px] font-semibold text-[#6B7280] uppercase tracking-wide">
                {order.id} • {order.etaRange}
              </span>
            </div>
            <h2 className="font-heading text-[17px] font-bold text-[#111827] mt-0.5">
              {isCancelled
                ? lang === 'hi'
                  ? 'ऑर्डर रद्द हुआ'
                  : 'Order Cancelled'
                : order.status === 'delivered'
                ? lang === 'hi'
                  ? 'ऑर्डर डिलीवर हो गया'
                  : 'Order Delivered'
                : lang === 'hi'
                ? 'लाइव ऑर्डर स्टेटस'
                : 'Live Order Status'}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setActiveTrackerOrderId(null)}
            aria-label="Close tracker"
            className="w-8 h-8 rounded-full bg-[#F5F7FA] hover:bg-slate-200 text-[#111827] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-4 overflow-y-auto space-y-3.5">
          {order.scheduledFor && (
            <div className="rounded-2xl bg-indigo-50 border border-indigo-200 px-4 py-3 text-[12px] font-bold text-indigo-800 flex items-center gap-2">
              <CalendarClock className="w-4 h-4 shrink-0 text-indigo-600" />
              <span>Scheduled Delivery: {formatScheduledFor(order.scheduledFor)}</span>
            </div>
          )}
          {/* 4-Digit Delivery OTP Card (hidden once delivered or cancelled) */}
          {!isCancelled && order.status !== 'delivered' && order.deliveryOtp && (
            <div className="rounded-2xl bg-[#FFF7ED] border border-orange-200 px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[#C2410C]">
                  <KeyRound className="w-3.5 h-3.5 shrink-0" />
                  <span>{lang === 'hi' ? 'डिलीवरी OTP' : 'Delivery OTP'}</span>
                </div>
                <p className="text-[11px] text-[#9A3412] mt-0.5 leading-snug">
                  {lang === 'hi'
                    ? 'ऑर्डर मिलने पर ही डिलीवरी पार्टनर के साथ साझा करें।'
                    : 'Share with delivery partner only upon receiving your order.'}
                </p>
              </div>
              <div className="shrink-0 px-3.5 py-1.5 rounded-xl bg-white border border-orange-300 font-mono text-[20px] font-extrabold tracking-[0.2em] text-[#111827] tabular-nums">
                {order.deliveryOtp}
              </div>
            </div>
          )}

          {/* Order Confirmation Banner + Send Order on WhatsApp */}
          {!isCancelled && order.status !== 'delivered' && (
            <div className="card-surface rounded-2xl p-4 space-y-3 border-green-200">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-full bg-[#F0FDF4] text-[#15803D] flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="font-heading text-[14px] font-bold text-[#111827]">
                    {lang === 'hi' ? 'ऑर्डर सफलतापूर्वक हो गया!' : 'Order Placed Successfully!'}
                  </p>
                  <p className="text-[12px] text-[#6B7280] mt-0.5">
                    {lang === 'hi'
                      ? `ऑर्डर ID ${order.id} • तेज़ कन्फर्मेशन के लिए WhatsApp पर भेजें।`
                      : `Order ID ${order.id} • Send it on WhatsApp for faster confirmation.`}
                  </p>
                </div>
              </div>
              <a
                href={orderWhatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-3 rounded-xl bg-[#25D366] hover:bg-[#1EBE5A] text-white text-[14px] font-bold inline-flex items-center justify-center gap-2 transition"
              >
                <MessageCircle className="w-5 h-5" />
                <span>{lang === 'hi' ? 'WhatsApp पर ऑर्डर भेजें' : 'Send Order on WhatsApp'}</span>
              </a>
            </div>
          )}
          {/* Vertical Step Tracker Card */}
          {isCancelled ? (
            <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-2xl p-4 flex items-center gap-3 text-[#991B1B]">
              <XCircle className="w-7 h-7 shrink-0 text-[#DC2626]" />
              <div>
                <p className="text-[14px] font-bold">Order Cancelled</p>
                <p className="text-[12px] text-[#991B1B]/80 mt-0.5">
                  {order.stageTimestamps.cancelled
                    ? `Updated at ${order.stageTimestamps.cancelled}`
                    : 'Please contact cafe for assistance.'}
                </p>
              </div>
            </div>
          ) : (
            <div className="card-surface rounded-2xl p-4 space-y-4">
              {TRACKER_STEPS.map((st, idx) => {
                const Icon = st.icon;
                const isDone = idx <= currentIdx;
                const isCurrent = idx === currentIdx;
                const ts =
                  st.id === 'preparing'
                    ? order.stageTimestamps.preparing_at ?? order.stageTimestamps.preparing
                    : st.id === 'ready'
                    ? order.stageTimestamps.ready_at ?? order.stageTimestamps.ready
                    : order.stageTimestamps[st.id];

                return (
                  <div key={st.id} className="relative flex items-start gap-3">
                    {idx < TRACKER_STEPS.length - 1 && (
                      <div
                        className={`absolute left-[15px] top-8 w-[2px] h-7 ${
                          idx < currentIdx ? 'bg-[#15803D]' : 'bg-[#E8ECF0]'
                        }`}
                      />
                    )}
                    <div
                      className={`relative z-10 w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition ${
                        isDone
                          ? 'bg-[#15803D] text-white'
                          : 'bg-[#F5F7FA] border border-[#E8ECF0] text-[#6B7280]'
                      }`}
                    >
                      {isCurrent && order.status !== 'delivered' && (
                        <span className="absolute inset-0 rounded-full border-2 border-[#15803D] animate-pulse-ring" />
                      )}
                      {idx < currentIdx || order.status === 'delivered' ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : (
                        <Icon className="w-4 h-4" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0 pt-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <p
                          className={`text-[13px] font-semibold ${
                            isDone ? 'text-[#111827]' : 'text-[#6B7280]'
                          }`}
                        >
                          {st.title[lang]}
                        </p>
                        {ts && (
                          <span className="text-[11px] font-medium text-[#6B7280] tabular-nums">
                            {ts}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#6B7280]">{st.subtitle[lang]}</p>
                      {(st.id === 'accepted' || st.id === 'preparing') &&
                        order.prep_time_minutes != null && (
                          <p className="text-[11px] font-semibold text-[#C2410C] mt-0.5 tabular-nums">
                            {lang === 'hi'
                              ? `लगभग ${order.prep_time_minutes} मिनट में तैयार`
                              : `Ready in about ${order.prep_time_minutes} min`}
                          </p>
                        )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Compact 1-Tap Call Delivery Partner Card */}
          {order.rider?.name && (
            <div className="card-surface rounded-2xl px-4 py-3 space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-full bg-[#F0FDF4] text-[#15803D] flex items-center justify-center shrink-0">
                    <Bike className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] text-[#6B7280]">Delivery Partner</p>
                    <p className="text-[13px] font-bold text-[#111827] truncate">
                      {order.rider.name}
                    </p>
                  </div>
                </div>
                {order.rider.phone && (
                  <a
                    href={`tel:${order.rider.phone}`}
                    className="shrink-0 px-3.5 py-2 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-[12px] font-semibold inline-flex items-center gap-1.5 transition"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>Call Delivery Partner</span>
                  </a>
                )}
              </div>

              {recentRiderLocation && (
                <div className="pt-2 border-t border-[#E8ECF0] flex items-center justify-between gap-2 text-[12px]">
                  <span className="text-[#374151] inline-flex items-center gap-1.5 min-w-0">
                    <MapPin className="w-3.5 h-3.5 text-[#EA580C] shrink-0" />
                    <span className="truncate">
                      Rider was last seen <strong>{recentRiderLocation.label}</strong>
                    </span>
                  </span>
                  <a
                    href={buildGoogleMapsUrl(recentRiderLocation.lat, recentRiderLocation.lng)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="shrink-0 font-semibold text-[#EA580C] hover:underline inline-flex items-center gap-1"
                  >
                    <span>View on map</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              )}
            </div>
          )}

          {/* Delivery Boy Rating Card (When Delivered & Unrated) */}
          {order.status === 'delivered' && order.deliveryBoyRating == null && (
            <div className="card-surface rounded-2xl p-4 space-y-3 border-[#EA580C]/30">
              <div>
                <p className="text-[11px] font-semibold text-[#EA580C] uppercase tracking-wide">
                  Rate Delivery Partner
                </p>
                <p className="font-heading text-[14px] font-bold text-[#111827] mt-0.5">
                  {order.rider?.name
                    ? `How was delivery with ${order.rider.name}?`
                    : 'How was your delivery experience?'}
                </p>
              </div>
              <div className="flex items-center justify-center gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setSelectedStars(star)}
                    aria-label={`Rate ${star} stars`}
                    className="p-1"
                  >
                    <Star
                      className={`w-7 h-7 ${
                        star <= selectedStars ? 'fill-[#EA580C] text-[#EA580C]' : 'text-slate-200'
                      }`}
                    />
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                placeholder="Optional feedback (e.g., Quick & polite)"
                className="w-full rounded-xl border border-[#E8ECF0] px-3 py-2 text-[12px] focus:outline-none focus:border-[#EA580C]"
              />
              <button
                type="button"
                disabled={isSubmittingRating}
                onClick={() => void handleSubmitDeliveryRating()}
                className="w-full py-2.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-[13px] font-semibold transition"
              >
                {isSubmittingRating ? 'Submitting...' : `Submit ${selectedStars}★ Rating`}
              </button>
            </div>
          )}

          {/* Clean Itemized Summary Card */}
          <div className="card-surface rounded-2xl p-4 space-y-2.5 text-[13px]">
            <div className="flex items-center justify-between">
              <span className="font-heading font-bold text-[#111827]">
                {order.storeName[lang]}
              </span>
              <span
                className={`text-[10px] font-semibold px-2 py-0.5 rounded-full uppercase ${
                  order.paymentStatus === 'paid'
                    ? 'bg-[#F0FDF4] text-[#15803D]'
                    : 'bg-[#F5F7FA] text-[#6B7280]'
                }`}
              >
                {order.paymentMode} • {order.paymentStatus.replace('_', ' ')}
              </span>
            </div>

            {order.paymentMode === 'upi' &&
              order.paymentStatus !== 'paid' &&
              order.status !== 'cancelled' &&
              order.total > 0 && (
                <a
                  href={buildUpiIntentUrl({
                    upiId: DEFAULT_UPI_ID,
                    payeeName: 'Asho',
                    amount: order.total,
                    orderRef: order.id,
                    note: `Asho Order ${order.id}`,
                  })}
                  className="block w-full text-center py-2 rounded-xl bg-[#111827] text-white text-[12px] font-semibold"
                >
                  Pay ₹{order.total} via UPI
                </a>
              )}

            <div className="space-y-1.5 pt-1 tabular-nums">
              {order.items.map((it) => (
                <div key={it.productId} className="flex justify-between text-[#6B7280]">
                  <span className="truncate">
                    {it.name[lang]} × {it.quantity}
                  </span>
                  <span className="font-medium text-[#111827] shrink-0">
                    ₹{it.price * it.quantity}
                  </span>
                </div>
              ))}
              <div className="pt-2 border-t border-[#E8ECF0] flex justify-between text-[#6B7280] text-[12px]">
                <span>
                  Delivery Fee{order.distanceKm ? ` (${order.distanceKm.toFixed(1)} km)` : ''}
                </span>
                <span className="font-medium text-[#111827]">
                  {order.deliveryFee === 0 ? 'FREE' : `₹${order.deliveryFee}`}
                </span>
              </div>
              {order.discountAmount != null && order.discountAmount > 0 && (
                <div className="flex justify-between text-[#15803D] text-[12px] font-semibold">
                  <span>Promo Discount{order.promoCode ? ` (${order.promoCode})` : ''}</span>
                  <span>-₹{order.discountAmount}</span>
                </div>
              )}
              {order.walletUsed != null && order.walletUsed > 0 && (
                <div className="flex justify-between text-[#15803D] text-[12px] font-semibold">
                  <span>Asho Wallet Used</span>
                  <span>-₹{order.walletUsed}</span>
                </div>
              )}
              <div className="pt-1.5 border-t border-[#E8ECF0] flex justify-between font-bold text-[#111827]">
                <span>To Pay</span>
                <span>₹{order.total}</span>
              </div>
            </div>

            <p className="text-[11px] text-[#6B7280] pt-1 border-t border-[#E8ECF0]">
              {order.customerName} ({order.customerPhone}) • {order.landmark}
              {(order.addressName || order.villageName[lang]) && (
                <> — <span className="text-[#111827] font-medium">{order.addressName || order.villageName[lang]}</span></>
              )}
            </p>
          </div>

          {/* WhatsApp Share (secondary, after delivery/cancellation) + Copy */}
          <div className="flex gap-2">
            {(isCancelled || order.status === 'delivered') && (
            <a
              href={orderWhatsAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 py-2.5 px-3 rounded-xl bg-white border border-[#E8ECF0] hover:bg-[#F0FDF4] text-[#111827] font-semibold text-[12px] inline-flex items-center justify-center gap-1.5 transition"
            >
              <MessageCircle className="w-4 h-4 text-[#15803D]" />
              <span>{lang === 'hi' ? 'WhatsApp पर ऑर्डर भेजें' : 'Send Order on WhatsApp'}</span>
            </a>
            )}
            <button
              type="button"
              onClick={handleCopy}
              className="flex-1 px-4 py-2.5 rounded-xl bg-white border border-[#E8ECF0] hover:bg-slate-50 text-[#111827] font-semibold text-[12px] inline-flex items-center justify-center gap-1.5"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#15803D]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

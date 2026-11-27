import React, { useState } from 'react';
import {
  Bike,
  Check,
  CheckCircle2,
  ChefHat,
  ClipboardCheck,
  Clock,
  Copy,
  Home,
  MessageCircle,
  Phone,
  Star,
  Store,
  X,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { OrderStatus } from '../types';
import { t } from '../data/translations';
import { buildWhatsAppUrl, formatWhatsAppOrderSummary } from '../utils/whatsapp';
import { DEFAULT_DISPATCH_WHATSAPP } from '../data/locations';
import { buildUpiIntentUrl, DEFAULT_UPI_ID, DEFAULT_UPI_PAYEE } from '../utils/upi';

const LIVE_STAGES: {
  id: Exclude<OrderStatus, 'cancelled'>;
  icon: React.FC<{ className?: string }>;
  title: { en: string; hi: string };
  desc: { en: string; hi: string };
}[] = [
  {
    id: 'pending',
    icon: Clock,
    title: { en: 'Pending Confirmation', hi: 'ऑर्डर प्राप्त (Pending)' },
    desc: { en: 'Waiting for Asho Cafe to accept your order', hi: 'कैफ़े द्वारा कन्फर्म होने का इंतज़ार' },
  },
  {
    id: 'accepted',
    icon: ClipboardCheck,
    title: { en: 'Accepted by Cafe', hi: 'कैफ़े ने स्वीकार किया' },
    desc: { en: 'Order confirmed & queued in the kitchen', hi: 'ऑर्डर कन्फर्म हो गया है' },
  },
  {
    id: 'preparing',
    icon: ChefHat,
    title: { en: 'Preparing Fresh', hi: 'गरमा-गरम तैयार हो रहा है' },
    desc: { en: 'Chef is freshly preparing & packing your items', hi: 'आपका ऑर्डर ताज़ा बनाया जा रहा है' },
  },
  {
    id: 'out_for_delivery',
    icon: Bike,
    title: { en: 'Out for Delivery', hi: 'डिलीवरी के लिए निकला' },
    desc: { en: 'Delivery partner is on the way to your village', hi: 'डिलीवरी बॉय आपके पते पर आ रहा है' },
  },
  {
    id: 'delivered',
    icon: Home,
    title: { en: 'Delivered', hi: 'सफलतापूर्वक डिलीवर' },
    desc: { en: 'Enjoy your Asho Cafe order!', hi: 'आपका ऑर्डर डिलीवर हो गया!' },
  },
];

export const OrderTrackerModal: React.FC = () => {
  const {
    lang,
    stores,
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

  const order = orders.find((o) => o.id === activeTrackerOrderId);
  if (!order) return null;

  const isCancelled = order.status === 'cancelled';
  const currentIdx = LIVE_STAGES.findIndex((s) => s.id === order.status);
  const waSummary = formatWhatsAppOrderSummary(order, lang);
  const matchedStore = stores.find((s) => s.id === order.storeId);
  const storeWhatsapp = matchedStore?.whatsapp || DEFAULT_DISPATCH_WHATSAPP;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(waSummary);
      setCopied(true);
      showToast(lang === 'hi' ? 'WhatsApp ऑर्डर कॉपी हुआ!' : 'WhatsApp summary copied!');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('Copy failed');
    }
  };

  const handleSubmitDeliveryRating = async () => {
    setIsSubmittingRating(true);
    try {
      await rateDeliveryBoy(order.id, selectedStars, feedback);
      setFeedback('');
    } finally {
      setIsSubmittingRating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/65 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full max-w-[460px] bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div
          className={`px-5 py-4 flex items-center justify-between text-white ${
            isCancelled ? 'bg-rose-700' : 'bg-slate-900'
          }`}
        >
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>
                {lang === 'hi' ? 'लाइव ऑर्डर स्टेटस' : 'LIVE ORDER TRACKER'} • {order.id}
              </span>
            </p>
            <h2 className="text-base font-extrabold mt-0.5">
              {isCancelled
                ? lang === 'hi'
                  ? 'ऑर्डर रद्द हुआ (Cancelled)'
                  : 'Order Cancelled'
                : order.status === 'delivered'
                ? lang === 'hi'
                  ? 'ऑर्डर डिलीवर हो गया 🎉'
                  : 'Order Delivered 🎉'
                : `${lang === 'hi' ? 'अनुमानित समय:' : 'ETA:'} ${order.etaRange}`}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setActiveTrackerOrderId(null)}
            aria-label="Close tracker"
            className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto space-y-4">
          {/* Status Timeline */}
          {isCancelled ? (
            <div className="rounded-2xl bg-rose-50 border border-rose-200 p-4 flex items-center gap-3 text-rose-800">
              <XCircle className="w-8 h-8 shrink-0 text-rose-600" />
              <div>
                <p className="text-sm font-extrabold">
                  {lang === 'hi' ? 'यह ऑर्डर रद्द कर दिया गया है' : 'This order was cancelled'}
                </p>
                <p className="text-xs text-rose-600 mt-0.5">
                  {order.stageTimestamps.cancelled
                    ? `Cancelled at ${order.stageTimestamps.cancelled}`
                    : 'Contact Asho Cafe for any assistance.'}
                </p>
              </div>
            </div>
          ) : (
            <div className="bg-slate-50 rounded-2xl border border-slate-200 p-4 space-y-3.5">
              {LIVE_STAGES.map((st, idx) => {
                const Icon = st.icon;
                const isDone = idx <= currentIdx;
                const isCurrent = idx === currentIdx;
                const ts = order.stageTimestamps[st.id];

                return (
                  <div key={st.id} className="relative flex items-start gap-3">
                    {idx < LIVE_STAGES.length - 1 && (
                      <div
                        className={`absolute left-[17px] top-9 w-0.5 h-7 ${
                          idx < currentIdx ? 'bg-emerald-500' : 'bg-slate-200'
                        }`}
                      />
                    )}
                    <div
                      className={`relative z-10 w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition ${
                        isDone
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'bg-white border-2 border-slate-200 text-slate-400'
                      }`}
                    >
                      {isCurrent && order.status !== 'delivered' && (
                        <span className="absolute inset-0 rounded-full border-2 border-emerald-500 animate-pulse-ring" />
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
                          className={`text-xs font-extrabold ${
                            isDone ? 'text-slate-900' : 'text-slate-400'
                          }`}
                        >
                          {st.title[lang]}
                        </p>
                        {ts && (
                          <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                            {ts}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">{st.desc[lang]}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Delivery Boy Rating Card (Shown once Delivered & not yet rated) */}
          {order.status === 'delivered' && order.deliveryBoyRating == null && (
            <div className="rounded-2xl border-2 border-amber-300 bg-amber-50/70 p-4 space-y-3">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-wide text-amber-800">
                  {lang === 'hi' ? 'डिलीवरी बॉय को रेट करें' : 'RATE YOUR DELIVERY PARTNER'}
                </p>
                <h3 className="text-sm font-extrabold text-slate-900 mt-0.5">
                  {order.rider?.name
                    ? `${lang === 'hi' ? `${order.rider.name} की डिलीवरी कैसी रही?` : `How was delivery with ${order.rider.name}?`}`
                    : lang === 'hi'
                    ? 'आपकी डिलीवरी कैसी रही?'
                    : 'How was your delivery experience?'}
                </h3>
              </div>

              <div className="flex items-center justify-center gap-2 py-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setSelectedStars(star)}
                    aria-label={`Rate ${star} stars`}
                    className="p-1 transition active:scale-90"
                  >
                    <Star
                      className={`w-8 h-8 ${
                        star <= selectedStars
                          ? 'fill-amber-400 text-amber-500'
                          : 'text-slate-300'
                      }`}
                    />
                  </button>
                ))}
              </div>

              <input
                type="text"
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                placeholder={
                  lang === 'hi'
                    ? 'कोई फीडबैक (वैकल्पिक — जैसे: तेज़ व विनम्र)'
                    : 'Optional feedback (e.g., Fast & polite delivery)'
                }
                className="w-full rounded-xl border border-amber-200 bg-white px-3 py-2 text-xs font-medium focus:outline-none focus:border-emerald-500"
              />

              <button
                type="button"
                disabled={isSubmittingRating}
                onClick={() => void handleSubmitDeliveryRating()}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-extrabold transition"
              >
                {isSubmittingRating
                  ? 'Submitting...'
                  : lang === 'hi'
                  ? `${selectedStars}★ रेटिंग भेजें`
                  : `Submit ${selectedStars}★ Rating`}
              </button>
            </div>
          )}

          {/* Already Rated Confirmation */}
          {order.deliveryBoyRating != null && (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 flex items-center justify-between text-xs">
              <span className="font-bold text-emerald-900">
                {lang === 'hi' ? 'आपकी डिलीवरी रेटिंग:' : 'Your Delivery Rating:'}
              </span>
              <span className="font-extrabold text-amber-600 inline-flex items-center gap-1">
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                {order.deliveryBoyRating} / 5
              </span>
            </div>
          )}

          {/* Assigned Delivery Partner Card */}
          {order.rider?.name && (
            <div className="bg-white rounded-2xl border border-slate-200 p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <Bike className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold text-slate-400 uppercase">
                    {lang === 'hi' ? 'डिलीवरी पार्टनर' : 'DELIVERY PARTNER'}
                  </p>
                  <p className="text-xs font-extrabold text-slate-900 truncate">
                    {order.rider.name}
                  </p>
                  <p className="text-[11px] text-slate-500 truncate">{order.rider.phone}</p>
                </div>
              </div>
              {order.rider.phone && (
                <a
                  href={`tel:${order.rider.phone}`}
                  className="shrink-0 px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white text-xs font-extrabold inline-flex items-center gap-1 transition"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>{lang === 'hi' ? 'कॉल' : 'Call'}</span>
                </a>
              )}
            </div>
          )}

          {/* Order Items & Payment */}
          <div className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-extrabold text-slate-900 inline-flex items-center gap-1.5">
                <Store className="w-3.5 h-3.5 text-emerald-600" />
                {order.storeName[lang]}
              </span>
              <span
                className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full uppercase ${
                  order.paymentStatus === 'paid'
                    ? 'bg-emerald-100 text-emerald-800'
                    : order.paymentStatus === 'upi_initiated'
                    ? 'bg-indigo-100 text-indigo-800'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {order.paymentMode.toUpperCase()} • {order.paymentStatus.replace('_', ' ')}
              </span>
            </div>

            {order.upiRef && (
              <p className="text-[11px] font-semibold text-indigo-700">
                🧾 UPI Ref / UTR: <span className="font-mono font-bold">{order.upiRef}</span>
              </p>
            )}

            {order.paymentMode === 'upi' &&
              order.paymentStatus !== 'paid' &&
              order.status !== 'cancelled' &&
              order.total > 0 && (
                <a
                  href={buildUpiIntentUrl({
                    upiId: DEFAULT_UPI_ID,
                    payeeName: order.storeName.en || DEFAULT_UPI_PAYEE,
                    amount: order.total,
                    orderRef: order.id,
                    note: `Asho Order ${order.id}`,
                  })}
                  className="block w-full text-center py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold transition"
                >
                  {lang === 'hi'
                    ? `📲 अभी UPI से ₹${order.total} पेमेंट करें`
                    : `📲 Pay ₹${order.total} Now via UPI`}
                </a>
              )}

            <div className="space-y-1.5 text-xs">
              {order.items.map((it) => (
                <div key={it.productId} className="flex justify-between gap-2 text-slate-700">
                  <span className="truncate">
                    {it.name[lang]} × {it.quantity}
                  </span>
                  <span className="font-bold shrink-0">₹{it.price * it.quantity}</span>
                </div>
              ))}
              <div className="pt-2 border-t border-slate-100 flex justify-between font-extrabold text-slate-900">
                <span>{t('grandTotal', lang)}</span>
                <span>₹{order.total}</span>
              </div>
            </div>

            <p className="text-[11px] text-slate-500 pt-1 border-t border-slate-100">
              📍 {order.customerName} ({order.customerPhone}) — {order.landmark},{' '}
              {order.villageName[lang]}
            </p>
          </div>

          {/* WhatsApp Dispatch */}
          <div className="flex gap-2">
            <a
              href={buildWhatsAppUrl(storeWhatsapp, waSummary)}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 py-3 px-3 rounded-2xl bg-[#25D366] hover:bg-[#1ebe5b] text-white font-extrabold text-xs inline-flex items-center justify-center gap-1.5 shadow-sm transition"
            >
              <MessageCircle className="w-4 h-4" />
              <span>{lang === 'hi' ? 'WhatsApp पर भेजें' : 'Send on WhatsApp'}</span>
            </a>
            <button
              type="button"
              onClick={handleCopy}
              className="px-4 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-extrabold text-xs inline-flex items-center gap-1.5 transition"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? (lang === 'hi' ? 'कॉपी हुआ' : 'Copied') : lang === 'hi' ? 'कॉपी' : 'Copy'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import {
  Bike,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Home,
  MessageCircle,
  Package,
  Phone,
  Play,
  Store,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { OrderStage } from '../types';
import { t } from '../data/translations';
import { buildWhatsAppUrl, formatWhatsAppOrderSummary } from '../utils/whatsapp';
import { DEFAULT_DISPATCH_WHATSAPP } from '../data/locations';
import { buildUpiIntentUrl, DEFAULT_UPI_ID, DEFAULT_UPI_PAYEE } from '../utils/upi';

const STAGES: {
  id: OrderStage;
  icon: React.FC<{ className?: string }>;
  titleKey: 'stagePlaced' | 'stagePacked' | 'stageOut' | 'stageDelivered';
  desc: { en: string; hi: string };
}[] = [
  {
    id: 'placed',
    icon: ClipboardCheck,
    titleKey: 'stagePlaced',
    desc: {
      en: 'Order received & sent to your village mapped store',
      hi: 'ऑर्डर प्राप्त हुआ और नज़दीकी दुकान को भेज दिया गया',
    },
  },
  {
    id: 'packed',
    icon: Package,
    titleKey: 'stagePacked',
    desc: {
      en: 'Shopkeeper has checked and packed all items',
      hi: 'दुकानदार ने सभी सामान जाँच कर पैक कर दिया है',
    },
  },
  {
    id: 'out_for_delivery',
    icon: Bike,
    titleKey: 'stageOut',
    desc: {
      en: 'Local rider picked up parcel & is on the way',
      hi: 'डिलीवरी बॉय सामान लेकर आपके पते पर आ रहा है',
    },
  },
  {
    id: 'delivered',
    icon: Home,
    titleKey: 'stageDelivered',
    desc: {
      en: 'Delivered safely at your doorstep!',
      hi: 'आपके घर पर सफलतापूर्वक डिलीवर हो गया!',
    },
  },
];

export const OrderTrackerModal: React.FC = () => {
  const {
    lang,
    stores,
    orders,
    activeTrackerOrderId,
    setActiveTrackerOrderId,
    advanceOrderStage,
    showToast,
  } = useApp();

  const [copied, setCopied] = useState(false);

  const order = orders.find((o) => o.id === activeTrackerOrderId);
  if (!order) return null;

  const currentIdx = STAGES.findIndex((s) => s.id === order.stage);
  const waSummary = formatWhatsAppOrderSummary(order, lang);

  const primaryStoreId =
    order.type === 'photo' ? order.photoOrder?.storeId : order.items[0]?.storeId;
  const primaryStoreWhatsapp =
    (primaryStoreId && stores[primaryStoreId]?.whatsapp) || DEFAULT_DISPATCH_WHATSAPP;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(waSummary);
      setCopied(true);
      showToast(lang === 'hi' ? 'WhatsApp ऑर्डर कॉपी हुआ!' : 'WhatsApp order summary copied!');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('Copy failed');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/65 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full max-w-[460px] bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-400">
              {t('liveOrderTracker', lang)} • {order.id}
            </p>
            <h2 className="text-base font-extrabold mt-0.5">
              {order.stage === 'delivered'
                ? lang === 'hi'
                  ? 'ऑर्डर डिलीवर हो गया 🎉'
                  : 'Order Delivered 🎉'
                : `${lang === 'hi' ? 'अनुमानित समय:' : 'Arriving in'} ${order.etaRange}`}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setActiveTrackerOrderId(null)}
            aria-label="Close tracker"
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto space-y-4">
          {/* 4-Stage Progress Stepper */}
          <div className="bg-slate-50 rounded-2xl border border-slate-200 p-4">
            <div className="space-y-4">
              {STAGES.map((st, idx) => {
                const Icon = st.icon;
                const isDone = idx <= currentIdx;
                const isCurrent = idx === currentIdx;
                const ts = order.stageTimestamps[st.id];

                return (
                  <div key={st.id} className="relative flex items-start gap-3">
                    {idx < STAGES.length - 1 && (
                      <div
                        className={`absolute left-[17px] top-9 w-0.5 h-8 ${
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
                      {isCurrent && order.stage !== 'delivered' && (
                        <span className="absolute inset-0 rounded-full border-2 border-emerald-500 animate-pulse-ring" />
                      )}
                      {idx < currentIdx || order.stage === 'delivered' ? (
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
                          {t(st.titleKey, lang)}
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

            {/* Interactive Demo Step Button */}
            {order.stage !== 'delivered' && (
              <button
                type="button"
                onClick={() => advanceOrderStage(order.id)}
                className="mt-4 w-full py-2.5 px-3 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 font-extrabold text-xs inline-flex items-center justify-center gap-1.5 transition"
              >
                <Play className="w-3.5 h-3.5 fill-amber-900" />
                <span>{t('simulateNextStage', lang)}</span>
              </button>
            )}
          </div>

          {/* Assigned Local Rider Card */}
          <div className="bg-white rounded-2xl border border-slate-200 p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <Bike className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold text-slate-400 uppercase">
                  {t('assignedRider', lang)}
                </p>
                <p className="text-xs font-extrabold text-slate-900 truncate">
                  {order.rider.name}
                </p>
                <p className="text-[11px] text-slate-500 truncate">
                  {order.rider.vehicle[lang]} • {order.villageName[lang]}
                </p>
              </div>
            </div>
            <a
              href={`tel:${order.rider.phone}`}
              className="shrink-0 px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white text-xs font-extrabold inline-flex items-center gap-1 transition"
            >
              <Phone className="w-3.5 h-3.5" />
              <span>{lang === 'hi' ? 'कॉल' : 'Call'}</span>
            </a>
          </div>

          {/* Order Details (Photo OR Cart Items) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-extrabold text-slate-900 inline-flex items-center gap-1.5">
                <Store className="w-3.5 h-3.5 text-emerald-600" />
                {lang === 'hi' ? 'ऑर्डर विवरण' : 'Order Details'}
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
            {order.paymentMode === 'upi' && order.paymentStatus !== 'paid' && order.total > 0 && (
              <a
                href={buildUpiIntentUrl({
                  upiId: DEFAULT_UPI_ID,
                  payeeName: order.items[0]?.storeName.en ?? DEFAULT_UPI_PAYEE,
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

            {order.type === 'photo' && order.photoOrder ? (
              <div className="space-y-2">
                <p className="text-xs font-bold text-emerald-800">
                  {order.photoOrder.storeName[lang]} ({order.photoOrder.storePhone})
                </p>
                <img
                  src={order.photoOrder.publicImageUrl ?? order.photoOrder.imageDataUrl}
                  alt="Order parchi"
                  className="w-full max-h-40 object-contain rounded-xl border border-slate-200 bg-slate-50"
                />
                {order.photoOrder.publicImageUrl && (
                  <a
                    href={order.photoOrder.publicImageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block text-[11px] font-bold text-emerald-700 hover:underline"
                  >
                    {lang === 'hi'
                      ? '🔗 क्लाउड में सेव की गई फोटो खोलें'
                      : '🔗 Open hosted photo (Supabase Storage)'}
                  </a>
                )}
                {order.photoOrder.note && (
                  <p className="text-[11px] text-slate-600 bg-slate-50 p-2 rounded-lg">
                    {order.photoOrder.note}
                  </p>
                )}
                <div className="pt-2 border-t border-slate-100 text-xs space-y-1">
                  {order.total > 0 ? (
                    <>
                      <div className="flex justify-between text-slate-600">
                        <span>{t('itemsSubtotal', lang)}</span>
                        <span className="font-bold text-slate-900">₹{order.subtotal}</span>
                      </div>
                      <div className="flex justify-between text-slate-600">
                        <span>{t('deliveryCharge', lang)}</span>
                        <span className="font-bold text-slate-900">
                          {order.deliveryFee === 0 ? t('free', lang) : `₹${order.deliveryFee}`}
                        </span>
                      </div>
                      <div className="flex justify-between font-extrabold text-emerald-800 pt-1 border-t border-slate-100">
                        <span>
                          {lang === 'hi' ? 'अंतिम बिल (दुकान द्वारा)' : 'Final Bill (Confirmed by Store)'}
                        </span>
                        <span>₹{order.total}</span>
                      </div>
                    </>
                  ) : (
                    <p className="text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1.5 rounded-lg">
                      {lang === 'hi'
                        ? '⏳ दुकानदार पर्ची देखकर अंतिम बिल (₹) अपडेट कर रहा है...'
                        : '⏳ Store is reviewing your parchi to confirm the final ₹ bill...'}
                    </p>
                  )}
                </div>
              </div>
            ) : (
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
            )}

            <p className="text-[11px] text-slate-500 pt-1 border-t border-slate-100">
              📍 {order.customerName} ({order.customerPhone}) — {order.landmark},{' '}
              {order.villageName[lang]}
            </p>
          </div>

          {/* WhatsApp Dispatch Box */}
          <div className="flex gap-2">
            <a
              href={buildWhatsAppUrl(primaryStoreWhatsapp, waSummary)}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 py-3 px-3 rounded-2xl bg-[#25D366] hover:bg-[#1ebe5b] text-white font-extrabold text-xs inline-flex items-center justify-center gap-1.5 shadow-sm transition"
            >
              <MessageCircle className="w-4 h-4" />
              <span>{lang === 'hi' ? 'WhatsApp पर भेजें' : 'Dispatch on WhatsApp'}</span>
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

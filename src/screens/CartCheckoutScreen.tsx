import React, { useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  Eye,
  MessageCircle,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Store,
  Truck,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PRODUCTS } from '../data/catalog';
import {
  DEFAULT_DISPATCH_WHATSAPP,
  getMappedStore,
  getStoreDistance,
  getVillageById,
  VILLAGES,
} from '../data/locations';
import { Order, PaymentMode } from '../types';
import { t } from '../data/translations';
import { buildWhatsAppUrl, formatWhatsAppOrderSummary } from '../utils/whatsapp';

export const CartCheckoutScreen: React.FC = () => {
  const {
    lang,
    selectedVillageId,
    selectVillage,
    cart,
    addToCart,
    decrementCart,
    cartSubtotal,
    deliveryFee,
    grandTotal,
    amountForFreeDelivery,
    openCategory,
    savedCustomer,
    placeCartOrder,
    showToast,
    isPhoneVerified,
    needsOtpForOrder,
    requestTwoStepVerification,
  } = useApp();

  const [customerName, setCustomerName] = useState(savedCustomer.name);
  const [customerPhone, setCustomerPhone] = useState(savedCustomer.phone);
  const [landmark, setLandmark] = useState(savedCustomer.landmark);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('cod');
  const [showPreview, setShowPreview] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  const village = getVillageById(selectedVillageId);

  // Group cart items by the village's mapped store for transparent village-wise store routing
  const groupedByStore = useMemo(() => {
    const map = new Map<
      string,
      {
        store: ReturnType<typeof getMappedStore>;
        items: { product: (typeof PRODUCTS)[number]; quantity: number }[];
      }
    >();

    for (const ci of cart) {
      const product = PRODUCTS.find((p) => p.id === ci.productId);
      if (!product) continue;
      const store = getMappedStore(selectedVillageId, product.category);
      const entry = map.get(store.id) ?? { store, items: [] };
      entry.items.push({ product, quantity: ci.quantity });
      map.set(store.id, entry);
    }

    return Array.from(map.values());
  }, [cart, selectedVillageId]);

  const draftWhatsAppPreview = useMemo(() => {
    const draftOrder: Order = {
      id: 'ASHO-NEW',
      createdAt: 'Now',
      type: 'cart',
      villageId: village.id,
      villageName: village.name,
      customerName: customerName.trim() || (lang === 'hi' ? 'ग्राहक' : 'Customer'),
      customerPhone: customerPhone.trim() || '98XXXXXXXX',
      landmark: landmark.trim() || (lang === 'hi' ? 'गाँव मुख्य मार्ग' : 'Village Main Road'),
      paymentMode,
      stage: 'placed',
      stageTimestamps: {},
      items: groupedByStore.flatMap((g) =>
        g.items.map(({ product, quantity }) => ({
          productId: product.id,
          name: product.name,
          unit: product.unit,
          price: product.price,
          quantity,
          category: product.category,
          storeId: g.store.id,
          storeName: g.store.name,
          storePhone: g.store.phone,
        }))
      ),
      subtotal: cartSubtotal,
      deliveryFee,
      total: grandTotal,
      etaRange: village.etaRange,
      rider: village.defaultRider,
    };
    return formatWhatsAppOrderSummary(draftOrder, lang);
  }, [
    village,
    customerName,
    customerPhone,
    landmark,
    paymentMode,
    groupedByStore,
    cartSubtotal,
    deliveryFee,
    grandTotal,
    lang,
  ]);

  if (cart.length === 0) {
    return (
      <div className="px-4 py-16 text-center">
        <div className="w-20 h-20 rounded-3xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-4">
          <ShoppingBag className="w-9 h-9" />
        </div>
        <h1 className="text-lg font-extrabold text-slate-900">{t('emptyCartTitle', lang)}</h1>
        <p className="text-xs text-slate-500 mt-1.5 max-w-[260px] mx-auto leading-relaxed">
          {t('emptyCartDesc', lang)}
        </p>
        <button
          type="button"
          onClick={() => openCategory('all')}
          className="mt-5 px-6 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold shadow-md transition"
        >
          {t('startShopping', lang)}
        </button>
      </div>
    );
  }

  const finalizeOrder = (dispatchViaWhatsApp: boolean) => {
    const placed = placeCartOrder({
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      villageId: selectedVillageId,
      landmark: landmark.trim(),
      paymentMode,
    });

    if (dispatchViaWhatsApp) {
      const primaryStore = groupedByStore[0]?.store;
      const summary = formatWhatsAppOrderSummary(placed, lang);
      const waPhone = primaryStore?.whatsapp ?? DEFAULT_DISPATCH_WHATSAPP;
      window.open(buildWhatsAppUrl(waPhone, summary), '_blank', 'noopener,noreferrer');
    }
  };

  const handleCheckout = (dispatchViaWhatsApp: boolean) => {
    if (!customerName.trim()) {
      setError(lang === 'hi' ? 'कृपया अपना नाम लिखें।' : 'Please enter your name.');
      return;
    }
    if (!/^\d{10}$/.test(customerPhone.trim())) {
      setError(
        lang === 'hi'
          ? 'कृपया सही 10 अंकों का मोबाइल नंबर डालें।'
          : 'Please enter a valid 10-digit mobile number.'
      );
      return;
    }
    if (!landmark.trim()) {
      setError(
        lang === 'hi'
          ? 'कृपया मकान नंबर / गली / नज़दीकी पहचान लिखें।'
          : 'Please enter your house / landmark address.'
      );
      return;
    }

    setError('');
    if (needsOtpForOrder(customerPhone.trim())) {
      requestTwoStepVerification({
        phone: customerPhone.trim(),
        purpose: 'order',
        onSuccess: () => finalizeOrder(dispatchViaWhatsApp),
      });
      return;
    }

    finalizeOrder(dispatchViaWhatsApp);
  };

  const handleCopyPreview = async () => {
    try {
      await navigator.clipboard.writeText(draftWhatsAppPreview);
      setCopied(true);
      showToast(lang === 'hi' ? 'WhatsApp ऑर्डर कॉपी हो गया!' : 'WhatsApp order summary copied!');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast(lang === 'hi' ? 'कॉपी नहीं हो सका' : 'Could not copy automatically');
    }
  };

  return (
    <div className="px-3.5 pt-3 pb-28 space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-extrabold text-slate-900">{t('yourCart', lang)}</h1>
        <span className="text-xs font-extrabold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full inline-flex items-center gap-1">
          <Clock className="w-3 h-3" />
          {village.etaRange}
        </span>
      </div>

      {/* Free Delivery Progress Strip */}
      <div
        className={`rounded-2xl px-3.5 py-2.5 text-xs font-bold flex items-center gap-2 ${
          amountForFreeDelivery === 0
            ? 'bg-emerald-600 text-white'
            : 'bg-amber-50 text-amber-900 border border-amber-200'
        }`}
      >
        <Truck className="w-4 h-4 shrink-0" />
        <span>
          {amountForFreeDelivery === 0
            ? lang === 'hi'
              ? 'बधाई! इस ऑर्डर पर डिलीवरी बिल्कुल FREE है 🎉'
              : 'Yay! FREE delivery unlocked on this order 🎉'
            : t('freeDeliveryHint', lang).replace('{amount}', String(amountForFreeDelivery))}
        </span>
      </div>

      {/* Items Grouped by Mapped Local Partner Store */}
      <div className="space-y-3">
        {groupedByStore.map(({ store, items }) => (
          <div
            key={store.id}
            className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs"
          >
            <div className="bg-slate-50 px-3.5 py-2.5 border-b border-slate-200/80 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Store className="w-4 h-4 text-emerald-600 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-slate-900 truncate">
                    {store.name[lang]}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    {getStoreDistance(store, selectedVillageId)} {t('away', lang)} • {store.etaMins}
                  </p>
                </div>
              </div>
              <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full shrink-0">
                {lang === 'hi' ? 'मैप्ड स्टोर' : 'Mapped Store'}
              </span>
            </div>

            <div className="divide-y divide-slate-100">
              {items.map(({ product, quantity }) => (
                <div key={product.id} className="p-3 flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-11 h-11 rounded-xl ${product.bgTint} flex items-center justify-center text-xl shrink-0`}
                    >
                      {product.emoji}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-slate-900 truncate">
                        {product.name[lang]}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {product.unit[lang]} • ₹{product.price}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <div className="inline-flex items-center bg-emerald-600 text-white rounded-xl overflow-hidden">
                      <button
                        type="button"
                        onClick={() => decrementCart(product.id)}
                        className="px-2 py-1.5 hover:bg-emerald-700"
                        aria-label="Decrease"
                      >
                        <Minus className="w-3 h-3 stroke-[2.8]" />
                      </button>
                      <span className="px-1.5 text-xs font-extrabold min-w-[20px] text-center">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => addToCart(product.id)}
                        className="px-2 py-1.5 hover:bg-emerald-700"
                        aria-label="Increase"
                      >
                        <Plus className="w-3 h-3 stroke-[2.8]" />
                      </button>
                    </div>
                    <span className="text-xs font-extrabold text-slate-900 w-12 text-right">
                      ₹{product.price * quantity}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Bill Summary */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2 text-xs">
        <h2 className="text-sm font-extrabold text-slate-900 mb-2">{t('billDetails', lang)}</h2>
        <div className="flex justify-between text-slate-600 font-medium">
          <span>{t('itemsSubtotal', lang)}</span>
          <span className="font-bold text-slate-900">₹{cartSubtotal}</span>
        </div>
        <div className="flex justify-between text-slate-600 font-medium">
          <span>
            {t('deliveryCharge', lang)} ({village.name[lang]})
          </span>
          <span className={deliveryFee === 0 ? 'font-extrabold text-emerald-600' : 'font-bold text-slate-900'}>
            {deliveryFee === 0 ? t('free', lang) : `₹${deliveryFee}`}
          </span>
        </div>
        <div className="pt-2.5 mt-2 border-t border-slate-200 flex justify-between text-sm font-extrabold text-slate-900">
          <span>{t('grandTotal', lang)}</span>
          <span>₹{grandTotal}</span>
        </div>
      </div>

      {/* Simple Checkout Form */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <h2 className="text-sm font-extrabold text-slate-900">{t('deliveryDetails', lang)}</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {t('fullName', lang)} *
            </label>
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder={lang === 'hi' ? 'जैसे: सुनील शर्मा' : 'e.g., Sunil Sharma'}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-medium focus:outline-none focus:border-emerald-500"
            />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-bold text-slate-700">
                {t('phoneLabel', lang)} *
              </label>
              {isPhoneVerified(customerPhone) ? (
                <span className="inline-flex items-center gap-0.5 text-[10px] font-extrabold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded-full">
                  <ShieldCheck className="w-3 h-3" />
                  {lang === 'hi' ? 'वेरिफाइड' : 'Verified'}
                </span>
              ) : (
                <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded-full">
                  <ShieldCheck className="w-3 h-3" />
                  {lang === 'hi' ? '2-स्टेप OTP' : '2-Step OTP'}
                </span>
              )}
            </div>
            <input
              type="tel"
              maxLength={10}
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value.replace(/\D/g, ''))}
              placeholder="9876543210"
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-medium focus:outline-none focus:border-emerald-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            {t('villageLabel', lang)}
          </label>
          <select
            value={selectedVillageId}
            onChange={(e) => selectVillage(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-bold text-slate-800 focus:outline-none focus:border-emerald-500"
          >
            {VILLAGES.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name[lang]} — {v.etaRange}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            {t('landmarkLabel', lang)} *
          </label>
          <input
            type="text"
            value={landmark}
            onChange={(e) => setLandmark(e.target.value)}
            placeholder={
              lang === 'hi'
                ? 'जैसे: पीपल के पेड़ के पास, वार्ड 4'
                : 'e.g., Near Peepal Tree, Ward 4'
            }
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-medium focus:outline-none focus:border-emerald-500"
          />
        </div>

        {/* Payment Mode (COD default + UPI) */}
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5">
            {t('paymentMode', lang)}
          </label>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setPaymentMode('cod')}
              className={`p-3 rounded-xl border-2 text-left transition ${
                paymentMode === 'cod'
                  ? 'border-emerald-600 bg-emerald-50'
                  : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-slate-900">💵 {t('codTitle', lang)}</span>
              </div>
              <p className="text-[10px] text-slate-500 mt-0.5">{t('codDesc', lang)}</p>
            </button>

            <button
              type="button"
              onClick={() => setPaymentMode('upi')}
              className={`p-3 rounded-xl border-2 text-left transition ${
                paymentMode === 'upi'
                  ? 'border-emerald-600 bg-emerald-50'
                  : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-slate-900">📲 {t('upiTitle', lang)}</span>
              </div>
              <p className="text-[10px] text-slate-500 mt-0.5">{t('upiDesc', lang)}</p>
            </button>
          </div>
          {paymentMode === 'upi' && (
            <div className="mt-2 rounded-xl bg-indigo-50 border border-indigo-200 px-3 py-2 text-[11px] font-semibold text-indigo-900">
              {lang === 'hi'
                ? 'UPI ID: asho.town@upi — डिलीवरी बॉय के QR कोड से भी पेमेंट कर सकते हैं।'
                : 'UPI ID: asho.town@upi — or scan rider QR code on delivery.'}
            </div>
          )}
        </div>

        {/* WhatsApp Summary Live Preview Toggle */}
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setShowPreview((p) => !p)}
              className="text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 hover:text-emerald-700"
            >
              <Eye className="w-3.5 h-3.5 text-emerald-600" />
              <span>
                {showPreview
                  ? lang === 'hi'
                    ? 'WhatsApp मैसेज छिपाएँ'
                    : 'Hide WhatsApp Summary Preview'
                  : lang === 'hi'
                  ? 'WhatsApp ऑर्डर मैसेज देखें'
                  : 'Preview WhatsApp Order Summary'}
              </span>
            </button>
            <button
              type="button"
              onClick={handleCopyPreview}
              className="text-[11px] font-bold text-emerald-700 inline-flex items-center gap-1 hover:underline"
            >
              {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              <span>{copied ? (lang === 'hi' ? 'कॉपी हुआ' : 'Copied') : lang === 'hi' ? 'कॉपी' : 'Copy'}</span>
            </button>
          </div>
          {showPreview && (
            <pre className="mt-2.5 whitespace-pre-wrap font-mono text-[11px] leading-relaxed bg-white border border-slate-200 rounded-xl p-2.5 text-slate-700 max-h-52 overflow-y-auto">
              {draftWhatsAppPreview}
            </pre>
          )}
        </div>

        {error && (
          <p className="text-xs font-bold text-rose-600 bg-rose-50 border border-rose-200 px-3 py-2 rounded-xl">
            {error}
          </p>
        )}

        {/* Action Buttons */}
        <div className="space-y-2 pt-1">
          <button
            type="button"
            onClick={() => handleCheckout(false)}
            className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white font-extrabold text-sm shadow-lg shadow-emerald-600/25 transition"
          >
            {t('placeOrderBtn', lang)} • ₹{grandTotal}
          </button>

          <button
            type="button"
            onClick={() => handleCheckout(true)}
            className="w-full py-3 rounded-2xl bg-[#25D366] hover:bg-[#1ebe5b] active:scale-[0.99] text-white font-extrabold text-xs inline-flex items-center justify-center gap-2 shadow-md transition"
          >
            <MessageCircle className="w-4 h-4" />
            <span>{t('whatsappDispatchBtn', lang)}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertTriangle,
  Check,
  Clock,
  Coffee,
  Copy,
  ExternalLink,
  Eye,
  MessageCircle,
  Minus,
  Plus,
  QrCode,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Truck,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DEFAULT_DISPATCH_WHATSAPP } from '../data/locations';
import { CustomerProfile, Order, PaymentMode, PaymentStatus, Product } from '../types';
import { t } from '../data/translations';
import { buildWhatsAppUrl, formatWhatsAppOrderSummary } from '../utils/whatsapp';
import {
  buildUpiIntentUrl,
  DEFAULT_UPI_ID,
  DEFAULT_UPI_PAYEE,
  isMobileDevice,
} from '../utils/upi';

export const CartCheckoutScreen: React.FC = () => {
  const {
    lang,
    locations,
    activeCafeStore,
    products,
    getLocationById,
    checkCustomerDefaulter,
    selectedVillageId,
    selectVillage,
    cart,
    addToCart,
    decrementCart,
    cartSubtotal,
    deliveryFee,
    grandTotal,
    amountForFreeDelivery,
    savedCustomer,
    placeCartOrder,
    isSubmittingOrder,
    showToast,
    isPhoneVerified,
    needsOtpForOrder,
    requestTwoStepVerification,
  } = useApp();

  const [customerName, setCustomerName] = useState(savedCustomer.name);
  const [customerPhone, setCustomerPhone] = useState(savedCustomer.phone);
  const [landmark, setLandmark] = useState(savedCustomer.landmark);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('cod');
  const [upiInitiated, setUpiInitiated] = useState(false);
  const [upiMarkedPaid, setUpiMarkedPaid] = useState(false);
  const [upiRef, setUpiRef] = useState('');
  const [showQrOnMobile, setShowQrOnMobile] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  // Live Defaulter Check State
  const [defaulterProfile, setDefaulterProfile] = useState<CustomerProfile | null>(null);
  const [isCheckingDefaulter, setIsCheckingDefaulter] = useState(false);

  const mobileUser = useMemo(() => isMobileDevice(), []);
  const village = getLocationById(selectedVillageId);

  // Check `customers` table whenever a 10-digit phone number is entered
  useEffect(() => {
    const clean = customerPhone.replace(/\D/g, '');
    if (clean.length !== 10) {
      setDefaulterProfile(null);
      return;
    }

    let cancelled = false;
    setIsCheckingDefaulter(true);
    void checkCustomerDefaulter(clean).then((profile) => {
      if (cancelled) return;
      setDefaulterProfile(profile);
      setIsCheckingDefaulter(false);
      if (profile?.isDefaulter) {
        setPaymentMode('upi');
      }
    });

    return () => {
      cancelled = true;
    };
  }, [customerPhone, checkCustomerDefaulter]);

  const isCodBlocked = Boolean(defaulterProfile?.isDefaulter);

  const cartItemsResolved = useMemo(() => {
    return cart
      .map((ci) => {
        const product = products.find((p) => p.id === ci.productId);
        return product ? { product, quantity: ci.quantity } : null;
      })
      .filter((x): x is { product: Product; quantity: number } => x !== null);
  }, [cart, products]);

  const resolvedPaymentStatus: PaymentStatus = useMemo(() => {
    if (paymentMode === 'cod') return 'cod_pending';
    if (upiMarkedPaid || upiRef.trim().length >= 6) return 'paid';
    if (upiInitiated) return 'upi_initiated';
    return 'pending';
  }, [paymentMode, upiMarkedPaid, upiRef, upiInitiated]);

  const payeeName = activeCafeStore.name.en || DEFAULT_UPI_PAYEE;

  const upiIntentUrl = useMemo(
    () =>
      buildUpiIntentUrl({
        upiId: DEFAULT_UPI_ID,
        payeeName,
        amount: grandTotal,
        note: `Asho Cafe - ${village.name.en}`,
      }),
    [payeeName, grandTotal, village.name.en]
  );

  const draftWhatsAppPreview = useMemo(() => {
    const draftOrder: Order = {
      id: 'ASHO-NEW',
      createdAt: 'Now',
      storeId: activeCafeStore.id,
      storeName: activeCafeStore.name,
      storePhone: activeCafeStore.phone,
      villageId: village.id,
      villageName: village.name,
      customerName: customerName.trim() || (lang === 'hi' ? 'ग्राहक' : 'Customer'),
      customerPhone: customerPhone.trim() || '98XXXXXXXX',
      landmark: landmark.trim() || (lang === 'hi' ? 'गाँव मुख्य मार्ग' : 'Village Main Road'),
      paymentMode,
      paymentStatus: resolvedPaymentStatus,
      upiRef: upiRef.trim() || undefined,
      status: 'pending',
      stageTimestamps: {},
      items: cartItemsResolved.map(({ product, quantity }) => ({
        productId: product.id,
        name: product.name,
        unit: product.unit,
        price: product.price,
        quantity,
        category: product.category,
        storeId: activeCafeStore.id,
        storeName: activeCafeStore.name,
        storePhone: activeCafeStore.phone,
      })),
      subtotal: cartSubtotal,
      deliveryFee,
      total: grandTotal,
      etaRange: village.etaRange,
      rider: null,
    };
    return formatWhatsAppOrderSummary(draftOrder, lang);
  }, [
    activeCafeStore,
    village,
    customerName,
    customerPhone,
    landmark,
    paymentMode,
    resolvedPaymentStatus,
    upiRef,
    cartItemsResolved,
    cartSubtotal,
    deliveryFee,
    grandTotal,
    lang,
  ]);

  if (cartItemsResolved.length === 0) {
    return (
      <div className="px-4 py-16 text-center">
        <div className="w-20 h-20 rounded-3xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto mb-4">
          <ShoppingBag className="w-9 h-9" />
        </div>
        <h1 className="text-lg font-extrabold text-slate-900">{t('emptyCartTitle', lang)}</h1>
        <p className="text-xs text-slate-500 mt-1.5 max-w-[260px] mx-auto leading-relaxed">
          {lang === 'hi'
            ? 'अशो कैफ़े से चाय, कॉफ़ी, मोमोज़, बर्गर या मैगी जोड़ें।'
            : 'Add fresh Chai, Coffee, Momos, Burgers or Maggi from Asho Cafe.'}
        </p>
        <Link
          to="/menu"
          className="inline-block mt-5 px-6 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold shadow-md transition"
        >
          {lang === 'hi' ? 'कैफ़े मेन्यू देखें' : 'Browse Cafe Menu'}
        </Link>
      </div>
    );
  }

  const finalizeOrder = async (dispatchViaWhatsApp: boolean) => {
    const placed = await placeCartOrder({
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      villageId: selectedVillageId,
      landmark: landmark.trim(),
      paymentMode,
      paymentStatus: resolvedPaymentStatus,
      upiRef: paymentMode === 'upi' ? upiRef.trim() || undefined : undefined,
    });

    if (dispatchViaWhatsApp) {
      const summary = formatWhatsAppOrderSummary(placed, lang);
      const waPhone = activeCafeStore.whatsapp || DEFAULT_DISPATCH_WHATSAPP;
      window.open(buildWhatsAppUrl(waPhone, summary), '_blank', 'noopener,noreferrer');
    }
  };

  const handleCheckout = async (dispatchViaWhatsApp: boolean) => {
    if (isSubmittingOrder) return;
    if (!activeCafeStore.isOpen) {
      setError(
        lang === 'hi'
          ? 'कैफ़े अभी बंद है, कृपया खुलने पर ऑर्डर करें।'
          : 'Asho Cafe is currently closed for orders.'
      );
      return;
    }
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

    // Fresh server-side Defaulter check right before order submission
    const latestProfile = await checkCustomerDefaulter(customerPhone.trim());
    if (latestProfile?.isDefaulter) {
      setDefaulterProfile(latestProfile);
      if (paymentMode === 'cod') {
        setPaymentMode('upi');
        setError(
          'COD disabled for this number due to past order issues; please pay via UPI.'
        );
        return;
      }
    }

    setError('');
    if (needsOtpForOrder(customerPhone.trim())) {
      requestTwoStepVerification({
        phone: customerPhone.trim(),
        purpose: 'order',
        onSuccess: () => {
          void finalizeOrder(dispatchViaWhatsApp);
        },
      });
      return;
    }

    void finalizeOrder(dispatchViaWhatsApp);
  };

  const handleCopyPreview = async () => {
    try {
      await navigator.clipboard.writeText(draftWhatsAppPreview);
      setCopied(true);
      showToast(lang === 'hi' ? 'WhatsApp ऑर्डर कॉपी हो गया!' : 'WhatsApp summary copied!');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('Copy failed');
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

      {/* Free Delivery Progress */}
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
              ? 'बधाई! इस ऑर्डर पर डिलीवरी FREE है 🎉'
              : 'FREE delivery unlocked on this order 🎉'
            : t('freeDeliveryHint', lang).replace('{amount}', String(amountForFreeDelivery))}
        </span>
      </div>

      {/* Cafe Cart Items */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
        <div className="bg-amber-50/70 px-3.5 py-2.5 border-b border-amber-200/70 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Coffee className="w-4 h-4 text-amber-700" />
            <div>
              <p className="text-xs font-extrabold text-slate-900">{activeCafeStore.name[lang]}</p>
              <p className="text-[10px] text-slate-500">{activeCafeStore.address[lang]}</p>
            </div>
          </div>
          <span
            className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
              activeCafeStore.isOpen
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-rose-100 text-rose-700'
            }`}
          >
            {activeCafeStore.isOpen ? 'OPEN' : 'CLOSED'}
          </span>
        </div>

        <div className="divide-y divide-slate-100">
          {cartItemsResolved.map(({ product, quantity }) => (
            <div key={product.id} className="p-3 flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-11 h-11 rounded-xl ${product.bgTint} flex items-center justify-center text-xl shrink-0 overflow-hidden`}
                >
                  {product.imageUrl ? (
                    <img
                      src={product.imageUrl}
                      alt={product.name.en}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    product.emoji
                  )}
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
          <span
            className={
              deliveryFee === 0 ? 'font-extrabold text-emerald-600' : 'font-bold text-slate-900'
            }
          >
            {deliveryFee === 0 ? t('free', lang) : `₹${deliveryFee}`}
          </span>
        </div>
        <div className="pt-2.5 mt-2 border-t border-slate-200 flex justify-between text-sm font-extrabold text-slate-900">
          <span>{t('grandTotal', lang)}</span>
          <span>₹{grandTotal}</span>
        </div>
      </div>

      {/* Delivery & Payment Form */}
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
                  OTP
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

        {/* DEFAULTER COD BLOCK WARNING */}
        {isCodBlocked && (
          <div className="rounded-2xl bg-rose-50 border-2 border-rose-300 p-3 flex items-start gap-2.5 text-rose-900">
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="text-xs">
              <p className="font-extrabold">
                COD disabled for this number due to past order issues; please pay via UPI.
              </p>
              {defaulterProfile?.defaulterReason && (
                <p className="text-[11px] text-rose-700 mt-0.5">
                  Reason: {defaulterProfile.defaulterReason}
                </p>
              )}
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            {t('villageLabel', lang)}
          </label>
          <select
            value={selectedVillageId}
            onChange={(e) => selectVillage(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-bold text-slate-800 focus:outline-none focus:border-emerald-500"
          >
            {locations.map((v) => (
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
              lang === 'hi' ? 'जैसे: मेन रोड, मंदिर के पास' : 'e.g., Near Mandir, Main Road'
            }
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-medium focus:outline-none focus:border-emerald-500"
          />
        </div>

        {/* Payment Mode (COD blocked if Defaulter) */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="block text-xs font-bold text-slate-700">
              {t('paymentMode', lang)}
            </label>
            {isCheckingDefaulter && (
              <span className="text-[10px] font-bold text-slate-400">Checking eligibility...</span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={isCodBlocked}
              onClick={() => {
                if (!isCodBlocked) setPaymentMode('cod');
              }}
              className={`p-3 rounded-xl border-2 text-left transition ${
                isCodBlocked
                  ? 'border-rose-200 bg-slate-100 opacity-50 cursor-not-allowed'
                  : paymentMode === 'cod'
                  ? 'border-emerald-600 bg-emerald-50'
                  : 'border-slate-200 bg-white'
              }`}
            >
              <span className="text-xs font-extrabold text-slate-900">
                💵 {t('codTitle', lang)}
              </span>
              <p className="text-[10px] text-slate-500 mt-0.5">
                {isCodBlocked ? 'Disabled for this number' : t('codDesc', lang)}
              </p>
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
              <span className="text-xs font-extrabold text-slate-900">
                📲 {t('upiTitle', lang)}
              </span>
              <p className="text-[10px] text-slate-500 mt-0.5">{t('upiDesc', lang)}</p>
            </button>
          </div>

          {paymentMode === 'upi' && (
            <div className="mt-2.5 rounded-2xl bg-indigo-50/70 border border-indigo-200 p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-700">
                    DYNAMIC UPI PAYMENT
                  </p>
                  <p className="text-xs font-extrabold text-slate-900 truncate">
                    {payeeName} • ₹{grandTotal}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(DEFAULT_UPI_ID);
                      setCopiedUpi(true);
                      showToast('UPI ID copied!');
                      setTimeout(() => setCopiedUpi(false), 2000);
                    } catch {
                      showToast(DEFAULT_UPI_ID);
                    }
                  }}
                  className="shrink-0 px-2.5 py-1 rounded-lg bg-white border border-indigo-200 text-[11px] font-bold text-indigo-700 inline-flex items-center gap-1"
                >
                  {copiedUpi ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  <span>{DEFAULT_UPI_ID}</span>
                </button>
              </div>

              {mobileUser ? (
                <div className="space-y-2">
                  <a
                    href={upiIntentUrl}
                    onClick={() => setUpiInitiated(true)}
                    className="w-full py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs inline-flex items-center justify-center gap-2 shadow-sm transition"
                  >
                    <Smartphone className="w-4 h-4" />
                    <span>Pay ₹{grandTotal} via UPI App (GPay / PhonePe)</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={() => setShowQrOnMobile((s) => !s)}
                    className="w-full py-1 text-[11px] font-bold text-indigo-700 inline-flex items-center justify-center gap-1 hover:underline"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>{showQrOnMobile ? 'Hide QR Code' : 'Show QR Code'}</span>
                  </button>
                </div>
              ) : null}

              {(!mobileUser || showQrOnMobile) && (
                <div className="bg-white rounded-2xl border border-indigo-100 p-3 flex flex-col items-center text-center space-y-2">
                  <QRCodeSVG value={upiIntentUrl} size={164} level="M" includeMargin />
                  <div>
                    <p className="text-xs font-extrabold text-slate-900">
                      Scan with GPay / PhonePe / Paytm to pay ₹{grandTotal}
                    </p>
                    <a
                      href={upiIntentUrl}
                      onClick={() => setUpiInitiated(true)}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 hover:underline mt-0.5"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Open UPI intent link</span>
                    </a>
                  </div>
                </div>
              )}

              <div className="bg-white rounded-xl border border-indigo-100 p-2.5 space-y-2">
                <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={upiMarkedPaid}
                    onChange={(e) => setUpiMarkedPaid(e.target.checked)}
                    className="w-4 h-4 accent-emerald-600 rounded"
                  />
                  <span>I have completed the UPI payment (Mark Paid)</span>
                </label>
                <input
                  type="text"
                  value={upiRef}
                  onChange={(e) => setUpiRef(e.target.value)}
                  placeholder="UPI Transaction / UTR Reference (Optional)"
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>
          )}
        </div>

        {/* WhatsApp Preview Toggle */}
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setShowPreview((p) => !p)}
              className="text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 hover:text-emerald-700"
            >
              <Eye className="w-3.5 h-3.5 text-emerald-600" />
              <span>{showPreview ? 'Hide WhatsApp Summary' : 'Preview WhatsApp Order Summary'}</span>
            </button>
            <button
              type="button"
              onClick={handleCopyPreview}
              className="text-[11px] font-bold text-emerald-700 inline-flex items-center gap-1 hover:underline"
            >
              {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
          {showPreview && (
            <pre className="mt-2.5 whitespace-pre-wrap font-mono text-[11px] leading-relaxed bg-white border border-slate-200 rounded-xl p-2.5 text-slate-700 max-h-48 overflow-y-auto">
              {draftWhatsAppPreview}
            </pre>
          )}
        </div>

        {error && (
          <p className="text-xs font-bold text-rose-600 bg-rose-50 border border-rose-200 px-3 py-2 rounded-xl">
            {error}
          </p>
        )}

        <div className="space-y-2 pt-1">
          <button
            type="button"
            disabled={isSubmittingOrder || !activeCafeStore.isOpen}
            onClick={() => void handleCheckout(false)}
            className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 active:scale-[0.99] text-white font-extrabold text-sm shadow-lg shadow-emerald-600/25 transition"
          >
            {isSubmittingOrder
              ? 'Placing Order...'
              : `${t('placeOrderBtn', lang)} • ₹${grandTotal}`}
          </button>

          <button
            type="button"
            disabled={isSubmittingOrder || !activeCafeStore.isOpen}
            onClick={() => void handleCheckout(true)}
            className="w-full py-3 rounded-2xl bg-[#25D366] hover:bg-[#1ebe5b] disabled:opacity-60 active:scale-[0.99] text-white font-extrabold text-xs inline-flex items-center justify-center gap-2 shadow-md transition"
          >
            <MessageCircle className="w-4 h-4" />
            <span>{t('whatsappDispatchBtn', lang)}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

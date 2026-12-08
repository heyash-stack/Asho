import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertCircle,
  Check,
  Clock,
  Copy,
  ExternalLink,
  MessageCircle,
  Minus,
  Plus,
  QrCode,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DEFAULT_DISPATCH_WHATSAPP } from '../data/locations';
import { CustomerProfile, Order, PaymentMode, PaymentStatus, Product } from '../types';
import { buildWhatsAppUrl, formatWhatsAppOrderSummary } from '../utils/whatsapp';
import {
  buildUpiIntentUrl,
  DEFAULT_UPI_ID,
  DEFAULT_UPI_PAYEE,
  isMobileDevice,
} from '../utils/upi';
import {
  isValidIndianPhone,
  sanitizePhone,
  sanitizeText,
  sanitizeUpiRef,
} from '../utils/sanitize';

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
  const [error, setError] = useState('');

  const [defaulterProfile, setDefaulterProfile] = useState<CustomerProfile | null>(null);
  const [isCheckingDefaulter, setIsCheckingDefaulter] = useState(false);

  const mobileUser = useMemo(() => isMobileDevice(), []);
  const village = getLocationById(selectedVillageId);

  const displayCafeName =
    activeCafeStore.name.en === 'Asho Town Cafe'
      ? lang === 'hi'
        ? 'चाहाचिलम कैफ़े'
        : 'ChahaChillum Cafe'
      : activeCafeStore.name[lang];

  // Check customers table by phone for defaulter status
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

  const payeeName =
    activeCafeStore.name.en === 'Asho Town Cafe'
      ? 'ChahaChillum Cafe'
      : activeCafeStore.name.en || DEFAULT_UPI_PAYEE;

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

  if (cartItemsResolved.length === 0) {
    return (
      <div className="px-4 py-20 text-center">
        <div className="w-16 h-16 rounded-2xl bg-white border border-[#E8ECF0] text-[#EA580C] flex items-center justify-center mx-auto mb-4 shadow-[0_2px_8px_rgba(0,0,0,0.04)]">
          <ShoppingBag className="w-7 h-7" />
        </div>
        <h1 className="font-heading text-[18px] font-bold text-[#111827]">
          {lang === 'hi' ? 'आपका कार्ट खाली है' : 'Your cart is empty'}
        </h1>
        <p className="text-[13px] text-[#6B7280] mt-1.5 max-w-[260px] mx-auto">
          {lang === 'hi'
            ? 'चाहाचिलम कैफ़े से चाय, कॉफ़ी, मोमोज़ या बर्गर जोड़ें।'
            : 'Add freshly prepared chai, momos, burgers or snacks from ChahaChillum Cafe.'}
        </p>
        <Link
          to="/menu"
          className="inline-block mt-5 px-6 py-3 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-[13px] font-semibold transition"
        >
          {lang === 'hi' ? 'कैफ़े मेन्यू देखें' : 'Browse Cafe Menu'}
        </Link>
      </div>
    );
  }

  const finalizeOrder = async (dispatchViaWhatsApp: boolean) => {
    try {
      const placed: Order = await placeCartOrder({
        customerName: sanitizeText(customerName, 80),
        customerPhone: sanitizePhone(customerPhone),
        villageId: selectedVillageId,
        landmark: sanitizeText(landmark, 160),
        paymentMode,
        paymentStatus: resolvedPaymentStatus,
        upiRef: paymentMode === 'upi' ? sanitizeUpiRef(upiRef) || undefined : undefined,
      });

      if (dispatchViaWhatsApp) {
        const summary = formatWhatsAppOrderSummary(placed, lang);
        const waPhone = activeCafeStore.whatsapp || DEFAULT_DISPATCH_WHATSAPP;
        window.open(buildWhatsAppUrl(waPhone, summary), '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to place order. Please check your details.';
      setError(msg);
      if (msg.toLowerCase().includes('cod')) {
        setPaymentMode('upi');
      }
    }
  };

  const handleCheckout = async (dispatchViaWhatsApp: boolean) => {
    if (isSubmittingOrder) return;
    if (!activeCafeStore.isOpen) {
      setError(
        lang === 'hi'
          ? 'कैफ़े अभी बंद है, कृपया खुलने पर ऑर्डर करें।'
          : 'ChahaChillum Cafe is currently closed for new orders.'
      );
      return;
    }
    const cleanName = sanitizeText(customerName, 80);
    const cleanPhone = sanitizePhone(customerPhone);
    const cleanLandmark = sanitizeText(landmark, 160);

    if (!cleanName) {
      setError(lang === 'hi' ? 'कृपया अपना नाम लिखें।' : 'Please enter your name.');
      return;
    }
    if (!isValidIndianPhone(cleanPhone)) {
      setError(
        lang === 'hi'
          ? 'कृपया सही 10 अंकों का मोबाइल नंबर डालें।'
          : 'Please enter a valid 10-digit mobile number.'
      );
      return;
    }
    if (!cleanLandmark) {
      setError(
        lang === 'hi'
          ? 'कृपया मकान / गली या नज़दीकी पहचान लिखें।'
          : 'Please enter your house / landmark address.'
      );
      return;
    }

    const latestProfile = await checkCustomerDefaulter(cleanPhone);
    if (latestProfile?.isDefaulter) {
      setDefaulterProfile(latestProfile);
      if (paymentMode === 'cod') {
        setPaymentMode('upi');
        setError('COD disabled for this number due to past order issues; please pay via UPI.');
        return;
      }
    }

    setError('');
    if (needsOtpForOrder(cleanPhone)) {
      requestTwoStepVerification({
        phone: cleanPhone,
        purpose: 'order',
        onSuccess: () => {
          void finalizeOrder(dispatchViaWhatsApp);
        },
      });
      return;
    }

    void finalizeOrder(dispatchViaWhatsApp);
  };

  return (
    <div className="px-4 pt-4 pb-28 space-y-4">
      {/* Header Row */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-heading text-[18px] font-bold text-[#111827]">
            {lang === 'hi' ? 'चेकआउट' : 'Checkout'}
          </h1>
          <p className="text-[12px] text-[#6B7280]">{displayCafeName}</p>
        </div>
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#15803D] bg-[#F0FDF4] border border-green-200 px-2.5 py-1 rounded-full">
          <Clock className="w-3 h-3" />
          {village.etaRange}
        </span>
      </div>

      {/* Single Clean White Card: Items + Bill Summary */}
      <section className="card-surface rounded-2xl overflow-hidden">
        {/* Free delivery micro-strip */}
        {amountForFreeDelivery > 0 ? (
          <div className="px-4 py-2 bg-[#FFF7ED] border-b border-orange-100 text-[11px] font-medium text-[#9A3412]">
            {lang === 'hi'
              ? `₹${amountForFreeDelivery} का और सामान जोड़ें — डिलीवरी फ्री`
              : `Add ₹${amountForFreeDelivery} more to unlock FREE delivery`}
          </div>
        ) : (
          <div className="px-4 py-2 bg-[#F0FDF4] border-b border-green-100 text-[11px] font-semibold text-[#15803D]">
            {lang === 'hi' ? 'फ्री डिलीवरी लागू हो गई है' : 'Free delivery applied to this order'}
          </div>
        )}

        {/* Itemized List */}
        <div className="divide-y divide-[#E8ECF0]">
          {cartItemsResolved.map(({ product, quantity }) => (
            <div key={product.id} className="px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <span className="w-3.5 h-3.5 mt-0.5 rounded-[3px] border border-[#15803D] flex items-center justify-center shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#15803D]" />
                </span>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-[#111827] truncate">
                    {product.name[lang]}
                  </p>
                  <p className="text-[11px] text-[#6B7280] tabular-nums">₹{product.price}</p>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <div className="inline-flex items-center bg-[#F0FDF4] border border-[#15803D]/30 text-[#15803D] rounded-lg">
                  <button
                    type="button"
                    onClick={() => decrementCart(product.id)}
                    aria-label="Decrease"
                    className="px-2 py-1 hover:bg-[#15803D]/10"
                  >
                    <Minus className="w-3 h-3 stroke-[2.5]" />
                  </button>
                  <span className="px-1.5 text-[12px] font-bold tabular-nums">{quantity}</span>
                  <button
                    type="button"
                    onClick={() => addToCart(product.id)}
                    aria-label="Increase"
                    className="px-2 py-1 hover:bg-[#15803D]/10"
                  >
                    <Plus className="w-3 h-3 stroke-[2.5]" />
                  </button>
                </div>
                <span className="text-[13px] font-semibold text-[#111827] w-12 text-right tabular-nums">
                  ₹{product.price * quantity}
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Clean Bill Summary inside the same white card */}
        <div className="px-4 py-3.5 bg-[#FAFBFD] border-t border-[#E8ECF0] space-y-2 text-[13px] tabular-nums">
          <div className="flex justify-between text-[#6B7280]">
            <span>{lang === 'hi' ? 'सामान का कुल दाम' : 'Item Total'}</span>
            <span className="font-medium text-[#111827]">₹{cartSubtotal}</span>
          </div>
          <div className="flex justify-between text-[#6B7280]">
            <span>
              {lang === 'hi' ? 'डिलीवरी शुल्क' : 'Delivery Fee'} ({village.name[lang]})
            </span>
            <span
              className={
                deliveryFee === 0 ? 'font-semibold text-[#15803D]' : 'font-medium text-[#111827]'
              }
            >
              {deliveryFee === 0 ? (lang === 'hi' ? 'फ्री' : 'FREE') : `₹${deliveryFee}`}
            </span>
          </div>
          <div className="pt-2.5 border-t border-[#E8ECF0] flex justify-between text-[15px] font-bold text-[#111827]">
            <span>{lang === 'hi' ? 'कुल देय राशि' : 'To Pay'}</span>
            <span>₹{grandTotal}</span>
          </div>
        </div>
      </section>

      {/* Delivery Details Card */}
      <section className="card-surface rounded-2xl p-4 space-y-3.5">
        <h2 className="font-heading text-[15px] font-bold text-[#111827]">
          {lang === 'hi' ? 'डिलीवरी विवरण' : 'Delivery Details'}
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[12px] font-medium text-[#6B7280] mb-1">
              {lang === 'hi' ? 'आपका नाम' : 'Full Name'}
            </label>
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder={lang === 'hi' ? 'सुनील शर्मा' : 'Sunil Sharma'}
              className="w-full rounded-xl border border-[#E8ECF0] bg-white px-3 py-2.5 text-[13px] text-[#111827] focus:outline-none focus:border-[#EA580C]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-[12px] font-medium text-[#6B7280]">
                {lang === 'hi' ? 'मोबाइल नंबर' : 'Phone Number'}
              </label>
              {isPhoneVerified(customerPhone) && (
                <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#15803D]">
                  <ShieldCheck className="w-3 h-3" />
                  Verified
                </span>
              )}
            </div>
            <input
              type="tel"
              maxLength={10}
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value.replace(/\D/g, ''))}
              placeholder="10-digit number"
              className="w-full rounded-xl border border-[#E8ECF0] bg-white px-3 py-2.5 text-[13px] text-[#111827] tabular-nums focus:outline-none focus:border-[#EA580C]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[12px] font-medium text-[#6B7280] mb-1">
              {lang === 'hi' ? 'गाँव / क्षेत्र' : 'Village / Area'}
            </label>
            <select
              value={selectedVillageId}
              onChange={(e) => selectVillage(e.target.value)}
              className="w-full rounded-xl border border-[#E8ECF0] bg-white px-3 py-2.5 text-[13px] font-medium text-[#111827] focus:outline-none focus:border-[#EA580C]"
            >
              {locations.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name[lang]} ({v.etaRange})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#6B7280] mb-1">
              {lang === 'hi' ? 'घर / नज़दीकी पहचान' : 'Landmark / Address'}
            </label>
            <input
              type="text"
              value={landmark}
              onChange={(e) => setLandmark(e.target.value)}
              placeholder={lang === 'hi' ? 'मेन रोड, मंदिर के पास' : 'Near Mandir, Main Road'}
              className="w-full rounded-xl border border-[#E8ECF0] bg-white px-3 py-2.5 text-[13px] text-[#111827] focus:outline-none focus:border-[#EA580C]"
            />
          </div>
        </div>
      </section>

      {/* Payment Method Radio Cards */}
      <section className="card-surface rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-heading text-[15px] font-bold text-[#111827]">
            {lang === 'hi' ? 'भुगतान का तरीका' : 'Payment Method'}
          </h2>
          {isCheckingDefaulter && (
            <span className="text-[11px] text-[#6B7280]">Checking eligibility...</span>
          )}
        </div>

        {/* Calm, clear Defaulter COD Block Alert */}
        {isCodBlocked && (
          <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 flex items-start gap-2.5 text-[#991B1B]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#DC2626]" />
            <p className="text-[12px] leading-relaxed font-medium">
              COD disabled for this number due to past order issues; please pay via UPI.
            </p>
          </div>
        )}

        <div className="space-y-2.5">
          {/* COD Radio Card */}
          <button
            type="button"
            disabled={isCodBlocked}
            onClick={() => {
              if (!isCodBlocked) setPaymentMode('cod');
            }}
            className={`w-full p-3.5 rounded-xl border text-left flex items-center justify-between gap-3 transition ${
              isCodBlocked
                ? 'border-[#E8ECF0] bg-[#F5F7FA] opacity-55 cursor-not-allowed'
                : paymentMode === 'cod'
                ? 'border-[#15803D] bg-[#F0FDF4]/60'
                : 'border-[#E8ECF0] bg-white hover:border-slate-300'
            }`}
          >
            <div className="flex items-center gap-3">
              <span
                className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                  paymentMode === 'cod' && !isCodBlocked
                    ? 'border-[#15803D]'
                    : 'border-slate-300'
                }`}
              >
                {paymentMode === 'cod' && !isCodBlocked && (
                  <span className="w-2 h-2 rounded-full bg-[#15803D]" />
                )}
              </span>
              <div>
                <p className="text-[13px] font-semibold text-[#111827]">
                  {lang === 'hi' ? 'कैश ऑन डिलीवरी (COD)' : 'Cash on Delivery (COD)'}
                </p>
                <p className="text-[11px] text-[#6B7280]">
                  {isCodBlocked
                    ? 'Unavailable for this phone number'
                    : lang === 'hi'
                    ? 'सामान मिलने पर नकद दें'
                    : 'Pay cash at your doorstep'}
                </p>
              </div>
            </div>
            <span className="text-[12px] font-semibold text-[#6B7280] tabular-nums">
              ₹{grandTotal}
            </span>
          </button>

          {/* UPI / QR Radio Card */}
          <button
            type="button"
            onClick={() => setPaymentMode('upi')}
            className={`w-full p-3.5 rounded-xl border text-left flex items-center justify-between gap-3 transition ${
              paymentMode === 'upi'
                ? 'border-[#15803D] bg-[#F0FDF4]/60'
                : 'border-[#E8ECF0] bg-white hover:border-slate-300'
            }`}
          >
            <div className="flex items-center gap-3">
              <span
                className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                  paymentMode === 'upi' ? 'border-[#15803D]' : 'border-slate-300'
                }`}
              >
                {paymentMode === 'upi' && <span className="w-2 h-2 rounded-full bg-[#15803D]" />}
              </span>
              <div>
                <p className="text-[13px] font-semibold text-[#111827]">
                  {lang === 'hi' ? 'UPI / QR भुगतान' : 'UPI / QR'}
                </p>
                <p className="text-[11px] text-[#6B7280]">
                  {lang === 'hi' ? 'GPay, PhonePe या Paytm से भुगतान' : 'Pay instantly via GPay, PhonePe, Paytm'}
                </p>
              </div>
            </div>
            <span className="text-[11px] font-semibold text-[#15803D] bg-[#F0FDF4] px-2 py-0.5 rounded-md">
              Instant
            </span>
          </button>
        </div>

        {/* Clean UPI Drawer */}
        {paymentMode === 'upi' && (
          <div className="mt-2 rounded-xl bg-[#F5F7FA] border border-[#E8ECF0] p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2 text-[12px]">
              <span className="font-medium text-[#6B7280] truncate">{payeeName}</span>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(DEFAULT_UPI_ID);
                    setCopiedUpi(true);
                    showToast('UPI ID copied');
                    setTimeout(() => setCopiedUpi(false), 2000);
                  } catch {
                    showToast(DEFAULT_UPI_ID);
                  }
                }}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-[#E8ECF0] font-semibold text-[#111827]"
              >
                {copiedUpi ? (
                  <Check className="w-3 h-3 text-[#15803D]" />
                ) : (
                  <Copy className="w-3 h-3 text-[#6B7280]" />
                )}
                <span>{DEFAULT_UPI_ID}</span>
              </button>
            </div>

            {mobileUser && (
              <div className="space-y-2">
                <a
                  href={upiIntentUrl}
                  onClick={() => setUpiInitiated(true)}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#111827] hover:bg-slate-800 text-white text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition"
                >
                  <Smartphone className="w-4 h-4" />
                  <span>Pay ₹{grandTotal} via UPI App</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => setShowQrOnMobile((s) => !s)}
                  className="w-full py-1 text-[11px] font-medium text-[#6B7280] hover:text-[#111827] inline-flex items-center justify-center gap-1"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>{showQrOnMobile ? 'Hide QR Code' : 'Show QR Code'}</span>
                </button>
              </div>
            )}

            {(!mobileUser || showQrOnMobile) && (
              <div className="bg-white rounded-xl border border-[#E8ECF0] p-3 flex flex-col items-center text-center space-y-2">
                <QRCodeSVG value={upiIntentUrl} size={156} level="M" includeMargin />
                <p className="text-[12px] font-semibold text-[#111827]">
                  Scan to pay ₹{grandTotal} via any UPI app
                </p>
              </div>
            )}

            <div className="bg-white rounded-xl border border-[#E8ECF0] p-3 space-y-2">
              <label className="flex items-center gap-2 text-[12px] font-medium text-[#111827] cursor-pointer">
                <input
                  type="checkbox"
                  checked={upiMarkedPaid}
                  onChange={(e) => setUpiMarkedPaid(e.target.checked)}
                  className="w-4 h-4 accent-[#15803D] rounded"
                />
                <span>I have completed the UPI payment</span>
              </label>
              <input
                type="text"
                value={upiRef}
                onChange={(e) => setUpiRef(e.target.value)}
                placeholder="UPI Ref / UTR number (optional)"
                className="w-full rounded-lg border border-[#E8ECF0] px-2.5 py-1.5 text-[12px] focus:outline-none focus:border-[#EA580C]"
              />
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 text-[12px] font-medium text-[#991B1B]">
            {error}
          </div>
        )}

        {/* Primary & Secondary CTAs */}
        <div className="space-y-2 pt-1">
          <button
            type="button"
            disabled={isSubmittingOrder || !activeCafeStore.isOpen}
            onClick={() => void handleCheckout(false)}
            className="w-full py-3.5 rounded-xl bg-[#15803D] hover:bg-[#166534] disabled:opacity-55 text-white font-semibold text-[14px] tabular-nums transition"
          >
            {isSubmittingOrder
              ? lang === 'hi'
                ? 'ऑर्डर भेजा जा रहा है...'
                : 'Placing Order...'
              : `${lang === 'hi' ? 'ऑर्डर कन्फर्म करें' : 'Place Order'} • ₹${grandTotal}`}
          </button>

          <button
            type="button"
            disabled={isSubmittingOrder || !activeCafeStore.isOpen}
            onClick={() => void handleCheckout(true)}
            className="w-full py-2.5 rounded-xl bg-white hover:bg-[#F5F7FA] border border-[#E8ECF0] disabled:opacity-55 text-[#111827] font-semibold text-[12px] inline-flex items-center justify-center gap-2 transition"
          >
            <MessageCircle className="w-4 h-4 text-[#15803D]" />
            <span>
              {lang === 'hi' ? 'ऑर्डर करें व WhatsApp पर भेजें' : 'Place Order & Share on WhatsApp'}
            </span>
          </button>
        </div>
      </section>
    </div>
  );
};

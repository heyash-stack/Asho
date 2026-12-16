import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertCircle,
  Bookmark,
  CalendarClock,
  Camera,
  Check,
  Clock,
  Copy,
  Crosshair,
  ExternalLink,
  Loader2,
  MapPin,
  MessageCircle,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Star,
  Tag,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DEFAULT_DISPATCH_WHATSAPP } from '../data/locations';
import { uploadPaymentProof } from '../lib/supabaseService';
import {
  CustomerProfile,
  Order,
  PaymentMode,
  PaymentStatus,
  Product,
  PromoValidationResult,
  UserAddress,
} from '../types';
import { buildWhatsAppUrl, formatWhatsAppOrderSummary } from '../utils/whatsapp';
import {
  buildUpiAppDeepLinks,
  DEFAULT_UPI_ID,
} from '../utils/upi';
import { findNearestVillage } from '../utils/distance';
import { buildGoogleMapsUrl } from '../config/cafeLocation';
import {
  buildValidatedScheduleIso,
  CAFE_OPERATING_HOURS_LABEL,
  formatScheduledFor,
  getAvailableTimeSlotsForDate,
  getDefaultScheduleSelection,
  getScheduleDateBounds,
} from '../utils/schedule';
import {
  isValidIndianPhone,
  sanitizePhone,
  sanitizeText,
  sanitizeUpiRef,
  validateMenuImageFile,
} from '../utils/sanitize';

export const CartCheckoutScreen: React.FC = () => {
  const {
    lang,
    locations,
    activeCafeStore,
    products,
    appSettings,
    authUser,
    userProfile,
    checkCustomerDefaulter,
    selectedVillageId,
    hasChosenVillage,
    selectVillage,
    customerGpsCoords,
    setCustomerGpsCoords,
    computeDeliveryQuote,
    cart,
    addToCart,
    decrementCart,
    cartSubtotal,
    savedCustomer,
    userAddresses,
    isLoadingAddresses,
    saveUserAddress,
    setDefaultUserAddress,
    deleteUserAddress,
    validatePromoCode,
    placeCartOrder,
    isSubmittingOrder,
    showToast,
    isPhoneVerified,
    openAccountVerification,
  } = useApp();

  const [customerName, setCustomerName] = useState(savedCustomer.name);
  const [customerPhone, setCustomerPhone] = useState(savedCustomer.phone);
  const [checkoutVillageId, setCheckoutVillageId] = useState<string>(
    hasChosenVillage ? selectedVillageId : ''
  );
  const [landmark, setLandmark] = useState(savedCustomer.landmark);
  const [instructions, setInstructions] = useState('');
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
  const [saveForFuture, setSaveForFuture] = useState<boolean>(false);
  const [makeDefaultAddress, setMakeDefaultAddress] = useState<boolean>(false);
  const [isSavingAddress, setIsSavingAddress] = useState<boolean>(false);
  const [deletingAddressId, setDeletingAddressId] = useState<string | null>(null);
  const [addressActionError, setAddressActionError] = useState<string>('');
  const hasAutoAppliedAddressRef = useRef(false);

  // COD is disabled by default; default payment mode is strictly UPI
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('upi');
  const [upiInitiated, setUpiInitiated] = useState(false);
  const [upiMarkedPaid, setUpiMarkedPaid] = useState(false);
  const [upiRef, setUpiRef] = useState('');
  const proofInputRef = useRef<HTMLInputElement>(null);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreview, setProofPreview] = useState('');
  const [proofError, setProofError] = useState('');
  const [isUploadingProof, setIsUploadingProof] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [error, setError] = useState('');

  // Promo Code State (validated live against Supabase `public.promo_codes`)
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<PromoValidationResult | null>(null);
  const [promoError, setPromoError] = useState('');
  const [isApplyingPromo, setIsApplyingPromo] = useState(false);

  // Asho Wallet Redemption State
  const [useWallet, setUseWallet] = useState(false);

  // Delivery Timing: "Deliver Now" vs "Schedule for Later" (restricted to cafe operating hours)
  const [deliveryTiming, setDeliveryTiming] = useState<'now' | 'later'>('now');
  const [scheduleDate, setScheduleDate] = useState<string>(() => getDefaultScheduleSelection().date);
  const [scheduleTime, setScheduleTime] = useState<string>(() => getDefaultScheduleSelection().time);

  const [isLocatingGps, setIsLocatingGps] = useState(false);
  const [gpsStatusMsg, setGpsStatusMsg] = useState('');
  const [gpsErrorMsg, setGpsErrorMsg] = useState('');
  const [gpsAccuracyMeters, setGpsAccuracyMeters] = useState<number | null>(null);

  const [checkedProfile, setCheckedProfile] = useState<CustomerProfile | null>(null);
  const [isCheckingEligibility, setIsCheckingEligibility] = useState(false);

  // Sync checkout village if user selects one via TopBar modal
  useEffect(() => {
    if (hasChosenVillage && selectedVillageId && !selectedAddressId) {
      setCheckoutVillageId(selectedVillageId);
    }
  }, [hasChosenVillage, selectedVillageId, selectedAddressId]);

  const applySavedAddress = useCallback(
    (addr: UserAddress) => {
      setSelectedAddressId(addr.id);
      setAddressActionError('');

      const normTarget = addr.villageName.trim().toLowerCase();
      const matchedVillage = locations.find(
        (v) =>
          v.id.toLowerCase() === normTarget ||
          v.name.en.trim().toLowerCase() === normTarget ||
          v.name.hi.trim().toLowerCase() === normTarget
      );
      if (matchedVillage) {
        setCheckoutVillageId(matchedVillage.id);
      }

      setLandmark(addr.landmark);
      setInstructions(addr.instructions ?? '');

      if (addr.lat != null && addr.lng != null) {
        setCustomerGpsCoords({ lat: addr.lat, lng: addr.lng });
        setGpsAccuracyMeters(null);
        setGpsErrorMsg('');
        setGpsStatusMsg(
          `Saved GPS pin (${addr.lat.toFixed(5)}, ${addr.lng.toFixed(5)})`
        );
      }

      setSaveForFuture(false);
      setMakeDefaultAddress(false);
    },
    [locations, setCustomerGpsCoords]
  );

  // Auto-select default saved address once on load for signed-in returning customers
  useEffect(() => {
    if (!authUser?.id) {
      hasAutoAppliedAddressRef.current = false;
      setSelectedAddressId(null);
      return;
    }
    if (isLoadingAddresses || hasAutoAppliedAddressRef.current) return;
    if (userAddresses.length === 0) return;

    const preferred = userAddresses.find((a) => a.isDefault) ?? userAddresses[0];
    if (preferred) {
      hasAutoAppliedAddressRef.current = true;
      applySavedAddress(preferred);
    }
  }, [authUser?.id, isLoadingAddresses, userAddresses, applySavedAddress]);

  const selectedVillageObj = useMemo(
    () => (checkoutVillageId ? locations.find((v) => v.id === checkoutVillageId) ?? null : null),
    [checkoutVillageId, locations]
  );

  const displayCafeName =
    activeCafeStore.name.en === 'Asho Town Cafe'
      ? lang === 'hi'
        ? 'चाहाचिलम कैफ़े'
        : 'ChahaChillum Cafe'
      : activeCafeStore.name[lang];

  // Check server-side COD eligibility, per-user free delivery & defaulter status
  useEffect(() => {
    const clean = sanitizePhone(customerPhone);
    if (clean.length !== 10) {
      setCheckedProfile(null);
      return;
    }

    let cancelled = false;
    setIsCheckingEligibility(true);
    void checkCustomerDefaulter(clean).then((profile) => {
      if (cancelled) return;
      setCheckedProfile(profile);
      setIsCheckingEligibility(false);
    });

    return () => {
      cancelled = true;
    };
  }, [customerPhone, authUser?.id, checkCustomerDefaulter]);

  const isDefaulter = Boolean(checkedProfile?.isDefaulter);

  // COD is shown ONLY if logged-in user has `cod_enabled = true` (set by Admin) and is not a defaulter
  const isCodEnabledForUser = Boolean(
    authUser &&
      !isDefaulter &&
      (Boolean(userProfile?.codEnabled) || Boolean(checkedProfile?.codEnabled))
  );

  // Force back to UPI if COD is not allowed
  useEffect(() => {
    if (!isCodEnabledForUser && paymentMode === 'cod') {
      setPaymentMode('upi');
    }
  }, [isCodEnabledForUser, paymentMode]);

  const cartItemsResolved = useMemo(() => {
    return cart
      .map((ci) => {
        const product = products.find((p) => p.id === ci.productId);
        return product ? { product, quantity: ci.quantity } : null;
      })
      .filter((x): x is { product: Product; quantity: number } => x !== null);
  }, [cart, products]);

  // Distance-Based Delivery Quote (₹10/km via Haversine from ChahaChillum Cafe to shared Live GPS)
  const deliveryQuote = useMemo(() => {
    if (!customerGpsCoords) return null;
    return computeDeliveryQuote(
      checkoutVillageId || null,
      customerGpsCoords,
      Boolean(checkedProfile?.freeDeliveryEnabled)
    );
  }, [
    checkoutVillageId,
    customerGpsCoords,
    computeDeliveryQuote,
    checkedProfile?.freeDeliveryEnabled,
  ]);

  const calculatedDeliveryFee = deliveryQuote ? deliveryQuote.deliveryFee : null;
  const promoDiscount = appliedPromo?.valid ? appliedPromo.discountAmount : 0;
  const availableWalletBalance = authUser ? Math.max(0, Math.floor(userProfile?.walletBalance ?? 0)) : 0;
  const payableBeforeWallet = Math.max(
    0,
    (calculatedDeliveryFee !== null ? cartSubtotal + calculatedDeliveryFee : cartSubtotal) -
      promoDiscount
  );
  const walletDeduction =
    useWallet && availableWalletBalance > 0
      ? Math.min(availableWalletBalance, payableBeforeWallet)
      : 0;
  const checkoutGrandTotal = Math.max(0, payableBeforeWallet - walletDeduction);

  // Re-validate applied promo code whenever subtotal, delivery fee, or phone changes
  useEffect(() => {
    if (!appliedPromo?.valid || !appliedPromo.code) return;
    let cancelled = false;
    void validatePromoCode({
      code: appliedPromo.code,
      subtotal: cartSubtotal,
      deliveryFee: calculatedDeliveryFee ?? 0,
      customerPhone,
    }).then((res) => {
      if (cancelled) return;
      if (res.valid) {
        setAppliedPromo(res);
        setPromoError('');
      } else {
        setAppliedPromo(null);
        setPromoError(res.message);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [cartSubtotal, calculatedDeliveryFee, customerPhone, appliedPromo?.code, appliedPromo?.valid, validatePromoCode]);

  const handleApplyPromoCode = async () => {
    const clean = promoInput.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (clean.length < 2) {
      setPromoError(
        lang === 'hi' ? 'कृपया सही प्रोमो कोड दर्ज करें।' : 'Please enter a valid promo code.'
      );
      return;
    }
    setPromoError('');
    setIsApplyingPromo(true);
    try {
      const res = await validatePromoCode({
        code: clean,
        subtotal: cartSubtotal,
        deliveryFee: calculatedDeliveryFee ?? 0,
        customerPhone,
      });
      if (!res.valid) {
        setAppliedPromo(null);
        setPromoError(res.message);
        return;
      }
      setAppliedPromo(res);
      setPromoInput(res.code || clean);
      showToast(res.message);
    } finally {
      setIsApplyingPromo(false);
    }
  };

  // Strict mandatory delivery fields validation (including required Share Live Location)
  const cleanName = sanitizeText(customerName, 80);
  const cleanPhone = sanitizePhone(customerPhone);
  const cleanLandmark = sanitizeText(landmark, 160);
  const cleanInstructions = sanitizeText(instructions, 200);

  const scheduleDateBounds = useMemo(() => getScheduleDateBounds(), []);
  const availableScheduleSlots = useMemo(
    () => getAvailableTimeSlotsForDate(scheduleDate),
    [scheduleDate]
  );

  // Keep selected time slot valid when date changes
  useEffect(() => {
    if (deliveryTiming !== 'later') return;
    if (availableScheduleSlots.length === 0) return;
    if (!availableScheduleSlots.some((s) => s.value === scheduleTime)) {
      setScheduleTime(availableScheduleSlots[0].value);
    }
  }, [deliveryTiming, availableScheduleSlots, scheduleTime]);

  const validatedSchedule = useMemo(() => {
    if (deliveryTiming !== 'later') return { iso: null as string | null, error: undefined };
    if (availableScheduleSlots.length === 0) {
      return {
        iso: null,
        error: `Cafe operating hours (${CAFE_OPERATING_HOURS_LABEL}) have ended for today. Pick tomorrow's date.`,
      };
    }
    return buildValidatedScheduleIso(scheduleDate, scheduleTime);
  }, [deliveryTiming, availableScheduleSlots.length, scheduleDate, scheduleTime]);

  const missingDeliveryFields = useMemo(() => {
    const missing: string[] = [];
    if (cleanName.length < 2) missing.push(lang === 'hi' ? 'पूरा नाम' : 'Full Name');
    if (!isValidIndianPhone(cleanPhone)) missing.push(lang === 'hi' ? '10-अंकीय मोबाइल नंबर' : '10-digit Phone');
    if (!checkoutVillageId) missing.push(lang === 'hi' ? 'गाँव / क्षेत्र' : 'Village / Area');
    if (cleanLandmark.length < 3) missing.push(lang === 'hi' ? 'पता / लैंडमार्क' : 'Address / Landmark');
    if (!customerGpsCoords) missing.push(lang === 'hi' ? 'लाइव लोकेशन (GPS)' : 'Share Live Location');
    if (deliveryTiming === 'later' && !validatedSchedule.iso) {
      missing.push(lang === 'hi' ? 'शेड्यूल समय' : 'Valid Schedule Time');
    }
    return missing;
  }, [
    cleanName,
    cleanPhone,
    checkoutVillageId,
    cleanLandmark,
    customerGpsCoords,
    deliveryTiming,
    validatedSchedule.iso,
    lang,
  ]);

  const isDeliveryDetailsComplete = missingDeliveryFields.length === 0;

  const resolvedPaymentStatus: PaymentStatus = useMemo(() => {
    if (paymentMode === 'cod') return 'cod_pending';
    if (upiMarkedPaid || upiRef.trim().length >= 6 || upiInitiated) return 'upi_initiated';
    return 'pending';
  }, [paymentMode, upiMarkedPaid, upiRef, upiInitiated]);

  const upiLinks = useMemo(
    () =>
      buildUpiAppDeepLinks({
        upiId: DEFAULT_UPI_ID,
        payeeName: 'Asho',
        amount: checkoutGrandTotal,
        note: selectedVillageObj
          ? `Asho Cafe - ${selectedVillageObj.name.en}`
          : 'Asho Cafe Order',
      }),
    [checkoutGrandTotal, selectedVillageObj]
  );

  const handleDetectGpsLocation = () => {
    setGpsErrorMsg('');
    setGpsStatusMsg('');

    if (typeof window !== 'undefined' && !window.isSecureContext) {
      setGpsErrorMsg(
        'Live GPS requires HTTPS (or localhost). Open the app over HTTPS, or select your village from the dropdown.'
      );
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsErrorMsg('GPS is not supported on this device/browser. Please select your village.');
      return;
    }

    setIsLocatingGps(true);

    const onSuccess = (pos: GeolocationPosition) => {
      const coords = {
        lat: Number(pos.coords.latitude.toFixed(6)),
        lng: Number(pos.coords.longitude.toFixed(6)),
      };
      setCustomerGpsCoords(coords);
      setGpsAccuracyMeters(
        Number.isFinite(pos.coords.accuracy) ? Math.round(pos.coords.accuracy) : null
      );

      if (!checkoutVillageId) {
        const nearest = findNearestVillage(coords, locations);
        if (nearest) {
          setCheckoutVillageId(nearest.id);
          selectVillage(nearest.id);
        }
      }

      setGpsErrorMsg('');
      setGpsStatusMsg(
        `GPS locked at ${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}` +
          (Number.isFinite(pos.coords.accuracy) ? ` (±${Math.round(pos.coords.accuracy)}m)` : '')
      );
      setIsLocatingGps(false);
    };

    const handleFinalError = (err: GeolocationPositionError) => {
      let msg = 'Unable to read GPS location right now. Please select your village from the dropdown.';
      if (err.code === 1) {
        if (err.message?.toLowerCase().includes('permissions policy')) {
          msg = 'Location access was blocked by site permissions policy. Please refresh after deploying the latest build.';
        } else {
          msg =
            'Location permission denied. Please allow Location access in your browser/phone settings and tap Retry.';
        }
      } else if (err.code === 2) {
        msg =
          'GPS signal unavailable. Turn ON device Location / GPS (or Wi-Fi) and tap Retry, or select your village.';
      } else if (err.code === 3) {
        msg =
          'GPS timed out indoors. Move near a window or turn on Wi-Fi/Location and tap Retry.';
      }
      setGpsErrorMsg(msg);
      setIsLocatingGps(false);
    };

    // Stage 1: Try high-accuracy satellite GPS first; auto-fallback to faster network/Wi-Fi location if indoors/timed out
    navigator.geolocation.getCurrentPosition(
      onSuccess,
      (firstErr) => {
        if (firstErr.code === 1) {
          handleFinalError(firstErr);
          return;
        }
        navigator.geolocation.getCurrentPosition(onSuccess, handleFinalError, {
          enableHighAccuracy: false,
          timeout: 15000,
          maximumAge: 300000,
        });
      },
      {
        enableHighAccuracy: true,
        timeout: 8000,
        maximumAge: 30000,
      }
    );
  };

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

  const handleProofPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const check = validateMenuImageFile(file);
    if (!check.valid) {
      setProofError(check.error || 'Only JPG, PNG, or WEBP screenshots up to 2 MB are allowed.');
      setProofFile(null);
      e.target.value = '';
      return;
    }
    setProofError('');
    setProofFile(file);
    setUpiMarkedPaid(true);
    const reader = new FileReader();
    reader.onload = () => setProofPreview(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const finalizeOrder = async (dispatchViaWhatsApp: boolean) => {
    try {
      let uploadedProofUrl: string | undefined;
      if (paymentMode === 'upi' && proofFile) {
        setIsUploadingProof(true);
        try {
          const uploaded = await uploadPaymentProof(proofFile);
          if (!uploaded.publicUrl) {
            setError(
              uploaded.errorMessage ||
                'Payment screenshot upload failed. You can enter the UPI Ref/UTR or retry.'
            );
            return;
          }
          uploadedProofUrl = uploaded.publicUrl;
        } finally {
          setIsUploadingProof(false);
        }
      }

      if (authUser && !selectedAddressId && saveForFuture && selectedVillageObj && cleanLandmark.length >= 3) {
        await saveUserAddress({
          villageName: selectedVillageObj.name.en,
          landmark: cleanLandmark,
          instructions: cleanInstructions || undefined,
          lat: customerGpsCoords?.lat ?? null,
          lng: customerGpsCoords?.lng ?? null,
          isDefault: makeDefaultAddress || userAddresses.length === 0,
        });
      }

      const combinedLandmark = sanitizeText(
        cleanInstructions ? `${cleanLandmark} (${cleanInstructions})` : cleanLandmark,
        160
      );

      const placed: Order = await placeCartOrder({
        customerName: cleanName,
        customerPhone: cleanPhone,
        villageId: checkoutVillageId,
        landmark: combinedLandmark,
        paymentMode: isCodEnabledForUser ? paymentMode : 'upi',
        paymentStatus: resolvedPaymentStatus,
        upiRef: paymentMode === 'upi' ? sanitizeUpiRef(upiRef) || undefined : undefined,
        paymentProofUrl: uploadedProofUrl,
        customerLat: customerGpsCoords?.lat ?? null,
        customerLng: customerGpsCoords?.lng ?? null,
        distanceKm: deliveryQuote?.distanceKm ?? null,
        freeDeliveryApplied: deliveryQuote?.freeDeliveryApplied ?? false,
        promoCode: appliedPromo?.valid ? appliedPromo.code ?? null : null,
        useWallet: useWallet && walletDeduction > 0,
        scheduledFor: deliveryTiming === 'later' ? validatedSchedule.iso : null,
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
    if (isSubmittingOrder || !isDeliveryDetailsComplete) return;
    if (!activeCafeStore.isOpen) {
      setError(
        lang === 'hi'
          ? 'कैफ़े अभी बंद है, कृपया खुलने पर ऑर्डर करें।'
          : 'ChahaChillum Cafe is currently closed for new orders.'
      );
      return;
    }

    const latestProfile = await checkCustomerDefaulter(cleanPhone);
    if (latestProfile) {
      setCheckedProfile(latestProfile);
      const latestCodOk = Boolean(
        authUser &&
          !latestProfile.isDefaulter &&
          (userProfile?.codEnabled || latestProfile.codEnabled)
      );
      if (paymentMode === 'cod' && !latestCodOk) {
        setPaymentMode('upi');
        setError(
          latestProfile.isDefaulter
            ? 'COD disabled for this number due to past order issues; please pay via UPI.'
            : 'Cash on Delivery is not enabled for this account; please pay via UPI.'
        );
        return;
      }
    }

    setError('');
    void finalizeOrder(dispatchViaWhatsApp);
  };

  const handleSaveCurrentAddress = async () => {
    setAddressActionError('');
    if (!authUser) {
      openAccountVerification();
      return;
    }
    if (!selectedVillageObj) {
      setAddressActionError(
        lang === 'hi' ? 'कृपया पहले अपना गाँव / क्षेत्र चुनें।' : 'Please select your Village / Area first.'
      );
      return;
    }
    if (cleanLandmark.length < 3) {
      setAddressActionError(
        lang === 'hi'
          ? 'कृपया पता / नज़दीकी पहचान (कम से कम 3 अक्षर) दर्ज करें।'
          : 'Please enter a Landmark / Address (at least 3 characters).'
      );
      return;
    }

    setIsSavingAddress(true);
    try {
      const res = await saveUserAddress({
        villageName: selectedVillageObj.name.en,
        landmark: cleanLandmark,
        instructions: cleanInstructions || undefined,
        lat: customerGpsCoords?.lat ?? null,
        lng: customerGpsCoords?.lng ?? null,
        isDefault: makeDefaultAddress || userAddresses.length === 0,
      });
      if (!res.ok) {
        setAddressActionError(res.errorMessage || 'Could not save address.');
        return;
      }
      if (res.data) {
        setSelectedAddressId(res.data.id);
        setSaveForFuture(false);
        setMakeDefaultAddress(false);
      }
    } finally {
      setIsSavingAddress(false);
    }
  };

  const handleDeleteSavedAddress = async (addressId: string) => {
    setDeletingAddressId(addressId);
    setAddressActionError('');
    try {
      const res = await deleteUserAddress(addressId);
      if (res.ok && selectedAddressId === addressId) {
        setSelectedAddressId(null);
      }
    } finally {
      setDeletingAddressId(null);
    }
  };

  const handleStartNewAddress = () => {
    setSelectedAddressId(null);
    setLandmark('');
    setInstructions('');
    setSaveForFuture(true);
    setMakeDefaultAddress(userAddresses.length === 0);
    setAddressActionError('');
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
        {selectedVillageObj && (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#15803D] bg-[#F0FDF4] border border-green-200 px-2.5 py-1 rounded-full">
            <Clock className="w-3 h-3" />
            {selectedVillageObj.etaRange}
          </span>
        )}
      </div>

      {/* Items Card + Dynamic Distance-Based Bill Summary (NO public free-delivery threshold banner!) */}
      <section className="card-surface rounded-2xl overflow-hidden">
        {deliveryQuote?.freeDeliveryApplied && (
          <div className="px-4 py-2 bg-[#F0FDF4] border-b border-green-100 text-[11px] font-semibold text-[#15803D]">
            {lang === 'hi'
              ? 'एडमिन द्वारा फ्री डिलीवरी लागू है'
              : 'Free delivery enabled by Admin for this order'}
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

        {/* Dynamic Bill Summary: Fee shown ONLY after location/distance is determined */}
        <div className="px-4 py-3.5 bg-[#FAFBFD] border-t border-[#E8ECF0] space-y-2 text-[13px] tabular-nums">
          <div className="flex justify-between text-[#6B7280]">
            <span>{lang === 'hi' ? 'सामान का कुल दाम' : 'Item Total'}</span>
            <span className="font-medium text-[#111827]">₹{cartSubtotal}</span>
          </div>

          <div className="flex justify-between items-center gap-2 text-[#6B7280]">
            <span>
              {lang === 'hi' ? 'डिलीवरी शुल्क' : 'Delivery Fee'}
              {deliveryQuote && (
                <span className="text-[11px] text-[#6B7280] ml-1">
                  ({deliveryQuote.distanceKm.toFixed(1)} km • ₹{appSettings.deliveryRatePerKm}/km)
                </span>
              )}
            </span>
            {deliveryQuote ? (
              <span
                className={
                  deliveryQuote.deliveryFee === 0
                    ? 'font-semibold text-[#15803D]'
                    : 'font-medium text-[#111827]'
                }
              >
                {deliveryQuote.deliveryFee === 0
                  ? lang === 'hi'
                    ? 'फ्री'
                    : 'FREE'
                  : `₹${deliveryQuote.deliveryFee}`}
              </span>
            ) : (
              <span className="text-[11px] font-medium text-[#EA580C]">
                {lang === 'hi' ? 'लोकेशन चुनें' : 'Select location below'}
              </span>
            )}
          </div>

          {/* Apply Promo Code (`public.promo_codes`) */}
          <div className="pt-2 border-t border-[#E8ECF0] space-y-2">
            {appliedPromo?.valid ? (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-[#F0FDF4] border border-green-200 px-3 py-2 text-[12px]">
                <div className="flex items-center gap-2 min-w-0">
                  <Tag className="w-3.5 h-3.5 text-[#15803D] shrink-0" />
                  <span className="font-semibold text-[#15803D] truncate">
                    <span className="font-mono font-bold">{appliedPromo.code}</span> applied • Saved ₹
                    {appliedPromo.discountAmount}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAppliedPromo(null);
                    setPromoError('');
                  }}
                  className="text-[11px] font-bold text-[#991B1B] hover:underline shrink-0"
                >
                  Remove
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Tag className="w-3.5 h-3.5 text-[#6B7280] absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={promoInput}
                    onChange={(e) => {
                      setPromoInput(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''));
                      if (promoError) setPromoError('');
                    }}
                    placeholder={lang === 'hi' ? 'प्रोमो कोड डालें (जैसे WELCOME20)' : 'Apply Promo Code (e.g. WELCOME20)'}
                    className="w-full rounded-xl border border-[#E8ECF0] bg-white pl-8 pr-3 py-2 text-[12px] font-mono font-semibold uppercase text-[#111827] focus:outline-none focus:border-[#EA580C]"
                  />
                </div>
                <button
                  type="button"
                  disabled={isApplyingPromo || promoInput.trim().length < 2}
                  onClick={() => void handleApplyPromoCode()}
                  className="px-3.5 py-2 rounded-xl bg-[#111827] hover:bg-slate-800 disabled:opacity-45 text-white text-[12px] font-semibold inline-flex items-center gap-1.5 shrink-0 transition"
                >
                  {isApplyingPromo && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{lang === 'hi' ? 'लागू करें' : 'Apply'}</span>
                </button>
              </div>
            )}
            {promoError && (
              <p className="text-[11px] font-medium text-[#991B1B]">{promoError}</p>
            )}
          </div>

          {/* Use Asho Wallet Balance (if logged in & wallet_balance > 0) */}
          {availableWalletBalance > 0 && (
            <div className="pt-2 border-t border-[#E8ECF0]">
              <label className="flex items-center justify-between gap-2.5 rounded-xl bg-[#F0FDF4]/70 border border-green-200 px-3 py-2.5 cursor-pointer">
                <div className="flex items-center gap-2.5 min-w-0">
                  <input
                    type="checkbox"
                    checked={useWallet}
                    onChange={(e) => setUseWallet(e.target.checked)}
                    className="w-4 h-4 accent-[#15803D] shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-[12px] font-bold text-[#111827] flex items-center gap-1">
                      <Wallet className="w-3.5 h-3.5 text-[#15803D]" />
                      <span>
                        {lang === 'hi' ? 'अशो वॉलेट बैलेंस इस्तेमाल करें' : 'Use Asho Wallet Balance'}
                      </span>
                    </p>
                    <p className="text-[11px] text-[#15803D]">
                      {useWallet && walletDeduction > 0
                        ? `Using ₹${walletDeduction} (Remaining: ₹${availableWalletBalance - walletDeduction})`
                        : `Available: ₹${availableWalletBalance}`}
                    </p>
                  </div>
                </div>
                <span className="text-[12px] font-bold text-[#15803D] tabular-nums shrink-0">
                  {useWallet && walletDeduction > 0 ? `-₹${walletDeduction}` : `₹${availableWalletBalance}`}
                </span>
              </label>
            </div>
          )}

          {promoDiscount > 0 && (
            <div className="flex justify-between text-[#15803D] font-semibold">
              <span>
                {lang === 'hi' ? 'प्रोमो छूट' : 'Promo Discount'} ({appliedPromo?.code})
              </span>
              <span>-₹{promoDiscount}</span>
            </div>
          )}

          {walletDeduction > 0 && (
            <div className="flex justify-between text-[#15803D] font-semibold">
              <span>{lang === 'hi' ? 'वॉलेट बैलेंस उपयोग' : 'Asho Wallet Applied'}</span>
              <span>-₹{walletDeduction}</span>
            </div>
          )}

          <div className="pt-2.5 border-t border-[#E8ECF0] flex justify-between text-[15px] font-bold text-[#111827]">
            <span>{lang === 'hi' ? 'कुल देय राशि' : 'To Pay'}</span>
            <span>
              {deliveryQuote
                ? checkoutGrandTotal === 0
                  ? '₹0 (Paid via Wallet)'
                  : `₹${checkoutGrandTotal}`
                : `₹${Math.max(0, cartSubtotal - promoDiscount - walletDeduction)} + Delivery`}
            </span>
          </div>
        </div>
      </section>

      {/* Mandatory Delivery Details Card */}
      <section className="card-surface rounded-2xl p-4 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-heading text-[15px] font-bold text-[#111827]">
              {lang === 'hi' ? 'डिलीवरी विवरण *' : 'Delivery Details *'}
            </h2>
            <p className="text-[11px] text-[#6B7280]">
              {lang === 'hi'
                ? 'ऑर्डर करने के लिए सभी जानकारी अनिवार्य है'
                : 'All fields are required to calculate distance fee & place order'}
            </p>
          </div>
          {isDeliveryDetailsComplete && (
            <span className="shrink-0 inline-flex items-center gap-1 text-[10px] font-bold text-[#15803D] bg-[#F0FDF4] border border-green-200 px-2 py-0.5 rounded-full">
              <Check className="w-3 h-3" />
              Ready
            </span>
          )}
        </div>

        {/* Saved Landmark Addresses Picker (`public.user_addresses`) */}
        <div className="rounded-xl bg-[#F5F7FA] border border-[#E8ECF0] p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[12px] font-bold text-[#111827] flex items-center gap-1.5">
              <Bookmark className="w-3.5 h-3.5 text-[#EA580C]" />
              <span>
                {lang === 'hi' ? 'सुरक्षित पते' : 'Saved Addresses'}
                {authUser ? ` (${userAddresses.length})` : ''}
              </span>
            </p>
            {authUser && userAddresses.length > 0 && (
              <button
                type="button"
                onClick={handleStartNewAddress}
                className="text-[11px] font-semibold text-[#EA580C] hover:text-[#C2410C] inline-flex items-center gap-1"
              >
                <Plus className="w-3 h-3" />
                <span>{lang === 'hi' ? 'नया पता जोड़ें' : 'Add New'}</span>
              </button>
            )}
          </div>

          {!authUser ? (
            <div className="flex items-center justify-between gap-2 bg-white rounded-xl border border-[#E8ECF0] px-3 py-2">
              <p className="text-[11px] text-[#6B7280]">
                {lang === 'hi'
                  ? 'अपने पते सेव करने और दोबारा इस्तेमाल करने के लिए साइन इन करें।'
                  : 'Sign in to save & reuse multiple landmark addresses.'}
              </p>
              <button
                type="button"
                onClick={openAccountVerification}
                className="shrink-0 px-2.5 py-1.5 rounded-lg bg-[#111827] hover:bg-slate-800 text-white text-[11px] font-semibold"
              >
                {lang === 'hi' ? 'साइन इन' : 'Sign In'}
              </button>
            </div>
          ) : isLoadingAddresses ? (
            <div className="flex items-center gap-2 text-[11px] text-[#6B7280] py-1">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#EA580C]" />
              <span>Loading saved addresses...</span>
            </div>
          ) : userAddresses.length === 0 ? (
            <p className="text-[11px] text-[#6B7280]">
              {lang === 'hi'
                ? 'अभी कोई पता सेव नहीं है। नीचे विवरण भरकर सेव करें ताकि हर बार दोबारा न लिखना पड़े।'
                : 'No saved addresses yet. Fill in your landmark below and tap "Save Address" to reuse on future orders.'}
            </p>
          ) : (
            <div className="space-y-2">
              {userAddresses.map((addr) => {
                const isSelected = selectedAddressId === addr.id;
                const isDeleting = deletingAddressId === addr.id;
                return (
                  <div
                    key={addr.id}
                    className={`rounded-xl border bg-white p-2.5 transition ${
                      isSelected
                        ? 'border-[#15803D] ring-1 ring-[#15803D]/20 bg-[#F0FDF4]/30'
                        : 'border-[#E8ECF0] hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => applySavedAddress(addr)}
                        className="flex-1 min-w-0 text-left flex items-start gap-2.5"
                      >
                        <span
                          className={`mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                            isSelected
                              ? 'border-[#15803D] bg-[#15803D] text-white'
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          {isSelected && <Check className="w-2.5 h-2.5" />}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[12px] font-bold text-[#111827] truncate">
                              {addr.villageName}
                            </span>
                            {addr.isDefault && (
                              <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full bg-[#F0FDF4] text-[#15803D] border border-green-200">
                                Default
                              </span>
                            )}
                            {addr.lat != null && addr.lng != null && (
                              <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded-full bg-[#FFF7ED] text-[#C2410C] border border-orange-200/70">
                                GPS Saved
                              </span>
                            )}
                          </div>
                          <p className="text-[12px] text-[#374151] mt-0.5 leading-snug">
                            {addr.landmark}
                          </p>
                          {addr.instructions && (
                            <p className="text-[11px] text-[#6B7280] mt-0.5 italic">
                              Note: {addr.instructions}
                            </p>
                          )}
                        </div>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        {!addr.isDefault && (
                          <button
                            type="button"
                            onClick={() => void setDefaultUserAddress(addr.id)}
                            title="Set as default address"
                            className="p-1.5 rounded-lg border border-[#E8ECF0] bg-white hover:bg-[#FFF7ED] text-[#6B7280] hover:text-[#EA580C] transition"
                            aria-label="Set as default address"
                          >
                            <Star className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => void handleDeleteSavedAddress(addr.id)}
                          title="Delete saved address"
                          aria-label="Delete saved address"
                          className="p-1.5 rounded-lg border border-[#E8ECF0] bg-white hover:bg-[#FEF2F2] text-[#6B7280] hover:text-[#DC2626] disabled:opacity-50 transition"
                        >
                          {isDeleting ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[12px] font-medium text-[#6B7280] mb-1">
              {lang === 'hi' ? 'आपका नाम *' : 'Full Name *'}
            </label>
            <input
              type="text"
              required
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder={lang === 'hi' ? 'सुनील शर्मा' : 'Sunil Sharma'}
              className="w-full rounded-xl border border-[#E8ECF0] bg-white px-3 py-2.5 text-[13px] text-[#111827] focus:outline-none focus:border-[#EA580C]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-[12px] font-medium text-[#6B7280]">
                {lang === 'hi' ? 'मोबाइल नंबर *' : 'Phone Number *'}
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
              inputMode="numeric"
              required
              maxLength={10}
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value.replace(/\D/g, ''))}
              placeholder="10-digit mobile number"
              className="w-full rounded-xl border border-[#E8ECF0] bg-white px-3 py-2.5 text-[13px] text-[#111827] tabular-nums focus:outline-none focus:border-[#EA580C]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[12px] font-medium text-[#6B7280] mb-1">
              {lang === 'hi' ? 'गाँव / क्षेत्र *' : 'Village / Area *'}
            </label>
            <select
              required
              value={checkoutVillageId}
              onChange={(e) => {
                const nextId = e.target.value;
                setCheckoutVillageId(nextId);
                setSelectedAddressId(null);
                if (nextId) selectVillage(nextId);
              }}
              className="w-full rounded-xl border border-[#E8ECF0] bg-white px-3 py-2.5 text-[13px] font-medium text-[#111827] focus:outline-none focus:border-[#EA580C]"
            >
              <option value="">
                {lang === 'hi' ? '-- अपना गाँव चुनें --' : '-- Select Village / Area --'}
              </option>
              {locations.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name[lang]} ({v.etaRange})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#6B7280] mb-1">
              {lang === 'hi' ? 'घर / नज़दीकी पहचान *' : 'Address / Landmark *'}
            </label>
            <input
              type="text"
              required
              value={landmark}
              onChange={(e) => {
                setLandmark(e.target.value);
                setSelectedAddressId(null);
              }}
              placeholder={lang === 'hi' ? 'मेन रोड, मंदिर के पास' : 'House no., Near Mandir, Road'}
              className="w-full rounded-xl border border-[#E8ECF0] bg-white px-3 py-2.5 text-[13px] text-[#111827] focus:outline-none focus:border-[#EA580C]"
            />
          </div>
        </div>

        <div>
          <label className="block text-[12px] font-medium text-[#6B7280] mb-1">
            {lang === 'hi'
              ? 'डिलीवरी निर्देश (वैकल्पिक)'
              : 'Delivery Instructions (Optional)'}
          </label>
          <input
            type="text"
            value={instructions}
            onChange={(e) => {
              setInstructions(e.target.value);
              setSelectedAddressId(null);
            }}
            placeholder={
              lang === 'hi'
                ? 'जैसे: पहुँचने पर कॉल करें, हरे गेट के पास'
                : 'e.g., Call on arrival, near green gate, 2nd house'
            }
            className="w-full rounded-xl border border-[#E8ECF0] bg-white px-3 py-2.5 text-[13px] text-[#111827] focus:outline-none focus:border-[#EA580C]"
          />
        </div>

        {/* Required Share Live Location Button (Captures exact lat/lng for ₹10/km fee & Rider Maps) */}
        <div className="pt-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isLocatingGps}
              onClick={handleDetectGpsLocation}
              className={`px-3.5 py-2.5 rounded-xl border text-[12px] font-semibold inline-flex items-center gap-1.5 transition disabled:opacity-60 ${
                customerGpsCoords
                  ? 'border-[#15803D] bg-[#F0FDF4] text-[#15803D]'
                  : 'border-[#EA580C] bg-[#FFF7ED] hover:bg-orange-100 text-[#C2410C]'
              }`}
            >
              {isLocatingGps ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Crosshair className="w-3.5 h-3.5" />
              )}
              <span>
                {isLocatingGps
                  ? 'Sharing Live Location...'
                  : customerGpsCoords
                  ? 'Live Location Shared ✓ (Update)'
                  : 'Share Live Location *'}
              </span>
            </button>

            {customerGpsCoords && (
              <button
                type="button"
                onClick={() => {
                  setCustomerGpsCoords(null);
                  setGpsAccuracyMeters(null);
                  setGpsStatusMsg('');
                  setGpsErrorMsg('');
                }}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-[#6B7280] hover:text-[#111827] inline-flex items-center gap-1"
              >
                <X className="w-3 h-3" />
                Clear GPS
              </button>
            )}
          </div>

          {deliveryQuote && (
            <div className="rounded-xl bg-[#F0FDF4] border border-green-200 px-3 py-2 text-[11px] font-medium text-[#15803D] space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {deliveryQuote.distanceSource === 'gps' ? 'Live GPS Distance' : 'Village Distance'}:{' '}
                    <strong>{deliveryQuote.distanceKm.toFixed(2)} km</strong> from {displayCafeName}
                  </span>
                </span>
                <span className="font-bold tabular-nums shrink-0">
                  {deliveryQuote.freeDeliveryApplied
                    ? 'FREE'
                    : `₹${deliveryQuote.deliveryFee}`}
                </span>
              </div>
              {deliveryQuote.distanceSource === 'gps' && customerGpsCoords && (
                <div className="flex items-center justify-between gap-2 text-[10px] text-[#166534]/85 pt-0.5">
                  <span className="font-mono">
                    {customerGpsCoords.lat.toFixed(5)}, {customerGpsCoords.lng.toFixed(5)}
                    {gpsAccuracyMeters ? ` (±${gpsAccuracyMeters}m)` : ''}
                  </span>
                  <a
                    href={buildGoogleMapsUrl(customerGpsCoords.lat, customerGpsCoords.lng)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline font-semibold inline-flex items-center gap-0.5"
                  >
                    Verify Pin
                    <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                </div>
              )}
            </div>
          )}

          {deliveryQuote?.distanceSource === 'gps' && deliveryQuote.distanceKm > 25 && (
            <div className="rounded-xl bg-[#FFF7ED] border border-orange-200 px-3 py-2 text-[11px] text-[#9A3412]">
              Your live GPS is <strong>{deliveryQuote.distanceKm.toFixed(1)} km</strong> away from{' '}
              {displayCafeName}. If you are ordering for someone in a local village, tap{' '}
              <strong>Clear GPS</strong> to calculate from the selected village instead.
            </div>
          )}

          {gpsErrorMsg && (
            <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 text-[11px] font-medium text-[#991B1B] flex items-start gap-2">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#DC2626]" />
              <span>{gpsErrorMsg}</span>
            </div>
          )}

          {!gpsErrorMsg && gpsStatusMsg && (
            <p className="text-[11px] text-[#15803D] font-medium">{gpsStatusMsg}</p>
          )}
        </div>

        {/* Save Address Controls (for signed-in users entering a new/modified landmark address) */}
        {authUser && !selectedAddressId && (
          <div className="pt-2 border-t border-[#E8ECF0] space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#111827] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={saveForFuture}
                    onChange={(e) => setSaveForFuture(e.target.checked)}
                    className="rounded border-slate-300 text-[#15803D] focus:ring-[#15803D]"
                  />
                  <span>
                    {lang === 'hi' ? 'ऑर्डर पर यह पता सेव करें' : 'Save for future orders'}
                  </span>
                </label>

                <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#6B7280] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={makeDefaultAddress || userAddresses.length === 0}
                    disabled={userAddresses.length === 0}
                    onChange={(e) => setMakeDefaultAddress(e.target.checked)}
                    className="rounded border-slate-300 text-[#EA580C] focus:ring-[#EA580C]"
                  />
                  <span>{lang === 'hi' ? 'डिफ़ॉल्ट बनाएं' : 'Set as default'}</span>
                </label>
              </div>

              <button
                type="button"
                disabled={isSavingAddress || !checkoutVillageId || cleanLandmark.length < 3}
                onClick={() => void handleSaveCurrentAddress()}
                className="px-3 py-1.5 rounded-xl bg-[#111827] hover:bg-slate-800 disabled:opacity-45 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 transition"
              >
                {isSavingAddress ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Bookmark className="w-3 h-3" />
                )}
                <span>{lang === 'hi' ? 'पता सेव करें' : 'Save Address'}</span>
              </button>
            </div>

            {addressActionError && (
              <p className="text-[11px] text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-2.5 py-1.5">
                {addressActionError}
              </p>
            )}
          </div>
        )}
      </section>

      {/* Delivery Timing Card: Deliver Now vs Schedule for Later (Cafe Operating Hours) */}
      <section className="card-surface rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-heading text-[15px] font-bold text-[#111827] flex items-center gap-1.5">
              <CalendarClock className="w-4 h-4 text-[#EA580C]" />
              <span>{lang === 'hi' ? 'डिलीवरी समय' : 'Delivery Timing'}</span>
            </h2>
            <p className="text-[11px] text-[#6B7280]">
              {lang === 'hi'
                ? `कैफ़े समय: ${CAFE_OPERATING_HOURS_LABEL}`
                : `Cafe operating hours: ${CAFE_OPERATING_HOURS_LABEL}`}
            </p>
          </div>
          {deliveryTiming === 'later' && validatedSchedule.iso && (
            <span className="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
              {formatScheduledFor(validatedSchedule.iso)}
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setDeliveryTiming('now')}
            className={`p-3 rounded-xl border text-left transition ${
              deliveryTiming === 'now'
                ? 'border-[#15803D] bg-[#F0FDF4]/60'
                : 'border-[#E8ECF0] bg-white hover:border-slate-300'
            }`}
          >
            <p className="text-[13px] font-bold text-[#111827]">
              {lang === 'hi' ? 'अभी डिलीवर करें' : 'Deliver Now'}
            </p>
            <p className="text-[11px] text-[#6B7280] mt-0.5">
              {selectedVillageObj ? selectedVillageObj.etaRange : '20–25 mins'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setDeliveryTiming('later');
              const def = getDefaultScheduleSelection();
              if (!scheduleDate) setScheduleDate(def.date);
              if (!scheduleTime) setScheduleTime(def.time);
            }}
            className={`p-3 rounded-xl border text-left transition ${
              deliveryTiming === 'later'
                ? 'border-[#EA580C] bg-[#FFF7ED]/70'
                : 'border-[#E8ECF0] bg-white hover:border-slate-300'
            }`}
          >
            <p className="text-[13px] font-bold text-[#111827]">
              {lang === 'hi' ? 'बाद के लिए शेड्यूल' : 'Schedule for Later'}
            </p>
            <p className="text-[11px] text-[#6B7280] mt-0.5">
              {lang === 'hi' ? 'तारीख और समय चुनें' : 'Pick date & time slot'}
            </p>
          </button>
        </div>

        {deliveryTiming === 'later' && (
          <div className="rounded-xl bg-[#F5F7FA] border border-[#E8ECF0] p-3 space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-[#6B7280] mb-1">
                  {lang === 'hi' ? 'तारीख चुनें *' : 'Delivery Date *'}
                </label>
                <input
                  type="date"
                  required
                  min={scheduleDateBounds.minDate}
                  max={scheduleDateBounds.maxDate}
                  value={scheduleDate}
                  onChange={(e) => setScheduleDate(e.target.value)}
                  className="w-full rounded-xl border border-[#E8ECF0] bg-white px-3 py-2 text-[13px] font-medium text-[#111827] focus:outline-none focus:border-[#EA580C]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#6B7280] mb-1">
                  {lang === 'hi' ? 'समय चुनें (8 AM – 9 PM) *' : 'Time Slot (8 AM – 9 PM) *'}
                </label>
                <select
                  required
                  value={scheduleTime}
                  disabled={availableScheduleSlots.length === 0}
                  onChange={(e) => setScheduleTime(e.target.value)}
                  className="w-full rounded-xl border border-[#E8ECF0] bg-white px-3 py-2 text-[13px] font-semibold text-[#111827] disabled:bg-slate-100 focus:outline-none focus:border-[#EA580C]"
                >
                  {availableScheduleSlots.length === 0 ? (
                    <option value="">No slots left today — pick tomorrow</option>
                  ) : (
                    availableScheduleSlots.map((slot) => (
                      <option key={slot.value} value={slot.value}>
                        {slot.label}
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>

            {validatedSchedule.error ? (
              <p className="text-[11px] font-medium text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-2.5 py-1.5">
                {validatedSchedule.error}
              </p>
            ) : (
              validatedSchedule.iso && (
                <p className="text-[11px] font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg px-2.5 py-1.5 flex items-center gap-1.5">
                  <CalendarClock className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Scheduled Delivery: <strong>{formatScheduledFor(validatedSchedule.iso)}</strong>
                  </span>
                </p>
              )
            )}
          </div>
        )}
      </section>

      {/* Payment Method Card (Admin-Controlled COD + Always-Visible UPI QR + Direct UPI App Buttons) */}
      <section className="card-surface rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-heading text-[15px] font-bold text-[#111827]">
            {lang === 'hi' ? 'भुगतान का तरीका' : 'Payment Method'}
          </h2>
          {isCheckingEligibility && (
            <span className="text-[11px] text-[#6B7280]">Checking account...</span>
          )}
        </div>

        {/* Defaulter warning */}
        {isDefaulter && (
          <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 flex items-start gap-2.5 text-[#991B1B]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#DC2626]" />
            <p className="text-[12px] leading-relaxed font-medium">
              COD disabled for this number due to past order issues; please pay via UPI.
            </p>
          </div>
        )}

        <div className="space-y-2.5">
          {/* Show COD Option ONLY when Admin has explicitly enabled `cod_enabled = true` for the logged-in user */}
          {isCodEnabledForUser && (
            <button
              type="button"
              onClick={() => setPaymentMode('cod')}
              className={`w-full p-3.5 rounded-xl border text-left flex items-center justify-between gap-3 transition ${
                paymentMode === 'cod'
                  ? 'border-[#15803D] bg-[#F0FDF4]/60'
                  : 'border-[#E8ECF0] bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex items-center gap-3">
                <span
                  className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                    paymentMode === 'cod' ? 'border-[#15803D]' : 'border-slate-300'
                  }`}
                >
                  {paymentMode === 'cod' && (
                    <span className="w-2 h-2 rounded-full bg-[#15803D]" />
                  )}
                </span>
                <div>
                  <p className="text-[13px] font-semibold text-[#111827]">
                    {lang === 'hi' ? 'कैश ऑन डिलीवरी (COD)' : 'Cash on Delivery (COD)'}
                  </p>
                  <p className="text-[11px] text-[#6B7280]">
                    {lang === 'hi'
                      ? 'एडमिन द्वारा स्वीकृत — डिलीवरी पर नकद दें'
                      : 'Approved for your account • Pay cash at doorstep'}
                  </p>
                </div>
              </div>
              {deliveryQuote && (
                <span className="text-[12px] font-semibold text-[#6B7280] tabular-nums">
                  ₹{checkoutGrandTotal}
                </span>
              )}
            </button>
          )}

          {/* UPI / QR Payment Card */}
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
                  {lang === 'hi' ? 'UPI / QR भुगतान' : 'UPI / QR Payment'}
                </p>
                <p className="text-[11px] text-[#6B7280]">
                  {lang === 'hi'
                    ? 'QR स्कैन करें या GPay, PhonePe, Paytm से सीधे भुगतान करें'
                    : 'Scan QR or tap GPay, PhonePe, Paytm to pay directly'}
                </p>
              </div>
            </div>
            <span className="text-[11px] font-semibold text-[#15803D] bg-[#F0FDF4] px-2 py-0.5 rounded-md">
              Instant
            </span>
          </button>
        </div>

        {/* Calm notice when COD is not enabled */}
        {!isCodEnabledForUser && !isDefaulter && (
          <div className="flex items-center justify-between gap-2 text-[11px] text-[#6B7280] px-1">
            <span>
              {authUser
                ? 'Cash on Delivery is disabled by default and available only for Admin-approved accounts.'
                : 'Paying via UPI. Sign in if Admin has enabled Cash on Delivery for your account.'}
            </span>
            {!authUser && (
              <button
                type="button"
                onClick={openAccountVerification}
                className="shrink-0 font-semibold text-[#EA580C] hover:underline"
              >
                Sign In
              </button>
            )}
          </div>
        )}

        {/* Always-Visible UPI QR Code + Direct UPI App Buttons */}
        {paymentMode === 'upi' && (
          <div className="mt-2 rounded-xl bg-[#F5F7FA] border border-[#E8ECF0] p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2 text-[12px]">
              <span className="font-semibold text-[#111827]">Asho UPI</span>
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

            {!deliveryQuote ? (
              <div className="bg-white rounded-xl border border-dashed border-[#E8ECF0] p-4 text-center space-y-1">
                <p className="text-[12px] font-semibold text-[#111827]">
                  Tap "Share Live Location" above
                </p>
                <p className="text-[11px] text-[#6B7280]">
                  Your exact ₹10/km delivery fee, UPI QR code, and direct UPI app payment links will appear immediately.
                </p>
              </div>
            ) : (
              <>
                {/* Always-Visible UPI QR Code */}
                <div className="bg-white rounded-xl border border-[#E8ECF0] p-3.5 flex flex-col items-center text-center space-y-2">
                  <QRCodeSVG value={upiLinks.generic} size={164} level="M" includeMargin />
                  <p className="text-[12px] font-semibold text-[#111827] tabular-nums">
                    Scan QR to pay ₹{checkoutGrandTotal} to Asho
                  </p>
                </div>

                {/* Direct "Pay via UPI App" Deep Link Buttons (Pre-filled Exact Amount) */}
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold text-[#6B7280] uppercase tracking-wide text-center">
                    Or Pay Directly via UPI App
                  </p>

                  <a
                    href={upiLinks.generic}
                    onClick={() => setUpiInitiated(true)}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#111827] hover:bg-slate-800 text-white text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition tabular-nums"
                  >
                    <Smartphone className="w-4 h-4" />
                    <span>Open UPI App • Pay ₹{checkoutGrandTotal}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>

                  <div className="grid grid-cols-3 gap-2">
                    <a
                      href={upiLinks.gpay}
                      onClick={() => setUpiInitiated(true)}
                      className="py-2 px-2 rounded-xl bg-white hover:bg-[#F0FDF4] border border-[#E8ECF0] hover:border-[#15803D]/40 text-[#111827] text-[12px] font-semibold text-center transition"
                    >
                      GPay
                    </a>
                    <a
                      href={upiLinks.phonepe}
                      onClick={() => setUpiInitiated(true)}
                      className="py-2 px-2 rounded-xl bg-white hover:bg-purple-50 border border-[#E8ECF0] hover:border-purple-300 text-[#111827] text-[12px] font-semibold text-center transition"
                    >
                      PhonePe
                    </a>
                    <a
                      href={upiLinks.paytm}
                      onClick={() => setUpiInitiated(true)}
                      className="py-2 px-2 rounded-xl bg-white hover:bg-sky-50 border border-[#E8ECF0] hover:border-sky-300 text-[#111827] text-[12px] font-semibold text-center transition"
                    >
                      Paytm
                    </a>
                  </div>
                </div>
              </>
            )}

            <div className="bg-white rounded-xl border border-[#E8ECF0] p-3 space-y-2.5">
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
                placeholder="UPI Transaction ID / UTR number (optional)"
                className="w-full rounded-lg border border-[#E8ECF0] px-2.5 py-1.5 text-[12px] focus:outline-none focus:border-[#EA580C]"
              />

              {/* Optional Payment Screenshot Confirmation */}
              <div>
                <input
                  ref={proofInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleProofPick}
                  className="hidden"
                />
                {proofPreview ? (
                  <div className="relative rounded-lg overflow-hidden border border-[#E8ECF0]">
                    <img
                      src={proofPreview}
                      alt="UPI payment screenshot"
                      className="w-full h-28 object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setProofFile(null);
                        setProofPreview('');
                        setProofError('');
                      }}
                      className="absolute top-1.5 right-1.5 px-2 py-1 rounded-md bg-[#111827]/85 text-white text-[10px] font-semibold"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => proofInputRef.current?.click()}
                    className="w-full py-2 px-3 rounded-lg border border-dashed border-slate-300 bg-[#F5F7FA] hover:bg-[#FFF7ED] text-[#6B7280] hover:text-[#EA580C] text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 transition"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Attach UPI Payment Screenshot (Optional)</span>
                  </button>
                )}
                {proofError && <p className="text-[11px] text-[#991B1B] mt-1">{proofError}</p>}
              </div>
            </div>
          </div>
        )}

        {/* Missing mandatory fields hint */}
        {!isDeliveryDetailsComplete && (
          <div className="rounded-xl bg-[#FFF7ED] border border-orange-200 px-3 py-2 text-[11px] font-medium text-[#9A3412]">
            {lang === 'hi' ? 'कृपया पहले भरें: ' : 'Complete required delivery details to continue: '}
            <span className="font-semibold">{missingDeliveryFields.join(', ')}</span>
          </div>
        )}

        {error && (
          <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 text-[12px] font-medium text-[#991B1B]">
            {error}
          </div>
        )}

        {/* Primary & Secondary CTAs (Strictly Disabled Until All Delivery Fields Are Valid) */}
        <div className="space-y-2 pt-1">
          <button
            type="button"
            disabled={!isDeliveryDetailsComplete || isSubmittingOrder || isUploadingProof || !activeCafeStore.isOpen}
            onClick={() => void handleCheckout(false)}
            className="w-full py-3.5 rounded-xl bg-[#15803D] hover:bg-[#166534] disabled:opacity-45 disabled:cursor-not-allowed text-white font-semibold text-[14px] tabular-nums transition"
          >
            {isUploadingProof
              ? 'Uploading Payment Screenshot...'
              : isSubmittingOrder
              ? lang === 'hi'
                ? 'ऑर्डर भेजा जा रहा है...'
                : 'Placing Order...'
              : deliveryQuote
              ? `${lang === 'hi' ? 'ऑर्डर कन्फर्म करें' : 'Place Order'} • ₹${checkoutGrandTotal}`
              : lang === 'hi'
              ? 'ऑर्डर करने के लिए पता व लाइव लोकेशन भरें'
              : 'Share Live Location & Fill Details to Place Order'}
          </button>

          <button
            type="button"
            disabled={!isDeliveryDetailsComplete || isSubmittingOrder || isUploadingProof || !activeCafeStore.isOpen}
            onClick={() => void handleCheckout(true)}
            className="w-full py-2.5 rounded-xl bg-white hover:bg-[#F5F7FA] border border-[#E8ECF0] disabled:opacity-45 disabled:cursor-not-allowed text-[#111827] font-semibold text-[12px] inline-flex items-center justify-center gap-2 transition"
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

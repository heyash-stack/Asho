import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Banknote,
  Bike,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ExternalLink,
  IndianRupee,
  KeyRound,
  Loader2,
  LogOut,
  MapPin,
  MessageCircle,
  Navigation,
  Package,
  Phone,
  RefreshCw,
  Star,
  X,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Order } from '../types';
import { sanitizePhone, sanitizeRating, sanitizeText } from '../utils/sanitize';
import { buildGoogleMapsUrl, isPrimaryAdminEmail } from '../config/cafeLocation';
import { buildCustomerStatusUpdateUrl } from '../utils/whatsapp';
import { formatScheduledFor } from '../utils/schedule';
import {
  DeliveryPartnerTodaySummary,
  fetchDeliveryPartnerOnlineStatus,
  fetchDeliveryPartnerTodaySummary,
  updateDeliveryPartnerLocationInSupabase,
} from '../lib/supabaseService';
import {
  getNotificationPermission,
  isPushSupported,
  isVapidConfigured,
  subscribeToPushNotifications,
} from '../utils/pushNotifications';

const QUICK_REASONS = [
  'Smooth delivery',
  'Fake order',
  'Refused COD',
  'Phone not picked',
  'Rude behaviour',
];

export const DeliveryPanelScreen: React.FC = () => {
  const {
    activeCafeStore,
    activeCafeCoords,
    deliveryPartners,
    orders,
    getCustomerByPhone,
    deliveryPartnerUpdateStatus,
    submitDeliveryCustomerRating,
    setDeliveryPartnerOnlineStatus,
    respondToRiderAssignment,
    refreshOrdersFromSupabase,
    authUser,
    userProfile,
    signOutAuth,
  } = useApp();

  const [filterMode, setFilterMode] = useState<'assigned' | 'completed'>('assigned');
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [ratingModal, setRatingModal] = useState<{
    order: Order;
    nextStatus: 'delivered' | 'cancelled';
  } | null>(null);
  const [deliveryOtpInput, setDeliveryOtpInput] = useState<string>('');
  const [custStars, setCustStars] = useState<number>(5);
  const [custReason, setCustReason] = useState<string>('');
  const [ratingError, setRatingError] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [todaySummary, setTodaySummary] = useState<DeliveryPartnerTodaySummary>({
    deliveriesCompleted: 0,
    deliveryFeeEarned: 0,
    codCashCollected: 0,
    codOrdersCount: 0,
  });
  const [isLoadingSummary, setIsLoadingSummary] = useState<boolean>(true);

  const isAdmin =
    isPrimaryAdminEmail(authUser?.email) || userProfile?.role === 'admin';

  // Authoritative delivery partner binding from `public.profiles.delivery_partner_id`
  const partner = useMemo(() => {
    if (userProfile?.deliveryPartnerId) {
      return deliveryPartners.find((p) => p.id === userProfile.deliveryPartnerId) ?? null;
    }
    const cleanUserPhone = sanitizePhone(userProfile?.phone || authUser?.phone || '');
    if (cleanUserPhone.length === 10) {
      return deliveryPartners.find((p) => sanitizePhone(p.phone) === cleanUserPhone) ?? null;
    }
    return null;
  }, [deliveryPartners, userProfile?.deliveryPartnerId, userProfile?.phone, authUser?.phone]);

  const activePartnerId = partner?.id ?? userProfile?.deliveryPartnerId ?? null;

  const [isOnline, setIsOnline] = useState<boolean>(false);
  const [isTogglingOnline, setIsTogglingOnline] = useState<boolean>(false);
  const [onlineError, setOnlineError] = useState<string>('');
  const [locationError, setLocationError] = useState<string>('');
  const [pushNotice, setPushNotice] = useState<string>('');
  const lastLocationSentRef = useRef<number>(0);

  // Subscribe rider device for Web Push when online (non-blocking)
  useEffect(() => {
    if (!partner?.id || !isOnline) {
      setPushNotice('');
      return;
    }
    if (!isPushSupported() || !isVapidConfigured()) return;

    const currentPerm = getNotificationPermission();
    if (currentPerm === 'denied') {
      setPushNotice(
        'Notifications are blocked. Allow notifications in browser settings to receive new delivery alerts.'
      );
      return;
    }

    let cancelled = false;
    void subscribeToPushNotifications({
      role: 'rider',
      phone: partner.phone,
      deliveryPartnerId: partner.id,
    }).then((res) => {
      if (cancelled) return;
      if (res.ok) {
        setPushNotice('');
      } else if (res.permission === 'denied') {
        setPushNotice(
          'Notifications are blocked. Allow notifications in browser settings to receive new delivery alerts.'
        );
      }
    });

    return () => {
      cancelled = true;
    };
  }, [partner?.id, partner?.phone, isOnline]);

  const hasActivePickedUpOrder = useMemo(() => {
    if (!partner?.id) return false;
    return orders.some(
      (o) =>
        o.status === 'picked_up' &&
        o.rider_response === 'accepted' &&
        (o.deliveryPartnerId === partner.id || o.rider?.phone === partner.phone)
    );
  }, [orders, partner?.id, partner?.phone]);

  // Broadcast live rider GPS every 10s while carrying an accepted picked_up order & online
  useEffect(() => {
    if (!partner?.id || !isOnline || !hasActivePickedUpOrder) {
      setLocationError('');
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationError('Location is off. Turn on location so the customer can track you.');
      return;
    }

    const partnerId = partner.id;
    let cancelled = false;
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        if (cancelled) return;
        setLocationError('');
        const now = Date.now();
        if (now - lastLocationSentRef.current < 10_000) return;
        lastLocationSentRef.current = now;
        void updateDeliveryPartnerLocationInSupabase(
          partnerId,
          pos.coords.latitude,
          pos.coords.longitude
        );
      },
      (err) => {
        if (cancelled) return;
        if (err.code === err.PERMISSION_DENIED || err.code === err.POSITION_UNAVAILABLE) {
          setLocationError('Location is off. Turn on location so the customer can track you.');
        } else {
          setLocationError('Location is off. Turn on location so the customer can track you.');
        }
      },
      { enableHighAccuracy: true, maximumAge: 5_000, timeout: 15_000 }
    );

    return () => {
      cancelled = true;
      navigator.geolocation.clearWatch(watchId);
    };
  }, [partner?.id, isOnline, hasActivePickedUpOrder]);

  // Keep toggle in sync with `partner.is_online` and fetch fresh DB status on reopen
  useEffect(() => {
    if (!partner?.id) {
      setIsOnline(false);
      return;
    }
    setIsOnline(Boolean(partner.is_online));

    let cancelled = false;
    void fetchDeliveryPartnerOnlineStatus(partner.id).then((res) => {
      if (cancelled) return;
      if (res.ok && res.isOnline !== undefined) {
        setIsOnline(res.isOnline);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [partner?.id, partner?.is_online]);

  const handleToggleOnline = async () => {
    if (!partner?.id || isTogglingOnline) return;
    const prev = isOnline;
    const next = !prev;
    setOnlineError('');
    setIsOnline(next);
    setIsTogglingOnline(true);
    try {
      const res = await setDeliveryPartnerOnlineStatus(partner.id, next);
      if (!res.ok) {
        setIsOnline(prev);
        setOnlineError(res.errorMessage || 'Failed to update status. Please try again.');
        return;
      }
      setIsOnline(res.isOnline ?? next);
    } catch (err) {
      setIsOnline(prev);
      setOnlineError(
        err instanceof Error ? err.message : 'Failed to update status. Please try again.'
      );
    } finally {
      setIsTogglingOnline(false);
    }
  };

  const loadTodaySummary = useCallback(async () => {
    setIsLoadingSummary(true);
    try {
      const res = await fetchDeliveryPartnerTodaySummary({
        deliveryPartnerId: activePartnerId,
      });
      if (res.ok) {
        setTodaySummary(res.data);
      }
    } finally {
      setIsLoadingSummary(false);
    }
  }, [activePartnerId]);

  const deliveredCountTrigger = useMemo(
    () => orders.filter((o) => o.status === 'delivered').length,
    [orders]
  );

  useEffect(() => {
    if (!activePartnerId && !isAdmin) return;
    void loadTodaySummary();
  }, [activePartnerId, isAdmin, deliveredCountTrigger, loadTodaySummary]);

  const [respondingState, setRespondingState] = useState<{
    orderId: string;
    action: 'accepted' | 'declined';
  } | null>(null);
  const [assignmentErrors, setAssignmentErrors] = useState<Record<string, string>>({});

  const handleAssignmentResponse = async (
    orderId: string,
    response: 'accepted' | 'declined'
  ) => {
    if (respondingState) return;
    setAssignmentErrors((prev) => {
      if (!prev[orderId]) return prev;
      const next = { ...prev };
      delete next[orderId];
      return next;
    });
    setRespondingState({ orderId, action: response });
    try {
      const res = await respondToRiderAssignment(orderId, response);
      if (!res.ok) {
        setAssignmentErrors((prev) => ({
          ...prev,
          [orderId]: res.errorMessage || 'Failed to update assignment. Please try again.',
        }));
      }
    } catch (err) {
      setAssignmentErrors((prev) => ({
        ...prev,
        [orderId]:
          err instanceof Error
            ? err.message
            : 'Failed to update assignment. Please try again.',
      }));
    } finally {
      setRespondingState(null);
    }
  };

  const newAssignments = useMemo(() => {
    return orders.filter((o) => {
      if (o.status === 'delivered' || o.status === 'cancelled') return false;
      if (o.rider_response !== 'pending') return false;
      if (!o.deliveryPartnerId) return false;
      if (isAdmin) return true;
      if (!partner) return false;
      return o.deliveryPartnerId === partner.id;
    });
  }, [orders, partner, isAdmin]);

  const myOrders = useMemo(() => {
    const pendingIds = new Set(newAssignments.map((o) => o.id));
    return orders.filter((o) => {
      if (filterMode === 'assigned') {
        // Pending assignments are shown exclusively in the "New Assignment" section above
        if (pendingIds.has(o.id)) return false;

        // Show ALL `ready` orders awaiting pickup + this rider's assigned `accepted`/`preparing`/`picked_up` orders
        if (o.status === 'ready') return true;
        if (
          o.status === 'accepted' ||
          o.status === 'preparing' ||
          o.status === 'picked_up'
        ) {
          if (isAdmin) return true;
          if (!partner) return o.status === 'picked_up';
          return (
            o.deliveryPartnerId === partner.id ||
            (o.status === 'picked_up' &&
              (!o.deliveryPartnerId || o.rider?.phone === partner.phone))
          );
        }
        return false;
      }

      // Completed tab (`delivered` / `cancelled`)
      if (o.status !== 'delivered' && o.status !== 'cancelled') return false;
      if (isAdmin) return true;
      if (!partner) return true;
      return o.deliveryPartnerId === partner.id || o.rider?.phone === partner.phone;
    });
  }, [orders, partner, isAdmin, filterMode, newAssignments]);

  const handleLogout = () => {
    void signOutAuth();
  };

  const openMandatoryRatingModal = (order: Order, nextStatus: 'delivered' | 'cancelled') => {
    setRatingModal({ order, nextStatus });
    setDeliveryOtpInput('');
    setCustStars(nextStatus === 'delivered' ? 5 : 1);
    setCustReason(nextStatus === 'delivered' ? 'Smooth delivery' : '');
    setRatingError('');
  };

  const handleSubmitCustomerRating = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ratingModal) return;

    const cleanOtp = deliveryOtpInput.replace(/\D/g, '').slice(0, 4);
    if (ratingModal.nextStatus === 'delivered' && cleanOtp.length !== 4) {
      setRatingError('Please enter the 4-digit Delivery OTP provided by the customer.');
      return;
    }

    const cleanReason = sanitizeText(custReason, 200);
    if (!cleanReason) {
      setRatingError('Please choose or enter a reason.');
      return;
    }
    setRatingError('');
    setIsSubmitting(true);
    try {
      const res = await submitDeliveryCustomerRating({
        orderId: ratingModal.order.id,
        deliveryPartnerId: partner?.id ?? ratingModal.order.deliveryPartnerId ?? '',
        rating: sanitizeRating(custStars),
        reason: cleanReason,
        nextStatus: ratingModal.nextStatus,
        otp: ratingModal.nextStatus === 'delivered' ? cleanOtp : null,
      });
      if (!res.ok) {
        setRatingError(res.errorMessage || 'Invalid Delivery OTP. Please verify with customer.');
        return;
      }
      setRatingModal(null);
      setDeliveryOtpInput('');
      void loadTodaySummary();
    } finally {
      setIsSubmitting(false);
    }
  };

  // ==================== UNLINKED RIDER PROFILE NOTICE ====================
  if (!partner && !isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md card-surface rounded-2xl p-6 space-y-4">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#6B7280] hover:text-[#111827]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Customer App
          </Link>
          <div className="w-11 h-11 rounded-xl bg-[#F0FDF4] text-[#15803D] border border-green-100 flex items-center justify-center">
            <Bike className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-heading text-[19px] font-bold text-[#111827]">
              Rider Profile Not Linked
            </h1>
            <p className="text-[13px] text-[#6B7280] mt-1 leading-relaxed">
              Your account has <span className="font-mono font-semibold">delivery_partner</span>{' '}
              role, but no <span className="font-mono font-semibold">delivery_partner_id</span> is
              linked in <span className="font-mono">public.profiles</span> yet. Ask Admin to
              link your rider profile.
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full py-2.5 rounded-xl border border-[#E8ECF0] hover:bg-[#F5F7FA] text-[13px] font-semibold text-[#111827]"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  const displayName = partner?.name ?? 'Admin Dispatch View';
  const displayRating = partner ? partner.avgRating.toFixed(1) : '5.0';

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
                  {displayName}
                </h1>
                <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[#15803D] bg-[#F0FDF4] px-2 py-0.5 rounded-full">
                  <Star className="w-3 h-3 fill-[#15803D] text-[#15803D]" />
                  {displayRating}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {partner && (
              <div className="flex items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full border ${
                    isOnline
                      ? 'bg-[#F0FDF4] text-[#15803D] border-green-200'
                      : 'bg-[#F5F7FA] text-[#6B7280] border-[#E8ECF0]'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      isOnline ? 'bg-[#15803D]' : 'bg-slate-400'
                    }`}
                  />
                  {isOnline ? 'Online' : 'Offline'}
                </span>

                <button
                  type="button"
                  role="switch"
                  aria-checked={isOnline}
                  aria-label="Toggle Online or Offline availability"
                  disabled={isTogglingOnline}
                  onClick={() => void handleToggleOnline()}
                  className={`px-3 py-1.5 rounded-full text-[12px] font-semibold border inline-flex items-center gap-1.5 transition disabled:opacity-60 ${
                    isOnline
                      ? 'bg-[#15803D] hover:bg-[#166534] text-white border-[#15803D]'
                      : 'bg-white hover:bg-[#F5F7FA] text-[#111827] border-[#E8ECF0]'
                  }`}
                >
                  {isTogglingOnline && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {isTogglingOnline
                      ? 'Saving...'
                      : isOnline
                      ? 'Go Offline'
                      : 'Go Online'}
                  </span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={async () => {
                setIsRefreshing(true);
                await Promise.all([refreshOrdersFromSupabase(), loadTodaySummary()]);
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

        {onlineError && (
          <p
            role="alert"
            className="mt-2.5 text-[12px] font-medium text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-3 py-2"
          >
            {onlineError}
          </p>
        )}

        {locationError && (
          <p
            role="status"
            className="mt-2.5 text-[12px] font-medium text-[#92400E] bg-[#FFFBEB] border border-amber-200 rounded-xl px-3 py-2"
          >
            {locationError}
          </p>
        )}

        {pushNotice && (
          <p
            role="status"
            className="mt-2.5 text-[12px] font-medium text-[#6B7280] bg-[#F5F7FA] border border-[#E8ECF0] rounded-xl px-3 py-2"
          >
            {pushNotice}
          </p>
        )}
      </header>

      <div className="p-4 lg:p-6 space-y-4">
        {/* Today's Summary (Live Supabase Query for Delivered Orders Today) */}
        <section className="card-surface rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-[#EA580C]" />
              <h2 className="font-heading text-[15px] font-bold text-[#111827]">
                Today&apos;s Summary
              </h2>
              <span className="text-[11px] font-medium text-[#6B7280]">
                •{' '}
                {new Date().toLocaleDateString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {isLoadingSummary && (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#EA580C]" />
              )}
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#F0FDF4] text-[#15803D] border border-green-200/70">
                {activePartnerId ? 'My Deliveries Today' : 'All Riders Today'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Total Deliveries Completed */}
            <div className="rounded-xl bg-[#F5F7FA] border border-[#E8ECF0] p-3.5 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-[#6B7280]">Deliveries Completed</p>
                <p className="font-heading text-[22px] font-extrabold text-[#111827] tabular-nums mt-0.5 leading-tight">
                  {todaySummary.deliveriesCompleted}
                </p>
                <p className="text-[10px] text-[#6B7280] mt-1">Delivered orders today</p>
              </div>
              <div className="w-9 h-9 rounded-xl bg-[#F0FDF4] text-[#15803D] border border-green-200/70 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-4 h-4" />
              </div>
            </div>

            {/* Total Delivery Fee Earned */}
            <div className="rounded-xl bg-[#F5F7FA] border border-[#E8ECF0] p-3.5 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-[#6B7280]">Delivery Fee Earned</p>
                <p className="font-heading text-[22px] font-extrabold text-[#15803D] tabular-nums mt-0.5 leading-tight">
                  ₹{todaySummary.deliveryFeeEarned}
                </p>
                <p className="text-[10px] text-[#6B7280] mt-1">Today&apos;s delivery earnings</p>
              </div>
              <div className="w-9 h-9 rounded-xl bg-[#FFF7ED] text-[#EA580C] border border-orange-200/70 flex items-center justify-center shrink-0">
                <IndianRupee className="w-4 h-4" />
              </div>
            </div>

            {/* Total COD Cash Collected (Cash-in-Hand to Settle with Admin) */}
            <div className="rounded-xl bg-[#FFF7ED]/60 border border-orange-200/80 p-3.5 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#9A3412]">COD Cash Collected</p>
                <p className="font-heading text-[22px] font-extrabold text-[#111827] tabular-nums mt-0.5 leading-tight">
                  ₹{todaySummary.codCashCollected}
                </p>
                <p className="text-[10px] font-medium text-[#9A3412]/90 mt-1">
                  Cash-in-hand to settle with Admin
                  {todaySummary.codOrdersCount > 0
                    ? ` (${todaySummary.codOrdersCount} COD)`
                    : ''}
                </p>
              </div>
              <div className="w-9 h-9 rounded-xl bg-white text-[#EA580C] border border-orange-200 flex items-center justify-center shrink-0">
                <Banknote className="w-4 h-4" />
              </div>
            </div>
          </div>
        </section>

        {/* Cafe Pickup Navigation Card (Google Maps Link for Riders) */}
        <div className="card-surface rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#FFF7ED] text-[#EA580C] border border-orange-100 flex items-center justify-center shrink-0">
              <MapPin className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#EA580C]">
                Cafe Pickup Point
              </p>
              <p className="font-heading text-[14px] font-bold text-[#111827] truncate">
                {activeCafeStore.name.en === 'Asho Town Cafe'
                  ? 'ChahaChillum Cafe'
                  : activeCafeStore.name.en}
              </p>
              <p className="text-[12px] text-[#6B7280] truncate">
                {activeCafeStore.address.en} •{' '}
                <span className="font-mono text-[11px]">
                  {activeCafeCoords.lat}, {activeCafeCoords.lng}
                </span>
              </p>
            </div>
          </div>

          <a
            href={buildGoogleMapsUrl(activeCafeCoords.lat, activeCafeCoords.lng)}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 px-3.5 py-2 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-[12px] font-semibold inline-flex items-center gap-1.5 transition"
          >
            <Navigation className="w-3.5 h-3.5" />
            <span>View on Google Maps</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>

        {/* New Assignment Section (rider_response === 'pending') */}
        {newAssignments.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-heading text-[15px] font-bold text-[#111827] flex items-center gap-2">
                <span className="inline-flex h-2.5 w-2.5 rounded-full bg-[#EA580C] animate-pulse" />
                <span>New Assignment ({newAssignments.length})</span>
              </h2>
              <span className="text-[11px] font-semibold text-[#C2410C]">
                Action required
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {newAssignments.map((order) => {
                const isAccepting =
                  respondingState?.orderId === order.id &&
                  respondingState.action === 'accepted';
                const isDeclining =
                  respondingState?.orderId === order.id &&
                  respondingState.action === 'declined';
                const isBusy = isAccepting || isDeclining;
                const rowError = assignmentErrors[order.id];

                return (
                  <div
                    key={order.id}
                    className="card-surface rounded-2xl p-4 border-[#EA580C] bg-[#FFF7ED]/35 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-heading text-[14px] font-bold text-[#111827]">
                            {order.id}
                          </span>
                          <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-[#FFF7ED] text-[#C2410C] border border-orange-200">
                            New Assignment
                          </span>
                          <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-white text-[#6B7280] border border-[#E8ECF0]">
                            {order.status.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#6B7280] mt-1">
                          Pickup: {order.storeName.en}
                        </p>
                      </div>
                      <span className="font-heading text-[16px] font-bold text-[#111827] tabular-nums">
                        ₹{order.total}
                      </span>
                    </div>

                    <div className="bg-white rounded-xl border border-[#E8ECF0] p-3 space-y-1 text-[12px]">
                      <p className="font-semibold text-[#111827]">
                        {order.customerName} • {order.customerPhone}
                      </p>
                      <p className="text-[#6B7280] flex items-start gap-1">
                        <MapPin className="w-3.5 h-3.5 text-[#EA580C] shrink-0 mt-0.5" />
                        <span>
                          <strong className="text-[#111827]">
                            {order.addressName || order.villageName.en}
                          </strong>{' '}
                          — {order.landmark}
                        </span>
                      </p>
                      <p className="text-[#6B7280] pt-1 border-t border-[#E8ECF0]">
                        {order.items.map((i) => `${i.name.en} ×${i.quantity}`).join(', ')}
                      </p>
                    </div>

                    {rowError && (
                      <p
                        role="alert"
                        className="text-[12px] font-medium text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-3 py-2"
                      >
                        {rowError}
                      </p>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleAssignmentResponse(order.id, 'accepted')}
                        className="py-2.5 px-3 rounded-xl bg-[#15803D] hover:bg-[#166534] disabled:opacity-60 text-white text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition"
                      >
                        {isAccepting ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4" />
                        )}
                        <span>{isAccepting ? 'Accepting...' : 'Accept'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleAssignmentResponse(order.id, 'declined')}
                        className="py-2.5 px-3 rounded-xl bg-white hover:bg-[#FEF2F2] disabled:opacity-60 border border-[#FECACA] text-[#DC2626] text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition"
                      >
                        {isDeclining ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <XCircle className="w-4 h-4" />
                        )}
                        <span>{isDeclining ? 'Declining...' : 'Decline'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {myOrders.length === 0 ? (
          <div className="card-surface rounded-2xl p-10 text-center space-y-1.5">
            <Package className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-[13px] font-semibold text-[#111827]">
              {filterMode === 'assigned'
                ? 'No active deliveries assigned right now'
                : 'No completed deliveries yet'}
            </p>
            <p className="text-[12px] text-[#6B7280]">
              Orders marked Ready for Pickup by the cafe appear here live for pickup & delivery.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {myOrders.map((order) => {
              const cust = getCustomerByPhone(order.customerPhone);
              const isDefaulter = Boolean(cust?.isDefaulter);
              const isUpiPaid = order.paymentMode === 'upi' && order.paymentStatus === 'paid';
              const navLat = order.customerLat ?? null;
              const navLng = order.customerLng ?? null;
              const assignedPartner = order.deliveryPartnerId
                ? deliveryPartners.find((dp) => dp.id === order.deliveryPartnerId)
                : undefined;
              const waPartner = order.rider?.name
                ? { name: order.rider.name, phone: order.rider.phone }
                : assignedPartner
                ? { name: assignedPartner.name, phone: assignedPartner.phone }
                : partner && order.status !== 'pending'
                ? { name: partner.name, phone: partner.phone }
                : null;

              return (
                <div
                  key={order.id}
                  className="card-surface rounded-2xl p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-3">
                    {order.scheduledFor && (
                      <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-3 py-2 text-[12px] font-bold text-indigo-800 flex items-center gap-2">
                        <CalendarClock className="w-4 h-4 shrink-0 text-indigo-600" />
                        <span>SCHEDULED DELIVERY: {formatScheduledFor(order.scheduledFor)}</span>
                      </div>
                    )}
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
                        <div className="flex items-center gap-2 flex-wrap mt-0.5">
                          <p className="text-[11px] text-[#6B7280]">
                            Pickup: {order.storeName.en}
                          </p>
                          <a
                            href={buildGoogleMapsUrl(activeCafeCoords.lat, activeCafeCoords.lng)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[11px] font-semibold text-[#EA580C] hover:underline inline-flex items-center gap-0.5"
                          >
                            <MapPin className="w-3 h-3" />
                            <span>Pickup Map</span>
                          </a>
                        </div>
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
                          <strong className="text-[#111827]">
                            {order.addressName || order.villageName.en}
                          </strong>{' '}
                          — {order.landmark}
                        </span>
                      </p>

                      {/* Clickable Google Maps Navigation Link using Customer's Live GPS Coordinates */}
                      {navLat != null && navLng != null && (
                        <a
                          href={buildGoogleMapsUrl(navLat, navLng)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1.5 w-full py-2 px-3 rounded-lg bg-white hover:bg-[#FFF7ED] border border-orange-200 text-[#C2410C] text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition"
                        >
                          <Navigation className="w-3.5 h-3.5" />
                          <span>Navigate to Customer (Live GPS)</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>

                    <p className="text-[12px] text-[#6B7280]">
                      {order.items.map((i) => `${i.name.en} ×${i.quantity}`).join(', ')}
                    </p>

                    <a
                      href={buildCustomerStatusUpdateUrl(order, waPartner)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2 rounded-xl bg-[#25D366] hover:bg-[#1EBE5A] text-white text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>Send WhatsApp Update</span>
                    </a>
                  </div>

                  {order.status !== 'delivered' && order.status !== 'cancelled' && (
                    <div className="space-y-2 pt-2 border-t border-[#E8ECF0]">
                      {order.status === 'ready' && order.rider_response === 'accepted' ? (
                        <button
                          type="button"
                          onClick={() => void deliveryPartnerUpdateStatus(order.id, 'picked_up')}
                          className="w-full py-2.5 px-3 rounded-xl bg-[#111827] hover:bg-slate-800 text-white text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition"
                        >
                          <Bike className="w-4 h-4" />
                          <span>Mark Picked Up</span>
                        </button>
                      ) : order.status === 'picked_up' ? (
                        <button
                          type="button"
                          onClick={() => openMandatoryRatingModal(order, 'delivered')}
                          className="w-full py-2.5 px-3 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Mark Delivered</span>
                        </button>
                      ) : (
                        <div className="w-full py-2 px-3 rounded-xl bg-[#FFF7ED] border border-orange-200 text-[#C2410C] text-[11px] font-semibold text-center">
                          {order.status === 'ready'
                            ? order.rider_response === 'pending'
                              ? 'Accept assignment above to pick up'
                              : 'Waiting for rider to accept assignment'
                            : 'Waiting for cafe to mark Ready for Pickup'}
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => openMandatoryRatingModal(order, 'cancelled')}
                        className="w-full py-1.5 px-3 rounded-xl bg-[#FEF2F2] hover:bg-red-100 border border-[#FECACA] text-[#991B1B] text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Customer Refused / Cancel</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Delivery OTP Verification + Mandatory Customer Rating Modal */}
      {ratingModal && (
        <div className="fixed inset-0 z-50 bg-[#111827]/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-[440px] bg-white rounded-t-3xl sm:rounded-2xl shadow-xl border border-[#E8ECF0] overflow-hidden max-h-[92vh] overflow-y-auto">
            <div className="px-5 py-4 border-b border-[#E8ECF0] flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#EA580C]">
                  {ratingModal.nextStatus === 'delivered'
                    ? 'OTP Verification & Customer Rating'
                    : 'Mandatory Customer Rating'}
                </p>
                <h2 className="font-heading text-[16px] font-bold text-[#111827]">
                  {ratingModal.nextStatus === 'delivered'
                    ? `Verify Delivery OTP • ${ratingModal.order.id}`
                    : `Cancelled / Refused • ${ratingModal.order.id}`}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setRatingModal(null);
                  setDeliveryOtpInput('');
                }}
                className="w-8 h-8 rounded-full bg-[#F5F7FA] flex items-center justify-center text-[#111827]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmitCustomerRating(e)} className="p-5 space-y-4">
              {ratingModal.nextStatus === 'delivered' && (
                <div className="rounded-2xl bg-[#FFF7ED] border border-orange-200 p-4 space-y-2.5">
                  <div className="flex items-center gap-2 text-[#C2410C]">
                    <KeyRound className="w-4 h-4 shrink-0" />
                    <label
                      htmlFor="delivery-otp-input"
                      className="text-[12px] font-bold uppercase tracking-wide"
                    >
                      Enter Customer&apos;s 4-Digit Delivery OTP *
                    </label>
                  </div>
                  <p className="text-[11px] text-[#9A3412] leading-snug">
                    Ask <strong className="text-[#111827]">{ratingModal.order.customerName}</strong> for
                    the 4-digit OTP shown on their My Orders screen before handing over the order.
                  </p>
                  <input
                    id="delivery-otp-input"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    autoFocus
                    required
                    maxLength={4}
                    pattern="\d{4}"
                    value={deliveryOtpInput}
                    onChange={(e) => {
                      setDeliveryOtpInput(e.target.value.replace(/\D/g, '').slice(0, 4));
                      setRatingError('');
                    }}
                    placeholder="• • • •"
                    className="w-full rounded-xl border-2 border-orange-300 bg-white px-4 py-3 text-center font-mono text-[24px] font-extrabold tracking-[0.45em] text-[#111827] placeholder:tracking-[0.35em] placeholder:text-slate-300 focus:outline-none focus:border-[#EA580C]"
                  />
                </div>
              )}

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
                disabled={
                  isSubmitting ||
                  (ratingModal.nextStatus === 'delivered' && deliveryOtpInput.length !== 4)
                }
                className={`w-full py-3 rounded-xl text-white font-semibold text-[14px] transition disabled:opacity-55 ${
                  ratingModal.nextStatus === 'delivered'
                    ? 'bg-[#15803D] hover:bg-[#166534]'
                    : 'bg-[#DC2626] hover:bg-red-700'
                }`}
              >
                {isSubmitting
                  ? ratingModal.nextStatus === 'delivered'
                    ? 'Verifying OTP...'
                    : 'Saving...'
                  : ratingModal.nextStatus === 'delivered'
                  ? `Verify OTP & Mark Delivered (${custStars}★)`
                  : `Submit ${custStars}★ & Mark Cancelled`}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { Bell, BellOff, BellRing, Loader2 } from 'lucide-react';
import {
  getCurrentPushSubscription,
  getNotificationPermission,
  isPushSupported,
  isVapidConfigured,
  PushSubscriberRole,
  subscribeToPushNotifications,
  unsubscribeFromPushNotifications,
} from '../utils/pushNotifications';
import { useApp } from '../context/AppContext';

interface PushNotificationToggleProps {
  role: PushSubscriberRole;
  phone?: string | null;
  storeId?: string | null;
  compact?: boolean;
  title?: string;
  description?: string;
}

export const PushNotificationToggle: React.FC<PushNotificationToggleProps> = ({
  role,
  phone,
  storeId,
  compact = false,
  title,
  description,
}) => {
  const { showToast } = useApp();
  const [supported] = useState<boolean>(() => isPushSupported());
  const [isSubscribed, setIsSubscribed] = useState<boolean>(false);
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    getNotificationPermission()
  );
  const [isBusy, setIsBusy] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  useEffect(() => {
    if (!supported) return;
    let cancelled = false;
    void getCurrentPushSubscription().then((sub) => {
      if (cancelled) return;
      setIsSubscribed(Boolean(sub));
      setPermission(getNotificationPermission());
    });
    return () => {
      cancelled = true;
    };
  }, [supported]);

  // Keep Supabase row synced when phone/storeId/role updates for an already-subscribed browser
  useEffect(() => {
    if (!supported || !isSubscribed || permission !== 'granted' || !isVapidConfigured()) return;
    void subscribeToPushNotifications({ role, phone, storeId });
  }, [supported, isSubscribed, permission, role, phone, storeId]);

  if (!supported) return null;

  const handleToggle = async () => {
    setErrorMsg('');
    setIsBusy(true);
    try {
      if (isSubscribed) {
        const res = await unsubscribeFromPushNotifications();
        if (!res.ok) {
          setErrorMsg(res.errorMessage || 'Could not disable notifications.');
          return;
        }
        setIsSubscribed(false);
        showToast('Background push alerts turned off.');
      } else {
        const res = await subscribeToPushNotifications({ role, phone, storeId });
        setPermission(getNotificationPermission());
        if (!res.ok) {
          setErrorMsg(res.errorMessage || 'Could not enable push alerts.');
          return;
        }
        setIsSubscribed(true);
        showToast('Background push alerts enabled! You will be notified even when tab is closed.');
      }
    } finally {
      setIsBusy(false);
    }
  };

  if (compact) {
    return (
      <button
        type="button"
        disabled={isBusy}
        onClick={() => void handleToggle()}
        title={
          isSubscribed
            ? 'Background push notifications active (click to disable)'
            : 'Enable background push notifications'
        }
        className={`px-3 py-1.5 rounded-full text-[12px] font-semibold border inline-flex items-center gap-1.5 transition disabled:opacity-60 ${
          isSubscribed
            ? 'bg-[#F0FDF4] text-[#15803D] border-green-200'
            : 'bg-[#FFF7ED] text-[#C2410C] border-orange-200 hover:bg-orange-100'
        }`}
      >
        {isBusy ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : isSubscribed ? (
          <BellRing className="w-3.5 h-3.5" />
        ) : (
          <Bell className="w-3.5 h-3.5" />
        )}
        <span>{isSubscribed ? 'Push On' : 'Enable Push'}</span>
      </button>
    );
  }

  return (
    <section className="card-surface rounded-2xl p-4 space-y-2.5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div
            className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
              isSubscribed
                ? 'bg-[#F0FDF4] text-[#15803D] border-green-200'
                : 'bg-[#FFF7ED] text-[#EA580C] border-orange-200'
            }`}
          >
            {isSubscribed ? <BellRing className="w-4 h-4" /> : <Bell className="w-4 h-4" />}
          </div>
          <div className="min-w-0">
            <h2 className="font-heading text-[14px] font-bold text-[#111827] leading-tight">
              {title || 'Live Push Notifications'}
            </h2>
            <p className="text-[11px] text-[#6B7280] mt-0.5 leading-snug">
              {description ||
                'Get instant order alerts on your phone even when the browser tab is closed.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={isBusy}
          onClick={() => void handleToggle()}
          className={`shrink-0 px-3.5 py-2 rounded-xl text-[12px] font-semibold inline-flex items-center gap-1.5 transition disabled:opacity-60 ${
            isSubscribed
              ? 'border border-[#E8ECF0] bg-[#F5F7FA] hover:bg-slate-100 text-[#111827]'
              : 'bg-[#EA580C] hover:bg-[#C2410C] text-white'
          }`}
        >
          {isBusy ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : isSubscribed ? (
            <BellOff className="w-3.5 h-3.5" />
          ) : (
            <Bell className="w-3.5 h-3.5" />
          )}
          <span>{isSubscribed ? 'Turn Off' : 'Enable'}</span>
        </button>
      </div>

      {permission === 'denied' && (
        <p className="text-[11px] text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-3 py-2">
          Notifications are blocked in your browser settings. Allow notifications for this site and
          tap Enable again.
        </p>
      )}

      {errorMsg && permission !== 'denied' && (
        <p className="text-[11px] text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-3 py-2">
          {errorMsg}
        </p>
      )}
    </section>
  );
};

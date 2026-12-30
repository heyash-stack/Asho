import { supabase } from '../lib/supabase';
import { sanitizePhone } from './sanitize';

export type PushSubscriberRole = 'admin' | 'cafe_owner' | 'customer' | 'rider';

const VAPID_PUBLIC_KEY = (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined)?.trim();

/**
 * Checks whether the current browser supports Service Workers + Web Push + Notifications.
 */
export function isPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export function isVapidConfigured(): boolean {
  return Boolean(VAPID_PUBLIC_KEY && VAPID_PUBLIC_KEY.length > 20);
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!isPushSupported()) return 'unsupported';
  return Notification.permission;
}

/**
 * Converts a URL-safe base64 VAPID public key into a Uint8Array for PushManager.subscribe().
 */
export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

/**
 * Uses the active root PWA Service Worker (which imports `/service-worker.js`),
 * or registers `/service-worker.js` directly if no SW is registered yet.
 */
export async function getPushServiceWorkerRegistration(): Promise<ServiceWorkerRegistration> {
  let reg = await navigator.serviceWorker.getRegistration('/');
  if (!reg) {
    reg = await navigator.serviceWorker.register('/service-worker.js', { scope: '/' });
  }
  await navigator.serviceWorker.ready;
  return reg;
}

export async function getCurrentPushSubscription(): Promise<PushSubscription | null> {
  if (!isPushSupported()) return null;
  try {
    const reg = await navigator.serviceWorker.getRegistration('/');
    if (!reg) return null;
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  }
}

/**
 * Requests browser Notification permission, subscribes via Web Push VAPID public key,
 * and saves the push subscription token to Supabase `public.push_subscriptions`.
 */
export async function subscribeToPushNotifications(params: {
  role: PushSubscriberRole;
  phone?: string | null;
  storeId?: string | null;
  deliveryPartnerId?: string | null;
}): Promise<{ ok: boolean; permission?: NotificationPermission; errorMessage?: string }> {
  if (!isPushSupported()) {
    return {
      ok: false,
      errorMessage: 'Web Push notifications are not supported in this browser.',
    };
  }

  if (typeof window !== 'undefined' && !window.isSecureContext) {
    return {
      ok: false,
      errorMessage: 'Push notifications require HTTPS (or localhost).',
    };
  }

  if (!VAPID_PUBLIC_KEY) {
    return {
      ok: false,
      errorMessage: 'Missing VITE_VAPID_PUBLIC_KEY in environment variables.',
    };
  }

  if (!supabase) {
    return {
      ok: false,
      errorMessage: 'Supabase client is not configured.',
    };
  }

  try {
    let permission = Notification.permission;
    if (permission === 'default') {
      permission = await Notification.requestPermission();
    }

    if (permission !== 'granted') {
      return {
        ok: false,
        permission,
        errorMessage:
          permission === 'denied'
            ? 'Notification permission was blocked. Please enable notifications in browser settings.'
            : 'Notification permission was not granted.',
      };
    }

    const registration = await getPushServiceWorkerRegistration();
    let subscription = await registration.pushManager.getSubscription();

    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
      });
    }

    const subJson = subscription.toJSON();
    if (!subJson?.endpoint) {
      return {
        ok: false,
        permission,
        errorMessage: 'Browser returned an invalid push subscription endpoint.',
      };
    }

    const cleanPhone = params.phone ? sanitizePhone(params.phone) : '';

    let { error } = await supabase.rpc('upsert_push_subscription', {
      p_subscription: subJson,
      p_phone: cleanPhone.length === 10 ? cleanPhone : null,
      p_role: params.role,
      p_store_id: params.storeId ?? null,
      p_delivery_partner_id: params.deliveryPartnerId ?? null,
    });

    // Safe fallback if the 5-param RPC migration hasn't been run yet
    if (error && error.message.toLowerCase().includes('p_delivery_partner_id')) {
      const legacy = await supabase.rpc('upsert_push_subscription', {
        p_subscription: subJson,
        p_phone: cleanPhone.length === 10 ? cleanPhone : null,
        p_role: params.role,
        p_store_id: params.storeId ?? null,
      });
      error = legacy.error;
    }

    if (error) {
      return {
        ok: false,
        permission,
        errorMessage: error.message,
      };
    }

    return { ok: true, permission };
  } catch (err) {
    return {
      ok: false,
      errorMessage:
        err instanceof Error ? err.message : 'Unable to enable push notifications right now.',
    };
  }
}

/**
 * Unsubscribes the current browser from Web Push and removes the record from Supabase.
 */
export async function unsubscribeFromPushNotifications(): Promise<{
  ok: boolean;
  errorMessage?: string;
}> {
  if (!isPushSupported()) return { ok: true };

  try {
    const sub = await getCurrentPushSubscription();
    if (!sub) return { ok: true };

    const endpoint = sub.endpoint;
    if (supabase && endpoint) {
      await supabase.rpc('delete_push_subscription', { p_endpoint: endpoint });
    }
    await sub.unsubscribe();
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      errorMessage:
        err instanceof Error ? err.message : 'Unable to disable push notifications right now.',
    };
  }
}

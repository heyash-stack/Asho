// Supabase Edge Function: `send-push-notification`
// Deploy with: supabase functions deploy send-push-notification --no-verify-jwt
//
// Required Supabase Edge Function Secrets:
//   - SUPABASE_URL               (auto-injected by Supabase)
//   - SUPABASE_SERVICE_ROLE_KEY  (auto-injected by Supabase)
//   - VAPID_PUBLIC_KEY
//   - VAPID_PRIVATE_KEY
//   - VAPID_SUBJECT              (e.g. mailto:ashisharya9611@gmail.com)
//   - PUSH_WEBHOOK_SECRET        (shared random secret set in your Database Webhook header)

import { createClient } from 'npm:@supabase/supabase-js@2.49.1';
import webpush from 'npm:web-push@3.6.7';

interface OrderRecord {
  id: string;
  user_id?: string | null;
  store_id?: string | null;
  customer_name?: string | null;
  customer_phone?: string | null;
  address_name?: string | null;
  village_name_en?: string | null;
  landmark?: string | null;
  payment_mode?: string | null;
  total?: number | null;
  status?: string | null;
  delivery_otp?: string | null;
}

interface WebhookPayload {
  type: 'INSERT' | 'UPDATE' | 'DELETE';
  table: string;
  schema?: string;
  record: OrderRecord | null;
  old_record?: OrderRecord | null;
}

interface PushSubRow {
  id: string;
  role: 'admin' | 'cafe_owner' | 'customer';
  endpoint: string;
  subscription: webpush.PushSubscription;
}

interface NotificationPayload {
  title: string;
  body: string;
  url: string;
  orderId: string;
  tag: string;
  requireInteraction?: boolean;
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-webhook-secret',
};

function sanitizePhone10(raw?: string | null): string {
  return (raw ?? '').replace(/\D/g, '').slice(-10);
}

function buildCustomerStatusNotification(order: OrderRecord): NotificationPayload | null {
  const status = (order.status ?? '').toLowerCase();
  const otpSuffix = order.delivery_otp ? ` Delivery OTP: ${order.delivery_otp}.` : '';

  switch (status) {
    case 'accepted':
      return {
        title: `Order Accepted • ${order.id}`,
        body: 'ChahaChillum Cafe accepted your order and is getting it ready!',
        url: '/account',
        orderId: order.id,
        tag: `asho-status-${order.id}`,
      };
    case 'preparing':
      return {
        title: `Preparing Your Order • ${order.id}`,
        body: 'Your fresh order is being prepared in the cafe kitchen.',
        url: '/account',
        orderId: order.id,
        tag: `asho-status-${order.id}`,
      };
    case 'picked_up':
    case 'out_for_delivery':
      return {
        title: `Out for Delivery • ${order.id}`,
        body: `Your delivery partner is on the way!${otpSuffix}`,
        url: '/account',
        orderId: order.id,
        tag: `asho-status-${order.id}`,
        requireInteraction: true,
      };
    case 'delivered':
      return {
        title: `Order Delivered • ${order.id}`,
        body: 'Your Asho order has been delivered. Enjoy your meal & rate your rider!',
        url: '/account',
        orderId: order.id,
        tag: `asho-status-${order.id}`,
      };
    case 'cancelled':
      return {
        title: `Order Cancelled • ${order.id}`,
        body: 'Your order was cancelled. Open My Orders for details or support.',
        url: '/account',
        orderId: order.id,
        tag: `asho-status-${order.id}`,
      };
    default:
      return null;
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  try {
    // 1. Verify webhook secret if configured
    const expectedSecret = Deno.env.get('PUSH_WEBHOOK_SECRET')?.trim();
    if (expectedSecret) {
      const headerSecret =
        req.headers.get('x-webhook-secret')?.trim() ||
        req.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim();

      if (headerSecret !== expectedSecret) {
        return new Response(JSON.stringify({ error: 'Unauthorized webhook request' }), {
          status: 401,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        });
      }
    }

    // 2. Load Supabase & VAPID secrets
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const vapidPublicKey = Deno.env.get('VAPID_PUBLIC_KEY');
    const vapidPrivateKey = Deno.env.get('VAPID_PRIVATE_KEY');
    const vapidSubject = Deno.env.get('VAPID_SUBJECT') || 'mailto:ashisharya9611@gmail.com';

    if (!supabaseUrl || !serviceRoleKey || !vapidPublicKey || !vapidPrivateKey) {
      return new Response(
        JSON.stringify({
          error:
            'Missing required secrets: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY',
        }),
        { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
      );
    }

    webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

    const payload = (await req.json()) as WebhookPayload;
    if (!payload?.record || payload.table !== 'orders') {
      return new Response(JSON.stringify({ skipped: true, reason: 'Not an orders event' }), {
        status: 200,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      });
    }

    const order = payload.record;
    const oldOrder = payload.old_record ?? null;

    let targets: PushSubRow[] = [];
    let buildMessageForTarget: (sub: PushSubRow) => NotificationPayload | null = () => null;

    // ------------------------------------------------------------------------
    // EVENT A: New Order INSERT -> Alert Cafe Owner(s) & Admin(s)
    // ------------------------------------------------------------------------
    if (payload.type === 'INSERT') {
      const { data: staffSubs, error: subErr } = await supabaseAdmin
        .from('push_subscriptions')
        .select('id, role, store_id, endpoint, subscription')
        .in('role', ['cafe_owner', 'admin']);

      if (subErr) throw subErr;

      targets = ((staffSubs ?? []) as (PushSubRow & { store_id?: string | null })[]).filter((s) => {
        if (s.role === 'admin') return true;
        if (!order.store_id || !s.store_id) return true;
        return s.store_id === order.store_id;
      });

      const locationLabel =
        order.address_name?.trim() ||
        order.landmark?.trim() ||
        order.village_name_en?.trim() ||
        'Live Location';
      const payMode = (order.payment_mode || 'upi').toUpperCase();
      const amount = order.total != null ? `₹${order.total}` : '';

      buildMessageForTarget = (sub) => ({
        title: `New Order ${order.id}${amount ? ` • ${amount}` : ''}`,
        body: `${order.customer_name || 'Customer'} • ${locationLabel} • ${payMode}`,
        url: sub.role === 'admin' ? '/admin' : '/shop',
        orderId: order.id,
        tag: `asho-new-order-${order.id}`,
        requireInteraction: true,
      });
    }

    // ------------------------------------------------------------------------
    // EVENT B: Order Status UPDATE -> Alert Customer
    // ------------------------------------------------------------------------
    else if (payload.type === 'UPDATE') {
      const prevStatus = (oldOrder?.status ?? '').toLowerCase();
      const nextStatus = (order.status ?? '').toLowerCase();

      if (!nextStatus || prevStatus === nextStatus) {
        return new Response(
          JSON.stringify({ skipped: true, reason: 'Order status did not change' }),
          { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      }

      const customerMsg = buildCustomerStatusNotification(order);
      if (!customerMsg) {
        return new Response(
          JSON.stringify({ skipped: true, reason: `No push template for status "${nextStatus}"` }),
          { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      }

      const cleanPhone = sanitizePhone10(order.customer_phone);
      const filters: string[] = [];
      if (order.user_id) filters.push(`user_id.eq.${order.user_id}`);
      if (cleanPhone.length === 10) filters.push(`phone.eq.${cleanPhone}`);

      if (filters.length > 0) {
        const { data: custSubs, error: subErr } = await supabaseAdmin
          .from('push_subscriptions')
          .select('id, role, endpoint, subscription')
          .eq('role', 'customer')
          .or(filters.join(','));

        if (subErr) throw subErr;
        targets = (custSubs ?? []) as PushSubRow[];
      }

      buildMessageForTarget = () => customerMsg;
    }

    // ------------------------------------------------------------------------
    // DISPATCH WEB PUSH & PRUNE EXPIRED SUBSCRIPTIONS (404 / 410)
    // ------------------------------------------------------------------------
    const expiredIds: string[] = [];
    let sentCount = 0;
    let failedCount = 0;

    await Promise.all(
      targets.map(async (sub) => {
        const message = buildMessageForTarget(sub);
        if (!message) return;

        try {
          await webpush.sendNotification(sub.subscription, JSON.stringify(message), {
            TTL: 60 * 60, // 1 hour
            urgency: message.requireInteraction ? 'high' : 'normal',
          });
          sentCount += 1;
        } catch (err) {
          failedCount += 1;
          const statusCode = (err as { statusCode?: number })?.statusCode;
          if (statusCode === 404 || statusCode === 410) {
            expiredIds.push(sub.id);
          } else {
            console.error('Web push dispatch error:', statusCode, err);
          }
        }
      })
    );

    if (expiredIds.length > 0) {
      await supabaseAdmin.from('push_subscriptions').delete().in('id', expiredIds);
    }

    return new Response(
      JSON.stringify({
        ok: true,
        event: payload.type,
        orderId: order.id,
        sent: sentCount,
        failed: failedCount,
        pruned: expiredIds.length,
      }),
      { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    console.error('send-push-notification fatal error:', err);
    return new Response(
      JSON.stringify({
        error: err instanceof Error ? err.message : 'Internal server error',
      }),
      { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
    );
  }
});

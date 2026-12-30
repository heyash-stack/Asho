import { Language, Order } from '../types';
import { formatScheduledFor } from './schedule';

export function formatWhatsAppOrderSummary(order: Order, lang: Language): string {
  const isHi = lang === 'hi';
  const villageLabel = order.addressName || order.villageName[lang];
  const paymentLabel =
    order.paymentMode === 'cod'
      ? isHi
        ? 'कैश ऑन डिलीवरी (COD)'
        : 'Cash on Delivery (COD)'
      : isHi
      ? 'UPI (PhonePe/GPay)'
      : 'UPI (PhonePe/GPay)';

  const paymentStatusLabel =
    order.paymentStatus === 'paid'
      ? isHi
        ? 'भुगतान पूर्ण (PAID ✓)'
        : 'PAID ✓'
      : order.paymentStatus === 'upi_initiated'
      ? isHi
        ? 'UPI भुगतान शुरू किया (वेरीफाई करें)'
        : 'UPI Initiated (Verify)'
      : order.paymentMode === 'cod'
      ? isHi
        ? 'डिलीवरी पर नकद'
        : 'Pay Cash on Delivery'
      : isHi
      ? 'भुगतान बाकी (Pending)'
      : 'Pending';

  const itemLines = order.items.map(
    (item) =>
      `  • ${item.name[lang]} (${item.unit[lang]}) × ${item.quantity} = ₹${item.price * item.quantity}`
  );

  const deliveryLine =
    order.deliveryFee === 0
      ? isHi
        ? 'डिलीवरी: FREE 🎉'
        : 'Delivery: FREE 🎉'
      : isHi
      ? `डिलीवरी शुल्क: ₹${order.deliveryFee}`
      : `Delivery Fee: ₹${order.deliveryFee}`;

  return [
    `☕ *ASHO CAFE ORDER*`,
    `🆔 Order ID: *${order.id}*`,
    `🏪 *Cafe:* ${order.storeName[lang]}`,
    order.scheduledFor
      ? `🗓️ *Scheduled For:* ${formatScheduledFor(order.scheduledFor)}`
      : `⏱️ ETA: *${order.etaRange}*`,
    ``,
    `👤 *Customer:* ${order.customerName}`,
    `📱 *Phone:* ${order.customerPhone}`,
    `📍 *Address:* ${order.landmark}, ${villageLabel}`,
    order.customerLat != null && order.customerLng != null
      ? `🗺️ *Location:* https://www.google.com/maps?q=${order.customerLat},${order.customerLng}`
      : null,
    ``,
    `🍽️ *Items:*`,
    ...itemLines,
    ``,
    `💰 Subtotal: ₹${order.subtotal}`,
    `🛵 ${deliveryLine}`,
    order.discountAmount && order.discountAmount > 0
      ? `🏷️ Promo${order.promoCode ? ` (${order.promoCode})` : ''}: -₹${order.discountAmount}`
      : null,
    order.walletUsed && order.walletUsed > 0
      ? `👛 Asho Wallet Used: -₹${order.walletUsed}`
      : null,
    `✅ *Grand Total: ₹${order.total}*`,
    `💳 *Payment:* ${paymentLabel} (${paymentStatusLabel})`,
    order.upiRef ? `🧾 *UPI Ref / UTR:* ${order.upiRef}` : null,
  ]
    .filter((line): line is string => line !== null)
    .join('\n');
}

/** Asho order desk WhatsApp number (country code + 10-digit mobile). */
export const ORDER_WHATSAPP_NUMBER = '917037313650';
export const ASHO_SUPPORT_PHONE = '7037313650';

const CUSTOMER_STATUS_LABELS: Record<Order['status'], string> = {
  pending: 'Received (Awaiting Confirmation)',
  accepted: 'Confirmed',
  preparing: 'Preparing in Kitchen',
  ready: 'Ready for Pickup',
  picked_up: 'Out for Delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

const CUSTOMER_STATUS_EMOJI: Record<Order['status'], string> = {
  pending: '🕒',
  accepted: '✅',
  preparing: '👨‍🍳',
  ready: '📦',
  picked_up: '🛵',
  delivered: '🎉',
  cancelled: '❌',
};

/**
 * Message sent by Admin / Delivery Partner to the customer with the latest order status.
 */
export function formatCustomerStatusUpdateMessage(
  order: Order,
  partner?: { name: string; phone?: string | null } | null
): string {
  const statusLabel = CUSTOMER_STATUS_LABELS[order.status] ?? order.status;
  const statusEmoji = CUSTOMER_STATUS_EMOJI[order.status] ?? '📦';
  const paymentLabel =
    order.paymentMode === 'cod'
      ? 'Cash on Delivery (COD)'
      : order.paymentStatus === 'paid'
      ? 'UPI (Paid ✓)'
      : 'UPI';

  const partnerLines = partner?.name
    ? [
        `🛵 *Delivery Partner:* ${partner.name}`,
        partner.phone ? `📞 *Partner Phone:* ${partner.phone}` : null,
      ]
    : [`🛵 *Delivery Partner:* Will be assigned shortly`];

  return [
    `Hello ${order.customerName}, 👋`,
    ``,
    `☕ *Asho Order Update*`,
    `🆔 Order ID: *${order.id}*`,
    `${statusEmoji} *Status:* ${statusLabel}`,
    `💰 *Total Amount:* ₹${order.total} (${paymentLabel})`,
    ...partnerLines,
    ``,
    `For any help, contact Asho Support at ${ASHO_SUPPORT_PHONE}.`,
  ]
    .filter((line): line is string => line !== null)
    .join('\n');
}

/** Builds `https://wa.me/91<customer_phone>?text=...` with the latest status update. */
export function buildCustomerStatusUpdateUrl(
  order: Order,
  partner?: { name: string; phone?: string | null } | null
): string {
  const ten = order.customerPhone.replace(/\D/g, '').slice(-10);
  return buildWhatsAppUrl(`91${ten}`, formatCustomerStatusUpdateMessage(order, partner));
}

/** Builds `https://wa.me/917037313650?text=...` pre-filled with the full order summary. */
export function buildOrderWhatsAppUrl(order: Order, lang: Language): string {
  return buildWhatsAppUrl(ORDER_WHATSAPP_NUMBER, formatWhatsAppOrderSummary(order, lang));
}

export function buildWhatsAppUrl(phoneWithCountryCode: string, message: string): string {
  const cleanPhone = phoneWithCountryCode.replace(/[^\d]/g, '');
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
}

import { Language, Order } from '../types';

export function formatWhatsAppOrderSummary(order: Order, lang: Language): string {
  const isHi = lang === 'hi';
  const villageLabel = order.villageName[lang];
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
    `⏱️ ETA: *${order.etaRange}*`,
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
    `✅ *Grand Total: ₹${order.total}*`,
    `💳 *Payment:* ${paymentLabel} (${paymentStatusLabel})`,
    order.upiRef ? `🧾 *UPI Ref / UTR:* ${order.upiRef}` : null,
  ]
    .filter((line): line is string => line !== null)
    .join('\n');
}

/** Asho order desk WhatsApp number (country code + 10-digit mobile). */
export const ORDER_WHATSAPP_NUMBER = '917037313650';

/** Builds `https://wa.me/917037313650?text=...` pre-filled with the full order summary. */
export function buildOrderWhatsAppUrl(order: Order, lang: Language): string {
  return buildWhatsAppUrl(ORDER_WHATSAPP_NUMBER, formatWhatsAppOrderSummary(order, lang));
}

export function buildWhatsAppUrl(phoneWithCountryCode: string, message: string): string {
  const cleanPhone = phoneWithCountryCode.replace(/[^\d]/g, '');
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
}

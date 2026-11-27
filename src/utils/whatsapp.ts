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
    `📍 *Village:* ${villageLabel}`,
    `🏠 *Landmark:* ${order.landmark}`,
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

export function buildWhatsAppUrl(phoneWithCountryCode: string, message: string): string {
  const cleanPhone = phoneWithCountryCode.replace(/[^\d]/g, '');
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
}

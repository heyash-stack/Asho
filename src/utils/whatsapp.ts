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

  if (order.type === 'photo' && order.photoOrder) {
    const kindLabel =
      order.photoOrder.orderKind === 'rx_prescription'
        ? isHi
          ? '🩺 डॉक्टर का पर्चा (URGENT दवाई)'
          : '🩺 Doctor Prescription (URGENT Medicine)'
        : isHi
        ? '📝 किराना पर्ची (लिस्ट फोटो)'
        : '📝 Kirana Parchi (Handwritten List)';

    return [
      `🚀 *ASHO HYPERLOCAL PHOTO ORDER*`,
      `🆔 Order ID: *${order.id}*`,
      `📋 Type: ${kindLabel}`,
      ``,
      `🏪 *Mapped Store:* ${order.photoOrder.storeName[lang]}`,
      `📞 Store Ph: ${order.photoOrder.storePhone}`,
      `🛵 *Delivery Partner:* ${order.rider.name} (${order.rider.phone})`,
      ``,
      `👤 *Customer:* ${order.customerName}`,
      `📱 *Phone:* ${order.customerPhone}`,
      `📍 *Village:* ${villageLabel}`,
      `🏠 *Landmark:* ${order.landmark}`,
      `💳 *Payment:* ${paymentLabel} (${paymentStatusLabel})`,
      order.upiRef ? `🧾 *UPI Ref / UTR:* ${order.upiRef}` : null,
      ``,
      `🖼️ *Attached Photo:* ${order.photoOrder.fileName}`,
      order.photoOrder.publicImageUrl
        ? `🔗 *View Photo:* ${order.photoOrder.publicImageUrl}`
        : null,
      order.photoOrder.note ? `💬 *Note:* ${order.photoOrder.note}` : null,
      ``,
      isHi
        ? `⚡ कृपया फोटो देखकर बिल कन्फर्म करें और ${order.etaRange} में डिलीवरी भेजें।`
        : `⚡ Please check the attached photo, confirm bill amount & dispatch within ${order.etaRange}.`,
    ]
      .filter(Boolean)
      .join('\n');
  }

  // Group items by mapped store for clean multi-store village dispatch
  const byStore = new Map<string, { storeName: string; storePhone: string; lines: string[] }>();
  for (const item of order.items) {
    const existing = byStore.get(item.storeId) ?? {
      storeName: item.storeName[lang],
      storePhone: item.storePhone,
      lines: [],
    };
    existing.lines.push(
      `  • ${item.name[lang]} (${item.unit[lang]}) × ${item.quantity} = ₹${item.price * item.quantity}`
    );
    byStore.set(item.storeId, existing);
  }

  const storeBlocks: string[] = [];
  byStore.forEach((group) => {
    storeBlocks.push(`🏪 *${group.storeName}* (Ph: ${group.storePhone})`);
    storeBlocks.push(...group.lines);
  });

  const deliveryLine =
    order.deliveryFee === 0
      ? isHi
        ? 'डिलीवरी: FREE 🎉'
        : 'Delivery: FREE 🎉'
      : isHi
      ? `डिलीवरी शुल्क: ₹${order.deliveryFee}`
      : `Delivery Fee: ₹${order.deliveryFee}`;

  return [
    `🛒 *ASHO VILLAGE DELIVERY ORDER*`,
    `🆔 Order ID: *${order.id}*`,
    `⏱️ ETA: *${order.etaRange}*`,
    ``,
    `👤 *Customer:* ${order.customerName}`,
    `📱 *Phone:* ${order.customerPhone}`,
    `📍 *Village:* ${villageLabel}`,
    `🏠 *Landmark:* ${order.landmark}`,
    ``,
    `📦 *Mapped Store Dispatch:*`,
    ...storeBlocks,
    ``,
    `💰 Subtotal: ₹${order.subtotal}`,
    `🛵 ${deliveryLine}`,
    `✅ *Grand Total: ₹${order.total}*`,
    `💳 *Payment:* ${paymentLabel} (${paymentStatusLabel})`,
    order.upiRef ? `🧾 *UPI Ref / UTR:* ${order.upiRef}` : null,
    ``,
    `🚴 *Assigned Rider:* ${order.rider.name} (${order.rider.phone})`,
  ]
    .filter((line): line is string => line !== null)
    .join('\n');
}

export function buildWhatsAppUrl(phoneWithCountryCode: string, message: string): string {
  const cleanPhone = phoneWithCountryCode.replace(/[^\d]/g, '');
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
}

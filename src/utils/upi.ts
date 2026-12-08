/**
 * Centralized UPI Payment Intent builder (NPCI standard).
 * Set VITE_UPI_ID and VITE_UPI_PAYEE_NAME in `.env.local` for your live merchant UPI ID.
 */

export const DEFAULT_UPI_ID = import.meta.env.VITE_UPI_ID?.trim() || 'asho.mart@upi';
export const DEFAULT_UPI_PAYEE = import.meta.env.VITE_UPI_PAYEE_NAME?.trim() || 'Asho';

export interface UpiIntentParams {
  upiId?: string;
  payeeName?: string;
  amount: number;
  orderRef?: string;
  note?: string;
}

function buildUpiQuery({
  upiId = DEFAULT_UPI_ID,
  payeeName = DEFAULT_UPI_PAYEE,
  amount,
  orderRef,
  note,
}: UpiIntentParams): string {
  const cleanAmount = Math.max(0, amount).toFixed(2);
  const params = new URLSearchParams({
    pa: upiId.trim(),
    pn: payeeName.trim() || 'Asho',
    am: cleanAmount,
    cu: 'INR',
  });
  if (note) params.set('tn', note.slice(0, 50));
  if (orderRef) params.set('tr', orderRef);
  return params.toString();
}

export function buildUpiIntentUrl(params: UpiIntentParams): string {
  return `upi://pay?${buildUpiQuery(params)}`;
}

/**
 * Generates direct UPI deep links for GPay, PhonePe, Paytm, and generic OS UPI chooser
 * with the exact payee (`Asho`) and order amount pre-filled.
 */
export function buildUpiAppDeepLinks(params: UpiIntentParams): {
  generic: string;
  gpay: string;
  phonepe: string;
  paytm: string;
} {
  const query = buildUpiQuery(params);
  return {
    generic: `upi://pay?${query}`,
    gpay: `tez://upi/pay?${query}`,
    phonepe: `phonepe://pay?${query}`,
    paytm: `paytmmp://pay?${query}`,
  };
}

export function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
}

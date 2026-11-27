/**
 * Centralized UPI Payment Intent builder (NPCI standard).
 * Set VITE_UPI_ID and VITE_UPI_PAYEE_NAME in `.env.local` for your live merchant UPI ID.
 */

export const DEFAULT_UPI_ID = import.meta.env.VITE_UPI_ID?.trim() || 'asho.mart@upi';
export const DEFAULT_UPI_PAYEE = import.meta.env.VITE_UPI_PAYEE_NAME?.trim() || 'Asho Delivery';

export interface UpiIntentParams {
  upiId?: string;
  payeeName: string;
  amount: number;
  orderRef?: string;
  note?: string;
}

export function buildUpiIntentUrl({
  upiId = DEFAULT_UPI_ID,
  payeeName,
  amount,
  orderRef,
  note,
}: UpiIntentParams): string {
  const cleanAmount = Math.max(0, amount).toFixed(2);
  const params = new URLSearchParams({
    pa: upiId.trim(),
    pn: payeeName.trim() || DEFAULT_UPI_PAYEE,
    am: cleanAmount,
    cu: 'INR',
  });
  if (note) params.set('tn', note.slice(0, 50));
  if (orderRef) params.set('tr', orderRef);
  return `upi://pay?${params.toString()}`;
}

export function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
}

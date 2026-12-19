import React, { useEffect, useMemo, useState } from 'react';
import { BellOff, BellRing, CheckCircle2, Eye, Volume2, VolumeX } from 'lucide-react';
import { Order } from '../types';
import {
  playOrderBeepOnce,
  startRepeatingOrderAlert,
  unlockAudioAlert,
} from '../utils/soundAlert';

interface PendingOrderAlertBannerProps {
  /** All currently `pending` orders visible to this Cafe Owner or Admin dashboard. */
  pendingOrders: Order[];
  /** Master sound toggle from the dashboard header. */
  soundEnabled: boolean;
  /** Toggle master sound state in the dashboard header. */
  onToggleSound: () => void;
  /** 1-tap accept action that changes the order status from `pending` -> `accepted`. */
  onAcceptOrder: (orderId: string) => void;
  /** Jump to the Orders tab / Pending filter to review all pending orders. */
  onViewPendingOrders: () => void;
}

/**
 * Prominent persistent banner + looping Web Audio alert for Realtime `pending` orders.
 *
 * - Plays a looping chime whenever `soundEnabled` is ON and at least one `pending` order
 *   has not yet been muted/acknowledged.
 * - Clicking "Mute / Acknowledge" silences the chime for the currently pending orders,
 *   while keeping the prominent banner visible until every order's status changes from `pending`.
 * - If another new `pending` order arrives via Supabase Realtime INSERT, the looping sound
 *   automatically resumes for the new unacknowledged order.
 */
export const PendingOrderAlertBanner: React.FC<PendingOrderAlertBannerProps> = ({
  pendingOrders,
  soundEnabled,
  onToggleSound,
  onAcceptOrder,
  onViewPendingOrders,
}) => {
  const [acknowledgedIds, setAcknowledgedIds] = useState<string[]>([]);

  // Unlock browser Web Audio API on first dashboard interaction so Realtime INSERT chimes play reliably
  useEffect(() => {
    const unlock = () => unlockAudioAlert();
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  // Prune acknowledged IDs once those orders leave `pending`
  useEffect(() => {
    const activeIds = new Set(pendingOrders.map((o) => o.id));
    setAcknowledgedIds((prev) => {
      const next = prev.filter((id) => activeIds.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [pendingOrders]);

  const unacknowledgedOrders = useMemo(
    () => pendingOrders.filter((o) => !acknowledgedIds.includes(o.id)),
    [pendingOrders, acknowledgedIds]
  );

  const isRinging = soundEnabled && unacknowledgedOrders.length > 0;

  // Looping audio alert while unacknowledged pending orders exist & sound is enabled
  useEffect(() => {
    if (!isRinging) return;
    const stopAlert = startRepeatingOrderAlert();
    return () => {
      stopAlert();
    };
  }, [isRinging]);

  if (pendingOrders.length === 0) return null;

  const newest = pendingOrders[0];
  const isAcknowledged = unacknowledgedOrders.length === 0;

  const handleAcknowledgeMute = () => {
    setAcknowledgedIds(pendingOrders.map((o) => o.id));
  };

  const handleResumeAlert = () => {
    setAcknowledgedIds([]);
    if (!soundEnabled) {
      onToggleSound();
    } else {
      playOrderBeepOnce();
    }
  };

  return (
    <div
      role="alert"
      aria-live="assertive"
      className={`border-b px-4 lg:px-6 py-3 transition ${
        isRinging
          ? 'bg-[#EA580C] text-white border-[#C2410C]'
          : 'bg-[#FFF7ED] text-[#9A3412] border-orange-200'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              isRinging
                ? 'bg-white/20 text-white animate-bounce'
                : 'bg-orange-100 text-[#EA580C]'
            }`}
          >
            {isRinging ? <BellRing className="w-5 h-5" /> : <BellOff className="w-4 h-4" />}
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                  isRinging ? 'bg-white text-[#C2410C]' : 'bg-[#EA580C] text-white'
                }`}
              >
                {pendingOrders.length === 1
                  ? '1 New Pending Order'
                  : `${pendingOrders.length} Pending Orders`}
              </span>
              <span className="font-heading text-[14px] font-bold tabular-nums truncate">
                {newest.id} • ₹{newest.total} ({newest.paymentMode.toUpperCase()})
              </span>
            </div>

            <p
              className={`text-[12px] mt-0.5 truncate ${
                isRinging ? 'text-orange-50' : 'text-[#7C2D12]'
              }`}
            >
              <strong>{newest.customerName}</strong> ({newest.addressName || newest.villageName.en}) •{' '}
              {newest.items.map((i) => `${i.name.en} ×${i.quantity}`).join(', ')}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onAcceptOrder(newest.id)}
            className={`px-3.5 py-2 rounded-xl text-[12px] font-bold inline-flex items-center gap-1.5 transition shadow-xs ${
              isRinging
                ? 'bg-white hover:bg-green-50 text-[#15803D]'
                : 'bg-[#15803D] hover:bg-[#166534] text-white'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Accept Order</span>
          </button>

          <button
            type="button"
            onClick={onViewPendingOrders}
            className={`px-3 py-2 rounded-xl text-[12px] font-semibold inline-flex items-center gap-1.5 border transition ${
              isRinging
                ? 'bg-white/15 hover:bg-white/25 text-white border-white/30'
                : 'bg-white hover:bg-orange-50 text-[#9A3412] border-orange-200'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>View Pending</span>
          </button>

          {isRinging ? (
            <button
              type="button"
              onClick={handleAcknowledgeMute}
              className="px-3 py-2 rounded-xl bg-[#111827] hover:bg-slate-800 text-white text-[12px] font-semibold inline-flex items-center gap-1.5 transition"
            >
              <VolumeX className="w-3.5 h-3.5" />
              <span>Mute / Acknowledge</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleResumeAlert}
              className="px-3 py-2 rounded-xl bg-white hover:bg-orange-100 text-[#9A3412] border border-orange-200 text-[12px] font-semibold inline-flex items-center gap-1.5 transition"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>{isAcknowledged ? 'Acknowledged • Unmute' : 'Unmute Alert'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

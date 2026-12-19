import React, { useEffect } from 'react';
import { AlertTriangle, BellRing, CalendarClock, CheckCircle2, MapPin, Phone, Volume2, VolumeX, X } from 'lucide-react';
import { Order } from '../types';
import { startRepeatingOrderAlert } from '../utils/soundAlert';
import { formatScheduledFor } from '../utils/schedule';

interface NewOrderAlertModalProps {
  order: Order | null;
  isDefaulter?: boolean;
  soundEnabled: boolean;
  manageAudio?: boolean;
  onToggleSound: () => void;
  onAccept: (orderId: string) => void;
  onViewOnly: () => void;
}

export const NewOrderAlertModal: React.FC<NewOrderAlertModalProps> = ({
  order,
  isDefaulter = false,
  soundEnabled,
  manageAudio = true,
  onToggleSound,
  onAccept,
  onViewOnly,
}) => {
  useEffect(() => {
    if (!manageAudio || !order || !soundEnabled) return;
    const stopAlert = startRepeatingOrderAlert();
    return () => {
      stopAlert();
    };
  }, [manageAudio, order, soundEnabled]);

  if (!order) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/60 backdrop-blur-[2px] p-4">
      <div className="w-full max-w-[420px] bg-white rounded-2xl shadow-xl border border-[#E8ECF0] overflow-hidden">
        {/* Crisp Accent Header */}
        <div className="bg-[#EA580C] text-white px-5 py-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center animate-bounce">
              <BellRing className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-orange-100">
                New Incoming Order
              </p>
              <h2 className="font-heading text-[17px] font-bold leading-tight tabular-nums">
                {order.id} • ₹{order.total}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleSound}
              title={soundEnabled ? 'Mute alert' : 'Unmute alert'}
              className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onViewOnly}
              aria-label="Close"
              className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Details */}
        <div className="p-4 space-y-3">
          {order.scheduledFor && (
            <div className="rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-800 px-3 py-2 text-[12px] font-bold flex items-center gap-2">
              <CalendarClock className="w-4 h-4 shrink-0 text-indigo-600" />
              <span>SCHEDULED: {formatScheduledFor(order.scheduledFor)}</span>
            </div>
          )}
          {isDefaulter && (
            <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] px-3 py-2 text-[12px] font-semibold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-[#DC2626]" />
              <span>DEFAULTER — Flagged customer number</span>
            </div>
          )}

          <div className="bg-[#F5F7FA] rounded-xl border border-[#E8ECF0] p-3 space-y-1.5 text-[12px]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-[#111827]">{order.customerName}</span>
              <span
                className={`text-[10px] font-semibold px-2 py-0.5 rounded-full uppercase ${
                  order.paymentMode === 'upi'
                    ? 'bg-[#F0FDF4] text-[#15803D]'
                    : 'bg-[#FFF7ED] text-[#C2410C]'
                }`}
              >
                {order.paymentMode === 'upi'
                  ? `UPI ${order.paymentStatus === 'paid' ? 'PAID' : ''}`
                  : `COD ₹${order.total}`}
              </span>
            </div>

            <a
              href={`tel:${order.customerPhone}`}
              className="inline-flex items-center gap-1 font-semibold text-[#15803D] hover:underline"
            >
              <Phone className="w-3.5 h-3.5" />
              {order.customerPhone}
            </a>

            <p className="text-[#6B7280] flex items-start gap-1">
              <MapPin className="w-3.5 h-3.5 text-[#EA580C] shrink-0 mt-0.5" />
              <span>
                <strong className="text-[#111827]">
                  {order.addressName || order.villageName.en}
                </strong>{' '}
                — {order.landmark}
              </span>
            </p>
          </div>

          <div className="rounded-xl border border-[#E8ECF0] p-3 space-y-1.5 max-h-40 overflow-y-auto tabular-nums">
            {order.items.map((item) => (
              <div
                key={`${order.id}-${item.productId}`}
                className="flex items-center justify-between text-[13px] text-[#111827]"
              >
                <span>
                  {item.name.en} × {item.quantity}
                </span>
                <span className="font-semibold">₹{item.price * item.quantity}</span>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={onViewOnly}
              className="py-2.5 px-3 rounded-xl border border-[#E8ECF0] hover:bg-[#F5F7FA] text-[#111827] font-semibold text-[13px]"
            >
              View Orders
            </button>
            <button
              type="button"
              onClick={() => onAccept(order.id)}
              className="py-2.5 px-3 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white font-semibold text-[13px] inline-flex items-center justify-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Accept Order</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

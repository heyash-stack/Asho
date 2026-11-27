import React, { useEffect } from 'react';
import { AlertTriangle, BellRing, CheckCircle2, MapPin, Phone, Volume2, VolumeX, X } from 'lucide-react';
import { Order } from '../types';
import { startRepeatingOrderAlert } from '../utils/soundAlert';

interface NewOrderAlertModalProps {
  order: Order | null;
  isDefaulter?: boolean;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onAccept: (orderId: string) => void;
  onViewOnly: () => void;
}

export const NewOrderAlertModal: React.FC<NewOrderAlertModalProps> = ({
  order,
  isDefaulter = false,
  soundEnabled,
  onToggleSound,
  onAccept,
  onViewOnly,
}) => {
  // Play repeating Web Audio API beep while popup is visible & sound is ON
  useEffect(() => {
    if (!order || !soundEnabled) return;
    const stopAlert = startRepeatingOrderAlert();
    return () => {
      stopAlert();
    };
  }, [order, soundEnabled]);

  if (!order) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-xs p-4">
      <div className="w-full max-w-[420px] bg-white rounded-3xl shadow-2xl overflow-hidden border-2 border-emerald-500 animate-in zoom-in-95 duration-200">
        {/* Flashing Urgent Header */}
        <div className="bg-gradient-to-r from-emerald-600 to-green-600 text-white px-5 py-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center animate-bounce">
              <BellRing className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-100">
                NEW INCOMING ORDER
              </p>
              <h2 className="text-lg font-extrabold leading-tight">
                {order.id} • ₹{order.total}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleSound}
              title={soundEnabled ? 'Mute alert sound' : 'Unmute alert sound'}
              className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onViewOnly}
              aria-label="Dismiss popup"
              className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Order Details */}
        <div className="p-4 space-y-3">
          {isDefaulter && (
            <div className="rounded-xl bg-rose-600 text-white px-3 py-2 text-xs font-extrabold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>DEFAULTER ALERT — Flagged customer number!</span>
            </div>
          )}

          <div className="bg-slate-50 rounded-2xl border border-slate-200 p-3 space-y-1.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-extrabold text-slate-900">{order.customerName}</span>
              <span
                className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full uppercase ${
                  order.paymentMode === 'upi'
                    ? 'bg-indigo-100 text-indigo-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {order.paymentMode === 'upi'
                  ? `UPI (${order.paymentStatus === 'paid' ? 'PAID ✓' : order.paymentStatus})`
                  : `COD • ₹${order.total}`}
              </span>
            </div>

            <a
              href={`tel:${order.customerPhone}`}
              className="inline-flex items-center gap-1 font-bold text-emerald-700 hover:underline"
            >
              <Phone className="w-3 h-3" />
              {order.customerPhone}
            </a>

            <p className="text-slate-600 flex items-start gap-1">
              <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                <strong>{order.villageName.en}</strong> — {order.landmark}
              </span>
            </p>
          </div>

          {/* Items List */}
          <div className="rounded-2xl border border-slate-200 p-3 space-y-1.5 max-h-40 overflow-y-auto">
            <p className="text-[10px] font-extrabold uppercase text-slate-400">Ordered Items</p>
            {order.items.map((item) => (
              <div
                key={`${order.id}-${item.productId}`}
                className="flex items-center justify-between text-xs font-semibold text-slate-800"
              >
                <span>
                  {item.name.en} × {item.quantity}
                </span>
                <span className="font-extrabold">₹{item.price * item.quantity}</span>
              </div>
            ))}
          </div>

          {/* Actions */}
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={onViewOnly}
              className="py-3 px-3 rounded-2xl border-2 border-slate-200 hover:bg-slate-50 text-slate-800 font-extrabold text-xs transition"
            >
              View Orders
            </button>
            <button
              type="button"
              onClick={() => onAccept(order.id)}
              className="py-3 px-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs inline-flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-600/25 transition"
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

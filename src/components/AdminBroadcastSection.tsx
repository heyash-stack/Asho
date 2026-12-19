import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BellRing,
  CheckCircle2,
  Loader2,
  Megaphone,
  MessageCircle,
  RefreshCw,
  Search,
  Send,
  Users,
} from 'lucide-react';
import {
  CustomBroadcastResult,
  fetchUniqueOrderCustomersFromSupabase,
  sendCustomPushBroadcastInSupabase,
  UniqueOrderCustomer,
} from '../lib/supabaseService';
import { useApp } from '../context/AppContext';

function buildCustomerBroadcastWhatsAppUrl(
  customer: UniqueOrderCustomer,
  title: string,
  message: string
): string {
  const cleanTitle = title.trim();
  const cleanMsg = message.trim();

  const lines: string[] = [`Hi ${customer.name},`];
  if (cleanTitle) lines.push(`*${cleanTitle}*`);
  if (cleanMsg) {
    lines.push(cleanMsg);
  } else {
    lines.push('We have a fresh update from Asho (ChahaChillum Cafe)! Order now on Asho.');
  }
  lines.push('', '— Team Asho');

  return `https://wa.me/91${customer.phone}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export const AdminBroadcastSection: React.FC = () => {
  const { showToast } = useApp();

  const [customers, setCustomers] = useState<UniqueOrderCustomer[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string>('');

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [onlyPushReady, setOnlyPushReady] = useState<boolean>(false);
  const [selectedPhones, setSelectedPhones] = useState<Set<string>>(() => new Set());

  const [title, setTitle] = useState<string>('');
  const [message, setMessage] = useState<string>('');
  const [isSending, setIsSending] = useState<boolean>(false);
  const [sendError, setSendError] = useState<string>('');
  const [lastResult, setLastResult] = useState<CustomBroadcastResult | null>(null);

  const loadCustomers = useCallback(async () => {
    setIsLoading(true);
    setLoadError('');
    try {
      const res = await fetchUniqueOrderCustomersFromSupabase();
      if (!res.ok) {
        setLoadError(res.errorMessage || 'Could not load customers from orders.');
        return;
      }
      setCustomers(res.customers);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCustomers();
  }, [loadCustomers]);

  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return customers.filter((c) => {
      if (onlyPushReady && !c.hasPushSubscription) return false;
      if (!q) return true;
      return c.name.toLowerCase().includes(q) || c.phone.includes(q);
    });
  }, [customers, searchQuery, onlyPushReady]);

  const allVisibleSelected = useMemo(() => {
    if (filteredCustomers.length === 0) return false;
    return filteredCustomers.every((c) => selectedPhones.has(c.phone));
  }, [filteredCustomers, selectedPhones]);

  const pushReadyTotalCount = useMemo(
    () => customers.filter((c) => c.hasPushSubscription).length,
    [customers]
  );

  const selectedPushReadyCount = useMemo(
    () => customers.filter((c) => selectedPhones.has(c.phone) && c.hasPushSubscription).length,
    [customers, selectedPhones]
  );

  const toggleCustomer = (phone: string) => {
    setSelectedPhones((prev) => {
      const next = new Set(prev);
      if (next.has(phone)) {
        next.delete(phone);
      } else {
        next.add(phone);
      }
      return next;
    });
    setSendError('');
  };

  const handleToggleSelectAll = () => {
    setSelectedPhones((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        filteredCustomers.forEach((c) => next.delete(c.phone));
      } else {
        filteredCustomers.forEach((c) => next.add(c.phone));
      }
      return next;
    });
    setSendError('');
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendError('');
    setLastResult(null);

    const cleanTitle = title.trim();
    const cleanMsg = message.trim();
    const targets = Array.from(selectedPhones);

    if (cleanTitle.length < 2) {
      setSendError('Please enter a notification title (at least 2 characters).');
      return;
    }
    if (cleanMsg.length < 2) {
      setSendError('Please enter a notification message.');
      return;
    }
    if (targets.length === 0) {
      setSendError('Select at least one customer from the list first.');
      return;
    }

    setIsSending(true);
    try {
      const res = await sendCustomPushBroadcastInSupabase({
        phones: targets,
        title: cleanTitle,
        message: cleanMsg,
        url: '/',
      });

      if (!res.ok) {
        setSendError(res.errorMessage || 'Failed to send custom notification.');
        return;
      }

      setLastResult(res);
      showToast(
        res.sent && res.sent > 0
          ? `Sent custom push notification to ${res.sent} device(s)!`
          : 'Broadcast processed. No active push tokens found for selected numbers — use WhatsApp backup.'
      );
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Section Header Banner */}
      <div className="card-surface rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#FFF7ED] border border-orange-200 text-[#EA580C] flex items-center justify-center shrink-0">
            <Megaphone className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="font-heading text-[16px] font-bold text-[#111827]">
              Custom Notifications / Broadcast
            </h2>
            <p className="text-[12px] text-[#6B7280] mt-0.5">
              Send promotional offers or announcements to past customers. Completely separate from
              automatic order status alerts.
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={isLoading}
          onClick={() => void loadCustomers()}
          className="px-3 py-2 rounded-xl border border-[#E8ECF0] bg-white hover:bg-[#F5F7FA] text-[12px] font-semibold text-[#111827] inline-flex items-center gap-1.5 transition disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Refresh List</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Compose Broadcast Form */}
        <form
          onSubmit={(e) => void handleSendBroadcast(e)}
          className="lg:col-span-5 card-surface rounded-2xl p-4 space-y-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-heading text-[14px] font-bold text-[#111827] flex items-center gap-1.5">
              <BellRing className="w-4 h-4 text-[#EA580C]" />
              <span>Compose Push Message</span>
            </h3>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#FFF7ED] text-[#C2410C] border border-orange-200 tabular-nums">
              {selectedPhones.size} selected
            </span>
          </div>

          <div>
            <label
              htmlFor="broadcast-title"
              className="block text-[12px] font-semibold text-[#111827] mb-1"
            >
              Title *
            </label>
            <input
              id="broadcast-title"
              type="text"
              required
              maxLength={100}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setSendError('');
              }}
              placeholder="e.g., Evening Chai & Momos Special ☕"
              className="w-full rounded-xl border border-[#E8ECF0] bg-white px-3 py-2.5 text-[13px] text-[#111827] focus:outline-none focus:border-[#EA580C]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label
                htmlFor="broadcast-message"
                className="block text-[12px] font-semibold text-[#111827]"
              >
                Message *
              </label>
              <span className="text-[10px] text-[#6B7280] tabular-nums">
                {message.length}/400
              </span>
            </div>
            <textarea
              id="broadcast-message"
              required
              rows={4}
              maxLength={400}
              value={message}
              onChange={(e) => {
                setMessage(e.target.value);
                setSendError('');
              }}
              placeholder="Type your announcement, promo code, or cafe update..."
              className="w-full rounded-xl border border-[#E8ECF0] bg-white px-3 py-2.5 text-[13px] text-[#111827] focus:outline-none focus:border-[#EA580C] resize-y"
            />
          </div>

          <div className="rounded-xl bg-[#F5F7FA] border border-[#E8ECF0] px-3 py-2.5 text-[11px] text-[#6B7280] space-y-1">
            <p className="font-semibold text-[#111827]">
              Selected Recipients: {selectedPhones.size} customer(s)
            </p>
            <p>
              Browser Push Ready: <strong className="text-[#15803D]">{selectedPushReadyCount}</strong>{' '}
              • Use the green <strong>WhatsApp</strong> button beside any customer as backup if they
              haven&apos;t enabled browser push notifications.
            </p>
          </div>

          {sendError && (
            <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3 py-2.5 text-[12px] font-medium text-[#991B1B] flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#DC2626]" />
              <span>{sendError}</span>
            </div>
          )}

          {lastResult && (
            <div className="rounded-xl bg-[#F0FDF4] border border-green-200 px-3 py-2.5 text-[12px] text-[#166534] space-y-1">
              <p className="font-bold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-[#15803D]" />
                <span>Custom Broadcast Completed</span>
              </p>
              <p className="text-[11px] tabular-nums">
                Targeted: <strong>{lastResult.targetedPhones ?? 0}</strong> customers • Active Push
                Tokens: <strong>{lastResult.matchedSubscriptions ?? 0}</strong> • Delivered:{' '}
                <strong>{lastResult.sent ?? 0}</strong>
                {lastResult.failed ? ` • Failed: ${lastResult.failed}` : ''}
              </p>
              {(lastResult.matchedSubscriptions ?? 0) === 0 && (
                <p className="text-[11px] text-[#9A3412]">
                  None of the selected numbers have enabled browser push yet — tap the WhatsApp
                  button next to each customer to send this message directly.
                </p>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={
              isSending ||
              selectedPhones.size === 0 ||
              title.trim().length < 2 ||
              message.trim().length < 2
            }
            className="w-full py-3 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] disabled:opacity-50 text-white text-[13px] font-bold inline-flex items-center justify-center gap-2 transition"
          >
            {isSending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            <span>
              {isSending
                ? 'Sending Custom Notification...'
                : `Send Custom Notification (${selectedPhones.size})`}
            </span>
          </button>
        </form>

        {/* Right: Selectable Unique Customers List + WhatsApp Backup */}
        <div className="lg:col-span-7 card-surface rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-[#E8ECF0] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[#EA580C]" />
                <h3 className="font-heading text-[14px] font-bold text-[#111827]">
                  Past Order Customers ({customers.length})
                </h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F0FDF4] text-[#15803D] border border-green-200 tabular-nums">
                  {pushReadyTotalCount} Push Ready
                </span>
              </div>

              <button
                type="button"
                onClick={() => setOnlyPushReady((v) => !v)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition ${
                  onlyPushReady
                    ? 'bg-[#15803D] text-white border-[#15803D]'
                    : 'bg-white text-[#6B7280] border-[#E8ECF0] hover:text-[#111827]'
                }`}
              >
                {onlyPushReady ? 'Showing Push Ready ✓' : 'Filter Push Ready'}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-3.5 h-3.5 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by customer name or phone..."
                  className="w-full pl-8 pr-3 py-2 rounded-xl border border-[#E8ECF0] bg-[#F5F7FA] focus:bg-white text-[12px] text-[#111827] focus:outline-none focus:border-[#EA580C]"
                />
              </div>

              <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-[#E8ECF0] bg-white hover:bg-[#F5F7FA] text-[12px] font-semibold text-[#111827] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={allVisibleSelected}
                  disabled={filteredCustomers.length === 0}
                  onChange={handleToggleSelectAll}
                  className="rounded border-slate-300 text-[#EA580C] focus:ring-[#EA580C]"
                />
                <span>
                  {allVisibleSelected
                    ? `Deselect All (${filteredCustomers.length})`
                    : `Select All (${filteredCustomers.length})`}
                </span>
              </label>
            </div>
          </div>

          {loadError && (
            <div className="m-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3 py-2.5 text-[12px] text-[#991B1B]">
              {loadError}
            </div>
          )}

          {isLoading ? (
            <div className="p-10 text-center text-[13px] text-[#6B7280] flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-[#EA580C]" />
              <span>Loading unique customers from orders...</span>
            </div>
          ) : filteredCustomers.length === 0 ? (
            <div className="p-10 text-center text-[13px] text-[#6B7280]">
              {customers.length === 0
                ? 'No customers found in orders yet.'
                : 'No customers match your current filter.'}
            </div>
          ) : (
            <div className="divide-y divide-[#E8ECF0] max-h-[460px] overflow-y-auto">
              {filteredCustomers.map((cust) => {
                const checked = selectedPhones.has(cust.phone);
                const waUrl = buildCustomerBroadcastWhatsAppUrl(cust, title, message);

                return (
                  <div
                    key={cust.phone}
                    className={`px-4 py-3 flex items-center justify-between gap-3 transition ${
                      checked ? 'bg-[#FFF7ED]/50' : 'hover:bg-[#FAFBFD]'
                    }`}
                  >
                    <label className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleCustomer(cust.phone)}
                        className="w-4 h-4 rounded border-slate-300 text-[#EA580C] focus:ring-[#EA580C] shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[13px] font-bold text-[#111827] truncate">
                            {cust.name}
                          </span>
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-[#F5F7FA] border border-[#E8ECF0] text-[#6B7280] tabular-nums">
                            {cust.ordersCount} {cust.ordersCount === 1 ? 'order' : 'orders'}
                          </span>
                          {cust.hasPushSubscription ? (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#F0FDF4] text-[#15803D] border border-green-200">
                              Push Ready
                            </span>
                          ) : (
                            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-slate-100 text-[#6B7280]">
                              No Push
                            </span>
                          )}
                        </div>
                        <p className="text-[12px] text-[#6B7280] font-mono mt-0.5">
                          +91 {cust.phone}
                        </p>
                      </div>
                    </label>

                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={`Send WhatsApp backup message to ${cust.name}`}
                      className="shrink-0 px-3 py-1.5 rounded-xl bg-[#25D366] hover:bg-[#1EBE5A] text-white text-[11px] font-semibold inline-flex items-center gap-1 transition"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp</span>
                    </a>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

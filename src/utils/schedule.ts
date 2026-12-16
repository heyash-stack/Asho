/**
 * Cafe operating hours & scheduled delivery helpers for Asho.
 * Operating window: 8:00 AM – 9:00 PM (08:00 – 21:00) local time.
 */

export const CAFE_OPEN_HOUR = 8; // 8:00 AM
export const CAFE_CLOSE_HOUR = 21; // 9:00 PM
export const CAFE_OPERATING_HOURS_LABEL = '8:00 AM – 9:00 PM';
export const MIN_SCHEDULE_LEAD_MINUTES = 30;
export const MAX_SCHEDULE_DAYS_AHEAD = 7;

export interface ScheduleTimeSlot {
  value: string; // "HH:mm"
  label: string; // "6:30 PM"
}

export function formatLocalDateInput(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getScheduleDateBounds(): { minDate: string; maxDate: string } {
  const now = new Date();
  const max = new Date(now);
  max.setDate(max.getDate() + MAX_SCHEDULE_DAYS_AHEAD);
  return {
    minDate: formatLocalDateInput(now),
    maxDate: formatLocalDateInput(max),
  };
}

function formatSlotLabel(hour24: number, minute: number): string {
  const suffix = hour24 >= 12 ? 'PM' : 'AM';
  const h12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${h12}:${String(minute).padStart(2, '0')} ${suffix}`;
}

/**
 * Generates valid 30-minute time slots within cafe operating hours (8:00 AM – 9:00 PM)
 * for the given local date (`YYYY-MM-DD`). For today, skips slots sooner than 30 minutes from now.
 */
export function getAvailableTimeSlotsForDate(dateStr: string): ScheduleTimeSlot[] {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return [];
  const [y, m, d] = dateStr.split('-').map(Number);
  const now = new Date();
  const minAllowedMs = now.getTime() + MIN_SCHEDULE_LEAD_MINUTES * 60 * 1000;

  const slots: ScheduleTimeSlot[] = [];
  for (let hour = CAFE_OPEN_HOUR; hour <= CAFE_CLOSE_HOUR; hour += 1) {
    const minutes = hour === CAFE_CLOSE_HOUR ? [0] : [0, 30];
    for (const min of minutes) {
      const candidate = new Date(y, m - 1, d, hour, min, 0, 0);
      if (candidate.getTime() >= minAllowedMs) {
        slots.push({
          value: `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`,
          label: formatSlotLabel(hour, min),
        });
      }
    }
  }
  return slots;
}

/**
 * Picks the earliest valid default date + time slot within cafe operating hours.
 */
export function getDefaultScheduleSelection(): { date: string; time: string } {
  const today = new Date();
  const todayStr = formatLocalDateInput(today);
  const todaySlots = getAvailableTimeSlotsForDate(todayStr);
  if (todaySlots.length > 0) {
    return { date: todayStr, time: todaySlots[0].value };
  }

  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowStr = formatLocalDateInput(tomorrow);
  const tomorrowSlots = getAvailableTimeSlotsForDate(tomorrowStr);
  return {
    date: tomorrowStr,
    time: tomorrowSlots[0]?.value ?? '08:00',
  };
}

/**
 * Validates local date (`YYYY-MM-DD`) and time (`HH:mm`) against cafe operating hours
 * and returns an ISO-8601 timestamp string or an error message.
 */
export function buildValidatedScheduleIso(
  dateStr: string,
  timeStr: string
): { iso: string | null; error?: string } {
  if (!dateStr || !timeStr) {
    return { iso: null, error: 'Please choose both a date and a time slot.' };
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d) || !Number.isFinite(hh) || !Number.isFinite(mm)) {
    return { iso: null, error: 'Invalid schedule date or time.' };
  }

  const totalMins = hh * 60 + mm;
  if (totalMins < CAFE_OPEN_HOUR * 60 || totalMins > CAFE_CLOSE_HOUR * 60) {
    return {
      iso: null,
      error: `Please pick a time within cafe operating hours (${CAFE_OPERATING_HOURS_LABEL}).`,
    };
  }

  const scheduled = new Date(y, m - 1, d, hh, mm, 0, 0);
  const now = new Date();
  if (scheduled.getTime() < now.getTime() + 15 * 60 * 1000) {
    return { iso: null, error: 'Scheduled time must be at least 30 minutes from now.' };
  }

  const maxDate = new Date(now);
  maxDate.setDate(maxDate.getDate() + MAX_SCHEDULE_DAYS_AHEAD + 1);
  if (scheduled.getTime() > maxDate.getTime()) {
    return {
      iso: null,
      error: `Orders can be scheduled up to ${MAX_SCHEDULE_DAYS_AHEAD} days in advance.`,
    };
  }

  return { iso: scheduled.toISOString() };
}

/**
 * Formats a `scheduled_for` ISO string cleanly for customer & partner cards
 * (e.g., "Today, 6:30 PM", "Tomorrow, 11:00 AM", or "18 Dec, 5:00 PM").
 */
export function formatScheduledFor(iso?: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;

  const now = new Date();
  const todayStr = formatLocalDateInput(now);
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowStr = formatLocalDateInput(tomorrow);
  const targetStr = formatLocalDateInput(date);

  const timePart = date.toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });

  if (targetStr === todayStr) return `Today, ${timePart}`;
  if (targetStr === tomorrowStr) return `Tomorrow, ${timePart}`;

  const datePart = date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
  return `${datePart}, ${timePart}`;
}

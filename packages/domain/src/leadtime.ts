/** Lead time and scheduling rules. All times are local device time; the server re-validates. */

export const SLOT_HOURS = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19];

export type SlotDay = {
  /** YYYY-MM-DD in local time. */
  date: string;
  label: string;
  weekday: string;
};

function startOfDay(date: Date): Date {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function nextDays(count: number, now: Date = new Date()): SlotDay[] {
  const days: SlotDay[] = [];
  const base = startOfDay(now);
  for (let i = 0; i < count; i += 1) {
    const date = new Date(base);
    date.setDate(base.getDate() + i);
    days.push({
      date: toDateKey(date),
      label: i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : date.toLocaleDateString('en-UG', { day: 'numeric', month: 'short' }),
      weekday: date.toLocaleDateString('en-UG', { weekday: 'short' }),
    });
  }
  return days;
}

/** Earliest selectable time for a date, respecting lead time and opening hours. */
export function earliestSlotFor(
  dateKey: string,
  leadTimeHours: number,
  now: Date = new Date(),
): { hour: number; minute: number } | null {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return null;
  const earliest = new Date(now.getTime() + Math.max(0, leadTimeHours) * 60 * 60 * 1000);
  // Round up to the next 15 minutes.
  const roundedMinutes = Math.ceil(earliest.getMinutes() / 15) * 15;
  earliest.setMinutes(roundedMinutes, 0, 0);

  const dayStart = new Date(y, m - 1, d, SLOT_HOURS[0] ?? 9, 0, 0, 0);
  const dayEnd = new Date(y, m - 1, d, SLOT_HOURS[SLOT_HOURS.length - 1] ?? 19, 0, 0, 0);

  if (earliest > dayEnd) return null;
  const start = earliest > dayStart ? earliest : dayStart;
  return { hour: start.getHours(), minute: start.getMinutes() };
}

export function availableHours(
  dateKey: string,
  leadTimeHours: number,
  now: Date = new Date(),
): number[] {
  const earliest = earliestSlotFor(dateKey, leadTimeHours, now);
  if (!earliest) return [];
  return SLOT_HOURS.filter((hour) => hour > earliest.hour || (hour === earliest.hour && earliest.minute === 0));
}

export function formatSlot(dateKey: string, hour: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const date = new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1, hour, 0, 0);
  return date.toLocaleString('en-UG', { weekday: 'short', hour: 'numeric', minute: '2-digit' });
}

export function formatSchedule(iso: string | null): string {
  if (!iso) return 'ASAP';
  const date = new Date(iso);
  const today = toDateKey(new Date());
  const tomorrowDate = new Date();
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);
  const key = toDateKey(date);
  const day = key === today ? 'Today' : key === toDateKey(tomorrowDate) ? 'Tomorrow' : date.toLocaleDateString('en-UG', { day: 'numeric', month: 'short' });
  const time = date.toLocaleTimeString('en-UG', { hour: 'numeric', minute: '2-digit' });
  return `${day} ${time}`;
}

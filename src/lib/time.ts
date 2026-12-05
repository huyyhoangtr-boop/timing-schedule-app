import type { Settings } from './types';

export const MIN = 60_000;
export const HOUR = 3_600_000;
export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

type TimeSettings = Pick<Settings, 'weekStartsOn' | 'rolloverHour' | 'dayStartHour' | 'dayEndHour'>;

/**
 * "Logical" time: we shift the clock back by `rolloverHour` so that e.g. work done at
 * 1 am still belongs to the previous day. All calendar math happens in the shifted frame.
 */
function shifted(ts: number, s: TimeSettings): Date {
  return new Date(ts - s.rolloverHour * HOUR);
}

function pad(n: number) {
  return String(n).padStart(2, '0');
}

function keyOf(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Position of `ts` inside its week: 0 = first day of the week … 6 = last day. */
export function dayIndex(ts: number, s: TimeSettings): number {
  return (shifted(ts, s).getDay() - s.weekStartsOn + 7) % 7;
}

/** Weekday (0 = Sunday) for a given index inside the week. */
export function weekdayOfIndex(index: number, s: Pick<Settings, 'weekStartsOn'>): number {
  return (s.weekStartsOn + index) % 7;
}

/** Real epoch ms of the logical start of the day containing `ts`. */
export function dayStart(ts: number, s: TimeSettings): number {
  const d = shifted(ts, s);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() + s.rolloverHour * HOUR;
}

/** Real epoch ms of the logical start of the week containing `ts`. */
export function weekStart(ts: number, s: TimeSettings): number {
  const d = shifted(ts, s);
  const idx = dayIndex(ts, s);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - idx).getTime() + s.rolloverHour * HOUR;
}

/** Real epoch ms of the start of day `index` in the week starting at `weekStartTs`. DST-safe. */
export function dayOfWeek(weekStartTs: number, index: number, s: TimeSettings): number {
  const d = shifted(weekStartTs, s);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + index).getTime() + s.rolloverHour * HOUR;
}

/** Stable key for a week: YYYY-MM-DD of its first (logical) day. */
export function weekKey(ts: number, s: TimeSettings): string {
  return keyOf(shifted(weekStart(ts, s), s));
}

export function dayKey(ts: number, s: TimeSettings): string {
  return keyOf(shifted(ts, s));
}

/** Fraction (0..1) of today's working window that has elapsed. */
export function dayFraction(ts: number, s: TimeSettings): number {
  const elapsedH = (ts - dayStart(ts, s)) / HOUR; // hours since logical midnight
  const startH = s.dayStartHour - s.rolloverHour;
  const endH = s.dayEndHour - s.rolloverHour;
  if (endH <= startH) return 0;
  return Math.min(1, Math.max(0, (elapsedH - startH) / (endH - startH)));
}

/** Real epoch ms of the working-window start/end hour on the given logical day. */
export function windowTime(dayStartTs: number, hour: number, s: TimeSettings): number {
  return dayStartTs + (hour - s.rolloverHour) * HOUR;
}

export function fmtMin(min: number, opts: { short?: boolean } = {}): string {
  const m = Math.max(0, Math.round(min));
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (opts.short) {
    if (h === 0) return `${r}m`;
    if (r === 0) return `${h}h`;
    return `${h}h${pad(r)}`;
  }
  if (h === 0) return `${r}m`;
  if (r === 0) return `${h}h`;
  return `${h}h ${r}m`;
}

export function fmtHours(min: number, digits = 1): string {
  const h = min / 60;
  return `${Number.isInteger(h) ? h : h.toFixed(digits)}h`;
}

export function fmtClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export function fmtTimeOfDay(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function fmtDate(ts: number, opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }): string {
  return new Date(ts).toLocaleDateString([], opts);
}

export function fmtHourLabel(h: number): string {
  const hh = ((h % 24) + 24) % 24;
  const suffix = hh < 12 ? 'am' : 'pm';
  const disp = hh % 12 === 0 ? 12 : hh % 12;
  return `${disp}${suffix}`;
}

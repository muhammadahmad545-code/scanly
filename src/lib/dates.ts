import { toIso } from './extract';
import type { DateKind } from './extract';

export const KIND_LABELS: Record<DateKind, string> = {
  expiry: 'Expires',
  due: 'Due',
  warranty: 'Warranty ends',
  issued: 'Issued',
  other: 'Date',
};

export function daysUntil(iso: string, now = new Date()): number {
  const [y, m, d] = iso.split('-').map(Number);
  const target = new Date(y, m - 1, d).getTime();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.round((target - today) / 86_400_000);
}

export function formatIso(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export function relativeDays(days: number): string {
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days === -1) return 'yesterday';
  if (days < 0) return `${-days} days ago`;
  if (days < 60) return `in ${days} days`;
  const months = Math.round(days / 30);
  return months < 24 ? `in ${months} months` : `in ${Math.round(days / 365)} years`;
}

export function tone(days: number): 'danger' | 'warning' | 'textMuted' {
  if (days < 0) return 'danger';
  if (days <= 14) return 'warning';
  return 'textMuted';
}

/** The reminder moment for an ISO day, `daysBefore` days earlier, at the chosen time (9:00 by default). */
export function reminderTime(iso: string, daysBefore: number, at: { hour: number; minute: number } = { hour: 9, minute: 0 }): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d - daysBefore, at.hour, at.minute, 0);
}

const VERB: Record<DateKind, string> = { expiry: 'expires', due: 'is due', warranty: 'warranty ends', issued: 'was issued', other: 'has a date' };

/** A reminder's words. The date named is always the document's own date, not the day the reminder arrives. */
export function reminderText(docTitle: string, kind: DateKind, iso: string, daysBefore: number): { title: string; body: string } {
  const [y, m, d] = iso.split('-').map(Number);
  const day = new Date(y, m - 1, d).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
  const when = daysBefore === 0 ? 'today' : daysBefore === 1 ? 'tomorrow' : `in ${daysBefore} days`;
  return { title: `${docTitle} ${VERB[kind]} ${when}`, body: `On ${day}. Tap to open it in Scanly.` };
}

/** Today as YYYY-MM-DD on this phone. (toISOString is UTC: in Pakistan it names the previous day until 5:00.) */
export function localDay(now = new Date()): string {
  return toIso(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

/** Every month from the oldest one to this month (at most `max`), so a month without spending shows as a gap. */
export function monthSeries(spending: { month: string; total: number }[], thisMonth: string, max = 12): { month: string; total: number }[] {
  const totals = new Map(spending.map((s) => [s.month, s.total]));
  const oldest = [...totals.keys()].sort()[0] ?? thisMonth;
  const out: { month: string; total: number }[] = [];
  let [y, m] = thisMonth.split('-').map(Number);
  while (out.length < max) {
    const month = `${y}-${String(m).padStart(2, '0')}`;
    out.unshift({ month, total: totals.get(month) ?? 0 });
    if (month <= oldest) break;
    if (--m === 0) {
      m = 12;
      y--;
    }
  }
  return out;
}

/** Next value of a - / + stepper. Lands on multiples of `step`, and `wrap` goes round from the last one to `min`. */
export function stepValue(value: number, delta: number, min: number, max: number, wrap: boolean): number {
  const step = Math.abs(delta);
  const down = min + Math.floor((value - min) / step) * step;
  const next = delta > 0 ? down + step : down === value ? value - step : down;
  if (!wrap) return Math.min(max, Math.max(min, next));
  if (next > max) return min;
  if (next < min) return min + Math.floor((max - min) / step) * step;
  return next;
}

/** The big number on an Upcoming card: days while they mean something, then months or years. */
export function countdown(days: number): { value: string; unit: string } {
  const n = Math.abs(days);
  const [value, unit] = n < 100 ? [n, 'day'] : n < 730 ? [Math.round(n / 30.4), 'month'] : [Math.round(n / 365.25), 'year'];
  return { value: String(value), unit: days < 0 ? `${unit}${value === 1 ? '' : 's'} ago` : `${unit}${value === 1 ? '' : 's'}` };
}

export function clockText(at: { hour: number; minute: number }): string {
  return new Date(2000, 0, 1, at.hour, at.minute).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

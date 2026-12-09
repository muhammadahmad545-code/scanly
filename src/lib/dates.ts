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

export function clockText(at: { hour: number; minute: number }): string {
  return new Date(2000, 0, 1, at.hour, at.minute).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

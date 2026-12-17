import { Native } from './capture';
import { allDates } from './db';
import type { DateRow } from './db';
import { daysUntil } from './dates';
import { lockSetting } from './settings';

const KIND_WORDS: Record<string, string> = { expiry: 'expires', due: 'due', warranty: 'warranty ends' };

/** Rows for the "Coming up" widget, which shows three: overdue in the last week, then the soonest. More are sent, so it moves on by itself as days pass. */
export function widgetItems(dates: DateRow[], now = new Date()): { title: string; kind: string; at: number }[] {
  return dates
    .filter((d) => daysUntil(d.iso, now) >= -7)
    .slice(0, 12)
    .map((d) => {
      const [y, m, day] = d.iso.slice(0, 10).split('-').map(Number);
      return { title: d.docTitle ?? 'Document', kind: KIND_WORDS[d.kind] ?? 'date', at: new Date(y, m - 1, day).getTime() };
    });
}

/** Push the latest dates to the home-screen widget. Best effort: the widget is optional. */
export function publishWidget(dates: DateRow[]): void {
  try {
    Native.setWidgetData(JSON.stringify(widgetItems(dates)), lockSetting.get());
  } catch {
    // Older native build or no widget support.
  }
}

export async function refreshWidget(): Promise<void> {
  try {
    publishWidget(await allDates());
  } catch {
    // Database still locked or unavailable; the next screen load publishes again.
  }
}

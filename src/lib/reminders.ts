import * as Notifications from 'expo-notifications';
import { daysUntil, reminderText, reminderTime } from './dates';
import { remindedDates, replaceReminderIds } from './db';
import { leadDaysSetting, reminderAtSetting } from './settings';
import type { DateKind } from './extract';

const CHANNEL = 'paperwork-reminders';

export function setupNotifications(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
  Notifications.setNotificationChannelAsync(CHANNEL, {
    name: 'Expiry and due-date reminders',
    importance: Notifications.AndroidImportance.HIGH,
  }).catch(() => {});
}

export async function ensurePermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

/** Only these kinds are worth a reminder, and only while the day has not passed. */
export const canRemind = (kind: DateKind, iso: string) => ['expiry', 'due', 'warranty'].includes(kind) && daysUntil(iso) >= 0;

export interface ReminderFor {
  id: string;
  kind: DateKind;
  iso: string;
}

/**
 * Schedules a heads-up the chosen number of days before and one on the day. Past times are skipped.
 * Each date has two fixed ids, so planning it again replaces its reminders and can never double them.
 */
export async function scheduleFor(date: ReminderFor, docTitle: string, docId: string): Promise<string[]> {
  const ids: string[] = [];
  for (const daysBefore of [...new Set([leadDaysSetting.get(), 0])]) {
    const at = reminderTime(date.iso, daysBefore, reminderAtSetting.get());
    if (at.getTime() <= Date.now()) continue;
    const id = await Notifications.scheduleNotificationAsync({
      identifier: `${date.id}-${daysBefore === 0 ? 'day' : 'early'}`,
      content: { ...reminderText(docTitle, date.kind, date.iso, daysBefore), data: { url: `paperwork://doc/${docId}` } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: CHANNEL },
    });
    ids.push(id);
  }
  return ids;
}

/** Cancel the old reminders for a date and schedule fresh ones, e.g. after a title change. */
export async function reschedule(oldIds: string[], date: ReminderFor, docTitle: string, docId: string): Promise<string[]> {
  await cancelAll(oldIds);
  return scheduleFor(date, docTitle, docId);
}

export async function cancelAll(ids: string[]): Promise<void> {
  await Promise.all(ids.map((id) => Notifications.cancelScheduledNotificationAsync(id).catch(() => {})));
}

export const cancelEverything = () => Notifications.cancelAllScheduledNotificationsAsync();

/**
 * Plans every reminder that is on again: after the lead days or time changed, after a restore, and at
 * launch, because Android drops an app's alarms when it is force-stopped. Returns the dates that now
 * have a reminder waiting.
 */
export async function rescheduleAll(): Promise<string[]> {
  const planned: string[] = [];
  for (const d of await remindedDates()) {
    const ids = await reschedule(d.reminderIds, d, d.docTitle ?? 'Document', d.docId);
    // Turned off, marked done or deleted in the meantime: that choice wins.
    if (!(await replaceReminderIds(d.id, ids))) await cancelAll(ids);
    else if (ids.length > 0) planned.push(d.id);
  }
  return planned;
}

export async function replanAtLaunch(): Promise<void> {
  if ((await Notifications.getPermissionsAsync()).granted) await rescheduleAll();
}

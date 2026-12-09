import * as Application from 'expo-application';
import { backupFileName, pageFiles, parseBackupData, planRestore, type BackupData } from './backupData';
import Native from '../../modules/paperwork-native';
import { allDocumentIds, backupDocuments, insertRestored, setDateReminders } from './db';
import { ensurePermission, scheduleFor } from './reminders';
import { leadDaysSetting, sortSetting } from './settings';
import { refreshWidget } from './widget';

/** Asks where to save, then writes the backup. Null when the user cancelled the save screen. */
export async function saveBackup(password: string | null): Promise<{ documents: number; pages: number; missing: number } | null> {
  const uri = await Native.pickBackupDestination(backupFileName());
  if (!uri) return null;
  const documents = await backupDocuments();
  const data: BackupData = {
    format: 'scanly-backup',
    version: 1,
    exportedAt: Date.now(),
    appVersion: Application.nativeApplicationVersion ?? '',
    settings: { leadDays: leadDaysSetting.get(), sort: sortSetting.get() },
    documents,
  };
  const result = await Native.exportBackup(uri, JSON.stringify(data), pageFiles(documents), password);
  return { documents: documents.length, pages: documents.reduce((n, d) => n + d.pages.length, 0), missing: result.missing };
}

export type Inspected = { ok: true; data: BackupData } | { ok: false; reason: 'needsPassword' | 'wrongPassword' };

export async function inspect(uri: string, password: string | null): Promise<Inspected> {
  try {
    return { ok: true, data: parseBackupData(await Native.inspectBackup(uri, password)) };
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === 'ERR_NEEDS_PASSWORD') return { ok: false, reason: 'needsPassword' };
    if (code === 'ERR_WRONG_PASSWORD') return { ok: false, reason: 'wrongPassword' };
    throw error;
  }
}

/**
 * Pages first (into this phone's vault, re-encrypted with its own key), then the database rows in
 * one transaction. If the app dies in between, the launch-time orphan sweep removes the pages.
 * Reminders are scheduled again on this phone for future dates that had them on.
 */
export async function restore(uri: string, password: string | null, data: BackupData) {
  const { add, skip } = planRestore(data, await allDocumentIds());
  if (add.length > 0) {
    await Native.restoreBackupPages(uri, password, add.map((d) => d.id));
    await insertRestored(add);
  }
  leadDaysSetting.set(data.settings.leadDays);
  sortSetting.set(data.settings.sort as ReturnType<typeof sortSetting.get>);
  let reminders = 0;
  const wanted = add.flatMap((d) => d.dates.filter((x) => x.remind && !x.done).map((x) => ({ doc: d, date: x })));
  if (wanted.length > 0 && (await ensurePermission().catch(() => false))) {
    for (const { doc, date } of wanted) {
      try {
        const ids = await scheduleFor(doc.title, date.kind, date.iso, data.settings.leadDays, doc.id);
        await setDateReminders(date.id, true, ids);
        reminders += ids.length > 0 ? 1 : 0;
      } catch {
        // A reminder that cannot be scheduled must not undo the restore.
      }
    }
  }
  await refreshWidget().catch(() => {});
  return { added: add.length, skipped: skip, reminders };
}

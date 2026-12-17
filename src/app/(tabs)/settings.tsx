import { Button, Card, Chip, Hero, ListItem, Screen, SectionTitle, TAB_BAR_SPACE, Text, Toggle, UpdatesSection, themePreference, toMessage, useTheme, useToast, useUpdater } from '@basalt/core';
import { canUseLock, useLock } from '@basalt/core/src/lock/LockGate';
import ArchiveRestore from 'lucide-react-native/icons/archive-restore';
import HardDriveDownload from 'lucide-react-native/icons/hard-drive-download';
import LayoutDashboard from 'lucide-react-native/icons/layout-dashboard';
import LayoutGrid from 'lucide-react-native/icons/layout-grid';
import PanelTop from 'lucide-react-native/icons/panel-top';
import ShieldCheck from 'lucide-react-native/icons/shield-check';
import Sparkles from 'lucide-react-native/icons/sparkles';
import Trash2 from 'lucide-react-native/icons/trash';
import Palette from 'lucide-react-native/icons/palette';
import { useRouter } from 'expo-router';
import React from 'react';
import { Alert, View } from 'react-native';
import { PasswordDialog } from '../../components/PasswordDialog';
import type { BackupData } from '../../lib/backupData';
import { inspect, restore, saveBackup } from '../../lib/backup';
import { Native } from '../../lib/capture';
import { deleteDatabase, wipeAll } from '../../lib/db';
import { refreshWidget } from '../../lib/widget';
import { Stepper, TimeField } from '../../components/Stepper';
import { clockText } from '../../lib/dates';
import { cancelEverything, rescheduleAll } from '../../lib/reminders';
import { UPDATE_SOURCE, leadDaysSetting, lockSetting, onboardedSetting, reminderAtSetting } from '../../lib/settings';

const THEME_LABEL = { system: 'System', light: 'Light', dark: 'Dark' } as const;

export default function Settings() {
  const { spacing } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const [theme] = themePreference.use();
  const [lock, setLock] = lockSetting.use();
  const [lead, setLead] = leadDaysSetting.use();
  const [at, setAt] = reminderAtSetting.use();
  // Reminders already turned on move to the new day and time straight away.
  const replan = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const changeReminders = (next: () => void) => {
    next();
    if (replan.current) clearTimeout(replan.current);
    replan.current = setTimeout(() => {
      rescheduleAll().catch(() => toast('Some reminders could not be moved. Turn them off and on again.', 'danger'));
    }, 800);
  };
  const updater = useUpdater({ source: UPDATE_SOURCE, auto: false });
  const appLock = useLock();
  const [busy, setBusy] = React.useState<'save' | 'restore' | null>(null);
  const [dialog, setDialog] = React.useState<null | { mode: 'create' } | { mode: 'unlock'; uri: string; error: string | null }>(null);

  const finishBackup = async (password: string | null) => {
    setDialog(null);
    setBusy('save');
    try {
      const saved = await appLock.runExternal(() => saveBackup(password));
      if (saved) {
        const docs = saved.documents === 1 ? '1 document' : `${saved.documents} documents`;
        const missing = saved.missing > 0 ? `\n\n${saved.missing} damaged page files could not be read and were left out.` : '';
        Alert.alert(
          'Backup saved',
          `${docs} with ${saved.pages} page${saved.pages === 1 ? '' : 's'}, their dates and your settings are in the file.${password ? ' It is protected with your password.' : ''} On a new phone, install Scanly and use Restore from a backup.${missing}`,
        );
      }
    } catch (error) {
      toast(toMessage(error, 'Could not save the backup.'), 'danger');
    } finally {
      setBusy(null);
    }
  };

  const confirmRestore = (uri: string, password: string | null, data: BackupData) => {
    const when = data.exportedAt > 0 ? new Date(data.exportedAt).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'an unknown date';
    const docs = data.documents.length === 1 ? '1 document' : `${data.documents.length} documents`;
    Alert.alert('Restore this backup?', `Made ${when}, with ${docs}.\n\nDocuments already on this phone are kept; ones that are already here are skipped. Reminders are set again for upcoming dates.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Restore',
        onPress: async () => {
          setBusy('restore');
          try {
            const r = await restore(uri, password, data);
            const parts = [r.added === 1 ? '1 document added' : `${r.added} documents added`];
            if (r.skipped > 0) parts.push(`${r.skipped} were already here`);
            if (r.reminders > 0) parts.push(r.reminders === 1 ? '1 date has a reminder' : `${r.reminders} dates have reminders`);
            Alert.alert('Restore finished', `${parts.join(', ')}.${r.notificationsOff ? ' Notifications are off, so reminders will not show until you allow them.' : ''}`);
          } catch (error) {
            toast(toMessage(error, 'Could not restore the backup.'), 'danger');
          } finally {
            setBusy(null);
          }
        },
      },
    ]);
  };

  const openBackup = async (uri: string, password: string | null) => {
    const result = await inspect(uri, password);
    if (result.ok) {
      setDialog(null);
      confirmRestore(uri, password, result.data);
    } else {
      setDialog({ mode: 'unlock', uri, error: result.reason === 'wrongPassword' ? 'That password is not right for this backup.' : null });
    }
  };

  const startRestore = async () => {
    setBusy('restore');
    try {
      const uri = await appLock.runExternal(() => Native.pickBackupFile());
      if (uri) await openBackup(uri, null);
    } catch (error) {
      toast(toMessage(error, 'Could not open that file.'), 'danger');
    } finally {
      setBusy(null);
    }
  };

  const unlockBackup = async (password: string | null) => {
    if (dialog?.mode !== 'unlock') return;
    setBusy('restore');
    try {
      await openBackup(dialog.uri, password);
    } catch (error) {
      setDialog(null);
      toast(toMessage(error, 'Could not open that file.'), 'danger');
    } finally {
      setBusy(null);
    }
  };

  const wipe = () =>
    Alert.alert('Erase everything?', 'All documents, pages and reminders are permanently erased from this phone. This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Erase',
        style: 'destructive',
        onPress: async () => {
          try {
            await cancelEverything();
            // When the database cannot be opened (its key is lost), remove it so the app can start again.
            await wipeAll().catch(() => deleteDatabase());
            await Native.wipeVault();
            await refreshWidget();
            toast('Everything erased', 'success');
          } catch (error) {
            toast(toMessage(error), 'danger');
          }
        },
      },
    ]);

  return (
    <Screen aurora bottomSpace={TAB_BAR_SPACE}>
      <Hero overline="Scanly" title="Settings" />

      <SectionTitle title="Security" />
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="bodyStrong">App lock</Text>
          <Text variant="caption" color="textMuted">
            Fingerprint, face or your screen lock when Scanly opens and after 30 seconds away. Also hides documents from screenshots and the recent-apps view.
          </Text>
        </View>
        <Toggle
          value={lock}
          accessibilityLabel="App lock"
          onChange={async (on) => {
            if (on && !(await canUseLock())) return toast('Set up a screen lock on this phone first.', 'danger');
            setLock(on);
          }}
        />
      </Card>

      <SectionTitle title="Reminders" />
      <Card style={{ gap: spacing.sm }}>
        <Text variant="caption" color="textMuted">
          A heads-up before an expiry, due or warranty date, plus one on the day. Changes apply to every reminder that is on.
        </Text>
        <Text variant="bodyStrong">Heads-up</Text>
        <Stepper
          label="Days before"
          value={lead}
          min={0}
          max={60}
          format={(d) => (d === 0 ? 'Only on the day' : `${d} day${d === 1 ? '' : 's'} before`)}
          onChange={(d) => changeReminders(() => setLead(d))}
        />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {[1, 3, 7, 14, 30].map((d) => (
            <Chip key={d} label={`${d} day${d === 1 ? '' : 's'}`} selected={lead === d} onPress={() => changeReminders(() => setLead(d))} />
          ))}
        </View>
        <Text variant="bodyStrong">Time of day · {clockText(at)}</Text>
        <TimeField label="Reminder" minutes={at.hour * 60 + at.minute} onChange={(m) => changeReminders(() => setAt({ hour: Math.floor(m / 60), minute: m % 60 }))} />
      </Card>

      <SectionTitle title="Backup" />
      <Card style={{ paddingVertical: spacing.xs }}>
        <ListItem
          title="Back up to a file"
          subtitle={busy === 'save' ? 'Saving…' : 'Every document, page and date in one file, for a new phone or safekeeping. Save it to Downloads, Drive or anywhere.'}
          icon={HardDriveDownload}
          chevron
          onPress={busy ? undefined : () => setDialog({ mode: 'create' })}
        />
        <ListItem
          title="Restore from a backup"
          subtitle={busy === 'restore' ? 'Restoring…' : 'Bring documents back from a Scanly backup file'}
          icon={ArchiveRestore}
          chevron
          onPress={busy ? undefined : () => void startRestore()}
        />
      </Card>

      <SectionTitle title="Quick access" />
      <Card style={{ paddingVertical: spacing.xs }}>
        <ListItem title="“Coming up” widget" subtitle="Long-press your home screen → Widgets → Scanly. Shows your next three dates; titles stay hidden while the lock is on." icon={LayoutDashboard} />
        <ListItem title="Scan tile" subtitle="Pull down the shade twice, tap the pencil and add “Scan document”." icon={PanelTop} />
        <ListItem title="Shortcuts on the app icon" subtitle="Long-press Scanly’s icon for Scan and Import." icon={LayoutGrid} />
      </Card>

      <SectionTitle title="Appearance" />
      <Card style={{ paddingVertical: spacing.xs }}>
        <ListItem title="Appearance" subtitle={`${THEME_LABEL[theme]} theme · colour, font, text size, layout and motion`} icon={Palette} chevron onPress={() => router.push('/appearance')} />
      </Card>

      <SectionTitle title="Updates" />
      <UpdatesSection updater={updater} />

      <Card style={{ paddingVertical: spacing.xs }}>
        <ListItem
          title="Private by design"
          subtitle="Pages are encrypted with a hardware-backed key and the database with SQLCipher. Text is read on the phone. Nothing is uploaded, and Android's cloud backup is off: only backup files you save yourself leave the phone. The only network request is the update check."
          icon={ShieldCheck}
          iconTone="success"
        />
        <ListItem title="Show the introduction again" icon={Sparkles} chevron onPress={() => onboardedSetting.set(false)} />
      </Card>
      <Button label="Erase all documents" icon={Trash2} variant="danger" onPress={wipe} />
      <PasswordDialog
        visible={dialog !== null}
        mode={dialog?.mode ?? 'create'}
        error={dialog?.mode === 'unlock' ? dialog.error : null}
        busy={busy !== null}
        onCancel={() => setDialog(null)}
        onSubmit={(password) => void (dialog?.mode === 'unlock' ? unlockBackup(password) : finishBackup(password))}
      />
    </Screen>
  );
}

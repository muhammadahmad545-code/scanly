import { Appear, Badge, Button, Card, Chip, Header, IconButton, Pressable, Screen, SectionTitle, Text, TextField, toMessage, useTheme, useToast } from '@basalt/core';
import { useLock } from '@basalt/core/src/lock/LockGate';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Sharing from 'expo-sharing';
import CalendarPlus from 'lucide-react-native/icons/calendar-plus';
import Copy from 'lucide-react-native/icons/copy';
import FileDown from 'lucide-react-native/icons/file-down';
import ImageDown from 'lucide-react-native/icons/image-down';
import Pencil from 'lucide-react-native/icons/pencil';
import Pin from 'lucide-react-native/icons/pin';
import PinOff from 'lucide-react-native/icons/pin-off';
import Trash2 from 'lucide-react-native/icons/trash';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, View } from 'react-native';
import { DateEditor } from '../../components/DateEditor';
import { DateField } from '../../components/DateField';
import { PageImage } from '../../components/PageImage';
import { PageViewer } from '../../components/PageViewer';
import { TotalFields } from '../../components/TotalFields';
import { Native } from '../../lib/capture';
import { KIND_LABELS, clockText, localDay } from '../../lib/dates';
import { addDate, deleteDocument, getDocument, newId, removeDate, setDateDone, setDateReminders, setPinned, updateDocument } from '../../lib/db';
import type { DateRow, DocumentRow, PageRow } from '../../lib/db';
import { TYPE_LABELS, parseTotal } from '../../lib/extract';
import type { DateKind, DocType } from '../../lib/extract';
import { cancelAll, ensurePermission, reschedule, scheduleFor } from '../../lib/reminders';
import { leadDaysSetting, reminderAtSetting } from '../../lib/settings';
import { useConfirmLeave } from '../../lib/useConfirmLeave';
import { refreshWidget } from '../../lib/widget';

type Data = { doc: DocumentRow; pages: PageRow[]; dates: DateRow[] };

const draftOf = (doc: DocumentRow) => ({ title: doc.title, type: doc.type, notes: doc.notes, total: doc.amount ? String(doc.amount) : '', currency: doc.currency ?? '' });

export default function DocumentScreen() {
  const { colors, spacing } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const lock = useLock();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [data, setData] = useState<Data | null | undefined>(undefined);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({ title: '', type: 'document' as DocType, notes: '', total: '', currency: '' });
  const [deleted, setDeleted] = useState(false);
  const [busy, setBusy] = useState<'pdf' | 'page' | null>(null);
  const [showText, setShowText] = useState(false);
  const [viewer, setViewer] = useState<number | null>(null);
  const [adding, setAdding] = useState<{ kind: DateKind; iso: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const result = await getDocument(id);
      setData(result);
      void refreshWidget();
    } catch (error) {
      setData(null);
      toast(toMessage(error), 'danger');
    }
  }, [id, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const changed = editing && !deleted && Boolean(data) && JSON.stringify(draft) !== JSON.stringify(draftOf(data!.doc));
  useConfirmLeave(changed, 'Discard your changes?', 'The changes to this document have not been saved.');
  useEffect(() => {
    if (deleted) router.back();
  }, [deleted, router]);

  if (data === undefined) {
    return (
      <Screen>
        <ActivityIndicator color={colors.accent} />
      </Screen>
    );
  }
  if (data === null) {
    return (
      <Screen>
        <Header title="Not found" onBack={() => router.back()} />
        <Text color="textMuted">This document no longer exists.</Text>
      </Screen>
    );
  }
  const { doc, pages, dates } = data;

  const toggleEdit = () => {
    if (!editing) setDraft(draftOf(doc));
    if (!changed) return setEditing(!editing);
    Alert.alert('Discard your changes?', 'The changes to this document have not been saved.', [
      { text: 'Stay', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => setEditing(false) },
    ]);
  };

  const toggleReminder = async (date: DateRow, remind: boolean) => {
    try {
      if (remind && !(await ensurePermission())) return toast('Turn on notifications for Scanly to get reminders.', 'danger');
      await cancelAll(date.reminderIds);
      const ids = remind ? await scheduleFor(date, doc.title, doc.id) : [];
      await setDateReminders(date.id, remind, ids);
      await load();
    } catch (error) {
      toast(toMessage(error), 'danger');
    }
  };

  // A paid bill or renewed card stops nagging: its reminders are cancelled and it leaves Upcoming.
  const markDone = async (date: DateRow, done: boolean) => {
    try {
      if (done) {
        await cancelAll(date.reminderIds);
        await setDateReminders(date.id, false, []);
      }
      await setDateDone(date.id, done);
      await load();
      toast(done ? 'Marked done. Its reminders are off.' : 'Back on the Upcoming list. Turn its reminder on if you need it.', 'success');
    } catch (error) {
      toast(toMessage(error), 'danger');
    }
  };

  const share = async (kind: 'pdf' | 'page') => {
    setBusy(kind);
    try {
      const uri = kind === 'pdf' ? await Native.exportPdf(pages.map((p) => p.name), doc.title) : await Native.exportPage(pages[0].name, doc.title);
      if (!(await Sharing.isAvailableAsync())) return toast('Sharing is not available on this phone.', 'danger');
      await lock.runExternal(() => Sharing.shareAsync(uri, { mimeType: kind === 'pdf' ? 'application/pdf' : 'image/jpeg', dialogTitle: doc.title }));
    } catch (error) {
      toast(toMessage(error, 'Could not prepare the file.'), 'danger');
    } finally {
      setBusy(null);
    }
  };

  const saveEdit = async () => {
    const title = draft.title.trim();
    if (!title) return toast('The title cannot be empty.', 'danger');
    const amount = parseTotal(draft.total);
    if (amount === undefined) return toast('The total should be a number, like 1,860.50.', 'danger');
    try {
      await updateDocument(doc.id, { title, type: draft.type, notes: draft.notes.trim(), amount, currency: amount === null ? null : draft.currency || null });
      // Reminders carry the title, so refresh them when it changes.
      if (title !== doc.title) {
        for (const d of dates.filter((x) => x.remind && x.reminderIds.length)) {
          const ids = await reschedule(d.reminderIds, d, title, doc.id);
          await setDateReminders(d.id, true, ids);
        }
      }
      setEditing(false);
      await load();
    } catch (error) {
      toast(toMessage(error), 'danger');
    }
  };

  const saveNewDate = async () => {
    if (!adding) return;
    try {
      await addDate(doc.id, { id: newId(), kind: adding.kind, iso: adding.iso, label: 'Added by you' });
      setAdding(null);
      await load();
      toast('Date added. Turn on its reminder below.', 'success');
    } catch (error) {
      toast(toMessage(error), 'danger');
    }
  };

  const deleteDate = (d: DateRow) =>
    Alert.alert('Remove this date?', 'Its reminders are cancelled too.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          try {
            await cancelAll(d.reminderIds);
            await removeDate(d.id);
            await load();
          } catch (error) {
            toast(toMessage(error), 'danger');
          }
        },
      },
    ]);

  const remove = () =>
    Alert.alert('Delete this document?', 'Its pages, text and reminders are erased from this phone. This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            const removed = await deleteDocument(doc.id);
            await cancelAll(removed.reminderIds);
            await Native.deleteDocumentFiles(doc.id);
            setDeleted(true);
          } catch (error) {
            toast(toMessage(error), 'danger');
          }
        },
      },
    ]);

  const togglePin = async () => {
    try {
      await setPinned(doc.id, !doc.pinned);
      await load();
    } catch (error) {
      toast(toMessage(error), 'danger');
    }
  };

  return (
    <Screen aurora>
      <Header
        title={doc.title}
        subtitle={`${TYPE_LABELS[doc.type]} · ${doc.pageCount} page${doc.pageCount === 1 ? '' : 's'} · ${new Date(doc.createdAt).toLocaleDateString()}`}
        onBack={() => router.back()}
        right={
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <IconButton icon={doc.pinned ? PinOff : Pin} label={doc.pinned ? 'Unpin' : 'Pin to top'} tone={doc.pinned ? 'accent' : 'text'} onPress={() => void togglePin()} />
            <IconButton icon={Trash2} label="Delete document" tone="danger" onPress={remove} />
          </View>
        }
      />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
        {pages.map((p, i) => (
          <Appear key={p.name} index={i}>
            <Pressable accessibilityRole="imagebutton" accessibilityLabel={`Open page ${i + 1}`} onPress={() => setViewer(i)}>
              <PageImage name={p.thumb} style={{ width: 230, height: 306, borderRadius: 18 }} />
            </Pressable>
          </Appear>
        ))}
      </ScrollView>

      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Button label="PDF" icon={FileDown} loading={busy === 'pdf'} onPress={() => void share('pdf')} style={{ flex: 1 }} />
        <Button label={pages.length > 1 ? 'Page 1' : 'Image'} icon={ImageDown} variant="secondary" loading={busy === 'page'} onPress={() => void share('page')} style={{ flex: 1 }} />
        <Button label={editing ? 'Close' : 'Edit'} icon={Pencil} variant="secondary" onPress={toggleEdit} style={{ flex: 1 }} />
      </View>

      {editing ? (
        <Card variant="raised" style={{ gap: spacing.md }}>
          <TextField label="Title" value={draft.title} onChangeText={(title) => setDraft({ ...draft, title })} maxLength={80} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {(Object.keys(TYPE_LABELS) as DocType[]).map((t) => (
              <Chip key={t} label={TYPE_LABELS[t]} selected={draft.type === t} onPress={() => setDraft({ ...draft, type: t })} />
            ))}
          </View>
          <TotalFields total={draft.total} currency={draft.currency} onTotal={(total) => setDraft({ ...draft, total })} onCurrency={(currency) => setDraft({ ...draft, currency })} />
          <TextField label="Notes" value={draft.notes} onChangeText={(notes) => setDraft({ ...draft, notes })} multiline maxLength={2000} />
          <Button label="Save changes" onPress={() => void saveEdit()} />
        </Card>
      ) : doc.notes ? (
        <Card>
          <Text>{doc.notes}</Text>
        </Card>
      ) : null}

      {doc.amount && !editing ? (
        <Card variant="glow">
          <Text variant="caption" color="textMuted">
            Total
          </Text>
          <Text variant="display" style={{ color: colors.accent }}>
            {doc.currency} {doc.amount.toLocaleString()}
          </Text>
        </Card>
      ) : null}

      <SectionTitle title={`Dates · ${dates.length}`} action={adding ? undefined : 'Add date'} onAction={() => setAdding({ kind: 'expiry', iso: localDay() })} />
      {adding ? (
        <Card variant="raised" style={{ gap: spacing.md }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
            {(Object.keys(KIND_LABELS) as DateKind[]).map((k) => (
              <Chip key={k} label={KIND_LABELS[k]} selected={adding.kind === k} onPress={() => setAdding({ ...adding, kind: k })} />
            ))}
          </View>
          <DateField iso={adding.iso} onChange={(iso) => setAdding({ ...adding, iso })} />
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Button label="Cancel" variant="secondary" onPress={() => setAdding(null)} style={{ flex: 1 }} />
            <Button label="Add" icon={CalendarPlus} onPress={() => void saveNewDate()} style={{ flex: 1 }} />
          </View>
        </Card>
      ) : null}
      {dates.length > 0 ? (
        <Card style={{ paddingVertical: spacing.xs }}>
          {dates.map((d) => (
            <DateEditor key={d.id} value={d} editableKind={false} onRemove={() => deleteDate(d)} onDone={(done) => void markDone(d, done)} onChange={(next) => (next.remind !== d.remind ? void toggleReminder(d, next.remind) : undefined)} />
          ))}
        </Card>
      ) : !adding ? (
        <Text variant="caption" color="textMuted">
          No dates on this document. Add one to get reminders.
        </Text>
      ) : null}
      {dates.some((d) => d.remind && !d.done) ? (
        <Badge label={leadDaysSetting.get() > 0 ? `Reminders at ${clockText(reminderAtSetting.get())}, ${leadDaysSetting.get()} day${leadDaysSetting.get() === 1 ? '' : 's'} before and on the day` : `Reminder at ${clockText(reminderAtSetting.get())} on the day`} tone="muted" />
      ) : null}

      <SectionTitle title="Text" action={doc.text ? (showText ? 'Hide' : 'Show all') : undefined} onAction={() => setShowText(!showText)} />
      {doc.text ? (
        <Card style={{ gap: spacing.md }}>
          <Text selectable variant="mono" numberOfLines={showText ? undefined : 4}>
            {doc.text}
          </Text>
          <Button
            label="Copy text"
            icon={Copy}
            variant="secondary"
            onPress={() => {
              Native.copySensitive(doc.text);
              toast('Text copied', 'success');
            }}
          />
        </Card>
      ) : (
        <Text variant="caption" color="textMuted">
          No text was recognised on these pages.
        </Text>
      )}
      {/* A full-screen page is its own window, which would stay on top of the lock screen. */}
      {viewer !== null && !lock.locked ? <PageViewer pages={pages} start={viewer} onClose={() => setViewer(null)} /> : null}
    </Screen>
  );
}

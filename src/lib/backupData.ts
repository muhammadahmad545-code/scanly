import type { DateKind, DocType } from './extract';

/** One document as it travels in a backup file. */
export interface BackupDocument {
  id: string;
  title: string;
  type: DocType;
  notes: string;
  text: string;
  amount: number | null;
  currency: string | null;
  createdAt: number;
  updatedAt: number;
  pinned: boolean;
  pages: { name: string; thumb: string }[];
  dates: { id: string; kind: DateKind; iso: string; label: string; remind: boolean; done?: boolean }[];
}

export interface BackupData {
  format: 'scanly-backup';
  version: 1;
  exportedAt: number;
  appVersion: string;
  /** App lock stays per phone: it depends on that phone's own screen lock. */
  settings: { leadDays: number; sort: string; reminderAt?: { hour: number; minute: number } };
  documents: BackupDocument[];
}

const TYPES: DocType[] = ['receipt', 'bill', 'invoice', 'id', 'warranty', 'prescription', 'document'];
const KINDS: DateKind[] = ['expiry', 'due', 'warranty', 'issued', 'other'];
const SORTS = ['newest', 'oldest', 'title', 'expiring', 'amount'];
const ID = /^[A-Za-z0-9-]{1,64}$/;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** A real calendar day: 2027-02-31 is refused, not quietly turned into 3 March. */
function isDay(v: unknown): v is string {
  if (typeof v !== 'string' || !ISO_DAY.test(v)) return false;
  const [y, m, d] = v.split('-').map(Number);
  return m >= 1 && m <= 12 && d >= 1 && d <= new Date(y, m, 0).getDate();
}

function clockTime(v: unknown): { hour: number; minute: number } | null {
  const o = (v ?? {}) as { hour?: unknown; minute?: unknown };
  const ok = (n: unknown, max: number): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= max;
  return ok(o.hour, 23) && ok(o.minute, 59) ? { hour: o.hour, minute: o.minute } : null;
}

const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback);
const time = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : fallback);

/** A page name must stay inside its own document's folder, like the vault expects. */
function pageName(docId: string, v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const ok = v.startsWith(`${docId}/`) && /^[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*$/.test(v) && !v.includes('..');
  return ok ? v : null;
}

function cleanDocument(raw: unknown, now: number): BackupDocument | null {
  if (!raw || typeof raw !== 'object') return null;
  const d = raw as Record<string, unknown>;
  if (typeof d.id !== 'string' || !ID.test(d.id)) return null;
  const id = d.id;
  const pages = (Array.isArray(d.pages) ? d.pages : [])
    .map((p) => {
      const o = (p ?? {}) as Record<string, unknown>;
      const name = pageName(id, o.name);
      if (!name) return null;
      return { name, thumb: pageName(id, o.thumb) ?? name };
    })
    .filter((p): p is { name: string; thumb: string } => p !== null);
  if (pages.length === 0) return null;
  const dates = (Array.isArray(d.dates) ? d.dates : [])
    .map((x) => {
      const o = (x ?? {}) as Record<string, unknown>;
      if (typeof o.id !== 'string' || !ID.test(o.id) || !KINDS.includes(o.kind as DateKind) || !isDay(o.iso)) return null;
      return { id: o.id, kind: o.kind as DateKind, iso: o.iso, label: str(o.label), remind: o.remind === true, ...(o.done === true ? { done: true } : {}) };
    })
    .filter((x): x is BackupDocument['dates'][number] => x !== null);
  const createdAt = time(d.createdAt, now);
  return {
    id,
    title: str(d.title).trim() || 'Document',
    type: TYPES.includes(d.type as DocType) ? (d.type as DocType) : 'document',
    notes: str(d.notes),
    text: str(d.text),
    amount: typeof d.amount === 'number' && Number.isFinite(d.amount) ? d.amount : null,
    currency: typeof d.currency === 'string' && d.currency ? d.currency : null,
    createdAt,
    updatedAt: time(d.updatedAt, createdAt),
    pinned: d.pinned === true,
    pages,
    dates,
  };
}

/** Parses the data entry of a backup, dropping anything malformed. Throws when it is not Scanly data. */
export function parseBackupData(json: string, now = Date.now()): BackupData {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new Error('This backup file is damaged.');
  }
  const b = (raw ?? {}) as Record<string, unknown>;
  if (b.format !== 'scanly-backup') throw new Error('This is not a Scanly backup file.');
  const s = (b.settings ?? {}) as Record<string, unknown>;
  const reminderAt = clockTime(s.reminderAt);
  const seen = new Set<string>();
  const documents = (Array.isArray(b.documents) ? b.documents : [])
    .map((d) => cleanDocument(d, now))
    .filter((d): d is BackupDocument => d !== null && !seen.has(d.id) && (seen.add(d.id), true));
  return {
    format: 'scanly-backup',
    version: 1,
    exportedAt: time(b.exportedAt, 0),
    appVersion: str(b.appVersion),
    settings: {
      leadDays: typeof s.leadDays === 'number' && Number.isInteger(s.leadDays) && s.leadDays >= 0 && s.leadDays <= 90 ? s.leadDays : 7,
      sort: SORTS.includes(s.sort as string) ? (s.sort as string) : 'newest',
      ...(reminderAt ? { reminderAt } : {}),
    },
    documents,
  };
}

/** Documents already on this phone (same id) are left alone, so a second restore adds nothing. */
export function planRestore(data: BackupData, existingIds: Iterable<string>): { add: BackupDocument[]; skip: number } {
  const have = new Set(existingIds);
  const add = data.documents.filter((d) => !have.has(d.id));
  return { add, skip: data.documents.length - add.length };
}

/** Every vault file a set of documents needs: each page and its thumbnail. */
export function pageFiles(documents: BackupDocument[]): string[] {
  return [...new Set(documents.flatMap((d) => d.pages.flatMap((p) => [p.name, p.thumb])))];
}

export function backupFileName(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `scanly-backup-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.zip`;
}

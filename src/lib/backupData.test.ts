import assert from 'node:assert/strict';
import { test } from 'node:test';
import { backupFileName, pageFiles, parseBackupData, planRestore } from './backupData';

const doc = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  title: 'Passport',
  type: 'id',
  notes: 'renew early',
  text: 'PASSPORT P<PAK',
  amount: null,
  currency: null,
  createdAt: 1_700_000_000_000,
  updatedAt: 1_700_000_500_000,
  pinned: true,
  pages: [{ name: `${id}/page-1.jpg`, thumb: `${id}/page-1.thumb.jpg` }],
  dates: [{ id: `${id}-d1`, kind: 'expiry', iso: '2030-05-01', label: 'Expires', remind: true }],
  ...extra,
});

const file = (documents: unknown[], settings: unknown = { leadDays: 14, sort: 'expiring' }) =>
  JSON.stringify({ format: 'scanly-backup', version: 1, exportedAt: 1_800_000_000_000, appVersion: '1.4.0', settings, documents });

test('a valid backup keeps every field', () => {
  const data = parseBackupData(file([doc('a1')]));
  assert.equal(data.documents.length, 1);
  assert.deepEqual(data.documents[0], doc('a1'));
  assert.deepEqual(data.settings, { leadDays: 14, sort: 'expiring' });
  assert.equal(data.exportedAt, 1_800_000_000_000);
});

test('other files and damaged files are refused', () => {
  assert.throws(() => parseBackupData('not json'), /damaged/);
  assert.throws(() => parseBackupData(JSON.stringify({ format: 'notivault-backup' })), /not a Scanly backup/);
});

test('page names can never point outside their own document folder', () => {
  const data = parseBackupData(
    file([
      doc('evil', { pages: [{ name: '../shared_prefs/x.xml', thumb: 'x' }] }),
      doc('b2', { pages: [{ name: 'other/page-1.jpg' }, { name: 'b2/page-1.jpg', thumb: '/etc/passwd' }] }),
    ]),
  );
  assert.deepEqual(data.documents.map((d) => d.id), ['b2']);
  assert.deepEqual(data.documents[0].pages, [{ name: 'b2/page-1.jpg', thumb: 'b2/page-1.jpg' }]);
});

test('malformed fields fall back to safe values and bad dates are dropped', () => {
  const data = parseBackupData(
    file([doc('c3', { type: 'spaceship', title: '  ', amount: 'lots', dates: [{ id: 'x', kind: 'expiry', iso: 'tomorrow' }, { id: 'y', kind: 'due', iso: '2027-01-02', remind: 'yes' }] }), doc('c3'), { id: '../x' }], { leadDays: 500, sort: 'random' }),
  );
  assert.equal(data.documents.length, 1, 'duplicate ids keep only the first');
  const d = data.documents[0];
  assert.equal(d.type, 'document');
  assert.equal(d.title, 'Document');
  assert.equal(d.amount, null);
  assert.deepEqual(d.dates, [{ id: 'y', kind: 'due', iso: '2027-01-02', label: '', remind: false }]);
  assert.deepEqual(data.settings, { leadDays: 7, sort: 'newest' });
});

test('restoring twice adds nothing the second time', () => {
  const data = parseBackupData(file([doc('a1'), doc('b2')]));
  const first = planRestore(data, []);
  assert.deepEqual(first.add.map((d) => d.id), ['a1', 'b2']);
  const second = planRestore(data, ['a1', 'b2', 'zz']);
  assert.equal(second.add.length, 0);
  assert.equal(second.skip, 2);
});

test('the page list includes thumbnails once', () => {
  const data = parseBackupData(file([doc('a1', { pages: [{ name: 'a1/page-1.jpg', thumb: 'a1/page-1.jpg' }, { name: 'a1/page-2.jpg', thumb: 'a1/page-2.thumb.jpg' }] })]));
  assert.deepEqual(pageFiles(data.documents), ['a1/page-1.jpg', 'a1/page-2.jpg', 'a1/page-2.thumb.jpg']);
});

test('backup file names carry the local date', () => {
  assert.equal(backupFileName(new Date(2026, 0, 9)), 'scanly-backup-2026-01-09.zip');
});

test('a date marked done stays done through a backup', () => {
  const data = parseBackupData(file([doc('d4', { dates: [{ id: 'x1', kind: 'due', iso: '2027-01-02', label: '', remind: false, done: true }, { id: 'x2', kind: 'expiry', iso: '2028-01-02', label: '', remind: true }] })]));
  assert.deepEqual(data.documents[0].dates.map((d) => [d.id, d.done === true]), [['x1', true], ['x2', false]]);
});

test('the reminder time travels with a backup, and impossible days do not', () => {
  const good = parseBackupData(file([doc('e5', { dates: [{ id: 'x1', kind: 'due', iso: '2027-02-31' }, { id: 'x2', kind: 'due', iso: '2028-02-29' }] })], { leadDays: 3, sort: 'newest', reminderAt: { hour: 18, minute: 30 } }));
  assert.deepEqual(good.settings, { leadDays: 3, sort: 'newest', reminderAt: { hour: 18, minute: 30 } });
  assert.deepEqual(good.documents[0].dates.map((d) => d.iso), ['2028-02-29']);
  assert.equal('reminderAt' in parseBackupData(file([], { reminderAt: { hour: 25, minute: 0 } })).settings, false);
});

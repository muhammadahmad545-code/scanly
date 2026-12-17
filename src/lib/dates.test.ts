import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countdown, daysUntil, localDay, monthSeries, relativeDays, reminderText, reminderTime, stepValue, tone } from './dates';
import { ftsQuery } from './query';

test('days until counts calendar days', () => {
  const now = new Date(2026, 10, 13, 23, 30);
  assert.equal(daysUntil('2026-11-13', now), 0);
  assert.equal(daysUntil('2026-11-14', now), 1);
  assert.equal(daysUntil('2026-11-01', now), -12);
  assert.equal(relativeDays(-3), '3 days ago');
  assert.equal(relativeDays(400), 'in 13 months');
  assert.equal(tone(-1), 'danger');
  assert.equal(tone(7), 'warning');
});

test('reminders are at 9:00 the chosen number of days before', () => {
  const at = reminderTime('2027-03-01', 7);
  assert.deepEqual([at.getFullYear(), at.getMonth(), at.getDate(), at.getHours()], [2027, 1, 22, 9]);
});

test('search input cannot inject FTS syntax', () => {
  assert.equal(ftsQuery('  lesco  bill '), '"lesco"* "bill"*');
  assert.equal(ftsQuery('a" OR 1=1 --'), '"a"* "OR"* "1 1"*');
  assert.equal(ftsQuery('*** () — “'), null);
});

test('search splits punctuation like the index does, so printed text is found', () => {
  assert.equal(ftsQuery('K-Electric'), '"K Electric"*');
  assert.equal(ftsQuery('1,860'), '"1 860"*');
  assert.equal(ftsQuery('12/10/2026'), '"12 10 2026"*');
  assert.equal(ftsQuery('بجلی کا بل'), '"بجلی"* "کا"* "بل"*');
});

import { reminderTime as remindAt } from './dates';

test('reminders arrive at the chosen time of day, any number of days before', () => {
  const at = remindAt('2026-12-20', 10, { hour: 18, minute: 30 });
  assert.equal(at.getFullYear(), 2026);
  assert.equal(at.getMonth(), 11);
  assert.equal(at.getDate(), 10);
  assert.equal(at.getHours(), 18);
  assert.equal(at.getMinutes(), 30);
  // The default stays 9:00, and 0 days means on the day itself.
  assert.equal(remindAt('2026-12-20', 0).getHours(), 9);
  assert.equal(remindAt('2026-12-20', 0).getDate(), 20);
});

test('a reminder names the date on the document, not the day it arrives', () => {
  const early = reminderText('Passport', 'expiry', '2027-03-12', 7);
  assert.equal(early.title, 'Passport expires in 7 days');
  assert.match(early.body, /12/);
  assert.match(early.body, /March/);
  assert.equal(reminderText('LESCO bill', 'due', '2027-03-12', 1).title, 'LESCO bill is due tomorrow');
  assert.equal(reminderText('Kettle', 'warranty', '2027-03-12', 0).title, 'Kettle warranty ends today');
});

test('today is the local day, also just after midnight', () => {
  assert.equal(localDay(new Date(2026, 11, 1, 0, 30)), '2026-12-01');
  assert.equal(localDay(new Date(2026, 11, 31, 23, 59)), '2026-12-31');
});

test('months without spending show as gaps, up to twelve months', () => {
  const series = monthSeries([{ month: '2026-12', total: 50 }, { month: '2026-09', total: 20 }], '2026-12');
  assert.deepEqual(series, [{ month: '2026-09', total: 20 }, { month: '2026-10', total: 0 }, { month: '2026-11', total: 0 }, { month: '2026-12', total: 50 }]);
  assert.deepEqual(monthSeries([{ month: '2026-12', total: 5 }], '2027-01').map((m) => m.month), ['2026-12', '2027-01']);
  assert.equal(monthSeries([{ month: '2020-01', total: 1 }], '2026-12').length, 12);
});

test('steppers stay on their step when they go round', () => {
  assert.equal(stepValue(55, 5, 0, 55, true), 0);
  assert.equal(stepValue(0, -5, 0, 55, true), 55);
  assert.equal(stepValue(12, 1, 1, 12, true), 1);
  assert.equal(stepValue(60, 1, 0, 60, false), 60);
});

test('the Upcoming number switches to months and years', () => {
  assert.deepEqual(countdown(1), { value: '1', unit: 'day' });
  assert.deepEqual(countdown(-12), { value: '12', unit: 'days ago' });
  assert.deepEqual(countdown(365), { value: '12', unit: 'months' });
  assert.deepEqual(countdown(1826), { value: '5', unit: 'years' });
});

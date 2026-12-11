// Wiring and I/O, the fault log, checks against the drive, version labels and pasting a list of settings.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  newDrive, updateDetails, addRevision, cleanDrive, cleanIo, cleanFault, cleanCheck, setIo, putFault, removeFault, faultCounts,
  addCheck, lastCheck, checkDue, sameValue, parseParamList, uid, LIMITS, CHECK_DAYS,
} from '../../src/core/model.js';
import { loadState } from '../../src/core/state.js';

const T0 = Date.UTC(2026, 11, 1, 12);
const DAY = 864e5;
const withSettings = (d, at = T0) => addRevision(d, { params: [{ code: 'P041', name: 'Accel', value: '10', unit: 's' }], by: 'Jo' }, at).drive;

test('a version can carry a label; an unknown label is dropped', () => {
  const d = newDrive({ tag: 'VFD-1' }, T0);
  const a = addRevision(d, { params: [{ code: 'P1', value: '1' }], label: 'as-found' }, T0).drive;
  assert.equal(a.revisions[0].label, 'as-found');
  const b = addRevision(a, { params: [{ code: 'P1', value: '2' }], label: 'made-up' }, T0 + 1).drive;
  assert.equal(b.revisions[1].label, '');
  assert.equal(cleanDrive({ ...b, revisions: [{ ...b.revisions[0], label: { evil: 1 } }] }).revisions[0].label, '');
});

test('wiring rows are cleaned, capped, and empty rows dropped', () => {
  assert.equal(cleanIo({ id: 'bad id', point: 'DI1' }), null);
  assert.equal(cleanIo({ id: uid(), point: '  ', func: '' }), null);
  const r = cleanIo({ id: uid(), kind: 'nope', point: 'DI1\u0000', func: 'Start', note: 'x'.repeat(500) });
  assert.equal(r.kind, 'terminal');
  assert.equal(r.point, 'DI1');
  assert.equal(r.note.length, LIMITS.ioNote);
  const d = newDrive({ tag: 'A' }, T0);
  const many = Array.from({ length: LIMITS.io + 20 }, (_, i) => ({ id: uid(), point: 'T' + i }));
  const io = setIo(d, many, T0 + 5);
  assert.equal(io.io.length, LIMITS.io);
  assert.ok(io.updatedAt > d.updatedAt);
  const dup = { id: uid(), point: 'X' };
  assert.equal(setIo(d, [dup, dup]).io.length, 1, 'one id, one row');
});

test('faults: newest first, edit in place by id, delete, and repeat codes counted', () => {
  let d = newDrive({ tag: 'A' }, T0);
  assert.equal(cleanFault({ id: uid(), code: '', note: '' }), null, 'a fault needs a code or a note');
  assert.equal(cleanFault({ id: uid(), code: 'F5', on: '2026-13-40' }).on, '', 'a bad date is dropped, the fault kept');
  const a = uid(), b = uid(), c = uid();
  d = putFault(d, { id: a, on: '2026-11-01', code: 'F005', when: 'stop' }, T0);
  d = putFault(d, { id: b, on: '2026-11-20', code: 'f005', when: 'run' }, T0 + 1);
  d = putFault(d, { id: c, on: '2026-11-10', code: 'F004', when: 'bogus' }, T0 + 2);
  assert.deepEqual(d.faults.map((f) => f.id), [b, c, a]);
  assert.equal(d.faults[1].when, '');
  assert.deepEqual(faultCounts(d)[0], { code: 'f005', count: 2, last: '2026-11-20' }, 'same code in any case; shown as most recently written');
  d = putFault(d, { id: c, on: '2026-11-10', code: 'F004', note: 'loose wire' }, T0 + 3);
  assert.equal(d.faults.length, 3);
  assert.equal(d.faults.find((f) => f.id === c).note, 'loose wire');
  d = removeFault(d, a, T0 + 4);
  assert.deepEqual(d.faults.map((f) => f.id), [b, c]);
  assert.equal(putFault(d, { id: 'not valid', code: 'X' }), d, 'a fault without a valid id changes nothing');
});

test('checks against the drive: recorded, capped, and due on schedule', () => {
  let d = newDrive({ tag: 'A' }, T0);
  assert.equal(checkDue(d, T0), null, 'nothing to check before settings are written down');
  d = withSettings(d, T0);
  assert.deepEqual(checkDue(d, T0 + DAY), { due: false, days: CHECK_DAYS.normal, since: d.revisions[0].at });
  assert.equal(checkDue(d, T0 + 366 * DAY).due, true);
  const crit = { ...d, critical: true };
  assert.equal(checkDue(crit, T0 + 92 * DAY).due, true, 'critical drives every 3 months');
  assert.equal(checkDue({ ...d, service: 'spare' }, T0 + 999 * DAY), null, 'spares are not checked');
  d = addCheck(d, { by: 'Jo', checked: 8, different: 1, skipped: 2, note: 'P041 was 1.0' }, T0 + 300 * DAY);
  assert.equal(lastCheck(d, T0 + 300 * DAY).different, 1);
  assert.equal(checkDue(d, T0 + 366 * DAY).due, false, 'a check restarts the clock');
  assert.equal(cleanCheck({ id: uid(), at: T0, checked: -1, different: 1.5 }).checked, 0);
  assert.equal(cleanCheck({ id: uid(), at: 'yesterday' }), null);
  for (let i = 0; i < LIMITS.checks + 5; i++) d = addCheck(d, { checked: 1 }, T0 + 400 * DAY + i);
  assert.equal(d.checks.length, LIMITS.checks);
});

test('editing details keeps wiring, faults and checks', () => {
  let d = withSettings(newDrive({ tag: 'A' }, T0));
  d = setIo(d, [{ id: uid(), point: 'DI1', func: 'Run' }]);
  d = putFault(d, { id: uid(), code: 'F7' });
  d = addCheck(d, { checked: 1 }, T0 + 1);
  const e = updateDetails(d, { tag: 'B', critical: true, io: [], faults: [], checks: [] }, T0 + 2);
  assert.equal(e.tag, 'B');
  assert.equal(e.critical, true);
  assert.equal(e.io.length, 1);
  assert.equal(e.faults.length, 1);
  assert.equal(e.checks.length, 1);
});

test('values match as written or as numbers', () => {
  assert.ok(sameValue('60', '60.0'));
  assert.ok(sameValue(' 10 ', '10'));
  assert.ok(sameValue('Ramp', 'RAMP'));
  assert.ok(sameValue('-.5', '-0.5'));
  assert.ok(!sameValue('1e2', '100'), 'keypads never show exponents; treat as text');
  assert.ok(!sameValue('10', '1.0'));
  assert.ok(!sameValue('', '0'));
});

test('a pasted list is read from spreadsheets, software exports and typed notes', () => {
  const r = parseParamList([
    'Parameter,Name,Value,Unit',
    'P041,Accel Time 1,10.0,s',
    'P042\tDecel Time 1\t5\tsec',
    'P043;Minimum Freq;0.0;Hz',
    '"P045","Stop Mode, ramp","0",""',
    'P-01 Maximum Speed Limit 60.0 Hz',
    'P036 2',
    'just words here',
    '',
    'P050,',
  ].join('\r\n'));
  assert.deepEqual(r.rows.map((x) => [x.code, x.name, x.value, x.unit]), [
    ['P041', 'Accel Time 1', '10.0', 's'],
    ['P042', 'Decel Time 1', '5', 'sec'],
    ['P043', 'Minimum Freq', '0.0', 'Hz'],
    ['P045', 'Stop Mode, ramp', '0', ''],
    ['P-01', 'Maximum Speed Limit', '60.0', 'Hz'],
    ['P036', '', '2', ''],
  ]);
  assert.equal(r.skipped, 2);
  assert.deepEqual(parseParamList('P1,2,3,4,5,6').rows[0], { code: 'P1', name: '2', value: '3', unit: '4' });
  assert.deepEqual(parseParamList(null), { rows: [], skipped: 0, repeated: 0 });
  const big = Array.from({ length: LIMITS.params + 50 }, (_, i) => `P${i},${i}`).join('\n');
  assert.equal(parseParamList(big).rows.length, LIMITS.params);
});

test('schema 1 data gains empty records and stays readable', () => {
  const d = withSettings(newDrive({ tag: 'OLD' }, T0));
  const v1 = { ...d };
  delete v1.io; delete v1.faults; delete v1.checks; delete v1.critical;
  v1.revisions = v1.revisions.map(({ label, ...r }) => r);
  const r = loadState({ schemaVersion: 1, drives: [v1], settings: { name: 'Jo', theme: 'light' } });
  assert.equal(r.dropped, 0);
  assert.deepEqual([r.state.drives[0].io, r.state.drives[0].faults, r.state.drives[0].checks, r.state.drives[0].critical], [[], [], [], false]);
  assert.equal(r.state.settings.theme, 'light');
});

test('review fixes: paste parser headers, decimal commas, quotes, repeats, and long lines', () => {
  const head = parseParamList('Parameter,Description,Default\nP1,Accel,5');
  assert.deepEqual(head.rows.map((x) => x.code), ['P1'], 'a header with no Value column is still a header');
  assert.equal(parseParamList('No.\tName\tVal\tUnit\nP2\tDecel\t3\ts').rows.length, 1);
  assert.deepEqual(parseParamList('P041 Accel 10,5 s').rows[0], { code: 'P041', name: 'Accel', value: '10,5', unit: 's' }, 'a decimal comma stays in the value');
  assert.deepEqual(parseParamList('P036,2').rows[0], { code: 'P036', name: '', value: '2', unit: '' });
  assert.deepEqual(parseParamList('P1,"Mode; auto",5').rows[0], { code: 'P1', name: 'Mode; auto', value: '5', unit: '' }, 'a semicolon inside quotes is not a separator');
  const twice = parseParamList('P1,1\nP1,2');
  assert.deepEqual([twice.rows.length, twice.rows[0].value, twice.repeated], [1, '2', 1], 'the last line wins and the repeat is counted');
  assert.equal(parseParamList('P' + '1'.repeat(30) + ',5').skipped, 1, 'a code longer than the limit is skipped, not cut');
  const t = Date.now();
  parseParamList(Array.from({ length: 50 }, () => 'P1 ' + ' '.repeat(8000) + '1!').join('\n'));
  assert.ok(Date.now() - t < 500, 'long runs of spaces parse quickly');
});

test('review fixes: real dates only, newest kept at the limit, checks replace by id, future checks ignored', () => {
  assert.equal(cleanFault({ id: uid(), on: '2026-02-30', code: 'F1' }).on, '');
  assert.equal(cleanFault({ id: uid(), on: '2024-02-29', code: 'F1' }).on, '2024-02-29');
  let d = withSettings(newDrive({ tag: 'LIM' }, T0));
  for (let i = 0; i < LIMITS.faults; i++) d = putFault(d, { id: uid(), on: '2026-06-01', code: 'F' + i, at: T0 + i }, T0 + i);
  d = putFault(d, { id: uid(), on: '2020-01-01', code: 'OLD-DATE', at: T0 + 5000 }, T0 + 5000);
  assert.equal(d.faults.length, LIMITS.faults);
  assert.ok(d.faults.some((f) => f.code === 'OLD-DATE'), 'a new fault with an old date is kept');
  assert.ok(!d.faults.some((f) => f.code === 'F0'), 'the one logged longest ago goes');
  const id = uid();
  let c = addCheck(withSettings(newDrive({ tag: 'C' }, T0)), { id, checked: 3 }, T0 + 1000);
  c = addCheck(c, { id, checked: 5 }, T0 + 2000);
  assert.deepEqual(c.checks.map((x) => x.checked), [5]);
  const drift = { ...withSettings(newDrive({ tag: 'D', service: 'in-service' }, T0)), checks: [cleanCheck({ id: uid(), at: T0 + 900 * 864e5, checked: 1 })] };
  assert.equal(checkDue(drift, T0 + 400 * 864e5).due, true, 'a check stamped years ahead does not mute the reminder');
  const many = cleanDrive({ ...c, checks: Array.from({ length: LIMITS.checks + 20 }, (_, i) => ({ id: uid(), at: T0 + i * 1000, checked: i })) });
  assert.equal(many.checks.at(-1).checked, LIMITS.checks + 19, 'over the limit, the newest checks are kept');
});

test('batch 2 review fixes: deletions stick, newer edits win, units and decimal commas compare sensibly', async () => {
  const { mergeDrives, makeBackup, parseBackup } = await import('../../src/core/backup.js');
  let d = withSettings(newDrive({ tag: 'M' }, T0), T0);
  const f1 = { id: uid(), on: '2026-12-01', code: 'F5', note: 'first' };
  d = putFault(d, f1, T0 + DAY);
  const oldCopy = d;
  // Deleted here, then an older backup that still has it is restored: it stays deleted.
  d = removeFault(d, f1.id, T0 + 2 * DAY);
  assert.deepEqual(d.gone, [f1.id]);
  assert.equal(removeFault(d, 'nothere1', T0 + 3 * DAY), d, 'deleting what is not there changes nothing');
  const back = parseBackup(JSON.stringify(makeBackup({ drives: [oldCopy] })), T0);
  const merged = mergeDrives([d], back.drives).drives[0];
  assert.equal(merged.faults.length, 0, 'a deleted fault does not come back from an older backup');
  assert.deepEqual(merged.gone, [f1.id]);
  // The same fault edited on two phones: the newer edit wins, whichever copy is newer overall.
  const a = putFault(oldCopy, { ...f1, note: 'edited later' }, T0 + 5 * DAY);
  const b = { ...putFault(oldCopy, { ...f1, note: 'edited earlier' }, T0 + 4 * DAY), updatedAt: T0 + 9 * DAY };
  assert.equal(mergeDrives([b], [a]).drives[0].faults[0].note, 'edited later');
  assert.equal(cleanDrive({ ...a, gone: [f1.id, 'bad id!', f1.id] }, T0).faults.length, 0, 'gone ids filter on load, bad ids dropped');
  // Checks stamped in the future are not "the last check".
  let c = addCheck(d, { checked: 1 }, T0 + 10 * DAY);
  c = { ...c, checks: [...c.checks, cleanCheck({ id: uid(), at: T0 + 400 * DAY, checked: 1 })] };
  assert.equal(lastCheck(c, T0 + 11 * DAY).at, T0 + 10 * DAY);
  assert.equal(cleanCheck({ id: uid(), at: T0, different: 1, kept: 'drive', diffs: [{ code: 'P1', record: '1', seen: '2' }, null, { record: 'x' }] }).diffs.length, 1);
  assert.equal(cleanCheck({ id: uid(), at: T0, kept: 'drive' }).kept, '', 'nothing different means nothing kept');
  // Values
  assert.equal(sameValue('1,5', '1.5'), true);
  assert.equal(sameValue('10 s', '10'), true);
  assert.equal(sameValue('10 s', '10 min'), false, 'different units are different settings');
  assert.equal(sameValue('10s', '10 S'), true);
  assert.equal(sameValue('abc', '10'), false);
});

test('batch 2 review fixes: the paste parser', () => {
  assert.deepEqual(parseParamList('P042, Accel, 10,5, s').rows[0], { code: 'P042', name: 'Accel', value: '10,5', unit: 's' }, 'decimal comma inside a ", " list');
  assert.equal(parseParamList('P041: 10').rows[0]?.code, 'P041', 'a trailing colon is not part of the number');
  assert.equal(parseParamList('P041=,10').rows[0]?.code, 'P041');
  assert.deepEqual(parseParamList('Accel, 10').rows[0], { code: '', name: 'Accel', value: '10', unit: '' }, 'no digit: a name, not a number');
  assert.equal(parseParamList('Name, Value\nAccel, 10').rows.length, 1, 'a two-column header is skipped');
  const many = Array.from({ length: LIMITS.params + 7 }, (_, i) => `P${i}, ${i}`).join('\n');
  const r = parseParamList(many);
  assert.deepEqual([r.rows.length, r.skipped], [LIMITS.params, 7], 'lines past the limit are counted, not dropped silently');
});

test('third review fixes: wiring and details merge on their own edit times; units and thousands', async () => {
  const { mergeDrives } = await import('../../src/core/backup.js');
  const base = setIo(withSettings(newDrive({ tag: 'W' }, T0), T0), [{ id: uid(), kind: 'terminal', point: 'DI1', func: 'Start' }], T0 + DAY);
  // Phone A changes the wiring; phone B only logs a fault later. Restoring B on A keeps A's wiring.
  const a = setIo(base, [{ id: uid(), kind: 'terminal', point: 'DI1', func: 'Start (changed on A)' }], T0 + 10 * DAY);
  const b = putFault(base, { id: uid(), code: 'F1' }, T0 + 20 * DAY);
  const m = mergeDrives([a], [b]).drives[0];
  assert.equal(m.io[0].func, 'Start (changed on A)');
  assert.equal(m.faults.length, 1);
  // Details edited on B win over the older details on A, and A's wiring still stays.
  const b2 = updateDetails(b, { notes: 'from B' }, T0 + 21 * DAY);
  const m2 = mergeDrives([a], [b2]).drives[0];
  assert.deepEqual([m2.notes, m2.io[0].func], ['from B', 'Start (changed on A)']);
  // Units on record count; "1,000" is never read as 1.
  assert.equal(sameValue('10 min', '10', 's'), false);
  assert.equal(sameValue('10', '10', 's'), true);
  assert.equal(sameValue('10 s', '10', 's'), true);
  assert.equal(sameValue('1', '1,000'), false);
  assert.equal(sameValue('1.5', '1,500'), false);
  assert.equal(sameValue('1,500', '1,500'), true);
  // A check that looked at nothing never restarts the schedule; a wrong clock can't win fault edits.
  const { fullCheck } = await import('../../src/core/model.js');
  assert.equal(fullCheck({ checked: 0, skipped: 0 }), false);
  assert.equal(fullCheck({ checked: 8, skipped: 2 }), true);
  assert.equal(fullCheck({ checked: 7, skipped: 3 }), false);
  const f = cleanFault({ id: uid(), code: 'F', at: T0, editedAt: T0 + 900 * DAY }, T0);
  assert.equal(f.editedAt, T0 + DAY);
});

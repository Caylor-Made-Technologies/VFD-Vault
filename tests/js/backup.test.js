import test from 'node:test';
import assert from 'node:assert/strict';
import { makeBackup, parseBackup, mergeDrives, FORMAT } from '../../src/core/backup.js';
import { newDrive, addRevision } from '../../src/core/model.js';
import { loadState, emptyState, SCHEMA } from '../../src/core/state.js';
import { csvCell, drivesToCSV, HEADER } from '../../src/core/csv.js';

const T0 = Date.UTC(2026, 11, 1, 12);
const PNG = 'data:image/png;base64,iVBORw0KGgo=';

function sample() {
  let d = newDrive({ tag: 'VFD-1', area: 'Mill' }, T0);
  d = addRevision(d, { params: [{ code: 'P041', name: 'Accel', value: '10', unit: 's' }], by: 'J' }, T0 + 1).drive;
  return d;
}

test('backup round trip keeps drives and valid photos only', () => {
  const d = { ...sample(), photos: ['photo01', 'photo02'] };
  const b = makeBackup({ drives: [d] }, [{ id: 'photo01', dataUrl: PNG }, { id: 'photo02', dataUrl: 'javascript:alert(1)' }], T0);
  assert.equal(b.format, FORMAT);
  const r = parseBackup(JSON.stringify(b), T0);
  assert.equal(r.ok, true);
  assert.equal(r.drives.length, 1);
  assert.deepEqual([...r.photos.keys()], ['photo01']);
  assert.deepEqual(r.drives[0].revisions[0].params[0], { code: 'P041', name: 'Accel', value: '10', unit: 's' });
});

test('parseBackup refuses junk, wrong formats and newer versions', () => {
  assert.equal(parseBackup('').ok, false);
  assert.equal(parseBackup('{not json').ok, false);
  assert.equal(parseBackup('[]').ok, false);
  assert.equal(parseBackup(JSON.stringify({ format: 'other', drives: [] })).ok, false);
  assert.match(parseBackup(JSON.stringify({ format: FORMAT, version: 99, drives: [] })).error, /newer/);
  assert.match(parseBackup(JSON.stringify({ format: FORMAT, version: 1, drives: [] })).error, /no drives/);
});

test('parseBackup treats hostile content as plain text and skips broken drives', () => {
  const text = JSON.stringify({ format: FORMAT, version: 1, drives: [
    { id: 'abcdef1', tag: '<img src=x onerror=alert(1)>', revisions: [{ id: 'rev0001', at: T0, params: [{ code: '<b>', value: '=HYPERLINK("x")' }] }] },
    { id: '../../etc', tag: 'x' }, 'string', null,
  ], photos: { abcdef9: 'data:image/svg+xml;base64,PHN2Zz4=', '__proto__': PNG } });
  const r = parseBackup(text, T0);
  assert.equal(r.ok, true);
  assert.equal(r.drives.length, 1);
  assert.equal(r.skipped, 3);
  assert.equal(r.drives[0].tag, '<img src=x onerror=alert(1)>', 'kept as text; the UI never renders it as HTML');
  assert.equal(r.photos.size, 0, 'svg and odd keys refused');
});

test('mergeDrives adds new drives, combines histories, newer details win', () => {
  const a = sample();
  const b = addRevision({ ...a, area: 'Packing', updatedAt: a.updatedAt + 100 }, { params: [{ code: 'P041', value: '5' }] }, T0 + 500).drive;
  const local = addRevision(a, { params: [{ code: 'P041', value: '7' }] }, T0 + 200).drive;
  const other = newDrive({ tag: 'VFD-2' }, T0);
  const m = mergeDrives([local], [b, other]);
  assert.equal(m.added, 1);
  assert.equal(m.updated, 1);
  const merged = m.drives.find((d) => d.id === a.id);
  assert.equal(merged.revisions.length, 3, 'no revision is lost');
  assert.deepEqual(merged.revisions.map((r) => r.at), [...merged.revisions.map((r) => r.at)].sort((x, y) => x - y));
  assert.equal(merged.area, 'Packing');
  const again = mergeDrives(m.drives, [b, other]);
  assert.equal(again.added + again.updated, 0, 'restoring twice changes nothing');
  assert.equal(again.unchanged, 2);
});

test('loadState refuses newer data, drops unreadable drives, and defaults an unknown theme to the phone\'s', () => {
  assert.deepEqual(loadState(null).state, emptyState());
  const s1 = sample();
  const r = loadState({ schemaVersion: SCHEMA, drives: [s1, { id: 'x' }, s1], settings: { name: 'Jo', theme: 'neon' } });
  assert.equal(r.state.drives.length, 1);
  assert.equal(r.dropped, 2, 'one broken, one duplicate id');
  assert.deepEqual(r.state.settings, { name: 'Jo', theme: 'system', lastBackupAt: 0, agreedTo: '' });
  assert.equal(loadState({ schemaVersion: SCHEMA + 1, drives: [] }).tooNew, true);
});

test('csvCell neutralises formulas but leaves negative numbers alone', () => {
  assert.equal(csvCell('=1+1'), "'=1+1");
  assert.equal(csvCell('+SUM(A1)'), "'+SUM(A1)");
  assert.equal(csvCell('@cmd'), "'@cmd");
  assert.equal(csvCell('-cmd'), "'-cmd");
  assert.equal(csvCell('-10'), '-10');
  assert.equal(csvCell('-.5'), '-.5');
  assert.equal(csvCell('a,"b"'), '"a,""b"""');
  assert.equal(csvCell('line\nbreak'), '"line\nbreak"');
  assert.equal(csvCell(null), '');
});

test('drivesToCSV writes one row per setting and a row for drives with none', () => {
  const csv = drivesToCSV([sample(), newDrive({ tag: '=bad' })], () => 'STAMP');
  const lines = csv.replace(/^\uFEFF/, '').trim().split('\r\n');
  assert.equal(lines[0], HEADER.join(','));
  assert.equal(lines.length, 3);
  assert.match(lines[1], /^VFD-1,Mill,.*,P041,Accel,10,s,STAMP,J,,,$/);
  assert.match(lines[2], /^'=bad,/);
});

test('a restore keeps faults and checks from both copies; wiring and the critical flag follow the newer copy', async () => {
  const { putFault, addCheck, setIo, uid } = await import('../../src/core/model.js');
  const a = sample();
  const phone = addCheck(putFault(a, { id: uid(), code: 'F005', on: '2026-11-01' }, T0 + 100), { checked: 2 }, T0 + 150);
  const file = setIo(putFault({ ...a, critical: true }, { id: uid(), code: 'OC1', on: '2026-11-02' }, T0 + 300), [{ id: uid(), point: 'DI1', func: 'Run' }], T0 + 400);
  const m = mergeDrives([phone], [file]);
  const d = m.drives[0];
  assert.deepEqual(d.faults.map((f) => f.code).sort(), ['F005', 'OC1']);
  assert.equal(d.checks.length, 1);
  assert.equal(d.critical, true);
  assert.equal(d.io[0].point, 'DI1');
  assert.equal(mergeDrives(m.drives, [file]).unchanged, 1, 'restoring the same file again changes nothing');
});

test('backups say they are format 2, so an older app refuses them instead of dropping records', () => {
  const b = makeBackup({ drives: [sample()] });
  assert.equal(b.version, 2);
  assert.equal(parseBackup(JSON.stringify({ ...b, version: 1 })).ok, true, 'older backups still restore');
});

test('settings keep a valid terms date and drop anything else', async () => {
  const { cleanSettings } = await import('../../src/core/state.js');
  assert.equal(cleanSettings({ agreedTo: '2026-12-11' }).agreedTo, '2026-12-11');
  assert.equal(cleanSettings({ agreedTo: 'yes' }).agreedTo, '');
  assert.equal(cleanSettings({ agreedTo: 20261211 }).agreedTo, '');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanText, cleanNote, cleanDrive, newDrive, updateDetails, addRevision, currentParams, diffParams, countChanges,
  historySummary, searchDrives, groupByArea, lifecycleFlag, tagTaken, cleanParams, LIMITS, uid,
} from '../../src/core/model.js';

const T0 = Date.UTC(2026, 11, 1, 12);

test('uid is unique and matches the id format', () => {
  const ids = new Set(Array.from({ length: 500 }, uid));
  assert.equal(ids.size, 500);
  for (const id of ids) assert.match(id, /^[a-z0-9]{6,40}$/);
});

test('cleanText strips control characters, collapses spaces and caps length', () => {
  assert.equal(cleanText('  VFD\u0000-12\n\t A ', 40), 'VFD -12 A');
  assert.equal(cleanText('x'.repeat(100), 10).length, 10);
  assert.equal(cleanText(60, 5), '60');
  assert.equal(cleanText({}, 5), '');
  assert.equal(cleanText(null, 5), '');
  assert.equal(cleanText(NaN, 5), '');
  // emoji count as one character each and are never cut in half
  assert.equal(cleanText('⚡⚡⚡', 2), '⚡⚡');
});

test('cleanNote keeps line breaks but not other control characters', () => {
  assert.equal(cleanNote('a\r\nb\u0007\n\n\n\nc', 100), 'a\nb\n\nc');
});

test('newDrive requires a tag and fills safe defaults', () => {
  assert.equal(newDrive({ tag: '   ' }, T0), null);
  const d = newDrive({ tag: 'VFD-101', area: 'Mill 2', service: 'bogus', lifecycle: { status: 'nope', checkedOn: '2026-13-45' }, motor: { hp: 30, fla: '46', junk: 'x' } }, T0);
  assert.equal(d.tag, 'VFD-101');
  assert.equal(d.service, 'in-service');
  assert.equal(d.lifecycle.status, 'unknown');
  assert.equal(d.lifecycle.checkedOn, '');
  assert.deepEqual(d.motor, { hp: '30', fla: '46' });
  assert.deepEqual(d.revisions, []);
  assert.equal(d.createdAt, T0);
});

test('cleanDrive rejects bad ids and drops unknown fields', () => {
  assert.equal(cleanDrive({ id: '<script>', tag: 'x' }), null);
  assert.equal(cleanDrive({ id: 'abcdef1', tag: '' }), null);
  const d = cleanDrive({ id: 'abcdef1', tag: 'A', evil: '<img src=x onerror=alert(1)>', __proto__: { polluted: true } }, T0);
  assert.equal(d.evil, undefined);
  assert.equal({}.polluted, undefined);
});

test('cleanDrive keeps revisions in time order, drops broken and duplicate ones', () => {
  const d = cleanDrive({ id: 'abcdef1', tag: 'A', revisions: [
    { id: 'rev0002', at: T0 + 2000, params: [{ code: 'P041', value: '5' }] },
    { id: 'rev0001', at: T0 + 1000, params: [{ code: 'P041', value: '10' }] },
    { id: 'rev0001', at: T0 + 3000, params: [] },
    { id: 'bad id', at: T0, params: [] },
    null,
  ] }, T0);
  assert.deepEqual(d.revisions.map((r) => r.id), ['rev0001', 'rev0002']);
});

test('cleanParams drops empty rows and duplicate codes (case-insensitive)', () => {
  const p = cleanParams([
    { code: 'P041', name: 'Accel', value: '10', unit: 's' },
    { code: 'p041', name: 'dup', value: '20' },
    { code: 'P042', name: 'Decel', value: '' },
    { code: '', name: '', value: '7' },
    { code: '', name: 'Fan', value: 'On' },
  ]);
  assert.deepEqual(p.map((x) => x.code || x.name), ['P041', 'Fan']);
});

test('addRevision appends snapshots and ignores saves with no change', () => {
  let d = newDrive({ tag: 'VFD-1' }, T0);
  let r = addRevision(d, { params: [], by: 'J' }, T0);
  assert.equal(r.changed, false, 'empty first save is ignored');
  r = addRevision(d, { params: [{ code: 'P041', name: 'Accel Time 1', value: '10', unit: 's' }], by: 'Jonathon', why: 'Initial' }, T0 + 10);
  assert.equal(r.changed, true);
  d = r.drive;
  assert.equal(d.revisions.length, 1);
  r = addRevision(d, { params: [{ code: 'p041', name: 'Accel Time 1', value: '10', unit: 's' }] }, T0 + 20);
  assert.equal(r.changed, false, 'same value, different code case');
  r = addRevision(d, { params: [{ code: 'P041', name: 'Accel Time 1', value: '5', unit: 's' }], why: 'Tripping on OC' }, T0 + 30);
  assert.equal(r.changed, true);
  assert.equal(r.drive.revisions.length, 2);
  assert.equal(currentParams(r.drive)[0].value, '5');
  // the original drive object is untouched
  assert.equal(d.revisions.length, 1);
});

test('revisions keep strictly increasing times even if the clock goes back', () => {
  let d = newDrive({ tag: 'A' }, T0);
  d = addRevision(d, { params: [{ code: 'X', value: '1' }] }, T0 + 5000).drive;
  d = addRevision(d, { params: [{ code: 'X', value: '2' }] }, T0).drive;
  assert.ok(d.revisions[1].at > d.revisions[0].at);
});

test('history is capped at the revision limit, oldest dropped first', () => {
  let d = newDrive({ tag: 'A' }, T0);
  for (let i = 0; i < LIMITS.revisions + 5; i++) d = addRevision(d, { params: [{ code: 'X', value: String(i) }] }, T0 + i).drive;
  assert.equal(d.revisions.length, LIMITS.revisions);
  assert.equal(d.revisions[0].params[0].value, '5');
});

test('diffParams reports changed, added, removed and same rows', () => {
  const before = [{ code: 'P041', name: 'Accel', value: '10', unit: 's' }, { code: 'P042', name: 'Decel', value: '10', unit: 's' }, { code: '', name: 'Fan', value: 'On', unit: '' }];
  const after = [{ code: 'P041', name: 'Accel', value: '5', unit: 's' }, { code: 'p042', name: 'Decel', value: '10', unit: 's' }, { code: 'P044', name: 'Max Freq', value: '60', unit: 'Hz' }];
  const rows = diffParams(before, after);
  assert.deepEqual(rows.map((r) => [r.code || r.name, r.kind, r.before, r.after]), [
    ['P041', 'changed', '10', '5'], ['p042', 'same', '10', '10'], ['P044', 'added', '', '60'], ['Fan', 'removed', 'On', ''],
  ]);
  assert.equal(countChanges(rows), 3);
});

test('historySummary lists newest first with change counts', () => {
  let d = newDrive({ tag: 'A' }, T0);
  d = addRevision(d, { params: [{ code: 'A', value: '1' }, { code: 'B', value: '2' }] }, T0 + 1).drive;
  d = addRevision(d, { params: [{ code: 'A', value: '1' }, { code: 'B', value: '3' }] }, T0 + 2).drive;
  const h = historySummary(d);
  assert.deepEqual(h.map((x) => [x.index, x.first, x.changes]), [[1, false, 1], [0, true, 2]]);
});

test('updateDetails keeps history, photos and the created date', () => {
  let d = newDrive({ tag: 'A' }, T0);
  d = addRevision(d, { params: [{ code: 'A', value: '1' }] }, T0 + 1).drive;
  d = { ...d, photos: ['photo01'] };
  const u = updateDetails(d, { tag: 'B', revisions: [], photos: [], createdAt: 5 }, T0 + 9);
  assert.equal(u.tag, 'B');
  assert.equal(u.revisions.length, 1);
  assert.deepEqual(u.photos, ['photo01']);
  assert.equal(u.createdAt, T0);
  assert.equal(u.updatedAt, T0 + 9);
  assert.equal(updateDetails(d, { tag: '' }, T0).tag, 'A', 'a blank tag keeps the old one');
});

test('search matches every word across fields, case-insensitive', () => {
  const ds = [newDrive({ tag: 'VFD-101', area: 'Mill 2', brand: 'Invertek', model: 'Optidrive E3' }), newDrive({ tag: 'VFD-7', area: 'Packing', brand: 'ABB', model: 'ACS580' })];
  assert.deepEqual(searchDrives(ds, 'mill e3').map((d) => d.tag), ['VFD-101']);
  assert.deepEqual(searchDrives(ds, '  ').length, 2);
  assert.deepEqual(searchDrives(ds, 'nothing').length, 0);
});

test('groupByArea sorts areas and tags naturally, blank area last', () => {
  const ds = ['VFD-10', 'VFD-2', 'VFD-1'].map((t) => newDrive({ tag: t, area: 'B' })).concat(newDrive({ tag: 'X', area: '' }), newDrive({ tag: 'Y', area: 'A' }));
  const g = groupByArea(ds);
  assert.deepEqual(g.map((x) => x.area), ['A', 'B', '']);
  assert.deepEqual(g[1].drives.map((d) => d.tag), ['VFD-1', 'VFD-2', 'VFD-10']);
});

test('lifecycleFlag', () => {
  const now = Date.UTC(2026, 11, 10);
  const mk = (status, checkedOn = '', service = 'in-service') => newDrive({ tag: 'A', service, lifecycle: { status, checkedOn } });
  assert.equal(lifecycleFlag(mk('discontinued'), now), 'alarm');
  assert.equal(lifecycleFlag(mk('end-of-sale'), now), 'warn');
  assert.equal(lifecycleFlag(mk('active', '2025-01-01'), now), 'stale');
  assert.equal(lifecycleFlag(mk('active', '2026-11-01'), now), null);
  assert.equal(lifecycleFlag(mk('discontinued', '', 'retired'), now), null);
});

test('tagTaken ignores the drive being edited', () => {
  const a = newDrive({ tag: 'VFD-1' });
  assert.equal(tagTaken([a], 'vfd-1'), true);
  assert.equal(tagTaken([a], 'VFD-1', a.id), false);
  assert.equal(tagTaken([a], ''), false);
});

// Saved data from real releases must keep opening, and damaged records must never be thrown away.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadState, keepAside, SCHEMA, KEEP_UNREADABLE_BYTES } from '../../src/core/state.js';
import { makeBackup, parseBackup } from '../../src/core/backup.js';

// Written by VFD Vault 1.0.0 itself (sample drives loaded, name and theme set), straight from IndexedDB.
const v100 = JSON.parse(readFileSync(new URL('../fixtures/v1.0.0-saved-state.json', import.meta.url), 'utf8'));
const roundTrip = (state) => JSON.parse(JSON.stringify(state)); // what a save and reload does

// Fields added by later versions, each starting empty. Everything 1.0.0 saved must come back unchanged.
const ADDED_DRIVE = { critical: false, io: [], faults: [], checks: [], gone: [], detailsEditedAt: 0, ioEditedAt: 0 };
const ADDED_REVISION = { label: '' };
const asUpgraded = (d) => ({ ...d, ...ADDED_DRIVE, revisions: d.revisions.map((r) => ({ ...r, ...ADDED_REVISION })) });

test('data saved by version 1.0.0 opens exactly as it was saved', () => {
  assert.equal(v100.schemaVersion, 1);
  const r = loadState(v100);
  assert.equal(r.dropped, 0);
  assert.ok(!r.tooNew);
  assert.deepEqual(r.state.drives, v100.drives.map(asUpgraded), 'every drive, revision and setting unchanged; new fields start empty');
  assert.deepEqual(r.state.settings, { ...v100.settings, lastBackupAt: 0, agreedTo: '' }, 'the chosen theme is kept');
  assert.deepEqual(r.state.unreadable, []);
  assert.equal(r.state.schemaVersion, SCHEMA);
});

test('opening and saving again changes nothing (no drift between versions)', () => {
  const once = loadState(v100).state;
  const twice = loadState(roundTrip(once)).state;
  assert.deepEqual(twice, once);
});

test('damaged drive records are kept aside exactly as found, and survive the next save', () => {
  const good = v100.drives[0];
  const raw = {
    schemaVersion: 1, settings: v100.settings,
    drives: [good, { tag: 'NO-ID' }, { ...good, tag: 'DUPLICATE ID' }, 'just a string', null, { id: 'BAD ID!', tag: 'X' }],
  };
  const r = loadState(raw);
  assert.equal(r.state.drives.length, 1);
  assert.equal(r.dropped, 5);
  assert.deepEqual(r.state.unreadable, [{ tag: 'NO-ID' }, { ...good, tag: 'DUPLICATE ID' }, 'just a string', null, { id: 'BAD ID!', tag: 'X' }]);
  // saved and opened again: still kept, and not reported a second time
  const again = loadState(roundTrip(r.state));
  assert.equal(again.dropped, 0);
  assert.deepEqual(again.state.unreadable, r.state.unreadable);
});

test('a record that is not a list or not even an object is kept, not overwritten', () => {
  assert.deepEqual(loadState({ schemaVersion: 1, drives: { oops: true } }).state.unreadable, [{ oops: true }]);
  const s = loadState('corrupted text');
  assert.equal(s.dropped, 1);
  assert.deepEqual(s.state.unreadable, ['corrupted text']);
  assert.deepEqual(loadState([1, 2]).state.unreadable, [[1, 2]]);
  assert.deepEqual(loadState(null).state.unreadable, []);
});

test('keepAside keeps each record once and skips what JSON cannot hold', () => {
  const cyc = {}; cyc.self = cyc;
  const out = keepAside([{ a: 1 }], [{ a: 1 }, cyc, undefined, { b: 2 }]);
  assert.deepEqual(out, [{ a: 1 }, { b: 2 }]);
});

test('backups carry unreadable records both ways, so moving phones loses nothing', () => {
  const state = { ...loadState(v100).state, unreadable: [{ tag: 'NO-ID' }] };
  const file = makeBackup(state, []);
  assert.deepEqual(file.unreadable, [{ tag: 'NO-ID' }]);
  file.drives.push({ tag: 'ALSO BROKEN' });
  const p = parseBackup(JSON.stringify(file));
  assert.ok(p.ok);
  assert.equal(p.skipped, 1);
  assert.deepEqual(p.unreadable, [{ tag: 'NO-ID' }, { tag: 'ALSO BROKEN' }]);
  // no unreadable records: the field is left out of the file
  assert.equal('unreadable' in makeBackup(loadState(v100).state, []), false);
  // a backup made only of unreadable records still restores (so they can be kept)
  assert.ok(parseBackup(JSON.stringify({ format: 'vfd-vault-backup', version: 1, drives: [{ tag: 'x' }] })).ok);
});

test('kept-aside records stay inside a size budget, so repeated odd restores cannot fill the phone', () => {
  const big = 'x'.repeat(Math.floor(KEEP_UNREADABLE_BYTES / 3));
  const out = keepAside([], [{ n: 1, big }, { n: 2, big }, { n: 3, big }, { n: 4, small: true }]);
  assert.deepEqual(out.map((r) => r.n), [1, 2, 4]); // the third big one would go over; the small one still fits
  const total = out.reduce((t, r) => t + JSON.stringify(r).length, 0);
  assert.ok(total <= KEEP_UNREADABLE_BYTES);
});

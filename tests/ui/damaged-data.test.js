// Damaged saved data: the app opens, says what happened, keeps the damaged records, and lets the person
// back them up or delete them on purpose.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startApp, waitFor, settle } from './harness.js';
import { createStore } from '../../src/store.js';

const v100 = JSON.parse(readFileSync(new URL('../fixtures/v1.0.0-saved-state.json', import.meta.url), 'utf8'));
const damaged = { ...v100, drives: [...v100.drives, { tag: 'LOST ITS ID', notes: 'keep me' }] };
const t = await startApp({ seed: () => createStore().save(damaged) });

test('opens with the readable drives and says the damaged one is kept', async () => {
  assert.equal(t.app.state.drives.length, v100.drives.length);
  await waitFor(() => /kept as found/.test(t.$('#toast').textContent));
  assert.deepEqual(t.app.state.unreadable, [{ tag: 'LOST ITS ID', notes: 'keep me' }]);
});

test('an edit saves the damaged record along with everything else', async () => {
  await t.app.commit({ ...t.app.state, settings: { ...t.app.state.settings, name: 'Someone' } });
  const { raw } = await createStore().loadRaw();
  assert.deepEqual(raw.unreadable, [{ tag: 'LOST ITS ID', notes: 'keep me' }]);
  assert.equal(raw.drives.length, v100.drives.length);
});

test('More explains it, the backup includes it, and the screen passes axe', async () => {
  await t.go('#/more');
  assert.match(t.$$('#view .notice:not([hidden])').map((n) => n.textContent).join(' '), /1 saved record couldn.t be read/);
  t.byText('button', 'Download backup').click();
  await waitFor(() => t.downloads.length === 1);
  const file = JSON.parse(await t.downloads[0].text());
  assert.deepEqual(file.unreadable, [{ tag: 'LOST ITS ID', notes: 'keep me' }]);
  assert.deepEqual(await t.axe(), []);
});

test('delete everything removes the kept records too', async () => {
  t.byText('button', 'Delete everything').click();
  const sheet = await waitFor(() => document.querySelector(".sheet[role=dialog][data-shown='true']"));
  assert.match(sheet.textContent, /1 unreadable record/);
  await t.answer(true);
  await waitFor(() => t.app.state.drives.length === 0);
  await settle(50);
  const { raw } = await createStore().loadRaw();
  assert.deepEqual(raw.unreadable, []);
  assert.deepEqual(t.errors, []);
});

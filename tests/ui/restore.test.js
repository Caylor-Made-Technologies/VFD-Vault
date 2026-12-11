// Restoring a backup someone else made: nothing in the file can run, inject markup, or wipe drives.
// Also: theme switch, and the photo round trip through a backup.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, waitFor, settle } from './harness.js';

const t = await startApp();
const { $, $$, go, byText, answer, axe, app, errors, downloads } = t;

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const evil = '<img src=x onerror="window.__pwned=1"><script>window.__pwned=1</script>';

function backupFile(obj) {
  return new window.File([JSON.stringify(obj)], 'backup.json', { type: 'application/json' });
}
async function restore(file) {
  await go('#/more');
  const input = $('#restore-in');
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  input.dispatchEvent(new window.Event('change'));
}

test('a hostile backup restores as plain text and runs nothing', async () => {
  const now = Date.now();
  await restore(backupFile({
    format: 'vfd-vault-backup', version: 1,
    photos: { abcdefgh1: PNG, abcdefgh2: 'data:text/html;base64,PHNjcmlwdD4=', '../../x': PNG },
    drives: [
      { id: 'abcdef123456', tag: evil, area: evil, brand: evil, model: 'x'.repeat(5000), notes: evil, photos: ['abcdefgh1', 'abcdefgh2', 'missing123'],
        service: 'in-service', lifecycle: { status: 'nonsense' }, motor: { hp: evil },
        revisions: [{ id: 'rev1abcdef', at: now - 1000, by: evil, why: evil, params: [{ code: evil, name: evil, value: evil, unit: evil }] }],
        createdAt: now - 2000, updatedAt: now - 1000, __proto__: { polluted: true } },
      { id: 'not valid id!!', tag: 'ok' },
      'just a string',
      null,
    ],
  }));
  await answer(true);
  await waitFor(() => $('#toast').textContent === 'Backup restored');
  await settle(60);
  assert.equal(app.state.drives.length, 1);
  const d = app.state.drives[0];
  assert.ok(d.model.length <= 60, 'text capped');
  assert.equal(d.lifecycle.status, 'unknown');
  assert.deepEqual(d.photos, ['abcdefgh1'], 'only real image photos that were in the file are kept');
  assert.equal(({}).polluted, undefined, 'no prototype pollution');

  for (const hash of ['#/', `#/drive/${d.id}`, `#/drive/${d.id}/history`, `#/drive/${d.id}/print`, `#/drive/${d.id}/settings`]) {
    await go(hash);
    assert.equal(window.__pwned, undefined, `nothing ran on ${hash}`);
    assert.equal($$('#view script').length, 0);
    assert.equal($$('#view img[src="x"]').length, 0, `no injected markup on ${hash}`);
    assert.deepEqual(await axe(), [], `axe on ${hash}`);
  }
});

test('files that are not backups are turned away with a clear message and nothing changes', async () => {
  const before = JSON.stringify(app.state);
  for (const [content, msg] of [
    ['not json', /couldn.t be read/],
    [JSON.stringify({ format: 'something-else' }), /isn.t a VFD Vault backup/],
    [JSON.stringify({ format: 'vfd-vault-backup', version: 99, drives: [] }), /newer version/],
  ]) {
    await restore(new window.File([content], 'x.json'));
    await waitFor(() => msg.test($('#toast').textContent));
  }
  assert.equal(JSON.stringify(app.state), before);
});

test('restoring the same backup twice changes nothing; a backup round trip keeps photos', async () => {
  byText('button', 'Download backup').click();
  await waitFor(() => downloads.length >= 1);
  const text = await downloads.at(-1).text();
  const data = JSON.parse(text);
  assert.ok(data.photos.abcdefgh1?.startsWith('data:image/png;base64,'), 'photo included in backup');
  await restore(new window.File([text], 'b.json'));
  await waitFor(() => /already on this phone/.test($('#toast').textContent));
});

test('switching to the light theme applies at once and is saved', async () => {
  await go('#/more');
  const theme = $$('select').find((s) => [...s.options].some((o) => o.value === 'light'));
  theme.value = 'light';
  theme.dispatchEvent(new window.Event('change'));
  await waitFor(() => document.documentElement.dataset.theme === 'light');
  assert.equal(app.state.settings.theme, 'light');
  assert.equal(document.querySelector('meta[name=theme-color]').content, '#f4f6fa');
});

test('delete everything asks first, then clears drives and photos', async () => {
  await go('#/more');
  byText('button', 'Delete everything').click();
  await answer(false);
  assert.equal(app.state.drives.length, 1);
  byText('button', 'Delete everything').click();
  await answer(true);
  await waitFor(() => app.state.drives.length === 0);
  assert.deepEqual(await app.store.photoIds(), []);
});

test('no errors were logged', () => assert.deepEqual(errors, []));

// Some private-browsing modes refuse IndexedDB. The app must still work, keep drives in simpler
// storage, and say so.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, waitFor } from './harness.js';

const t = await startApp({ seed: () => { globalThis.indexedDB = undefined; } });

test('without IndexedDB the app falls back to localStorage and tells the person', async () => {
  t.byText('button', 'Load sample drives').click();
  await waitFor(() => t.$$('.drive-row').length === 3);
  assert.equal(t.app.store.mode, 'local');
  assert.match(t.$('#banner').textContent, /simpler storage/);
  const saved = JSON.parse(localStorage.getItem('vfdvault.state'));
  assert.equal(saved.drives.length, 3);
  assert.deepEqual(t.errors, []);
});

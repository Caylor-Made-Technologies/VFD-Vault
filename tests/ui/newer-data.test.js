// Data saved by a newer version of the app must never be overwritten by this one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, waitFor } from './harness.js';
import { createStore } from '../../src/store.js';

const future = { schemaVersion: 99, drives: [{ id: 'abcdef123456', tag: 'FROM-THE-FUTURE' }], settings: {}, somethingNew: true };
const t = await startApp({ seed: () => createStore().save(future) });

test('the app opens read-only, says why, and saves nothing', async () => {
  assert.match(t.$('#banner').textContent, /newer version/);
  t.byText('button', 'Load sample drives').click();
  await waitFor(() => /Not saved/.test(t.$('#toast').textContent));
  const { raw } = await createStore().loadRaw();
  assert.deepEqual(raw, future, 'the newer data is untouched');
});

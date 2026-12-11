// With no storage at all (some private-browsing modes), agreeing to the terms holds for the visit and
// raises no save alarm on the first tap.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, waitFor, settle } from './harness.js';

const t = await startApp({ agree: false, seed: (w) => { globalThis.indexedDB = undefined; w.Storage.prototype.setItem = () => { throw new Error('no storage'); }; } });

test('with no storage at all, agreeing shows no save alarm and the app carries on', async () => {
  t.$('#agree').click();
  await waitFor(() => !t.$('#agree'));
  await settle();
  assert.equal(t.app.store.mode, 'memory');
  assert.doesNotMatch(t.$('#banner').textContent, /couldn.t be saved/);
  assert.doesNotMatch(t.$('#toast')?.textContent || '', /Couldn.t save/);
  assert.match(t.$('h1').textContent, /Never lose/);
});

// A home-screen app can stay open for weeks: it checks for a new version when it comes back to the
// screen, and switches to it between screens, never while someone is typing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, waitFor, settle } from './harness.js';

let registered = 0, updates = 0;
const listeners = {};
const sw = { addEventListener: (type, fn) => { (listeners[type] ||= []).push(fn); }, fire: (type) => (listeners[type] || []).forEach((fn) => fn()) };
sw.controller = {}; // this page is already run by an earlier version's service worker
sw.register = () => { registered++; return Promise.resolve({ update: () => { updates++; return Promise.resolve(); } }); };
const t = await startApp({ seed: (w) => Object.defineProperty(w.navigator, 'serviceWorker', { value: sw, configurable: true }) });
let reloads = 0;
t.app.reload = () => { reloads++; };

test('registers the offline worker and checks for updates on return to the screen', async () => {
  await waitFor(() => registered === 1);
  await settle();
  document.dispatchEvent(new t.w.Event('visibilitychange'));
  await waitFor(() => updates === 1);
});

test('a new version waits for the next screen change, and the leave guard comes first', async () => {
  t.byText('button', 'Load sample drives').click();
  await waitFor(() => t.app.state.drives.length > 0);
  await settle(100);
  await t.go('#/new');
  await waitFor(() => document.title.startsWith('Add a drive') && t.app.leaveGuard);
  sw.fire('controllerchange');
  assert.equal(reloads, 0, 'nothing happens mid-screen');
  // typed something, then tried to leave: the person is asked first; keeping their edits means no reload
  const tag = document.querySelector('#view form input');
  t.type(tag, 'HALF TYPED');
  t.w.location.hash = '#/more';
  await t.answer(false);
  assert.equal(reloads, 0);
  assert.equal(tag.value, 'HALF TYPED');
  // leaving on purpose: now the new version loads
  t.w.location.hash = '#/more';
  await t.answer(true);
  await waitFor(() => reloads === 1);
  assert.equal(t.app.updateReady, false);
});

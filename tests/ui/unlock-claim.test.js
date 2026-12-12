// Back from the checkout: the store sends the buyer here with its checkout id. The app asks the license
// server for the key the sale made, waiting a little if the sale's note hasn't arrived, then shows the key
// once in full and takes the checkout id out of the address.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, waitFor } from './harness.js';
import { CLAIM } from '../../src/ui/unlock.js';

CLAIM.every = 20;
const KEY = 'VFDV-7K2M-9QXD-4RTA-8CPF';
const calls = [];
let pendingFor = 2;
const t = await startApp({
  url: 'https://vfd.test/?3d=0&paywall=on&checkout_id=chk_1234567890#/', // landed on the list: the app moves to the unlock
  agree: true,
  seed: () => {
    globalThis.fetch = async (url, opts) => {
      const b = JSON.parse(opts.body);
      calls.push(b);
      const out = pendingFor-- > 0 ? { ok: false, status: 'pending' } : { ok: true, status: 'active', key: KEY, devices: 3, token: Buffer.from(JSON.stringify({ v: 1, d: b.device })).toString('base64url') + '.c2ln' };
      return { json: async () => out };
    };
  },
});
const { $, axe, errors, w } = t;

test('a buyer coming back is unlocked once the sale arrives, and sees the whole key to save', async () => {
  await waitFor(() => $('h1')?.textContent === 'Unlocked. Thank you!');
  assert.equal(calls.length, 3, 'asked again while the sale was on its way');
  assert.ok(calls.every((c) => c.action === 'claim' && c.checkout === 'chk_1234567890'));
  assert.equal($('.key-text').textContent, KEY, 'shown in full, once, right after buying');
  assert.doesNotMatch(w.location.href, /checkout_id/, 'the checkout id is gone from the address');
  assert.equal(w.location.search, '?3d=0&paywall=on', 'and nothing else in the address is touched');
  assert.equal(w.__vfd.license.unlocked, true);
  assert.deepEqual(await axe(), []);
});

test('no errors were logged', () => assert.deepEqual(errors, []));

// An unlocked phone with the server's public key built in: it stays unlocked with no signal, checks
// quietly once a month, and locks again only when the server says the key was refunded, turned off or
// this phone was taken off it. Nothing saved is touched either way.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { startApp, waitFor, settle } from './harness.js';
import { LICENSE } from '../../src/config.js';

const KEY = 'VFDV-7K2M-9QXD-4RTA-8CPF';
const DEVICE = 'phone-aaaaaaaaaaaa';
const pair = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const { kty, crv, x, y } = await webcrypto.subtle.exportKey('jwk', pair.publicKey);
LICENSE.publicKey = { kty, crv, x, y };
const b64 = (u8) => Buffer.from(u8).toString('base64url');
const sign = async (payload) => {
  const body = b64(new TextEncoder().encode(JSON.stringify(payload)));
  return body + '.' + b64(new Uint8Array(await webcrypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, pair.privateKey, new TextEncoder().encode(body))));
};
const token = await sign({ v: 1, l: 'lic', d: DEVICE, k: '8CPF', t: 1 });

let reply = { ok: false, status: 'disabled' };
const calls = [];
const t = await startApp({
  url: 'https://vfd.test/?3d=0&paywall=on#/more',
  seed: (w) => {
    w.localStorage.setItem('vfd-vault-license', JSON.stringify({ device: DEVICE, key: KEY, token, checkedAt: Date.now() - 31 * 864e5 }));
    globalThis.fetch = async (url, opts) => { calls.push(JSON.parse(opts.body)); return { json: async () => reply }; };
  },
});
const { $, go, byText, errors, w, type } = t;

test('a month after the last check, a key the server turned off locks this phone again, with the reason', async () => {
  await waitFor(() => calls.length === 1);
  assert.deepEqual(calls[0], { action: 'check', key: KEY, device: DEVICE }, 'a check sends only the key and this phone’s number');
  await waitFor(() => w.__vfd.license.unlocked === false);
  await settle(60);
  assert.match(byText('section', 'VFD Vault unlock').textContent, /Free version/);
  await go('#/unlock');
  assert.match($('.notice').textContent, /turned off/);
});

test('a forged or other phone’s token is refused, even from the server', async () => {
  reply = { ok: true, status: 'active', key: KEY, token: token.replace(/^[^.]+/, b64(new TextEncoder().encode(JSON.stringify({ v: 1, d: 'someone-else-xxxxx' })))) };
  type($('input[placeholder^="VFDV"]'), KEY);
  byText('button', 'Unlock with key').click();
  await waitFor(() => /problem/.test($('.unlock-status').textContent));
  assert.equal(w.__vfd.license.unlocked, false);
});

test('a token signed for this phone unlocks it, and it then needs no signal', async () => {
  reply = { ok: true, status: 'active', key: KEY, token };
  byText('button', 'Unlock with key').click();
  await waitFor(() => w.__vfd.license.unlocked === true);
  const n = calls.length;
  reply = new Error('offline');
  globalThis.fetch = async () => { throw new Error('no signal'); };
  await w.__vfd.license.start();
  assert.equal(w.__vfd.license.unlocked, true, 'checked with the built-in public key, no signal needed');
  assert.equal(calls.length, n, 'no online check so soon after the last');
  const r = await w.__vfd.license.recheck();
  assert.equal(r.ok, false);
  assert.equal(w.__vfd.license.unlocked, true, 'no signal never locks a phone');
});

test('no errors were logged', () => assert.deepEqual(errors, []));

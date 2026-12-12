// The paid-unlock rules: reading keys the forgiving way, the free limit, and checking the server's signed
// tokens with no signal. The signing key here is a throwaway made for the test, the same kind the server uses.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { normalizeKey, maskKey, countedDrives, canAddDrive, newDeviceId, deviceLabel, readToken, verifyToken, checkoutFrom, SERVER_SAYS, RELOCK, DEVICE_RE } from '../../src/core/license.js';

const b64url = (bytes) => Buffer.from(bytes).toString('base64url');
async function signer() {
  const pair = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const { kty, crv, x, y } = await webcrypto.subtle.exportKey('jwk', pair.publicKey);
  const sign = async (payload) => {
    const body = b64url(new TextEncoder().encode(JSON.stringify(payload)));
    const sig = new Uint8Array(await webcrypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, pair.privateKey, new TextEncoder().encode(body)));
    return body + '.' + b64url(sig);
  };
  return { pub: { kty, crv, x, y }, sign };
}

test('keys are read the forgiving way, and nothing else passes as a key', () => {
  assert.equal(normalizeKey('VFDV-7K2M-9QXD-4RTA-8CPF'), 'VFDV-7K2M-9QXD-4RTA-8CPF');
  assert.equal(normalizeKey(' vfdv 7k2m 9qxd 4rta 8cpf '), 'VFDV-7K2M-9QXD-4RTA-8CPF');
  assert.equal(normalizeKey('7K2M9QXD4RTA8CPF'), 'VFDV-7K2M-9QXD-4RTA-8CPF', 'without the VFDV part');
  assert.equal(normalizeKey('VFDV-OK2M-9QXD-4RTA-8CPI'), 'VFDV-0K2M-9QXD-4RTA-8CP1', 'O reads as 0, I as 1');
  assert.equal(normalizeKey('VFDV-LK2M-9QXD-4RTA-8CPF'), 'VFDV-1K2M-9QXD-4RTA-8CPF', 'L reads as 1');
  for (const bad of ['', 'VFDV-7K2M-9QXD-4RTA', 'VFDV-7K2M-9QXD-4RTA-8CPFX', 'VFDV-UK2M-9QXD-4RTA-8CPF', 'x'.repeat(81), null, 42, undefined]) {
    assert.equal(normalizeKey(bad), null, String(bad));
  }
});

test('a key on screen shows only its last group', () => {
  assert.equal(maskKey('VFDV-7K2M-9QXD-4RTA-8CPF'), 'VFDV-••••-••••-••••-8CPF');
  assert.equal(maskKey('nope'), '');
  assert.equal(maskKey(undefined), '');
});

test('the free limit counts real drives only, and never applies before buying opens or once unlocked', () => {
  const real = (n) => Array.from({ length: n }, () => ({ sample: false }));
  const drives = [...real(3), { sample: true }, { sample: true }];
  assert.equal(countedDrives(drives), 3);
  assert.equal(canAddDrive(real(2), { unlocked: false, enforced: true, freeDrives: 3 }), true);
  assert.equal(canAddDrive(drives, { unlocked: false, enforced: true, freeDrives: 3 }), false);
  assert.equal(canAddDrive(drives, { unlocked: true, enforced: true, freeDrives: 3 }), true);
  assert.equal(canAddDrive(drives, { unlocked: false, enforced: false, freeDrives: 3 }), true);
});

test('each phone gets a random id the server accepts', () => {
  const a = newDeviceId(); const b = newDeviceId();
  assert.match(a, DEVICE_RE); assert.equal(a.length, 18); assert.notEqual(a, b);
  assert.equal(newDeviceId((n) => new Uint8Array(n).fill(63)), '_'.repeat(18));
});

test('a phone is named by its type and browser, nothing personal', () => {
  const ua = {
    'iPhone, Safari': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
    'iPhone, Chrome': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1',
    'iPad, Safari': 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Safari/604.1',
    'Android, Chrome': 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
    'Android, Samsung Internet': 'Mozilla/5.0 (Linux; Android 14; SM-S921U) AppleWebKit/537.36 SamsungBrowser/26.0 Chrome/122.0 Mobile Safari/537.36',
    'Windows, Edge': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36 Edg/131.0',
    'Windows, Firefox': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0',
    'Mac, Safari': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.1 Safari/605.1.15',
    'Chromebook, Chrome': 'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 Chrome/131.0 Safari/537.36',
    'Linux, Firefox': 'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0',
    Phone: 'SomethingElse/1.0',
  };
  for (const [label, s] of Object.entries(ua)) assert.equal(deviceLabel(s), label);
  assert.equal(deviceLabel(), 'Phone');
});

test('a token signed by the server unlocks only the phone it was made for', async () => {
  const { pub, sign } = await signer();
  const token = await sign({ v: 1, l: 'lic', d: 'phone-aaaaaaaaaaaa', k: '8CPF', t: 1 });
  assert.deepEqual(await verifyToken(token, pub, 'phone-aaaaaaaaaaaa', webcrypto.subtle), { v: 1, l: 'lic', d: 'phone-aaaaaaaaaaaa', k: '8CPF', t: 1 });
  assert.equal(await verifyToken(token, pub, 'phone-bbbbbbbbbbbb', webcrypto.subtle), null, 'another phone');
  const other = await signer();
  assert.equal(await verifyToken(token, other.pub, 'phone-aaaaaaaaaaaa', webcrypto.subtle), null, 'another signing key');
  const [body, sig] = token.split('.');
  const forged = b64url(new TextEncoder().encode(JSON.stringify({ v: 1, l: 'lic', d: 'phone-aaaaaaaaaaaa', k: 'XXXX', t: 1 }))) + '.' + sig;
  assert.equal(await verifyToken(forged, pub, 'phone-aaaaaaaaaaaa', webcrypto.subtle), null, 'changed payload');
  assert.equal(await verifyToken(body + '.' + sig.slice(0, -4) + 'AAAA', pub, 'phone-aaaaaaaaaaaa', webcrypto.subtle), null, 'changed signature');
  assert.equal(await verifyToken(token, null, 'phone-aaaaaaaaaaaa', webcrypto.subtle), null, 'no public key');
  assert.equal(await verifyToken(token, { kty: 'EC', crv: 'P-256', x: 'bad', y: 'bad' }, 'phone-aaaaaaaaaaaa', webcrypto.subtle), null, 'a broken public key never throws');
  assert.equal(await verifyToken(token, pub, 'phone-aaaaaaaaaaaa', null), null, 'no crypto in this browser');
  assert.ok(await verifyToken(token, pub, 'phone-aaaaaaaaaaaa'), 'uses the built-in crypto by default');
});

test('malformed tokens are just not unlocks', () => {
  for (const bad of [null, '', 'abc', 'a.b.c', 'x'.repeat(2001), '!!!.sig', b64url(new TextEncoder().encode('{"v":2}')) + '.sig', b64url(new TextEncoder().encode('null')) + '.sig']) {
    assert.equal(readToken(bad), null, String(bad).slice(0, 20));
  }
  const t = readToken(b64url(new TextEncoder().encode('{"v":1,"d":"x"}')) + '.sig');
  assert.equal(t.payload.d, 'x');
});

test('the checkout id is read from the return address, wherever the store puts it', () => {
  assert.equal(checkoutFrom('?checkout_id=chk_12345678', '#/unlock'), 'chk_12345678');
  assert.equal(checkoutFrom('', '#/unlock?checkout_id=chk_abcdefgh'), 'chk_abcdefgh');
  assert.equal(checkoutFrom('?checkout_id=bad id!', ''), null);
  assert.equal(checkoutFrom('?checkout_id=short', ''), null);
  assert.equal(checkoutFrom(), null);
});

test('every server answer has words, and only real refusals lock a phone again', () => {
  for (const s of ['not_found', 'disabled', 'refunded', 'device_limit', 'device_removed', 'pending', 'offline', 'error']) assert.ok(SERVER_SAYS[s], s);
  assert.deepEqual([...RELOCK].sort(), ['device_removed', 'disabled', 'not_found', 'refunded']);
  assert.ok(!RELOCK.has('offline') && !RELOCK.has('error'), 'no signal never locks a phone');
});

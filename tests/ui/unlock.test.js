// The paid unlock on screen: the free limit (3 real drives; samples don't count), entering a key, what a
// refusal says, and taking the key off. The license server is a stand-in here; nothing leaves the test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, waitFor, settle } from './harness.js';
import { newDrive } from '../../src/core/model.js';

const calls = [];
let answer = () => ({ ok: false, status: 'not_found' });
const KEY = 'VFDV-7K2M-9QXD-4RTA-8CPF';
const tokenFor = (device) => Buffer.from(JSON.stringify({ v: 1, l: 'lic', d: device, k: '8CPF', t: 1 })).toString('base64url') + '.c2ln';

const t = await startApp({
  url: 'https://vfd.test/?3d=0&paywall=on#/',
  seed: (w) => {
    globalThis.fetch = async (url, opts) => {
      const body = JSON.parse(opts.body);
      calls.push({ url, body });
      const out = answer(body);
      if (out instanceof Error) throw out;
      return { json: async () => out };
    };
    w.navigator.clipboard = { writeText: async (s) => { w.copied = s; } };
  },
});
const { $, $$, go, axe, app, errors, byText, type, answer: reply, w } = t;
const add = (tag, sample = false) => ({ ...newDrive({ tag }, Date.now()), sample });

test('before the limit, Add drive is the form and the list counts the free drives', async () => {
  await app.commit({ ...app.state, drives: [add('VFD-1'), add('VFD-2'), add('S-1', true)] });
  await go('#/');
  assert.match($('.free-left').textContent, /2 of 3 free drives used/);
  await go('#/new');
  assert.equal($('h1').textContent, 'Add a drive');
});

test('at three real drives, Add drive shows the unlock instead, and nothing saved is locked', async () => {
  await app.commit({ ...app.state, drives: [...app.state.drives, add('VFD-3')] });
  await go('#/');
  assert.match($('.notice-accent').textContent, /adds up to 3 drives\. Your 3 drives stay yours and are never locked/);
  assert.ok($('.notice-accent a[href="#/unlock"]'));
  await go('#/new');
  assert.equal($('h1').textContent, 'Unlock to add more drives');
  assert.match($('.price').textContent, /\$19/);
  assert.ok(byText('button', 'Buying opens soon').disabled, 'no checkout link yet: buying is shown as not open');
  assert.deepEqual(await axe(), []);
  await go(`#/drive/${app.state.drives[0].id}`);
  assert.equal($('h1').textContent, 'VFD-1', 'saved drives still open');
});

test('a wrong key says so in words, and an empty box asks for one', async () => {
  await go('#/unlock');
  byText('button', 'Unlock with key').click();
  await settle();
  assert.match($('.unlock-status').textContent, /Type or paste your key/);
  assert.equal(calls.length, 0);
  type($('input[placeholder^="VFDV"]'), 'VFDV-AAAA-BBBB-CCCC-DDDD');
  byText('button', 'Unlock with key').click();
  await waitFor(() => /wasn't found/.test($('.unlock-status').textContent));
  assert.equal(calls.at(-1).body.action, 'activate');
  assert.equal(calls.at(-1).body.key, 'VFDV-AAAA-BBBB-CCCC-DDDD');
  type($('input[placeholder^="VFDV"]'), 'not a key');
  byText('button', 'Unlock with key').click();
  await waitFor(() => calls.length === 1 && /wasn't found/.test($('.unlock-status').textContent));
});

test('no signal or a server problem says so, and changes nothing', async () => {
  answer = () => new Error('network down');
  type($('input[placeholder^="VFDV"]'), KEY);
  byText('button', 'Unlock with key').click();
  await waitFor(() => /problem|No signal/.test($('.unlock-status').textContent));
  answer = () => ({ ok: false, status: 'device_limit', limit: 3 });
  byText('button', 'Unlock with key').click();
  await waitFor(() => /limit of phones/.test($('.unlock-status').textContent));
  assert.equal(w.__vfd.license.unlocked, false);
});

test('a good key unlocks this phone, shows the key, and lifts the limit', async () => {
  answer = (b) => ({ ok: true, status: 'active', key: KEY, token: tokenFor(b.device), devices: 3 });
  type($('input[placeholder^="VFDV"]'), ' vfdv 7k2m 9qxd 4rta 8cpf ');
  byText('button', 'Unlock with key').click();
  await waitFor(() => $('h1')?.textContent === 'VFD Vault is unlocked');
  const sent = calls.at(-1).body;
  assert.equal(sent.key, KEY, 'sent the key as typed, read the forgiving way');
  assert.match(sent.device, /^[A-Za-z0-9_-]{18}$/);
  assert.equal(typeof sent.label, 'string');
  assert.deepEqual(Object.keys(sent).sort(), ['action', 'device', 'key', 'label'], 'nothing else is sent');
  assert.equal($('.key-text').textContent, 'VFDV-••••-••••-••••-8CPF', 'masked until asked');
  const toggle = byText('button', 'Show key');
  assert.equal(toggle.getAttribute('aria-pressed'), 'false');
  toggle.click();
  assert.equal($('.key-text').textContent, KEY);
  assert.equal(toggle.getAttribute('aria-pressed'), 'true');
  toggle.click();
  assert.equal($('.key-text').textContent, 'VFDV-••••-••••-••••-8CPF');
  byText('button', 'Copy key').click();
  await settle();
  assert.equal(w.copied, KEY);
  assert.deepEqual(await axe(), []);
  const saved = JSON.parse(localStorage.getItem('vfd-vault-license'));
  assert.equal(saved.key, KEY);
  assert.equal(saved.device, sent.device);
  const { raw } = await app.store.loadRaw();
  assert.doesNotMatch(JSON.stringify(raw), /VFDV-/, 'the key is not in the drive data or backups');
  await go('#/new');
  assert.equal($('h1').textContent, 'Add a drive');
  await go('#/');
  assert.ok(!$('.notice-accent') && !$('.free-left'), 'no limit notice once unlocked');
  await go('#/more');
  assert.match(byText('section', 'VFD Vault unlock').textContent, /Unlocked: unlimited drives/);
});

test('the key can be taken off this phone, which goes back to free with every drive kept', async () => {
  await go('#/unlock');
  byText('button', 'Remove the key from this phone').click();
  await reply(true);
  await waitFor(() => $('h1')?.textContent === 'More');
  assert.equal(w.__vfd.license.unlocked, false);
  assert.equal(app.state.drives.length, 4);
  assert.match(byText('section', 'VFD Vault unlock').textContent, /3 of 3 drives used/);
  assert.equal(JSON.parse(localStorage.getItem('vfd-vault-license')).key, undefined);
});

test('no errors were logged', () => assert.deepEqual(errors, []));

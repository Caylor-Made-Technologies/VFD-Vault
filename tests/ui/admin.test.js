// The owner's key page: signs in, refuses accounts that aren't owners, makes keys, turns a key off, and
// won't show inside another site. The sign-in and key servers are stand-ins; nothing leaves the test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM, VirtualConsole } from 'jsdom';
import { waitFor, settle } from './harness.js';

const root = new URL('../../', import.meta.url);
const html = readFileSync(new URL('admin.html', root), 'utf8');
const errors = [];
const vc = new VirtualConsole();
vc.on('jsdomError', (e) => errors.push(String(e.message || e)));
vc.on('error', (...a) => errors.push(a.join(' ')));
const dom = new JSDOM(html, { url: 'https://vfd.test/admin.html', pretendToBeVisual: true, runScripts: 'outside-only', virtualConsole: vc });
const w = dom.window;
w.HTMLCanvasElement.prototype.getContext = () => null;
for (const k of ['window', 'document', 'location', 'history', 'Node', 'HTMLElement', 'Element', 'Event', 'CustomEvent', 'URL', 'URLSearchParams', 'requestAnimationFrame', 'cancelAnimationFrame', 'getComputedStyle', 'sessionStorage', 'localStorage']) {
  Object.defineProperty(globalThis, k, { value: w[k], configurable: true, writable: true });
}
Object.defineProperty(globalThis, 'navigator', { value: w.navigator, configurable: true, writable: true });
w.navigator.clipboard = { writeText: async (s) => { w.copied = s; } };

const calls = [];
let isAdmin = false;
const keys = [];
globalThis.fetch = async (url, opts) => {
  const body = opts.body ? JSON.parse(opts.body) : {};
  calls.push({ url, body, headers: opts.headers });
  const ok = (out, status = 200) => ({ ok: status < 400, status, json: async () => out });
  if (url.endsWith('/auth/v1/token?grant_type=password')) {
    return body.password === 'right-password-123' ? ok({ access_token: 'jwt', refresh_token: 'r', expires_in: 3600, user: { email: body.email } }) : ok({ msg: 'Invalid login credentials' }, 400);
  }
  if (url.endsWith('/auth/v1/logout')) return ok({});
  if (url.endsWith('/functions/v1/license-admin')) {
    assert.equal(opts.headers.Authorization, 'Bearer jwt');
    if (body.action === 'whoami') return ok({ ok: true, admin: isAdmin, email: 'owner@example.com' });
    if (!isAdmin) return ok({ ok: false, error: 'not an admin' }, 403);
    if (body.action === 'stats') return ok({ ok: true, stats: { total: keys.length, sales: 1, made: keys.length - 1, active: keys.filter((k) => k.status === 'active').length, off: 0, revenue_cents: 1900 } });
    if (body.action === 'list') return ok({ ok: true, licenses: keys, count: keys.length });
    if (body.action === 'create') {
      const made = Array.from({ length: body.count }, (_, i) => ({ id: `00000000-0000-4000-8000-00000000000${i}`, key: `VFDV-AAAA-BBBB-CCCC-000${i}`, status: 'active', source: 'admin', note: body.note, email: body.email, max_devices: body.max_devices, created_at: new Date().toISOString(), activations: [] }));
      keys.unshift(...made);
      return ok({ ok: true, licenses: made });
    }
    if (body.action === 'update') { Object.assign(keys.find((k) => k.id === body.id), body.status ? { status: body.status } : {}); return ok({ ok: true }); }
    return ok({ ok: true });
  }
  return ok({}, 404);
};
keys.push({ id: '11111111-1111-4111-8111-111111111111', key: 'VFDV-SALE-SALE-SALE-0001', status: 'active', source: 'sale', email: 'buyer@example.com', note: null, max_devices: 3, amount_cents: 1900, currency: 'usd', created_at: '2026-12-12T03:00:00Z', activations: [{ id: '22222222-2222-4222-8222-222222222222', label: 'iPhone, Safari', first_seen: '2026-12-12T03:00:00Z', last_seen: '2026-12-12T03:00:00Z' }] });

await import('../../admin/admin.js');
const $ = (s) => document.querySelector(s);
const byText = (sel, text) => [...document.querySelectorAll(sel)].find((e) => e.textContent.trim().includes(text));
const type = (el, v) => { el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); };
const axe = async () => {
  if (!w.axe) w.eval(readFileSync(new URL('node_modules/axe-core/axe.min.js', root), 'utf8'));
  const r = await w.axe.run(document, { rules: { 'color-contrast': { enabled: false } } });
  return Array.from(r.violations, (v) => v.id);
};

test('the page is kept out of search engines and only talks to the license server', () => {
  assert.match(html, /<meta name="robots" content="noindex/);
  const csp = html.match(/Content-Security-Policy" content="([^"]+)"/)[1];
  assert.match(csp, /default-src 'none'/);
  assert.match(csp, /connect-src https:\/\/jtpkrjwyuxuiebocknpt\.supabase\.co;/);
  assert.doesNotMatch(csp, /unsafe|\*/);
  assert.doesNotMatch(readFileSync(new URL('index.html', root), 'utf8') + readFileSync(new URL('src/ui/more.js', root), 'utf8'), /admin\.html/, 'not linked from the app');
});

test('a wrong password is refused, and an account that isn’t an owner sees nothing', async () => {
  await waitFor(() => $('h1')?.textContent === 'Owner sign-in');
  assert.deepEqual(await axe(), []);
  const [email, pass] = document.querySelectorAll('input');
  type(email, 'owner@example.com'); type(pass, 'wrong');
  $('form').dispatchEvent(new w.Event('submit', { cancelable: true }));
  await waitFor(() => /don’t match/.test($('.form-error').textContent));
  type(pass, 'right-password-123');
  $('form').dispatchEvent(new w.Event('submit', { cancelable: true }));
  await waitFor(() => $('h1')?.textContent === 'Not an owner yet');
  assert.ok(!calls.some((c) => ['list', 'stats', 'create'].includes(c.body.action)), 'no key calls for a non-owner');
  byText('button', 'Sign out').click();
  await waitFor(() => $('h1')?.textContent === 'Owner sign-in');
  assert.equal(sessionStorage.getItem('vfd-vault-owner'), null);
});

test('an owner sees sales and keys, and can make keys to give away', async () => {
  isAdmin = true;
  const [email, pass] = document.querySelectorAll('input');
  type(email, 'owner@example.com'); type(pass, 'right-password-123');
  $('form').dispatchEvent(new w.Event('submit', { cancelable: true }));
  await waitFor(() => $('h1')?.textContent === 'VFD Vault keys');
  await waitFor(() => document.querySelectorAll('.admin-stat').length === 6);
  assert.match($('.admin-stats').textContent, /\$19\.00/);
  assert.match(document.querySelector('.admin-keys').textContent, /VFDV-SALE-SALE-SALE-0001/);
  assert.match(document.querySelector('.admin-keys').textContent, /iPhone, Safari/);
  const form = document.querySelectorAll('form')[0];
  const inputs = form.querySelectorAll('input');
  type(inputs[0], '2'); type(inputs[2], 'Gift for Mike');
  form.dispatchEvent(new w.Event('submit', { cancelable: true }));
  await waitFor(() => document.querySelectorAll('.admin-new-keys li').length === 2);
  const made = calls.find((c) => c.body.action === 'create').body;
  assert.deepEqual(made, { action: 'create', count: 2, note: 'Gift for Mike', email: '', max_devices: 3 });
  byText('button', 'Copy all').click();
  await settle();
  assert.equal(w.copied, 'VFDV-AAAA-BBBB-CCCC-0000\nVFDV-AAAA-BBBB-CCCC-0001');
  type(inputs[0], '99');
  form.dispatchEvent(new w.Event('submit', { cancelable: true }));
  await settle();
  assert.equal(calls.filter((c) => c.body.action === 'create').length, 1, 'over 50 is refused before asking the server');
  assert.deepEqual(await axe(), []);
});

test('a key can be turned off after a yes', async () => {
  await waitFor(() => document.querySelectorAll('.admin-key').length === 3);
  byText('button', 'Turn off').click();
  const sheet = await waitFor(() => document.querySelector(".sheet[role=dialog][data-shown='true']"));
  sheet.querySelector('.sheet-actions .btn').click();
  await waitFor(() => calls.some((c) => c.body.action === 'update' && c.body.status === 'disabled'));
});

test('the page checks that it isn’t shown inside another site before doing anything', () => {
  // jsdom can't put a module page in a frame, so this checks the guard is there and runs first.
  const code = readFileSync(new URL('admin/admin.js', root), 'utf8');
  assert.match(code, /window\.top !== window\.self/);
  assert.ok(code.indexOf('if (framed)') < code.indexOf('signInScreen();\n}'), 'the guard decides before the sign-in shows');
});

test('no errors were logged', () => assert.deepEqual(errors, []));

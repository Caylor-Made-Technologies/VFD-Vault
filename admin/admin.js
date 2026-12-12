// The owner's key page: sign in, see sales, make keys to give away, turn keys off or on, and free up a
// key's phones. Not linked from the app, kept out of search engines and the app's offline files.
// Only an account listed as an owner in the license server can do anything here; the server checks.
import { LICENSE } from '../src/config.js';
import { h, icon, Button, Card, field, input, select, toast, ask, plural, fmtDate, ago } from '../src/ui/dom.js';
import { mountCircuit } from '../src/ui/fx.js';

// Refuse to run inside someone else's page (clickjacking): a framed copy shows nothing.
const framed = (() => { try { return window.top !== window.self; } catch { return true; } })();

const BASE = new URL(LICENSE.api).origin;
// The project's publishable key: public by design (it lets the page reach sign-in; the tables refuse it).
const PUBLISHABLE = 'sb_publishable_dTzT3x3w7Jo2C1ksHCqOjw_7uG8IIGo';
const SLOT = 'vfd-vault-owner';
const view = () => document.getElementById('view');
const money = (cents, cur = 'usd') => (cents / 100).toLocaleString(undefined, { style: 'currency', currency: (cur || 'usd').toUpperCase() });

// ---------- sign-in (kept for this browser tab only) ----------
let session = null;
try { session = JSON.parse(sessionStorage.getItem(SLOT) || 'null'); } catch { session = null; }
const keep = (s) => { session = s; try { if (s) sessionStorage.setItem(SLOT, JSON.stringify(s)); else sessionStorage.removeItem(SLOT); } catch { /* this tab only */ } };

async function auth(path, body) {
  const res = await fetch(`${BASE}/auth/v1/${path}`, { method: 'POST', headers: { apikey: PUBLISHABLE, 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'omit' });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(out.msg || out.error_description || out.message || 'Sign-in failed'), { rejected: true });
  return out;
}
const fromAuth = (r) => ({ access: r.access_token, refresh: r.refresh_token, until: Date.now() + (r.expires_in || 3600) * 1000 - 60e3, email: r.user?.email || '' });

async function token() {
  if (!session) return null;
  if (Date.now() < session.until) return session.access;
  // Only the server saying no ends the sign-in; no connection just fails this try.
  try { keep(fromAuth(await auth('token?grant_type=refresh_token', { refresh_token: session.refresh }))); return session.access; } catch (e) { if (!e.rejected) throw e; keep(null); return null; }
}

/** Ask the owner-only server. Resolves its answer; a lapsed sign-in goes back to the sign-in screen. */
async function api(action, extra = {}) {
  let jwt;
  try { jwt = await token(); } catch { toast('No connection to the key server. Try again.', 'alarm'); throw new Error('offline'); }
  if (!jwt) { signInScreen('Please sign in again.'); throw new Error('signed out'); }
  let res;
  try {
    res = await fetch(`${BASE}/functions/v1/license-admin`, { method: 'POST', headers: { Authorization: `Bearer ${jwt}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...extra }), credentials: 'omit' });
  } catch { toast('No connection to the key server. Try again.', 'alarm'); throw new Error('offline'); }
  const out = await res.json().catch(() => ({ ok: false }));
  if (res.status === 401) { keep(null); signInScreen('Please sign in again.'); throw new Error('signed out'); }
  if (!out.ok) { toast(out.error === 'not an admin' ? 'This account isn’t an owner.' : 'That didn’t work. Try again.', 'alarm'); throw new Error(out.error || 'failed'); }
  return out;
}

function show(...kids) {
  view().replaceChildren(h('div', { class: 'stack' }, ...kids));
  view().querySelector('h1')?.focus({ preventScroll: true });
}

// ---------- screens ----------
function signInScreen(note = '') {
  const email = input({ type: 'email', autocomplete: 'username', max: 320 });
  const pass = input({ type: 'password', autocomplete: 'current-password', max: 200 });
  const msg = h('div', { class: 'form-error', role: 'alert' }, note);
  let making = false;
  const go = Button({ label: 'Sign in', variant: 'primary', block: true });
  go.type = 'submit';
  const toggle = Button({ label: 'First time here? Make the owner account', block: true, onClick: () => {
    making = !making;
    go.lastChild.textContent = making ? 'Make the account' : 'Sign in';
    toggle.lastChild.textContent = making ? 'I already have an account' : 'First time here? Make the owner account';
    pass.autocomplete = making ? 'new-password' : 'current-password';
    msg.textContent = making ? 'Use a long password you don’t use anywhere else. A new account can’t do anything until it is approved as an owner.' : '';
  } });
  const form = h('form', { class: 'stack-tight', novalidate: true }, field('Email', email, { wide: true }), field('Password', pass, { wide: true }), msg, go, toggle);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!email.value.trim() || !pass.value) { msg.textContent = 'Enter your email and password.'; return; }
    go.disabled = true; msg.textContent = '';
    try {
      if (making) {
        if (pass.value.length < 12) { msg.textContent = 'Use at least 12 characters.'; return; }
        const r = await auth('signup', { email: email.value.trim(), password: pass.value });
        if (r.access_token) { keep(fromAuth(r)); return home(); }
        msg.textContent = 'Account made. Check your email for a confirmation link if one comes, then wait for it to be approved as an owner before signing in.';
        return;
      }
      keep(fromAuth(await auth('token?grant_type=password', { email: email.value.trim(), password: pass.value })));
      pass.value = '';
      await home();
    } catch (err) {
      msg.textContent = /invalid/i.test(err.message) ? 'That email and password don’t match.' : /confirm/i.test(err.message) ? 'This account’s email isn’t confirmed yet.' : err.message === 'offline' ? 'No connection. Try again.' : 'Sign-in didn’t work. Try again.';
    } finally { go.disabled = false; }
  });
  show(h('header', { class: 'screen-head' }, h('div', { class: 'head-row' }, h('div', { class: 'head-text' }, h('h1', { tabindex: '-1' }, 'Owner sign-in'), h('p', { class: 'sub' }, 'Make and manage VFD Vault keys.')))),
    wrap(Card({ glow: true }, form), 'admin-signin'));
}

const wrap = (node, cls) => { node.classList.add(cls); return node; };

async function home() {
  let me;
  try { me = await api('whoami'); } catch { return; }
  if (!me.admin) {
    show(h('h1', { tabindex: '-1' }, 'Not an owner yet'),
      h('p', {}, `You’re signed in as ${me.email}, but this account hasn’t been approved as an owner, so it can’t see or make keys.`),
      Button({ label: 'Sign out', block: true, onClick: signOut }));
    return;
  }
  const stats = h('div', { class: 'admin-stats', 'aria-live': 'polite' });
  const list = h('ul', { class: 'admin-keys' });
  const more = Button({ label: 'Show more', block: true });
  const q = input({ type: 'search', placeholder: 'Key, email or note', max: 100 });
  const status = select([['', 'All keys'], ['active', 'On'], ['disabled', 'Turned off'], ['refunded', 'Refunded']], '');
  let offset = 0;

  const loadStats = async () => {
    const { stats: s } = await api('stats');
    stats.replaceChildren(...[[s.total, 'Keys'], [s.sales, 'Sales'], [s.made, 'Made by you'], [s.active, 'On'], [s.off, 'Off or refunded'], [money(s.revenue_cents), 'Sales before fees']]
      .map(([n, label]) => h('div', { class: 'admin-stat' }, h('strong', {}, String(n)), h('span', {}, label))));
  };
  const load = async (reset = true) => {
    if (reset) { offset = 0; list.replaceChildren(); }
    const r = await api('list', { q: q.value, status: status.value, offset, limit: 50 });
    for (const lic of r.licenses) list.append(keyRow(lic, refresh));
    offset += r.licenses.length;
    more.hidden = offset >= r.count;
    if (!r.count) list.append(h('li', { class: 'muted' }, q.value || status.value ? 'No keys match.' : 'No keys yet. Sales and keys you make show here.'));
  };
  const refresh = () => Promise.all([loadStats(), load()]).catch(() => {});
  more.addEventListener('click', () => load(false).catch(() => {}));
  let t = 0;
  q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => load().catch(() => {}), 300); });
  status.addEventListener('change', () => load().catch(() => {}));

  show(
    h('header', { class: 'screen-head' }, h('div', { class: 'head-row' },
      h('div', { class: 'head-text' }, h('h1', { tabindex: '-1' }, 'VFD Vault keys'), h('p', { class: 'sub' }, `Signed in as ${me.email}`)),
      h('div', { class: 'head-actions' }, Button({ label: 'Sign out', size: 'sm', onClick: signOut })))),
    stats,
    h('section', { class: 'sec' }, h('h2', { class: 'sec-title' }, 'Make keys'), makeKeys(refresh)),
    h('section', { class: 'sec' }, h('h2', { class: 'sec-title' }, 'All keys'),
      h('div', { class: 'admin-tools' }, field('Search', q, { wide: true }), field('Show', status)),
      list, more));
  await refresh();
}

function makeKeys(refresh) {
  const count = input({ value: '1', type: 'number', inputmode: 'numeric', max: 2 });
  count.min = '1'; count.max = '50';
  const note = input({ max: 500, placeholder: 'For example: Gift for Mike at the mill' });
  const email = input({ type: 'email', max: 320, placeholder: 'Optional' });
  const phones = input({ value: '3', type: 'number', inputmode: 'numeric', max: 2 });
  phones.min = '1'; phones.max = '50';
  const out = h('div', { class: 'stack-tight', 'aria-live': 'polite' });
  const go = Button({ label: 'Make keys', variant: 'primary', block: true, icon: icon('plus', 18) });
  go.type = 'submit';
  const form = h('form', { class: 'stack-tight', novalidate: true },
    h('div', { class: 'grid' }, field('How many', count), field('Phones per key', phones), field('Note', note, { wide: true, hint: 'Only you see this. Who it’s for and why.' }), field('Their email', email, { wide: true })),
    go, out);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const n = Math.round(+count.value);
    if (!(n >= 1 && n <= 50)) { toast('Make between 1 and 50 keys at a time.', 'warn'); count.focus(); return; }
    go.disabled = true;
    try {
      const r = await api('create', { count: n, note: note.value, email: email.value, max_devices: Math.min(50, Math.max(1, Math.round(+phones.value) || 3)) });
      const keys = r.licenses.map((l) => l.key);
      out.replaceChildren(h('p', {}, `${plural(keys.length, 'new key')}. Copy and send ${keys.length === 1 ? 'it' : 'them'}; each also stays in the list below.`),
        h('ul', { class: 'admin-new-keys' }, ...keys.map((k) => h('li', {}, keyLine(k)))),
        keys.length > 1 ? Button({ label: 'Copy all', block: true, onClick: () => copy(keys.join('\n'), 'Keys') }) : null);
      note.value = ''; email.value = '';
      refresh();
    } catch { /* told already */ } finally { go.disabled = false; }
  });
  return Card({ glow: true }, form);
}

async function copy(text, what = 'Key') {
  try { await navigator.clipboard.writeText(text); toast(`${what} copied`); } catch { toast('Couldn’t copy. Press and hold to select it.', 'warn'); }
}
const keyLine = (key) => h('div', { class: 'key-box' }, h('span', { class: 'key-text' }, key), Button({ label: 'Copy', size: 'sm', onClick: () => copy(key) }));

const STATUS = { active: ['On', 'ok'], disabled: ['Turned off', 'alarm'], refunded: ['Refunded', 'warn'] };
function keyRow(lic, refresh) {
  const [word, tone] = STATUS[lic.status] || [lic.status, 'muted'];
  const phones = lic.activations || [];
  const noteIn = input({ value: lic.note || '', max: 500 });
  const saveNote = Button({ label: 'Save note', size: 'sm', onClick: async () => {
    try { await api('update', { id: lic.id, note: noteIn.value }); toast('Note saved'); } catch { /* told already */ }
  } });
  const flip = lic.status === 'active'
    ? Button({ label: 'Turn off', size: 'sm', variant: 'danger', onClick: async () => {
      if (!(await ask({ title: 'Turn this key off?', body: `Phones using ${lic.key} go back to the free version at their next check (within about a month), and it can’t unlock new phones. Their drives stay. You can turn it back on.`, yes: 'Turn off', danger: true }))) return;
      try { await api('update', { id: lic.id, status: 'disabled' }); toast('Key turned off'); refresh(); } catch { /* told already */ }
    } })
    : Button({ label: 'Turn on', size: 'sm', onClick: async () => {
      if (lic.status === 'refunded' && !(await ask({ title: 'Turn a refunded key back on?', body: 'This purchase was refunded. Turning the key on lets it unlock phones again.', yes: 'Turn on' }))) return;
      try { await api('update', { id: lic.id, status: 'active' }); toast('Key turned on'); refresh(); } catch { /* told already */ }
    } });
  const reset = phones.length ? Button({ label: 'Free all phones', size: 'sm', onClick: async () => {
    if (!(await ask({ title: 'Free every phone on this key?', body: 'Each phone stays unlocked until its next check, then needs the key entered again. Use this when someone changes phones.', yes: 'Free phones' }))) return;
    try { await api('reset_devices', { id: lic.id }); toast('Phones freed'); refresh(); } catch { /* told already */ }
  } }) : null;
  const pills = h('span', { class: 'pills' }, h('span', { class: `pill pill-${tone}` }, word),
    h('span', { class: 'pill pill-muted' }, lic.source === 'sale' ? `Sale ${lic.amount_cents != null ? money(lic.amount_cents, lic.currency) : ''}`.trim() : 'Made by you'));
  return h('li', {}, wrap(Card({}, h('div', { class: 'admin-key', 'data-status': lic.status },
    h('div', { class: 'admin-key-head' }, keyLine(lic.key), pills),
    h('div', { class: 'admin-meta' }, h('span', {}, fmtDate(Date.parse(lic.created_at))), lic.email ? h('span', {}, lic.email) : null, h('span', {}, `${phones.length} of ${lic.max_devices} phones`)),
    phones.length ? h('ul', { class: 'admin-phones', 'aria-label': 'Phones using this key' }, ...phones.map((p) => h('li', {},
      h('span', {}, `${p.label || 'Phone'} · last seen ${ago(Date.parse(p.last_seen)).toLowerCase()}`),
      Button({ label: 'Remove', size: 'sm', ariaLabel: `Remove ${p.label || 'phone'} from this key`, onClick: async () => {
        try { await api('remove_device', { activation_id: p.id }); toast('Phone removed'); refresh(); } catch { /* told already */ }
      } })))) : null,
    h('div', { class: 'admin-tools' }, field('Note', noteIn, { wide: true }), saveNote),
    h('div', { class: 'admin-actions' }, flip, reset))), 'admin-key-card'));
}

async function signOut() {
  const jwt = session?.access;
  keep(null);
  if (jwt) fetch(`${BASE}/auth/v1/logout`, { method: 'POST', headers: { apikey: PUBLISHABLE, Authorization: `Bearer ${jwt}` }, credentials: 'omit' }).catch(() => {});
  signInScreen('Signed out.');
}

if (framed) {
  document.body.replaceChildren(h('p', { class: 'noscript' }, 'This page can’t be shown inside another site.'));
} else {
  mountCircuit();
  if (session) home(); else signInScreen();
}

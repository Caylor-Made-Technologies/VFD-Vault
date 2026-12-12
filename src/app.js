// VFD Vault: starts the app, holds the record, and routes between screens (hash routes, so a QR label
// can open one drive: #/drive/<id>). Screens are built from plain DOM in src/ui/.
import { createStore, askToPersist } from './store.js';
import { loadState, emptyState } from './core/state.js';
import { h, icon, toast, ErrorState, Button, closeSheets, anySheetDirty } from './ui/dom.js';
import { disposeHero } from './ui/hero.js';
import { mountCircuit, mountRipple, refreshCircuit, burst, powerGauge } from './ui/fx.js';

import { VERSION, TERMS_DATE } from './version.js';
import { license } from './license.js';
import { LICENSE } from './config.js';

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
export { VERSION };

const store = createStore();
const app = {
  state: emptyState(),
  store,
  readOnly: false, // true when the saved data came from a newer app version: never save over it
  agreedThisVisit: false, // agreed, but the agreement couldn't be saved (newer data or no storage)
  gateHash: '#/', // the screen asked for when the agreement screen was shown
  saveFailed: false, // the last save didn't reach storage
  /** Replace one drive (or add it) and save. */
  async putDrive(drive) {
    const i = app.state.drives.findIndex((d) => d.id === drive.id);
    const drives = i < 0 ? [...app.state.drives, drive] : app.state.drives.map((d, j) => (j === i ? drive : d));
    return app.commit({ ...app.state, drives });
  },
  async removeDrive(id) {
    const d = app.state.drives.find((x) => x.id === id);
    const ok = await app.commit({ ...app.state, drives: app.state.drives.filter((x) => x.id !== id) });
    if (ok && d) for (const p of d.photos) await store.deletePhoto(p);
    return ok;
  },
  async commit(next) {
    if (app.readOnly) { toast('Not saved: this phone has data from a newer version of VFD Vault.', 'alarm'); return false; }
    const prev = app.state;
    app.state = next;
    const ok = await store.save(next);
    // A save that failed is taken back, so the app never shows (or later saves) something that isn't stored.
    // The sheet or screen that asked keeps what was typed, so trying again is one tap.
    if (!ok) app.state = prev;
    // A failed save stays on screen as a banner until a later save works, so it can't be missed.
    const wasFailed = app.saveFailed;
    app.saveFailed = !ok;
    if (!ok) { banner(); toast("Couldn't save on this phone, so nothing changed. What you typed is still here: free up space, then try again.", 'alarm'); }
    else if (store.mode !== 'idb' || wasFailed) banner();
    if (ok && !prev.drives.length && next.drives.length) askToPersist();
    applyTheme();
    return ok;
  },
  go(hash) { if (location.hash === hash) render(); else location.hash = hash; },
  get name() { return app.state.settings.name; },
  /** Set while a screen holds unsaved edits: () => boolean (true = OK to leave). */
  leaveGuard: null,
  /** A newer version of the app has taken over: load it at the next screen change. */
  updateReady: false,
  reload() { location.reload(); },
};

const darkQuery = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
darkQuery?.addEventListener?.('change', () => applyTheme());
function applyTheme() {
  const pick = app.state.settings.theme;
  const t = pick === 'system' ? (darkQuery && !darkQuery.matches ? 'light' : 'dark') : pick;
  if (document.documentElement.dataset.theme === t) return;
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', t === 'light' ? '#f4f6fa' : '#0b0f14');
  refreshCircuit(); // the glow on the background board takes the new theme's color
}

function banner() {
  const el = document.getElementById('banner');
  el.replaceChildren();
  const say = (text) => el.append(h('div', { class: 'banner', role: 'alert' }, icon('alert', 18), h('span', {}, text)));
  if (app.saveFailed && !app.readOnly) say("Your last change couldn't be saved on this phone. Free up space or leave private browsing, then try again. Download a backup from More if you can.");
  if (app.readOnly) say('This phone has VFD Vault data from a newer version of the app. Reload or update the app before making changes; nothing will be saved until then.');
  else if (store.mode === 'local') say("This browser blocked the app's main storage, so drives are kept in simpler storage and photos only until you close the app. Install the app or leave private browsing for full storage.");
  else if (store.mode === 'memory') say("This browser isn't letting VFD Vault save. Changes last only until you close the app. Turn off private browsing, or download a backup before you leave.");
}

// ---------- routes ----------
const ROUTES = [
  [/^#?\/?$/, () => import('./ui/list.js').then((m) => m.listView(app)), 'drives'],
  // Past the free limit, Add drive shows the way to unlock instead of the form (nothing saved is ever locked).
  [/^#\/new$/, () => (license.canAdd(app.state.drives) ? import('./ui/form.js').then((m) => m.formView(app, null)) : import('./ui/unlock.js').then((m) => m.unlockView(app, { reason: 'limit' }))), 'new'],
  [/^#\/drive\/([a-z0-9]+)$/, (id) => withDrive(id, (d) => import('./ui/drive.js').then((m) => m.driveView(app, d))), 'drives'],
  [/^#\/drive\/([a-z0-9]+)\/edit$/, (id) => withDrive(id, (d) => import('./ui/form.js').then((m) => m.formView(app, d))), 'drives'],
  [/^#\/drive\/([a-z0-9]+)\/settings$/, (id) => withDrive(id, (d) => import('./ui/editor.js').then((m) => m.editorView(app, d))), 'drives'],
  [/^#\/drive\/([a-z0-9]+)\/check$/, (id) => withDrive(id, (d) => import('./ui/check.js').then((m) => m.checkView(app, d))), 'drives'],
  [/^#\/drive\/([a-z0-9]+)\/history$/, (id) => withDrive(id, (d) => import('./ui/history.js').then((m) => m.historyView(app, d))), 'drives'],
  [/^#\/drive\/([a-z0-9]+)\/print$/, (id) => withDrive(id, (d) => import('./ui/print.js').then((m) => m.printView(app, [d]))), 'drives'],
  [/^#\/print$/, () => import('./ui/print.js').then((m) => m.printView(app, null)), 'drives'],
  [/^#\/unlock(?:\?.*)?$/, () => import('./ui/unlock.js').then((m) => m.unlockView(app)), 'more'],
  [/^#\/more$/, () => import('./ui/more.js').then((m) => m.moreView(app)), 'more'],
  [/^#\/(privacy|terms|about|licenses)$/, (page) => import('./ui/pages.js').then((m) => m.pageView(app, page)), 'more'],
];

function withDrive(id, fn) {
  const d = app.state.drives.find((x) => x.id === id);
  if (d) return fn(d);
  return Promise.resolve({
    title: 'Drive not found',
    node: h('div', { class: 'stack' }, h('h1', { class: 'sr-only', tabindex: '-1' }, 'Drive not found'), ErrorState({
      title: "This drive isn't saved on this phone",
      body: "QR labels open the drive saved on the phone that printed them. On iPhone, the VFD Vault app on your home screen keeps its own storage, separate from Safari: open the app and search the tag. To move drives to another phone, download a backup and restore it there.",
      action: { label: 'Go to all drives', href: '#/' },
    })),
  });
}

const TABS = [['drives', 'Drives', '#/', 'bolt'], ['new', 'Add drive', '#/new', 'plus'], ['more', 'More', '#/more', 'gear']];
function renderTabs(active) {
  const nav = document.getElementById('tabs');
  // Kept in place between screens, so the light under the current tab can slide across.
  if (nav.children.length !== TABS.length) nav.replaceChildren(...TABS.map(([, label, href, ico]) => h('a', { href }, icon(ico, 22), h('span', {}, label))));
  TABS.forEach(([key], i) => { const a = nav.children[i]; if (key === active) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
}

// A screen whose code is still loading shows a light running along the top bar (only if it takes a moment).
let loadingTimer = 0;
function loading(on) {
  clearTimeout(loadingTimer);
  if (on) loadingTimer = setTimeout(() => document.documentElement.classList.add('loading'), 140);
  else document.documentElement.classList.remove('loading');
}
/** Each block of a new screen rises in, one after another (none of it under Reduce Motion). */
function enter(node) {
  node.classList?.add('enter');
  // Only on arrival: a list redrawn later (a search, a filter) shows at once.
  setTimeout(() => node.classList?.remove('enter'), 900);
  return node;
}

let seq = 0;
let lastHash = location.hash;
async function render() {
  const my = ++seq;
  loading(false); // a screen still loading from before this one never leaves its bar running
  const hash = location.hash || '#/';
  const view = document.getElementById('view');
  const [, load, tab] = ROUTES.find(([re]) => re.test(hash)) || [];
  disposeHero();
  // A new version arrived while the app was open: switch now, between screens, where nothing typed can be
  // lost (any unsaved edits were already confirmed by the leave guard). Never in memory-only mode, where a
  // reload would lose the drives.
  if (app.updateReady && booted && store.mode !== 'memory') { app.updateReady = false; app.reload(); return; }
  app.leaveGuard = null;
  app.isDirty = null;
  if (!load) { location.replace('#/'); return; }
  // Before first use (and again when the terms change), show the terms and ask to agree. The policy pages
  // stay open so they can be read first; a scanned QR link opens its drive right after.
  if (!agreed() && !/^#\/(privacy|terms|about|licenses)$/.test(hash)) {
    document.getElementById('tabs').replaceChildren();
    view.replaceChildren(enter(agreeScreen()));
    document.title = 'Welcome · VFD Vault';
    window.scrollTo(0, 0);
    if (booted) view.querySelector('h1').focus({ preventScroll: true });
    app.gateHash = hash;
    lastHash = hash;
    return;
  }
  if (agreed()) renderTabs(tab); else document.getElementById('tabs').replaceChildren();
  try {
    const args = hash.match(ROUTES.find(([re]) => re.test(hash))[0]).slice(1);
    loading(true);
    const screen = await load(...args).finally(() => { if (my === seq) loading(false); });
    if (my !== seq) return;
    view.replaceChildren(enter(screen.node));
    document.title = screen.title ? `${screen.title} · VFD Vault` : 'VFD Vault';
    app.leaveGuard = screen.leaveGuard || null;
    app.isDirty = screen.isDirty || null;
    window.scrollTo(0, 0);
    // Move focus to the new screen's heading so screen readers announce it (not on first load).
    if (booted) (view.querySelector('h1') || view).focus({ preventScroll: true });
    // After a save in a sheet, bring the section that changed into view and focus its heading.
    const target = app.focusSection && document.getElementById('sec-' + app.focusSection);
    app.focusSection = null;
    if (target) { target.scrollIntoView?.({ block: 'start' }); target.querySelector('h2')?.focus({ preventScroll: true }); }
    screen.after?.();
  } catch (e) {
    if (my !== seq) return;
    // A page left open across an update can load a new screen that needs newer shared code than the page
    // has in memory. Reloading once picks up the matching set. Never in memory-only mode, where a reload
    // would lose the drives.
    if (staleCode(e) && store.mode !== 'memory' && reloadOnce()) return;
    showCrash(e);
  }
  lastHash = hash;
}

function staleCode(e) {
  return /dynamically imported module|does not provide an export|importing a module script failed|error loading dynamically/i.test(String(e?.message || ''));
}
function reloadOnce() {
  try {
    const last = +sessionStorage.getItem('vfd-vault-reload') || 0;
    if (Date.now() - last < 5 * 60e3) return false;
    sessionStorage.setItem('vfd-vault-reload', String(Date.now()));
  } catch { return false; }
  app.reload();
  return true;
}

// Unsaved changes: ask before leaving the settings editor or a form.
window.addEventListener('hashchange', async () => {
  // A sheet left open (the phone's back gesture mid-edit) closes with the screen; one holding typing
  // asks first, and the screen stays put.
  if (location.hash !== lastHash && !closeSheets()) { history.replaceState(null, '', lastHash || '#/'); return; }
  if (app.leaveGuard && location.hash !== lastHash) {
    const target = location.hash;
    history.replaceState(null, '', lastHash || '#/');
    const ok = await app.leaveGuard();
    if (!ok) return;
    app.leaveGuard = null;
    location.hash = target;
    return;
  }
  render();
});
// Closing the tab: warn only when something is actually typed and unsaved (a screen's isDirty, or a sheet's).
window.addEventListener('beforeunload', (e) => {
  if ((app.isDirty?.() ?? !!app.leaveGuard) || anySheetDirty()) { e.preventDefault(); e.returnValue = ''; }
});

// ---------- errors: show a way back, never a blank screen ----------
function showCrash(err) {
  console.error(err); // kept for the browser console when debugging
  const view = document.getElementById('view');
  view.replaceChildren(ErrorState({
    title: 'Something went wrong on this screen',
    body: 'Your saved drives are safe on this phone. Go back to the drive list, or reload the app.',
    action: { label: 'Go to all drives', onClick: () => { location.hash = '#/'; render(); } },
    secondary: { label: 'Reload', onClick: () => location.reload() },
  }));
}
window.addEventListener('error', (e) => { if (e.error && booted) toast('Something went wrong. Your saved drives are safe.', 'alarm'); });
window.addEventListener('unhandledrejection', () => { if (booted) toast('Something went wrong. Your saved drives are safe.', 'alarm'); });

const agreed = () => app.agreedThisVisit || app.state.settings.agreedTo === TERMS_DATE;
function agreeScreen() {
  const go = Button({ label: 'Agree and get started', variant: 'primary', block: true, onClick: async () => {
    go.disabled = true;
    const r = go.getBoundingClientRect?.();
    if (r) burst(r.left + r.width / 2, r.top + r.height / 2, 8);
    // If the agreement can't be saved (newer data on this phone, or no storage), it holds for this visit.
    // Saved quietly: with no storage (private browsing) the first tap shouldn't raise a save alarm.
    const next = { ...app.state, settings: { ...app.state.settings, agreedTo: TERMS_DATE } };
    const saved = !app.readOnly && await store.save(next).catch(() => false);
    if (saved) app.state = next;
    else app.agreedThisVisit = true;
    await render();
  } });
  go.id = 'agree';
  go.classList.add('btn-cta');
  return h('div', { class: 'stack agree' },
    h('div', { class: 'welcome-art' }, powerGauge()),
    h('p', { class: 'eyebrow' }, 'Every brand. Offline.'),
    h('h1', { tabindex: '-1', class: 'hero-title' }, 'Welcome to VFD Vault'),
    h('p', {}, `Keep every drive’s settings, wiring and faults on your phone, ready at the panel. It’s free for up to ${WORDS[LICENSE.freeDrives] || LICENSE.freeDrives} drives, works offline, and your records stay on your phone unless you back them up, export, share, print or copy them.`),
    h('p', { class: 'notice' }, 'VFD Vault is a record-keeping aid. Always check a setting against the drive and its manual before you use it, and follow lockout/tagout.'),
    h('p', {}, 'By tapping Agree and get started, you agree to the ', h('a', { href: '#/terms' }, 'Terms of use'), ', which include a disclaimer of warranties and a $100 limit on liability. See how the ', h('a', { href: '#/privacy' }, 'Privacy policy'), ' handles your data.'),
    go);
}

// ---------- start ----------
let booted = false;
async function boot() {
  const { raw } = await store.loadRaw();
  const r = loadState(raw);
  app.state = r.state;
  app.readOnly = !!r.tooNew;
  await license.start().catch(() => {});
  // A quiet check that unlocks or locks this phone redraws the list or More, which show it. The unlock
  // screen updates itself, and no screen being typed in is ever redrawn.
  license.onChange((source) => {
    if (!booted || source !== 'check' || !/^(#\/?)?$|^#\/(more|new)$|^#\/unlock(\?.*)?$/.test(location.hash)) return;
    const typing = document.activeElement?.matches?.('input, textarea, select, [contenteditable="true"]');
    if (!typing && !app.isDirty?.()) render();
  });
  // Back from the checkout with the id in the address but not on the unlock screen: go there to finish.
  if (/[?&]checkout_id=/.test(location.search) && !/^#\/unlock/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search + '#/unlock');
  applyTheme();
  mountCircuit();
  mountRipple();
  banner();
  await render();
  booted = true;
  if (r.dropped) toast(`${r.dropped} saved drive record${r.dropped === 1 ? " couldn't" : "s couldn't"} be read. ${r.dropped === 1 ? "It's" : "They're"} kept as found and go into your backups (see More).`, 'warn');
  if ('serviceWorker' in navigator && location.protocol === 'https:') watchForUpdates(navigator.serviceWorker);
}

// Offline files and updates. An app kept on a home screen can stay open for weeks, so look for a new
// version each time it comes back to the screen; when one takes over, it loads at the next screen change.
function watchForUpdates(sw) {
  const hadController = !!sw.controller; // first install also fires controllerchange: that is not an update
  sw.addEventListener('controllerchange', () => { if (hadController) app.updateReady = true; });
  sw.register('sw.js').then((reg) => {
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  }).catch(() => {});
}
boot().catch(showCrash);

// For tests: the running app (read-only use).
window.__vfd = { app, render, VERSION, Button, license };

// Runs the real app in jsdom with a fake IndexedDB, so the screens can be driven and checked without a
// browser. Each test file gets its own process (node --test), so the globals set here don't leak.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { JSDOM, VirtualConsole } from 'jsdom';
import 'fake-indexeddb/auto';

const root = fileURLToPath(new URL('../../', import.meta.url));
export const read = (p) => readFileSync(root + p, 'utf8');

/** Start the app. Returns helpers. `errors` collects anything the page logs as an error. */
export async function startApp({ url = 'https://vfd.test/?3d=0#/', seed, agree = true } = {}) {
  const errors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => errors.push('jsdom: ' + (e.message || e)));
  vc.on('error', (...a) => errors.push('console.error: ' + a.join(' ')));
  const dom = new JSDOM(read('index.html'), { url, pretendToBeVisual: true, runScripts: 'outside-only', virtualConsole: vc });
  const w = dom.window;
  w.scrollTo = () => {};
  w.HTMLCanvasElement.prototype.getContext = () => null; // no WebGL here, like an old phone
  const downloads = [];
  let n = 0;
  const blobs = new Map();
  w.URL.createObjectURL = (blob) => { const u = 'blob:https://vfd.test/' + (++n); blobs.set(u, blob); return u; };
  w.URL.revokeObjectURL = () => {};
  // A click on a download link is a download: keep the file so tests can read it.
  w.HTMLAnchorElement.prototype.click = function () { if (this.hasAttribute('download')) downloads.push(Object.assign(blobs.get(this.href), { filename: this.download })); };

  // Blob stays Node's own: it survives IndexedDB's structured clone the way a browser Blob does.
  for (const k of ['window', 'document', 'location', 'history', 'Node', 'HTMLElement', 'Element', 'Event', 'KeyboardEvent', 'CustomEvent',
    'File', 'FileReader', 'URL', 'URLSearchParams', 'DOMParser', 'requestAnimationFrame', 'cancelAnimationFrame', 'getComputedStyle', 'HashChangeEvent', 'customElements']) {
    Object.defineProperty(globalThis, k, { value: w[k], configurable: true, writable: true });
  }
  Object.defineProperty(globalThis, 'navigator', { value: w.navigator, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'localStorage', { value: w.localStorage, configurable: true, writable: true });
  globalThis.indexedDB = globalThis.indexedDB; // from fake-indexeddb/auto

  if (seed) await seed(w);
  await import('../../src/app.js');
  const vfd = await waitFor(() => w.__vfd);
  await waitFor(() => !document.querySelector('#view .boot'));
  await settle();
  // First open asks to agree to the terms. Most tests are about what comes after, so agree for them.
  if (agree && document.getElementById('agree')) {
    document.getElementById('agree').click();
    await waitFor(() => !document.getElementById('agree'));
    await settle();
  }

  return {
    dom, w, errors, downloads, vfd, app: vfd.app,
    $: (s) => document.querySelector(s),
    $$: (s) => [...document.querySelectorAll(s)],
    async go(hash) {
      const before = document.querySelector('#view').firstElementChild;
      if (w.location.hash === hash) vfd.render(); else w.location.hash = hash;
      await waitFor(() => document.querySelector('#view').firstElementChild !== before);
      await settle();
    },
    byText(sel, text) {
      const hit = [...document.querySelectorAll(sel)].find((e) => e.textContent.trim().includes(text));
      if (!hit) throw new Error(`No ${sel} with text "${text}"`);
      return hit;
    },
    type(el, value) {
      el.value = value;
      el.dispatchEvent(new w.Event('input', { bubbles: true }));
      el.dispatchEvent(new w.Event('change', { bubbles: true }));
    },
    /** Answer the open yes/no sheet. */
    async answer(yes) {
      const sheet = await waitFor(() => document.querySelector(".sheet[role=dialog][data-shown='true']"));
      const [ok, no] = sheet.querySelectorAll('.sheet-actions .btn');
      (yes ? ok : no).click();
      await settle();
    },
    async axe() {
      if (!w.axe) w.eval(read('node_modules/axe-core/axe.min.js'));
      // color-contrast needs real layout, which jsdom doesn't do; contrast is checked on the tokens instead.
      const r = await w.axe.run(document, { rules: { 'color-contrast': { enabled: false } } });
      return Array.from(r.violations, (v) => `${v.id}: ${v.help} (${v.nodes.map((x) => x.target.join(' ')).join(', ')})`);
    },
  };
}

export async function waitFor(fn, ms = 3000) {
  const end = Date.now() + ms;
  for (;;) {
    let v;
    try { v = fn(); } catch { v = undefined; }
    if (v) return v;
    if (Date.now() > end) throw new Error('waitFor timed out: ' + fn.toString().slice(0, 120));
    await new Promise((r) => setTimeout(r, 10));
  }
}
export const settle = (ms = 30) => new Promise((r) => setTimeout(r, ms));

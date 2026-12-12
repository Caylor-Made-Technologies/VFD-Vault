// Checks on the shipped files themselves: the offline cache lists every file the app loads, the page
// keeps its strict CSP, text colors pass WCAG AA in both themes, and nothing published names the tools
// used to build it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (p) => readFileSync(join(root, p), 'utf8');
const walk = (dir) => readdirSync(join(root, dir)).flatMap((f) => {
  const p = join(dir, f);
  return statSync(join(root, p)).isDirectory() ? walk(p) : [p];
});

const sw = read('sw.js');
const FILES = JSON.parse(sw.match(/const FILES = (\[[\s\S]*?\]);/)[1].replace(/'/g, '"').replace(/,\s*\]/, ']'));

test('the offline cache lists files that exist, and every module and style the app loads', () => {
  for (const f of FILES) if (f !== './') assert.ok(existsSync(join(root, f)), `sw.js lists missing file ${f}`);
  const modules = [...walk('src'), 'caylor-ui/vanilla/ui.js', 'caylor-ui/three/support.js', 'vendor/qrcode.mjs'].map((p) => p.split('\\').join('/'));
  for (const m of modules) assert.ok(FILES.includes(m), `sw.js should precache ${m}`);
  for (const m of read('index.html').matchAll(/(?:href|src)="([^"#]+)"/g)) {
    if (m[1].startsWith('http')) continue;
    assert.ok(FILES.includes(m[1]), `sw.js should precache ${m[1]} (used by index.html)`);
  }
  const manifest = JSON.parse(read('manifest.webmanifest'));
  for (const icon of manifest.icons) assert.ok(FILES.includes(icon.src), `sw.js should precache ${icon.src}`);
});

test('the offline cache version matches the app version', () => {
  const app = read('src/version.js').match(/VERSION = '([^']+)'/)[1];
  assert.equal(sw.match(/const VERSION = '([^']+)'/)[1], app);
});

test('every relative import points at a real file', () => {
  for (const f of [...walk('src'), 'caylor-ui/vanilla/ui.js', 'caylor-ui/three/support.js']) {
    for (const m of read(f).matchAll(/(?:from |import\()'(\.[^']+)'/g)) {
      const target = join(root, f, '..', m[1]);
      assert.ok(existsSync(target), `${f} imports missing ${m[1]}`);
    }
  }
});

test('the page keeps a strict CSP and never builds markup from strings', () => {
  const html = read('index.html');
  const csp = html.match(/Content-Security-Policy" content="([^"]+)"/)[1];
  assert.match(csp, /script-src 'self'(;|$)/);
  assert.match(csp, /style-src 'self'(;|$)/);
  // The app talks to its own files and, for the paid unlock, its license server: nothing else.
  const api = new URL(read('src/config.js').match(/api: '([^']+)'/)[1]);
  assert.equal(csp.match(/connect-src ([^;]+)/)[1], `'self' ${api.origin}`);
  assert.doesNotMatch(csp, /unsafe-inline|unsafe-eval|\*/);
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/, 'no inline scripts');
  assert.doesNotMatch(html, /<style|\sstyle=/, 'no inline styles');
  assert.doesNotMatch(html, /\son[a-z]+=/, 'no inline event handlers');
  for (const f of walk('src')) {
    const code = read(f);
    assert.doesNotMatch(code, /\.innerHTML\s*=|insertAdjacentHTML|outerHTML\s*=|\beval\(|new Function\(/, `${f} must not build markup or code from strings`);
    // The one exception is the paid-unlock settings: the license server and the store's checkout link.
    const rest = f.split('\\').join('/') === 'src/config.js' ? code.replace(/'https:\/\/(jtpkrjwyuxuiebocknpt\.supabase\.co|buy\.polar\.sh)\/[^']*'/g, "''") : code;
    assert.doesNotMatch(rest, /https?:\/\/(?!www\.w3\.org)/, `${f} must not reach outside sites`);
  }
});

test('buying can’t open before the server’s public key is built in', async () => {
  const { LICENSE } = await import('../../src/config.js');
  // A checkout link with no public key would let a copied token unlock any phone, so the two go together.
  if (LICENSE.checkout) assert.ok(LICENSE.publicKey && LICENSE.publicKey.kty === 'EC', 'set LICENSE.publicKey before LICENSE.checkout');
  assert.match(LICENSE.api, /^https:\/\/[a-z0-9]+\.supabase\.co\/functions\/v1\/license$/);
});

test('nothing published names the tools used to build it', () => {
  const published = walk('.').filter((p) => !/^(node_modules|\.git|tests|scripts|src3d)([\\/]|$)/.test(p) && !['CLAUDE.md', '_config.yml', 'package-lock.json'].includes(p) && !/\.(png|ico|woff2)$/.test(p));
  for (const f of published) assert.doesNotMatch(read(f), /claude|anthropic/i, `${f} mentions a build tool`);
});

// ---------- WCAG contrast ----------
function lum(hex) {
  const n = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
/** Blend an rgba soft color over a background, as the browser paints it. */
function over(rgba, bg) {
  const m = rgba.match(/rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)/);
  const base = bg.replace('#', '');
  const out = [1, 2, 3].map((i, k) => Math.round(+m[i] * +m[4] + parseInt(base.slice(k * 2, k * 2 + 2), 16) * (1 - +m[4])));
  return '#' + out.map((v) => v.toString(16).padStart(2, '0')).join('');
}
function tokens(theme) {
  const css = read('caylor-ui/tokens.css') + read('app.css');
  const pick = (block) => Object.fromEntries([...block.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
  const app = [...read('app.css').matchAll(/^:root \{([\s\S]*?)\n\}/gm)].reduce((o, m) => ({ ...o, ...pick(m[1]) }), {});
  const dark = { ...pick(css.match(/:root, \.theme-dark \{([\s\S]*?)\n\}/)[1]), ...app };
  for (const [k, v] of Object.entries(dark)) { const ref = /^var\(--([a-z0-9-]+)\)$/.exec(v); if (ref) dark[k] = dark[ref[1]]; }
  if (theme === 'dark') return dark;
  const light = [...css.matchAll(/:root\[data-theme='light'\][^{]*\{([\s\S]*?)\}/g)].reduce((o, m) => ({ ...o, ...pick(m[1]) }), {});
  return { ...dark, ...light };
}

for (const theme of ['dark', 'light']) {
  test(`text colors pass WCAG AA (4.5:1) in the ${theme} theme`, () => {
    const t = tokens(theme);
    const backs = ['bg', 'surface', 'surface-raised', 'surface-sunk'];
    const fails = [];
    const check = (fg, bg, label) => { const r = ratio(fg, bg); if (r < 4.5) fails.push(`${label}: ${r.toFixed(2)}`); };
    for (const fg of ['text-heading', 'text-body', 'text-muted', 'accent-text', 'ok', 'warn', 'alarm']) {
      for (const bg of backs) check(t[fg], t[bg], `${fg} on ${bg}`);
    }
    // Pills and notices: status text on its own soft tint, over the card surface.
    for (const s of ['ok', 'warn', 'alarm']) check(t[s], over(t[`${s}-soft`], t.surface), `${s} pill`);
    check(t['accent-text'], over(t['accent-soft'], t.surface), 'accent pill');
    check(t['text-heading'], over(t['warn-soft'], t.bg), 'banner text');
    check(t['on-accent'], t['accent-strong'], 'primary button');
    check(t['on-alarm'], t['alarm-fill'], 'delete button and alarm toast');
    assert.deepEqual(fails, []);
  });
}

test('the print sheet is dark on white with readable small text', () => {
  const t = tokens('dark');
  const full = (c) => (c.length === 4 ? '#' + c.slice(1).split('').map((x) => x + x).join('') : c);
  assert.equal(full(t.paper), '#ffffff');
  for (const k of ['paper-ink', 'paper-ink-strong', 'paper-ink-2', 'paper-ink-3']) {
    assert.ok(ratio(full(t[k]), full(t.paper)) >= 7, `${k} on paper`);
  }
  assert.ok(ratio(full(t['paper-ink']), full(t['paper-head'])) >= 7, 'table heading on its tint');
});

test('relative paths only in the manifest, so the app works from any folder', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.equal(m.start_url, './');
  for (const i of m.icons) assert.ok(!i.src.startsWith('/') && existsSync(join(root, i.src)));
});

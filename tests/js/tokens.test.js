// The design rules, enforced: colors come from named tokens, and every token a stylesheet uses exists.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const rules = (css) => [...strip(css).matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1].trim().split('\n').pop().trim(), body: m[2] }));
const isTokenBlock = (r) => /^:root(\[data-theme='light'\])?$/.test(r.sel) && r.body.split(';').every((d) => !d.trim() || d.trim().startsWith('--'));

test('app.css writes raw colors only in its token blocks', () => {
  const raw = [];
  for (const r of rules(read('app.css'))) {
    if (isTokenBlock(r)) continue;
    const hits = r.body.match(/#[0-9a-fA-F]{3,8}\b|rgba?\((?!var\()[^)]*\)|hsla?\(/g);
    if (hits) raw.push(`${r.sel}: ${hits.join(' ')}`);
  }
  assert.deepEqual(raw, []);
});

test('every custom property used is defined (a typo would silently draw nothing)', () => {
  const css = read('caylor-ui/tokens.css') + read('caylor-ui/base.css') + read('app.css');
  const defined = new Set([...strip(css).matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]));
  // set at run time by the app's scripts
  const js = ['src/ui/dom.js', 'src/ui/list.js', 'src/ui/drive.js', 'src/ui/print.js'].map(read).join('\n');
  for (const m of js.matchAll(/setProperty\(\s*'(--[a-z0-9-]+)'/g)) defined.add(m[1]);
  const used = new Set([...strip(css).matchAll(/var\((--[a-z0-9-]+)/g)].map((m) => m[1]));
  const missing = [...used].filter((v) => !defined.has(v));
  assert.deepEqual(missing, []);
});

test('the drawing and the 3D scene use the same part colors', () => {
  const css = read('app.css');
  const tok = (k) => css.match(new RegExp(`${k}:\\s*(#[0-9a-f]{6})`))[1];
  const scene = read('src3d/drive-scene.js');
  // motor paint, terminal box, gland: same hex in both, so the 3D fade-in doesn't change colors
  for (const [k, hex] of [['--art-motor', '2f6fbf'], ['--art-tbox', '2a5d9f'], ['--art-gland', '6b7685']]) {
    assert.equal(tok(k), '#' + hex, k);
    assert.match(scene, new RegExp('0x' + hex), `${k} in the 3D scene`);
  }
});

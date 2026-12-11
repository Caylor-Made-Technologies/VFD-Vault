// The light pulses on the circuit board, on a browser that gives a 2D canvas (a stand-in that records
// what is drawn). Checks that they run while the app is in use and stop to save battery after.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, waitFor, settle } from './harness.js';

let drawn = 0, cleared = 0;
const blends = new Set();
const fake2d = () => new Proxy({}, {
  get: (_, k) => {
    if (k === 'drawImage') return () => { drawn++; };
    if (k === 'clearRect') return () => { cleared++; };
    if (String(k).startsWith('create')) return () => ({ addColorStop() {} });
    return () => {};
  },
  set: (_, k, v) => { if (k === 'globalCompositeOperation') blends.add(v); return true; },
});

const t = await startApp({
  seed: (w) => {
    const none = w.HTMLCanvasElement.prototype.getContext;
    w.HTMLCanvasElement.prototype.getContext = function (kind) { return kind === '2d' ? fake2d() : none.call(this, kind); };
    w.innerWidth = 390; w.innerHeight = 844;
  },
});
const { $, w, errors } = t;
const fx = await import('../../src/ui/fx.js');

test('a canvas of light pulses sits over the board, sized for the screen', () => {
  const c = $('.fx canvas.fx-pulses');
  assert.ok(c, 'canvas mounted');
  assert.equal(c.style.width, '390px');
  assert.ok(c.width >= 390);
});

test('pulses are drawn while the app is in use, and a burst adds more', async () => {
  w.dispatchEvent(new w.Event('pointerdown'));
  fx.burst(100, 100, 6);
  await waitFor(() => drawn > 20, 4000);
  assert.ok($('.fx').classList.contains('fx-live'));
  assert.ok(blends.has('lighter'), 'glow adds up on the dark theme');
});

test('the light theme paints the pulses without the additive glow', async () => {
  document.documentElement.style.setProperty('--fx-blend', 'source-over');
  fx.refreshCircuit();
  blends.clear();
  fx.burst(50, 50, 3);
  await waitFor(() => blends.has('source-over') && !blends.has('lighter') || blends.size > 1, 3000);
  assert.ok(!blends.has('lighter'));
  document.documentElement.style.removeProperty('--fx-blend');
  fx.refreshCircuit();
});

test('a hidden tab draws nothing, and coming back starts again', async () => {
  Object.defineProperty(document, 'hidden', { value: true, configurable: true });
  await settle(120);
  const n = drawn;
  await settle(200);
  assert.equal(drawn, n, 'no frames while hidden');
  Object.defineProperty(document, 'hidden', { value: false, configurable: true });
  document.dispatchEvent(new w.Event('visibilitychange'));
  await waitFor(() => drawn > n, 3000);
});

test('a big change in width redraws the board for the new size', async () => {
  const before = $('.fx-board');
  w.innerWidth = 820;
  w.dispatchEvent(new w.Event('resize'));
  await waitFor(() => $('.fx-board') !== before, 3000);
  assert.equal($('.fx-board').getAttribute('width'), '820');
  assert.equal($$fx().length, 1);
  assert.deepEqual(errors, []);
});

function $$fx() { return [...document.querySelectorAll('.fx')]; }

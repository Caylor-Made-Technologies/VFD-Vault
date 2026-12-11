// The new look: the circuit board behind the app, the power-up gauge, number tiles, row lights and the
// check bar. All decoration, so the checks here are that it stays out of the way: hidden from screen
// readers, mounted once, safe with no canvas, and never the only place a fact is shown.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, waitFor, settle } from './harness.js';

const t = await startApp({ agree: false });
const { $, $$, go, byText, axe, app, errors } = t;
const fx = await import('../../src/ui/fx.js');

test('the welcome screen has the power-up gauge, hidden from screen readers', async () => {
  const gauge = $('.agree .gauge');
  assert.ok(gauge, 'gauge shown');
  assert.equal(gauge.getAttribute('aria-hidden'), 'true');
  assert.ok($('#agree').classList.contains('btn-cta'));
  // it runs up to 60 Hz, then shows RUN
  await waitFor(() => gauge.classList.contains('at-speed'), 5000);
  assert.equal(gauge.querySelector('.gauge-value').textContent, '60.0');
  assert.deepEqual(await axe(), []);
});

test('the circuit board sits behind the app once, hidden, and needs no canvas', async () => {
  const boards = $$('.fx');
  assert.equal(boards.length, 1);
  assert.equal(boards[0].getAttribute('aria-hidden'), 'true');
  assert.ok(boards[0].querySelector('svg.fx-board path'), 'traces drawn');
  assert.equal(boards[0].querySelector('canvas'), null, 'no canvas where the browser gives no 2D context');
  assert.equal(fx.mountCircuit(), boards[0], 'mounting again returns the same board');
  assert.equal($$('.fx').length, 1);
  fx.refreshCircuit(); // a theme change with no canvas does nothing
});

test('the board is the same every visit and stays on the screen', () => {
  const a = fx.layoutBoard(390, 844, 7), b = fx.layoutBoard(390, 844, 7);
  assert.deepEqual(a, b);
  assert.ok(a.traces.length >= 10);
  // traces start at the screen's edge or a chip's; every bend and end after that is on the screen
  for (const tr of a.traces) for (const [x, y] of tr.slice(1)) assert.ok(x >= 8 && x <= 382 && y >= 8 && y <= 836, `point ${x},${y} on screen`);
  assert.notDeepEqual(fx.layoutBoard(390, 844, 8), a, 'another seed, another board');
});

test('agreeing goes on, and the new screen rises in', async () => {
  $('#agree').click();
  await waitFor(() => !$('#agree'));
  await settle();
  assert.ok($('#view > .enter'), 'screen marked to rise in');
  assert.ok($('.hero-intro .gauge'), 'the empty home has the gauge too');
  assert.ok($('.state-box .btn-cta'), 'and one call to action that stands out');
});

test('the filters are number tiles that still read as words', async () => {
  byText('button', 'Load sample drives').click();
  await waitFor(() => $$('.drive-row').length === 3);
  await go('#/');
  const tiles = $$('.chips.stats .chip.stat');
  assert.ok(tiles.length >= 2);
  const all = tiles.find((b) => b.textContent.includes('All'));
  await waitFor(() => all.querySelector('.count').textContent === '3', 3000);
  assert.match(all.textContent.replace(/\s+/g, ' ').trim(), /^All 3$/);
  assert.equal(tiles.find((b) => b.textContent.includes('Critical'))?.dataset.tone, 'alarm');
  // read as its real number even while the digits count up
  assert.equal(all.getAttribute('aria-label'), 'All 3');
  assert.equal(all.querySelector('.count').getAttribute('aria-hidden'), 'true');
  assert.deepEqual(await axe(), []);
});

test('the rise-in plays on arrival only, so a search redraws the list at once', async () => {
  await waitFor(() => !$('#view > .enter'), 2000);
  assert.ok($('#view > .stack'));
});

test('each drive row has a status light that matches its pills', async () => {
  const rows = $$('.drive-row');
  for (const r of rows) assert.ok(['ok', 'warn', 'alarm', 'off'].includes(r.dataset.state), r.dataset.state);
  for (const r of rows) {
    if (r.textContent.includes('Discontinued')) assert.equal(r.dataset.state, 'alarm');
    else if (/Check due|Repeat fault|End of sale|Recheck lifecycle/.test(r.textContent)) assert.equal(r.dataset.state, 'warn');
  }
});

test('the tabs stay in place and move the current mark', async () => {
  const before = $('#tabs a');
  await go('#/more');
  assert.equal($('#tabs a'), before, 'same links, not rebuilt');
  assert.equal($('#tabs a[aria-current=page]').textContent, 'More');
  assert.equal($$('#tabs a[aria-current]').length, 1);
});

test('checking a drive fills a bar alongside the words', async () => {
  const d = app.state.drives.find((x) => x.tag === 'VFD-101');
  await go(`#/drive/${d.id}/check`);
  const meter = $('.check-meter');
  assert.equal(meter.getAttribute('aria-hidden'), 'true');
  const n = $$('.crow').length;
  byText('.crow .btn', 'Matches').click();
  await settle();
  assert.equal(meter.style.getPropertyValue('--m-ok'), (100 / n).toFixed(1) + '%');
  assert.equal(meter.style.getPropertyValue('--m-diff'), '0.0%');
  assert.match($('.check-progress').textContent, /^1 of \d+ checked/);
});

test('a tap on a button leaves no ripple behind for long, and nothing throws', async () => {
  const b = $('.btn');
  const Down = t.w.PointerEvent || t.w.MouseEvent;
  b.dispatchEvent(new Down('pointerdown', { bubbles: true, clientX: 5, clientY: 5 }));
  assert.ok(b.classList.contains('rippling'));
  const end = new t.w.Event('animationend', { bubbles: true });
  end.animationName = 'ripple';
  b.dispatchEvent(end);
  assert.ok(!b.classList.contains('rippling'), 'cleared when the ring has spread');
  await settle();
  fx.burst(10, 10, 4); // no canvas here: a no-op
  assert.deepEqual(errors, []);
});

test('numbers count up and land on the real value', async () => {
  const el = document.createElement('span');
  document.body.append(el);
  fx.countUp(el, 12, 60);
  await waitFor(() => el.textContent === '12', 2000);
  fx.countUp(el, 0);
  assert.equal(el.textContent, '0');
  el.remove();
});

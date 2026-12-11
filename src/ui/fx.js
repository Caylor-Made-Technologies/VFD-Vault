// The look that moves: a glowing circuit board behind every screen, light pulses that run along its
// traces, the tap ripple, numbers that count up, and the drive "power on" gauge. All of it is
// decoration: hidden from screen readers, never in the way of a tap, and still under Reduce Motion
// (the board is drawn, nothing moves). To save battery the pulses run only while the app is in use:
// they stop when the tab is hidden and after a quiet spell, and start again at the next touch.
import { h } from './dom.js';

const SVGNS = 'http://www.w3.org/2000/svg';
const motionQuery = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
export const reducedMotion = () => !!motionQuery?.matches;

const QUIET_MS = 8e3; // pulses rest this long after the last touch or key (scrolling doesn't wake them)
const FRAME_MS = 1000 / 30; // 30 frames a second is plenty for a soft glow

// ---------- the board ----------

/** A small repeatable random number source, so the board looks the same on every visit. */
function rng(seed) {
  let s = seed % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/**
 * Lay out traces for a w × h screen: runs that leave the edges and two "chips", bend once or twice at
 * 45 degrees, and end on a round pad. Points snap to an 8 px grid like a real board.
 * @returns {{ chips: {x:number,y:number,w:number,h:number}[], traces: number[][][] }} traces as point lists
 */
export function layoutBoard(w, h, seed = 7) {
  const r = rng(seed);
  const snap = (n) => Math.round(n / 8) * 8;
  const pick = (a, b) => a + r() * (b - a);
  const chips = [];
  // Two chips, top right and lower left, partly off screen so they read as part of a bigger board.
  chips.push({ x: snap(w - Math.min(150, w * 0.34)), y: snap(Math.max(70, h * 0.14)), w: 112, h: 72 });
  chips.push({ x: snap(-40), y: snap(h * 0.62), w: 120, h: 80 });
  const traces = [];
  const walk = (x, y, dx, dy, steps) => {
    const pts = [[x, y]];
    // every bend and pad stays on the screen, so no pulse runs out of sight
    const on = (px, py) => px >= 8 && px <= w - 8 && py >= 8 && py <= h - 8;
    for (let i = 0; i < steps; i++) {
      const run = snap(pick(40, 180));
      if (!on(x + dx * run, y + dy * run)) break;
      x += dx * run; y += dy * run;
      pts.push([x, y]);
      if (i === steps - 1) break;
      // a 45-degree jog, then carry on in the same direction
      const jog = snap(pick(16, 56)) * (r() > 0.5 ? 1 : -1);
      const nx = dx ? x + dx * Math.abs(jog) : x + jog, ny = dx ? y + jog : y + dy * Math.abs(jog);
      if (!on(nx, ny)) break;
      x = nx; y = ny;
      pts.push([x, y]);
    }
    if (pts.length < 2) pts.push([x + dx * 40, y + dy * 40]);
    return pts;
  };
  const n = Math.round(Math.min(46, Math.max(18, (w * h) / 26000)));
  for (let i = 0; i < n; i++) {
    const side = i % 4;
    const steps = 1 + Math.floor(r() * 3);
    if (side === 0) traces.push(walk(-8, snap(pick(24, h - 24)), 1, 0, steps));
    else if (side === 1) traces.push(walk(w + 8, snap(pick(24, h - 24)), -1, 0, steps));
    else if (side === 2) traces.push(walk(snap(pick(24, w - 24)), -8, 0, 1, steps));
    else traces.push(walk(snap(pick(24, w - 24)), h + 8, 0, -1, steps));
  }
  // Pins: short traces fanning out of each chip's long sides.
  for (const c of chips) {
    for (let k = 0; k < 4; k++) {
      const px = c.x + 16 + k * ((c.w - 32) / 3);
      if (px < 8 || px > w - 8) continue; // a pin off the screen's edge has nothing to show
      traces.push(walk(snap(px), c.y, 0, -1, 1 + (k % 2)));
      traces.push(walk(snap(px), c.y + c.h, 0, 1, 1 + ((k + 1) % 2)));
    }
  }
  return { chips, traces };
}

function svgEl(name, attrs) {
  const el = document.createElementNS(SVGNS, name);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

function boardSvg(w, h, board) {
  const svg = svgEl('svg', { class: 'fx-board', width: w, height: h, viewBox: `0 0 ${w} ${h}`, 'aria-hidden': 'true', focusable: 'false' });
  const lines = svgEl('g', { class: 'fx-lines' });
  const pads = svgEl('g', { class: 'fx-pads' });
  const chips = svgEl('g', { class: 'fx-chips' });
  for (const t of board.traces) {
    lines.append(svgEl('path', { d: 'M' + t.map(([x, y]) => `${x} ${y}`).join(' L') }));
    const [ex, ey] = t[t.length - 1];
    pads.append(svgEl('circle', { cx: ex, cy: ey, r: 3.5 }));
  }
  for (const c of board.chips) {
    chips.append(svgEl('rect', { x: c.x, y: c.y, width: c.w, height: c.h, rx: 6 }));
    chips.append(svgEl('circle', { class: 'fx-chip-dot', cx: c.x + 12, cy: c.y + 12, r: 3 }));
  }
  svg.append(lines, chips, pads);
  return svg;
}

// ---------- pulses ----------

/** Lengths along a point list, for moving a pulse at an even speed. */
function measure(pts) {
  const seg = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    seg.push(l); total += l;
  }
  return { pts, seg, total };
}
function pointAt(m, d) {
  if (d <= 0) return m.pts[0];
  for (let i = 0; i < m.seg.length; i++) {
    if (d <= m.seg[i]) { const k = d / m.seg[i], a = m.pts[i], b = m.pts[i + 1]; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; }
    d -= m.seg[i];
  }
  return m.pts[m.pts.length - 1];
}

/** A soft round glow drawn once and stamped for every pulse (far cheaper than canvas shadows). */
function glowSprite(color, size = 48) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d');
  if (!x) return null;
  const g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, color); g.addColorStop(0.18, color); g.addColorStop(0.45, 'rgb(0 0 0 / 0)');
  x.globalAlpha = 1; x.fillStyle = g; x.fillRect(0, 0, size, size);
  // fade the outer glow: redraw with a wider, fainter ring
  const g2 = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g2.addColorStop(0, color); g2.addColorStop(1, 'rgb(0 0 0 / 0)');
  x.globalAlpha = 0.35; x.fillStyle = g2; x.fillRect(0, 0, size, size);
  return c;
}

const fx = { root: null, canvas: null, ctx: null, blend: 'lighter', board: null, measured: [], pulses: [], raf: 0, last: 0, lastActive: 0, sprite: null, w: 0, h: 0, dpr: 1, seed: 7 };

function cssColor(name, fallback) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

function spawn(from) {
  if (!fx.measured.length) return;
  let m = fx.measured[Math.floor(Math.random() * fx.measured.length)];
  if (from) {
    // the trace whose start or end is nearest the tap, run outward from that end
    let best = Infinity;
    for (const t of fx.measured) {
      for (const end of [0, 1]) {
        const p = end ? t.pts[t.pts.length - 1] : t.pts[0];
        const d = Math.hypot(p[0] - from[0], p[1] - from[1]) + Math.random() * 60;
        if (d < best) { best = d; m = end ? t.rev : t; }
      }
    }
  }
  fx.pulses.push({ m, d: 0, speed: 140 + Math.random() * 120, tail: 70 + Math.random() * 40 });
}

function frame(now) {
  fx.raf = 0;
  if (!fx.ctx || document.hidden) { fx.last = 0; return; }
  if (reducedMotion()) { stop(); return; }
  // a few ms of slack, so a 60 Hz screen gets a steady 30 and not a jittery 20
  if (now - fx.last < FRAME_MS - 4) { fx.raf = requestAnimationFrame(frame); return; }
  const dt = fx.last ? Math.min(0.1, (now - fx.last) / 1000) : 0;
  fx.last = now;
  const live = now - fx.lastActive < QUIET_MS;
  const want = live ? Math.max(4, Math.round(fx.measured.length / 7)) : 0;
  if (fx.pulses.length < want && Math.random() < 0.08) spawn();
  const { ctx, sprite } = fx;
  ctx.clearRect(0, 0, fx.w, fx.h);
  ctx.globalCompositeOperation = fx.blend;
  for (const p of fx.pulses) {
    p.d += p.speed * dt;
    for (let k = 0; k < 9; k++) {
      const back = p.d - (k * p.tail) / 9;
      if (back < 0 || back > p.m.total) continue;
      const [x, y] = pointAt(p.m, back);
      const s = 26 * (1 - k / 11);
      ctx.globalAlpha = 0.95 * (1 - k / 9);
      ctx.drawImage(sprite, x - s / 2, y - s / 2, s, s);
    }
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  fx.pulses = fx.pulses.filter((p) => p.d - p.tail < p.m.total);
  if (fx.pulses.length || live) fx.raf = requestAnimationFrame(frame);
  else { fx.last = 0; fx.root?.classList.remove('fx-live'); }
}

function stop() {
  if (fx.raf) cancelAnimationFrame(fx.raf);
  fx.raf = 0; fx.last = 0; fx.pulses = [];
  fx.ctx?.clearRect(0, 0, fx.w, fx.h);
  fx.root?.classList.remove('fx-live');
}

function wake() {
  if (!fx.ctx || reducedMotion()) return;
  fx.lastActive = performance.now();
  fx.root?.classList.add('fx-live');
  if (!fx.raf && !document.hidden) fx.raf = requestAnimationFrame(frame);
}

function build() {
  const w = Math.max(320, Math.round(window.innerWidth || 390));
  // Tall enough for the screen with the browser bars hidden, so scrolling never shows an edge.
  const h = Math.max(568, Math.round(Math.max(window.innerHeight || 0, window.screen?.height || 0)));
  fx.w = w; fx.h = h;
  fx.board = layoutBoard(w, h, fx.seed);
  fx.measured = fx.board.traces.map((t) => { const m = measure(t); m.rev = measure([...t].reverse()); return m; });
  fx.pulses = [];
  fx.root.querySelector('.fx-board')?.remove();
  fx.root.prepend(boardSvg(w, h, fx.board));
  if (fx.canvas) {
    fx.dpr = 1; // a soft glow needs no retina pixels: a quarter of the memory and fill of a 2x canvas
    fx.canvas.width = Math.round(w * fx.dpr); fx.canvas.height = Math.round(h * fx.dpr);
    fx.canvas.style.width = w + 'px'; fx.canvas.style.height = h + 'px';
    fx.ctx?.setTransform(fx.dpr, 0, 0, fx.dpr, 0, 0);
  }
}

/** Repaint the glow color after a theme change. */
export function refreshCircuit() {
  if (!fx.canvas) return;
  fx.sprite = glowSprite(cssColor('--fx-pulse', 'rgb(110 166 255)'));
  fx.blend = cssColor('--fx-blend', 'lighter') === 'source-over' ? 'source-over' : 'lighter';
  if (!fx.sprite) fx.ctx = null;
}

/** Put the board behind the app. Safe to call once; does nothing without a document body. */
export function mountCircuit() {
  if (fx.root || !document.body) return fx.root;
  fx.root = h('div', { class: 'fx', 'aria-hidden': 'true' }, h('div', { class: 'fx-aurora' }));
  if (!reducedMotion()) {
    fx.canvas = h('canvas', { class: 'fx-pulses' });
    try { fx.ctx = fx.canvas.getContext('2d'); } catch { fx.ctx = null; }
    if (!fx.ctx) fx.canvas = null; else fx.root.append(fx.canvas);
  }
  document.body.prepend(fx.root);
  build();
  refreshCircuit();
  // Rebuild only when the width changes (the height changes every time the browser bars slide).
  let lastW = fx.w, t = 0;
  window.addEventListener('resize', () => {
    clearTimeout(t);
    t = setTimeout(() => { const nw = Math.round(window.innerWidth || 0); if (nw && Math.abs(nw - lastW) > 40) { lastW = nw; build(); } }, 200);
  });
  for (const ev of ['pointerdown', 'keydown', 'hashchange']) window.addEventListener(ev, wake, { passive: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
  motionQuery?.addEventListener?.('change', () => { if (reducedMotion()) stop(); });
  wake();
  return fx.root;
}

/** Send a burst of light along the traces nearest a point on screen (a confirmation, never a message). */
export function burst(x, y, count = 5) {
  if (!fx.ctx || reducedMotion()) return;
  wake();
  for (let i = 0; i < count; i++) spawn([x, y]);
}

// ---------- tap ripple ----------

const RIPPLE = '.btn, .drive-row, .chip, .tabs a, .stat';
/** A ring of light that spreads from the finger on buttons, rows and tabs. */
export function mountRipple() {
  document.addEventListener('pointerdown', (e) => {
    const el = e.target instanceof Element ? e.target.closest(RIPPLE) : null;
    if (!el || el.disabled || reducedMotion()) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--rx', `${e.clientX - r.left}px`);
    el.style.setProperty('--ry', `${e.clientY - r.top}px`);
    if (el.classList.contains('rippling')) { el.classList.remove('rippling'); void el.offsetWidth; } // a quick second tap restarts it
    el.classList.add('rippling');
    if (el.matches('.btn-primary')) burst(e.clientX, e.clientY, 3);
  }, { passive: true });
  document.addEventListener('animationend', (e) => {
    if (e.animationName === 'ripple' && e.target instanceof Element) e.target.classList.remove('rippling');
  });
}

// ---------- numbers and the gauge ----------

const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const accel = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2); // an S-curve, like a drive's ramp

/** Count a number up from 0 (shows the final number at once under Reduce Motion). */
export function countUp(el, to, ms = 700) {
  if (reducedMotion() || !to || typeof requestAnimationFrame !== 'function') { el.textContent = String(to); return; }
  const t0 = performance.now();
  el.textContent = '0';
  const step = (now) => {
    const k = Math.min(1, (now - t0) / ms);
    el.textContent = String(Math.round(to * easeOut(k)));
    if (k < 1 && el.isConnected) requestAnimationFrame(step);
    else el.textContent = String(to);
  };
  requestAnimationFrame(step);
}

/**
 * The welcome screen's picture: a drive display that ramps from 0 to 60 Hz, its ring filling as it
 * goes, then lights RUN. Decorative (the screen's words say what the app does).
 */
export function powerGauge({ hz = 60, ms = 2400 } = {}) {
  const R = 84, C = 2 * Math.PI * R;
  const svg = svgEl('svg', { class: 'gauge-ring', viewBox: '0 0 220 220', 'aria-hidden': 'true', focusable: 'false' });
  const ticks = svgEl('g', { class: 'gauge-ticks' });
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2;
    const long = i % 5 === 0;
    const r1 = 100, r2 = long ? 92 : 96;
    ticks.append(svgEl('line', { x1: 110 + Math.cos(a) * r1, y1: 110 + Math.sin(a) * r1, x2: 110 + Math.cos(a) * r2, y2: 110 + Math.sin(a) * r2, class: long ? 'long' : '' }));
  }
  const track = svgEl('circle', { class: 'gauge-track', cx: 110, cy: 110, r: R });
  const arcAt = (cls) => svgEl('circle', { class: cls, cx: 110, cy: 110, r: R, 'stroke-dasharray': `${C} ${C}`, 'stroke-dashoffset': C, transform: 'rotate(-90 110 110)' });
  const glow = arcAt('gauge-glow'), arc = arcAt('gauge-arc');
  svg.append(ticks, track, glow, arc);
  // The slowly turning dashed ring is a separate picture, so the phone turns it without redrawing.
  const spin = svgEl('svg', { class: 'gauge-spin', viewBox: '0 0 220 220', 'aria-hidden': 'true', focusable: 'false' });
  spin.append(svgEl('circle', { cx: 110, cy: 110, r: 70 }));
  const value = h('span', { class: 'gauge-value' }, '0.0');
  const led = h('span', { class: 'gauge-led' });
  const el = h('div', { class: 'gauge', 'aria-hidden': 'true' }, spin, svg,
    h('div', { class: 'gauge-face' }, h('span', { class: 'gauge-label' }, 'OUTPUT'), h('span', { class: 'gauge-read' }, value, h('span', { class: 'gauge-unit' }, 'Hz')),
      h('span', { class: 'gauge-state' }, led, h('span', { class: 'gauge-run' }, 'RUN'))));
  const show = (k) => {
    value.textContent = (hz * k).toFixed(1);
    const off = String(C * (1 - k));
    arc.setAttribute('stroke-dashoffset', off); glow.setAttribute('stroke-dashoffset', off);
  };
  const done = () => { show(1); el.classList.add('at-speed'); };
  // At speed: a flash round the ring and a burst of light into the board from the gauge's middle.
  const arrive = () => {
    done();
    const r = el.getBoundingClientRect?.();
    if (r && r.width) burst(r.left + r.width / 2, r.top + r.height / 2, 6);
  };
  if (reducedMotion() || typeof requestAnimationFrame !== 'function') { done(); return el; }
  let t0 = 0, waits = 0;
  const step = (now) => {
    // Wait a few frames for the screen to be put on the page; a gauge that never is just stops.
    if (!el.isConnected) { if (!t0 && waits++ < 30) requestAnimationFrame(step); return; }
    t0 ||= now + 250; // a short beat before the drive starts
    const k = Math.max(0, Math.min(1, (now - t0) / ms));
    show(accel(k));
    if (k < 1) requestAnimationFrame(step); else arrive();
  };
  requestAnimationFrame(step);
  return el;
}

// The drive and its motor as a flat drawing. It paints at once on every device, is the version screen
// readers get, and stays on weak phones, without WebGL, or with Reduce Motion on. On capable phones the
// 3D scene (3d/drive-scene.js) fades in over it showing the same things.
import { LIFECYCLE } from '../core/model.js';

const NS = 'http://www.w3.org/2000/svg';
function el(tag, attrs, parent) {
  const n = document.createElementNS(NS, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  if (parent) parent.append(n);
  return n;
}
function text(parent, x, y, str, cls, anchor = 'middle') {
  const t = el('text', { x, y, class: cls, 'text-anchor': anchor }, parent);
  t.textContent = str;
  return t;
}

/** What the scene shows, from a drive record. Shared by the drawing and the 3D scene. */
export function sceneModel(drive) {
  const lc = drive.lifecycle.status;
  const led = drive.service === 'retired' ? 'off' : lc === 'discontinued' ? 'alarm' : lc === 'end-of-sale' ? 'warn' : lc === 'active' ? 'ok' : 'idle';
  const hz = parseFloat(String(drive.motor.hz || '').replace(',', '.'));
  const hp = drive.motor.hp ? `${drive.motor.hp} HP` : drive.motor.kw ? `${drive.motor.kw} kW` : '';
  return {
    tag: [...drive.tag].slice(0, 12).join(''),
    readout: Number.isFinite(hz) && hz > 0 && hz < 1000 ? `${hz.toFixed(1)} Hz` : 'READY',
    led, motorLabel: hp, brand: [...(drive.brand || '')].slice(0, 14).join(''),
  };
}

export function describe(drive) {
  const m = sceneModel(drive);
  const motor = m.motorLabel ? `its ${m.motorLabel} motor` : 'its motor';
  return `Drawing of drive ${drive.tag} wired to ${motor}. Lifecycle: ${LIFECYCLE[drive.lifecycle.status]}.`;
}

export function driveArt(drive) {
  const m = sceneModel(drive);
  const svg = el('svg', { viewBox: '0 0 360 200', class: 'drive-art', role: 'img', 'aria-label': describe(drive) });
  const defs = el('defs', {}, svg);
  const grad = el('linearGradient', { id: 'art-shine', x1: '0', y1: '0', x2: '1', y2: '1' }, defs);
  el('stop', { offset: '0', 'stop-color': '#ffffff', 'stop-opacity': '0.10' }, grad);
  el('stop', { offset: '1', 'stop-color': '#ffffff', 'stop-opacity': '0' }, grad);

  // floor and soft shadows
  el('ellipse', { cx: 82, cy: 184, rx: 62, ry: 7, class: 'a-shadow' }, svg);
  el('ellipse', { cx: 262, cy: 184, rx: 86, ry: 8, class: 'a-shadow' }, svg);

  // the drive
  const g = el('g', { class: 'a-drive' }, svg);
  for (let i = 0; i < 7; i++) el('rect', { x: 38 + i * 13, y: 12, width: 7, height: 12, rx: 2, class: 'a-fin' }, g);
  el('rect', { x: 30, y: 20, width: 104, height: 156, rx: 9, class: 'a-body' }, g);
  el('rect', { x: 30, y: 20, width: 104, height: 156, rx: 9, fill: 'url(#art-shine)' }, g);
  el('rect', { x: 40, y: 32, width: 84, height: 96, rx: 6, class: 'a-panel' }, g);
  el('rect', { x: 48, y: 40, width: 68, height: 34, rx: 3, class: 'a-lcd' }, g);
  text(g, 82, 54, m.tag, 'a-lcd-tag');
  text(g, 82, 68, m.readout, 'a-lcd-read');
  // keypad
  const keys = [[58, 88], [82, 88], [106, 88], [58, 108], [106, 108]];
  for (const [x, y] of keys) el('rect', { x: x - 8, y: y - 6, width: 16, height: 12, rx: 3, class: 'a-key' }, g);
  el('circle', { cx: 82, cy: 108, r: 8, class: 'a-key a-key-run' }, g);
  el('circle', { cx: 116, cy: 140, r: 4.5, class: 'a-led a-led-' + m.led }, g);
  // terminal cover with vent slots
  for (let i = 0; i < 4; i++) el('rect', { x: 46, y: 140 + i * 7, width: 50, height: 3, rx: 1.5, class: 'a-slot' }, g);
  if (m.brand) text(g, 82, 170, m.brand, 'a-brand');
  el('rect', { x: 134, y: 155, width: 8, height: 11, rx: 1.5, class: 'a-gland' }, g);

  // the motor
  const mo = el('g', { class: 'a-motor' }, svg);
  el('rect', { x: 196, y: 132, width: 120, height: 10, rx: 2, class: 'a-foot' }, mo);
  el('rect', { x: 206, y: 142, width: 14, height: 34, class: 'a-foot' }, mo);
  el('rect', { x: 292, y: 142, width: 14, height: 34, class: 'a-foot' }, mo);
  el('rect', { x: 186, y: 86, width: 140, height: 62, rx: 12, class: 'a-mbody' }, mo);
  // cooling ribs run the length of the frame, as on a real fan-cooled motor
  for (let i = 0; i < 5; i++) el('rect', { x: 190, y: 92 + i * 12, width: 132, height: 4, rx: 2, class: 'a-rib' }, mo);
  el('rect', { x: 186, y: 86, width: 140, height: 62, rx: 12, fill: 'url(#art-shine)' }, mo);
  el('rect', { x: 166, y: 92, width: 24, height: 50, rx: 8, class: 'a-fan' }, mo);
  for (let i = 0; i < 4; i++) el('rect', { x: 170, y: 99 + i * 10, width: 16, height: 3, rx: 1.5, class: 'a-slot' }, mo);
  el('rect', { x: 324, y: 98, width: 10, height: 38, rx: 4, class: 'a-bell' }, mo);
  el('rect', { x: 334, y: 112, width: 20, height: 10, rx: 2, class: 'a-shaft' }, mo);
  el('rect', { x: 262, y: 100, width: 40, height: 26, rx: 2, class: 'a-plate' }, mo);
  if (m.motorLabel) text(mo, 282, 117, m.motorLabel, 'a-plate-text');
  // terminal box on the motor's near side; the cable comes up into its gland from the floor
  el('rect', { x: 212, y: 98, width: 34, height: 30, rx: 4, class: 'a-tbox' }, mo);
  el('rect', { x: 224, y: 128, width: 10, height: 7, rx: 1.5, class: 'a-gland' }, mo);

  // cable from the drive's side gland, along the floor, up into the motor's terminal box
  el('path', { d: 'M142 160 C158 160 156 188 176 189 S 229 186 229 136', class: 'a-cable' }, svg);
  return svg;
}

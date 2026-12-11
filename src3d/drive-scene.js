// The drive and its motor in 3D (lazy chunk with three.js, built to 3d/drive-scene.js). A generic
// wall-mount drive (not any maker's design) with its keypad screen showing the tag, cabled to a
// totally enclosed fan-cooled motor. On load: one short camera glide while the shaft spins up and
// settles, then 0 frames until something changes. The floor is a circuit board that lights up while the
// drive runs, and current runs down the cable. Drag sideways to turn it; tap to run it again. Same contents as the drawing in src/ui/art.js.
import {
  BoxGeometry, CanvasTexture, CatmullRomCurve3, CircleGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PlaneGeometry, RepeatWrapping, SRGBColorSpace, SphereGeometry, TorusGeometry, TubeGeometry, Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { createStage } from '../caylor-ui/three/stage.js';

// Status light colors: the same meaning as the pills on the page (ok / warn / alarm), never alone.
const LED = { ok: 0x3ddc97, warn: 0xffb547, alarm: 0xff6b6b, idle: 0x6ea6ff, off: 0x2a3140 };

// One material per surface recipe, shared by every part that uses it (fewer shader programs, less memory).
const MATS = new Map();
const paint = (color, rough = 0.5, metal = 0.25) => {
  const k = `${color}:${rough}:${metal}`;
  if (!MATS.has(k)) MATS.set(k, new MeshStandardMaterial({ color, roughness: rough, metalness: metal }));
  return MATS.get(k);
};
const steel = () => paint(0xb4bcc6, 0.32, 0.85);
const rubber = () => paint(0x0f1318, 0.75, 0.1);
/** A cable gland: a short threaded body and a nut, pointing along +x before rotation. */
function gland(mat) {
  const g = new Group();
  const body = new Mesh(new CylinderGeometry(0.045, 0.045, 0.06, 20), mat);
  body.rotation.z = Math.PI / 2; body.position.x = 0.03;
  const nut = new Mesh(new CylinderGeometry(0.058, 0.058, 0.03, 6), mat);
  nut.rotation.z = Math.PI / 2; nut.position.x = 0.015;
  g.add(body, nut);
  return g;
}

function softShadow() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 6, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,0.7)'); g.addColorStop(0.6, 'rgba(0,0,0,0.25)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace;
  return t;
}

// A small seeded random, so the board is the same every visit.
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** The floor: blue circuit traces and pads, fading out at the edges. Lit by the drive (see mount). */
function circuitFloor(disposables) {
  const S = 512, c = document.createElement('canvas');
  c.width = c.height = S;
  const x = c.getContext('2d');
  const r = rng(11), step = 16;
  x.lineCap = 'round'; x.lineJoin = 'round';
  for (let i = 0; i < 46; i++) {
    let px = Math.round((r() * S) / step) * step, py = Math.round((r() * S) / step) * step;
    const pts = [[px, py]];
    let dir = Math.floor(r() * 4);
    for (let k = 0; k < 3 + Math.floor(r() * 4); k++) {
      const len = (2 + Math.floor(r() * 6)) * step;
      const d = [[1, 0], [0, 1], [-1, 0], [0, -1]][dir];
      if (r() < 0.45) { const j = 2 * step; px += d[0] * j + d[1] * j; py += d[1] * j + d[0] * j; pts.push([px, py]); }
      px += d[0] * len; py += d[1] * len; pts.push([px, py]);
      dir = (dir + (r() < 0.5 ? 1 : 3)) % 4;
    }
    x.strokeStyle = 'rgba(110,170,255,0.9)'; x.lineWidth = 2.2;
    x.beginPath(); pts.forEach(([a, b], k) => (k ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke();
    x.fillStyle = 'rgba(180,215,255,1)';
    for (const [a, b] of [pts[0], pts[pts.length - 1]]) { x.beginPath(); x.arc(a, b, 4.5, 0, Math.PI * 2); x.fill(); }
  }
  // two chips
  x.strokeStyle = 'rgba(110,170,255,0.9)'; x.lineWidth = 2; x.fillStyle = 'rgba(40,90,180,0.35)';
  for (const [a, b, w, h] of [[150, 214, 72, 52], [318, 250, 92, 60]]) { x.fillRect(a, b, w, h); x.strokeRect(a, b, w, h); }
  // fade to nothing at the edges
  x.globalCompositeOperation = 'destination-in';
  const fade = x.createRadialGradient(S / 2, S / 2, S * 0.12, S / 2, S / 2, S / 2);
  fade.addColorStop(0, 'rgba(0,0,0,1)'); fade.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = fade; x.fillRect(0, 0, S, S);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4;
  disposables.push(t);
  const mat = new MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, opacity: 0.32, toneMapped: false, color: 0x6ea6ff });
  const m = new Mesh(new PlaneGeometry(5.4, 3.6), mat);
  m.rotation.x = -Math.PI / 2; m.position.set(0, 0.001, 0.05);
  m.userData.shadow = true; // decoration on the floor: not part of what the camera frames
  return m;
}

/** A dark rubber cable with a band of light that can run along it (the texture's offset moves it). */
function cableMaterial(disposables) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 8;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 128, 0);
  g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.42, 'rgba(0,0,0,1)'); g.addColorStop(0.5, 'rgba(255,255,255,1)'); g.addColorStop(0.58, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,1)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 8);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(9, 1);
  disposables.push(t);
  return new MeshStandardMaterial({ color: 0x0f1318, roughness: 0.75, metalness: 0.1, emissive: 0x3d8bff, emissiveMap: t, emissiveIntensity: 0 });
}

/** Text drawn on a canvas, for the keypad screen and the motor nameplate. Redrawn once fonts load. */
function textTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  const paintIt = () => { draw(c.getContext('2d'), w, h); t.needsUpdate = true; };
  paintIt();
  return { texture: t, repaint: paintIt };
}

function fitText(ctx, str, max, size, weight = 700) {
  let s = size;
  do { ctx.font = `${weight} ${s}px Inter, system-ui, sans-serif`; s -= 2; } while (ctx.measureText(str).width > max && s > 10);
}

function buildDrive(model, disposables) {
  const g = new Group();
  const shown = { readout: model.readout };
  const body = paint(0xdfe4ea, 0.5, 0.12); // light enclosure, as in the drawing
  const front = paint(0x1b222c, 0.5, 0.2);
  const add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };

  add(new RoundedBoxGeometry(1.0, 1.6, 0.56, 3, 0.06), body, 0, 0.8, 0);
  // heat sink fins on top
  const finGeo = new BoxGeometry(0.05, 0.12, 0.46);
  const finMat = paint(0x3a4452, 0.45, 0.6);
  for (let i = 0; i < 9; i++) add(finGeo, finMat, -0.4 + i * 0.1, 1.64, -0.02);
  // keypad bezel and screen
  add(new RoundedBoxGeometry(0.82, 0.92, 0.04, 2, 0.02), front, 0, 1.0, 0.29);
  const screen = textTexture(512, 256, (x, w, h) => {
    const bg = x.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0c1c2a'); bg.addColorStop(1, '#08131d');
    x.fillStyle = bg; x.fillRect(0, 0, w, h);
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = '#8fd0ff';
    fitText(x, model.tag, w - 48, 84, 800); x.fillText(model.tag, w / 2, h * 0.36);
    x.fillStyle = '#e8f4ff';
    fitText(x, shown.readout, w - 48, 66, 600); x.fillText(shown.readout, w / 2, h * 0.72);
  });
  disposables.push(screen.texture);
  const lcd = add(new PlaneGeometry(0.62, 0.31), new MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: screen.texture, emissiveIntensity: 1.15, roughness: 0.25, metalness: 0 }), 0, 1.24, 0.312);
  lcd.renderOrder = 1;
  // keypad buttons
  const keyGeo = new RoundedBoxGeometry(0.15, 0.09, 0.04, 2, 0.015);
  const keyMat = paint(0x55606f, 0.6, 0.2);
  for (const [x, y] of [[-0.24, 0.93], [0, 0.93], [0.24, 0.93], [-0.24, 0.76], [0.24, 0.76]]) add(keyGeo, keyMat, x, y, 0.32);
  const run = add(new CylinderGeometry(0.07, 0.07, 0.04, 24), paint(0x1b63eb, 0.4, 0.2), 0, 0.76, 0.32);
  run.rotation.x = Math.PI / 2;
  // status light
  const ledColor = LED[model.led] ?? LED.idle;
  const led = add(new SphereGeometry(0.03, 16, 12), new MeshStandardMaterial({ color: ledColor, emissive: ledColor, emissiveIntensity: model.led === 'off' ? 0 : 2.2 }), 0.34, 0.6, 0.3);
  // terminal cover vents
  const slot = new RoundedBoxGeometry(0.5, 0.035, 0.02, 1, 0.01);
  const slotMat = paint(0x8a95a4, 0.7, 0.1);
  for (let i = 0; i < 4; i++) add(slot, slotMat, -0.12, 0.42 - i * 0.07, 0.285);
  // the motor cable leaves through a gland low on the side facing the motor
  const gd = gland(paint(0x6b7685, 0.45, 0.5));
  gd.position.set(0.5, 0.16, 0.06);
  g.add(gd);
  const readout = (str) => { if (shown.readout !== str) { shown.readout = str; screen.repaint(); } };
  return { group: g, screen, led, readout, cableOut: new Vector3(0.6, 0.16, 0.06) };
}

function buildMotor(model, disposables) {
  const g = new Group();
  const paintBlue = paint(0x2f6fbf, 0.45, 0.3);
  const dark = paint(0x1c2531, 0.6, 0.3);
  const add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  const R = 0.4, L = 1.2, Y = 0.55;
  const along = (m) => { m.rotation.z = Math.PI / 2; return m; };

  along(add(new CylinderGeometry(R, R, L, 40), paintBlue, 0, Y, 0));
  // cooling ribs running the length of the frame
  const rib = new BoxGeometry(L * 0.94, 0.07, 0.035);
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    if (Math.abs(Math.sin(a) + 1) < 0.25) continue; // leave the underside clear for the feet
    const m = add(rib, paintBlue, 0, Y + Math.sin(a) * (R + 0.02), Math.cos(a) * (R + 0.02));
    m.rotation.x = Math.PI / 2 - a;
  }
  // end bells
  along(add(new CylinderGeometry(R * 0.92, R * 0.92, 0.12, 36), paintBlue, L / 2 + 0.06, Y, 0));
  along(add(new CylinderGeometry(R * 0.92, R * 0.92, 0.1, 36), paintBlue, -L / 2 - 0.05, Y, 0));
  // fan cover with grille rings
  along(add(new CylinderGeometry(R * 0.96, R * 0.9, 0.34, 36, 1, true), dark, -L / 2 - 0.27, Y, 0));
  const cap = add(new CircleGeometry(R * 0.9, 36), dark, -L / 2 - 0.44, Y, 0);
  cap.rotation.y = -Math.PI / 2;
  for (let i = 1; i <= 3; i++) {
    const ring = add(new TorusGeometry(R * 0.22 * i, 0.012, 6, 40), paint(0x0e131a, 0.7, 0.2), -L / 2 - 0.445, Y, 0);
    ring.rotation.y = Math.PI / 2;
  }
  // shaft with a key, so its turning is visible
  const shaft = new Group();
  shaft.position.set(L / 2 + 0.12, Y, 0);
  const s = new Mesh(new CylinderGeometry(0.07, 0.07, 0.36, 24), steel());
  s.rotation.z = Math.PI / 2; s.position.x = 0.18;
  const key = new Mesh(new BoxGeometry(0.22, 0.03, 0.03), paint(0xd9a441, 0.4, 0.6));
  key.position.set(0.22, 0.075, 0);
  shaft.add(s, key);
  g.add(shaft);
  // feet and base
  for (const x of [-0.38, 0.38]) add(new BoxGeometry(0.16, 0.2, 0.86), paintBlue, x, 0.12, 0);
  add(new RoundedBoxGeometry(1.1, 0.05, 0.96, 2, 0.02), steel(), 0, 0.025, 0);
  // terminal (conduit) box on the side facing the viewer, where the cable lands from below
  const tbBlue = paint(0x2a5d9f, 0.5, 0.3); // a shade darker, so the box reads as its own part
  add(new BoxGeometry(0.22, 0.2, 0.12), tbBlue, -0.22, Y + 0.06, R - 0.02);
  add(new RoundedBoxGeometry(0.32, 0.28, 0.16, 2, 0.03), tbBlue, -0.22, Y + 0.06, R + 0.1);
  add(new RoundedBoxGeometry(0.34, 0.03, 0.18, 1, 0.01), tbBlue, -0.22, Y + 0.215, R + 0.1); // lid lip
  const gm = gland(paint(0x6b7685, 0.45, 0.5));
  gm.rotation.z = -Math.PI / 2; // pointing down
  gm.position.set(-0.22, Y - 0.08, R + 0.1);
  g.add(gm);
  // nameplate
  const plate = textTexture(256, 128, (x, w, h) => {
    x.fillStyle = '#d9dee5'; x.fillRect(0, 0, w, h);
    x.strokeStyle = '#8b95a3'; x.lineWidth = 6; x.strokeRect(3, 3, w - 6, h - 6);
    x.fillStyle = '#18202b'; x.textAlign = 'center'; x.textBaseline = 'middle';
    const label = model.motorLabel || 'MOTOR';
    fitText(x, label, w - 30, 54, 800); x.fillText(label, w / 2, h / 2 + 2);
  });
  disposables.push(plate.texture);
  const np = add(new PlaneGeometry(0.34, 0.17), new MeshStandardMaterial({ map: plate.texture, roughness: 0.4, metalness: 0.3 }), 0.26, Y + 0.02, R + 0.075);
  return { group: g, shaft, plate, cableIn: new Vector3(-0.22, Y - 0.14, R + 0.1) };
}

/** Where the camera starts and where it settles (the drawing in src/ui/art.js uses the rest view). */
export const VIEW = { start: [2.7, 2.5, 6.6], rest: [1.14, 1.38, 3.98], look: [0.42, 0.73, 0], fov: 34 };

/**
 * Build the whole scene graph (no renderer), so the page, the tests and the preview script all use
 * the same drive and motor. @returns {{ root: Group, drive: object, motor: object, disposables: object[] }}
 */
export function buildScene(model) {
  MATS.clear(); // each scene gets fresh materials (the last one disposed its own)
  const disposables = [];
  const root = new Group();

  const drive = buildDrive(model, disposables);
  drive.group.position.set(-1.05, 0.02, -0.15);
  drive.group.rotation.y = 0.18;
  const motor = buildMotor(model, disposables);
  motor.group.position.set(1.05, 0, 0.1);
  motor.group.rotation.y = -0.32;
  root.add(drive.group, motor.group);

  // cable: out of the drive's side gland, down to the floor, across, and up into the motor's terminal box
  root.updateMatrixWorld(true);
  const a = drive.group.localToWorld(drive.cableOut.clone());
  const b = motor.group.localToWorld(motor.cableIn.clone());
  const curve = new CatmullRomCurve3([
    a, new Vector3(a.x + 0.14, a.y - 0.02, a.z), new Vector3(a.x + 0.24, 0.05, a.z + 0.12),
    new Vector3((a.x + b.x) / 2, 0.04, Math.max(a.z, b.z) + 0.22),
    new Vector3(b.x - 0.02, 0.06, b.z + 0.04), new Vector3(b.x, (b.y + 0.06) / 2, b.z), b,
  ]);
  const cable = new Mesh(new TubeGeometry(curve, 80, 0.035, 10, false), cableMaterial(disposables));
  root.add(cable);
  const floor = circuitFloor(disposables);
  root.add(floor);

  // floor: a soft round shadow under each machine (no real-time shadow maps on phones)
  const shadow = softShadow();
  disposables.push(shadow);
  for (const [x, z, sx, sz] of [[-1.0, 0, 1.6, 1.0], [1.05, 0.1, 2.2, 1.4]]) {
    const m = new Mesh(new PlaneGeometry(sx, sz), new MeshStandardMaterial({ map: shadow, transparent: true, depthWrite: false, opacity: 0.85, roughness: 1, metalness: 0 }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.002, z);
    m.userData.shadow = true;
    root.add(m);
  }
  return { root, drive, motor, cable, floor, disposables };
}

/** @returns {{ dispose(): void, firstFrame: Promise<void>, frames(): number, stats(): object, workStats(): object }} */
export function mount(canvas, { model, onLost }) {
  const stage = createStage(canvas, { camera: VIEW.start, target: VIEW.look, fov: VIEW.fov, onLost });
  const { root, drive, motor, cable, floor, disposables } = buildScene(model);
  stage.scene.add(root);
  const REST = { pos: VIEW.rest, look: VIEW.look };

  if (document.fonts?.ready) document.fonts.ready.then(() => { drive.screen.repaint(); motor.plate.repaint(); stage.invalidate(); }).catch(() => {});

  // A run: the drive ramps the motor up (its screen counting the hertz, its light blinking), holds speed
  // while current runs down the cable and the board under it glows, then ramps down and stops. Finite,
  // and never shown under Reduce Motion (the gate never loads 3D then).
  const hz = parseFloat(model.readout);
  const target = Number.isFinite(hz) ? hz : 60;
  const showsHz = /Hz$/.test(model.readout);
  const ledMat = drive.led.material, ledOn = ledMat.emissiveIntensity;
  const cableTex = cable.material.emissiveMap;
  const RUN = { up: 1.6, hold: 2.2, down: 2.2 };
  let running = false;
  function run() {
    if (running) return;
    running = true;
    let t = 0, lcdAt = -1;
    stage.animate((dt) => {
      t += dt;
      const { up, hold, down } = RUN;
      const k = t < up ? t / up : t < up + hold ? 1 : Math.max(0, 1 - (t - up - hold) / down);
      const speed = k * k * (3 - 2 * k); // an S-curve, like a drive's ramp
      motor.shaft.rotation.x += dt * 30 * speed;
      cableTex.offset.x -= dt * 2.2 * speed;
      cable.material.emissiveIntensity = 1.6 * speed;
      floor.material.opacity = 0.32 + 0.5 * speed;
      // the light blinks while the drive ramps, and is steady at speed
      if (ledOn) ledMat.emissiveIntensity = k > 0 && k < 1 && Math.floor(t * 6) % 2 ? ledOn * 0.25 : ledOn;
      // the keypad screen counts the output frequency, redrawn a few times a second (not every frame)
      if (showsHz && t - lcdAt > 0.09) { lcdAt = t; drive.readout(`${(target * speed).toFixed(1)} Hz`); }
      const more = t < RUN.up + RUN.hold + RUN.down;
      if (!more) {
        running = false;
        ledMat.emissiveIntensity = ledOn; cable.material.emissiveIntensity = 0; floor.material.opacity = 0.32;
        drive.readout(model.readout);
      }
      return more;
    });
  }

  // Drag sideways to turn the pair (up and down still scrolls the page); it eases back when let go.
  let drag = null, spring = false;
  const down = (e) => {
    if (e.isPrimary === false || drag) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, at: performance.now(), r: root.rotation.y, moved: false, scrolled: false };
  };
  const move = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (e.pointerType === 'mouse' && e.buttons === 0) { up(e); return; } // let go outside the picture
    const dx = e.clientX - drag.x;
    if (Math.abs(e.clientY - drag.y) > 10) drag.scrolled = true; // a scroll is not a tap
    if (!drag.moved && Math.abs(dx) < 6) return;
    drag.moved = true;
    root.rotation.y = Math.max(-0.75, Math.min(0.75, drag.r + dx * 0.008));
    stage.invalidate();
  };
  // The browser took the touch to scroll the page: no tap, just ease back.
  const cancel = (e) => { if (drag && e.pointerId === drag.id) { drag.scrolled = true; up(e); } };
  const up = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const tap = !drag.moved && !drag.scrolled && performance.now() - drag.at < 400;
    drag = null;
    if (tap) { run(); return; }
    if (spring) return;
    spring = true;
    let p = 0; const r0 = root.rotation.y;
    stage.animate((dt) => {
      if (drag) { spring = false; return false; }
      p = Math.min(1, p + dt / 1.1);
      root.rotation.y = r0 * (1 - (1 - Math.pow(1 - p, 3)));
      if (p >= 1) spring = false;
      return p < 1;
    });
  };
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', cancel);

  stage.warm().then(() => {
    stage.flyTo(REST.pos, REST.look, 1400);
    run();
  });

  return {
    firstFrame: stage.firstFrame,
    frames: stage.frames, stats: stage.stats, workStats: stage.workStats,
    dispose() {
      for (const [ev, fn] of [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', cancel]]) canvas.removeEventListener(ev, fn);
      stage.dispose(); for (const d of disposables) d.dispose();
    },
  };
}

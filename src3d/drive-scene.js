// The drive and its motor in 3D (lazy chunk with three.js, built to 3d/drive-scene.js). A generic
// wall-mount drive (not any maker's design) with its keypad screen showing the tag, cabled to a
// totally enclosed fan-cooled motor. On load: one short camera glide while the shaft spins up and
// settles, then 0 frames until something changes. Same contents as the drawing in src/ui/art.js.
import {
  BoxGeometry, CanvasTexture, CatmullRomCurve3, CircleGeometry, CylinderGeometry, Group, Mesh,
  MeshStandardMaterial, PlaneGeometry, SRGBColorSpace, SphereGeometry, TorusGeometry, TubeGeometry, Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { createStage } from '../caylor-ui/three/stage.js';

// Status light colors: the same meaning as the pills on the page (ok / warn / alarm), never alone.
const LED = { ok: 0x3ddc97, warn: 0xffb547, alarm: 0xff6b6b, idle: 0x6ea6ff, off: 0x2a3140 };

const paint = (color, rough = 0.5, metal = 0.25) => new MeshStandardMaterial({ color, roughness: rough, metalness: metal });
const steel = () => new MeshStandardMaterial({ color: 0xb4bcc6, roughness: 0.32, metalness: 0.85 });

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
    fitText(x, model.readout, w - 48, 66, 600); x.fillText(model.readout, w / 2, h * 0.72);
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
  return { group: g, screen, led };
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
  // terminal box on top, where the cable lands
  add(new RoundedBoxGeometry(0.34, 0.24, 0.3, 2, 0.03), paintBlue, -0.18, Y + R + 0.12, 0);
  // nameplate
  const plate = textTexture(256, 128, (x, w, h) => {
    x.fillStyle = '#d9dee5'; x.fillRect(0, 0, w, h);
    x.strokeStyle = '#8b95a3'; x.lineWidth = 6; x.strokeRect(3, 3, w - 6, h - 6);
    x.fillStyle = '#18202b'; x.textAlign = 'center'; x.textBaseline = 'middle';
    const label = model.motorLabel || 'MOTOR';
    fitText(x, label, w - 30, 54, 800); x.fillText(label, w / 2, h / 2 + 2);
  });
  disposables.push(plate.texture);
  const np = add(new PlaneGeometry(0.34, 0.17), new MeshStandardMaterial({ map: plate.texture, roughness: 0.4, metalness: 0.3 }), 0.25, Y + 0.02, R + 0.075);
  return { group: g, shaft, plate };
}

/** @returns {{ dispose(): void, firstFrame: Promise<void>, frames(): number, stats(): object, workStats(): object }} */
export function mount(canvas, { model, onLost }) {
  const REST = { pos: [1.05, 1.55, 4.6], look: [0.2, 0.78, 0] };
  const stage = createStage(canvas, { camera: [2.6, 2.6, 6.4], target: REST.look, fov: 34, onLost });
  const { scene } = stage;
  const disposables = [];
  const root = new Group();
  scene.add(root);

  const drive = buildDrive(model, disposables);
  drive.group.position.set(-1.05, 0.02, -0.15);
  drive.group.rotation.y = 0.18;
  const motor = buildMotor(model, disposables);
  motor.group.position.set(1.05, 0, 0.1);
  motor.group.rotation.y = -0.32;
  root.add(drive.group, motor.group);

  // cable: out of the drive's bottom, along the floor, up into the motor's terminal box
  const tb = new Vector3(-0.18, 1.07, 0).applyAxisAngle(new Vector3(0, 1, 0), -0.32).add(motor.group.position);
  const curve = new CatmullRomCurve3([
    new Vector3(-1.0, 0.05, 0.0), new Vector3(-0.95, 0.06, 0.35), new Vector3(-0.3, 0.06, 0.55),
    new Vector3(0.35, 0.08, 0.5), new Vector3(tb.x - 0.12, 0.6, tb.z + 0.2), new Vector3(tb.x, tb.y - 0.02, tb.z),
  ]);
  root.add(new Mesh(new TubeGeometry(curve, 64, 0.035, 10, false), paint(0x0f1318, 0.75, 0.1)));

  // floor: a soft round shadow under each machine (no real-time shadow maps on phones)
  const shadow = softShadow();
  disposables.push(shadow);
  for (const [x, z, sx, sz] of [[-1.0, 0, 1.6, 1.0], [1.05, 0.1, 2.2, 1.4]]) {
    const m = new Mesh(new PlaneGeometry(sx, sz), new MeshStandardMaterial({ map: shadow, transparent: true, depthWrite: false, opacity: 0.85, roughness: 1, metalness: 0 }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.002, z);
    root.add(m);
  }

  if (document.fonts?.ready) document.fonts.ready.then(() => { drive.screen.repaint(); motor.plate.repaint(); stage.invalidate(); }).catch(() => {});

  // Intro: glide in while the motor spins up and coasts to a stop (finite; skipped under Reduce Motion
  // by the gate, which never loads 3D then).
  stage.warm().then(() => {
    stage.flyTo(REST.pos, REST.look, 1100);
    let t = 0;
    stage.animate((dt) => {
      t += dt;
      const speed = t < 0.6 ? t / 0.6 : Math.max(0, 1 - (t - 0.6) / 1.9);
      motor.shaft.rotation.x += dt * 26 * speed;
      return t < 2.5;
    });
  });

  return {
    firstFrame: stage.firstFrame,
    frames: stage.frames, stats: stage.stats, workStats: stage.workStats,
    dispose() { stage.dispose(); for (const d of disposables) d.dispose(); },
  };
}

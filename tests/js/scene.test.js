// The 3D view can't be drawn without a GPU, but the built file must load and expose mount().
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('the built 3D view loads and exports mount()', async () => {
  const m = await import('../../3d/drive-scene.js');
  assert.equal(typeof m.mount, 'function');
});

test('the built 3D view is the size we expect and credits three.js', () => {
  const code = readFileSync(new URL('../../3d/drive-scene.js', import.meta.url), 'utf8');
  assert.match(code.slice(0, 300), /three\.js.*MIT/s);
  assert.ok(code.length < 700_000, 'chunk stays small');
});

// The scene graph itself (no renderer): framing, cost and whether the cable really joins both glands.
// The same builder the page uses, run in Node with a stand-in 2D canvas for the text textures.
async function sceneInNode() {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<!doctype html><body></body>');
  globalThis.document = dom.window.document;
  const noop = () => {};
  const ctx = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 10 }) : String(k).startsWith('create') ? () => ({ addColorStop: noop }) : noop), set: () => true });
  dom.window.HTMLCanvasElement.prototype.getContext = () => ctx;
  const THREE = await import('three');
  const m = await import('../../src3d/drive-scene.js');
  const built = m.buildScene({ tag: 'AHU-3 SUPPLY', readout: '45.0 Hz', led: 'ok', motorLabel: '15 HP' });
  built.root.updateMatrixWorld(true);
  return { THREE, ...m, ...built };
}

function bounds(THREE, root, VIEW, pos, aspect) {
  const cam = new THREE.PerspectiveCamera(VIEW.fov, aspect, 0.1, 200);
  cam.position.set(...pos); cam.lookAt(new THREE.Vector3(...VIEW.look)); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  const v = new THREE.Vector3(); const b = { x0: 9, x1: -9, y0: 9, y1: -9 };
  root.traverse((o) => {
    if (!o.isMesh || o.userData.shadow) return;
    const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).project(cam);
      b.x0 = Math.min(b.x0, v.x); b.x1 = Math.max(b.x1, v.x); b.y0 = Math.min(b.y0, v.y); b.y1 = Math.max(b.y1, v.y);
    }
  });
  return b;
}

test('the resting camera shows the whole drive and motor, filling most of the frame', async () => {
  const { THREE, root, VIEW } = await sceneInNode();
  // the picture box is 9:5 (app.css .hero .stage3d)
  const b = bounds(THREE, root, VIEW, VIEW.rest, 9 / 5);
  for (const k of ['x0', 'y0']) assert.ok(b[k] > -0.95, `${k} not cropped (${b[k].toFixed(2)})`);
  for (const k of ['x1', 'y1']) assert.ok(b[k] < 0.95, `${k} not cropped (${b[k].toFixed(2)})`);
  assert.ok(b.x1 - b.x0 > 1.5, 'fills at least 75% of the width');
  assert.ok(Math.abs(b.x0 + b.x1) < 0.15, 'centered left to right');
  // the intro glide starts farther out and never crops either
  const s = bounds(THREE, root, VIEW, VIEW.start, 9 / 5);
  assert.ok(s.x0 > -0.95 && s.x1 < 0.95 && s.y0 > -0.95 && s.y1 < 0.95);
});

test('the scene stays inside the phone budget and shares its materials', async () => {
  const { root } = await sceneInNode();
  let calls = 0, tris = 0; const mats = new Set();
  root.traverse((o) => {
    if (!o.isMesh) return;
    calls++; mats.add(o.material);
    const g = o.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
  });
  assert.ok(calls < 100, `draw calls ${calls} < 100`);
  assert.ok(tris < 100_000, `triangles ${tris} < 100k`);
  assert.ok(mats.size <= 20, `materials ${mats.size} shared, not one per part`);
});

test('the cable runs from the drive gland to the motor terminal box gland', async () => {
  const { THREE, root, drive, motor } = await sceneInNode();
  const tube = []; root.traverse((o) => { if (o.geometry?.type === 'TubeGeometry') tube.push(o); });
  assert.equal(tube.length, 1);
  const path = tube[0].geometry.parameters.path;
  const a = drive.group.localToWorld(drive.cableOut.clone()), b = motor.group.localToWorld(motor.cableIn.clone());
  assert.ok(path.getPoint(0).distanceTo(a) < 1e-6 && path.getPoint(1).distanceTo(b) < 1e-6);
  // never dips under the floor
  for (let i = 0; i <= 50; i++) assert.ok(path.getPoint(i / 50).y > 0.02, 'cable stays above the floor');
  assert.ok(THREE);
});

// Dev only: draw the 3D drive scene without a GPU (flat-shaded, via three's SVG renderer) so its
// framing and shapes can be checked in an image. Not the real look: no reflections, textures or glow.
// Usage: node scripts/preview3d.mjs out.png [width] [aspect]
import { JSDOM } from 'jsdom';
import sharp from 'sharp';

const [, , out = 'preview3d.png', W = '900', aspectArg = '1.8'] = process.argv;
const dom = new JSDOM('<!doctype html><body></body>', { pretendToBeVisual: true });
globalThis.window = dom.window; globalThis.document = dom.window.document;
// canvases (text textures) get a do-nothing 2D context: textures don't show in this preview anyway
const noop = () => {};
const ctx2d = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 10 }) : k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop: noop }) : noop), set: () => true });
dom.window.HTMLCanvasElement.prototype.getContext = () => ctx2d;

const THREE = await import('three');
const { SVGRenderer } = await import('three/examples/jsm/renderers/SVGRenderer.js');
const { buildScene, VIEW } = await import('../src3d/drive-scene.js');

const width = +W, aspect = +aspectArg, height = Math.round(width / aspect);
const model = { tag: 'AHU-3 SUPPLY FAN', readout: '45.0 Hz', led: 'ok', motorLabel: '15 HP' };
const { root } = buildScene(model);
root.traverse((o) => { if (o.userData?.shadow) o.visible = false; });
const scene = new THREE.Scene();
scene.add(root, new THREE.AmbientLight(0xffffff, 0.45));
const key = new THREE.DirectionalLight(0xffffff, 0.75); key.position.set(6, 10, 8); scene.add(key);
const fill = new THREE.DirectionalLight(0xcfe3ff, 0.25); fill.position.set(-6, 4, 6); scene.add(fill);
const cam = new THREE.PerspectiveCamera(VIEW.fov, aspect, 0.1, 200);
cam.position.set(...VIEW.rest); cam.lookAt(new THREE.Vector3(...VIEW.look));
const r = new SVGRenderer();
r.setSize(width, height);
r.setClearColor(new THREE.Color(0x121821), 1);
r.render(scene, cam);
const svg = r.domElement.outerHTML.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
await sharp(Buffer.from(svg)).flatten({ background: "#121821" }).png().toFile(out);
console.log('wrote', out, width + 'x' + height);

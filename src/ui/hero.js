// The picture at the top of a drive's page. The drawing paints first; on capable phones the 3D scene
// loads after first paint and an idle moment, then fades in over it. The drawing stays underneath as
// the accessible version and comes back if the 3D context is lost.
import { decide3D, probeDevice, forcedMode, afterFirstPaint } from '../../caylor-ui/three/support.js';
import { driveArt, sceneModel } from './art.js';

let live = null; // { view, stage }

export function disposeHero() {
  if (live) { try { live.view.dispose(); } catch { /* already gone */ } live = null; }
}

/** @returns {HTMLElement} the stage element (drawing now, 3D later when allowed) */
export function driveHero(drive) {
  disposeHero();
  const stage = document.createElement('div');
  stage.className = 'stage3d hero-stage';
  stage.append(driveArt(drive));
  const model = sceneModel(drive);
  const forced = forcedMode();
  // Forced to the drawing (?3d=0): don't even create a test WebGL context.
  const gate = forced === '2d' ? decide3D({}, forced) : decide3D(probeDevice(), forced);
  stage.dataset.mode = gate.use3D ? '3d-pending' : '2d:' + gate.reason;
  if (gate.use3D) {
    afterFirstPaint()
      .then(() => import('../../3d/drive-scene.js'))
      .then((m) => {
        if (!stage.isConnected) return;
        disposeHero();
        const canvas = document.createElement('canvas');
        canvas.setAttribute('aria-hidden', 'true');
        stage.append(canvas);
        const view = m.mount(canvas, {
          model,
          onLost: () => { view.dispose(); canvas.remove(); stage.dataset.live = 'false'; stage.dataset.mode = '2d:context-lost'; live = null; },
        });
        live = { view, stage };
        view.firstFrame.then(() => { if (stage.isConnected) stage.dataset.live = 'true'; });
        stage.dataset.mode = '3d';
        if (location.search.includes('debug3d')) window.__scene3d = view;
      })
      .catch(() => { stage.dataset.mode = '2d:load-failed'; });
  }
  return stage;
}

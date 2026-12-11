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

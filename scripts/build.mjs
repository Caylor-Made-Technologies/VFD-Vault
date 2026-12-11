// Builds the generated files (committed, because a static host publishes the repo root as-is):
//   3d/drive-scene.js  the lazy 3D chunk (three.js tree-shaken in), loaded after first paint
//   ui/caylor-ui.css   caylor-ui tokens + base styles, copied from caylor-ui/ (do not edit there)
import { build } from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

mkdirSync('3d', { recursive: true });
mkdirSync('ui', { recursive: true });
await build({
  entryPoints: ['src3d/drive-scene.js'], bundle: true, format: 'esm', minify: true, target: 'es2020',
  outfile: '3d/drive-scene.js', legalComments: 'none', logLevel: 'warning',
  banner: { js: '/* VFD Vault 3D scene. Built from src3d/ with three.js (MIT, see THIRD_PARTY.md). */' },
});
const banner = (f) => `/* Generated from caylor-ui/${f} (caylor-ui ${readFileSync('caylor-ui/VERSION', 'utf8').trim()}). Edit the source, then npm run build. */\n`;
writeFileSync('ui/caylor-ui.css', banner('tokens.css + base.css') + readFileSync('caylor-ui/tokens.css', 'utf8') + '\n' + readFileSync('caylor-ui/base.css', 'utf8'));
const kb = (f) => (gzipSync(readFileSync(f)).length / 1024).toFixed(1);
console.log(`3D chunk: ${kb('3d/drive-scene.js')} KB gzip`);

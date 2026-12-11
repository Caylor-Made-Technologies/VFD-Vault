// One command for every check before a commit: npm run verify
// 1. The generated files (3D chunk, caylor-ui.css) match their sources.
// 2. All tests pass, with a coverage floor on the logic that holds people's data.
// 3. Sizes stay inside budget. Prints one table; exits non-zero if anything fails.
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const rows = [];
const row = (check, ok, detail) => rows.push({ check, result: ok ? 'pass' : 'FAIL', detail });
const gz = (f) => gzipSync(readFileSync(f)).length;

// 1. generated files are current
const gen = ['3d/drive-scene.js', 'ui/caylor-ui.css'];
const before = gen.map((f) => readFileSync(f, 'utf8'));
execFileSync(process.execPath, ['scripts/build.mjs'], { stdio: 'ignore' });
const stale = gen.filter((f, i) => readFileSync(f, 'utf8') !== before[i]);
row('Built files match their sources', !stale.length, stale.length ? `rebuilt ${stale.join(', ')}: commit them` : gen.join(', '));

// 2. tests + coverage floor on src/core and src/store.js
const tests = ['tests/js', 'tests/ui'].flatMap((d) => readdirSync(d).filter((f) => f.endsWith('.test.js')).map((f) => `${d}/${f}`));
const floor = { lines: 95, branches: 85, functions: 90 };
const r = spawnSync(process.execPath, ['--test', '--experimental-test-coverage',
  '--test-coverage-include=src/core/**', '--test-coverage-include=src/store.js',
  `--test-coverage-lines=${floor.lines}`, `--test-coverage-branches=${floor.branches}`, `--test-coverage-functions=${floor.functions}`,
  ...tests], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const out = r.stdout + r.stderr;
const num = (k) => +(out.match(new RegExp(`^# ${k} (\\d+)`, 'm'))?.[1] ?? NaN);
row('Tests', num('fail') === 0 && num('pass') > 0, `${num('pass')} passed, ${num('fail')} failed`);
const all = out.match(/# all files\s*\|\s*([\d.]+)\s*\|\s*([\d.]+)\s*\|\s*([\d.]+)/);
const cov = all ? { lines: +all[1], branches: +all[2], functions: +all[3] } : null;
row('Coverage of saved-data logic', !!cov && cov.lines >= floor.lines && cov.branches >= floor.branches && cov.functions >= floor.functions,
  cov ? `lines ${cov.lines}% / branches ${cov.branches}% / functions ${cov.functions}% (floor ${floor.lines}/${floor.branches}/${floor.functions})` : 'no report');

// 3. budgets
const chunk = gz('3d/drive-scene.js') / 1024;
row('3D chunk (loads after first paint)', chunk < 160, `${chunk.toFixed(1)} KB gzip (budget 160)`);
const first = ['index.html', 'app.css', 'ui/caylor-ui.css', 'src/app.js', 'src/store.js', 'src/ui/dom.js', 'src/ui/list.js', 'src/core/state.js', 'src/core/model.js'];
const firstKB = first.reduce((n, f) => n + gz(f), 0) / 1024;
row('First screen code', firstKB < 60, `${firstKB.toFixed(1)} KB gzip for the drive list (budget 60)`);

const w = Math.max(...rows.map((x) => x.check.length));
console.log('\nVFD Vault verify\n' + rows.map((x) => `${x.result === 'pass' ? '✓' : '✗'} ${x.check.padEnd(w)}  ${x.detail}`).join('\n') + '\n');
if (rows.some((x) => x.result !== 'pass')) {
  if (r.status) console.log(out.split('\n').filter((l) => /^not ok|coverage .* does not meet/.test(l)).join('\n'));
  process.exit(1);
}

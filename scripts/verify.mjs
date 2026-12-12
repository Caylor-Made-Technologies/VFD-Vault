// One command for every check before a commit: npm run verify
// 1. The generated files (3D chunk, caylor-ui.css) match their sources.
// 2. All tests pass, with a coverage floor on the data logic and the screens, and every file of the
//    logic that holds people's data (src/core) at 95% of lines or more.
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

// 2. tests + coverage floor on src/core, src/store.js and src/ui
const tests = ['tests/js', 'tests/ui'].flatMap((d) => readdirSync(d).filter((f) => f.endsWith('.test.js')).map((f) => `${d}/${f}`));
const floor = { lines: 95, branches: 85, functions: 90 };
const r = spawnSync(process.execPath, ['--test', '--experimental-test-coverage',
  '--test-coverage-include=src/core/**', '--test-coverage-include=src/store.js', '--test-coverage-include=src/license.js', '--test-coverage-include=src/ui/**', '--test-coverage-include=caylor-ui/vanilla/**',
  `--test-coverage-lines=${floor.lines}`, `--test-coverage-branches=${floor.branches}`, `--test-coverage-functions=${floor.functions}`,
  ...tests], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const out = r.stdout + r.stderr;
const num = (k) => +(out.match(new RegExp(`^# ${k} (\\d+)`, 'm'))?.[1] ?? NaN);
// Every test must pass: none failed, none cancelled (a crash mid-file), and the runner itself exited cleanly.
// A skipped or to-do test is a check that was switched off, so it fails the run too.
row('Tests', r.status === 0 && num('fail') === 0 && num('cancelled') === 0 && num('skipped') === 0 && num('todo') === 0 && num('pass') > 0,
  `${num('pass')} passed, ${num('fail')} failed, ${num('cancelled')} cancelled, ${num('skipped') + num('todo')} skipped`);
const all = out.match(/# all files\s*\|\s*([\d.]+)\s*\|\s*([\d.]+)\s*\|\s*([\d.]+)/);
const cov = all ? { lines: +all[1], branches: +all[2], functions: +all[3] } : null;
row('Coverage of data logic and screens', !!cov && cov.lines >= floor.lines && cov.branches >= floor.branches && cov.functions >= floor.functions,
  cov ? `lines ${cov.lines}% / branches ${cov.branches}% / functions ${cov.functions}% (floor ${floor.lines}/${floor.branches}/${floor.functions})` : 'no report');
// Each file under src/core: the report lists them indented under "core" until the next folder.
const coreRows = (out.split(/^#\s+core\s*\|.*$/m)[1] || '').split(/^#\s{1,2}\S+\s*\|\s*\|/m)[0];
const coreFiles = [...coreRows.matchAll(/^# {3}(\S+\.js)\s*\|\s*([\d.]+)/gm)].map((m) => [m[1], +m[2]]);
const thin = coreFiles.filter(([, l]) => l < 95);
// A file no test loads doesn't appear in the report at all, so compare against the folder itself.
const missing = readdirSync('src/core').filter((f) => f.endsWith('.js') && !coreFiles.some(([n]) => n === f));
row('Each data-logic file at 95% of lines', coreFiles.length > 0 && !thin.length && !missing.length,
  [thin.map(([f, l]) => `${f} ${l}%`).join(', '), missing.length ? `not tested: ${missing.join(', ')}` : ''].filter(Boolean).join('; ') || `${coreFiles.length} files in src/core`);

// 3. budgets
const chunk = gz('3d/drive-scene.js') / 1024;
row('3D chunk (loads after first paint)', chunk < 160, `${chunk.toFixed(1)} KB gzip (budget 160)`);
const first = ['index.html', 'app.css', 'ui/caylor-ui.css', 'src/app.js', 'src/store.js', 'src/ui/dom.js', 'src/ui/list.js', 'src/ui/reminders.js', 'src/ui/samples.js', 'src/core/state.js', 'src/core/model.js', 'caylor-ui/vanilla/ui.js', 'src/license.js', 'src/config.js', 'src/core/license.js'];
const firstKB = first.reduce((n, f) => n + gz(f), 0) / 1024;
row('First screen code', firstKB < 60, `${firstKB.toFixed(1)} KB gzip for the drive list (budget 60)`);

const w = Math.max(...rows.map((x) => x.check.length));
console.log('\nVFD Vault verify\n' + rows.map((x) => `${x.result === 'pass' ? '✓' : '✗'} ${x.check.padEnd(w)}  ${x.detail}`).join('\n') + '\n');
if (rows.some((x) => x.result !== 'pass')) {
  if (r.status) console.log(out.split('\n').filter((l) => /^not ok|coverage .* does not meet/.test(l)).join('\n'));
  process.exit(1);
}

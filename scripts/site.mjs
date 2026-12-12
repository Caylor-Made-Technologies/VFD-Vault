// Builds the website copy for Cloudflare Pages in dist/: the same files GitHub Pages publishes.
// The list of what stays out comes from _config.yml (GitHub Pages' own list), so both hosts match.
// Cloudflare Pages: build command `node scripts/site.mjs`, output directory `dist`.
import { readFileSync, rmSync, mkdirSync, cpSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const out = join(root, 'dist');
const listed = [...readFileSync(join(root, '_config.yml'), 'utf8').matchAll(/^\s*-\s*(\S+)\s*$/gm)].map((m) => m[1]);
// Never published on either host: build output, repo plumbing, and server source.
const skip = new Set([...listed, 'dist/', 'node_modules/', '.git/', '.github/', 'server/', '_config.yml', '.gitignore', '.DS_Store']);
const left = (p) => [...skip].some((s) => (s.endsWith('/') ? (p + '/').startsWith(s) : p === s));

rmSync(out, { recursive: true, force: true });
mkdirSync(out);
let n = 0;
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const rel = relative(root, full).split('\\').join('/');
    if (left(statSync(full).isDirectory() ? rel + '/' : rel) || left(rel)) continue;
    if (statSync(full).isDirectory()) walk(full);
    else if (!/\.md$/i.test(name) || rel.startsWith('fonts/')) { cpSync(full, join(out, rel)); n++; }
  }
})(root);
console.log(`dist/: ${n} files`);

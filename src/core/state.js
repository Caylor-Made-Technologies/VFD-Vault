// The whole saved record and its versions. Saved data carries `schemaVersion`; older versions are
// upgraded forward here (never backward), and data from a newer version of the app is left untouched.
import { cleanDrive, cleanText, LIMITS } from './model.js';

export const SCHEMA = 1;
export const THEMES = ['dark', 'light'];

export const emptyState = () => ({ schemaVersion: SCHEMA, drives: [], settings: { name: '', theme: 'dark' } });

export function cleanSettings(s) {
  const o = s && typeof s === 'object' ? s : {};
  return { name: cleanText(o.name, LIMITS.by), theme: THEMES.includes(o.theme) ? o.theme : 'dark' };
}

// Forward-only upgrades: MIGRATIONS[n] turns schema n into n + 1. None yet (1 is the first release).
const MIGRATIONS = {};

/**
 * Turns whatever was saved into a usable state.
 * @returns {{ state: object, tooNew?: boolean, dropped: number }}
 *   tooNew: saved by a newer app version; the caller must not save over it.
 *   dropped: drives that could not be read (kept out, never silently changed into something else).
 */
export function loadState(raw, now = Date.now()) {
  if (!raw || typeof raw !== 'object') return { state: emptyState(), dropped: 0 };
  let v = Number.isInteger(raw.schemaVersion) && raw.schemaVersion > 0 ? raw.schemaVersion : 1;
  if (v > SCHEMA) return { state: emptyState(), tooNew: true, dropped: 0 };
  let data = raw;
  while (v < SCHEMA) { data = MIGRATIONS[v](data); v++; }
  const drives = [], seen = new Set();
  let dropped = 0;
  for (const d of Array.isArray(data.drives) ? data.drives : []) {
    const c = cleanDrive(d, now);
    if (!c || seen.has(c.id)) { dropped++; continue; }
    seen.add(c.id);
    drives.push(c);
    if (drives.length >= LIMITS.drives) break;
  }
  return { state: { schemaVersion: SCHEMA, drives, settings: cleanSettings(data.settings) }, dropped };
}

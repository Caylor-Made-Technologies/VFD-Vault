// The whole saved record and its versions. Saved data carries `schemaVersion`; older versions are
// upgraded forward here (never backward), and data from a newer version of the app is left untouched.
import { cleanDrive, cleanText, LIMITS } from './model.js';

export const SCHEMA = 1;
export const THEMES = ['dark', 'light'];

export const emptyState = () => ({ schemaVersion: SCHEMA, drives: [], settings: { name: '', theme: 'dark' }, unreadable: [] });

/** How many unreadable records are kept aside (each exactly as it was found). */
export const KEEP_UNREADABLE = 5000;
/** Total size of kept-aside records, so restoring odd files over and over can't fill the phone. */
export const KEEP_UNREADABLE_BYTES = 20 * 1024 * 1024;

/**
 * Records that couldn't be read are never thrown away: they ride along in the saved record and in every
 * backup, untouched, so a later version of the app (or a person) can still recover them.
 * Only plain JSON survives a save, so anything else (a function, a cycle) is left out.
 */
export function keepAside(list, items) {
  const out = [], seen = new Set();
  let bytes = 0;
  for (const it of [...(Array.isArray(list) ? list : []), ...items]) {
    if (out.length >= KEEP_UNREADABLE) break;
    let text;
    try { text = JSON.stringify(it); } catch { continue; } // not JSON (a cycle): nothing that could be saved
    if (text === undefined || seen.has(text)) continue; // the same record twice is kept once
    if (bytes + text.length > KEEP_UNREADABLE_BYTES) continue; // over the budget: left where it came from
    bytes += text.length;
    seen.add(text);
    out.push(JSON.parse(text));
  }
  return out;
}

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
 *   dropped: drives that could not be read this time. They are kept aside in state.unreadable exactly as
 *     found (never silently changed into something else, never deleted).
 */
export function loadState(raw, now = Date.now()) {
  if (raw == null) return { state: emptyState(), dropped: 0 };
  if (typeof raw !== 'object' || Array.isArray(raw)) return { state: { ...emptyState(), unreadable: keepAside([], [raw]) }, dropped: 1 };
  let v = Number.isInteger(raw.schemaVersion) && raw.schemaVersion > 0 ? raw.schemaVersion : 1;
  if (v > SCHEMA) return { state: emptyState(), tooNew: true, dropped: 0 };
  let data = raw;
  while (v < SCHEMA) { data = MIGRATIONS[v](data); v++; }
  const drives = [], seen = new Set(), bad = [];
  const list = Array.isArray(data.drives) ? data.drives : data.drives == null ? [] : [data.drives];
  for (const d of list) {
    const c = drives.length < LIMITS.drives ? cleanDrive(d, now) : null;
    if (!c || seen.has(c.id)) { bad.push(d); continue; }
    seen.add(c.id);
    drives.push(c);
  }
  const unreadable = keepAside(Array.isArray(data.unreadable) ? data.unreadable : [], bad);
  return { state: { schemaVersion: SCHEMA, drives, settings: cleanSettings(data.settings), unreadable }, dropped: bad.length };
}

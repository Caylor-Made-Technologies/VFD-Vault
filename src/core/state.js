// The whole saved record and its versions. Saved data carries `schemaVersion`; older versions are
// upgraded forward here (never backward), and data from a newer version of the app is left untouched.
import { cleanDrive, cleanText, LIMITS } from './model.js';

export const SCHEMA = 2;
/** 'system' follows the phone's light or dark setting. */
export const THEMES = ['system', 'dark', 'light'];

export const emptyState = () => ({ schemaVersion: SCHEMA, drives: [], settings: { name: '', theme: 'dark', lastBackupAt: 0, agreedTo: '' }, unreadable: [] });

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
  const t = Number.isFinite(o.lastBackupAt) && o.lastBackupAt > 946684800000 && o.lastBackupAt < 4102444800000 ? Math.round(o.lastBackupAt) : 0;
  const agreedTo = typeof o.agreedTo === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.agreedTo) ? o.agreedTo : '';
  return { name: cleanText(o.name, LIMITS.by), theme: THEMES.includes(o.theme) ? o.theme : 'dark', lastBackupAt: t, agreedTo };
}

// Forward-only upgrades: MIGRATIONS[n] turns schema n into n + 1. A migration keeps the drives list the
// same length and order, so a drive that still can't be read is kept aside as it was originally found.
// 1 -> 2 (app 1.2.0): drives gain wiring/I-O rows, a fault log, checks against the drive and a critical
// flag; versions gain a label. All start empty, so nothing saved before changes meaning. The saved theme
// is kept. (Since 1.3.0 new installs start dark; Match this phone is still a choice in More.)
const MIGRATIONS = {
  1: (data) => ({ ...data, schemaVersion: 2, drives: data.drives.map((d) => (d && typeof d === 'object' && !Array.isArray(d) ? { io: [], faults: [], checks: [], critical: false, ...d } : d)) }),
};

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
  const asList = (x) => (Array.isArray(x) ? x : x == null ? [] : [x]);
  const found = asList(raw.drives);
  let data = { ...raw, drives: found };
  while (v < SCHEMA) { data = MIGRATIONS[v](data); v++; }
  const drives = [], seen = new Set(), bad = [];
  const list = asList(data.drives);
  for (let i = 0; i < list.length; i++) {
    const d = list[i];
    const c = drives.length < LIMITS.drives ? cleanDrive(d, now) : null;
    if (!c || seen.has(c.id)) { bad.push(i < found.length ? found[i] : d); continue; }
    seen.add(c.id);
    drives.push(c);
  }
  const unreadable = keepAside(Array.isArray(data.unreadable) ? data.unreadable : [], bad);
  return { state: { schemaVersion: SCHEMA, drives, settings: cleanSettings(data.settings), unreadable }, dropped: bad.length };
}

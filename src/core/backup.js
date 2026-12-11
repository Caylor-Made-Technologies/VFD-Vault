// Backup files. A backup is a JSON file the person saves and may later restore, on this phone or
// another. Restored files are treated as untrusted: every field is checked and capped, photos must be
// real image data, and nothing in the file is ever put into the page as HTML.
import { cleanDrive, LIMITS, faultOrder, keepNewest } from './model.js';
import { keepAside } from './state.js';

export const FORMAT = 'vfd-vault-backup';
// 2: drives carry wiring and I/O, a fault log, checks, version labels and the critical flag (app 1.2.0).
// Older apps refuse a version 2 file instead of quietly dropping those records.
export const FORMAT_VERSION = 2;
export const MAX_FILE_BYTES = 80 * 1024 * 1024;
export const MAX_PHOTO_CHARS = 4 * 1024 * 1024;
const PHOTO_RE = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
const ID_RE = /^[a-z0-9]{6,40}$/;

/** @param photos {Array<{id:string,dataUrl:string}>} */
export function makeBackup(state, photos = [], now = Date.now()) {
  const photoMap = {};
  for (const p of photos) if (ID_RE.test(p.id) && PHOTO_RE.test(p.dataUrl)) photoMap[p.id] = p.dataUrl;
  const out = { format: FORMAT, version: FORMAT_VERSION, app: 'VFD Vault', exportedAt: new Date(now).toISOString(), drives: state.drives, photos: photoMap };
  // Records this phone couldn't read go along untouched, so a backup never loses anything.
  if (state.unreadable?.length) out.unreadable = state.unreadable;
  return out;
}

/**
 * Reads a backup file's text.
 * @returns {{ ok: true, drives: object[], photos: Map<string,string>, skipped: number, unreadable: any[], exportedAt: string } | { ok: false, error: string }}
 *   unreadable: the skipped drives and any records the backup already kept aside, exactly as found.
 */
export function parseBackup(text, now = Date.now()) {
  if (typeof text !== 'string' || !text.trim()) return { ok: false, error: 'The file is empty.' };
  if (text.length > MAX_FILE_BYTES) return { ok: false, error: 'The file is too large to be a VFD Vault backup.' };
  let data;
  try { data = JSON.parse(text); } catch { return { ok: false, error: "That file isn't a VFD Vault backup (it couldn't be read)." }; }
  if (!data || typeof data !== 'object' || data.format !== FORMAT) return { ok: false, error: "That file isn't a VFD Vault backup." };
  if (!Number.isInteger(data.version) || data.version > FORMAT_VERSION) return { ok: false, error: 'This backup was made by a newer version of VFD Vault. Update the app, then try again.' };
  const photos = new Map();
  if (data.photos && typeof data.photos === 'object' && !Array.isArray(data.photos)) {
    for (const [id, url] of Object.entries(data.photos)) {
      if (ID_RE.test(id) && typeof url === 'string' && url.length <= MAX_PHOTO_CHARS && PHOTO_RE.test(url)) photos.set(id, url);
    }
  }
  const drives = [], seen = new Set(), bad = [];
  for (const d of Array.isArray(data.drives) ? data.drives : []) {
    const c = cleanDrive(d, now);
    if (!c || seen.has(c.id)) { bad.push(d); continue; }
    seen.add(c.id);
    drives.push(c);
  }
  const unreadable = keepAside(Array.isArray(data.unreadable) ? data.unreadable : [], bad);
  if (!drives.length && !unreadable.length) return { ok: false, error: 'That backup has no drives in it.' };
  return { ok: true, drives, photos, skipped: bad.length, unreadable, exportedAt: typeof data.exportedAt === 'string' ? data.exportedAt.slice(0, 40) : '' };
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Both lists combined by id, leaving out deleted ids; on a clash the newer edit wins (editedAt, else first list). */
function unionById(first = [], second = [], gone = new Set()) {
  const m = new Map();
  for (const x of [...first, ...second]) {
    if (gone.has(x.id)) continue;
    const had = m.get(x.id);
    if (!had || (x.editedAt || 0) > (had.editedAt || 0)) m.set(x.id, x);
  }
  return [...m.values()];
}

/**
 * Restores without losing anything: drives new to this phone are added; for a drive on both, the
 * settings histories are combined (no revision is ever dropped) and the newer details win.
 * @returns {{ drives: object[], added: number, updated: number, unchanged: number, full: number }}
 */
export function mergeDrives(current, incoming) {
  const byId = new Map(current.map((d) => [d.id, d]));
  let added = 0, updated = 0, unchanged = 0, full = 0;
  for (const inc of incoming) {
    const cur = byId.get(inc.id);
    if (!cur) {
      if (byId.size >= LIMITS.drives) { full++; continue; }
      byId.set(inc.id, inc); added++; continue;
    }
    const revs = new Map(cur.revisions.map((r) => [r.id, r]));
    for (const r of inc.revisions) if (!revs.has(r.id)) revs.set(r.id, r);
    const revisions = [...revs.values()].sort((a, b) => a.at - b.at).slice(-LIMITS.revisions);
    const newer = inc.updatedAt > cur.updatedAt ? inc : cur;
    const photos = [...new Set([...cur.photos, ...inc.photos])].slice(0, LIMITS.photos);
    // Faults and checks are kept from both copies, like versions are, so a restore never drops one, but
    // one deleted on either phone stays deleted. Wiring and the critical flag are one current picture of
    // the drive, so they follow the newer copy.
    const older = newer === inc ? cur : inc;
    const goneList = [...new Set([...(older.gone || []), ...(newer.gone || [])])].slice(-LIMITS.gone);
    const gone = new Set(goneList);
    const faults = keepNewest(unionById(newer.faults, older.faults, gone), LIMITS.faults).sort(faultOrder);
    const checks = unionById(newer.checks, older.checks, gone).sort((a, b) => a.at - b.at).slice(-LIMITS.checks);
    // Details (tag, motor, notes, critical...) and wiring each follow the copy where they were edited
    // last; when that isn't known (older data), the newer copy.
    const pick = (k) => ((inc[k] || 0) > (cur[k] || 0) ? inc : (cur[k] || 0) > (inc[k] || 0) ? cur : newer);
    const det = pick('detailsEditedAt'), wire = pick('ioEditedAt');
    const merged = { ...det, io: wire.io, ioEditedAt: wire.ioEditedAt, id: cur.id, revisions, photos, faults, checks, gone: goneList, sample: cur.sample && inc.sample, createdAt: Math.min(cur.createdAt, inc.createdAt), updatedAt: Math.max(cur.updatedAt, inc.updatedAt) };
    if (same(merged, cur)) unchanged++; else { byId.set(cur.id, merged); updated++; }
  }
  return { drives: [...byId.values()], added, updated, unchanged, full };
}

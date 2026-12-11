// The drive record and its settings history. Pure functions, no DOM and no storage, so they can be
// tested in Node. Records are never edited in place: every function returns a new object.
//
// A drive's settings are an append-only list of revisions. Each revision is a full snapshot of the
// parameters someone wrote down, with when, who and why. "Current settings" = the newest revision.

export const LIMITS = {
  drives: 2000, revisions: 500, params: 300, photos: 12,
  tag: 40, area: 60, brand: 40, model: 60, catalog: 60, serial: 60, firmware: 30, notes: 2000,
  motor: 16, successor: 60, code: 20, name: 60, value: 60, unit: 12, why: 300, by: 60,
};

export const SERVICE = { 'in-service': 'In service', spare: 'Spare on the shelf', retired: 'Retired' };
export const LIFECYCLE = { unknown: 'Not checked', active: 'Active', 'end-of-sale': 'End of sale announced', discontinued: 'Discontinued' };
export const MOTOR_FIELDS = [
  ['hp', 'HP'], ['kw', 'kW'], ['volts', 'Volts'], ['fla', 'FLA', 'A'], ['hz', 'Hz'], ['rpm', 'RPM'],
];

const ID_RE = /^[a-z0-9]{6,40}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function uid() {
  const r = new Uint8Array(8);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(r);
  else for (let i = 0; i < r.length; i++) r[i] = Math.floor(Math.random() * 256);
  return Date.now().toString(36) + [...r].map((b) => (b % 36).toString(36)).join('');
}

/** Plain one-line text: control characters removed, spaces collapsed, trimmed, capped. */
export function cleanText(v, max) {
  if (v == null) return '';
  let s = typeof v === 'number' && Number.isFinite(v) ? String(v) : typeof v === 'string' ? v : '';
  // eslint-disable-next-line no-control-regex
  s = s.replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim();
  return [...s].slice(0, max).join('');
}

/** Multi-line text (notes): keeps line breaks, drops other control characters. */
export function cleanNote(v, max) {
  if (typeof v !== 'string') return '';
  // eslint-disable-next-line no-control-regex
  const s = v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').replace(/\n{3,}/g, '\n\n').trim();
  return [...s].slice(0, max).join('');
}

const cleanDate = (v) => (typeof v === 'string' && DATE_RE.test(v) && !Number.isNaN(Date.parse(v + 'T00:00:00Z')) ? v : '');
const cleanTime = (v, fallback) => (Number.isFinite(v) && v > 946684800000 && v < 4102444800000 ? Math.round(v) : fallback);
const pick = (v, table, dflt) => (typeof v === 'string' && Object.hasOwn(table, v) ? v : dflt);

/** One parameter row. Rows with no value are dropped: a revision records what was written down. */
export function cleanParam(p) {
  if (!p || typeof p !== 'object') return null;
  const row = { code: cleanText(p.code, LIMITS.code), name: cleanText(p.name, LIMITS.name), value: cleanText(p.value, LIMITS.value), unit: cleanText(p.unit, LIMITS.unit) };
  if (!row.value || (!row.code && !row.name)) return null;
  return row;
}

/** The key that matches the same setting across revisions: the code, or the name when there's no code. */
export const paramKey = (p) => (p.code ? 'c:' + p.code.toLowerCase() : 'n:' + p.name.toLowerCase());

export function cleanParams(list) {
  const out = [], seen = new Set();
  for (const p of Array.isArray(list) ? list : []) {
    const row = cleanParam(p);
    if (!row) continue;
    const k = paramKey(row);
    if (seen.has(k)) continue; // first one wins; the editor warns about duplicates before saving
    seen.add(k);
    out.push(row);
    if (out.length >= LIMITS.params) break;
  }
  return out;
}

export function cleanRevision(r, now) {
  if (!r || typeof r !== 'object') return null;
  const id = typeof r.id === 'string' && ID_RE.test(r.id) ? r.id : null;
  if (!id) return null;
  return {
    id, at: cleanTime(r.at, now), by: cleanText(r.by, LIMITS.by), why: cleanText(r.why, LIMITS.why),
    template: cleanText(r.template, 20), params: cleanParams(r.params),
  };
}

/**
 * Checks and normalises one drive from anywhere (storage, a backup file, a form). Unknown fields are
 * dropped, text is capped, and broken parts are left out instead of failing the whole record.
 * Returns null when the record can't be a drive at all (no id or no tag).
 */
export function cleanDrive(raw, now = Date.now()) {
  if (!raw || typeof raw !== 'object') return null;
  const id = typeof raw.id === 'string' && ID_RE.test(raw.id) ? raw.id : null;
  const tag = cleanText(raw.tag, LIMITS.tag);
  if (!id || !tag) return null;
  const motorIn = raw.motor && typeof raw.motor === 'object' ? raw.motor : {};
  const motor = {};
  for (const [k] of MOTOR_FIELDS) { const v = cleanText(motorIn[k], LIMITS.motor); if (v) motor[k] = v; }
  const lc = raw.lifecycle && typeof raw.lifecycle === 'object' ? raw.lifecycle : {};
  const revs = [], seen = new Set();
  for (const r of Array.isArray(raw.revisions) ? raw.revisions : []) {
    const c = cleanRevision(r, now);
    if (c && !seen.has(c.id)) { seen.add(c.id); revs.push(c); }
  }
  revs.sort((a, b) => a.at - b.at);
  const photos = [...new Set((Array.isArray(raw.photos) ? raw.photos : []).filter((p) => typeof p === 'string' && ID_RE.test(p)))].slice(0, LIMITS.photos);
  const createdAt = cleanTime(raw.createdAt, now);
  return {
    id, tag,
    area: cleanText(raw.area, LIMITS.area),
    brand: cleanText(raw.brand, LIMITS.brand),
    model: cleanText(raw.model, LIMITS.model),
    catalog: cleanText(raw.catalog, LIMITS.catalog),
    serial: cleanText(raw.serial, LIMITS.serial),
    firmware: cleanText(raw.firmware, LIMITS.firmware),
    service: pick(raw.service, SERVICE, 'in-service'),
    lifecycle: { status: pick(lc.status, LIFECYCLE, 'unknown'), successor: cleanText(lc.successor, LIMITS.successor), checkedOn: cleanDate(lc.checkedOn) },
    motor,
    notes: cleanNote(raw.notes, LIMITS.notes),
    photos,
    revisions: revs.slice(-LIMITS.revisions),
    sample: raw.sample === true,
    createdAt,
    updatedAt: Math.max(createdAt, cleanTime(raw.updatedAt, createdAt)),
  };
}

/** A new drive from the details form. */
export function newDrive(fields, now = Date.now()) {
  return cleanDrive({ ...fields, id: uid(), revisions: [], photos: [], createdAt: now, updatedAt: now }, now);
}

/** New details for an existing drive (the settings history and photos are kept as they are). */
export function updateDetails(drive, fields, now = Date.now()) {
  const next = cleanDrive({ ...drive, ...fields, id: drive.id, revisions: drive.revisions, photos: drive.photos, createdAt: drive.createdAt, sample: drive.sample, updatedAt: now }, now);
  return next || drive;
}

export const currentRevision = (drive) => (drive?.revisions?.length ? drive.revisions[drive.revisions.length - 1] : null);
export const currentParams = (drive) => currentRevision(drive)?.params || [];

/** Same settings? Order doesn't matter; code case doesn't matter; values compare as written. */
export function sameParams(a, b) {
  if (a.length !== b.length) return false;
  const m = new Map(a.map((p) => [paramKey(p), p]));
  return b.every((p) => { const q = m.get(paramKey(p)); return q && q.value === p.value && q.name === p.name && q.unit === p.unit; });
}

/**
 * Saves a new settings snapshot. Returns { drive, changed: false } and the same drive when nothing
 * differs from the newest revision, so the history only holds real changes.
 */
export function addRevision(drive, { params, by, why, template }, now = Date.now()) {
  const clean = cleanParams(params);
  const prev = currentParams(drive);
  if (drive.revisions.length && sameParams(prev, clean)) return { drive, changed: false };
  if (!drive.revisions.length && !clean.length) return { drive, changed: false };
  const at = Math.max(now, (currentRevision(drive)?.at || 0) + 1);
  const rev = { id: uid(), at, by: cleanText(by, LIMITS.by), why: cleanText(why, LIMITS.why), template: cleanText(template, 20), params: clean };
  const revisions = [...drive.revisions, rev].slice(-LIMITS.revisions);
  return { drive: { ...drive, revisions, updatedAt: Math.max(now, drive.updatedAt + 1) }, changed: true };
}

/**
 * What changed between two snapshots, matched by parameter code (or name when there's no code).
 * kind: 'changed' | 'added' | 'removed' | 'same'. Rows keep the order of `after`, then removed rows.
 */
export function diffParams(before = [], after = []) {
  const old = new Map(before.map((p) => [paramKey(p), p]));
  const rows = [];
  for (const p of after) {
    const q = old.get(paramKey(p));
    old.delete(paramKey(p));
    if (!q) rows.push({ code: p.code, name: p.name, unit: p.unit, before: '', after: p.value, kind: 'added' });
    else rows.push({ code: p.code, name: p.name || q.name, unit: p.unit || q.unit, before: q.value, after: p.value, kind: q.value === p.value ? 'same' : 'changed' });
  }
  for (const q of old.values()) rows.push({ code: q.code, name: q.name, unit: q.unit, before: q.value, after: '', kind: 'removed' });
  return rows;
}

export const countChanges = (rows) => rows.filter((r) => r.kind !== 'same').length;

/** History newest first, each with how many settings it changed against the one before it. */
export function historySummary(drive) {
  const out = [];
  drive.revisions.forEach((r, i) => {
    const prev = i ? drive.revisions[i - 1].params : null;
    out.push({ rev: r, index: i, first: !prev, changes: prev ? countChanges(diffParams(prev, r.params)) : r.params.length });
  });
  return out.reverse();
}

/** Case-insensitive search over the fields a tech would type at the panel. */
export function searchDrives(drives, query) {
  const words = cleanText(query, 80).toLowerCase().split(' ').filter(Boolean);
  if (!words.length) return drives;
  return drives.filter((d) => {
    const hay = [d.tag, d.area, d.brand, d.model, d.catalog, d.serial, d.lifecycle.successor].join(' ').toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

const collator = typeof Intl !== 'undefined' ? new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }) : null;
const cmp = (a, b) => (collator ? collator.compare(a, b) : a < b ? -1 : a > b ? 1 : 0);

/** Drives grouped by area (blank area last), tags in natural order (VFD-2 before VFD-10). */
export function groupByArea(drives) {
  const groups = new Map();
  for (const d of drives) {
    const k = d.area || '';
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(d);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (!a ? 1 : !b ? -1 : cmp(a, b)))
    .map(([area, list]) => ({ area, drives: list.sort((x, y) => cmp(x.tag, y.tag)) }));
}

/** Lifecycle needs attention? 'alarm' discontinued, 'warn' end of sale, 'stale' not checked in a year. */
export function lifecycleFlag(drive, now = Date.now()) {
  const lc = drive.lifecycle;
  if (drive.service === 'retired') return null;
  if (lc.status === 'discontinued') return 'alarm';
  if (lc.status === 'end-of-sale') return 'warn';
  if (lc.status === 'active' && lc.checkedOn && now - Date.parse(lc.checkedOn + 'T00:00:00Z') > 365 * 864e5) return 'stale';
  return null;
}

/** Tags used by more than one drive (allowed, but worth a warning on the form). */
export function tagTaken(drives, tag, exceptId) {
  const t = cleanText(tag, LIMITS.tag).toLowerCase();
  return !!t && drives.some((d) => d.id !== exceptId && d.tag.toLowerCase() === t);
}

// The drive record and its settings history. Pure functions, no DOM and no storage, so they can be
// tested in Node. Records are never edited in place: every function returns a new object.
//
// A drive's settings are an append-only list of revisions. Each revision is a full snapshot of the
// parameters someone wrote down, with when, who and why. "Current settings" = the newest revision.

export const LIMITS = {
  drives: 2000, revisions: 500, params: 300, photos: 12,
  tag: 40, area: 60, brand: 40, model: 60, catalog: 60, serial: 60, firmware: 30, notes: 2000,
  motor: 16, successor: 60, code: 20, name: 60, value: 60, unit: 12, why: 300, by: 60,
  io: 80, point: 30, func: 60, ioNote: 80, faults: 300, faultCode: 30, faultNote: 300, checks: 100, checkNote: 300, gone: 2000, diffs: 60,
};

/** What a saved version was: field practice names backups by status (as found, as left, and so on). */
export const VERSION_LABELS = { '': 'No label', 'as-found': 'As found', 'as-left': 'As left', commissioned: 'Commissioned', 'after-tune': 'After tuning', 'pre-upgrade': 'Before an upgrade' };
/** Kinds of wiring and I/O row. */
export const IO_KINDS = { terminal: 'Terminal', switch: 'Switch or jumper', comms: 'Comms setting' };
/** When a fault happened. */
export const FAULT_WHEN = { '': 'Not noted', start: 'Starting', run: 'Running', stop: 'Stopping', idle: 'Stopped or idle', power: 'Power-up' };
/** How often a drive should be checked against its record: critical drives quarterly, the rest yearly. */
export const CHECK_DAYS = { critical: 91, normal: 365 };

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

// A real calendar day only: 2026-02-30 is refused, not rolled over to March.
const cleanDate = (v) => {
  if (typeof v !== 'string' || !DATE_RE.test(v)) return '';
  const t = Date.parse(v + 'T00:00:00Z');
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === v ? v : '';
};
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
    template: cleanText(r.template, 20), label: pick(r.label, VERSION_LABELS, ''), params: cleanParams(r.params),
  };
}

const okId = (v) => typeof v === 'string' && ID_RE.test(v);
/** Fault log order: newest day first; same day, last logged first. */
export const faultOrder = (a, b) => (b.on || '').localeCompare(a.on || '') || b.at - a.at;
/** Over the limit, drop the entries that were logged longest ago (by when they were written, not their date). */
export const keepNewest = (list, max) => (list.length <= max ? list : [...list].sort((a, b) => b.at - a.at).slice(0, max));

const dedupe = (list, max, clean) => {
  const out = [], seen = new Set();
  for (const x of Array.isArray(list) ? list : []) {
    const c = clean(x);
    if (!c || seen.has(c.id)) continue;
    seen.add(c.id); out.push(c);
    if (out.length >= max) break;
  }
  return out;
};

/** One wiring / I-O row: a terminal, a switch or jumper position, or a comms setting. */
export function cleanIo(r) {
  if (!r || typeof r !== 'object' || !okId(r.id)) return null;
  const row = { id: r.id, kind: pick(r.kind, IO_KINDS, 'terminal'), point: cleanText(r.point, LIMITS.point), func: cleanText(r.func, LIMITS.func), note: cleanText(r.note, LIMITS.ioNote) };
  return row.point || row.func || row.note ? row : null;
}

/** One fault from the drive's fault history. */
export function cleanFault(f, now = Date.now()) {
  if (!f || typeof f !== 'object' || !okId(f.id)) return null;
  const row = { id: f.id, on: cleanDate(f.on), code: cleanText(f.code, LIMITS.faultCode), when: pick(f.when, FAULT_WHEN, ''), note: cleanNote(f.note, LIMITS.faultNote), by: cleanText(f.by, LIMITS.by), at: cleanTime(f.at, now) };
  // When the entry was last changed, so a restore keeps the newer edit of the same fault.
  // Capped at a day ahead, so a phone whose clock is wrong can't win every later edit.
  row.editedAt = Math.min(Math.max(row.at, cleanTime(f.editedAt, row.at)), now + 864e5);
  return row.code || row.note ? row : null;
}

/** One check of the record against the drive itself (after a swap, a restore, or on schedule). */
export function cleanCheck(c, now = Date.now()) {
  if (!c || typeof c !== 'object' || !okId(c.id)) return null;
  const n = (v) => (Number.isInteger(v) && v >= 0 && v <= LIMITS.params ? v : 0);
  const at = cleanTime(c.at, null);
  if (at == null) return null;
  const diffs = (Array.isArray(c.diffs) ? c.diffs : []).slice(0, LIMITS.diffs).map((x) => (x && typeof x === 'object'
    ? { code: cleanText(x.code, LIMITS.code), name: cleanText(x.name, LIMITS.name), record: cleanText(x.record, LIMITS.value), seen: cleanText(x.seen, LIMITS.value) }
    : null)).filter((x) => x && (x.code || x.name));
  return {
    id: c.id, at, by: cleanText(c.by, LIMITS.by), checked: n(c.checked), different: n(c.different), skipped: n(c.skipped),
    note: cleanText(c.note, LIMITS.checkNote), revision: okId(c.revision) ? c.revision : '',
    // What was found different, and what was done about it: 'drive' = saved what the drive shows as a new
    // version; 'record' = the record is right and the drive is to be set back; '' = nothing different.
    diffs, kept: diffs.length || c.different ? pick(c.kept, { drive: 1, record: 1 }, '') : '',
  };
}

/** A check that looked at at least 8 in 10 of the settings. Only these restart the check schedule. */
export const fullCheck = (c) => c.checked >= 1 && c.checked >= Math.ceil(0.8 * (c.checked + c.skipped));

/** Ids of faults and checks that were deleted, kept so a restore from an older backup doesn't bring them back. */
const cleanGone = (list) => [...new Set((Array.isArray(list) ? list : []).filter(okId))].slice(-LIMITS.gone);
const notGone = (gone) => { const g = new Set(gone); return (x) => !g.has(x.id); };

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
  const gone = cleanGone(raw.gone);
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
    critical: raw.critical === true,
    io: dedupe(raw.io, LIMITS.io, cleanIo),
    faults: keepNewest(dedupe(raw.faults, Infinity, (f) => cleanFault(f, now)).filter(notGone(gone)), LIMITS.faults).sort(faultOrder),
    checks: dedupe(raw.checks, Infinity, (c) => cleanCheck(c, now)).filter(notGone(gone)).sort((a, b) => a.at - b.at).slice(-LIMITS.checks),
    gone,
    // When the details and the wiring were last edited, so a restore keeps each one's newer edit
    // separately (logging a fault on another phone must not roll back wiring changed here). 0 = not known.
    detailsEditedAt: Math.min(cleanTime(raw.detailsEditedAt, 0), now + 864e5),
    ioEditedAt: Math.min(cleanTime(raw.ioEditedAt, 0), now + 864e5),
    sample: raw.sample === true,
    createdAt,
    updatedAt: Math.max(createdAt, cleanTime(raw.updatedAt, createdAt)),
  };
}

/** A new drive from the details form. */
export function newDrive(fields, now = Date.now()) {
  return cleanDrive({ ...fields, id: uid(), revisions: [], photos: [], io: [], faults: [], checks: [], createdAt: now, updatedAt: now }, now);
}

/** New details for an existing drive (the settings history and photos are kept as they are). */
export function updateDetails(drive, fields, now = Date.now()) {
  const next = cleanDrive({ ...drive, ...fields, id: drive.id, revisions: drive.revisions, photos: drive.photos, io: drive.io, faults: drive.faults, checks: drive.checks, gone: drive.gone, ioEditedAt: drive.ioEditedAt, createdAt: drive.createdAt, sample: drive.sample, updatedAt: now, detailsEditedAt: now }, now);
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
export function addRevision(drive, { params, by, why, template, label }, now = Date.now()) {
  const clean = cleanParams(params);
  const prev = currentParams(drive);
  if (drive.revisions.length && sameParams(prev, clean)) return { drive, changed: false };
  if (!drive.revisions.length && !clean.length) return { drive, changed: false };
  const at = Math.max(now, (currentRevision(drive)?.at || 0) + 1);
  const rev = { id: uid(), at, by: cleanText(by, LIMITS.by), why: cleanText(why, LIMITS.why), template: cleanText(template, 20), label: pick(label, VERSION_LABELS, ''), params: clean };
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

/** Replace a drive's wiring / I-O list (cleaned, capped). */
export function setIo(drive, rows, now = Date.now()) {
  return { ...drive, io: dedupe(rows, LIMITS.io, cleanIo), ioEditedAt: now, updatedAt: Math.max(now, drive.updatedAt + 1) };
}

/** Add or replace one fault (matched by id). Newest first. */
export function putFault(drive, fault, now = Date.now()) {
  const f = cleanFault({ ...fault, at: fault.at || now, editedAt: now }, now);
  if (!f) return drive;
  const faults = keepNewest([f, ...drive.faults.filter((x) => x.id !== f.id)], LIMITS.faults).sort(faultOrder);
  return { ...drive, faults, updatedAt: Math.max(now, drive.updatedAt + 1) };
}

export function removeFault(drive, id, now = Date.now()) {
  if (!drive.faults.some((f) => f.id === id)) return drive;
  return { ...drive, faults: drive.faults.filter((f) => f.id !== id), gone: cleanGone([...(drive.gone || []), id]), updatedAt: Math.max(now, drive.updatedAt + 1) };
}

/** Faults by code, most frequent first: [{ code, count, last }]. A code that keeps coming back is worth a look. */
export function faultCounts(drive) {
  const m = new Map();
  for (const f of drive.faults) {
    if (!f.code) continue;
    const k = f.code.toUpperCase();
    const e = m.get(k) || { code: f.code, count: 0, last: '' };
    e.count++; if ((f.on || '') > e.last) e.last = f.on || '';
    m.set(k, e);
  }
  return [...m.values()].sort((a, b) => b.count - a.count || b.last.localeCompare(a.last));
}

/** Record a check against the drive. */
export function addCheck(drive, check, now = Date.now()) {
  const c = cleanCheck({ ...check, id: check.id || uid(), at: now }, now);
  if (!c) return drive;
  return { ...drive, checks: [...drive.checks.filter((x) => x.id !== c.id), c].sort((a, b) => a.at - b.at).slice(-LIMITS.checks), updatedAt: Math.max(now, drive.updatedAt + 1) };
}

/** The newest check, leaving out any stamped in the future (a phone with a wrong clock). */
export const lastCheck = (drive, now = Date.now()) => (drive.checks || []).filter((c) => c.at <= now + 864e5).at(-1) || null;

/**
 * Is a check against the drive due? Only for in-service drives with saved settings.
 * Counts from the last check, or from when settings were first written down.
 * @returns {{ due: boolean, days: number, since: number } | null} days: the interval; since: start time.
 */
export function checkDue(drive, now = Date.now()) {
  if (drive.service !== 'in-service' || !drive.revisions.length) return null;
  const days = drive.critical ? CHECK_DAYS.critical : CHECK_DAYS.normal;
  // A check stamped in the future (a phone with a wrong clock) doesn't count, so it can't mute the reminder.
  // A partial check (under 80% of the settings looked at) doesn't restart the clock.
  const last = drive.checks.filter((c) => c.at <= now + 864e5 && fullCheck(c)).at(-1);
  const since = last?.at ?? drive.revisions[0].at;
  return { due: now - since > days * 864e5, days, since };
}

/**
 * Does the value read off the drive match the value on record? Equal as written (any case), or equal as
 * numbers: 60 and 60.0, 1,5 and 1.5, and "10 s" and 10 (a unit typed after the number is ignored).
 */
const NUM_UNIT = /^([-+]?(?:\d+(?:[.,]\d*)?|[.,]\d+))\s*([A-Za-z%°/]{0,8})$/;
const asNumber = (v) => {
  const m = NUM_UNIT.exec(v);
  // "1,000" could be a thousand or 1.000: too unsure to call equal to anything but itself.
  if (!m || /,\d{3}$/.test(m[1])) return null;
  return { n: Number(m[1].replace(',', '.')), unit: m[2].toLowerCase() };
};
/** unit: the unit on record for this setting, so "10 min" read off the drive doesn't match a record of 10 s. */
export function sameValue(a, b, unit = '') {
  const x = cleanText(a, LIMITS.value), y = cleanText(b, LIMITS.value);
  if (x.toLowerCase() === y.toLowerCase()) return true;
  const nx = asNumber(x), ny = asNumber(y);
  if (!nx || !ny || nx.n !== ny.n) return false;
  // Two different units written out (10 s and 10 min) are not the same setting.
  const recordUnit = ny.unit || cleanText(unit, LIMITS.unit).toLowerCase();
  return !nx.unit || !recordUnit || nx.unit === recordUnit;
}

const HEADER_WORDS = /^(no\.?|#|code|param(eter)?s?( no\.?| number| code)?|number|id|name|description|value|setting|data|current|unit|units|tag)$/i;
const MAX_LINE = 240;

/** Split one line on sep, outside double quotes ("" inside quotes is one quote).
 *  spaced: only a comma followed by a space splits, so "P042, Accel, 10,5, s" keeps 10,5 as one value. */
function splitCsv(line, sep, spaced = false) {
  const out = []; let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === sep && (!spaced || /\s/.test(line[i + 1] || ''))) { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out.map((c) => c.trim());
}

/** Which separator the line uses: tab, then semicolon, then comma, each counted outside quotes.
 *  A comma between two digits (10,5) is a decimal comma, not a separator. */
function pickSeparator(line) {
  let q = false, semi = false, commas = 0, decimalOnly = true;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') q = !q;
    else if (!q && ch === '\t') return '\t';
    else if (!q && ch === ';') semi = true;
    else if (!q && ch === ',') { commas++; if (!(/\d/.test(line[i - 1] || '') && /\d/.test(line[i + 1] || ''))) decimalOnly = false; }
  }
  if (semi) return ';';
  // "P041 Accel 10,5 s" has one comma between digits in a line of words: a decimal comma.
  return commas && (!decimalOnly || commas > 1 || !/\s/.test(line)) ? ',' : null;
}

/** "P041 Accel Time 1 10.0 s": first word is the number, the last number is the value, then an optional unit. */
function parseWords(line) {
  const w = line.split(/\s+/);
  if (w.length < 2) return null;
  let unit = '';
  if (w.length >= 3 && /^[A-Za-z%°/]{1,8}$/.test(w[w.length - 1])) unit = w.pop();
  const value = w.pop();
  if (!/^[-+]?(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(value)) return null;
  const code = w.shift();
  if (!code) return null;
  return { code, name: w.join(' '), value, unit };
}

/**
 * Parses a pasted list of settings (from a spreadsheet, drive software export or typed notes).
 * Columns split by tab, semicolon or comma: 2 columns = number, value; 3 = number, name, value;
 * 4 or more = number, name, value, unit. Without separators: "P041 Accel Time 1 10.0 s".
 * A header row (Code, Name, Value...) is skipped. Lines are cut at 240 characters so one odd line
 * can't hold up the phone.
 * @returns {{ rows: Array<{code,name,value,unit}>, skipped: number, repeated: number }}
 */
export function parseParamList(text) {
  const rows = [];
  let skipped = 0, repeated = 0;
  const seen = new Map();
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim().slice(0, MAX_LINE);
    if (!line) continue;
    // Past the limit, the rest is counted as not used rather than dropped without a word.
    if (rows.length >= LIMITS.params || i >= LIMITS.params * 3) { skipped++; continue; }
    let r = null;
    const sep = pickSeparator(line);
    if (sep) {
      // A comma list written with ", " between columns may also hold decimal commas (10,5).
      const c = splitCsv(line, sep, sep === ',' && /,\s/.test(line) && /\d,\d/.test(line));
      // Two columns: number and value, or a name and value when the first column has no digit ("Accel, 10").
      if (c.length === 2) r = /\d/.test(c[0]) ? { code: c[0], name: '', value: c[1], unit: '' } : { code: '', name: c[0], value: c[1], unit: '' };
      else if (c.length === 3) r = { code: c[0], name: c[1], value: c[2], unit: '' };
      else if (c.length >= 4) r = { code: c[0], name: c[1], value: c[2], unit: c[3] };
    } else {
      r = parseWords(line);
    }
    // A header row: the first cells are column names, not a parameter.
    if (r) r.code = r.code.replace(/\s*[:=]+$/, '');
    if (r && rows.length === 0 && HEADER_WORDS.test((r.code || r.name).trim()) && (HEADER_WORDS.test(r.value.trim()) || HEADER_WORDS.test(r.name.trim()))) continue;
    const c = r && r.code.length <= LIMITS.code ? cleanParam(r) : null;
    if (!c || !c.code && !c.name) { skipped++; continue; }
    const key = (c.code || c.name).toLowerCase();
    if (seen.has(key)) { rows[seen.get(key)] = c; repeated++; continue; }
    seen.set(key, rows.length);
    rows.push(c);
  }
  return { rows, skipped, repeated };
}

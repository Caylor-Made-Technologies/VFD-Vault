// Spreadsheet export: one row per current setting, so a plant can sort and filter every drive's
// settings in Excel. Cells that a spreadsheet would run as a formula are made plain text first.
import { currentRevision, SERVICE, LIFECYCLE, VERSION_LABELS } from './model.js';

/** One CSV cell. Text starting with = + @ tab or return (or - not followed by a number) gets a ' so it can't run as a formula. */
export function csvCell(v) {
  let s = v == null ? '' : String(v);
  if (/^[=+@\t\r]/.test(s) || /^-(?![\d.])/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

export const HEADER = ['Tag', 'Area', 'Brand', 'Model', 'Catalog number', 'Serial', 'Firmware', 'Status', 'Lifecycle', 'Successor', 'Lifecycle checked',
  'Parameter', 'Name', 'Value', 'Unit', 'Settings saved', 'Saved by', 'Why', 'Version label', 'Critical'];

const pad = (n) => String(n).padStart(2, '0');
export const localStamp = (t) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };

export function drivesToCSV(drives, stamp = localStamp) {
  const lines = [HEADER.map(csvCell).join(',')];
  for (const d of drives) {
    const base = [d.tag, d.area, d.brand, d.model, d.catalog, d.serial, d.firmware, SERVICE[d.service], LIFECYCLE[d.lifecycle.status], d.lifecycle.successor, d.lifecycle.checkedOn];
    const rev = currentRevision(d);
    const crit = d.critical ? 'Yes' : '';
    if (!rev || !rev.params.length) { lines.push([...base, '', '', '', '', '', '', '', '', crit].map(csvCell).join(',')); continue; }
    for (const p of rev.params) lines.push([...base, p.code, p.name, p.value, p.unit, stamp(rev.at), rev.by, rev.why, rev.label ? VERSION_LABELS[rev.label] : '', crit].map(csvCell).join(','));
  }
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

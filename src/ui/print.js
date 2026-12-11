// One-page settings sheets to print (or save as PDF) and keep at the panel, each with a QR code that
// opens the drive in VFD Vault on the phone that saved it, plus a small cut-out label for the door.
import qrcode from '../../vendor/qrcode.mjs';
import { currentRevision, groupByArea, SERVICE, LIFECYCLE, MOTOR_FIELDS, IO_KINDS } from '../core/model.js';
import { h, icon, Button, EmptyState, screenHead, fmtDateTime, fmtDate, fmtDay, plural } from './dom.js';

const NS = 'http://www.w3.org/2000/svg';
const IO_PRINT = 12;

export function driveUrl(id, loc = location) {
  return `${loc.origin}${loc.pathname}#/drive/${id}`;
}

/** A QR code as SVG (dark squares merged per row, so it stays small and prints crisply). */
export function qrSvg(text, label) {
  const q = qrcode(0, 'M');
  q.addData(text);
  q.make();
  const n = q.getModuleCount(), quiet = 4, size = n + quiet * 2;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
  svg.setAttribute('class', 'qr');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', label);
  svg.setAttribute('shape-rendering', 'crispEdges');
  const bg = document.createElementNS(NS, 'rect');
  bg.setAttribute('width', size); bg.setAttribute('height', size); bg.setAttribute('fill', '#ffffff');
  svg.append(bg);
  let d = '';
  for (let r = 0; r < n; r++) {
    let c = 0;
    while (c < n) {
      if (!q.isDark(r, c)) { c++; continue; }
      let e = c;
      while (e < n && q.isDark(r, e)) e++;
      d += `M${c + quiet} ${r + quiet}h${e - c}v1h${c - e}z`;
      c = e;
    }
  }
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', d); p.setAttribute('fill', '#000000');
  svg.append(p);
  return svg;
}

function sheet(d, printedAt) {
  const rev = currentRevision(d);
  const facts = [['Area', d.area], ['Brand', d.brand], ['Model', d.model], ['Catalog no.', d.catalog], ['Serial', d.serial], ['Firmware', d.firmware], ['Status', SERVICE[d.service]],
    ['Lifecycle', LIFECYCLE[d.lifecycle.status] + (d.lifecycle.checkedOn ? ` (checked ${fmtDay(d.lifecycle.checkedOn)})` : '')], ['Replacement', d.lifecycle.successor]].filter(([, v]) => v);
  const motor = MOTOR_FIELDS.filter(([k]) => d.motor[k]).map(([k, label, unit]) => `${label} ${d.motor[k]}${unit ? ' ' + unit : ''}`).join(' · ');
  const url = driveUrl(d.id);
  return h('article', { class: 'sheet-page', 'aria-label': `Settings sheet for ${d.tag}` },
    h('header', { class: 'sp-head' },
      h('div', { class: 'sp-brand' }, h('img', { src: 'assets/mark-print.svg', alt: '', width: '28', height: '28' }), h('span', {}, 'VFD VAULT · Drive settings sheet')),
      h('span', { class: 'sp-printed' }, 'Printed ' + fmtDate(printedAt))),
    h('div', { class: 'sp-top' },
      h('div', { class: 'sp-id' },
        h('h2', { class: 'sp-tag' }, d.tag),
        h('dl', { class: 'sp-facts' }, ...facts.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])),
        motor ? h('p', { class: 'sp-motor' }, h('strong', {}, 'Motor: '), motor) : null),
      h('figure', { class: 'sp-qr' }, qrSvg(url, `QR code that opens ${d.tag} in VFD Vault`), h('figcaption', {}, 'Scan to open this drive in VFD Vault on the phone that saved it'))),
    rev && rev.params.length
      ? h('table', { class: 'sp-table' },
        h('caption', {}, `Settings · version ${d.revisions.length} · saved ${fmtDateTime(rev.at)}${rev.by ? ' by ' + rev.by : ''}`),
        h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Parameter'), h('th', { scope: 'col' }, 'Name'), h('th', { scope: 'col' }, 'Value'), h('th', { scope: 'col' }, 'Unit'))),
        h('tbody', {}, ...rev.params.map((p) => h('tr', {}, h('td', { class: 'code' }, p.code), h('td', {}, p.name), h('td', { class: 'val' }, p.value), h('td', {}, p.unit)))))
      : h('p', { class: 'sp-none' }, 'No settings recorded yet.'),
    rev?.why ? h('p', { class: 'sp-why' }, 'Reason for last change: ', rev.why) : null,
    // Wiring is what gets lost after the settings when a drive is swapped, so it goes on the door too.
    d.io.length ? h('table', { class: 'sp-table sp-io' },
      h('caption', {}, 'Wiring and I/O' + (d.io.length > IO_PRINT ? ` (first ${IO_PRINT} of ${d.io.length}; the rest are in the app)` : '')),
      h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Terminal / setting'), h('th', { scope: 'col' }, 'Function'), h('th', { scope: 'col' }, 'Note'))),
      h('tbody', {}, ...d.io.slice(0, IO_PRINT).map((r) => h('tr', {}, h('td', { class: 'code' }, r.point || IO_KINDS[r.kind]), h('td', {}, r.func), h('td', {}, r.note))))) : null,
    d.notes ? h('p', { class: 'sp-notes' }, h('strong', {}, 'Notes: '), d.notes) : null,
    h('div', { class: 'sp-label', 'aria-label': `Cut-out door label for ${d.tag}` },
      qrSvg(url, `QR code for the door label of ${d.tag}`),
      h('div', {}, h('strong', {}, d.tag), h('span', {}, 'Settings on file in VFD Vault'), h('span', {}, [d.brand, d.model].filter(Boolean).join(' ')))),
    h('footer', { class: 'sp-foot' }, 'A record kept by the plant, not the drive maker’s documentation. Check values against the drive before relying on them. Caylor Made Technologies · Hereford, TX'));
}

export function printView(app, drives) {
  const all = !drives;
  const list = all ? groupByArea(app.state.drives).flatMap((g) => g.drives) : drives;
  const back = all ? { href: '#/', label: 'All drives' } : { href: `#/drive/${list[0].id}`, label: list[0].tag };
  const root = h('div', { class: 'stack print-screen' }, screenHead({ title: all ? 'Print all sheets' : 'Print sheet', sub: all ? plural(list.length, 'drive') + ', one page each' : list[0].tag, back }));
  if (!list.length) {
    root.append(EmptyState({ title: 'No drives to print', body: 'Add a drive first.', action: { label: 'Add a drive', href: '#/new' } }));
    return { title: 'Print', node: root };
  }
  const print = Button({ label: all ? `Print ${plural(list.length, 'sheet')}` : 'Print or save as PDF', variant: 'primary', block: true, icon: icon('print', 20), onClick: () => window.print() });
  root.append(h('div', { class: 'no-print stack-tight' }, print,
    h('p', { class: 'hint' }, 'Tape the sheet inside the panel door, or cut out the small label at the bottom. The QR code opens the drive on the phone that saved it. Keep a backup too (More, Download backup).')));
  const now = Date.now();
  root.append(h('div', { class: 'sheets' }, ...list.map((d) => sheet(d, now))));
  return { title: all ? 'Print all sheets' : `Print ${list[0].tag}`, node: root };
}

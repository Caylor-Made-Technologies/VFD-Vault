// Small shared UI helpers. All text goes in with textContent (through h()), never innerHTML, so
// anything a person types or a backup file holds is always shown as plain text.
import { h, Button, Sheet, closeSheets, anySheetDirty } from '../../caylor-ui/vanilla/ui.js';

export { h, Button, Sheet, closeSheets, anySheetDirty };
export { Card, EmptyState, ErrorState, Skeleton } from '../../caylor-ui/vanilla/ui.js';

const SVG = 'http://www.w3.org/2000/svg';
const PATHS = {
  plus: 'M12 5v14M5 12h14',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-3.5-3.5',
  chevron: 'M9 6l6 6-6 6',
  back: 'M15 6l-6 6 6 6',
  history: 'M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4M12 8v4l3 2',
  print: 'M7 9V4h10v5M7 17H5a1 1 0 0 1-1-1v-5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v5a1 1 0 0 1-1 1h-2M7 14h10v6H7z',
  edit: 'M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4',
  sliders: 'M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 11a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
  download: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  upload: 'M12 20V9M7 14l5-5 5 5M5 4h14',
  table: 'M4 5h16v14H4zM4 10h16M4 15h16M10 5v14',
  gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM19 12l2-1-1-3-2 .2-1.4-1.4L17 4.8 14 4l-1 2h-2l-1-2-3 .8.2 2L5.8 8.2 4 8l-1 3 2 1v0l-2 1 1 3 2-.2 1.4 1.4L7.2 19l3 .8 1-2h2l1 2 3-.8-.2-2 1.4-1.4 2 .2 1-3z',
  bolt: 'M13 3L5 14h6l-1 7 8-11h-6z',
  alert: 'M12 4l9 16H3zM12 10v4M12 17v.5',
  check: 'M5 12l5 5 9-10',
  qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2',
  sample: 'M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3',
};

/** A line icon (decorative: hidden from screen readers; buttons carry their own label). */
export function icon(name, size = 20) {
  const s = document.createElementNS(SVG, 'svg');
  s.setAttribute('width', size); s.setAttribute('height', size); s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false'); s.setAttribute('class', 'ico');
  const p = document.createElementNS(SVG, 'path');
  p.setAttribute('d', PATHS[name] || PATHS.bolt);
  p.setAttribute('fill', 'none'); p.setAttribute('stroke', 'currentColor'); p.setAttribute('stroke-width', '2');
  p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round');
  s.append(p);
  return s;
}

/** The VFD Vault mark (same drawing as assets/mark.svg), for the header. */
export function mark(size = 36) {
  const img = h('img', { src: 'assets/mark.svg', width: size, height: size, alt: '', class: 'mark' });
  return img;
}

export const fmtDate = (t) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
export const fmtDateTime = (t) => new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
export const fmtDay = (iso) => (iso ? new Date(iso + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '');

/** Relative day words for recent times ("Today", "Yesterday", "3 days ago"), else the date. */
export function ago(t, now = Date.now()) {
  const day = (x) => { const d = new Date(x); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const n = Math.round((day(now) - day(t)) / 864e5);
  if (n <= 0) return 'Today';
  if (n === 1) return 'Yesterday';
  if (n < 7) return `${n} days ago`;
  return fmtDate(t);
}

/** "today", "yesterday", "3 days ago" or "on Dec 1, 2026", to follow a verb. */
export function agoPhrase(t, now = Date.now()) {
  const a = ago(t, now);
  return a === 'Today' || a === 'Yesterday' ? a.toLowerCase() : /ago$/.test(a) ? a : 'on ' + a;
}

export const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

/** A form field: label above the control, optional hint below, all tied together for screen readers. */
let fieldSeq = 0;
export function field(label, control, { hint, required, wide } = {}) {
  const id = control.id || (control.id = 'f' + (++fieldSeq));
  const wrap = h('div', { class: 'field' + (wide ? ' field-wide' : '') }, h('label', { for: id }, label, required ? h('span', { class: 'req', 'aria-hidden': 'true' }, ' *') : null), control);
  if (required) control.required = true;
  if (hint) {
    const hid = id + '-hint';
    wrap.append(h('div', { class: 'hint', id: hid }, hint));
    control.setAttribute('aria-describedby', hid);
  }
  return wrap;
}

export function input({ value = '', name, max, type = 'text', inputmode, placeholder, list, autocomplete = 'off', autocapitalize } = {}) {
  const el = h('input', { type, name, maxlength: max, inputmode, placeholder, list, autocomplete, autocapitalize, spellcheck: 'false' });
  el.value = value || '';
  return el;
}

export function select(options, value, name) {
  const el = h('select', { name });
  for (const [v, label] of options) el.append(h('option', { value: v }, label));
  el.value = value;
  return el;
}

/** Pill showing a state in words (never color alone). tone: ok | warn | alarm | muted | accent */
export const pill = (text, tone = 'muted', ico) => h('span', { class: 'pill pill-' + tone }, ico ? icon(ico, 14) : null, text);

/** Toasts: one at a time, announced politely. Longer messages stay up longer (about 3 to 9 seconds). */
let toastTimer = 0;
export function toast(msg, tone = 'ok') {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.dataset.tone = tone;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, Math.min(9000, Math.max(3200, msg.length * 70)));
}

/**
 * A button that needs a second tap to confirm (delete, wipe). The first tap arms it for 4 seconds and
 * changes its label, so a slip of a gloved finger never deletes anything.
 */
export function armedButton({ label, armedLabel, onConfirm, block = true }) {
  const b = Button({ label, variant: 'danger', block, icon: icon('trash', 18) });
  let timer = 0;
  const reset = () => { delete b.dataset.armed; b.lastChild.textContent = label; };
  b.addEventListener('click', () => {
    if (b.dataset.armed) { clearTimeout(timer); reset(); onConfirm(); return; }
    b.dataset.armed = 'true';
    b.lastChild.textContent = armedLabel;
    toast(armedLabel + '. It resets in 4 seconds.', 'warn');
    timer = setTimeout(reset, 4000);
  });
  return b;
}

/**
 * A yes/no question in a sheet. Resolves true or false, or onClose (default false) when the sheet is
 * closed without an answer, so a caller can tell "No" from "never mind".
 */
export function ask({ title, body, yes, no = 'Cancel', danger = false, onClose = false }) {
  return new Promise((resolve) => {
    let answered = false;
    const s = Sheet({ title, onClose: () => { if (!answered) resolve(onClose); } });
    const go = (v) => { answered = true; resolve(v); s.close(); };
    s.body.append(
      h('p', { class: 'sheet-text' }, body),
      h('div', { class: 'sheet-actions' },
        Button({ label: yes, variant: danger ? 'danger' : 'primary', block: true, onClick: () => go(true) }),
        Button({ label: no, block: true, onClick: () => go(false) })),
    );
  });
}

/** Save a file the person downloads (backup, spreadsheet). */
export function download(name, blob) {
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: name, hidden: true });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** Header row for a screen: back link (optional), title, subtitle. The h1 takes focus on navigation. */
export function screenHead({ title, sub, back, actions }) {
  const head = h('header', { class: 'screen-head' });
  if (back) head.append(h('a', { class: 'back', href: back.href }, icon('back', 18), back.label));
  const row = h('div', { class: 'head-row' }, h('div', { class: 'head-text' }, h('h1', { tabindex: '-1' }, title), sub ? h('p', { class: 'sub' }, sub) : null));
  if (actions) row.append(h('div', { class: 'head-actions' }, ...actions));
  head.append(row);
  return head;
}

export const section = (title, ...kids) => h('section', { class: 'sec' }, h('h2', { class: 'sec-title' }, title), ...kids);

/**
 * In a list of value boxes, Enter (or the keyboard's Next key) moves to the next box instead of sending
 * the form, so a tech can go down the list without reaching for Save. The last box just closes the keyboard.
 */
export function enterMovesOn(container, selector = 'input.prow-value') {
  container.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing || !e.target.matches?.(selector)) return;
    e.preventDefault();
    const all = [...container.querySelectorAll(selector)].filter((x) => !x.closest('[hidden]'));
    const next = all[all.indexOf(e.target) + 1];
    if (next) next.focus(); else e.target.blur();
  });
}

// Which keyboard a value box gets: numbers for numeric settings, letters otherwise. Negative numbers get
// the full keyboard, because some phones' number pads have no minus key.
const NUMERIC_UNIT = /^(hz|s|sec|ms|a|v|vac|vdc|kw|hp|rpm|%|ma|ohm|°c|°f|min|h|khz|nm)$/i;
const NUMBER = /^\+?(?:\d+\.?\d*|\.\d+)$/;
export const wantsNumber = (r) => (r.value ? NUMBER.test(r.value.trim()) : NUMERIC_UNIT.test(r.unit || ''));

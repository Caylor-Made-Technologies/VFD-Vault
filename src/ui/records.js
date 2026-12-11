// The drive's working records beyond its settings: wiring and I/O, the fault log, and checks of the
// record against the drive itself. Wiring and faults edit in a sheet and save straight away; a check
// has its own screen (check.js).
import { setIo, putFault, removeFault, faultCounts, lastCheck, checkDue, fullCheck, uid, cleanText, LIMITS, IO_KINDS, FAULT_WHEN } from '../core/model.js';
import { h, icon, pill, Button, Card, Sheet, field, input, select, toast, fmtDay, fmtDate, fmtDateTime, agoPhrase, plural, armedButton, enterMovesOn } from './dom.js';

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const fresh = (app, d) => app.state.drives.find((x) => x.id === d.id);
/** Back to the drive page after a save, unless the person has already gone somewhere else meanwhile. */
const backTo = (app, d, section) => {
  if (!location.hash.startsWith(`#/drive/${d.id}`)) return;
  app.focusSection = section;
  app.go(`#/drive/${d.id}`);
};

// ---------- wiring and I/O ----------
const IO_GROUP = { terminal: 'Terminals', switch: 'Switches and jumpers', comms: 'Comms settings' };
const IO_POINT = { terminal: ['Terminal', 'Like DI1 or 2'], switch: ['Switch', 'Like SW1 or J3'], comms: ['Parameter or port', 'Like P301 or Port 1'] };

export function ioBlock(app, d) {
  const wrap = h('div', { class: 'stack-tight' });
  if (d.io.length) {
    const groups = Object.keys(IO_KINDS).map((k) => [k, d.io.filter((r) => r.kind === k)]).filter(([, l]) => l.length);
    for (const [k, list] of groups) {
      wrap.append(Card({},
        h('h3', { class: 'card-title' }, list.length > 1 ? IO_GROUP[k] : IO_KINDS[k]),
        h('ul', { class: 'io-list' }, ...list.map((r) => h('li', { class: 'io-row' },
          h('span', { class: 'io-point' }, r.point || '—'),
          h('span', { class: 'io-func' }, r.func || 'No function noted'),
          r.note ? h('span', { class: 'io-note' }, r.note) : null)))));
    }
  } else {
    wrap.append(Card({}, h('p', { class: 'muted' }, 'Not written down yet. When a drive is swapped, the wiring is what gets lost after the settings: which terminal starts it, sink or source, the comms address.')));
  }
  wrap.append(Button({ label: d.io.length ? 'Edit wiring and I/O' : 'Write down wiring and I/O', icon: icon('edit', 18), block: true, onClick: () => editIo(app, d) }));
  return wrap;
}

// Suggested rows for a drive with nothing written down. The function is only a suggestion (shown in
// grey): a row is saved once a terminal or note is typed, and then takes the suggested function.
const IO_STARTERS = [
  ['terminal', 'Start / run input'], ['terminal', 'Stop input'], ['terminal', 'Speed reference (analog in)'],
  ['terminal', 'Fault relay'], ['switch', 'Sink / source (SNK/SRC)'], ['comms', 'Node address'],
];

function editIo(app, d) {
  let dirty = false;
  const s = Sheet({ title: `Wiring and I/O for ${d.tag}`, isDirty: () => dirty });
  let rows = (fresh(app, d) || d).io.map((r) => ({ ...r }));
  if (!rows.length) rows = IO_STARTERS.map(([kind, hint]) => ({ id: uid(), kind, point: '', func: '', note: '', hint }));
  const list = h('div', { class: 'io-edit' });
  let add;
  const draw = (focusRow = -1) => {
    list.replaceChildren(...rows.map((r, i) => {
      const n = i + 1;
      const kind = select(Object.entries(IO_KINDS), r.kind);
      const point = input({ value: r.point, max: LIMITS.point, placeholder: IO_POINT[r.kind][1] });
      const func = input({ value: r.func, max: LIMITS.func, placeholder: 'What it does' });
      const note = input({ value: r.note, max: LIMITS.ioNote, placeholder: 'Wire number, setting, notes' });
      for (const x of [point, func, note]) { x.setAttribute('enterkeyhint', 'next'); x.classList.add('io-in'); }
      const pointField = field(IO_POINT[r.kind][0], point);
      kind.addEventListener('change', () => {
        r.kind = kind.value; dirty = true;
        pointField.querySelector('label').textContent = IO_POINT[r.kind][0];
        point.placeholder = IO_POINT[r.kind][1];
      });
      point.addEventListener('input', () => { r.point = point.value; dirty = true; });
      func.addEventListener('input', () => { r.func = func.value; dirty = true; });
      note.addEventListener('input', () => { r.note = note.value; dirty = true; });
      const del = Button({ variant: 'ghost', label: 'Remove', ariaLabel: `Remove row ${n}${r.func || r.hint ? ' (' + (r.func || r.hint) + ')' : ''}`, icon: icon('trash', 18), onClick: () => {
        rows.splice(i, 1); dirty = true;
        draw(Math.min(i, rows.length - 1));
        if (!rows.length) add.focus();
      } });
      // A starter row's suggested function is spelled out, not only left in grey inside the box.
      const hint = r.hint ? h('p', { class: 'io-hint' }, `Suggested: ${r.hint}. Type the ${IO_POINT[r.kind][0].toLowerCase()} to keep this row.`) : null;
      return h('fieldset', { class: 'io-edit-row' }, h('legend', { class: 'sr-only' }, `Row ${n}`),
        hint, field('Kind', kind), pointField, field('Function', func, { wide: true }), field('Note', note, { wide: true }), del);
    }));
    if (focusRow >= 0) list.children[focusRow]?.querySelector('input')?.focus();
  };
  draw();
  enterMovesOn(list, 'input.io-in');
  list.querySelector('input')?.setAttribute('data-autofocus', '');
  add = Button({ label: 'Add a row', icon: icon('plus', 18), block: true, onClick: () => {
    if (rows.length >= LIMITS.io) { toast(`Up to ${LIMITS.io} rows.`, 'warn'); return; }
    rows.push({ id: uid(), kind: 'terminal', point: '', func: '', note: '' });
    draw(rows.length - 1);
  } });
  const save = Button({ label: 'Save wiring and I/O', variant: 'primary', block: true, onClick: async () => {
    const cur = fresh(app, d);
    if (!cur) { s.close(true); return; }
    // A starter row the tech filled in takes its suggested function; one left alone isn't saved.
    const filled = rows.map(({ hint, ...r }) => (hint && !r.func.trim() && (r.point.trim() || r.note.trim()) ? { ...r, func: hint } : r));
    const next = setIo(cur, filled);
    if (await app.putDrive(next)) { dirty = false; s.close(true); toast(next.io.length ? `${plural(next.io.length, 'row')} saved` : 'Wiring and I/O cleared'); backTo(app, d, 'wiring'); }
  } });
  s.body.append(
    h('p', { class: 'hint' }, 'One row per terminal, switch or comms setting. Rows left blank aren’t saved.'),
    list, add, h('div', { class: 'sheet-actions' }, save));
}

// ---------- fault log ----------
const SHOWN_FAULTS = 5;

function faultRow(app, d, f) {
  return h('li', {}, h('button', { type: 'button', class: 'fault-row', onclick: () => editFault(app, d, f) },
    h('span', { class: 'fault-head' }, h('strong', { class: 'fault-code' }, f.code || 'No code'), h('span', { class: 'muted' }, f.on ? fmtDay(f.on) : 'No date'), f.when ? pill(FAULT_WHEN[f.when], 'muted') : null),
    f.note ? h('span', { class: 'fault-note' }, f.note) : null,
    f.by ? h('span', { class: 'muted small' }, 'Logged by ' + f.by) : null,
    h('span', { class: 'sr-only' }, '. Edit or delete')));
}

export function faultBlock(app, d) {
  const wrap = h('div', { class: 'stack-tight' });
  const counts = faultCounts(d).filter((c) => c.count > 1).slice(0, 3);
  if (counts.length) {
    wrap.append(h('div', { class: 'notice notice-warn' }, icon('alert', 18),
      h('span', {}, 'Keeps coming back: ', counts.map((c) => `${c.code} ${plural(c.count, 'time')}`).join(', '), '. A repeat fault is worth a closer look.')));
  }
  if (d.faults.length) {
    const ul = h('ul', { class: 'fault-list' }, ...d.faults.slice(0, SHOWN_FAULTS).map((f) => faultRow(app, d, f)));
    wrap.append(Card({ pad: false }, ul));
    if (d.faults.length > SHOWN_FAULTS) {
      const more = Button({ label: `Show all ${d.faults.length} faults`, block: true, onClick: () => {
        const rest = d.faults.slice(SHOWN_FAULTS).map((f) => faultRow(app, d, f));
        ul.append(...rest);
        more.remove();
        rest[0].querySelector('button').focus();
      } });
      wrap.append(more);
    }
  } else {
    wrap.append(Card({}, h('p', { class: 'muted' }, 'No faults logged. Write down each trip with what fixed it, so the next tech sees the pattern.')));
  }
  wrap.append(logFaultButton(app, d));
  return wrap;
}

const logFaultButton = (app, d) => Button({ label: 'Log a fault', icon: icon('plus', 18), block: true, onClick: () => editFault(app, d, null) });

function editFault(app, d, f) {
  let dirty = false;
  const s = Sheet({ title: f ? `Fault ${f.code || ''} on ${d.tag}`.replace('  ', ' ') : `Log a fault on ${d.tag}`, isDirty: () => dirty });
  const on = input({ type: 'date', value: f?.on || today() });
  const code = input({ value: f?.code || '', max: LIMITS.faultCode, autocapitalize: 'characters', placeholder: 'As the keypad shows it, like F005' });
  const when = select(Object.entries(FAULT_WHEN), f?.when || '');
  const note = h('textarea', { maxlength: LIMITS.faultNote, rows: '3', placeholder: 'What happened and what fixed it' });
  note.value = f?.note || '';
  const by = input({ value: f?.by || app.state.settings.name, max: LIMITS.by, autocomplete: 'name' });
  for (const el of [on, code, when, note, by]) el.addEventListener('input', () => { dirty = true; });
  (f ? note : code).setAttribute('data-autofocus', '');
  // Made when the sheet opens, so a retry after a failed save updates the same entry instead of adding a second.
  const id = f?.id || uid();
  const err = h('div', { class: 'form-error', role: 'alert' });
  const save = Button({ label: f ? 'Save fault' : 'Log fault', variant: 'primary', block: true, onClick: async () => {
    err.textContent = '';
    if (!cleanText(code.value, LIMITS.faultCode) && !note.value.trim()) { err.textContent = 'Add the fault code or a note.'; code.focus(); return; }
    const cur = fresh(app, d);
    if (!cur) { s.close(true); return; }
    if (f && !cur.faults.some((x) => x.id === f.id)) { s.close(true); toast('That fault was deleted on another screen, so nothing was saved.', 'warn'); app.go(`#/drive/${d.id}`); return; }
    const next = putFault(cur, { id, on: on.value, code: code.value, when: when.value, note: note.value, by: by.value, at: f?.at });
    if (await app.putDrive(next)) { dirty = false; s.close(true); toast(f ? 'Fault saved' : 'Fault logged'); backTo(app, d, 'faults'); }
  } });
  s.body.append(h('div', { class: 'grid' },
    field('Fault code', code, { wide: true }), field('Date', on), field('When it happened', when),
    field('What happened, what fixed it', note, { wide: true }), field('Logged by', by, { wide: true })), err,
  h('div', { class: 'sheet-actions' }, save,
    f ? armedButton({ label: 'Delete this fault', armedLabel: 'Tap again to delete it', onConfirm: async () => {
      const cur = fresh(app, d);
      if (cur && await app.putDrive(removeFault(cur, f.id))) { s.close(true); toast('Fault deleted'); backTo(app, d, 'faults'); }
    } }) : null));
}

// ---------- checks against the drive ----------
export function checkBlock(app, d) {
  const last = lastCheck(d);
  const due = checkDue(d);
  const lines = [];
  if (last) {
    lines.push(h('p', {}, `Last checked ${agoPhrase(last.at)}${last.by ? ' by ' + last.by : ''}: `,
      last.different ? h('strong', {}, `${plural(last.different, 'setting')} didn’t match`) : h('strong', {}, `all ${plural(last.checked, 'setting')} matched`),
      last.skipped ? `, ${last.skipped} not checked` : '', '.'), h('p', { class: 'muted small' }, fmtDateTime(last.at)));
    if (last.diffs?.length) {
      lines.push(h('ul', { class: 'check-diffs' }, ...last.diffs.map((x) => h('li', {},
        h('strong', {}, [x.code, x.name].filter(Boolean).join(' ')), `: record ${x.record}, drive showed ${x.seen}`))));
      if (last.kept) lines.push(h('p', {}, last.kept === 'drive' ? 'What the drive showed was saved as a new version.' : 'Record kept. Set the drive back to the values above, then check it again.'));
    }
    if (last.note) lines.push(h('p', { class: 'why' }, '“', last.note, '”'));
    if (!fullCheck(last)) lines.push(h('p', { class: 'muted small' }, 'Fewer than 8 in 10 settings were checked, so this check doesn’t restart the schedule.'));
  } else {
    lines.push(h('p', {}, d.revisions.length ? 'Never checked against the drive itself.' : 'Write down the settings first, then check them against the drive after any swap or restore.'));
  }
  if (due) {
    const interval = d.critical ? 'every 3 months (critical drive)' : 'once a year';
    lines.push(h('p', { class: 'hint' }, due.due
      ? `Due now. Check ${interval}: settings that were never compared to the drive can be wrong without anyone knowing.`
      : `Next check by ${fmtDate(due.since + due.days * 864e5)}. Drives here are checked ${interval}.`));
  }
  if (d.revisions.length) {
    lines.push(Button({ label: last?.kept === 'record' ? 'Check it again' : 'Check against the drive', variant: due?.due ? 'primary' : undefined, icon: icon('check', 18), block: true, href: `#/drive/${d.id}/check` }));
  }
  return Card({ tone: due?.due ? 'warn' : undefined }, ...lines);
}

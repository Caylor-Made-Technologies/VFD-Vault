// Change a drive's settings. Starts from the current settings plus the starter list for its brand;
// every save becomes a new version in the history with who and why. Nothing is ever overwritten.
import { addRevision, currentRevision, diffParams, countChanges, paramKey, cleanText, parseParamList, LIMITS, VERSION_LABELS, MOTOR_FIELDS } from '../core/model.js';
import { TEMPLATES, templateById, suggestTemplate } from '../core/templates.js';
import { h, icon, Button, Sheet, field, input, select, toast, ask, screenHead, section, plural, enterMovesOn } from './dom.js';

// Units that mean a number, so the phone shows its number keyboard.
const NUMERIC_UNIT = /^(hz|s|sec|ms|a|v|vac|vdc|kw|hp|rpm|%|ma|ohm|°c|°f|min|h|khz|nm)$/i;
const NUMBER = /^\+?(?:\d+\.?\d*|\.\d+)$/;
/** Number keyboard when the row holds a number or has a number unit. Codes like 'Ramp' keep letters,
 *  and so do negative values: the iPhone number keyboard has no minus key. */
export const wantsNumber = (r) => (r.value ? NUMBER.test(r.value.trim()) : NUMERIC_UNIT.test(r.unit || ''));

let seq = 0;

export function editorView(app, d) {
  const rev = currentRevision(d);
  const current = rev ? rev.params : [];
  let template = templateById(rev?.template) || suggestTemplate(d);
  /** @type {Array<{ code: string, name: string, unit: string, value: string, custom: boolean, el?: HTMLElement, valueEl?: HTMLInputElement }>} */
  let rows = current.map((p) => ({ ...p, custom: !template.rows.some((t) => sameKey(t, p)) }));
  const addTemplateRows = (t) => {
    for (const r of t.rows) if (!rows.some((x) => sameKey(x, r))) rows.push({ code: r.code, name: r.name, unit: r.unit || '', value: '', custom: false });
  };
  addTemplateRows(template);

  const list = h('div', { class: 'prows' });
  const summary = h('p', { class: 'change-count', role: 'status', 'aria-live': 'polite' });
  const error = h('div', { class: 'form-error', role: 'alert' });
  const why = input({ max: LIMITS.why, placeholder: rev ? 'For example: tripping on overcurrent at start' : 'For example: copied from the keypad' });
  const by = input({ value: app.state.settings.name, max: LIMITS.by, autocomplete: 'name' });
  const tSelect = select(TEMPLATES.map((t) => [t.id, t.label]), template.id);
  const label = select(Object.entries(VERSION_LABELS), rev ? '' : 'as-found');
  const save = Button({ label: 'Save as a new version', variant: 'primary', block: true, icon: icon('check', 18) });
  save.type = 'submit';

  const collect = () => rows.map((r) => ({ code: r.code, name: r.name, unit: r.unit, value: r.value }));
  const changes = () => countChanges(diffParams(current, collect().filter((p) => cleanText(p.value, LIMITS.value))));

  function refresh() {
    const n = changes();
    summary.textContent = n ? `${plural(n, 'change')} from the current settings` : rev ? 'No changes yet' : 'Fill in the values you see on the keypad';
    save.disabled = !n;
    for (const r of rows) {
      if (!r.el) continue;
      const before = current.find((p) => sameKey(p, r));
      const now = cleanText(r.value, LIMITS.value);
      const changed = before ? before.value !== now : !!now;
      r.el.toggleAttribute('data-changed', changed && !!rev);
      const was = r.el.querySelector('.prow-was');
      was.textContent = changed && rev ? (before ? `Was ${before.value}${before.unit ? ' ' + before.unit : ''}${now ? '' : ' (will be removed)'}` : 'New') : '';
    }
  }

  function rowEl(r) {
    const id = 'p' + (++seq);
    const value = h('input', { id, type: 'text', maxlength: LIMITS.value, autocomplete: 'off', spellcheck: 'false', inputmode: wantsNumber(r) ? 'decimal' : 'text', enterkeyhint: 'next', class: 'prow-value' });
    value.value = r.value;
    value.addEventListener('input', () => { r.value = value.value; refresh(); });
    r.valueEl = value;
    let el;
    if (r.custom) {
      const code = h('input', { type: 'text', maxlength: LIMITS.code, autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Parameter number', placeholder: 'No.', class: 'prow-code-in' });
      const name = h('input', { type: 'text', maxlength: LIMITS.name, autocomplete: 'off', 'aria-label': 'Parameter name', placeholder: 'Name', class: 'prow-name-in' });
      const unit = h('input', { type: 'text', maxlength: LIMITS.unit, autocomplete: 'off', 'aria-label': 'Unit', placeholder: 'Unit', class: 'prow-unit-in' });
      code.value = r.code; name.value = r.name; unit.value = r.unit;
      code.addEventListener('input', () => { r.code = code.value; refresh(); });
      name.addEventListener('input', () => { r.name = name.value; value.setAttribute('aria-label', `Value for ${name.value || code.value || 'new parameter'}`); refresh(); });
      unit.addEventListener('input', () => { r.unit = unit.value; refresh(); });
      value.setAttribute('aria-label', `Value for ${r.name || r.code || 'new parameter'}`);
      value.placeholder = 'Value';
      const remove = Button({ variant: 'ghost', ariaLabel: `Remove ${r.name || r.code || 'this row'}`, icon: icon('trash', 18) });
      const relabel = () => remove.setAttribute('aria-label', `Remove ${r.name || r.code || 'this row'}`);
      code.addEventListener('input', relabel); name.addEventListener('input', relabel);
      remove.addEventListener('click', () => {
        // Focus goes to the next row's value (or the previous one), never lost to the top of the page.
        const at = rows.indexOf(r);
        rows = rows.filter((x) => x !== r); el.remove(); refresh();
        const near = rows.slice(at).concat(rows.slice(0, at).reverse()).find((x) => x.el && !x.el.hidden);
        (near?.valueEl || addRow).focus();
      });
      el = h('div', { class: 'prow prow-custom' }, h('div', { class: 'prow-custom-grid' }, code, name, value, unit, remove), h('div', { class: 'prow-was' }));
    } else {
      el = h('div', { class: 'prow' },
        h('label', { class: 'prow-label', for: id }, r.code ? h('span', { class: 'code' }, r.code) : null, h('span', { class: 'prow-name' }, r.name)),
        h('div', { class: 'prow-input' }, value, r.unit ? h('span', { class: 'unit', 'aria-hidden': 'true' }, r.unit) : null),
        h('div', { class: 'prow-was' }));
      if (r.unit) {
        value.setAttribute('aria-describedby', id + '-u');
        el.append(h('span', { id: id + '-u', class: 'sr-only' }, 'in ' + r.unit));
      }
    }
    r.el = el;
    return el;
  }

  // Find a setting, or show only what changed: long lists shouldn't mean scrolling past everything.
  const find = h('input', { type: 'search', id: 'pfind', placeholder: 'Find a parameter by number or name', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'search' });
  const onlyChanged = h('input', { type: 'checkbox', id: 'ponly' });
  const filterNote = h('p', { class: 'hint', role: 'status', 'aria-live': 'polite' });
  function applyFilter() {
    const words = cleanText(find.value, 60).toLowerCase().split(' ').filter(Boolean);
    let shown = 0;
    for (const r of rows) {
      if (!r.el) continue;
      const hay = `${r.code} ${r.name}`.toLowerCase();
      const hit = (!words.length || words.every((w) => hay.includes(w))) && (!onlyChanged.checked || r.el.hasAttribute('data-changed') || (!rev && cleanText(r.value, LIMITS.value)));
      r.el.hidden = !hit;
      if (hit) shown++;
    }
    filterNote.textContent = !words.length && !onlyChanged.checked ? ''
      : shown ? `Showing ${plural(shown, 'parameter')} of ${rows.length}`
        : words.length ? 'Nothing matches. Clear the search to see every parameter.'
          : `Nothing ${rev ? 'changed' : 'filled in'} yet. Untick the box to see every parameter.`;
  }
  /** Show every row again, so a row an error points to is never hidden. */
  function clearFilter() { find.value = ''; onlyChanged.checked = false; applyFilter(); }
  find.addEventListener('input', applyFilter);
  // Enter in the search box searches; it must not send the whole settings form.
  find.addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); });
  onlyChanged.addEventListener('change', applyFilter);
  const pasteNote = h('p', { class: 'hint paste-note' });
  const pasteBtn = Button({ label: 'Paste a list of settings', icon: icon('table', 18), block: true });
  const others = app.state.drives.filter((x) => x.id !== d.id && currentRevision(x)?.params.length);
  const copyBtn = others.length ? Button({ label: 'Copy from another drive', icon: icon('history', 18), block: true }) : null;
  const filterBar = h('div', { class: 'pfilter' },
    h('div', { class: 'searchbar' }, h('label', { for: 'pfind', class: 'sr-only' }, 'Find a parameter'), icon('search', 20), find),
    h('label', { class: 'check', for: 'ponly' }, onlyChanged, h('span', {}, rev ? 'Show only changed settings' : 'Show only filled-in settings')),
    filterNote, h('div', { class: 'fill-from' }, pasteBtn, copyBtn), pasteNote);

  /** Put values from a pasted list or another drive into this list. Returns a sentence saying what happened. */
  function fillIn(params, from) {
    let updated = 0, added = 0, full = 0;
    const units = [];
    for (const p of params) {
      const hit = rows.find((r) => sameKey(r, p));
      if (hit) {
        if (hit.value !== p.value) { hit.value = p.value; updated++; }
        if (!hit.unit && p.unit) hit.unit = p.unit;
        else if (hit.unit && p.unit && hit.unit.toLowerCase() !== p.unit.toLowerCase()) units.push(`${hit.code || hit.name} (${p.unit} there, ${hit.unit} here)`);
        continue;
      }
      if (rows.length >= LIMITS.params) { full++; continue; }
      rows.push({ code: p.code, name: p.name, unit: p.unit, value: p.value, custom: true }); added++;
    }
    clearFilter();
    draw();
    const msg = `From ${from}: ${plural(updated, 'value')} filled in, ${plural(added, 'new parameter')} added${full ? `, ${plural(full, 'row')} didn\u2019t fit (limit ${LIMITS.params})` : ''}.${units.length ? ` Different units: ${units.slice(0, 3).join(', ')}${units.length > 3 ? ` and ${units.length - 3} more` : ''}.` : ''} Check them, then save.`;
    pasteNote.textContent = msg;
    toast(msg, full || units.length ? 'warn' : 'ok');
  }

  // Copy from a twin drive: same-model drives first. A different motor nameplate gets a warning,
  // because motor settings (current, overload, base speed) must match the motor on this drive.
  copyBtn?.addEventListener('click', () => {
    const s = Sheet({ title: 'Copy settings from another drive' });
    const score = (x) => (x.brand && x.brand === d.brand ? 2 : 0) + (x.model && x.model === d.model ? 1 : 0);
    const pickList = [...others].sort((a, b) => score(b) - score(a) || a.tag.localeCompare(b.tag));
    const area = h('div', { class: 'stack-tight' });
    const choose = (src) => {
      const motorText = (x) => MOTOR_FIELDS.filter(([k]) => x.motor[k]).map(([k, label, unit]) => `${x.motor[k]} ${unit || label}`).join(', ');
      const differs = MOTOR_FIELDS.some(([k]) => src.motor[k] && d.motor[k] && String(src.motor[k]).trim().toLowerCase() !== String(d.motor[k]).trim().toLowerCase());
      // No nameplate on this drive means the motors can't be compared: say so rather than copy silently.
      const unknown = !differs && Object.keys(src.motor).length > 0 && !Object.keys(d.motor).length;
      const copy = () => { s.close(true); fillIn(currentRevision(src).params, src.tag); };
      if (!differs && !unknown) { copy(); return; }
      const go = Button({ label: 'Copy the settings anyway', variant: 'primary', block: true, onClick: copy });
      area.replaceChildren(
        h('div', { class: 'notice notice-warn', role: 'alert' }, icon('alert', 18), h('span', {},
          unknown
            ? `${src.tag}’s motor is ${motorText(src)}. This drive’s motor nameplate isn’t filled in, so they can’t be compared. Motor settings like current limit, overload and base speed must match the motor on this drive: check each one before you save.`
            : `${src.tag}’s motor is ${motorText(src)}. This one is ${motorText(d)}. Motor settings like current limit, overload and base speed must match the motor on this drive: check each one before you save.`)),
        go, Button({ label: 'Pick another drive', block: true, onClick: () => { area.replaceChildren(...listButtons()); area.querySelector('button')?.focus(); } }));
      go.focus();
    };
    const listButtons = () => pickList.map((x) => h('button', { type: 'button', class: 'pick-row', onclick: () => choose(x) },
      h('strong', {}, x.tag), h('span', { class: 'muted' }, [x.brand, x.model].filter(Boolean).join(' ') || 'Brand and model not set'),
      h('span', { class: 'muted small' }, `${plural(currentRevision(x).params.length, 'setting')}${score(x) === 3 ? ' · same model' : ''}`)));
    area.append(...listButtons());
    s.body.append(h('p', { class: 'hint' }, 'The values fill in here for you to check. Nothing is saved until you save this screen.'), area);
  });

  const draw = () => { list.replaceChildren(...rows.map(rowEl)); refresh(); applyFilter(); };
  enterMovesOn(list, 'input.prow-value, input.prow-code-in, input.prow-name-in, input.prow-unit-in');

  // Paste a list from a spreadsheet, the drive software's export, or notes.
  pasteBtn.addEventListener('click', () => {
    const s = Sheet({ title: 'Paste a list of settings', isDirty: () => !!box.value.trim() });
    const box = h('textarea', { id: 'paste-in', rows: '8', spellcheck: 'false', autocomplete: 'off', 'data-autofocus': '', placeholder: 'P041, Accel Time 1, 10.0, s\nP042, Decel Time 1, 5.0, s' });
    const out = h('p', { class: 'hint', role: 'status', 'aria-live': 'polite' }, 'One setting per line: number, name, value and unit, split by commas or tabs. Copying rows from a spreadsheet works too.');
    const use = Button({ label: 'Fill in these settings', variant: 'primary', block: true });
    use.disabled = true;
    let parsed = { rows: [], skipped: 0 };
    box.addEventListener('input', () => {
      parsed = parseParamList(box.value);
      const n = parsed.rows.length;
      const notes = [];
      if (parsed.skipped) notes.push(`${plural(parsed.skipped, 'line')} not used (no number and value${parsed.rows.length >= LIMITS.params ? `, or past the ${LIMITS.params} limit` : ''})`);
      if (parsed.repeated) notes.push(`${plural(parsed.repeated, 'parameter')} listed twice, so the last line is used`);
      out.textContent = n ? `${plural(n, 'setting')} found${notes.length ? ', ' + notes.join(', ') : ''}.` : 'No settings found yet. Each line needs a parameter number and a value.';
      use.disabled = !n;
    });
    use.addEventListener('click', () => { s.close(true); fillIn(parsed.rows, 'the pasted list'); });
    s.body.append(field('Settings to paste', box, { wide: true }), out, h('div', { class: 'sheet-actions' }, use));
  });

  const templateHint = h('p', { class: 'hint' });
  const setHint = () => { templateHint.textContent = template.id === 'generic' ? 'Common settings with no parameter numbers. Add the numbers from your drive’s manual if you like.' : `Starter list for ${template.label}. Check the drive’s manual: numbers and names can differ between models and firmware.`; };
  setHint();
  tSelect.addEventListener('change', () => {
    template = templateById(tSelect.value) || template;
    // Keep anything already typed; rows from the old list that are still empty are swapped out.
    rows = rows.filter((r) => r.custom || cleanText(r.value, LIMITS.value) || current.some((p) => sameKey(p, r)));
    addTemplateRows(template);
    setHint();
    draw();
  });

  const addRow = Button({ label: 'Add a parameter', icon: icon('plus', 18), block: true });
  addRow.addEventListener('click', () => {
    if (rows.length >= LIMITS.params) { toast(`Up to ${LIMITS.params} parameters per drive.`, 'warn'); return; }
    const r = { code: '', name: '', unit: '', value: '', custom: true };
    rows.push(r);
    const el = rowEl(r);
    list.append(el);
    el.querySelector('input').focus();
    refresh();
  });

  const form = h('form', { class: 'form', novalidate: true },
    section('Starter list', field('Drive family', tSelect, { wide: true }), templateHint),
    section('Settings', h('p', { class: 'hint' }, 'Only rows with a value are saved. Clear a value to drop that setting from the new version.'), filterBar, list, addRow),
    section('About this change',
      h('div', { class: 'grid' }, field('Why did it change?', why, { wide: true, hint: 'Helps the next tech. Optional.' }), field('Changed by', by, { wide: true }),
        field('Label this version', label, { wide: true, hint: 'As found before you touch a drive, As left when you walk away. Optional.' }))),
    error, summary,
    h('div', { class: 'form-actions' }, save, Button({ label: 'Cancel', block: true, href: `#/drive/${d.id}` })));

  let saving = false;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (saving) return;
    error.textContent = '';
    const filled = rows.filter((r) => cleanText(r.value, LIMITS.value));
    const nameless = filled.find((r) => !cleanText(r.code, LIMITS.code) && !cleanText(r.name, LIMITS.name));
    if (nameless) { clearFilter(); error.textContent = 'A row has a value but no parameter number or name.'; nameless.el?.querySelector('input')?.focus(); return; }
    const seen = new Map();
    for (const r of filled) {
      const k = paramKey({ code: cleanText(r.code, LIMITS.code), name: cleanText(r.name, LIMITS.name) });
      if (seen.has(k)) { clearFilter(); error.textContent = `${r.code || r.name} is listed twice. Keep one.`; r.valueEl?.focus(); return; }
      seen.set(k, r);
    }
    saving = true;
    const fresh = app.state.drives.find((x) => x.id === d.id) || d;
    const result = addRevision(fresh, { params: collect(), by: by.value, why: why.value, template: template.id, label: label.value }, Date.now());
    if (!result.changed) { saving = false; toast('No changes to save', 'warn'); return; }
    let next = { ...app.state, drives: app.state.drives.map((x) => (x.id === d.id ? result.drive : x)) };
    const name = cleanText(by.value, LIMITS.by);
    if (name && !app.state.settings.name) next = { ...next, settings: { ...next.settings, name } };
    const ok = await app.commit(next);
    saving = false;
    if (!ok) return;
    app.leaveGuard = null; app.isDirty = null;
    toast(rev ? 'New version saved' : 'Settings saved');
    app.go(`#/drive/${d.id}`);
  });

  draw();
  const node = h('div', { class: 'stack' },
    screenHead({ title: rev ? 'Change settings' : 'Write down settings', sub: d.tag + (d.brand || d.model ? ' · ' + [d.brand, d.model].filter(Boolean).join(' ') : ''), back: { href: `#/drive/${d.id}`, label: d.tag } }),
    form);
  return {
    title: `Settings for ${d.tag}`, node,
    isDirty: () => !(changes() === 0 && !rows.some((r) => r.custom && (r.code || r.name) && !current.some((p) => sameKey(p, r)))),
    leaveGuard: () => (changes() === 0 && !rows.some((r) => r.custom && (r.code || r.name) && !current.some((p) => sameKey(p, r))) ? Promise.resolve(true)
      : ask({ title: 'Leave without saving?', body: 'The settings you typed here will be lost.', yes: 'Leave', no: 'Keep editing', danger: true })),
  };
}

function sameKey(a, b) {
  return paramKey({ code: cleanText(a.code, LIMITS.code), name: cleanText(a.name, LIMITS.name) }) === paramKey({ code: cleanText(b.code, LIMITS.code), name: cleanText(b.name, LIMITS.name) });
}

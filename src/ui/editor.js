// Change a drive's settings. Starts from the current settings plus the starter list for its brand;
// every save becomes a new version in the history with who and why. Nothing is ever overwritten.
import { addRevision, currentRevision, diffParams, countChanges, paramKey, cleanText, LIMITS } from '../core/model.js';
import { TEMPLATES, templateById, suggestTemplate } from '../core/templates.js';
import { h, icon, Button, field, input, select, toast, ask, screenHead, section, plural } from './dom.js';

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
    const value = h('input', { id, type: 'text', maxlength: LIMITS.value, autocomplete: 'off', spellcheck: 'false', inputmode: 'text', enterkeyhint: 'next', class: 'prow-value' });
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
      remove.addEventListener('click', () => { rows = rows.filter((x) => x !== r); el.remove(); refresh(); });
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

  const draw = () => { list.replaceChildren(...rows.map(rowEl)); refresh(); };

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
    section('Settings', h('p', { class: 'hint' }, 'Only rows with a value are saved. Clear a value to drop that setting from the new version.'), list, addRow),
    section('About this change',
      h('div', { class: 'grid' }, field('Why did it change?', why, { wide: true, hint: 'Helps the next tech. Optional.' }), field('Changed by', by, { wide: true }))),
    error, summary,
    h('div', { class: 'form-actions' }, save, Button({ label: 'Cancel', block: true, href: `#/drive/${d.id}` })));

  let saving = false;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (saving) return;
    error.textContent = '';
    const filled = rows.filter((r) => cleanText(r.value, LIMITS.value));
    const nameless = filled.find((r) => !cleanText(r.code, LIMITS.code) && !cleanText(r.name, LIMITS.name));
    if (nameless) { error.textContent = 'A row has a value but no parameter number or name.'; nameless.el?.querySelector('input')?.focus(); return; }
    const seen = new Map();
    for (const r of filled) {
      const k = paramKey({ code: cleanText(r.code, LIMITS.code), name: cleanText(r.name, LIMITS.name) });
      if (seen.has(k)) { error.textContent = `${r.code || r.name} is listed twice. Keep one.`; r.valueEl?.focus(); return; }
      seen.set(k, r);
    }
    saving = true;
    const fresh = app.state.drives.find((x) => x.id === d.id) || d;
    const result = addRevision(fresh, { params: collect(), by: by.value, why: why.value, template: template.id }, Date.now());
    if (!result.changed) { saving = false; toast('No changes to save', 'warn'); return; }
    let next = { ...app.state, drives: app.state.drives.map((x) => (x.id === d.id ? result.drive : x)) };
    const name = cleanText(by.value, LIMITS.by);
    if (name && !app.state.settings.name) next = { ...next, settings: { ...next.settings, name } };
    const ok = await app.commit(next);
    saving = false;
    if (!ok) return;
    app.leaveGuard = null;
    toast(rev ? 'New version saved' : 'Settings saved');
    app.go(`#/drive/${d.id}`);
  });

  draw();
  const node = h('div', { class: 'stack' },
    screenHead({ title: rev ? 'Change settings' : 'Write down settings', sub: d.tag + (d.brand || d.model ? ' · ' + [d.brand, d.model].filter(Boolean).join(' ') : ''), back: { href: `#/drive/${d.id}`, label: d.tag } }),
    form);
  return {
    title: `Settings for ${d.tag}`, node,
    leaveGuard: () => (changes() === 0 && !rows.some((r) => r.custom && (r.code || r.name) && !current.some((p) => sameKey(p, r))) ? Promise.resolve(true)
      : ask({ title: 'Leave without saving?', body: 'The settings you typed here will be lost.', yes: 'Leave', no: 'Keep editing', danger: true })),
  };
}

function sameKey(a, b) {
  return paramKey({ code: cleanText(a.code, LIMITS.code), name: cleanText(a.name, LIMITS.name) }) === paramKey({ code: cleanText(b.code, LIMITS.code), name: cleanText(b.name, LIMITS.name) });
}

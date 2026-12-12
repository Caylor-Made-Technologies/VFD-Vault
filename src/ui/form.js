// Add a drive, or edit a drive's details (tag, brand, nameplate, lifecycle). Settings are changed on
// their own screen so every change lands in the history.
import { newDrive, updateDetails, tagTaken, LIMITS, SERVICE, LIFECYCLE, MOTOR_FIELDS } from '../core/model.js';
import { BRANDS } from '../core/templates.js';
import { license } from '../license.js';
import { h, Button, field, input, select, toast, ask, screenHead, section } from './dom.js';

export function formView(app, drive) {
  const editing = !!drive;
  const d = drive || { tag: '', area: '', brand: '', model: '', catalog: '', serial: '', firmware: '', service: 'in-service', critical: false, lifecycle: { status: 'unknown', successor: '', checkedOn: '' }, motor: {}, notes: '' };
  const f = {
    tag: input({ value: d.tag, max: LIMITS.tag, autocapitalize: 'characters' }),
    area: input({ value: d.area, max: LIMITS.area, list: 'areas' }),
    brand: input({ value: d.brand, max: LIMITS.brand, list: 'brands' }),
    model: input({ value: d.model, max: LIMITS.model }),
    catalog: input({ value: d.catalog, max: LIMITS.catalog, autocapitalize: 'characters' }),
    serial: input({ value: d.serial, max: LIMITS.serial, autocapitalize: 'characters' }),
    firmware: input({ value: d.firmware, max: LIMITS.firmware, inputmode: 'decimal' }),
    service: select(Object.entries(SERVICE), d.service),
    lcStatus: select(Object.entries(LIFECYCLE), d.lifecycle.status),
    successor: input({ value: d.lifecycle.successor, max: LIMITS.successor }),
    checkedOn: input({ value: d.lifecycle.checkedOn, type: 'date' }),
    notes: h('textarea', { maxlength: LIMITS.notes, rows: '4' }),
    critical: h('input', { type: 'checkbox', id: 'f-critical' }),
  };
  f.critical.checked = !!d.critical;
  f.notes.value = d.notes || '';
  const motor = Object.fromEntries(MOTOR_FIELDS.map(([k]) => [k, input({ value: d.motor[k] || '', max: LIMITS.motor, inputmode: 'decimal' })]));

  const areas = [...new Set(app.state.drives.map((x) => x.area).filter(Boolean))].sort();
  const dl = (id, list) => h('datalist', { id }, ...list.map((v) => h('option', { value: v })));

  const tagNote = h('div', { class: 'field-note', role: 'status', 'aria-live': 'polite' });
  const checkTag = () => { tagNote.textContent = tagTaken(app.state.drives, f.tag.value, drive?.id) ? 'Another drive already uses this tag. That’s allowed, but QR labels and search are clearer with unique tags.' : ''; };
  f.tag.addEventListener('input', checkTag);
  checkTag();

  const error = h('div', { class: 'form-error', role: 'alert' });
  const form = h('form', { class: 'form', novalidate: true },
    section('Drive',
      h('div', { class: 'grid' },
        field('Tag', f.tag, { required: true, hint: 'The name on the panel or drawing, like VFD-101', wide: true }), tagNote,
        field('Area or location', f.area, { wide: true }),
        field('Brand', f.brand), field('Model', f.model, { hint: 'For example PowerFlex 525' }),
        field('Catalog number', f.catalog), field('Serial', f.serial),
        field('Firmware', f.firmware), field('Status', f.service)),
      h('label', { class: 'check', for: 'f-critical' }, f.critical, h('span', {}, 'Critical drive: the line stops without it')),
      h('p', { class: 'hint' }, 'Critical drives are flagged for a check against the record every 3 months instead of once a year.')),
    section('Motor nameplate', h('div', { class: 'grid grid-3' }, ...MOTOR_FIELDS.map(([k, label]) => field(label, motor[k])))),
    section('Lifecycle',
      h('p', { class: 'hint' }, 'From the maker’s product lifecycle page. Record the date you checked, because it changes.'),
      h('div', { class: 'grid' }, field('Lifecycle status', f.lcStatus), field('Date checked', f.checkedOn), field('Replacement model', f.successor, { wide: true }))),
    section('Notes', field('Notes', f.notes, { wide: true, hint: 'What it runs, where the keypad is, quirks. No passwords.' })),
    error,
    h('div', { class: 'form-actions' },
      Button({ label: editing ? 'Save details' : 'Add drive', variant: 'primary', block: true }),
      Button({ label: 'Cancel', block: true, href: editing ? `#/drive/${drive.id}` : '#/' })),
    dl('brands', BRANDS), dl('areas', areas));
  form.querySelector('.btn-primary').type = 'submit';

  const values = () => ({
    tag: f.tag.value, area: f.area.value, brand: f.brand.value, model: f.model.value, catalog: f.catalog.value, serial: f.serial.value, firmware: f.firmware.value,
    service: f.service.value, notes: f.notes.value, critical: f.critical.checked,
    lifecycle: { status: f.lcStatus.value, successor: f.successor.value, checkedOn: f.checkedOn.value },
    motor: Object.fromEntries(Object.entries(motor).map(([k, el]) => [k, el.value])),
  });
  const start = JSON.stringify(values());
  let saving = false;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (saving) return;
    error.textContent = '';
    if (!f.tag.value.trim()) { error.textContent = 'Give the drive a tag so you can find it.'; f.tag.setAttribute('aria-invalid', 'true'); f.tag.focus(); return; }
    f.tag.removeAttribute('aria-invalid');
    saving = true;
    const now = Date.now();
    // The free limit, checked again at save (another tab may have added a drive meanwhile).
    if (!editing && !license.canAdd(app.state.drives)) {
      saving = false;
      error.textContent = `The free version adds up to ${license.freeDrives} drives, and another one was just added. Your typing is still here: unlock VFD Vault from More to save it.`;
      return;
    }
    let next = editing ? updateDetails(app.state.drives.find((x) => x.id === drive.id) || drive, values(), now) : newDrive(values(), now);
    // A sample whose details you change becomes your own drive (and counts like one).
    if (next && editing && next.sample && JSON.stringify(values()) !== start) next = { ...next, sample: false };
    if (!next) { saving = false; error.textContent = 'That drive couldn’t be saved. Check the tag.'; return; }
    const ok = await app.putDrive(next);
    saving = false;
    if (!ok) return;
    app.leaveGuard = null; app.isDirty = null;
    toast(editing ? 'Details saved' : `${next.tag} added`);
    app.go(editing ? `#/drive/${next.id}` : `#/drive/${next.id}/settings`);
  });

  const node = h('div', { class: 'stack' },
    screenHead({ title: editing ? `Edit ${drive.tag}` : 'Add a drive', sub: editing ? 'Details, nameplate and lifecycle. Settings have their own screen.' : 'Only the tag is required. You can fill in the rest later.', back: editing ? { href: `#/drive/${drive.id}`, label: drive.tag } : { href: '#/', label: 'All drives' } }),
    form);
  return {
    title: editing ? `Edit ${drive.tag}` : 'Add a drive', node,
    isDirty: () => JSON.stringify(values()) !== start,
    leaveGuard: () => (JSON.stringify(values()) === start ? Promise.resolve(true) : ask({ title: 'Leave without saving?', body: 'The changes on this form will be lost.', yes: 'Leave', no: 'Keep editing', danger: true })),
    after: () => { if (!editing) f.tag.focus({ preventScroll: true }); },
  };
}

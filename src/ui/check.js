// Check the record against the drive itself: go down the saved settings, tap Matches or type what the
// drive shows. Saving records the check (who, when, how many matched). If anything was different, the
// tech can save what the drive shows as a new version labeled As found; the old record stays in History.
import { currentRevision, addCheck, addRevision, sameValue, cleanText, LIMITS } from '../core/model.js';
import { h, icon, Button, EmptyState, field, input, toast, ask, screenHead, section, plural } from './dom.js';
import { wantsNumber } from './editor.js';

let seq = 0;

export function checkView(app, d) {
  const rev = currentRevision(d);
  const head = screenHead({ title: 'Check against the drive', sub: d.tag, back: { href: `#/drive/${d.id}`, label: d.tag } });
  if (!rev || !rev.params.length) {
    return { title: `Check ${d.tag}`, node: h('div', { class: 'stack' }, head, EmptyState({
      title: 'Nothing to check yet', body: 'Write down the settings first. Then you can check them against the drive after a swap, a restore, or on a schedule.',
      action: { label: 'Write down settings', href: `#/drive/${d.id}/settings` },
    })) };
  }

  /** state: '' not checked, 'match', 'diff' */
  const rows = rev.params.map((p) => ({ p, seen: '', state: '' }));
  const progress = h('p', { class: 'change-count', role: 'status', 'aria-live': 'polite' });
  const by = input({ value: app.state.settings.name, max: LIMITS.by, autocomplete: 'name' });
  const note = input({ max: LIMITS.checkNote, placeholder: 'For example: after the drive swap' });
  const save = Button({ label: 'Save this check', variant: 'primary', block: true, icon: icon('check', 18) });
  save.type = 'submit';
  const counts = () => {
    const match = rows.filter((r) => r.state === 'match').length, diff = rows.filter((r) => r.state === 'diff').length;
    return { match, diff, checked: match + diff, skipped: rows.length - match - diff };
  };
  const refresh = () => {
    const c = counts();
    progress.textContent = c.checked ? `${c.checked} of ${rows.length} checked${c.diff ? `, ${c.diff} different` : ', all matching so far'}` : `${plural(rows.length, 'setting')} to check`;
    save.disabled = !c.checked;
  };

  const rowEl = (r) => {
    const id = 'c' + (++seq);
    const { p } = r;
    const saved = p.value + (p.unit ? ' ' + p.unit : '');
    const seen = h('input', { id, type: 'text', maxlength: LIMITS.value, autocomplete: 'off', spellcheck: 'false', inputmode: wantsNumber(p) ? 'decimal' : 'text', enterkeyhint: 'next', class: 'prow-value', placeholder: 'What the drive shows' });
    const result = h('div', { class: 'crow-result' });
    const matches = Button({ label: 'Matches', icon: icon('check', 18) });
    matches.setAttribute('aria-pressed', 'false');
    matches.setAttribute('aria-describedby', id + '-s');
    const el = h('div', { class: 'prow crow' },
      h('label', { class: 'prow-label', for: id }, p.code ? h('span', { class: 'code' }, p.code) : null, h('span', { class: 'prow-name' }, p.name || 'Parameter')),
      h('p', { class: 'crow-saved', id: id + '-s' }, 'Saved: ', h('strong', {}, saved)),
      h('div', { class: 'crow-controls' }, matches, h('div', { class: 'prow-input' }, seen, p.unit ? h('span', { class: 'unit', 'aria-hidden': 'true' }, p.unit) : null)),
      result);
    const show = () => {
      el.dataset.state = r.state;
      matches.setAttribute('aria-pressed', String(r.state === 'match' && sameValue(r.seen, p.value)));
      result.textContent = r.state === 'match' ? 'Matches' : r.state === 'diff' ? `Different: the drive shows ${r.seen}${p.unit ? ' ' + p.unit : ''}` : '';
      refresh();
    };
    seen.addEventListener('input', () => {
      r.seen = cleanText(seen.value, LIMITS.value);
      r.state = !r.seen ? '' : sameValue(r.seen, p.value) ? 'match' : 'diff';
      show();
    });
    matches.addEventListener('click', () => {
      if (r.state === 'match') { r.seen = ''; r.state = ''; seen.value = ''; } else { r.seen = p.value; r.state = 'match'; seen.value = p.value; }
      show();
    });
    return el;
  };

  const list = h('div', { class: 'prows' }, ...rows.map(rowEl));
  refresh();

  const form = h('form', { class: 'form', novalidate: true },
    h('p', { class: 'hint' }, 'Read each setting off the drive’s keypad or software. Tap Matches, or type what the drive shows if it’s different. Settings you leave blank are saved as not checked.'),
    section(`Settings in the ${rev.label === 'as-left' ? 'as-left ' : ''}record`, list),
    section('About this check', h('div', { class: 'grid' }, field('Checked by', by, { wide: true }), field('Note', note, { wide: true, hint: 'Optional.' }))),
    progress,
    h('div', { class: 'form-actions' }, save, Button({ label: 'Cancel', block: true, href: `#/drive/${d.id}` })));

  let saving = false;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const c = counts();
    if (saving || !c.checked) return;
    saving = true;
    const cur = app.state.drives.find((x) => x.id === d.id);
    if (!cur) { saving = false; app.go('#/'); return; }
    let next = addCheck(cur, { by: by.value, note: note.value, checked: c.checked, different: c.diff, skipped: c.skipped, revision: rev.id });
    let newVersion = false;
    if (c.diff) {
      newVersion = await ask({
        title: `Save what the drive shows as a new version?`,
        body: `${plural(c.diff, 'setting')} on the drive ${c.diff === 1 ? 'is' : 'are'} different from the record. A new version labeled As found keeps both: the current record stays in History.`,
        yes: 'Save as a new version', no: 'Keep the record as it is',
      });
      if (newVersion) {
        const found = new Map(rows.filter((r) => r.state === 'diff').map((r) => [r.p, r.seen]));
        const params = rev.params.map((p) => (found.has(p) ? { ...p, value: found.get(p) } : p));
        next = addRevision(next, { params, by: by.value, why: cleanText(note.value, LIMITS.why) || 'Found on the drive during a check', template: rev.template, label: 'as-found' }).drive;
      }
    }
    const ok = await app.putDrive(next);
    saving = false;
    if (!ok) return;
    app.leaveGuard = null;
    toast(c.diff ? `Check saved: ${plural(c.diff, 'setting')} different${newVersion ? ', new version saved' : ''}` : `Check saved: all ${plural(c.checked, 'setting')} matched`, c.diff ? 'warn' : 'ok');
    app.go(`#/drive/${d.id}`);
  });

  return {
    title: `Check ${d.tag}`,
    node: h('div', { class: 'stack' }, head, form),
    leaveGuard: () => (!counts().checked && !note.value.trim() ? Promise.resolve(true)
      : ask({ title: 'Leave without saving this check?', body: 'What you checked here will be lost.', yes: 'Leave', no: 'Keep checking', danger: true })),
  };
}

// Check the record against the drive itself: go down the saved settings, tap Matches or type what the
// drive shows. Saving records the check (who, when, how many matched). If anything was different, the
// tech can save what the drive shows as a new version labeled As found; the old record stays in History.
import { currentRevision, addCheck, addRevision, sameValue, fullCheck, cleanText, uid, LIMITS } from '../core/model.js';
import { h, icon, Button, EmptyState, field, input, toast, ask, screenHead, section, plural, enterMovesOn, wantsNumber } from './dom.js';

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
  // Made when the screen opens, so saving twice (a retry after a failed save) can't record two checks.
  const checkId = uid();
  const progress = h('p', { class: 'change-count check-progress', role: 'status', 'aria-live': 'polite' });
  // The same count as a bar (green for matches, amber for differences); the words above it are what's read out.
  const meter = h('div', { class: 'check-meter', 'aria-hidden': 'true' }, h('span', { class: 'check-meter-ok' }), h('span', { class: 'check-meter-diff' }));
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
    const all = rows.length || 1;
    meter.style.setProperty('--m-ok', (100 * c.match / all).toFixed(1) + '%');
    meter.style.setProperty('--m-diff', (100 * c.diff / all).toFixed(1) + '%');
  };

  const rowEl = (r) => {
    const id = 'c' + (++seq);
    const { p } = r;
    const saved = p.value + (p.unit ? ' ' + p.unit : '');
    const seen = h('input', { id, type: 'text', maxlength: LIMITS.value, autocomplete: 'off', spellcheck: 'false', inputmode: wantsNumber(p) ? 'decimal' : 'text', enterkeyhint: 'next', class: 'prow-value', placeholder: 'What the drive shows' });
    const result = h('div', { class: 'crow-result' });
    const matches = Button({ label: 'Matches', icon: icon('check', 18) });
    matches.setAttribute('aria-pressed', 'false');
    matches.setAttribute('aria-label', `Matches: ${[p.code, p.name].filter(Boolean).join(' ')}`);
    matches.setAttribute('aria-describedby', id + '-s');
    seen.setAttribute('aria-describedby', id + '-s');
    const el = h('div', { class: 'prow crow' },
      h('label', { class: 'prow-label', for: id }, p.code ? h('span', { class: 'code' }, p.code) : null, h('span', { class: 'prow-name' }, p.name || 'Parameter')),
      h('p', { class: 'crow-saved', id: id + '-s' }, 'Saved: ', h('strong', {}, saved)),
      h('div', { class: 'crow-controls' }, matches, h('div', { class: 'prow-input' }, seen, p.unit ? h('span', { class: 'unit', 'aria-hidden': 'true' }, p.unit) : null)),
      result);
    const show = () => {
      el.dataset.state = r.state;
      matches.setAttribute('aria-pressed', String(r.state === 'match' && sameValue(r.seen, p.value, p.unit)));
      result.textContent = r.state === 'match' ? 'Matches' : r.state === 'diff' ? `Different: the drive shows ${r.seen}${p.unit ? ' ' + p.unit : ''}` : '';
      refresh();
    };
    // A match shows as soon as it's typed; "different" waits until the box is left, so typing 10.5 doesn't
    // flash "Different: 1" on the way.
    const judge = (final) => {
      r.seen = cleanText(seen.value, LIMITS.value);
      r.state = !r.seen ? '' : sameValue(r.seen, p.value, p.unit) ? 'match' : final || r.state === 'diff' ? 'diff' : '';
      show();
    };
    seen.addEventListener('input', () => judge(false));
    seen.addEventListener('change', () => judge(true));
    r.judge = judge;
    matches.addEventListener('click', () => {
      if (r.state === 'match') { r.seen = ''; r.state = ''; seen.value = ''; show(); return; }
      r.seen = p.value; r.state = 'match'; seen.value = p.value;
      show();
      // On to the next setting not yet checked, so a run of matches is one tap each.
      const next = rows.slice(rows.indexOf(r) + 1).find((x) => !x.state);
      const to = next?.matches || save;
      to.scrollIntoView?.({ block: 'center' });
      to.focus({ preventScroll: true });
    });
    r.matches = matches;
    return el;
  };

  const list = h('div', { class: 'prows' }, ...rows.map(rowEl));
  enterMovesOn(list);
  refresh();

  const form = h('form', { class: 'form', novalidate: true },
    h('p', { class: 'hint' }, 'Read each setting off the drive’s keypad or software. Tap Matches, or type what the drive shows if it’s different. Settings you leave blank are saved as not checked.'),
    section(`Settings in the ${rev.label === 'as-left' ? 'as-left ' : ''}record`, list),
    section('About this check', h('div', { class: 'grid' }, field('Checked by', by, { wide: true }), field('Note', note, { wide: true, hint: 'Optional.' }))),
    h('div', { class: 'check-bar' }, progress, meter,
      h('div', { class: 'form-actions' }, save, Button({ label: 'Cancel', block: true, href: `#/drive/${d.id}` }))));

  let saving = false;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    for (const r of rows) r.judge(true); // a value still being typed counts
    const c = counts();
    if (saving || !c.checked) return;
    saving = true;
    try {
      const cur = app.state.drives.find((x) => x.id === d.id);
      if (!cur) { app.go('#/'); return; }
      const differ = rows.filter((r) => r.state === 'diff');
      const diffs = differ.map((r) => ({ code: r.p.code, name: r.p.name, record: r.p.value, seen: r.seen }));
      // If someone saved new settings while this check was open, the check still counts, but what the
      // drive showed is not turned into a version on top of settings it was never compared with.
      const moved = currentRevision(cur)?.id !== rev.id;
      let kept = '';
      if (differ.length && !moved) {
        const answer = await ask({
          title: 'Which is right, the drive or the record?',
          body: `${plural(differ.length, 'setting')} on the drive ${differ.length === 1 ? 'is' : 'are'} different from the record. If the drive is right, its values are saved as a new version labeled As found, and the old record stays in History. If the record is right, the check is saved and the drive still needs setting back.`,
          yes: 'The drive is right: save as new version', no: 'The record is right: I’ll set the drive back', onClose: null,
        });
        if (answer === null) return; // closed without choosing: nothing is saved, the check stays open
        kept = answer ? 'drive' : 'record';
      }
      let next = addCheck(cur, { id: checkId, by: by.value, note: note.value, checked: c.checked, different: c.diff, skipped: c.skipped, revision: rev.id, diffs, kept });
      let newVersion = false;
      if (kept === 'drive') {
        const found = new Map(differ.map((r) => [r.p, r.seen]));
        const params = rev.params.map((p) => (found.has(p) ? { ...p, value: found.get(p) } : p));
        const why = cleanText(note.value, LIMITS.why) || `Found on the drive during a check${c.skipped ? ` (${plural(c.skipped, 'setting')} not checked kept their saved values)` : ''}`;
        const res = addRevision(next, { params, by: by.value, why, template: rev.template, label: 'as-found' });
        next = res.drive; newVersion = res.changed;
      }
      if (!await app.putDrive(next)) return;
      app.leaveGuard = null; app.isDirty = null;
      const partial = !fullCheck({ checked: c.checked, skipped: c.skipped })
        ? ` Only ${c.checked} of ${rows.length} checked, so this drive still needs a full check.` : '';
      const msg = (!c.diff ? `Check saved: all ${plural(c.checked, 'setting')} matched.` : '')
        + (!c.diff ? '' : moved ? 'Check saved. The settings were changed while you checked, so no new version was made.'
          : `Check saved: ${plural(c.diff, 'setting')} different${kept === 'drive' ? (newVersion ? ', new version saved.' : '.') : '. Set the drive back to match the record.'}`)
        + partial;
      toast(msg, c.diff || partial ? 'warn' : 'ok');
      app.go(`#/drive/${d.id}`);
    } finally {
      saving = false;
    }
  });

  return {
    title: `Check ${d.tag}`,
    node: h('div', { class: 'stack' }, head, form),
    isDirty: () => !!counts().checked || !!note.value.trim(),
    leaveGuard: () => (!counts().checked && !note.value.trim() ? Promise.resolve(true)
      : ask({ title: 'Leave without saving this check?', body: 'What you checked here will be lost.', yes: 'Leave', no: 'Keep checking', danger: true })),
  };
}

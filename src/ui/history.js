// Every saved version of a drive's settings: when, who, why and what changed. Compare any two, or put
// an older version back (which saves it as a new version, so the history is never rewritten).
import { historySummary, diffParams, addRevision, LIMITS, cleanText, VERSION_LABELS } from '../core/model.js';
import { h, icon, pill, Button, Card, EmptyState, field, select, toast, ask, screenHead, section, fmtDateTime, plural } from './dom.js';

const KIND = { changed: 'Changed', added: 'Added', removed: 'Removed', same: 'Same' };

export function historyView(app, d) {
  const root = h('div', { class: 'stack' }, screenHead({ title: 'Change history', sub: d.tag, back: { href: `#/drive/${d.id}`, label: d.tag } }));
  if (!d.revisions.length) {
    root.append(EmptyState({ title: 'No versions yet', body: 'Each time settings are saved, a version is kept here with who changed it and why.', action: { label: 'Write down settings', href: `#/drive/${d.id}/settings` } }));
    return { title: `History for ${d.tag}`, node: root };
  }
  const n = d.revisions.length;
  const label = (i) => `Version ${i + 1}${d.revisions[i].label ? ' (' + VERSION_LABELS[d.revisions[i].label] + ')' : ''} · ${fmtDateTime(d.revisions[i].at)}${i === n - 1 ? ' (current)' : ''}`;

  if (n > 1) {
    const from = select(d.revisions.map((_, i) => [String(i), label(i)]), String(n - 2));
    const to = select(d.revisions.map((_, i) => [String(i), label(i)]), String(n - 1));
    const showSame = h('input', { type: 'checkbox', id: 'show-same' });
    const out = h('div', { class: 'compare-out', 'aria-live': 'polite' });
    const draw = () => {
      const a = d.revisions[+from.value], b = d.revisions[+to.value];
      const rows = diffParams(a.params, b.params).filter((r) => showSame.checked || r.kind !== 'same');
      out.replaceChildren(rows.length ? diffTable(rows, `Settings in version ${+from.value + 1} compared with version ${+to.value + 1}`) : h('p', { class: 'muted' }, from.value === to.value ? 'Pick two different versions to compare.' : 'These two versions have the same settings.'));
    };
    from.addEventListener('change', draw); to.addEventListener('change', draw); showSame.addEventListener('change', draw);
    root.append(section('Compare', Card({},
      h('div', { class: 'grid' }, field('From', from, { wide: true }), field('To', to, { wide: true })),
      h('label', { class: 'check' }, showSame, h('span', {}, 'Show settings that didn’t change')),
      out)));
    draw();
  }

  const items = historySummary(d).map(({ rev, index, first, changes }) => {
    // Each version's table is built when it's first opened, so a long history opens fast.
    const body = h('div', { class: 'rev-body' });
    const fill = () => {
      if (body.dataset.filled) return;
      body.dataset.filled = '1';
      const rows = diffParams(first ? [] : d.revisions[index - 1].params, rev.params).filter((r) => r.kind !== 'same');
      body.prepend(rows.length ? diffTable(rows, `What changed in version ${index + 1}`) : h('p', { class: 'muted' }, 'No settings in this version.'));
    };
    if (index < n - 1) {
      const restore = Button({ label: 'Use these settings again', size: 'sm', icon: icon('history', 16) });
      restore.addEventListener('click', async () => {
        const yes = await ask({ title: `Put version ${index + 1} back?`, body: `This saves version ${index + 1}'s settings as a new version. Nothing in the history is deleted.`, yes: 'Save as new version' });
        if (!yes) return;
        const fresh = app.state.drives.find((x) => x.id === d.id) || d;
        const r = addRevision(fresh, { params: rev.params, by: app.state.settings.name, why: cleanText(`Put back version ${index + 1} from ${fmtDateTime(rev.at)}`, LIMITS.why), template: rev.template }, Date.now());
        if (!r.changed) { toast('Those are already the current settings', 'warn'); return; }
        if (await app.putDrive(r.drive)) { toast(`Version ${index + 1} put back as the current settings`); app.go(`#/drive/${d.id}`); }
      });
      body.append(restore);
    }
    const det = h('details', { class: 'rev', open: index === n - 1 ? true : null },
      h('summary', {},
        h('span', { class: 'rev-head' }, h('strong', {}, `Version ${index + 1}`), index === n - 1 ? h('span', { class: 'pill pill-ok' }, 'Current') : null, rev.label ? pill(VERSION_LABELS[rev.label], 'accent') : null),
        h('span', { class: 'rev-when' }, fmtDateTime(rev.at), rev.by ? ` · ${rev.by}` : ''),
        rev.why ? h('span', { class: 'rev-why' }, rev.why) : null,
        h('span', { class: 'rev-count' }, first ? `First record · ${plural(rev.params.length, 'setting')}` : plural(changes, 'change'))),
      body);
    if (det.open) fill(); else det.addEventListener('toggle', () => { if (det.open) fill(); });
    return h('li', {}, det);
  });
  root.append(section('Versions', h('ol', { class: 'rev-list', reversed: true }, ...items)));
  return { title: `History for ${d.tag}`, node: root };
}

function diffTable(rows, caption) {
  return h('div', { class: 'table-wrap' }, h('table', { class: 'params diff' },
    h('caption', { class: 'sr-only' }, caption),
    h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Parameter'), h('th', { scope: 'col', class: 'num' }, 'Before'), h('th', { scope: 'col', class: 'num' }, 'After'))),
    h('tbody', {}, ...rows.map((r) => h('tr', { 'data-kind': r.kind },
      h('td', {}, h('span', { class: 'code' }, r.code || ''), ' ', r.name, h('span', { class: 'kind' }, KIND[r.kind])),
      h('td', { class: 'num before' }, r.before ? r.before + (r.unit ? ' ' + r.unit : '') : '—'),
      h('td', { class: 'num after' }, r.after ? r.after + (r.unit ? ' ' + r.unit : '') : '—'))))));
}

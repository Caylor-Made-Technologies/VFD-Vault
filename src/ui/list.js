// All drives on this phone, grouped by area, with search. The first screen.
import { searchDrives, groupByArea, currentRevision, lifecycleFlag, SERVICE } from '../core/model.js';
import { h, icon, pill, agoPhrase, plural, EmptyState, Button, toast } from './dom.js';
import { sampleDrives } from './samples.js';

let lastQuery = '';

export function listView(app) {
  const drives = app.state.drives;
  const root = h('div', { class: 'stack' });

  if (!drives.length) {
    root.append(
      h('div', { class: 'hero-intro' },
        h('p', { class: 'eyebrow' }, 'Every brand. Offline.'),
        h('h1', { tabindex: '-1' }, 'Never lose a drive’s settings again'),
        h('p', { class: 'lead' }, 'Write down each VFD’s settings once. VFD Vault keeps every change with who and why, prints a one-page sheet with a QR label for the panel door, and works with no signal.')),
      EmptyState({
        title: 'No drives yet',
        body: 'Add your first drive, or load three sample drives to see how it works. Samples are marked and easy to remove.',
        action: { label: 'Add your first drive', href: '#/new' },
        secondary: { label: 'Load sample drives', onClick: async () => {
          if (await app.commit({ ...app.state, drives: [...app.state.drives, ...sampleDrives()] })) { toast('Sample drives loaded'); app.go('#/'); }
        } },
      }),
      h('ul', { class: 'feature-list' },
        feature('sliders', 'Settings for any brand', 'Starter lists for PowerFlex, ABB, Yaskawa, Invertek and Danfoss, or your own.'),
        feature('history', 'Every change kept', 'See what changed, when, who did it and why. Compare any two versions.'),
        feature('print', 'Paper backup and QR label', 'One-page sheet for the panel, with a code that opens the drive here.')),
    );
    return { title: 'Drives', node: root };
  }

  const flagged = drives.filter((d) => lifecycleFlag(d));
  const samples = drives.some((d) => d.sample);
  root.append(h('header', { class: 'screen-head' }, h('div', { class: 'head-row' },
    h('div', { class: 'head-text' }, h('h1', { tabindex: '-1' }, 'Drives'), h('p', { class: 'sub' }, plural(drives.length, 'drive') + ' on this phone')),
    h('div', { class: 'head-actions' }, Button({ label: 'Print all', size: 'sm', href: '#/print', icon: icon('print', 18) })))));

  const search = h('input', { type: 'search', id: 'q', placeholder: 'Search tag, area, brand, model, serial', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'search' });
  search.value = lastQuery;
  root.append(h('div', { class: 'searchbar' }, h('label', { for: 'q', class: 'sr-only' }, 'Search drives'), icon('search', 20), search));

  if (flagged.length) {
    root.append(h('div', { class: 'notice notice-warn' }, icon('alert', 18),
      h('span', {}, `${plural(flagged.length, 'drive')} ${flagged.length === 1 ? 'needs' : 'need'} a lifecycle look: discontinued, end of sale announced, or not checked in a year.`)));
  }
  if (samples) root.append(h('p', { class: 'muted small' }, 'Sample drives are marked. Remove them any time from More.'));

  const results = h('div', { class: 'results' });
  const status = h('p', { class: 'sr-only', role: 'status', 'aria-live': 'polite' });
  root.append(status, results);

  const draw = () => {
    lastQuery = search.value;
    const found = searchDrives(drives, search.value);
    results.replaceChildren();
    if (!found.length) {
      results.append(h('div', { class: 'none-found' }, h('p', {}, 'No drive matches “', search.value.trim(), '”.'), Button({ label: 'Clear search', size: 'sm', onClick: () => { search.value = ''; draw(); search.focus(); } })));
    } else {
      for (const g of groupByArea(found)) {
        results.append(h('h2', { class: 'sec-title' }, g.area || 'No area set', h('span', { class: 'count' }, String(g.drives.length))),
          h('ul', { class: 'drive-list' }, ...g.drives.map((d) => h('li', {}, row(d)))));
      }
    }
    status.textContent = search.value.trim() ? `${plural(found.length, 'drive')} found` : '';
  };
  search.addEventListener('input', draw);
  draw();
  return { title: 'Drives', node: root };
}

function feature(ico, title, body) {
  return h('li', { class: 'feature' }, h('span', { class: 'feature-ico' }, icon(ico, 22)), h('div', {}, h('strong', {}, title), h('span', {}, body)));
}

function row(d) {
  const rev = currentRevision(d);
  const flag = lifecycleFlag(d);
  const meta = [d.brand, d.model].filter(Boolean).join(' ') || 'Brand and model not set';
  const pills = h('span', { class: 'row-pills' });
  if (d.sample) pills.append(pill('Sample', 'accent'));
  if (d.service !== 'in-service') pills.append(pill(SERVICE[d.service], 'muted'));
  if (flag === 'alarm') pills.append(pill('Discontinued', 'alarm'));
  if (flag === 'warn') pills.append(pill('End of sale', 'warn'));
  if (flag === 'stale') pills.append(pill('Recheck lifecycle', 'warn'));
  return h('a', { class: 'drive-row', href: '#/drive/' + d.id },
    h('span', { class: 'row-main' },
      h('span', { class: 'row-tag' }, d.tag),
      h('span', { class: 'row-meta' }, meta),
      h('span', { class: 'row-sub' }, rev ? `${plural(rev.params.length, 'setting')} · changed ${agoPhrase(rev.at)}` : 'No settings saved yet'),
      pills.childNodes.length ? pills : null),
    icon('chevron', 20));
}

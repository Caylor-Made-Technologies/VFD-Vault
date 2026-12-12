// All drives on this phone, grouped by area, with search. The first screen.
import { searchDrives, groupByArea, currentRevision, lifecycleFlag, checkDue, faultCounts, SERVICE } from '../core/model.js';
import { h, icon, pill, agoPhrase, plural, EmptyState, Button, toast } from './dom.js';
import { powerGauge, countUp } from './fx.js';
import { sampleDrives } from './samples.js';
import { backupReminder } from './reminders.js';
import { license } from '../license.js';

let lastQuery = '';
let lastFilter = 'all';

// Quick filters over the list. "Needs a look": anything the app is warning about.
const repeatFault = (d) => faultCounts(d).some((c) => c.count > 1);
const FILTERS = [
  ['all', 'All', () => true, ''],
  ['attention', 'Needs a look', (d) => !!lifecycleFlag(d) || !!checkDue(d)?.due || repeatFault(d), 'warn'],
  ['critical', 'Critical', (d) => d.critical, 'alarm'],
  ['check', 'Check due', (d) => !!checkDue(d)?.due, 'warn'],
];

export function listView(app) {
  const drives = app.state.drives;
  const root = h('div', { class: 'stack' });

  if (!drives.length) {
    root.append(
      h('div', { class: 'hero-intro' },
        h('div', { class: 'welcome-art' }, powerGauge()),
        h('p', { class: 'eyebrow' }, 'Every brand. Offline.'),
        h('h1', { tabindex: '-1', class: 'hero-title' }, 'Never lose a drive’s settings again'),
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
    root.querySelector('.state-box .btn-primary')?.classList.add('btn-cta');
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
  const remind = backupReminder(app);
  if (remind) {
    root.append(h('div', { class: 'notice notice-warn' }, icon('alert', 18),
      h('span', {}, remind),
      Button({ label: 'Download backup', icon: icon('download', 18), onClick: async (e) => {
        const b = e.currentTarget; b.disabled = true;
        try {
          // Loaded only when tapped, so the backup code costs the drive list nothing at first paint.
          const { downloadFullBackup } = await import('./backupfile.js');
          if (await downloadFullBackup(app)) { b.closest('.notice')?.remove(); return; }
        } catch { toast("The backup couldn't be made. Try again.", 'alarm'); }
        b.disabled = false;
      } })));
  }
  if (samples) root.append(h('p', { class: 'muted small' }, 'Sample drives are marked. Remove them any time from More.'));
  if (license.enforced && !license.unlocked) {
    const used = license.used(drives);
    if (used >= license.freeDrives) {
      root.append(h('div', { class: 'notice notice-accent' }, icon('bolt', 18),
        h('span', {}, `The free version adds up to ${license.freeDrives} drives. Your ${used} drives stay yours and are never locked; unlock once to add more.`),
        Button({ label: `Unlock for ${license.price}`, href: '#/unlock' })));
    } else if (used) {
      root.append(h('div', { class: 'muted small free-left' }, h('span', {}, `${used} of ${license.freeDrives} free drives used.`), Button({ label: 'Unlock unlimited', size: 'sm', href: '#/unlock' })));
    }
  }

  const counts = Object.fromEntries(FILTERS.map(([k, , fn]) => [k, drives.filter(fn).length]));
  if (!counts[lastFilter]) lastFilter = 'all';
  const chips = FILTERS.filter(([k]) => k === 'all' || counts[k]).map(([k, label, , tone]) => {
    // The number is drawn big above its label (CSS), but read as "Critical 2".
    const n = h('span', { class: 'count', 'aria-hidden': 'true' }, String(counts[k]));
    const b = h('button', { type: 'button', class: 'chip stat', 'data-tone': tone || null, 'aria-pressed': String(k === lastFilter), 'aria-label': `${label} ${counts[k]}` }, h('span', { class: 'stat-label' }, label), ' ', n);
    countUp(n, counts[k]);
    b.addEventListener('click', () => { lastFilter = k; for (const c of chips) c.setAttribute('aria-pressed', String(c === b)); draw(); });
    return b;
  });
  if (chips.length > 1) root.append(h('div', { class: 'chips stats', role: 'group', 'aria-label': 'Filter drives' }, ...chips));

  const results = h('div', { class: 'results' });
  const status = h('p', { class: 'sr-only', role: 'status', 'aria-live': 'polite' });
  root.append(status, results);

  const draw = () => {
    lastQuery = search.value;
    const keep = FILTERS.find(([k]) => k === lastFilter)[2];
    const found = searchDrives(drives, search.value).filter(keep);
    results.replaceChildren();
    if (!found.length) {
      const what = search.value.trim() ? h('p', {}, 'No drive matches “', search.value.trim(), '”', lastFilter !== 'all' ? ' in this filter.' : '.') : h('p', {}, 'No drives in this filter.');
      results.append(h('div', { class: 'none-found' }, what, Button({ label: 'Show all drives', size: 'sm', onClick: () => { search.value = ''; lastFilter = 'all'; for (const c of chips) c.setAttribute('aria-pressed', String(c === chips[0])); draw(); search.focus(); } })));
    } else {
      for (const g of groupByArea(found)) {
        results.append(h('h2', { class: 'sec-title' }, g.area || 'No area set', h('span', { class: 'count' }, String(g.drives.length))),
          h('ul', { class: 'drive-list' }, ...g.drives.map((d, i) => { const li = h('li', {}, row(d)); li.style.setProperty('--i', String(Math.min(i, 8))); return li; })));
      }
    }
    status.textContent = search.value.trim() || lastFilter !== 'all' ? `${plural(found.length, 'drive')} shown` : '';
  };
  // Wait for a pause in typing, so a long list doesn't redraw on every letter.
  let timer = 0;
  search.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(draw, 120); });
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
  if (d.critical) pills.append(pill('Critical', 'accent'));
  if (checkDue(d)?.due) pills.append(pill('Check due', 'warn'));
  if (faultCounts(d).some((c) => c.count > 1)) pills.append(pill('Repeat fault', 'warn'));
  if (d.service !== 'in-service') pills.append(pill(SERVICE[d.service], 'muted'));
  if (flag === 'alarm') pills.append(pill('Discontinued', 'alarm'));
  if (flag === 'warn') pills.append(pill('End of sale', 'warn'));
  if (flag === 'stale') pills.append(pill('Recheck lifecycle', 'warn'));
  // The light down the row's left edge: red for a discontinued drive, amber for anything to look at.
  const state = flag === 'alarm' ? 'alarm' : d.service !== 'in-service' ? 'off'
    : flag || checkDue(d)?.due || faultCounts(d).some((c) => c.count > 1) ? 'warn' : 'ok';
  return h('a', { class: 'drive-row', href: '#/drive/' + d.id, 'data-state': state },
    h('span', { class: 'row-main' },
      h('span', { class: 'row-tag' }, d.tag),
      h('span', { class: 'row-meta' }, meta),
      h('span', { class: 'row-sub' }, rev ? `${plural(rev.params.length, 'setting')} · changed ${agoPhrase(rev.at)}` : 'No settings saved yet'),
      pills.childNodes.length ? pills : null),
    icon('chevron', 20));
}

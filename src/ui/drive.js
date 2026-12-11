// One drive: the picture, its current settings, details, motor nameplate, lifecycle, photos, notes.
import { currentRevision, SERVICE, LIFECYCLE, MOTOR_FIELDS, LIMITS, VERSION_LABELS, lifecycleFlag, checkDue, uid } from '../core/model.js';
import { ioBlock, faultBlock, checkBlock } from './records.js';
import { shrinkPhoto } from '../store.js';
import { h, icon, pill, Button, Card, EmptyState, Sheet, fmtDateTime, fmtDay, agoPhrase, plural, toast, armedButton, screenHead, section, download } from './dom.js';
import { driveHero } from './hero.js';

let urls = [];
/** A section the app can bring into view after a save (see app.focusSection). */
const sec = (id, title, ...kids) => { const el = section(title, ...kids); el.id = 'sec-' + id; el.querySelector('h2').tabIndex = -1; return el; };
const freeUrls = () => { urls.forEach((u) => URL.revokeObjectURL(u)); urls = []; };

export function driveView(app, d) {
  freeUrls();
  const rev = currentRevision(d);
  const flag = lifecycleFlag(d);
  const root = h('div', { class: 'stack' });
  const sub = [d.area, [d.brand, d.model].filter(Boolean).join(' ')].filter(Boolean).join(' · ');
  root.append(screenHead({ title: d.tag, sub: sub || 'Add the brand and model under Edit details', back: { href: '#/', label: 'All drives' } }));

  const pills = h('div', { class: 'pills' });
  if (d.sample) pills.append(pill('Sample drive', 'accent'));
  if (d.critical) pills.append(pill('Critical', 'accent'));
  if (checkDue(d)?.due) pills.append(pill('Check due', 'warn'));
  pills.append(pill(SERVICE[d.service], d.service === 'in-service' ? 'ok' : 'muted'));
  const lcTone = { alarm: 'alarm', warn: 'warn', stale: 'warn' }[flag] || (d.lifecycle.status === 'active' ? 'ok' : 'muted');
  pills.append(pill('Lifecycle: ' + LIFECYCLE[d.lifecycle.status], lcTone));

  const hero = h('div', { class: 'hero' }, driveHero(d));
  root.append(hero, pills);

  root.append(h('div', { class: 'actions' },
    Button({ label: rev ? 'Change settings' : 'Write down settings', variant: 'primary', block: true, href: `#/drive/${d.id}/settings`, icon: icon('sliders', 20) }),
    h('div', { class: 'actions-row' },
      Button({ label: 'History', href: `#/drive/${d.id}/history`, icon: icon('history', 18) }),
      Button({ label: 'Print sheet', href: `#/drive/${d.id}/print`, icon: icon('print', 18) }),
      Button({ label: 'Edit details', href: `#/drive/${d.id}/edit`, icon: icon('edit', 18) })),
    // After a drive swap or a restore, checking is the first job, so it sits up here too.
    rev?.params.length ? Button({ label: 'Check against the drive', variant: checkDue(d)?.due ? 'primary' : undefined, block: true, href: `#/drive/${d.id}/check`, icon: icon('check', 18) }) : null));

  // current settings
  if (rev && rev.params.length) {
    const table = h('table', { class: 'params' },
      h('caption', { class: 'sr-only' }, `Current settings for ${d.tag}`),
      h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Parameter'), h('th', { scope: 'col' }, 'Name'), h('th', { scope: 'col', class: 'num' }, 'Value'))),
      h('tbody', {}, ...rev.params.map((p) => h('tr', {}, h('td', { class: 'code' }, p.code || '—'), h('td', {}, p.name), h('td', { class: 'num' }, h('strong', {}, p.value), p.unit ? h('span', { class: 'unit' }, ' ' + p.unit) : null)))));
    const savedLine = h('p', { class: 'saved-by' }, `Saved ${agoPhrase(rev.at)}${rev.by ? ' by ' + rev.by : ''}`, h('span', { class: 'muted' }, ` (${fmtDateTime(rev.at)})`), rev.label ? h('span', { class: 'ver-label' }, pill(VERSION_LABELS[rev.label], 'accent')) : null);
    root.append(section('Current settings', Card({}, h('div', { class: 'table-wrap' }, table), savedLine, rev.why ? h('p', { class: 'why' }, '“', rev.why, '”') : null,
      d.revisions.length > 1 ? h('a', { class: 'link', href: `#/drive/${d.id}/history` }, `${plural(d.revisions.length - 1, 'earlier version')}: see what changed`) : null)));
  } else {
    root.append(section('Current settings', EmptyState({
      title: 'No settings saved yet',
      body: 'Read the changed parameters off the keypad (or the old drive’s paperwork) and write them down here. A starter list for this brand is filled in for you.',
      action: { label: 'Write down settings', href: `#/drive/${d.id}/settings` },
    })));
  }

  // details
  const dl = (pairs) => h('dl', { class: 'facts' }, ...pairs.filter(([, v]) => v).flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]));
  const details = dl([['Brand', d.brand], ['Model', d.model], ['Catalog number', d.catalog], ['Serial', d.serial], ['Firmware', d.firmware], ['Area', d.area], ['Status', SERVICE[d.service]]]);
  const motor = dl(MOTOR_FIELDS.map(([k, label, unit]) => [label, d.motor[k] ? d.motor[k] + (unit ? ' ' + unit : '') : '']));
  const driveSec = (section('Drive', details.childNodes.length ? Card({}, details) : Card({}, h('p', { class: 'muted' }, 'No details yet. '), h('a', { class: 'link', href: `#/drive/${d.id}/edit` }, 'Add details'))));
  const motorSec = (section('Motor nameplate', motor.childNodes.length ? Card({}, motor) : Card({}, h('p', { class: 'muted' }, 'Not filled in. '), h('a', { class: 'link', href: `#/drive/${d.id}/edit` }, 'Add the nameplate'))));

  const lc = d.lifecycle;
  const lcCard = Card({ tone: flag === 'alarm' ? 'alarm' : flag ? 'warn' : undefined },
    dl([['Status', LIFECYCLE[lc.status]], ['Replacement', lc.successor], ['Checked', lc.checkedOn ? fmtDay(lc.checkedOn) : 'Not recorded']]),
    h('p', { class: 'hint' }, flag === 'alarm' ? 'This model is discontinued. Keep a spare or plan the replacement before this one fails.'
      : flag === 'warn' ? 'End of sale has been announced. Consider buying a spare while you still can.'
        : flag === 'stale' ? 'Last checked over a year ago. Look it up on the maker’s lifecycle page and update it.'
          : 'Look the catalog number up on the maker’s product lifecycle page and record what it says and the date you checked.'));
  // Order: what a tech at the cabinet reaches for first (settings, faults, wiring), then the record keeping.
  root.append(
    sec('faults', 'Fault log', faultBlock(app, d)),
    sec('wiring', 'Wiring and I/O', ioBlock(app, d)));
  if (d.notes) root.append(section('Notes', Card({}, h('p', { class: 'notes' }, d.notes))));
  root.append(
    sec('checks', 'Checked against the drive', checkBlock(app, d)),
    section('Photos', photoBlock(app, d)),
    motorSec, driveSec,
    section('Lifecycle', lcCard),
    section('Share', shareBlock(app, d)));

  root.append(h('div', { class: 'danger-zone' }, armedButton({
    label: 'Delete this drive', armedLabel: 'Tap again to delete ' + d.tag + ' and its history',
    onConfirm: async () => { if (await app.removeDrive(d.id)) { toast(`Deleted ${d.tag}`); app.go('#/'); } },
  })));
  return { title: d.tag, node: root };
}

function photoBlock(app, d) {
  const wrap = h('div', { class: 'photos' });
  const grid = h('div', { class: 'photo-grid' });
  wrap.append(grid);
  for (const id of d.photos) {
    const btn = h('button', { class: 'thumb', type: 'button', 'aria-label': 'Open photo' });
    grid.append(btn);
    app.store.getPhoto(id).then((blob) => {
      if (!blob) { btn.remove(); return; }
      const u = URL.createObjectURL(blob); urls.push(u);
      btn.append(h('img', { src: u, alt: `Photo of ${d.tag}`, loading: 'lazy' }));
      btn.addEventListener('click', () => openPhoto(app, d, id, u));
    });
  }
  const file = h('input', { type: 'file', accept: 'image/*', id: 'photo-in', class: 'sr-only', tabindex: '-1', 'aria-label': 'Choose a photo' });
  const add = Button({ label: d.photos.length ? 'Add a photo' : 'Add a photo of the keypad or nameplate', icon: icon('camera', 18), block: true });
  add.addEventListener('click', () => file.click());
  if (d.photos.length >= LIMITS.photos) { add.disabled = true; add.lastChild.textContent = `Photo limit reached (${LIMITS.photos})`; }
  file.addEventListener('change', async () => {
    const f = file.files?.[0];
    file.value = '';
    if (!f) return;
    add.disabled = true;
    try {
      const blob = await shrinkPhoto(f);
      const id = uid();
      const stored = await app.store.putPhoto(id, blob);
      const fresh = app.state.drives.find((x) => x.id === d.id);
      if (!fresh) return;
      if (await app.putDrive({ ...fresh, photos: [...fresh.photos, id], updatedAt: Math.max(Date.now(), fresh.updatedAt + 1) })) {
        toast(stored ? 'Photo saved' : 'Photo added, but this browser can only keep it until you close the app', stored ? 'ok' : 'warn');
        app.go(`#/drive/${d.id}`);
      }
    } catch {
      toast("That photo couldn't be read. Try a JPEG or PNG.", 'alarm');
    } finally { add.disabled = false; }
  });
  wrap.append(file, add, h('p', { class: 'hint' }, 'Photos are made smaller and the camera’s location data is removed before saving.'));
  return wrap;
}

function openPhoto(app, d, id, url) {
  const s = Sheet({ title: `Photo of ${d.tag}` });
  s.body.append(h('img', { class: 'photo-full', src: url, alt: `Photo of ${d.tag}` }), armedButton({
    label: 'Delete this photo', armedLabel: 'Tap again to delete the photo',
    onConfirm: async () => {
      const fresh = app.state.drives.find((x) => x.id === d.id);
      if (!fresh) return;
      if (await app.putDrive({ ...fresh, photos: fresh.photos.filter((p) => p !== id), updatedAt: Math.max(Date.now(), fresh.updatedAt + 1) })) {
        await app.store.deletePhoto(id);
        s.close();
        toast('Photo deleted');
        app.go(`#/drive/${d.id}`);
      }
    },
  }));
}

/** The drive's settings as plain text, for a text message or an email. */
export function settingsText(d) {
  const rev = currentRevision(d);
  const head = [d.tag, [d.brand, d.model].filter(Boolean).join(' '), d.area].filter(Boolean).join(' · ');
  if (!rev) return `${head}\nNo settings saved yet.`;
  const saved = `Settings saved ${fmtDateTime(rev.at)}${rev.by ? ' by ' + rev.by : ''}${rev.label ? ' (' + VERSION_LABELS[rev.label] + ')' : ''}`;
  return [head, saved, '', ...rev.params.map((p) => `${[p.code, p.name].filter(Boolean).join(' ')}: ${p.value}${p.unit ? ' ' + p.unit : ''}`)].join('\n');
}

function shareBlock(app, d) {
  const file = Button({ label: 'Send this drive to another phone', icon: icon('upload', 18), block: true });
  file.addEventListener('click', async () => {
    file.disabled = true;
    try {
      const { backupBlob } = await import('./backupfile.js');
      const { blob, missed } = await backupBlob(app, [d]);
      const name = `vfd-vault-${d.tag.replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'drive'}-${new Date().toISOString().slice(0, 10)}.json`;
      const f = typeof File === 'function' ? new File([blob], name, { type: 'application/json' }) : null;
      const note = missed ? ` ${plural(missed, 'photo')} couldn\u2019t be read and ${missed === 1 ? 'was' : 'were'} left out.` : '';
      if (f && navigator.canShare?.({ files: [f] })) {
        try { await navigator.share({ files: [f], title: `${d.tag} from VFD Vault` }); toast('Sent. On the other phone, open More, then Restore or add drives from a file. Nothing there is deleted.' + note, missed ? 'warn' : 'ok'); }
        catch (e) { if (e?.name !== 'AbortError') { download(name, blob); toast('Couldn\u2019t open sharing, so the file was downloaded. Send it by email or text.' + note, 'warn'); } }
      } else {
        download(name, blob);
        toast(`File downloaded. Send it by email or text. On the other phone, open More, then Restore or add drives from a file.${note}`, missed ? 'warn' : 'ok');
      }
    } catch { toast("The file couldn't be made. Try again.", 'alarm'); }
    finally { file.disabled = false; }
  });
  const copy = Button({ label: 'Copy settings as text', icon: icon('table', 18), block: true, onClick: async () => {
    try { await navigator.clipboard.writeText(settingsText(d)); toast('Settings copied. Paste them into a text or an email.'); }
    catch { toast('This browser didn\u2019t allow copying. Use Print sheet instead.', 'warn'); }
  } });
  return h('div', { class: 'stack-tight' },
    h('p', { class: 'hint' }, 'The file holds this drive with all its versions, wiring, faults and photos. The other phone adds it with Restore or add drives from a file, and nothing there is deleted.'),
    file, currentRevision(d) ? copy : null);
}

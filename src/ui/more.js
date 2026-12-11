// More: your name, theme, backups, spreadsheet export, removing samples, deleting everything, and the
// policies and business details.
import { parseBackup, mergeDrives } from '../core/backup.js';
import { drivesToCSV } from '../core/csv.js';
import { cleanSettings, keepAside } from '../core/state.js';
import { LIMITS } from '../core/model.js';
import { dataUrlToBlob } from '../store.js';
import { backupBlob, backupReminder } from './backupfile.js';
import { h, icon, Button, Card, field, input, select, toast, ask, download, screenHead, section, plural, agoPhrase, fmtDateTime } from './dom.js';
import { BUSINESS } from './pages.js';
import { VERSION } from '../version.js';

const stamp = () => new Date().toISOString().slice(0, 10);
const hasData = (app) => app.state.drives.length > 0 || (app.state.unreadable?.length || 0) > 0;

export function moreView(app) {
  const s = app.state.settings;
  const drives = app.state.drives;
  const root = h('div', { class: 'stack' }, screenHead({ title: 'More', sub: `${plural(drives.length, 'drive')} on this phone` }));

  // you
  const name = input({ value: s.name, max: LIMITS.by, autocomplete: 'name' });
  const theme = select([['system', 'Match this phone'], ['dark', 'Dark'], ['light', 'Light']], s.theme);
  const saveSettings = async () => {
    const next = cleanSettings({ ...app.state.settings, name: name.value, theme: theme.value });
    if (next.name === app.state.settings.name && next.theme === app.state.settings.theme) return;
    if (await app.commit({ ...app.state, settings: next })) toast('Saved');
  };
  name.addEventListener('change', saveSettings);
  theme.addEventListener('change', saveSettings);
  root.append(section('You', Card({}, h('div', { class: 'grid' },
    field('Your name', name, { wide: true, hint: 'Filled in as “changed by” when you save settings. Stays on this phone.' }),
    field('Theme', theme, { wide: true })))));

  // backups
  const restoreIn = h('input', { type: 'file', accept: 'application/json,.json', class: 'sr-only', id: 'restore-in', tabindex: '-1', 'aria-label': 'Choose a backup file' });
  const backupBtn = Button({ label: 'Download backup', variant: 'primary', block: true, icon: icon('download', 18) });
  backupBtn.addEventListener('click', async () => {
    backupBtn.disabled = true;
    try {
      const { blob, missed } = await backupBlob(app);
      download(`vfd-vault-backup-${stamp()}.json`, blob);
      // Remember when, for the reminder. A failed save here only means the reminder may show early.
      if (await app.commit({ ...app.state, settings: { ...app.state.settings, lastBackupAt: Date.now() } })) {
        lastLine.textContent = lastBackupText();
        reminder.hidden = true;
      }
      toast(`Backup of ${plural(app.state.drives.length, 'drive')} downloaded${missed ? `. ${plural(missed, 'photo')} couldn\u2019t be read and ${missed === 1 ? 'was' : 'were'} left out.` : ''}`, missed ? 'warn' : 'ok');
    } catch { toast("The backup couldn't be made. Try again.", 'alarm'); }
    finally { backupBtn.disabled = !hasData(app); }
  });
  backupBtn.disabled = !hasData(app);
  const restoreBtn = Button({ label: 'Restore from a backup', block: true, icon: icon('upload', 18), onClick: () => restoreIn.click() });
  restoreIn.addEventListener('change', async () => {
    const file = restoreIn.files?.[0];
    restoreIn.value = '';
    if (!file) return;
    if (app.readOnly) { toast('Nothing restored: this phone has data from a newer version of VFD Vault.', 'alarm'); return; }
    let text;
    try { text = await file.text(); } catch { toast("That file couldn't be opened.", 'alarm'); return; }
    const parsed = parseBackup(text);
    if (!parsed.ok) { toast(parsed.error, 'alarm'); return; }
    const preview = mergeDrives(app.state.drives, parsed.drives);
    const kept = keepAside(app.state.unreadable, parsed.unreadable);
    const newKept = kept.length - (app.state.unreadable?.length || 0);
    if (!preview.added && !preview.updated && !newKept) { toast('Everything in that backup is already on this phone.'); return; }
    const parts = [preview.added && `add ${plural(preview.added, 'drive')}`, preview.updated && `update ${plural(preview.updated, 'drive')} (keeping every version from both)`, newKept && `keep ${plural(newKept, 'record')} this phone can\u2019t read, exactly as they are, so they go into your next backup too`].filter(Boolean).join(' and ');
    const yes = await ask({ title: 'Restore this backup?', body: `This will ${parts}. Nothing on this phone is deleted.${preview.full ? ` ${plural(preview.full, 'drive')} won't fit (limit ${LIMITS.drives}) and will stay only in the file.` : ''}`, yes: 'Restore' });
    if (!yes) return;
    // Photos first, so drives never point at photos that aren't there.
    const have = new Set(await app.store.photoIds());
    for (const [id, url] of parsed.photos) {
      if (have.has(id)) continue;
      const blob = dataUrlToBlob(url);
      if (blob && (await app.store.putPhoto(id, blob))) have.add(id);
    }
    const merged = mergeDrives(app.state.drives, parsed.drives);
    const drivesOut = merged.drives.map((d) => ({ ...d, photos: d.photos.filter((p) => have.has(p)) }));
    if (await app.commit({ ...app.state, drives: drivesOut, unreadable: keepAside(app.state.unreadable, parsed.unreadable) })) { toast('Backup restored'); app.go('#/'); }
  });
  const csvBtn = Button({ label: 'Export a spreadsheet (CSV)', block: true, icon: icon('table', 18), onClick: () => {
    download(`vfd-vault-settings-${stamp()}.csv`, new Blob([drivesToCSV(app.state.drives)], { type: 'text/csv;charset=utf-8' }));
    toast('Spreadsheet downloaded');
  } });
  csvBtn.disabled = !drives.length;
  const lastBackupText = () => (app.state.settings.lastBackupAt ? `Last backup downloaded ${agoPhrase(app.state.settings.lastBackupAt)} (${fmtDateTime(app.state.settings.lastBackupAt)}).` : 'No backup downloaded on this phone yet.');
  const lastLine = h('p', { class: 'hint', role: 'status' }, lastBackupText());
  const remind = backupReminder(app);
  const reminder = h('div', { class: 'notice notice-warn', hidden: !remind }, icon('alert', 18), h('span', {}, remind || ''));
  root.append(section('Backups', Card({}, h('div', { class: 'stack-tight' },
    reminder,
    h('p', {}, 'Drives are saved only on this phone. Clearing the browser’s data or losing the phone loses them, so download a backup now and then and keep it somewhere safe (email it to yourself, or a shared drive at work).'),
    backupBtn, lastLine, restoreBtn, restoreIn, csvBtn,
    h('p', { class: 'hint' }, 'Restoring adds what’s missing and combines histories. It never deletes anything. Only restore files you made yourself.')))));

  // housekeeping
  const samples = drives.filter((d) => d.sample);
  const house = h('div', { class: 'stack-tight' });
  const kept = app.state.unreadable?.length || 0;
  if (kept) {
    house.append(h('p', { class: 'notice', role: 'note' }, `${plural(kept, 'saved record')} couldn\u2019t be read by this version of VFD Vault. ${kept === 1 ? 'It is' : 'They are'} kept exactly as found and go into every backup, so nothing is lost.`));
  }
  if (samples.length) {
    house.append(Button({ label: `Remove ${plural(samples.length, 'sample drive')}`, block: true, onClick: async () => {
      if (await app.commit({ ...app.state, drives: app.state.drives.filter((d) => !d.sample) })) { toast('Sample drives removed'); app.go('#/more'); }
    } }));
  }
  const wipe = Button({ label: 'Delete everything on this phone', variant: 'danger', block: true, icon: icon('trash', 18), onClick: async () => {
    const n = app.state.drives.length;
    const yes = await ask({ title: 'Delete everything?', body: `${plural(n, 'drive')}${kept ? ` and ${plural(kept, 'unreadable record')}` : ''}, every saved version and every photo will be removed from this phone. This can\u2019t be undone. Download a backup first if you might need them.`, yes: 'Delete everything', danger: true });
    if (!yes) return;
    if (app.readOnly) { toast('Nothing was deleted: this phone has data from a newer version of VFD Vault.', 'alarm'); return; }
    await app.store.clearAll();
    if (await app.commit({ ...app.state, drives: [], unreadable: [] })) { toast('Everything deleted'); app.go('#/'); }
  } });
  wipe.disabled = !hasData(app);
  house.append(wipe);
  root.append(section('Data on this phone', house));

  root.append(section('About', Card({}, h('ul', { class: 'link-list' },
    h('li', {}, h('a', { href: '#/about' }, 'About VFD Vault', icon('chevron', 18))),
    h('li', {}, h('a', { href: '#/privacy' }, 'Privacy policy', icon('chevron', 18))),
    h('li', {}, h('a', { href: '#/terms' }, 'Terms of use', icon('chevron', 18)))))));

  root.append(h('footer', { class: 'biz' },
    h('p', {}, h('strong', {}, BUSINESS.name), ` · ${BUSINESS.city}`),
    h('p', {}, h('a', { href: 'tel:' + BUSINESS.phoneLink }, BUSINESS.phone), ' · ', h('a', { href: 'mailto:' + BUSINESS.email }, BUSINESS.email)),
    h('p', { class: 'muted' }, `VFD Vault ${VERSION}`)));
  return { title: 'More', node: root };
}

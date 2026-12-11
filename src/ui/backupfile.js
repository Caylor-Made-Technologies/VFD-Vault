// Builds a backup file (all drives, or chosen ones) with their photos inside, for More (whole backup)
// and the drive screen (share one drive).
import { makeBackup } from '../core/backup.js';
import { blobToDataUrl } from '../store.js';
import { download, toast, plural } from './dom.js';

/** @returns {Promise<{ blob: Blob, missed: number }>} missed: photos that couldn't be read and were left out. */
export async function backupBlob(app, drives = app.state.drives) {
  const ids = new Set(drives.flatMap((d) => d.photos));
  const photos = [];
  let missed = 0;
  for (const id of ids) {
    // One unreadable photo shouldn't cost the whole backup: skip it and say so.
    try { const b = await app.store.getPhoto(id); if (b) photos.push({ id, dataUrl: await blobToDataUrl(b) }); else missed++; } catch { missed++; }
  }
  const whole = drives === app.state.drives;
  const data = makeBackup(whole ? app.state : { drives }, photos);
  return { blob: new Blob([JSON.stringify(data)], { type: 'application/json' }), missed };
}

/**
 * Downloads a backup of every drive and remembers when, for the reminder.
 * @returns {Promise<boolean>} true when the date was saved (a failed save only means the reminder may show early).
 */
export async function downloadFullBackup(app) {
  let made;
  try {
    made = await backupBlob(app);
    download(`vfd-vault-backup-${new Date().toISOString().slice(0, 10)}.json`, made.blob);
  } catch {
    toast("The backup couldn't be made. Try again.", 'alarm');
    return false;
  }
  // A phone may only preview the file, so the message says to keep it somewhere off the phone.
  const { missed } = made;
  toast(`Backup file of ${plural(app.state.drives.length, 'drive')} made. Keep it somewhere off this phone, like emailed to yourself.${missed ? ` ${plural(missed, 'photo')} couldn\u2019t be read and ${missed === 1 ? 'was' : 'were'} left out.` : ''}`, missed ? 'warn' : 'ok');
  try { return !!await app.commit({ ...app.state, settings: { ...app.state.settings, lastBackupAt: Date.now() } }); } catch { return false; }
}

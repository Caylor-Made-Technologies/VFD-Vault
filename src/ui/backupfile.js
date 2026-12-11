// Builds a backup file (all drives, or chosen ones) with their photos inside, for More (whole backup)
// and the drive screen (share one drive).
import { makeBackup } from '../core/backup.js';
import { blobToDataUrl } from '../store.js';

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

export { daysSinceBackup, backupReminder } from './reminders.js';

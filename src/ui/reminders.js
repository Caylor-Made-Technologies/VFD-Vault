// The backup reminder, shown on the drive list and on More. No imports, so it costs the first screen nothing.

/** Days since the last full backup, or null if never. */
export const daysSinceBackup = (app, now = Date.now()) => (app.state.settings.lastBackupAt ? Math.floor((now - app.state.settings.lastBackupAt) / 864e5) : null);

/** A reminder is due when there are real (non-sample) drives and no backup in 30 days. */
export function backupReminder(app, now = Date.now()) {
  if (!app.state.drives.some((d) => !d.sample)) return null;
  const days = daysSinceBackup(app, now);
  if (days === null) return 'You haven’t downloaded a backup yet. Your drives are only on this phone.';
  if (days >= 30) return `Your last backup was ${days} days ago. Drives added or changed since then are only on this phone.`;
  return null;
}

// Paid unlock on this phone: keeps the key and the server's signed token, checks the token with no
// signal, talks to the license server only when unlocking and for a quiet check every 30 days.
// Kept apart from the drives (not in backups): a backup moves drives, and each phone unlocks with the key.
import { LICENSE } from './config.js';
import { normalizeKey, newDeviceId, deviceLabel, verifyToken, readToken, canAddDrive, countedDrives, RELOCK, RECHECK_MS, DEVICE_RE } from './core/license.js';

const SLOT = 'vfd-vault-license';
const TIMEOUT_MS = 12000;

let memory = null; // when this browser won't keep anything (private browsing), it lasts this visit
function load() {
  try { const r = JSON.parse(localStorage.getItem(SLOT) || 'null'); if (r && typeof r === 'object') return r; } catch { /* unreadable: start over */ }
  return memory || {};
}
function save(rec) {
  memory = rec;
  try { localStorage.setItem(SLOT, JSON.stringify(rec)); } catch { /* kept for this visit only */ }
}

const listeners = new Set();
export const license = {
  /** True when this phone is unlocked (a checked token, or a key the server confirmed this visit). */
  unlocked: false,
  key: '', // the full key, kept so this phone can show it and recheck
  reason: '', // why a phone that was unlocked locked again, in words
  /** The free limit applies only once buying is open (or a preview asks for it). */
  get enforced() { return !!LICENSE.checkout || /[?&]paywall=on\b/.test(globalThis.location?.search || ''); },
  get price() { return LICENSE.price; },
  get freeDrives() { return LICENSE.freeDrives; },
  get maxPhones() { return LICENSE.maxPhones; },
  get checkout() { return LICENSE.checkout; },
  canAdd(drives) { return canAddDrive(drives, { unlocked: this.unlocked, enforced: this.enforced, freeDrives: LICENSE.freeDrives }); },
  used(drives) { return countedDrives(drives); },
  onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  device() {
    const rec = load();
    if (typeof rec.device === 'string' && DEVICE_RE.test(rec.device)) return rec.device;
    const device = newDeviceId();
    save({ ...rec, device });
    return device;
  },

  /** On start: check the saved token with no signal. Then, if it's time, a quiet online check (not awaited). */
  async start(now = Date.now()) {
    const rec = load();
    this.key = normalizeKey(rec.key) || '';
    this.reason = rec.reason || '';
    if (!rec.token || !this.key) { this.unlocked = false; return; }
    const device = this.device();
    if (LICENSE.publicKey) {
      this.unlocked = !!(await verifyToken(rec.token, LICENSE.publicKey, device));
      if (this.unlocked && now - (rec.checkedAt || 0) > RECHECK_MS) this.recheck(now);
    } else {
      // No public key built in yet: trust the token's shape for showing, and confirm online.
      this.unlocked = false;
      if (readToken(rec.token)?.payload.d === device) this.recheck(now);
    }
  },

  /** Ask the license server. Resolves its answer, or { ok:false, status:'offline'|'error' }. */
  async call(body) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(LICENSE.api, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctl.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
      const out = await res.json().catch(() => null);
      return out && typeof out.status === 'string' ? out : { ok: false, status: 'error' };
    } catch {
      return { ok: false, status: globalThis.navigator?.onLine === false ? 'offline' : 'error' };
    } finally { clearTimeout(timer); }
  },

  /** Unlock this phone with a key someone typed. */
  async activate(typed) {
    const key = normalizeKey(typed);
    if (!key) return { ok: false, status: 'not_found' };
    return this.accept(await this.call({ action: 'activate', key, device: this.device(), label: deviceLabel(navigator.userAgent) }));
  },

  /** Right after paying: the store sent the buyer back with its checkout id. */
  async claim(checkout) {
    return this.accept(await this.call({ action: 'claim', checkout, device: this.device(), label: deviceLabel(navigator.userAgent) }));
  },

  /** A quiet check now and then. Locks again only when the server says so; no signal changes nothing. */
  async recheck(now = Date.now()) {
    const rec = load();
    if (!rec.key) return null;
    const r = await this.call({ action: 'check', key: rec.key, device: this.device() });
    if (r.ok) return this.accept(r, now);
    if (RELOCK.has(r.status)) this.lock(r.status);
    return r;
  },

  async accept(r, now = Date.now()) {
    if (!r.ok || !r.token) return r;
    const device = this.device();
    const key = normalizeKey(r.key);
    // With the public key built in, keep only a token that checks out; without it, the server's word stands this visit.
    if (!key || (LICENSE.publicKey && !(await verifyToken(r.token, LICENSE.publicKey, device)))) return { ok: false, status: 'error' };
    save({ ...load(), device, key, token: r.token, checkedAt: now, reason: '' });
    Object.assign(this, { unlocked: true, key, reason: '' });
    listeners.forEach((fn) => fn());
    return r;
  },

  lock(status) {
    save({ device: this.device(), key: load().key, reason: status });
    Object.assign(this, { unlocked: false, reason: status });
    listeners.forEach((fn) => fn());
  },

  /** Take the key off this phone (it stays good for the buyer's other phones). */
  forget() {
    save({ device: this.device() });
    Object.assign(this, { unlocked: false, key: '', reason: '' });
    listeners.forEach((fn) => fn());
  },
};

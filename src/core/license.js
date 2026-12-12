// Paid unlock: the rules, with no storage or network (those are in src/license.js), so they can be tested
// on their own. A key looks like VFDV-7K2M-9QXD-4RTA-8CPF; an unlocked phone keeps a token signed by the
// license server, which the app checks with the server's public key, so it works with no signal.

// Crockford base32: no I, L, O or U, so a key read off a screen can't be mistyped as a look-alike.
const KEY_RE = /^VFDV(-[0-9A-HJKMNP-TV-Z]{4}){4}$/;
export const DEVICE_RE = /^[A-Za-z0-9_-]{16,64}$/;
/** How long an unlocked phone goes between quiet online checks (it never needs one to keep working). */
export const RECHECK_MS = 30 * 864e5;

/** What someone typed or pasted, read the forgiving way: any case, dashes or spaces, O for 0, I or L for 1. */
export function normalizeKey(input) {
  if (typeof input !== 'string' || input.length > 80) return null;
  let s = input.toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  if (s.startsWith('VFDV')) s = s.slice(4);
  if (s.length !== 16 || s.includes('U')) return null;
  const key = 'VFDV-' + s.match(/.{4}/g).join('-');
  return KEY_RE.test(key) ? key : null;
}

/** A key with only its last group showing, for screens and screenshots. */
export const maskKey = (key) => (typeof key === 'string' && KEY_RE.test(key) ? 'VFDV-••••-••••-••••-' + key.slice(-4) : '');

/** Drives that count toward the free limit: samples never do. */
export const countedDrives = (drives) => drives.filter((d) => !d.sample).length;

/** Whether one more drive may be added. Nothing already saved is ever locked. */
export function canAddDrive(drives, { unlocked, enforced, freeDrives }) {
  return unlocked || !enforced || countedDrives(drives) < freeDrives;
}

/** A random id for this phone or browser (it names no one; it lets a key count its phones). */
export function newDeviceId(rand = (n) => crypto.getRandomValues(new Uint8Array(n))) {
  return [...rand(18)].map((b) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'[b & 63]).join('');
}

/** A short name for this phone, shown on the owner's key list ("iPhone, Safari"). Nothing personal. */
export function deviceLabel(ua = '') {
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'Mac' : /CrOS/.test(ua) ? 'Chromebook' : /Linux/.test(ua) ? 'Linux' : 'Phone';
  const br = /Edg\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : '';
  return br ? `${os}, ${br}` : os;
}

const fromB64url = (s) => {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
};

/** Read a token's payload without checking it (for showing the last 4 of the key). Null if malformed. */
export function readToken(token) {
  if (typeof token !== 'string' || token.length > 2000) return null;
  const [body, sig, extra] = token.split('.');
  if (!body || !sig || extra !== undefined) return null;
  try {
    const payload = JSON.parse(new TextDecoder().decode(fromB64url(body)));
    return payload && typeof payload === 'object' && payload.v === 1 ? { body, sig, payload } : null;
  } catch { return null; }
}

/**
 * Check a token with the server's public key: signed by the server, version 1, and made for this phone.
 * Resolves the payload, or null. Never throws (a bad key or token just isn't an unlock).
 */
export async function verifyToken(token, publicKey, device, subtle = globalThis.crypto?.subtle) {
  const t = readToken(token);
  if (!t || !publicKey || !subtle || t.payload.d !== device) return null;
  try {
    const key = await subtle.importKey('jwk', publicKey, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    const ok = await subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, fromB64url(t.sig), new TextEncoder().encode(t.body));
    return ok ? t.payload : null;
  } catch { return null; }
}

/** What each answer from the license server means for this phone, in words for the screen. */
export const SERVER_SAYS = {
  not_found: "That key wasn't found. Check it against your receipt or the message it came in.",
  disabled: 'That key has been turned off. Contact us if you think that’s a mistake.',
  refunded: 'That purchase was refunded, so its key no longer unlocks.',
  device_limit: 'That key is already used on its limit of phones. Contact us to move it to this one.',
  device_removed: 'This phone was taken off that key. Enter the key again to add it back.',
  pending: 'Your payment went through. The unlock is on its way: this usually takes a few seconds.',
  offline: 'No signal. Unlocking needs a connection once; after that it works offline.',
  error: 'The unlock service had a problem. Try again in a minute.',
};

/** Server answers that mean this phone should lock again (a network problem never does). */
export const RELOCK = new Set(['not_found', 'disabled', 'refunded', 'device_removed']);

/** The checkout id the store adds to the return address, from the page address or its #/unlock?… part. */
export function checkoutFrom(search = '', hash = '') {
  const q = (s) => { try { return new URLSearchParams(s).get('checkout_id'); } catch { return null; } };
  const id = q(search) || q(hash.split('?')[1] || '');
  return id && /^[A-Za-z0-9_-]{8,80}$/.test(id) ? id : null;
}

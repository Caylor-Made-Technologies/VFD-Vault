// Unlock: buy once, or enter a key. Also where a buyer lands back from the checkout, and where an
// unlocked phone shows its key. Nothing already saved is ever locked; the free version keeps every drive.
import { maskKey, SERVER_SAYS, checkoutFrom } from '../core/license.js';
import { license } from '../license.js';
import { h, icon, Button, Card, field, input, toast, ask, screenHead, plural } from './dom.js';
import { burst } from './fx.js';
import { BUSINESS } from './pages.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Polling for the unlock after a purchase: every 2 seconds for about 40. */
export const CLAIM = { every: 2000, tries: 20 };

async function copy(text, what = 'Key') {
  try { await navigator.clipboard.writeText(text); toast(`${what} copied`); } catch { toast(`Couldn’t copy. Press and hold the ${what.toLowerCase()} to select it.`, 'warn'); }
}

function keyBox(key, { reveal = false } = {}) {
  const text = h('span', { class: 'key-text' }, reveal ? key : maskKey(key));
  const show = Button({ label: reveal ? 'Hide' : 'Show', size: 'sm', onClick: () => {
    const shown = text.textContent === key;
    text.textContent = shown ? maskKey(key) : key;
    show.lastChild.textContent = shown ? 'Show' : 'Hide';
    show.setAttribute('aria-pressed', String(!shown));
  } });
  show.setAttribute('aria-pressed', String(reveal));
  show.setAttribute('aria-label', 'Show or hide the full key');
  return h('div', { class: 'key-box' }, text,
    h('div', { class: 'key-actions' }, show, Button({ label: 'Copy key', size: 'sm', variant: 'primary', onClick: () => copy(key) })));
}

const contactLine = (lead) => h('p', { class: 'hint' }, lead, ' ', h('a', { href: 'mailto:' + BUSINESS.email }, BUSINESS.email), ' or ', h('a', { href: 'tel:' + BUSINESS.phoneLink }, BUSINESS.phone), '.');

function unlockedView(app, { fresh = false } = {}) {
  const forget = Button({ label: 'Remove the key from this phone', block: true, onClick: async () => {
    const yes = await ask({ title: 'Remove the key from this phone?', body: 'Your drives stay. This phone goes back to the free version, which adds up to ' + plural(license.freeDrives, 'drive') + '. Write the key down first: you’ll need it to unlock again. It still counts this phone until we take it off the key for you.', yes: 'Remove key' });
    if (!yes) return;
    license.forget();
    toast('Key removed from this phone');
    app.go('#/more');
  } });
  return h('div', { class: 'stack' },
    screenHead({ title: fresh ? 'Unlocked. Thank you!' : 'VFD Vault is unlocked', sub: 'Unlimited drives on this phone, with or without signal.', back: { href: '#/more', label: 'More' } }),
    box('unlock-card is-on', h('div', { class: 'stack-tight' },
      h('div', { class: 'unlock-badge' }, icon('check', 22), h('span', {}, 'Unlocked')),
      h('h2', { class: 'sec-title' }, 'Your key'),
      keyBox(license.key, { reveal: fresh }),
      h('p', {}, fresh ? 'Save this key somewhere safe, like an email to yourself. ' : '', `It unlocks VFD Vault on up to ${plural(license.maxPhones, 'phone')} or browsers. On another phone, open More › Unlock and enter it.`),
      h('p', { class: 'hint' }, 'On iPhone, Safari and the VFD Vault app on your home screen each count as one, so enter the key in the app too.'),
      contactLine('Lost your key or changed phones? Contact us at'))),
    forget);
}

export function unlockView(app, { reason } = {}) {
  if (license.unlocked) return { title: 'Unlocked', node: unlockedView(app) };
  const used = license.used(app.state.drives);
  const atLimit = reason === 'limit';
  const status = h('div', { class: 'unlock-status', role: 'status', 'aria-live': 'polite' });
  const say = (text, tone = '') => { status.textContent = text; status.dataset.tone = tone; };

  const done = (fresh) => {
    const r = document.querySelector('.offer')?.getBoundingClientRect?.();
    if (r) burst(r.left + r.width / 2, r.top + 40, 12);
    toast('VFD Vault is unlocked. Thank you!');
    const view = unlockedView(app, { fresh });
    root.replaceWith(view);
    view.querySelector('h1')?.focus({ preventScroll: true });
  };

  // ----- buy -----
  const buy = license.checkout
    ? h('a', { class: 'btn btn-primary btn-block btn-cta', href: license.checkout, target: '_blank', rel: 'noopener noreferrer' }, icon('bolt', 20), h('span', {}, `Buy for ${license.price}`))
    : Button({ label: 'Buying opens soon', block: true, icon: icon('bolt', 20) });
  if (!license.checkout) buy.disabled = true;
  const offer = box('unlock-card offer', h('div', { class: 'stack-tight' },
    h('div', { class: 'price-row' }, h('span', { class: 'price' }, license.price), h('span', { class: 'price-note' }, 'one time', h('br'), 'no subscription')),
    h('ul', { class: 'unlock-list' },
      li(`Unlimited drives (free keeps ${license.freeDrives})`),
      li(`Up to ${plural(license.maxPhones, 'phone')} or browsers`),
      li('Every update to VFD Vault'),
      li('Works offline once unlocked')),
    buy,
    license.checkout
      ? h('p', { class: 'hint' }, 'Checkout is by Polar, which takes the payment and any sales tax. You come back here unlocked. Refunds are covered in the ', h('a', { href: '#/terms' }, 'Terms of use'), '.')
      : h('p', { class: 'hint' }, 'For now, a key from Caylor Made Technologies unlocks it.')));

  // ----- key -----
  const keyIn = input({ max: 40, autocapitalize: 'characters', placeholder: 'VFDV-XXXX-XXXX-XXXX-XXXX', autocomplete: 'off' });
  keyIn.setAttribute('enterkeyhint', 'go');
  const go = Button({ label: 'Unlock with key', block: true, variant: license.checkout ? 'default' : 'primary' });
  const form = h('form', { class: 'stack-tight', novalidate: true }, field('Your key', keyIn, { wide: true, hint: 'From your receipt page or from us. Capitals and dashes don’t matter.' }), go);
  go.type = 'submit';
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (go.disabled) return;
    if (!keyIn.value.trim()) { say('Type or paste your key first.', 'warn'); keyIn.focus(); return; }
    go.disabled = true; say('Checking your key…');
    const r = await license.activate(keyIn.value);
    go.disabled = false;
    if (r.ok) { done(false); return; }
    say(SERVER_SAYS[r.status] || SERVER_SAYS.error, 'alarm');
    keyIn.setAttribute('aria-invalid', 'true');
  });

  const relocked = license.reason && SERVER_SAYS[license.reason];
  const root = h('div', { class: 'stack unlock' },
    screenHead({
      title: atLimit ? 'Unlock to add more drives' : 'Unlock VFD Vault',
      sub: atLimit ? `You’ve used your ${plural(license.freeDrives, 'free drive')}. Everything you’ve saved stays yours, free.` : `Free keeps ${plural(license.freeDrives, 'drive')}; you have ${used}. Unlock once for unlimited.`,
      back: { href: atLimit ? '#/' : '#/more', label: atLimit ? 'All drives' : 'More' } }),
    relocked ? h('p', { class: 'notice notice-warn', role: 'note' }, icon('alert', 18), h('span', {}, relocked)) : null,
    status,
    offer,
    box('unlock-card', h('div', { class: 'stack-tight' }, h('h2', { class: 'sec-title' }, 'Already have a key?'), form)),
    h('p', { class: 'hint' }, 'Unlocking needs a signal once. It sends only the key, a random number for this phone and its type (like “iPhone, Safari”). See the ', h('a', { href: '#/privacy' }, 'Privacy policy'), '.'),
    contactLine('Questions? Contact us at'));
  root.classList.add('paywall');

  // ----- back from the checkout -----
  const checkout = checkoutFrom(location.search, location.hash);
  const after = checkout ? async () => {
    // The address keeps the checkout id until the unlock lands, so a reload picks up where it left off.
    say(SERVER_SAYS.pending);
    status.classList.add('working');
    for (let i = 0; i < CLAIM.tries && root.isConnected; i++) {
      const r = await license.claim(checkout);
      if (r.ok) { status.classList.remove('working'); clearCheckout(); done(true); return; }
      if (r.status !== 'pending' && r.status !== 'offline' && r.status !== 'error') { status.classList.remove('working'); clearCheckout(); say(SERVER_SAYS[r.status] || SERVER_SAYS.error, 'alarm'); return; }
      await sleep(CLAIM.every);
    }
    if (!root.isConnected) return;
    status.classList.remove('working');
    status.replaceChildren(h('span', {}, 'Your payment went through, but the unlock hasn’t arrived yet. '),
      Button({ label: 'Try again', size: 'sm', onClick: () => app.go(location.hash) }));
    status.dataset.tone = 'warn';
  } : null;

  return { title: 'Unlock', node: root, after };
}

function clearCheckout() {
  const hash = location.hash.split('?')[0] || '#/unlock';
  history.replaceState(null, '', location.pathname + hash);
}

const box = (cls, ...kids) => { const c = Card({ glow: cls.includes('is-on') }, ...kids); c.classList.add(...cls.split(' ')); return c; };
const li = (t) => h('li', {}, icon('check', 18), h('span', {}, t));

/** The line on the More screen. */
export function licenseLine(app) {
  if (license.unlocked) {
    return box('unlock-card is-on', h('div', { class: 'stack-tight' },
      h('div', { class: 'unlock-badge' }, icon('check', 20), h('span', {}, 'Unlocked: unlimited drives')),
      h('p', { class: 'key-text' }, maskKey(license.key)),
      Button({ label: 'Your key and phones', block: true, href: '#/unlock' })));
  }
  const used = license.used(app.state.drives);
  return box('unlock-card', h('div', { class: 'stack-tight' },
    h('p', {}, `Free version: ${used} of ${license.freeDrives} drives used.${license.enforced ? '' : ' (The limit starts once buying opens.)'}`),
    Button({ label: license.checkout ? `Unlock for ${license.price}` : 'Enter a key', block: true, variant: 'primary', href: '#/unlock', icon: icon('bolt', 18) })));
}

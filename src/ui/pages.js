// About, Privacy and Terms. The policy text is a plain-English starting template and says so on the page
// until a Texas attorney has reviewed it.
import { h, Card, screenHead } from './dom.js';
import { VERSION } from '../version.js';

export const BUSINESS = {
  name: 'Caylor Made Technologies',
  city: 'Hereford, TX 79045',
  phone: '(806) 705-1950',
  phoneLink: '+18067051950',
  email: 'jonathoncaylor2@gmail.com',
};
const UPDATED = 'December 10, 2026';

const p = (...kids) => h('p', {}, ...kids);
const ul = (...items) => h('ul', {}, ...items.map((t) => h('li', {}, t)));
const h2 = (t) => h('h2', {}, t);
const template = () => h('p', { class: 'notice notice-warn' },
  'Template: this is a plain-English starting draft, not legal advice. It will be reviewed by a Texas attorney before VFD Vault is offered to the public.');
const contact = () => p('Questions? Call or text ', h('a', { href: 'tel:' + BUSINESS.phoneLink }, BUSINESS.phone), ' or email ', h('a', { href: 'mailto:' + BUSINESS.email }, BUSINESS.email), '.');

const PAGES = {
  about: {
    title: 'About VFD Vault',
    body: () => [
      p('VFD Vault keeps the settings of every variable frequency drive in one place, whatever the brand: what each drive is set to now, every change before that, who made it and why. Print a sheet with a QR code, tape it inside the panel door, and the next person who scans it sees the current settings on their phone.'),
      p('It works offline, and everything stays on your phone. There is no account and nothing to sign up for.'),
      h2('What it is not'),
      p('VFD Vault is a record-keeping aid. It is not manufacturer documentation, and it does not read from or write to a drive. The starter parameter lists are common settings to get you going; always check a drive’s own manual and nameplate before you change anything, and follow your site’s lockout/tagout procedure.'),
      p('Drive brand and model names (Allen-Bradley, PowerFlex, ABB, Yaskawa, Danfoss, Invertek and others) belong to their owners and are used only to describe which drive a record is for. VFD Vault is not made by, sponsored by or affiliated with any drive maker.'),
      h2('Made with'),
      ul('Inter and Montserrat typefaces, SIL Open Font License 1.1',
        'three.js for the 3D drive view, MIT License',
        'qrcode-generator by Kazuhiko Arase, MIT License. “QR Code” is a registered trademark of DENSO WAVE INCORPORATED.'),
      h2('Who makes it'),
      p(`${BUSINESS.name}, ${BUSINESS.city}. Version ${VERSION}.`),
      contact(),
    ],
  },
  privacy: {
    title: 'Privacy policy',
    body: () => [
      template(),
      p(`Last updated: ${UPDATED}`),
      h2('The short version'),
      p('Everything you put in VFD Vault stays on your phone. We don’t have a server that receives your drives, settings, notes or photos, we don’t ask for an account, and there are no ads, analytics or trackers in the app.'),
      h2('What the app keeps, and where'),
      ul('Drive records you type in: tags, areas, nameplate details, settings, the reasons for changes and your notes.',
        'The name you enter for “changed by”.',
        'Photos you add. They are shrunk and re-saved on your phone, which also removes hidden location data from the picture.',
        'Your theme choice.'),
      p('All of this is stored in your browser’s storage on this device. It is never sent to us.'),
      h2('What leaves your phone'),
      ul('Backups and spreadsheets you download. Where they go next (email, a shared drive, a USB stick) is up to you, so treat them like any other work file.',
        'Printed sheets. The QR code on a sheet holds a link to the app and the drive’s ID, not its settings. Someone who scans it sees the drive only if it’s saved on their own phone.',
        'Ordinary web requests. When you open the app, your phone downloads it from the web host that serves it. Like any website, the host can see your IP address and browser type in its logs. The app itself sends nothing else.'),
      h2('Cookies and other people\u2019s code'),
      p('The app sets no cookies. A few parts of it were written by others: three.js draws the 3D view, qrcode-generator makes the QR codes, and the Inter and Montserrat typefaces set the text. All of them are copied into the app and run on your phone; none of them sends anything anywhere.'),
      h2('Deleting your data'),
      p('You can delete a single drive from its page, or everything from More › Delete everything on this phone. Clearing your browser’s data for this site, or uninstalling the app, also deletes it. Because we never receive your data, there is nothing for us to delete on our side.'),
      h2('Children'),
      p('VFD Vault is a work tool for adults. It is not directed at children under 13, and we don’t knowingly collect information from them.'),
      h2('Changes'),
      p('If this policy changes, we’ll update the date at the top. If the app ever starts sending data anywhere, this page will say so before it happens.'),
      contact(),
    ],
  },
  terms: {
    title: 'Terms of use',
    body: () => [
      template(),
      p(`Last updated: ${UPDATED}`),
      p(`These terms are between you and ${BUSINESS.name} of ${BUSINESS.city} (“we” or “us”). By using VFD Vault you agree to them.`),
      h2('1. What VFD Vault does'),
      p('VFD Vault is a notebook for drive settings. It doesn’t connect to drives, it doesn’t check that a setting is right for your equipment, and it doesn’t replace the manufacturer’s manual, your site’s procedures or a qualified person’s judgment.'),
      h2('2. Your responsibility'),
      ul('Check settings against the drive, its manual and its nameplate before you enter them into a drive.',
        'Follow lockout/tagout and your site’s safety rules whenever you work on electrical equipment.',
        'Keep backups. Your records live only on your phone, and we can’t recover them if the phone or its browser data is lost.'),
      h2('3. Price and refunds'),
      p('VFD Vault is free to use. We don’t take payment inside the app, so there is nothing to refund. If we ever offer a paid version, its price and refund terms will be shown before you pay.'),
      h2('4. Your data'),
      p('Your records are yours. Our Privacy policy explains how the app handles them.'),
      h2('5. Our content'),
      p('The VFD Vault name, logo and app belong to us. Third-party parts of the app are used under their own licenses, listed on the About page.'),
      h2('6. No warranty'),
      p('The app is provided “as is.” We work to keep it accurate and reliable, but we don’t promise it will be error-free or always available.'),
      h2('7. Limits on liability'),
      p('To the extent Texas law allows, we aren’t responsible for indirect or consequential losses, including equipment damage or downtime, that come from using the app or from settings recorded in it. Nothing in these terms limits liability that can’t be limited by law.'),
      h2('8. Texas law'),
      p('These terms are governed by the laws of the State of Texas. Any dispute will be handled in the courts of Deaf Smith County, Texas, unless the law requires otherwise. We’d much rather sort things out with a phone call first.'),
      h2('9. Changes'),
      p('If we change these terms, we’ll update the date at the top.'),
      contact(),
    ],
  },
};

export function pageView(app, key) {
  const page = PAGES[key];
  return {
    title: page.title,
    node: h('div', { class: 'stack' },
      screenHead({ title: page.title, back: { href: '#/more', label: 'More' } }),
      Card({ tag: 'article' }, h('div', { class: 'prose' }, ...page.body()))),
  };
}

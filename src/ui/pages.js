// About, Privacy and Terms. The policy text is a plain-English draft, checked against the laws listed in the
// project's legal notes, and says on the page that an attorney has not reviewed it yet.
import { h, Card, screenHead } from './dom.js';
import { VERSION } from '../version.js';

export const BUSINESS = {
  name: 'Caylor Made Technologies',
  city: 'Hereford, TX 79045',
  phone: '(806) 705-1950',
  phoneLink: '+18067051950',
  email: 'jonathoncaylor2@gmail.com',
};
const UPDATED = 'December 11, 2026';

const p = (...kids) => h('p', {}, ...kids);
const ul = (...items) => h('ul', {}, ...items.map((t) => h('li', {}, t)));
const h2 = (t) => h('h2', {}, t);
const strong = (t) => h('strong', {}, t);
const draft = () => h('p', { class: 'notice notice-warn' },
  'Plain-English draft, checked against current US and Texas law but not yet reviewed by an attorney. It is not legal advice.');
const contact = () => p('Questions? Call or text ', h('a', { href: 'tel:' + BUSINESS.phoneLink }, BUSINESS.phone), ' or email ', h('a', { href: 'mailto:' + BUSINESS.email }, BUSINESS.email), '.');

const PAGES = {
  about: {
    title: 'About VFD Vault',
    body: () => [
      p('VFD Vault keeps the settings of every variable frequency drive in one place, whatever the brand: what each drive is set to now, every change before that, who made it and why, plus its wiring, its faults and each check against the drive. Print a sheet with a QR code, tape it inside the panel door, and the next person who scans it sees the current settings on their phone.'),
      p('It works offline, and everything stays on your phone. There is no account and nothing to sign up for.'),
      h2('What it is not'),
      p('VFD Vault is a record-keeping aid. It is not manufacturer documentation, and it does not read from or write to a drive. The starter parameter lists are common settings to get you going; always check a drive’s own manual and nameplate before you change anything, and follow your site’s lockout/tagout procedure.'),
      p('Drive brand and model names (Allen-Bradley, PowerFlex, ABB, Yaskawa, Danfoss, Invertek and others) belong to their owners and are used only to describe which drive a record is for. VFD Vault is not made by, sponsored by or affiliated with any drive maker.'),
      h2('Accessibility'),
      p('We want VFD Vault to work for everyone, including people who use a screen reader, larger text or a keyboard. We aim for the WCAG 2.2 level AA guidelines and run automated accessibility checks on every release. If anything is hard to use, please tell us and we’ll fix it.'),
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
      draft(),
      p(`Effective and last updated: ${UPDATED}`),
      p(`This policy explains how VFD Vault, a free app from ${BUSINESS.name} of ${BUSINESS.city} (“we” or “us”), handles information.`),
      h2('The short version'),
      p('Everything you put in VFD Vault stays on your phone. We have no server that receives your drives, settings, notes or photos. There is no account, and there are no ads, analytics, cookies or trackers. We don’t sell or share personal information, and we don’t use it for targeted advertising.'),
      h2('What the app keeps on your phone'),
      ul('Drive records you type in: tags, areas, nameplate details, settings and their history, the reasons for changes, wiring and terminal notes, faults, the results of each check against a drive, and your notes.',
        'Names you type, such as who changed a setting or who checked a drive. If you type a coworker’s name, it stays on your phone too.',
        'Photos you add. They are shrunk and re-saved on your phone, which also removes hidden location data from the picture.',
        'A few app settings: your theme, the date of your last backup, and a short-lived note the app uses to reload itself once after an update.',
        'The app’s own files, so it opens without a signal.'),
      p('All of this lives in your browser’s storage for this site on this device. The app asks your browser to keep it from being cleared to free up space. None of it is sent to us.'),
      h2('What leaves your phone, and only when you choose'),
      ul('Backup files and spreadsheets you download.',
        'A single drive you send with your phone’s Share button, and settings you copy to paste into a text or email. Copied text sits on your phone’s clipboard, where other apps you use may be able to read it.',
        'Printed sheets and labels, which show the drive’s settings. The QR code holds a link to the app and the drive’s ID, not its settings. Someone who scans it sees the drive only if it’s saved on their own phone.'),
      p('Backups and shared files are ordinary, unencrypted files. Where they go next (email, a shared drive, a USB stick) is up to you, so treat them like any other work file.'),
      h2('The web host'),
      p('VFD Vault is served by GitHub Pages, run by GitHub, Inc. When your phone downloads the app, GitHub receives the same technical details as with any website, such as your IP address, browser type and the time of the visit, and handles them under the GitHub Privacy Statement. After that first download the app runs from your phone. We don’t add any analytics or tracking of our own.'),
      h2('Tracking and “Do Not Track”'),
      p('The app does not follow your activity over time or across other websites, and we don’t let other companies do so through it. Because nothing is tracked, your browser’s Do Not Track or Global Privacy Control setting changes nothing here; the app treats everyone as if it were on.'),
      h2('Your choices'),
      ul('See and change any record on the drive’s page.',
        'Delete one drive from its page, or everything from More › Delete everything on this phone.',
        'Clearing your browser’s data for this site, or uninstalling the app, also deletes it.'),
      p('Because we never receive your data, we hold nothing about you from the app to show, correct or delete. If you’d like to ask us anyway, call or email and we’ll answer within 45 days.'),
      h2('Keeping it safe'),
      p('Your records are protected by your phone’s own lock. Anyone who can unlock your phone can open VFD Vault, so keep a screen lock on, and keep backup files somewhere safe.'),
      h2('Children'),
      p('VFD Vault is a work tool for adults. It is not directed at children under 13, and we don’t knowingly collect information from anyone, children included.'),
      h2('Where it’s meant to be used'),
      p('VFD Vault is made in Texas for use in the United States. If you use it somewhere else, your data still stays on your phone.'),
      h2('Changes'),
      p('If this policy changes, we’ll update the date at the top. If the app ever starts sending data anywhere, this page will say so before that update reaches your phone.'),
      contact(),
    ],
  },
  terms: {
    title: 'Terms of use',
    body: () => [
      draft(),
      p(`Effective and last updated: ${UPDATED}`),
      p(`These terms are between you and ${BUSINESS.name} of ${BUSINESS.city} (“we” or “us”). By using VFD Vault you agree to them. If you use it for your employer, you agree for them too.`),
      h2('1. What VFD Vault does'),
      p('VFD Vault is a notebook for drive settings. It doesn’t connect to drives, it doesn’t check that a setting is right or safe for your equipment, and it doesn’t replace the manufacturer’s manual, your site’s procedures or a qualified person’s judgment.'),
      h2('2. Safety comes first'),
      ul('Work on drives and motors only if you are qualified and authorized to do so, as OSHA and NFPA 70E describe.',
        'Follow lockout/tagout and your site’s electrical safety rules every time.',
        'Check every setting against the drive, its manual and its nameplate before you enter it into a drive. A record can be out of date, mistyped or for a different drive.'),
      h2('3. Your records and backups'),
      p('Your records are yours, and you are responsible for what you type and share, including other people’s names and photos. They live only on your phone, so keep backups. We can’t recover records if the phone or its browser data is lost. Our Privacy policy explains how the app handles them.'),
      h2('4. Using the app'),
      p('You may use VFD Vault free of charge for yourself or your work. Please don’t try to break it, overload its host, or pass it off as your own. We may change the app, add or remove features, or stop offering it. Records already on your phone stay there.'),
      h2('5. Price'),
      p('VFD Vault is free. We don’t take payment inside the app. If we ever offer a paid version, its price and refund terms will be shown before you pay.'),
      h2('6. Our content and other people’s'),
      p('The VFD Vault name, logo and app belong to us. Parts written by others are used under their own licenses, listed on the About page. Drive brand names belong to their owners.'),
      h2('7. No warranty'),
      p(strong('VFD VAULT IS PROVIDED “AS IS” AND “WITH ALL FAULTS.” TO THE FULLEST EXTENT THE LAW ALLOWS, WE DISCLAIM ALL WARRANTIES, EXPRESS OR IMPLIED, INCLUDING THE IMPLIED WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NON-INFRINGEMENT.'),
        ' We work to keep it accurate and reliable, but we don’t promise it will be error-free, always available, or that a record in it is right.'),
      h2('8. Limits on liability'),
      p(strong('TO THE FULLEST EXTENT TEXAS LAW ALLOWS, WE ARE NOT LIABLE FOR ANY INDIRECT, INCIDENTAL, SPECIAL OR CONSEQUENTIAL LOSS, INCLUDING EQUIPMENT DAMAGE, DOWNTIME, LOST PRODUCTION OR LOST DATA, THAT COMES FROM USING THE APP OR FROM SETTINGS RECORDED IN IT. OUR TOTAL LIABILITY FOR ANY CLAIM ABOUT THE APP IS LIMITED TO $100.'),
        ' Nothing in these terms limits liability for gross negligence, willful misconduct, or anything else the law doesn’t allow us to limit, and nothing here takes away rights you have under consumer protection laws that can’t be waived.'),
      h2('9. Texas law'),
      p('These terms are governed by the laws of the State of Texas. Any dispute will be handled in the state courts of Deaf Smith County, Texas, unless the law requires otherwise. We’d much rather sort things out with a phone call first.'),
      h2('10. The rest'),
      p('If part of these terms can’t be enforced, the rest still applies. These terms and the Privacy policy are the whole agreement about the app. If we change these terms, we’ll update the date at the top, and using the app after that means you accept the change.'),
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

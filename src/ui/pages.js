// About, Privacy and Terms. The policy text is a plain-English draft, checked against the laws listed in the
// project's legal notes, and says on the page that an attorney has not reviewed it yet.
import { h, Card, screenHead } from './dom.js';
import { VERSION, TERMS_DATE } from '../version.js';
import { LICENSE } from '../config.js';

export const BUSINESS = {
  name: 'Caylor Made Technologies',
  city: 'Hereford, TX 79045',
  phone: '(806) 705-1950',
  phoneLink: '+18067051950',
  email: 'jonathoncaylor2@gmail.com',
};
const UPDATED = 'December 12, 2026';

const p = (...kids) => h('p', {}, ...kids);
const ul = (...items) => h('ul', {}, ...items.map((t) => h('li', {}, t)));
const h2 = (t) => h('h2', {}, t);
const strong = (t) => h('strong', {}, t);
const draft = () => h('p', { class: 'notice notice-warn' },
  'Plain-English draft, checked against current US and Texas law but not yet reviewed by an attorney. It is not legal advice.');
const contact = () => p('Questions? Call or text ', h('a', { href: 'tel:' + BUSINESS.phoneLink }, BUSINESS.phone), ' or email ', h('a', { href: 'mailto:' + BUSINESS.email }, BUSINESS.email), '.');

const MIT = 'Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:';
const MIT2 = 'The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.';
const MIT3 = 'THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.';

const PAGES = {
  licenses: {
    title: 'Licenses',
    body: () => [
      p('VFD Vault includes software and fonts written by others. Their licenses ask that these notices go with every copy.'),
      h2('three.js'),
      p('Copyright © 2010-2025 three.js authors. MIT License.'),
      h2('qrcode-generator'),
      p('Copyright © 2009 Kazuhiko Arase. MIT License. “QR Code” is a registered trademark of DENSO WAVE INCORPORATED.'),
      h2('MIT License (three.js and qrcode-generator)'),
      p(MIT), p(MIT2), p(MIT3),
      h2('Inter and Montserrat typefaces'),
      p('Inter: Copyright © 2016 The Inter Project Authors. Montserrat: Copyright © 2011 The Montserrat Project Authors. Both are licensed under the SIL Open Font License, Version 1.1. The full license text is included with the fonts: ',
        h('a', { href: 'fonts/Inter-OFL.txt', target: '_blank', rel: 'noopener' }, 'Inter license'), ' and ', h('a', { href: 'fonts/Montserrat-OFL.txt', target: '_blank', rel: 'noopener' }, 'Montserrat license'), '.'),
    ],
  },
  about: {
    title: 'About VFD Vault',
    body: () => [
      p('VFD Vault keeps the settings of every variable frequency drive in one place, whatever the brand: what each drive is set to now, every change before that, who made it and why, plus its wiring, its faults and each check against the drive. Print a sheet with the current settings and a QR code, and tape it inside the panel door. Scanning the code opens the drive on any phone that has it saved. On iPhone, if you saved it in the home-screen app, open the app and search the tag.'),
      p('It works offline, and everything stays on your phone unless you back it up, export, share, print or copy it. There is no account and nothing to sign up for.'),
      p(`It’s free for up to ${LICENSE.freeDrives} drives (sample drives don’t count). A one-time unlock adds unlimited drives on up to ${LICENSE.maxPhones} phones or browsers.`),
      h2('What it is not'),
      p('VFD Vault is a record-keeping aid. It is not manufacturer documentation, and it does not read from or write to a drive. The starter parameter lists are common settings to get you going; always check a drive’s own manual and nameplate before you change anything, and follow your site’s lockout/tagout procedure.'),
      p('Drive brand and model names (Allen-Bradley, PowerFlex, ABB, Yaskawa, Danfoss, Invertek and others) belong to their owners and are used only to describe which drive a record is for. VFD Vault is not made by, sponsored by or affiliated with any drive maker.'),
      h2('Accessibility'),
      p('We want VFD Vault to work for everyone, including people who use a screen reader, larger text or a keyboard. We aim for the WCAG 2.2 level AA guidelines and run automated accessibility checks as part of testing. Automated checks can’t catch every problem, so if anything is hard to use, please tell us and we’ll fix it.'),
      h2('Made with'),
      ul('Inter and Montserrat typefaces, SIL Open Font License 1.1',
        'three.js for the 3D drive view, MIT License',
        'qrcode-generator by Kazuhiko Arase, MIT License. “QR Code” is a registered trademark of DENSO WAVE INCORPORATED.'),
      p('The full license texts are on the ', h('a', { href: '#/licenses' }, 'Licenses'), ' page.'),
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
      p(`This policy explains how VFD Vault, an app from ${BUSINESS.name} of ${BUSINESS.city} (“we” or “us”), handles information.`),
      h2('The short version'),
      p('Everything you put in VFD Vault stays on your phone unless you back it up, export, share, print or copy it. We have no server that receives your drives, settings, notes or photos. There is no account, and there are no ads, analytics, cookies or trackers. We don’t sell or share personal information, and we don’t use it for targeted advertising. If you buy the unlock, a small amount of information goes to our unlock service and to the store that takes your payment, as described below.'),
      h2('What the app keeps on your phone'),
      ul('Drive records you type in: tags, areas, nameplate details, settings and their history, the reasons for changes, wiring and terminal notes, faults, the results of each check against a drive, and your notes.',
        'Names you type, such as who changed a setting or who checked a drive. If you type a coworker’s name, it stays on your phone too.',
        'Photos you take or pick. They are shrunk and re-saved on your phone, which also removes hidden location data from the picture. Photos that come in from a backup file are kept as they are.',
        'A few app settings: your name, if you enter one, your theme, the date of your last backup, the date you agreed to these terms, and a short-lived note the app uses to reload itself once after an update.',
        'If you unlock the app: your key, a random number that names this phone or browser (not you), and the unlock service’s signed note that this phone is unlocked. These stay on the phone and are not in your backups.',
        'The app’s own files, so it opens without a signal.'),
      p('All of this lives in your browser’s storage for this site on this device. The app asks your browser to keep it from being cleared to free up space. None of it is sent to us.'),
      h2('What leaves your phone, and only when you choose'),
      ul('Backup files you download, and drives you send with your phone’s Share button. They hold everything about those drives: every version, names, reasons, notes, wiring, faults, checks and photos.',
        'Spreadsheets you export, with each drive’s current settings and details, including who saved them and why.',
        'Settings you copy to paste into a text or email, including who saved them. Copied text sits on your phone’s clipboard, where other apps you use may be able to read it.',
        'Printed sheets and labels. A sheet shows the drive’s settings, who saved them and why, its notes, wiring, serial number and firmware. The QR code holds a link to the app and the drive’s ID, not its settings. Someone who scans it sees the drive only if it’s saved on their own phone.'),
      p('Backups and shared files are ordinary, unencrypted files. Where they go next (email, a shared drive, a USB stick) is up to you, so treat them like any other work file.'),
      h2('If you buy or enter a key'),
      p('Payment is taken by Polar Software, Inc. (Polar), which sells VFD Vault to you as the merchant of record and handles the payment, receipts and any sales tax. Polar collects what it needs to do that, such as your name, email address, billing country and payment details, under its own privacy policy. We never see your card number.'),
      p('Polar tells our unlock service about each sale: an order number, the checkout number, the email address you gave Polar, the amount and currency, and later any refund. Our unlock service makes your key and keeps that information with it, along with a dated log of sales, unlocks and refunds, so we can find your key if you lose it, honor refunds, and keep records the law requires.'),
      p('When you unlock a phone, and about once a month after that when the app is open with a signal, the app sends our unlock service your key, the random number for this phone, and its type (like “iPhone, Safari”). The service keeps which phones use each key and when each was last seen, so a key works on up to ' + LICENSE.maxPhones + ' of them. Our unlock service runs on Supabase, Inc., in the United States. Like any website, it receives your IP address with each request; Supabase may log it for a short time for security, and we don’t store it with your key. Nothing about your drives is ever sent.'),
      p('We keep sale records as long as the law requires for tax and accounting, and phone records while the key is in use. To see, correct or delete what we hold about your purchase, contact us. Deleting it turns off the key.'),
      h2('The web host'),
      p('VFD Vault is served by GitHub Pages, run by GitHub, Inc. When your phone downloads the app, GitHub receives the same technical details as with any website, such as your IP address, browser type and the time of the visit, and handles them under the GitHub Privacy Statement. The app runs from your phone, but whenever it’s open with a signal, your phone downloads fresh copies of the app’s files from GitHub and checks for a newer version. The drive ID in a QR link is never sent to GitHub. We don’t add any analytics or tracking of our own.'),
      h2('Tracking and “Do Not Track”'),
      p('The app does not follow your activity over time or across other websites, and we don’t let other companies do so through it. Because nothing is tracked, your browser’s Do Not Track or Global Privacy Control setting changes nothing here; the app treats everyone as if it were on.'),
      h2('Your choices'),
      ul('See and change any record on the drive’s page.',
        'Delete one drive from its page, or everything from More › Delete everything on this phone. That also clears your name and backup date; your theme and the date you agreed to these terms stay.',
        'Clearing this site’s data in your browser deletes it all. Removing the app from your home screen may not, depending on the phone.'),
      p('The app never sends us your drives or records, so apart from a purchase we hold nothing about you to show, correct or delete. To ask about a purchase, or to ask anyway, call or email and we’ll answer within 45 days. If you don’t like our answer, reply and ask us to look again.'),
      h2('If you contact us'),
      p('If you call, text or email us, we get your phone number or email address and whatever you send. We use it only to answer you, and we don’t sell or share it.'),
      h2('Keeping it safe'),
      p('Your records are protected by your phone’s own lock. Anyone who can unlock your phone can open VFD Vault, so keep a screen lock on, and keep backup files somewhere safe.'),
      h2('Children'),
      p('VFD Vault is a work tool for adults. It is not directed at children under 13, and we don’t knowingly collect information from children under 13.'),
      h2('Where it’s meant to be used'),
      p('VFD Vault is made in Texas for use in the United States. If you use it somewhere else, your data still stays on your phone.'),
      h2('Changes'),
      p('If this policy changes in a way that matters, the app will show the new version and ask you to agree again before you keep using it. If the app ever starts sending anything beyond what this policy describes, it will tell you and ask you to agree before it sends it.'),
      contact(),
    ],
  },
  terms: {
    title: 'Terms of use',
    body: () => [
      draft(),
      p(`Effective and last updated: ${UPDATED}`),
      p(`These terms are between you and ${BUSINESS.name} of ${BUSINESS.city} (“we” or “us”). You agree to them when you tap Agree and get started the first time you open VFD Vault. If you use it for work, you confirm your employer allows that, and these terms apply to that use.`),
      h2('1. What VFD Vault does'),
      p('VFD Vault is a notebook for drive settings. It doesn’t connect to drives, it doesn’t check that a setting is right or safe for your equipment, and it doesn’t replace the manufacturer’s manual, your site’s procedures or a qualified person’s judgment. Nothing in the app, including the starter parameter lists, is engineering, electrical or other professional advice, or a recommendation for your equipment. Where the law requires a licensed electrician or engineer, use one.'),
      h2('2. Safety comes first'),
      ul('Work on drives and motors only if you are qualified and authorized to do so, as OSHA and NFPA 70E describe.',
        'Follow lockout/tagout and your site’s electrical safety rules every time.',
        'Check every setting against the drive, its manual and its nameplate before you enter it into a drive. A record can be out of date, mistyped or for a different drive.',
        'VFD Vault is not a lockout/tagout or energized-work permit system.'),
      h2('3. Your records and backups'),
      p('Your records are yours, and you are responsible for what you type and share, including other people’s names and photos. They live only on your phone, so keep backups. We can’t recover records if the phone or its browser data is lost. Our Privacy policy explains how the app handles them.'),
      h2('4. Using the app'),
      p(`The free version keeps up to ${LICENSE.freeDrives} drives (sample drives don’t count), for yourself or your work. Please don’t try to break the app or its unlock, overload its host or unlock service, or pass it off as your own. We may change the app, add or remove features, or stop offering it. Records already on your phone stay there.`),
      h2('5. The paid unlock'),
      ul(`The unlock is a one-time purchase (${LICENSE.price} in US dollars unless the checkout shows otherwise). It is not a subscription and never renews. The price at checkout, with any tax, is what you pay.`,
        'Polar Software, Inc. sells the unlock to you as the merchant of record. Polar’s own terms apply to the payment itself.',
        `It gives you a personal license to use VFD Vault with unlimited drives on up to ${LICENSE.maxPhones} phones or browsers that you use. If you buy it for work, it covers the person who uses it, not a whole team. To move it to a new phone, contact us.`,
        'Keep your key to yourself. We may turn off a key that is shared publicly, bought with a stolen card, refunded, or charged back. Except for refunds, we’ll email you first where we can. Using it on your own phones never counts as sharing.',
        'Nothing you saved is ever locked. If a key is turned off, the app goes back to the free version and every drive stays on your phone, ready to view, change, print and back up.',
        'Refunds: if you ask within 14 days of buying, we’ll refund the full price, no reason needed. Contact us, or ask Polar. A refund turns off the key. Nothing here limits refund rights the law gives you.',
        'If we ever stop running the unlock service, phones already unlocked stay unlocked, and we’ll release a free update that removes the drive limit.'),
      h2('6. Our content and other people’s'),
      p('The VFD Vault name, logo and app belong to us. Parts written by others are used under their own licenses, listed with their full text on the Licenses page. Drive brand names belong to their owners.'),
      h2('7. No warranty'),
      p(strong('VFD VAULT IS PROVIDED “AS IS” AND “WITH ALL FAULTS.” TO THE FULLEST EXTENT THE LAW ALLOWS, WE DISCLAIM ALL WARRANTIES, EXPRESS OR IMPLIED, INCLUDING THE IMPLIED WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NON-INFRINGEMENT.'),
        ' We work to keep it accurate and reliable, but we don’t promise it will be error-free, always available, or that a record in it is right.'),
      h2('8. Limits on liability'),
      p(strong('TO THE FULLEST EXTENT TEXAS LAW ALLOWS, WE ARE NOT LIABLE FOR ANY INDIRECT, INCIDENTAL, SPECIAL OR CONSEQUENTIAL LOSS, INCLUDING EQUIPMENT DAMAGE, DOWNTIME, LOST PRODUCTION OR LOST DATA, THAT COMES FROM USING THE APP OR FROM SETTINGS RECORDED IN IT, EVEN IF CAUSED OR ALLEGED TO BE CAUSED BY OUR NEGLIGENCE. OUR TOTAL LIABILITY FOR ANY CLAIM ABOUT THE APP, INCLUDING ONE BASED ON OUR OWN NEGLIGENCE, IS LIMITED TO $100.'),
        ' Nothing in these terms limits liability for gross negligence, willful misconduct, or anything else the law doesn’t allow us to limit, and nothing here takes away rights you have under consumer protection laws that can’t be waived.'),
      h2('9. Texas law'),
      p('These terms are governed by the laws of the State of Texas. Any dispute will be handled in the state courts of Deaf Smith County, Texas, unless the law requires otherwise. We’d much rather sort things out with a phone call first.'),
      h2('10. The rest'),
      p('If part of these terms can’t be enforced, the rest still applies. These terms and the Privacy policy are the whole agreement about the app. If we change these terms in a way that matters, the app will show the new version and ask you to agree before you keep using it.'),
      contact(),
    ],
  },
};

export function pageView(app, key) {
  const page = PAGES[key];
  const before = app.state.settings.agreedTo !== TERMS_DATE && !app.agreedThisVisit;
  const back = before ? { href: app.gateHash || '#/', label: 'Back' } : { href: '#/more', label: 'More' };
  return {
    title: page.title,
    node: h('div', { class: 'stack' },
      screenHead({ title: page.title, back }),
      Card({ tag: 'article' }, h('div', { class: 'prose' }, ...page.body()))),
  };
}

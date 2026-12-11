// Version 1.2 screens: wiring and I/O, the fault log, checks, critical drives, version labels, finding a
// setting, pasting a list, and the backup reminder. Driven like a person would, scanned with axe.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, waitFor, settle } from './harness.js';

const t = await startApp();
const { $, $$, go, byText, type, axe, app, errors, downloads } = t;
const clean = async (screen) => assert.deepEqual(await axe(), [], `axe violations on ${screen}`);
const sheet = () => waitFor(() => document.querySelector(".sheet[role=dialog][data-shown='true']"));
const closed = () => waitFor(() => !document.querySelector(".sheet[role=dialog][data-shown='true']"));
const drive = (tag) => app.state.drives.find((d) => d.tag === tag);
// A closed sheet stays in the page while it fades out, so look for buttons inside the open one only.
const btn = (s, text) => [...s.querySelectorAll('button')].find((b) => b.textContent.trim().includes(text));

test('sample drives show the new records', async () => {
  byText('button', 'Load sample drives').click();
  await waitFor(() => $$('.drive-row').length === 3);
  assert.ok(byText('.drive-row', 'VFD-101').textContent.includes('Critical'));
  await go('#/drive/' + drive('VFD-101').id);
  assert.ok($$('.pill').some((p) => p.textContent === 'Critical'));
  assert.match(byText('.sec', 'Wiring and I/O').textContent, /Run forward from the PLC/);
  assert.match(byText('.sec', 'Fault log').textContent, /Keeps coming back: O-I 2 times/);
  assert.match(byText('.sec', 'Checked against the drive').textContent, /all 8 settings matched/);
  assert.ok($$('.saved-by .pill').some((p) => p.textContent === 'As left'), 'the current version shows its label');
  await clean('drive page with records');
});

test('logging a fault: code or note required, then it shows first in the log', async () => {
  byText('button', 'Log a fault').click();
  const s = await sheet();
  assert.equal(document.activeElement, s.querySelector('input:not([type=date])'), 'the code field has focus');
  btn(s, 'Log fault').click();
  await settle();
  assert.match(s.querySelector('.form-error').textContent, /fault code or a note/);
  await clean('fault sheet');
  const [code] = s.querySelectorAll('input');
  type(code, 'O-Vo');
  type(s.querySelector('select'), 'stop');
  type(s.querySelector('textarea'), 'Overvoltage on a fast stop');
  btn(s, 'Log fault').click();
  await closed();
  await settle();
  const d = drive('VFD-101');
  assert.equal(d.faults[0].code, 'O-Vo');
  assert.equal(d.faults[0].when, 'stop');
  assert.equal(d.faults[0].by, '', 'no name saved yet');
  assert.match($('.fault-list .fault-row').textContent, /O-Vo/);
  assert.equal(document.activeElement, $('#sec-faults h2'), 'after saving, focus lands on the fault log');
});

test('editing a fault and deleting it with the two-tap button', async () => {
  byText('.fault-row', 'O-Vo').click();
  const s = await sheet();
  type(s.querySelector('textarea'), 'Overvoltage on a fast stop. Decel raised to 20 s.');
  btn(s, 'Save fault').click();
  await closed(); await settle();
  assert.match(drive('VFD-101').faults[0].note, /Decel raised/);
  byText('.fault-row', 'O-Vo').click();
  const s2 = await sheet();
  const del = btn(s2, 'Delete this fault');
  del.click(); await settle();
  assert.match(del.textContent, /Tap again/);
  del.click();
  await closed(); await settle();
  assert.ok(!drive('VFD-101').faults.some((f) => f.code === 'O-Vo'));
});

test('wiring and I/O: add a row, empty rows are not saved', async () => {
  byText('button', 'Edit wiring and I/O').click();
  const s = await sheet();
  const before = s.querySelectorAll('.io-edit-row').length;
  btn(s, 'Add a row').click();
  await settle();
  const rows = s.querySelectorAll('.io-edit-row');
  assert.equal(rows.length, before + 1);
  const last = rows[rows.length - 1];
  assert.equal(document.activeElement, last.querySelector('input'));
  const [point, func, note] = last.querySelectorAll('input');
  type(last.querySelector('select'), 'switch');
  type(point, 'SW1');
  type(func, 'Sink / source');
  type(note, 'Set to SRC');
  btn(s, 'Add a row').click();
  await settle();
  await clean('wiring sheet');
  btn(s, 'Save wiring and I/O').click();
  await closed(); await settle();
  const io = drive('VFD-101').io;
  assert.equal(io.length, before + 1, 'the blank row was left out');
  assert.deepEqual(io.at(-1).kind, 'switch');
  assert.match(byText('.sec', 'Wiring and I/O').textContent, /Switch or jumper[\s\S]*SW1[\s\S]*Set to SRC/);
});

test('a drive with no wiring suggests common rows; only the ones filled in are saved', async () => {
  await go('#/drive/' + drive('AHU-3 SF').id);
  byText('button', 'Write down wiring and I/O').click();
  let s = await sheet();
  const hints = [...s.querySelectorAll('.io-hint')].map((x) => x.textContent.replace(/^Suggested: (.+?)\. Type.*$/, '$1'));
  assert.ok(hints.includes('Start / run input') && hints.includes('Node address'));
  assert.match(s.querySelector('.io-hint').textContent, /Suggested: Start \/ run input/, 'the suggestion is spelled out, not only grey text');
  assert.ok([...s.querySelectorAll('.io-edit-row label')].some((l) => l.textContent === 'Parameter or port'), 'the comms row asks for a parameter, not a terminal');
  btn(s, 'Save wiring and I/O').click();
  await closed(); await settle();
  assert.equal(drive('AHU-3 SF').io.length, 0, 'untouched suggestions are not saved');
  byText('button', 'Write down wiring and I/O').click();
  s = await sheet();
  type(s.querySelector('.io-edit-row input'), 'DI1');
  btn(s, 'Save wiring and I/O').click();
  await closed(); await settle();
  assert.deepEqual(drive('AHU-3 SF').io.map((r) => [r.point, r.func]), [['DI1', 'Start / run input']]);
});

test('a sheet with typed work asks before throwing it away', async () => {
  byText('button', 'Log a fault').click();
  const s = await sheet();
  type(s.querySelector('textarea'), 'Half written');
  document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape' }));
  await settle();
  assert.equal(s.dataset.shown, 'true', 'still open');
  assert.match(s.querySelector('.sheet-discard').textContent, /Discard what you typed/);
  btn(s, 'Keep editing').click();
  assert.ok(!s.querySelector('.sheet-discard'));
  s.querySelector('.sheet-head button').click();
  btn(s, 'Discard').click();
  await closed();
  assert.ok(!drive('AHU-3 SF').faults.length, 'nothing saved');
});

test('checking against the drive: matches, a difference, and saving it as an As found version', async () => {
  const d = drive('VFD-204');
  await go('#/drive/' + d.id);
  assert.match(byText('.sec', 'Checked against the drive').textContent, /Never checked/);
  assert.equal(byText('.sec a', 'Check against the drive').getAttribute('href'), `#/drive/${d.id}/check`);
  await go(`#/drive/${d.id}/check`);
  const rows = $$('.crow');
  const total = rows.length;
  assert.equal($('form button[type=submit]').disabled, true);
  byText('.crow button', 'Matches').click();
  assert.equal(rows[0].dataset.state, 'match');
  assert.equal(rows[0].querySelector('button').getAttribute('aria-pressed'), 'true');
  assert.equal(document.activeElement, rows[1].querySelector('button'), 'Matches moves on to the next setting');
  assert.match(rows[0].querySelector('button').getAttribute('aria-label'), /^Matches: \S/);
  const enter = new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
  rows[0].querySelector('input').dispatchEvent(enter);
  assert.equal(enter.defaultPrevented, true, 'Enter moves to the next box instead of sending the form');
  assert.equal(document.activeElement, rows[1].querySelector('input'));
  type(rows[1].querySelector('input'), '99');
  assert.equal(rows[1].dataset.state, 'diff');
  assert.match(rows[1].querySelector('.crow-result').textContent, /Different: the drive shows 99/);
  assert.match($('.change-count').textContent, /2 of \d+ checked, 1 different/);
  await clean('check screen');
  $('form').dispatchEvent(new window.Event('submit', { cancelable: true }));
  let s = await sheet();
  assert.match(s.textContent, /Which is right/);
  // Closing the question without choosing saves nothing and leaves the check open.
  s.querySelector('.sheet-head button').click();
  await settle(300);
  assert.equal(location.hash, `#/drive/${d.id}/check`);
  assert.equal(drive('VFD-204').checks.length, d.checks.length, 'nothing saved when the question is closed');
  $('form').dispatchEvent(new window.Event('submit', { cancelable: true }));
  s = await sheet();
  btn(s, 'The drive is right: save as new version').click();
  await waitFor(() => location.hash === '#/drive/' + d.id);
  await settle();
  const after = drive('VFD-204');
  const c = after.checks.at(-1);
  assert.deepEqual([c.checked, c.different, c.skipped, c.kept, c.diffs.length, c.diffs[0].seen], [2, 1, total - 2, 'drive', 1, '99']);
  assert.equal(after.revisions.at(-1).label, 'as-found');
  assert.match(after.revisions.at(-1).why, /not checked kept their saved values/);
  assert.equal(after.revisions.length, d.revisions.length + 1);
  const card = byText('.sec', 'Checked against the drive').textContent;
  assert.match(card, /1 setting didn.t match/);
  assert.match(card, /drive showed 99/);
  assert.match(card, /saved as a new version/);
  assert.match(card, /doesn.t restart the schedule/, 'a partial check says it does not reset the due date');
});

test('when the record is right, the check is saved and no new version is made', async () => {
  const d = drive('VFD-204');
  await go(`#/drive/${d.id}/check`);
  const rows = $$('.crow');
  rows.forEach((r, i) => (i === 0 ? type(r.querySelector('input'), '12345') : r.querySelector('button').click()));
  $('form').dispatchEvent(new window.Event('submit', { cancelable: true }));
  const s = await sheet();
  btn(s, 'The record is right: I’ll set the drive back').click();
  await waitFor(() => location.hash === '#/drive/' + d.id);
  await settle();
  const after = drive('VFD-204');
  assert.equal(after.revisions.length, d.revisions.length);
  assert.equal(after.checks.at(-1).kept, 'record');
  assert.match(byText('.sec', 'Checked against the drive').textContent, /Record kept/);
  assert.ok(byText(".sec a", "Check it again"), "the card offers to check again");
  assert.doesNotMatch(byText('.sec', 'Checked against the drive').textContent, /restart the schedule/, 'a full check resets the schedule');
});

test('the next check date is in the future, not today', async () => {
  await go('#/drive/' + drive('VFD-101').id);
  const text = byText('.sec', 'Checked against the drive').textContent;
  assert.match(text, /Next check by [A-Z][a-z]{2} \d{1,2}, \d{4}/);
  assert.doesNotMatch(text, /due today/);
});

test('the editor finds a setting, shows only changes, uses a number keyboard, and labels the version', async () => {
  const d = drive('VFD-101');
  await go(`#/drive/${d.id}/settings`);
  const rows = () => $$('.prow').filter((r) => !r.hidden);
  const all = rows().length;
  const hz = byText('.prow', 'Maximum Speed Limit').querySelector('input');
  assert.equal(hz.getAttribute('inputmode'), 'decimal');
  type($('#pfind'), 'ramp');
  await settle();
  assert.equal(rows().length, 2, 'Acceleration and Deceleration Ramp Time');
  assert.match($('.pfilter [role=status]').textContent, /Showing 2 parameters of/);
  type($('#pfind'), 'zzz');
  assert.match($('.pfilter [role=status]').textContent, /Nothing matches/);
  type($('#pfind'), '');
  assert.equal(rows().length, all);
  type(hz, '55.0');
  $('#ponly').click();
  await settle();
  assert.equal(rows().length, 1, 'only the changed one');
  $('#ponly').click();
  const label = $$('form select').at(-1);
  assert.ok([...label.options].some((o) => o.textContent === 'As left'));
  type(label, 'after-tune');
  await clean('editor with filters');
  $('form').dispatchEvent(new window.Event('submit', { cancelable: true }));
  await waitFor(() => location.hash === `#/drive/${d.id}`);
  await settle();
  assert.equal(drive('VFD-101').revisions.at(-1).label, 'after-tune');
  await go(`#/drive/${d.id}/history`);
  assert.ok($$('.rev-head .pill').some((p) => p.textContent === 'After tuning'));
  assert.ok($$('.rev-body')[0].querySelector('table'), 'the open version is filled');
  assert.equal($$('.rev-body')[1].childElementCount <= 1, true, 'closed versions wait until opened');
  const second = $$('details.rev')[1];
  second.open = true;
  second.dispatchEvent(new window.Event('toggle'));
  assert.ok($$('.rev-body')[1].querySelector('table, p'));
});

test('pasting a list fills values and adds new parameters', async () => {
  const d = drive('VFD-204');
  await go(`#/drive/${d.id}/settings`);
  byText('button', 'Paste a list of settings').click();
  const s = await sheet();
  const box = s.querySelector('textarea');
  const use = btn(s, 'Fill in these settings');
  assert.equal(use.disabled, true);
  type(box, 'P039, Accel Time 1, 8.0, s\nP100, Custom Setting, 42, %\nnot a setting');
  assert.match(s.querySelector('[role=status]').textContent, /2 settings found, 1 line not used/);
  await clean('paste sheet');
  use.click();
  await closed(); await settle();
  assert.equal(byText('.prow', 'P039').querySelector('input').value, '8.0');
  assert.ok($$('.prow-custom').some((r) => r.querySelector('.prow-code-in').value === 'P100'));
  assert.match($('.change-count').textContent, /2 changes/);
  assert.match($('.paste-note').textContent, /1 value filled in, 1 new parameter added/, 'the result stays on screen');
  $('form').dispatchEvent(new window.Event('submit', { cancelable: true }));
  await waitFor(() => location.hash === `#/drive/${d.id}`);
  await settle();
  assert.ok(drive('VFD-204').revisions.at(-1).params.some((p) => p.code === 'P100' && p.value === '42'));
});

test('marking a drive critical from its details', async () => {
  const d = drive('AHU-3 SF');
  await go(`#/drive/${d.id}/edit`);
  $('#f-critical').click();
  $('form').dispatchEvent(new window.Event('submit', { cancelable: true }));
  await waitFor(() => location.hash === `#/drive/${d.id}`);
  await settle();
  assert.equal(drive('AHU-3 SF').critical, true);
  assert.equal(drive('AHU-3 SF').io.length, 1, 'details save keeps wiring');
});

test('More: theme can follow the phone; backups are dated and the reminder goes away', async () => {
  // Sample drives don't need a backup; a real one does.
  await app.putDrive({ ...drive('AHU-3 SF'), sample: false });
  await go('#/');
  assert.match($$('.notice').map((n) => n.textContent).join(' '), /haven.t downloaded a backup yet/, 'the drive list shows the reminder too');
  await go('#/more');
  const theme = $$('select').find((s) => [...s.options].some((o) => o.value === 'system'));
  assert.equal(theme.value, 'system');
  assert.match($$('.notice:not([hidden])').map((n) => n.textContent).join(' '), /haven.t downloaded a backup yet/);
  assert.match(byText('.sec', 'Backups').textContent, /No backup downloaded on this phone yet/);
  byText('button', 'Download backup').click();
  await waitFor(() => downloads.length === 1);
  await waitFor(() => app.state.settings.lastBackupAt > 0);
  await settle();
  assert.ok($$('.notice').every((n) => n.hidden || !/backup/.test(n.textContent)), 'reminder hidden after a backup');
  assert.match(byText('.sec', 'Backups').textContent, /Last backup downloaded today/);
  const file = JSON.parse(await downloads[0].text());
  assert.ok(file.drives.some((x) => x.io.length && x.faults.length), 'wiring and faults are in the backup');
  type(theme, 'light');
  await settle();
  assert.equal(document.documentElement.dataset.theme, 'light');
  assert.equal(app.state.settings.lastBackupAt > 0, true, 'changing the theme keeps the backup date');
  await clean('more');
});

test('the print sheet carries the wiring', async () => {
  await go(`#/drive/${drive('VFD-101').id}/print`);
  const io = $('.sp-io');
  assert.ok(io);
  assert.match(io.textContent, /T2 \(DI1\)[\s\S]*Run forward/);
});

test('copying settings from another drive warns when the motors differ', async () => {
  const d = drive('AHU-3 SF');
  await go(`#/drive/${d.id}/settings`);
  byText('button', 'Copy from another drive').click();
  const s = await sheet();
  const picks = [...s.querySelectorAll('.pick-row')];
  assert.ok(picks.length >= 2);
  await clean('copy sheet');
  byText('.pick-row', 'VFD-204').click();
  await settle();
  assert.match(s.querySelector('.notice').textContent, /VFD-204.s motor is 5 HP, 460 Volts[\s\S]*This one is 15 HP, 480 Volts/);
  btn(s, 'Copy the settings anyway').click();
  await closed(); await settle();
  assert.match($('.paste-note').textContent, /From VFD-204: /);
  $('form').dispatchEvent(new window.Event('submit', { cancelable: true }));
  await waitFor(() => location.hash === `#/drive/${d.id}`);
  await settle();
  assert.equal(drive('AHU-3 SF').revisions.length, 1);
});

test('the drive list filters to drives that need a look, critical drives, and checks due', async () => {
  await go('#/');
  const chip = (name) => byText('.chip', name);
  assert.equal(chip('All').getAttribute('aria-pressed'), 'true');
  chip('Critical').click();
  await settle();
  assert.equal(chip('Critical').getAttribute('aria-pressed'), 'true');
  assert.deepEqual($$('.drive-row .row-tag').map((e) => e.textContent).sort(), ['AHU-3 SF', 'VFD-101']);
  chip('Needs a look').click();
  await settle();
  assert.ok($$('.drive-row .row-tag').some((e) => e.textContent === 'VFD-101'), 'repeat O-I fault and discontinued model');
  await clean('list with filters');
  chip('All').click();
  await settle();
  assert.equal($$('.drive-row').length, 3);
});

test('sending one drive makes a file; copying gives the settings as text', async () => {
  const d = drive('VFD-101');
  await go('#/drive/' + d.id);
  const before = downloads.length;
  byText('button', 'Send this drive to another phone').click();
  await waitFor(() => downloads.length === before + 1);
  const file = JSON.parse(await downloads.at(-1).text());
  assert.deepEqual(file.drives.map((x) => x.tag), ['VFD-101']);
  assert.equal(file.version, 2);
  let copied = '';
  Object.defineProperty(window.navigator, 'clipboard', { value: { writeText: async (t) => { copied = t; } }, configurable: true });
  byText('button', 'Copy settings as text').click();
  await waitFor(() => copied);
  assert.match(copied, /^VFD-101 · Invertek Optidrive E3 · Mill 2\n/);
  assert.match(copied, /Maximum Speed Limit: 55\.0 Hz/);
});

test('a failed save leaves a banner up until a save works', async () => {
  const real = app.store.save;
  app.store.save = async () => false;
  await app.putDrive({ ...drive('VFD-204'), notes: 'x' });
  assert.match($('#banner').textContent, /couldn.t be saved/);
  assert.notEqual(drive('VFD-204').notes, 'x', 'a failed save is taken back, not left in memory to be saved later');
  app.store.save = real;
  await app.putDrive({ ...drive('VFD-204'), notes: 'y' });
  assert.doesNotMatch($('#banner').textContent, /couldn.t be saved/);
});

test('the drive page puts settings, faults and wiring first', async () => {
  await go('#/drive/' + drive('VFD-101').id);
  const order = $$('.sec-title').map((x) => x.textContent);
  assert.deepEqual(order.slice(0, 3), ['Current settings', 'Fault log', 'Wiring and I/O']);
  assert.ok(order.indexOf('Checked against the drive') < order.indexOf('Motor nameplate'));
});

test('a fault saved again after a failed save is not logged twice', async () => {
  const d = drive('VFD-101');
  const before = d.faults.length;
  await go('#/drive/' + d.id);
  byText('button', 'Log a fault').click();
  const s = await sheet();
  type(s.querySelector('input:not([type=date])'), 'F-RETRY');
  const real = app.store.save;
  app.store.save = async () => false;
  btn(s, 'Log fault').click();
  await settle(100);
  app.store.save = real;
  btn(s, 'Log fault').click();
  await closed(); await settle();
  assert.equal(drive('VFD-101').faults.filter((f) => f.code === 'F-RETRY').length, 1);
  assert.equal(drive('VFD-101').faults.length, before + 1);
});

test('the back gesture with typing in a sheet asks before it is thrown away', async () => {
  const d = drive('VFD-101');
  await go('#/drive/' + d.id);
  byText('button', 'Log a fault').click();
  const s = await sheet();
  type(s.querySelector('input:not([type=date])'), 'F9');
  location.hash = '#/';
  await settle(60);
  assert.equal(location.hash, '#/drive/' + d.id, 'the screen stays put');
  assert.match(s.querySelector('.sheet-discard').textContent, /Discard what you typed/);
  btn(s, 'Discard').click();
  await closed();
  await go('#/');
  assert.equal(location.hash, '#/');
  await go('#/drive/' + d.id);
  byText('button', 'Log a fault').click();
  await sheet();
  location.hash = '#/more';
  await closed(); await settle(60);
  assert.equal(location.hash, '#/more', 'a sheet with nothing typed just closes with the screen');
});

test('the backup reminder downloads from the drive list, and a future backup date does not hide it', async () => {
  await app.commit({ ...app.state, settings: { ...app.state.settings, lastBackupAt: Date.now() + 40 * 864e5 } });
  await go('#/');
  const notice = $$('.notice').find((n) => /backup/.test(n.textContent));
  assert.match(notice.textContent, /haven.t downloaded a backup yet/);
  const n = downloads.length;
  btn(notice, 'Download backup').click();
  await waitFor(() => downloads.length === n + 1);
  await waitFor(() => !$$('.notice').some((x) => /backup/.test(x.textContent)));
  assert.ok(app.state.settings.lastBackupAt <= Date.now());
});

test('the editor keeps Enter in the search box and keeps focus after taking out a row', async () => {
  const d = drive('VFD-204');
  await go(`#/drive/${d.id}/settings`);
  const enter = new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
  $('#pfind').dispatchEvent(enter);
  assert.equal(enter.defaultPrevented, true);
  byText('button', 'Add a parameter').click();
  await settle();
  const row = $$('.prow-custom').at(-1);
  type(row.querySelector('.prow-name-in'), 'Extra');
  const takeOut = row.querySelector('button');
  assert.equal(takeOut.getAttribute('aria-label'), 'Remove Extra');
  takeOut.click();
  await settle();
  assert.ok(document.activeElement && document.activeElement !== document.body, 'focus is not lost');
});

test('copying to a drive with no motor nameplate says the motors cannot be compared', async () => {
  const d = drive('AHU-3 SF');
  await app.putDrive({ ...d, motor: {} });
  await go(`#/drive/${d.id}/settings`);
  byText('button', 'Copy from another drive').click();
  const s = await sheet();
  byText('.pick-row', 'VFD-204').click();
  await settle();
  assert.match(s.querySelector('.notice').textContent, /nameplate isn.t filled in, so they can.t be compared/);
  btn(s, 'Pick another drive').click();
  await settle();
  assert.ok(s.querySelector('.pick-row'));
  s.querySelector('.sheet-head button').click();
  await closed();
  await go('#/');
});

test('a partial check says the drive still needs a full one; repeat faults show on the list', async () => {
  const d = drive('VFD-204');
  await go('#/drive/' + d.id);
  assert.equal(byText('.actions a', 'Check against the drive').getAttribute('href'), `#/drive/${d.id}/check`, 'checking is one tap from the top');
  await go(`#/drive/${d.id}/check`);
  $$('.crow')[0].querySelector('button').click();
  $('form').dispatchEvent(new window.Event('submit', { cancelable: true }));
  await waitFor(() => location.hash === '#/drive/' + d.id);
  assert.match($('#toast').textContent, /still needs a full check/);
  const v = drive('VFD-101');
  await app.putDrive({ ...v, faults: [...v.faults, { ...v.faults[0], id: 'repeat0001', at: v.faults[0].at + 1 }] });
  await go('#/');
  assert.match(byText('.drive-row', 'VFD-101').textContent, /Repeat fault/);
});

test('no errors were logged', () => {
  assert.deepEqual(errors, []);
});

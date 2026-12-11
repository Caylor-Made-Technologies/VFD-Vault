// The whole app, driven like a person would: first run, samples, add a drive, write down settings,
// change them, compare, put an old version back, print, export, delete. Every screen is scanned with
// axe-core, and the page must log no errors.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, waitFor, settle } from './harness.js';

const t = await startApp();
const { $, $$, go, byText, type, answer, axe, app, errors, downloads } = t;
const clean = async (screen) => assert.deepEqual(await axe(), [], `axe violations on ${screen}`);

test('first run shows the welcome screen with three tabs and no accessibility problems', async () => {
  assert.match($('h1').textContent, /Never lose a drive/);
  assert.equal($$('#tabs a').length, 3);
  assert.equal($('#tabs a[aria-current=page]').textContent, 'Drives');
  assert.equal(document.title, 'Drives · VFD Vault');
  await clean('welcome');
});

test('loading sample drives shows them grouped by area, and search filters them', async () => {
  byText('button', 'Load sample drives').click();
  await waitFor(() => $$('.drive-row').length === 3);
  assert.equal($('h1').textContent, 'Drives');
  assert.ok($$('.sec-title').length >= 2, 'grouped by area');
  assert.ok($('.notice'), 'the discontinued PowerFlex 40 is flagged');
  type($('#q'), 'vfd-204');
  await settle(200);
  assert.equal($$('.drive-row').length, 1);
  assert.match($('.drive-row .row-tag').textContent, /VFD-204/);
  type($('#q'), 'no such drive');
  await settle(200);
  assert.ok($('.none-found'));
  byText('button', 'Show all drives').click();
  await settle();
  assert.equal($$('.drive-row').length, 3);
  await clean('drive list');
});

let id;
test('adding a drive goes straight to writing down its settings, with the right starter list', async () => {
  await go('#/new');
  assert.equal($('h1').textContent, 'Add a drive');
  await clean('add drive form');
  // Tag is required.
  $('form').dispatchEvent(new window.Event('submit', { cancelable: true }));
  await settle();
  assert.match($('.form-error').textContent, /Give the drive a tag/);
  const [tag, area, brand, model] = $$('form input');
  type(tag, 'VFD-101');
  await settle();
  assert.match($('.field-note').textContent, /already uses this tag/, 'duplicate tag warning');
  type(tag, 'P-7 Conveyor');
  type(area, 'Packaging');
  type(brand, 'Allen-Bradley');
  type(model, 'PowerFlex 525');
  $('form').dispatchEvent(new window.Event('submit', { cancelable: true }));
  await waitFor(() => /\/settings$/.test(location.hash) && $('h1')?.textContent === 'Write down settings');
  await settle();
  id = location.hash.split('/')[2];
  assert.equal($('select').value, 'pf525');
  assert.ok($$('.prow-label .code').some((c) => c.textContent === 'P041'), 'PowerFlex 525 rows');
  await clean('settings editor');
});

const valueFor = (code) => byText('.prow', code).querySelector('input');

test('writing down settings saves version 1 and shows it on the drive page', async () => {
  const save = byText('button', 'Save as a new version');
  assert.equal(save.disabled, true, 'nothing to save yet');
  type(valueFor('P041'), '3.0');
  type(valueFor('P042'), '3.0');
  type(valueFor('P033'), '4.6');
  type($$('form input').find((i) => i.placeholder?.startsWith('For example')), 'Copied from the keypad');
  type($$('form input').at(-1), 'Jo');
  assert.equal(save.disabled, false);
  $('form').dispatchEvent(new window.Event('submit', { cancelable: true }));
  await waitFor(() => location.hash === `#/drive/${id}` && $('h1')?.textContent === 'P-7 Conveyor');
  await settle();
  const rows = $$('.params tbody tr').map((r) => r.textContent);
  assert.equal(rows.length, 3);
  assert.ok(rows.some((r) => r.includes('P041') && r.includes('3.0')));
  assert.match($('.saved-by').textContent, /by Jo/);
  assert.equal(app.state.settings.name, 'Jo', 'name remembered for next time');
  assert.ok($('.hero svg.drive-art'), 'drawing shown (3D off in this test)');
  assert.match($('.hero svg').getAttribute('aria-label'), /Drawing of drive P-7 Conveyor/);
  await clean('drive page');
});

test('changing a setting makes version 2; the editor shows what it was', async () => {
  await go(`#/drive/${id}/settings`);
  assert.equal($('h1').textContent, 'Change settings');
  type(valueFor('P041'), '5.0');
  type(valueFor('P033'), '');
  const row = byText('.prow', 'P041');
  assert.ok(row.hasAttribute('data-changed'));
  assert.match(row.querySelector('.prow-was').textContent, /Was 3.0/);
  assert.match(byText('.prow', 'P033').querySelector('.prow-was').textContent, /will be removed/);
  assert.match($('.change-count').textContent, /2 changes/);
  $('form').dispatchEvent(new window.Event('submit', { cancelable: true }));
  await waitFor(() => location.hash === `#/drive/${id}`);
  await settle();
  const d = app.state.drives.find((x) => x.id === id);
  assert.equal(d.revisions.length, 2);
  assert.equal(d.revisions[1].by, 'Jo', 'changed by filled from the saved name');
});

test('history compares versions and can put version 1 back as a new version', async () => {
  await go(`#/drive/${id}/history`);
  assert.equal($('h1').textContent, 'Change history');
  const kinds = $$('.compare-out tr[data-kind]').map((r) => r.dataset.kind).sort();
  assert.deepEqual(kinds, ['changed', 'removed']);
  await clean('history');
  const v1 = $$('.rev').find((r) => r.querySelector('.rev-head').textContent.includes('Version 1'));
  v1.open = true;
  byText('button', 'Use these settings again').click();
  await answer(true);
  await waitFor(() => app.state.drives.find((x) => x.id === id).revisions.length === 3);
  const d = app.state.drives.find((x) => x.id === id);
  assert.deepEqual(d.revisions[2].params.map((p) => p.value), d.revisions[0].params.map((p) => p.value));
  assert.match(d.revisions[2].why, /Put back version 1/);
});

test('the leave guard asks before throwing away typed settings', async () => {
  await go(`#/drive/${id}/settings`);
  type(valueFor('P042'), '9.9');
  window.location.hash = `#/drive/${id}`;
  await answer(false); // keep editing
  assert.equal($('h1').textContent, 'Change settings');
  assert.equal(valueFor('P042').value, '9.9', 'typed value kept');
  window.location.hash = `#/drive/${id}`;
  await answer(true); // leave
  await waitFor(() => $('h1')?.textContent === 'P-7 Conveyor');
  assert.equal(app.state.drives.find((x) => x.id === id).revisions.length, 3, 'nothing saved');
});

test('the print sheet has a scannable QR code, the settings and the door label', async () => {
  await go(`#/drive/${id}/print`);
  const sheet = $('.sheet-page');
  assert.ok(sheet);
  assert.equal(sheet.querySelector('.sp-tag').textContent, 'P-7 Conveyor');
  const qrs = sheet.querySelectorAll('svg.qr');
  assert.equal(qrs.length, 2, 'sheet QR and label QR');
  assert.ok(qrs[0].querySelector('path').getAttribute('d').length > 200);
  assert.equal(sheet.querySelectorAll('.sp-table tbody tr').length, 3);
  await clean('print sheet');
  await go('#/print');
  assert.equal($$('.sheet-page').length, 4, 'one sheet per drive');
});

test('editing details keeps the settings history', async () => {
  await go(`#/drive/${id}/edit`);
  assert.equal($('h1').textContent, 'Edit P-7 Conveyor');
  await clean('edit details');
  const area = $$('form input')[1];
  type(area, 'Packaging line 2');
  $('form').dispatchEvent(new window.Event('submit', { cancelable: true }));
  await waitFor(() => location.hash === `#/drive/${id}`);
  const d = app.state.drives.find((x) => x.id === id);
  assert.equal(d.area, 'Packaging line 2');
  assert.equal(d.revisions.length, 3);
});

test('More: export a spreadsheet and a backup', async () => {
  await go('#/more');
  assert.equal($('h1').textContent, 'More');
  await clean('more');
  byText('button', 'Export a spreadsheet').click();
  await settle();
  const bytes = new Uint8Array(await downloads.at(-1).arrayBuffer());
  assert.deepEqual([...bytes.slice(0, 3)], [0xef, 0xbb, 0xbf], 'BOM so Excel reads it as UTF-8');
  assert.notDeepEqual([...bytes.slice(3, 6)], [0xef, 0xbb, 0xbf], 'only one BOM');
  const csv = await downloads.at(-1).text();
  assert.match(csv, /P-7 Conveyor/);
  byText('button', 'Download backup').click();
  await waitFor(() => downloads.length === 2);
  const backup = JSON.parse(await downloads.at(-1).text());
  assert.equal(backup.format, 'vfd-vault-backup');
  assert.equal(backup.drives.length, 4);
});

test('policy pages open and say an attorney has not reviewed them yet', async () => {
  for (const [page, heading] of [['privacy', 'Privacy policy'], ['terms', 'Terms of use'], ['about', 'About VFD Vault'], ['licenses', 'Licenses']]) {
    await go('#/' + page);
    assert.equal($('h1').textContent, heading);
    if (page === 'privacy' || page === 'terms') assert.match($('.prose').textContent, /not yet reviewed by an attorney/);
    if (page === 'licenses') assert.match($('.prose').textContent, /Permission is hereby granted/);
    await clean(page);
  }
});

test('removing samples, then deleting a drive with the two-tap button', async () => {
  await go('#/more');
  byText('button', 'Remove 3 sample drives').click();
  await waitFor(() => $('#toast').textContent === 'Sample drives removed');
  assert.equal(app.state.drives.length, 1);
  await go(`#/drive/${id}`);
  const del = byText('button', 'Delete this drive');
  del.click();
  assert.match(del.textContent, /Tap again/);
  assert.equal(app.state.drives.length, 1, 'first tap only arms it');
  del.click();
  await waitFor(() => app.state.drives.length === 0);
  await waitFor(() => /Never lose/.test($('h1')?.textContent || ''));
});

test('a link to a drive that is not on this phone explains why', async () => {
  await go('#/drive/abcdefabcdef');
  assert.match($('#view').textContent, /isn.t saved on this phone/);
  await clean('not found');
});

test('saved data survives a reload (fresh store reads what was saved)', async () => {
  const { createStore } = await import('../../src/store.js');
  const { raw } = await createStore().loadRaw();
  const { SCHEMA } = await import('../../src/core/state.js');
  assert.equal(raw.schemaVersion, SCHEMA);
  assert.equal(raw.settings.name, 'Jo');
});

test('no errors were logged on any screen', () => {
  assert.deepEqual(errors, []);
});

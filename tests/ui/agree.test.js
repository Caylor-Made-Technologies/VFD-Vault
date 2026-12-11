// First open: the terms are shown and agreed to before the app is used. The policy pages can be read first,
// a scanned QR link lands on its drive right after, and the agreement is saved so it isn't asked again.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, waitFor, settle } from './harness.js';
import { TERMS_DATE } from '../../src/version.js';

const t = await startApp({ url: 'https://vfd.test/?3d=0#/drive/abc123def456', agree: false });
const { $, go, axe, app, errors } = t;

test('first open asks to agree, with links to the terms and the privacy policy', async () => {
  assert.equal($('h1').textContent, 'Welcome to VFD Vault');
  assert.ok($('#agree'), 'Get started button');
  assert.ok($('a[href="#/terms"]') && $('a[href="#/privacy"]'));
  assert.equal(document.querySelectorAll('#tabs a').length, 0, 'no tabs until agreed');
  assert.equal(document.title, 'Welcome · VFD Vault');
  assert.deepEqual(await axe(), []);
});

test('the terms can be read before agreeing, and other screens still wait', async () => {
  await go('#/terms');
  assert.equal($('h1').textContent, 'Terms of use');
  assert.equal(document.querySelectorAll('#tabs a').length, 0, 'no tabs before agreeing');
  const back = document.querySelector('.screen-head a.back');
  assert.ok(back, 'a back link');
  assert.equal(back.getAttribute('href'), '#/drive/abc123def456', 'back to the screen that was asked for');
  assert.deepEqual(await axe(), []);
  await go('#/more');
  assert.equal($('h1').textContent, 'Welcome to VFD Vault');
  assert.equal(app.state.settings.agreedTo, '');
});

test('Get started saves the agreement and opens the screen that was asked for', async () => {
  await go('#/drive/abc123def456');
  $('#agree').click();
  await waitFor(() => !$('#agree'));
  await settle();
  assert.equal(app.state.settings.agreedTo, TERMS_DATE);
  assert.equal($('h1').textContent, 'Drive not found', 'lands on the scanned drive link');
  const { raw } = await app.store.loadRaw();
  assert.equal(raw.settings.agreedTo, TERMS_DATE, 'saved, so it is not asked again');
});

test('new terms ask again', async () => {
  await app.commit({ ...app.state, settings: { ...app.state.settings, agreedTo: '2020-01-01' } });
  await go('#/more');
  assert.equal($('h1').textContent, 'Welcome to VFD Vault');
  $('#agree').click();
  await waitFor(() => !$('#agree'));
  await settle();
  assert.equal($('h1').textContent, 'More');
});

test('Delete everything clears the name and backup date but keeps the theme and the agreement', async () => {
  await app.commit({ ...app.state, settings: { ...app.state.settings, name: 'Jo', theme: 'light', lastBackupAt: Date.now() } });
  const sample = { id: 'abcdefabcdef', tag: 'X-1' };
  const { cleanDrive } = await import('../../src/core/model.js');
  await app.putDrive(cleanDrive(sample));
  await go('#/more');
  t.byText('button', 'Delete everything').click();
  await t.answer(true);
  await waitFor(() => !app.state.drives.length);
  assert.equal(app.state.settings.name, '');
  assert.equal(app.state.settings.lastBackupAt, 0);
  assert.equal(app.state.settings.theme, 'light');
  assert.equal(app.state.settings.agreedTo, TERMS_DATE);
});

test('no errors logged', () => assert.deepEqual(errors, []));


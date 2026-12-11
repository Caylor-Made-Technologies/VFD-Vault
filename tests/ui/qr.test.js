// The QR codes on printed sheets must actually scan: render one to pixels and decode it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import jsQR from 'jsqr';
import { startApp } from './harness.js';

const t = await startApp({ url: 'https://example.github.io/vfd-vault/?3d=0#/' });
const { qrSvg, driveUrl } = await import('../../src/ui/print.js');

async function decode(svgEl, px) {
  const markup = new t.w.XMLSerializer().serializeToString(svgEl);
  const { data, info } = await sharp(Buffer.from(markup), { density: 72 }).resize(px, px, { kernel: 'nearest' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data;
}

test('a drive link builds from the page address, without the ?3d test switch or old hash', () => {
  assert.equal(driveUrl('abc123def456'), 'https://example.github.io/vfd-vault/#/drive/abc123def456');
});

test('the sheet QR code decodes to the drive link', async () => {
  const url = driveUrl('mxi84vl59grbssfv');
  assert.equal(await decode(qrSvg(url, 'test'), 400), url);
});

test('the small door-label QR code still decodes at label size', async () => {
  const url = driveUrl('mxi84vl59grbssfv');
  // 72 px on screen is about 0.75 in printed; decode it at roughly a phone camera's view of that.
  assert.equal(await decode(qrSvg(url, 'test'), 120), url);
});

// Makes the app icons from assets/mark.svg (the VFD Vault mark: a vault door drawn in the
// Caylor Made circuit-trace style). Run after changing the mark: npm run icons
import sharp from 'sharp';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const BG = { r: 11, g: 15, b: 20, alpha: 1 }; // --bg #0b0f14
const svg = readFileSync('assets/mark.svg');
mkdirSync('icons', { recursive: true });

async function icon(size, pad) {
  const inner = Math.round(size * (1 - pad * 2));
  const mark = await sharp(svg, { density: 600 }).resize(inner, inner).png().toBuffer();
  return sharp({ create: { width: size, height: size, channels: 4, background: BG } })
    .composite([{ input: mark, gravity: 'center' }]).png({ compressionLevel: 9 }).toBuffer();
}

const out = {
  'icons/icon-192.png': await icon(192, 0.1),
  'icons/icon-512.png': await icon(512, 0.1),
  'icons/icon-maskable-512.png': await icon(512, 0.2), // keeps the mark inside the maskable safe zone
  'icons/apple-touch-icon.png': await icon(180, 0.12),
  'icons/favicon-32.png': await icon(32, 0.04),
};
for (const [f, b] of Object.entries(out)) writeFileSync(f, b);

// favicon.ico holding one 32 px PNG (the ICO format allows PNG entries).
const png = out['icons/favicon-32.png'];
const head = Buffer.alloc(22);
head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(1, 4);
head.writeUInt8(32, 6); head.writeUInt8(32, 7); head.writeUInt8(0, 8); head.writeUInt8(0, 9);
head.writeUInt16LE(1, 10); head.writeUInt16LE(32, 12); head.writeUInt32LE(png.length, 14); head.writeUInt32LE(22, 18);
writeFileSync('favicon.ico', Buffer.concat([head, png]));

// Social preview (1200x630): mark + wordmark on the brand background.
const markBig = await sharp(svg, { density: 600 }).resize(360, 360).png().toBuffer();
const words = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="700" height="300">
  <text x="0" y="130" fill="#ffffff" font-family="Montserrat, Arial, sans-serif" font-weight="800" font-size="104" letter-spacing="2">VFD VAULT</text>
  <text x="6" y="190" fill="#9aa7b8" font-family="Inter, Arial, sans-serif" font-weight="600" font-size="30" letter-spacing="9">DRIVE SETTINGS LOG</text>
  <text x="6" y="262" fill="#6ea6ff" font-family="Inter, Arial, sans-serif" font-weight="500" font-size="26">Every brand. Offline. On your phone.</text>
</svg>`);
const og = await sharp({ create: { width: 1200, height: 630, channels: 4, background: BG } })
  .composite([{ input: markBig, left: 90, top: 135 }, { input: words, left: 490, top: 160 }]).png().toBuffer();
writeFileSync('icons/og-image.png', og);
console.log('icons written');

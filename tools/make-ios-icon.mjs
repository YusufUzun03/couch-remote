// Renders the app icon (full-bleed square, no alpha channel: App Store Connect rejects alpha) to a 1024x1024 PNG.
// Usage: node tools/make-ios-icon.mjs
import { webkit } from 'playwright';
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'ios', 'CouchRemote', 'Assets.xcassets', 'AppIcon.appiconset', 'icon-1024.png');
const N = 1024;

// Same artwork as web/logo.svg (flat blue), but square: iOS applies its own corner mask.
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#0A84FF"/><ellipse cx="50" cy="88.5" rx="36" ry="3.2" fill="#0668D6" opacity=".55"/><g transform="translate(0 4)"><path d="M25 82h5l-.8 6.4h-3.4zM70 82h5l-.8 6.4h-3.4z" fill="#fff"/><rect x="24" y="43" width="52" height="28" rx="12" fill="#fff"/><rect x="10" y="53" width="17" height="30" rx="8.5" fill="#fff" stroke="#0A84FF" stroke-width="2.4"/><rect x="73" y="53" width="17" height="30" rx="8.5" fill="#fff" stroke="#0A84FF" stroke-width="2.4"/><rect x="20" y="64" width="60" height="17" rx="7" fill="#fff" stroke="#0A84FF" stroke-width="2.4"/></g><g transform="rotate(22 60 50.5)"><rect x="52" y="28" width="16" height="45" rx="8" fill="#fff" stroke="#0A84FF" stroke-width="3"/><circle cx="60" cy="43.2" r="4.48" fill="#0A84FF"/><circle cx="60" cy="56" r="1.6" fill="#0A84FF"/></g><g transform="rotate(22 69.93 25.93)" fill="none" stroke="#fff" stroke-width="4.2" stroke-linecap="round"><path d="M64.84 22.75A6 6 0 0 1 75.02 22.75" opacity="1"/><path d="M59.75 19.57A12 12 0 0 1 80.10 19.57" opacity="0.68"/><path d="M54.66 16.39A18 18 0 0 1 85.19 16.39" opacity="0.4"/></g></svg>`;

const browser = await webkit.launch();
const page = await browser.newPage();
const rgba = await page.evaluate(async ({ svg, N }) => {
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  await img.decode();
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0, N, N);
  return Array.from(ctx.getImageData(0, 0, N, N).data);
}, { svg, N });
await browser.close();

// RGBA -> RGB scanlines (filter byte 0), then a minimal PNG container.
const raw = Buffer.alloc(N * (N * 3 + 1));
for (let y = 0; y < N; y++) {
  raw[y * (N * 3 + 1)] = 0;
  for (let x = 0; x < N; x++) {
    const s = (y * N + x) * 4, d = y * (N * 3 + 1) + 1 + x * 3;
    raw[d] = rgba[s]; raw[d + 1] = rgba[s + 1]; raw[d + 2] = rgba[s + 2];
  }
}
const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
  return Buffer.concat([len, td, c]);
};
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(N, 0); ihdr.writeUInt32BE(N, 4); ihdr[8] = 8; ihdr[9] = 2; // 8-bit, truecolor (no alpha)
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
]);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, png);
console.log('wrote', out, png.length, 'bytes');

// Renders the SVG logo into the PNG icons iOS and Android need.
// Usage: npm run icons
import sharp from 'sharp';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const svg = await readFile(new URL('../public/favicon.svg', import.meta.url));
// iOS draws its own rounded mask, so the Apple icon must be a full square.
const square = Buffer.from(svg.toString().replace('rx="112"', 'rx="0"'));

const out = (name) => fileURLToPath(new URL(`../public/${name}`, import.meta.url));

await sharp(square, { density: 300 }).resize(180, 180).png().toFile(out('apple-touch-icon.png'));
await sharp(svg, { density: 300 }).resize(192, 192).png().toFile(out('pwa-192.png'));
await sharp(svg, { density: 300 }).resize(512, 512).png().toFile(out('pwa-512.png'));
// Maskable: full-bleed background with the mark inside the 80% safe zone.
const inner = await sharp(square, { density: 300 }).resize(400, 400).png().toBuffer();
await sharp({ create: { width: 512, height: 512, channels: 4, background: '#0e0c1d' } })
  .composite([{ input: inner, gravity: 'center' }])
  .png()
  .toFile(out('pwa-maskable-512.png'));
console.log('icons written');

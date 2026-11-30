// Stylizes raw RWS scans into the app's look: uniform size, warm aged tone, soft vignette.
// Usage: node scripts/process-cards.mjs <rawDir> [outDir=public/cards]
import { readdir, mkdir } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const [raw, out = 'public/cards'] = process.argv.slice(2);
const W = 420, H = 720;

const warm = Buffer.from(`<svg width="${W}" height="${H}"><rect width="100%" height="100%" fill="#c9974f"/></svg>`);
const vignette = Buffer.from(`<svg width="${W}" height="${H}">
  <defs><radialGradient id="v" cx="50%" cy="50%" r="75%">
    <stop offset="55%" stop-color="#fff"/><stop offset="100%" stop-color="#5a3d22"/>
  </radialGradient></defs><rect width="100%" height="100%" fill="url(#v)"/></svg>`);

await mkdir(out, { recursive: true });
const files = (await readdir(raw)).filter((f) => f.endsWith('.jpg'));
for (const f of files) {
  await sharp(path.join(raw, f))
    .trim({ threshold: 30 })              // drop scanner margins
    .resize(W, H, { fit: 'cover', position: 'centre' })
    .modulate({ saturation: 0.82, brightness: 0.97 })
    .composite([
      { input: warm, blend: 'soft-light' },
      { input: vignette, blend: 'multiply' },
    ])
    .webp({ quality: 80 })
    .toFile(path.join(out, f.replace(/\.jpg$/, '.webp')));
}
console.log(`processed ${files.length} cards → ${out}`);

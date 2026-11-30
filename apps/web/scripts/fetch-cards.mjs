// Downloads the public-domain 1909 Rider–Waite–Smith scans from Wikimedia Commons.
// Usage: node scripts/fetch-cards.mjs <rawDir>
import { mkdir, writeFile, access } from 'node:fs/promises';
import path from 'node:path';

const MAJOR = ['Fool','Magician','High Priestess','Empress','Emperor','Hierophant','Lovers','Chariot','Strength','Hermit','Wheel of Fortune','Justice','Hanged Man','Death','Temperance','Devil','Tower','Star','Moon','Sun','Judgement','World'];
const SUITS = { wands: 'Wands', cups: 'Cups', swords: 'Swords', pentacles: 'Pents' };
const pad = (n) => String(n).padStart(2, '0');

const files = [
  ...MAJOR.map((n, i) => [`major-${pad(i)}`, `RWS Tarot ${pad(i)} ${n}.jpg`]),
  ...Object.entries(SUITS).flatMap(([suit, f]) =>
    Array.from({ length: 14 }, (_, i) => [`${suit}-${pad(i + 1)}`, `${f}${pad(i + 1)}.jpg`])),
];

const out = process.argv[2];
await mkdir(out, { recursive: true });
for (const [id, file] of files) {
  const dest = path.join(out, `${id}.jpg`);
  try { await access(dest); continue; } catch {}
  const url = `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file.replaceAll(' ', '_'))}?width=700`;
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { headers: { 'User-Agent': 'tarot-card-fetcher/1.0 (personal project)' } }).catch(() => ({ ok: false, status: 'network' }));
    if (res.ok) { await writeFile(dest, Buffer.from(await res.arrayBuffer())); console.log('ok', id); break; }
    if (attempt >= 4) { console.error('FAIL', id, res.status, file); break; }
    await new Promise((r) => setTimeout(r, 2000 * attempt));
  }
  await new Promise((r) => setTimeout(r, 300));
}

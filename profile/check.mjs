import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { streaks, percentages } from './lib.mjs';

const days = [1, 1, 0, 1, 1, 1, 0, 1, 0].map((count, i) => ({ count, date: `2026-01-0${i + 1}` }));
assert.equal(streaks(days).longest.length, 3);
assert.equal(streaks(days).current.length, 1); // an empty today keeps yesterday's streak
assert.equal(streaks([{ count: 0, date: 'x' }]).longest.length, 0);
assert.equal(percentages({ a: 1, b: 1, c: 1 }).reduce((n, l) => n + l.pct, 0), 100);

const cards = new URL('cards/', import.meta.url);
const files = (await readdir(cards)).filter((n) => n.endsWith('.svg'));
for (const name of files) {
  const svg = await readFile(new URL(name, cards));
  await sharp(svg).png().toBuffer(); // librsvg rejects malformed XML
  const s = svg.toString();
  assert(!/<script|href="http/.test(s), `${name}: script or outside file`);
  assert(s.includes('prefers-reduced-motion'), name);
}
const readme = await readFile(new URL('../README.md', import.meta.url), 'utf8');
for (const [, path] of readme.matchAll(/(?:src|srcset)="([^"]+)"/g)) assert(files.includes(path.split('/').pop()), `missing ${path}`);
console.log(`OK: ${files.length} SVGs valid, README paths resolve.`);

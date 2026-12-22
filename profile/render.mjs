import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import * as icons from 'simple-icons';
import subsetFont from 'subset-font';
import { streaks, percentages, sample } from './lib.mjs';

const dir = new URL('./', import.meta.url);
const cfg = JSON.parse(await readFile(new URL('config.json', dir)));
const data = await readFile(new URL('data/github.json', dir), 'utf8').then(JSON.parse, (e) => {
  if (e.code !== 'ENOENT') throw e;
  return sample();
});

const fontFile = (w) => new URL(`../node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-${w}-normal.woff2`, dir);
const fonts = { 400: await readFile(fontFile(400)), 700: await readFile(fontFile(700)) };

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const f = (n) => +n.toFixed(2);
const clip = (s, n) => (s.length > n ? s.slice(0, n - 3).trimEnd() + '...' : s);
const wrap = (s, n, lines = 2) => {
  const out = [''];
  for (const word of s.split(/\s+/)) {
    const last = out[out.length - 1];
    if (!last) out[out.length - 1] = word;
    else if (last.length + word.length + 1 <= n) out[out.length - 1] = `${last} ${word}`;
    else out.push(word);
  }
  return out.length > lines ? [...out.slice(0, lines - 1), clip(out.slice(lines - 1).join(' '), n)] : out;
};
let seed = 11;
const rand = () => (seed = (seed * 48271) % 2147483647) / 2147483647;

// Every card: draw(ctx) returns the body. ctx records which letters were used.
async function card(w, h, T, theme, label, draw) {
  const c = cfg.colors[theme];
  const used = { 400: new Set(), 700: new Set() };
  const text = (x, y, s, size = 20, { fill = c.text, weight = 400, anchor = 'start', cls = '', delay } = {}) => {
    for (const ch of String(s)) used[weight].add(ch);
    return `<text x="${f(x)}" y="${f(y)}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}"${cls ? ` class="${cls}"` : ''}${delay === undefined ? '' : ` style="animation-delay:${f(delay)}s"`}>${esc(s)}</text>`;
  };
  const sq = (x, y, s, fill, delay, cls = 'pop', extra = '') =>
    `<rect x="${f(x)}" y="${f(y)}" width="${f(s)}" height="${f(s)}" rx="${f(s * 0.2)}" fill="${fill}"${cls ? ` class="${cls}"` : ''}${delay === undefined ? '' : ` style="animation-delay:${f(delay)}s"`}${extra}/>`;
  const body = draw({ c, s: c.squares, theme, text, sq });
  const badge = label ? text(w - 24, 32, 'Sample data', 16, { fill: c.muted, anchor: 'end' }) : '';
  let faces = '';
  for (const weight of [400, 700]) {
    if (!used[weight].size) continue;
    const sub = await subsetFont(fonts[weight], [...used[weight]].join(''), { targetFormat: 'woff2' });
    faces += `@font-face{font-family:J;font-weight:${weight};src:url(data:font/woff2;base64,${sub.toString('base64')}) format('woff2')}`;
  }
  // Base style is the finished card; keyframes only take things away for a while.
  const css = `${faces}text{font-family:J,monospace;white-space:pre}
.pop,.flip,.drop,.fade{transform-box:fill-box;transform-origin:center;animation:${T}s infinite backwards}
.pop{animation-name:pop}.flip{animation-name:flip}.drop{animation-name:drop}.fade{animation-name:fade}
@keyframes pop{0%{opacity:0;transform:scale(0)}4%{opacity:1;transform:scale(1.15)}6%,88%{opacity:1;transform:scale(1)}93%,100%{opacity:0;transform:scale(0)}}
@keyframes flip{0%{opacity:0;transform:scaleX(0)}6%,88%{opacity:1;transform:scaleX(1)}93%,100%{opacity:0;transform:scaleX(0)}}
@keyframes drop{0%{opacity:0;transform:translateY(-90px)}7%{opacity:1;transform:translateY(4px)}9%,88%{opacity:1;transform:translateY(0)}93%,100%{opacity:0;transform:translateY(0)}}
@keyframes fade{0%{opacity:0}6%,88%{opacity:1}93%,100%{opacity:0}}
.noise{opacity:.14;animation:noise ${T}s infinite}
@keyframes noise{0%,12%{opacity:1}28%,92%{opacity:.14}100%{opacity:1}}
.sweep{opacity:0;animation:sweep ${T}s infinite}
@keyframes sweep{0%,32%{opacity:0;transform:translateX(0)}35%{opacity:1}55%{opacity:1;transform:translateX(900px)}58%,100%{opacity:0;transform:translateX(900px)}}
.draw{animation:draw ${T}s infinite;stroke-dasharray:1}
@keyframes draw{0%{stroke-dashoffset:1}22%,88%{stroke-dashoffset:0}93%,100%{stroke-dashoffset:1}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<style>${css}</style>
<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="18" fill="${c.card}" stroke="${c.border}" stroke-width="2"/>
${body}${badge}
</svg>
`;
}

// ---------- icons ----------
const LINE = {
  linkedin: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 11v6M8 7.5v.5M12 17v-6M12 13.5c0-3 5-3.500 5 0V17"/>',
  gmail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M4 7l8 6 8-6"/>',
  default: '<path d="M9 8l-5 4 5 4M15 8l5 4-5 4"/>',
};
function icon(slug, x, y, size, color) {
  const si = icons['si' + slug[0].toUpperCase() + slug.slice(1)];
  const inner = si
    ? `<path d="${si.path}" fill="${color}"/>`
    : `<g fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${LINE[slug] ?? LINE.default}</g>`;
  return `<g transform="translate(${f(x)} ${f(y)}) scale(${f(size / 24)})">${inner}</g>`;
}

// ---------- face ----------
const N = 40;
async function face() {
  const file = new URL(cfg.photo.file, dir);
  let input = await access(file).then(() => readFile(file), () => null);
  const placeholder = !input;
  input ??= Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="400" height="400" fill="#fff"/><circle cx="200" cy="155" r="88" fill="#555"/><circle cx="168" cy="145" r="11" fill="#ddd"/><circle cx="232" cy="145" r="11" fill="#ddd"/><path d="M168 195q32 24 64 0" stroke="#ddd" stroke-width="10" fill="none"/><path d="M45 400c0-100 70-140 155-140s155 40 155 140z" fill="#222"/></svg>');
  let img = sharp(await sharp(input).rotate().flatten({ background: '#fff' }).toBuffer());
  if (cfg.photo.crop) {
    const meta = await img.metadata();
    const { x, y, size } = cfg.photo.crop; // fractions of the width / height
    const px = Math.round(size * meta.width);
    img = img.extract({ left: Math.round(x * meta.width), top: Math.round(y * meta.height), width: px, height: px });
  }
  const px = await img.resize(N, N, { fit: 'cover', position: sharp.strategy.attention }).removeAlpha().toColourspace('srgb').raw().toBuffer();
  const at = (x, y) => [px[(y * N + x) * 3], px[(y * N + x) * 3 + 1], px[(y * N + x) * 3 + 2]];
  // Background = close to the colour of the top corners (needs a plain backdrop).
  const corners = [at(0, 0), at(1, 1), at(N - 1, 0), at(N - 2, 1)];
  const bg = [0, 1, 2].map((i) => corners.reduce((n, p) => n + p[i], 0) / corners.length);
  // Flood from the edges so light patches inside the face stay filled.
  const isBg = new Set();
  const queue = [];
  for (let i = 0; i < N; i++) queue.push([i, 0], [0, i], [N - 1, i]);
  while (queue.length) {
    const [x, y] = queue.pop();
    if (x < 0 || y < 0 || x >= N || y >= N || isBg.has(y * N + x)) continue;
    if (Math.hypot(...at(x, y).map((v, i) => v - bg[i])) > cfg.photo.backgroundTolerance) continue;
    isBg.add(y * N + x);
    queue.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  const cells = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (isBg.has(y * N + x)) continue;
    const [r, g, b] = at(x, y);
    cells.push({ x, y, lum: 0.2126 * r + 0.7152 * g + 0.0722 * b });
  }
  // Equalise: rank by brightness so all 7 shades get used.
  const sorted = cells.map((p) => p.lum).sort((a, b) => a - b);
  for (const p of cells) p.level = Math.min(6, Math.floor((sorted.indexOf(p.lum) / sorted.length) * 7));
  if (placeholder) console.log('No profile/photo.jpg found: header uses a placeholder silhouette.');
  return cells;
}
const mix = (a, b, t) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
// 7 shades from the 4 non-empty colours.
const seven = (s) => Array.from({ length: 7 }, (_, i) => { const p = (i / 6) * 3; const k = Math.min(2, Math.floor(p)); return mix(s[k + 1], s[k + 2], p - k); });

// ---------- 5x7 pixel font ----------
const G = Object.fromEntries(Object.entries({
  A: '0E11111F111111', B: '1E11111E11111E', C: '0E11101010110E', D: '1E11111111111E', E: '1F10101E10101F', F: '1F10101E101010',
  G: '0E11101713110F', H: '1111111F111111', I: '0E04040404040E', J: '0702020202120C', K: '11121418141211', L: '1010101010101F',
  M: '111B1515111111', N: '11191513111111', O: '0E11111111110E', P: '1E11111E101010', Q: '0E11111115120D', R: '1E11111E141211',
  S: '0F10100E01011E', T: '1F040404040404', U: '1111111111110E', V: '11111111110A04', W: '1111111515150A', X: '11110A040A1111',
  Y: '11110A04040404', Z: '1F01020408101F', ' ': '00000000000000', '-': '0000001F000000', '.': '00000000000C0C',
  0: '0E11131519110E', 1: '040C040404040E', 2: '0E11010204081F', 3: '1F02040201110E', 4: '02060A121F0202',
  5: '1F101E0101110E', 6: '0608101E11110E', 7: '1F010204080808', 8: '0E11110E11110E', 9: '0E11110F01020C',
}).map(([k, hex]) => [k, hex.match(/../g).map((h) => parseInt(h, 16))]));

// ---------- cards ----------
const faceCells = await face();

const header = (theme) => card(1280, 420, 14, theme, false, ({ c, s, text, sq }) => {
  const shades = seven(cfg.colors[theme].squares);
  let out = '';
  const step = 9, ox = 34, oy = 30;
  const filled = new Set(faceCells.map((p) => p.y * N + p.x));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!filled.has(y * N + x)) out += sq(ox + x * step, oy + y * step, 7.5, s[0], undefined, '', ' opacity=".5"');
  // Both ramps run empty-to-full, so dark-on-light and bright-on-dark come from flipping the index.
  for (const p of faceCells) out += sq(ox + p.x * step, oy + p.y * step, 7.5, shades[theme === 'light' ? 6 - p.level : p.level], (p.x + p.y) * 0.025);

  const name = cfg.name.toUpperCase().slice(0, 8);
  const COLS = 53, ROWS = 11, gs = 15.6, gx = 428, gy = 58;
  const width = name.length * 6 - 1;
  const left = Math.floor((COLS - width) / 2);
  for (let x = 0; x < COLS; x++) for (let y = 0; y < ROWS; y++) {
    out += sq(gx + x * gs, gy + y * gs, 13, s[0], undefined, '');
    out += sq(gx + x * gs, gy + y * gs, 13, s[Math.floor(rand() * 4)], undefined, 'noise');
  }
  [...name].forEach((ch, i) => {
    (G[ch] ?? G[' ']).forEach((bits, y) => {
      for (let x = 0; x < 5; x++) if (bits & (16 >> x)) {
        const col = left + i * 6 + x;
        out += sq(gx + col * gs, gy + (y + 2) * gs, 13, s[theme === 'light' ? 3 : 4], 1.6 + col * 0.045);
      }
    });
  });
  out += `<defs><linearGradient id="l"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity="${theme === 'light' ? 0.75 : 0.35}"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><clipPath id="g"><rect x="${gx}" y="${gy}" width="${f(COLS * gs)}" height="${f(ROWS * gs)}"/></clipPath></defs>
<g clip-path="url(#g)"><rect class="sweep" x="${gx - 100}" y="${gy}" width="100" height="${f(ROWS * gs)}" fill="url(#l)"/></g>`;
  out += text(gx, 290, cfg.role, Math.min(28, Math.floor(820 / (cfg.role.length * 0.6))), { weight: 700, cls: 'fade', delay: 2.8 });
  out += sq(gx, 326, 14, s[3], 3);
  out += text(gx + 26, 339, cfg.location, 21, { fill: c.muted, cls: 'fade', delay: 3.1 });
  return out;
});

const about = (theme) => card(1280, 90 + cfg.about.length * 58, 12, theme, false, ({ c, s, text, sq }) => {
  let out = text(36, 46, '$ git log --graph --oneline', 20, { fill: c.muted });
  const y0 = 96, gap = 58;
  out += `<path class="draw" pathLength="1" d="M52 ${y0 - 14}V${y0 + (cfg.about.length - 1) * gap}" stroke="${s[2]}" stroke-width="4" fill="none"/>`;
  cfg.about.forEach((a, i) => {
    const y = y0 + i * gap, d = i * 0.55 + 0.1;
    const hash = createHash('sha1').update(a.message).digest('hex').slice(0, 7);
    out += sq(43, y - 15, 18, s[i === 0 ? 4 : 3], d);
    out += text(82, y, hash, 21, { fill: s[theme === 'light' ? 3 : 4], cls: 'fade', delay: d });
    let x = 82 + 8 * 12.6;
    if (i === 0) {
      const head = '(HEAD -> main)';
      out += text(x, y, head, 21, { weight: 700, fill: s[4], cls: 'fade', delay: d });
      x += (head.length + 1) * 12.6;
    }
    out += text(x, y, clip(a.message, Math.floor((1244 - 170 - x) / 12.6)), 21, { cls: 'fade', delay: d });
    out += text(1244, y, a.date, 19, { fill: c.muted, anchor: 'end', cls: 'fade', delay: d });
  });
  return out;
});

const stack = (theme) => {
  const tiles = cfg.stack.slice(0, 16);
  const rows = Math.ceil(tiles.length / 8);
  return card(1280, 56 + rows * 150, 13, theme, false, ({ c, s, text }) => tiles.map((t, i) => {
    const x = 33 + (i % 8) * 153, y = 33 + Math.floor(i / 8) * 150;
    return `<g class="flip" style="animation-delay:${f(i * 0.13)}s"><rect x="${x}" y="${y}" width="140" height="138" rx="16" fill="${s[0]}" stroke="${c.border}"/>${icon(t.icon, x + 46, y + 26, 48, s[4])}${text(x + 70, y + 112, clip(t.name, 12), 18, { anchor: 'middle' })}</g>`;
  }).join(''));
};

const stats = (theme) => card(630, 440, 11, theme, data.sample, ({ c, s, text, sq }) => {
  let out = text(32, 46, 'Activity', 24, { weight: 700 });
  const list = [['Commits*', data.commits], ['PRs', data.pullRequests], ['Issues', data.issues], ['Stars', data.stars], ['Repos', data.repos]];
  const max = Math.max(1, ...list.map(([, n]) => n));
  list.forEach(([name, n], i) => {
    const x = 50 + i * 114, blocks = n ? Math.max(1, Math.round((Math.log10(n + 1) / Math.log10(max + 1)) * 10)) : 0;
    out += `<rect x="${x + 8}" y="369" width="60" height="5" rx="2" fill="${s[1]}"/>`;
    for (let b = 0; b < blocks; b++) out += `<rect x="${x + 8}" y="${344 - b * 25}" width="60" height="21" rx="5" fill="${s[Math.min(4, 1 + Math.floor(b / 2.5))]}" class="drop" style="animation-delay:${f(i * 0.25 + b * 0.1)}s"/>`;
    out += text(x + 38, 344 - blocks * 25 + 10, n, 24, { weight: 700, anchor: 'middle', cls: 'fade', delay: i * 0.25 + blocks * 0.1 + 0.3 });
    out += text(x + 38, 396, name, 17, { fill: c.muted, anchor: 'middle' });
  });
  return out + text(32, 424, '*past year', 13, { fill: c.muted });
});

const languages = (theme) => card(630, 440, 12, theme, data.sample, ({ c, s, text, sq }) => {
  let out = text(32, 46, 'Languages', 24, { weight: 700 });
  const list = percentages(data.languages);
  if (!list.length) return out + text(32, 100, 'No language data yet', 18, { fill: c.muted });
  const shade = [s[4], s[3], s[2], s[1], mix(s[4], c.muted, 0.6), c.muted];
  let n = 0;
  for (let i = 0; i < 100; i++) out += sq(32 + (i % 10) * 34, 72 + Math.floor(i / 10) * 34, 29, s[0], undefined, '');
  list.forEach((l, k) => {
    for (let i = 0; i < l.pct; i++, n++) out += sq(32 + (n % 10) * 34, 72 + Math.floor(n / 10) * 34, 29, shade[k], n * 0.03);
    out += sq(402, 90 + k * 48, 18, shade[k], undefined, '');
    out += text(430, 105 + k * 48, clip(l.name, 11), 18);
    out += text(600, 105 + k * 48, `${l.pct}%`, 17, { fill: c.muted, anchor: 'end' });
  });
  return out;
});

const nice = (iso) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const streak = (theme) => card(1280, 300, 14, theme, data.sample, ({ c, s, text, sq }) => {
  let out = text(32, 46, 'The past year', 24, { weight: 700 });
  const { longest, current } = streaks(data.days);
  const offset = new Date(data.days[0].date + 'T00:00:00Z').getUTCDay();
  const max = Math.max(1, ...data.days.map((d) => d.count));
  const step = 16.4;
  const cell = (i) => [32 + Math.floor((i + offset) / 7) * step, 92 + ((i + offset) % 7) * step];
  data.days.forEach((d, i) => {
    const [x, y] = cell(i);
    const level = d.count ? Math.min(4, Math.ceil((d.count / max) * 4)) : 0;
    out += sq(x, y, 13.4, s[level], (x - 32) / 600);
  });
  const stepDelay = Math.min(0.25, 4 / Math.max(1, longest.length));
  for (let i = longest.a; i <= longest.b; i++) {
    const [x, y] = cell(i);
    out += sq(x, y, 13.4, 'none', 2.4 + (i - longest.a) * stepDelay, 'pop', ` stroke="${c.text}" stroke-width="2.2"`);
  }
  out += text(32, 242, 'Outlined: longest streak', 15, { fill: c.muted });
  const range = (r) => (r.length ? `${nice(r.from)} - ${nice(r.to)}` : 'no active days');
  [['Contributions', data.total, `${nice(data.days[0].date)} - ${nice(data.days.at(-1).date)}`],
    ['Current streak', `${current.length} days`, range(current)],
    ['Longest streak', `${longest.length} days`, range(longest)]].forEach(([label, value, sub], i) => {
    const y = 70 + i * 74;
    out += text(930, y, label, 16, { fill: c.muted });
    out += text(930, y + 30, value, 28, { weight: 700, cls: 'fade', delay: 0.6 + i * 0.4 });
    out += text(930, y + 50, sub, 14, { fill: c.muted });
  });
  return out;
});

const projectsHeading = (theme) => card(1280, 92, 10, theme, false, ({ s, text, sq }) => {
  let out = text(36, 56, 'Projects', 28, { weight: 700 });
  for (let i = 0; i < 60; i++) out += sq(210 + i * 17.4, 39, 13, s[Math.min(4, Math.floor(i / 12))], i * 0.03);
  return out;
});

const LANG = { TypeScript: '#3178C6', JavaScript: '#F1E05A', C: '#777777', 'C++': '#F34B7D', Python: '#3572A5', PHP: '#4F5D95', HTML: '#E34C26', CSS: '#663399' };
const project = (p) => (theme) => card(630, 240, 11, theme, false, ({ c, s, text, sq }) => {
  let out = text(32, 54, clip(p.name, 31), 26 - (p.name.length > 24 ? 4 : 0), { weight: 700 });
  wrap(p.description, 47).forEach((line, i) => { out += text(32, 102 + i * 30, line, 20, { fill: c.muted, cls: 'fade', delay: 0.4 + i * 0.2 }); });
  out += sq(32, 190, 18, LANG[p.language] ?? s[3], 0.8) + text(60, 206, p.language, 18);
  let x = 598;
  [...p.tags].slice(0, 3).reverse().forEach((t, i) => {
    const w = t.length * 9.6 + 24;
    x -= w;
    out += `<g class="pop" style="animation-delay:${f(1 + i * 0.2)}s"><rect x="${f(x)}" y="182" width="${f(w)}" height="34" rx="8" fill="${s[0]}"/>${text(x + w / 2, 205, t, 16, { anchor: 'middle' })}</g>`;
    x -= 10;
  });
  return out;
});

const link = (l) => (theme) => card(300, 84, 10, theme, false, ({ s, text, sq }) => {
  const w = 34 + 14 + l.label.length * 13.2, x = (300 - w) / 2;
  let out = icon(l.icon, x, 25, 34, s[theme === 'light' ? 3 : 4]) + text(x + 48, 50, l.label, 22, { weight: 700 });
  for (let i = 0; i < 15; i++) out += sq(31 + i * 16.4, 68, 9, s[1 + (i % 3)], i * 0.08);
  return out;
});

const footer = (theme) => card(1280, 170, 11, theme, false, ({ c, s, text, sq }) => {
  let out = text(36, 48, '$ git push origin main', 22, { weight: 700 });
  for (let i = 0; i < 64; i++) {
    out += sq(36 + i * 18.9, 74, 15, s[0], undefined, '');
    out += sq(36 + i * 18.9, 74, 15, s[3], 0.5 + i * 0.06);
  }
  return out + text(36, 136, 'Everything up-to-date', 22, { fill: c.muted, cls: 'fade', delay: 4.6 });
});

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const cards = {
  header, about, stack, stats, languages, streak, projects: projectsHeading,
  ...Object.fromEntries(cfg.projects.map((p) => [`project-${slug(p.name)}`, project(p)])),
  ...Object.fromEntries(cfg.links.map((l) => [`link-${slug(l.label)}`, link(l)])),
  footer,
};
const out = new URL('cards/', dir);
await mkdir(out, { recursive: true });
for (const [name, make] of Object.entries(cards)) {
  for (const theme of ['light', 'dark']) await writeFile(new URL(`${name}-${theme}.svg`, out), await make(theme));
}

// ---------- README ----------
const pic = (name, width, alt) =>
  `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg"><img src="profile/cards/${name}-light.svg" width="${width}" alt="${esc(alt)}"></picture>`;
const linked = (url, html) => `<a href="${esc(url)}">${html}</a>`;
const st = streaks(data.days);
const note = data.sample ? ' (sample data)' : '';
const readme = [
  pic('header', '100%', `${cfg.name}. ${cfg.role}. ${cfg.location}.`),
  pic('about', '100%', 'About: ' + cfg.about.map((a) => `${a.message} (${a.date})`).join('; ')),
  pic('stack', '100%', 'Stack: ' + cfg.stack.map((s) => s.name).join(', ')),
  pic('stats', '49%', `Commits in the past year ${data.commits}, pull requests ${data.pullRequests}, issues ${data.issues}, stars ${data.stars}, repos ${data.repos}${note}`) + '\n' +
    pic('languages', '49%', 'Languages: ' + percentages(data.languages).map((l) => `${l.name} ${l.pct}%`).join(', ') + note),
  pic('streak', '100%', `${data.total} contributions in the past year, current streak ${st.current.length} days, longest ${st.longest.length} days${note}`),
  pic('projects', '100%', 'Projects'),
  cfg.projects.map((p) => linked(p.url, pic(`project-${slug(p.name)}`, '49%', `${p.name}: ${p.description} ${p.language}. ${p.tags.join(', ')}.`))).join('\n'),
  cfg.links.map((l) => linked(l.url, pic(`link-${slug(l.label)}`, '23%', l.label))).join('\n'),
  pic('footer', '100%', 'git push origin main. Everything up-to-date.'),
];
await writeFile(new URL('../README.md', dir), readme.map((r) => `<p align="center">\n${r}\n</p>`).join('\n\n') + '\n');
console.log(`Wrote ${Object.keys(cards).length * 2} cards and README.md${data.sample ? ' (sample data)' : ''}.`);

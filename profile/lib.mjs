// Pure helpers, kept apart so check.mjs can test them.
export const DAY = 864e5;

export function streaks(days) {
  let best = [0, -1], start = 0;
  days.forEach((d, i) => {
    if (!d.count) start = i + 1;
    else if (i - start > best[1] - best[0]) best = [start, i];
  });
  // Today with no commits yet does not break the current streak.
  let end = days.length - 1;
  if (end >= 0 && !days[end].count) end--;
  let from = end;
  while (from >= 0 && days[from].count) from--;
  const make = (a, b) => (b >= a ? { length: b - a + 1, from: days[a].date, to: days[b].date, a, b } : { length: 0, a: 0, b: -1 });
  return { longest: make(...best), current: make(from + 1, end) };
}

// Whole percentages that always add up to 100 (largest remainder).
export function percentages(sizes, top = 6) {
  const all = Object.entries(sizes).sort((a, b) => b[1] - a[1]);
  const list = all.slice(0, all.length > top ? top - 1 : top);
  const rest = all.slice(list.length).reduce((n, [, s]) => n + s, 0);
  if (rest) list.push(['Other', rest]);
  const total = list.reduce((n, [, s]) => n + s, 0);
  if (!total) return [];
  const out = list.map(([name, s]) => ({ name, pct: Math.floor((s / total) * 100), r: ((s / total) * 100) % 1 }));
  let left = 100 - out.reduce((n, o) => n + o.pct, 0);
  for (const o of [...out].sort((a, b) => b.r - a.r)) if (left-- > 0) o.pct++;
  return out;
}

export function sample() {
  let seed = 7;
  const rand = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const start = Date.UTC(2025, 11, 21);
  const days = Array.from({ length: 367 }, (_, i) => ({
    date: new Date(start + i * DAY).toISOString().slice(0, 10),
    count: rand() < 0.45 ? 0 : Math.ceil(rand() * 9),
  }));
  return {
    sample: true, commits: 320, pullRequests: 14, issues: 6, stars: 4, repos: 14, followers: 4,
    languages: { JavaScript: 50, TypeScript: 28, C: 10, Python: 8, CSS: 4 },
    total: days.reduce((n, d) => n + d.count, 0), days,
  };
}

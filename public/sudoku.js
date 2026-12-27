// Shared by the browser (puzzle generation) and the Worker (solving/validation).
export const CLUES = { easy: 40, medium: 33, hard: 28, expert: 24 };
const shuffle = (a, rnd = Math.random) => { for (let i = a.length - 1; i > 0; i--) { const j = rnd() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const bx = i => (i / 27 | 0) * 3 + (i % 9 / 3 | 0);

// Deterministic PRNG for daily seeded puzzles (same board worldwide for any YYYY-MM-DD)
export function seededRandom(seedStr) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Counts solutions up to `limit`. When it stops at `limit`, g holds that solution.
export function solve(g, limit, rnd, rng = Math.random) {
  const R = Array(9).fill(0), C = Array(9).fill(0), B = Array(9).fill(0);
  g.forEach((v, i) => { if (v) { const b = 1 << v; R[i / 9 | 0] |= b; C[i % 9] |= b; B[bx(i)] |= b; } });
  let n = 0;
  (function rec() {
    let bi = -1, bm = 0, bc = 10;
    for (let i = 0; i < 81; i++) if (!g[i]) {
      const m = ~(R[i / 9 | 0] | C[i % 9] | B[bx(i)]) & 0x3fe;
      let c = 0; for (let x = m; x; x &= x - 1) c++;
      if (c < bc) { bc = c; bi = i; bm = m; if (c < 2) break; }
    }
    if (bi < 0) { n++; return n >= limit; }
    const vs = []; for (let v = 1; v < 10; v++) if (bm >> v & 1) vs.push(v);
    if (rnd) shuffle(vs, rng);
    const r = bi / 9 | 0, c = bi % 9, x = bx(bi);
    for (const v of vs) {
      const b = 1 << v; g[bi] = v; R[r] |= b; C[c] |= b; B[x] |= b;
      if (rec()) return true;
      g[bi] = 0; R[r] &= ~b; C[c] &= ~b; B[x] &= ~b;
    }
    return false;
  })();
  return n;
}

export function generate(diff, rng = Math.random) {
  const target = CLUES[diff] || CLUES.easy;
  let best = null;
  // Randomized greedy removal can get stuck above the requested clue count.
  // Retry with a new solution/order so the label always matches the puzzle.
  for (let attempt = 0; attempt < 12; attempt++) {
    const sol = Array(81).fill(0);
    shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9], rng).forEach((v, i) => sol[i] = v);
    solve(sol, 1, true, rng);
    const p = sol.slice(); let clues = 81;
    for (const i of shuffle([...Array(81).keys()], rng)) {
      if (clues <= target) break;
      const value = p[i];
      p[i] = 0;
      if (solve(p.slice(), 2) === 1) clues--; else p[i] = value;
    }
    if (!best || clues < best.clues) best = { puzzle: p, solution: sol, clues };
    if (clues === target) return { puzzle: p, solution: sol };
  }
  return best;
}

export function dailyNumber(dayStr) {
  const epoch = Date.UTC(2026, 0, 1);
  const [y, m, d] = dayStr.split('-').map(Number);
  return Math.max(1, Math.floor((Date.UTC(y, m - 1, d) - epoch) / 864e5) + 1);
}

export function generateDaily(dayStr) {
  const num = dailyNumber(dayStr);
  const diffs = ['easy', 'medium', 'medium', 'hard', 'medium', 'hard', 'expert'];
  const diff = diffs[num % diffs.length];
  const { puzzle, solution } = generate(diff, seededRandom('st-daily:' + dayStr));
  return { day: dayStr, number: num, diff, puzzle, solution };
}

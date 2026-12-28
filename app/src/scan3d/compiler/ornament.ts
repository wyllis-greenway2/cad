// The carving on the blocks of a border, taken from the photo (`dec_scan_rebuild`): the depth model sees flat blocks where the photo shows
// cut petals. Copies are not averaged (that turns thin cuts to mud): the clearest, most complete quarter found on any of them is taken,
// where it is unlike the rest another copy's piece fills in, and it is mirrored into one whole. Only for a unit that is its own mirror
// image both ways. Bright is taken as raised and dark as cut, which holds for carving lit from the front. Pure: numbers in, numbers out.

/** A side of a band: its length in the panel's points, and the photo's grey at `u` points along and `v` points in from its outer edge. */
export interface OrnamentSide { length: number; grey(u: number, v: number): number }
/** One unit's carving as it may be, the likeliest first: each `size` by `size`, -1 cut to 1 raised, `scale` of its points to one of the
 *  panel's. The person chooses among them. */
export interface Ornament { choices: Float32Array[]; size: number; scale: number }

const K = 3, TRY = 6;
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

function blur(v: Float32Array, w: number, h: number, r: number): Float32Array {
  const sum = new Float64Array((w + 1) * (h + 1)), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += v[y * w + x]!; sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1]! + row; } }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1), y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    out[y * w + x] = (sum[y1 * (w + 1) + x1]! - sum[y0 * (w + 1) + x1]! - sum[y1 * (w + 1) + x0]! + sum[y0 * (w + 1) + x0]!) / ((x1 - x0) * (y1 - y0));
  }
  return out;
}

/** How alike two squares of side `n` are, -1 to 1, the second read through `at`. */
function alike(n: number, a: (x: number, y: number) => number, b: (x: number, y: number) => number, step: number): number {
  let sa = 0, sb = 0, ab = 0, aa = 0, bb = 0, count = 0;
  for (let y = 0; y < n; y += step) for (let x = 0; x < n; x += step) { const p = a(x, y), q = b(x, y); sa += p; sb += q; ab += p * q; aa += p * p; bb += q * q; count++; }
  return (ab - (sa * sb) / count) / (Math.sqrt((aa - (sa * sa) / count) * (bb - (sb * sb) / count)) || 1);
}

/** The carving of a border whose units are about `period` points long and `deep` points across. Null when a unit is not its own mirror image. */
export function ornamentOf(sides: OrnamentSide[], period: number, deep: number): Ornament | null {
  const step = period * K, half = Math.round(0.41 * step), margin = 4 * K, reach = 5 * K;
  const copies: { sym: number; q: Float32Array[] }[] = [];
  for (const side of sides) {
    const w = Math.round(side.length * K), h = Math.round(deep * K) + 2 * margin;
    if (w < 2 * step || h < 2 * half) continue;
    const g = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) g[y * w + x] = side.grey(x / K, (y - margin) / K);
    // the light evened out: what stands out from the few points round it, at one strength everywhere
    const broad = blur(g, w, h, 8 * K), part = g.map((v, i) => v - broad[i]!), power = blur(part.map((v) => v * v), w, h, 12 * K);
    const fine = blur(part.map((v, i) => v / (Math.sqrt(power[i]!) + 6)), w, h, 1);
    // where the cuts between the units fall: the columns that are darkest, one step apart
    const column = new Float32Array(w);
    for (let x = 0; x < w; x++) for (let y = h >> 2; y < h - (h >> 2); y++) column[x] = column[x]! + g[y * w + x]!;
    let start = { sum: Infinity, at: 0 };
    for (let o = 0; o < step; o++) {
      let sum = 0, n = 0;
      for (let x = o; x < w; x += step) { sum += column[Math.round(x)] ?? column[w - 1]!; n++; }
      if (sum / n < start.sum) start = { sum: sum / n, at: o };
    }
    for (let k = -1; ; k++) {
      const middle = Math.round(start.at + (k + 0.5) * step);
      if (middle + half >= w) break;
      if (middle - half < 0) continue;
      // the unit's own centre: where it is most its own mirror image both ways
      let best = { sym: -9, x: middle, y: h >> 1 };
      for (let y = (h >> 1) - reach - K; y <= (h >> 1) + reach + K; y += 2) for (let x = middle - reach; x <= middle + reach; x += 2) {
        if (x - half < 0 || x + half > w || y - half < 0 || y + half > h) continue;
        const at = (i: number, j: number): number => fine[(y - half + j) * w + x - half + i]!;
        const sym = alike(2 * half, at, (i, j) => at(2 * half - 1 - i, j), 3) + alike(2 * half, at, (i, j) => at(i, 2 * half - 1 - j), 3);
        if (sym > best.sym) best = { sym, x, y };
      }
      if (best.sym < -8) continue;
      // its four quarters, each turned to lie as the top left one
      const q = [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([fx, fy]) => {
        const out = new Float32Array(half * half);
        for (let j = 0; j < half; j++) for (let i = 0; i < half; i++) out[j * half + i] = fine[(fy! > 0 ? best.y - half + j : best.y + half - 1 - j) * w + (fx! > 0 ? best.x - half + i : best.x + half - 1 - i)]!;
        return out;
      });
      copies.push({ sym: best.sym / 2, q });
    }
  }
  if (copies.length < 4) return null;
  const top = copies.map((c) => c.sym).sort((a, b) => b - a).slice(0, 6);
  if (top.reduce((a, v) => a + v, 0) / top.length < 0.25) return null;
  let quarters = copies.flatMap((c) => c.q);
  const read = (a: Float32Array, dx: number, dy: number) => (x: number, y: number): number => a[clamp(y - dy, 0, half - 1) * half + clamp(x - dx, 0, half - 1)]!;
  const middleOf = (list: Float32Array[]): Float32Array => {
    const out = new Float32Array(half * half), here = new Float64Array(list.length);
    for (let i = 0; i < out.length; i++) { for (let k = 0; k < list.length; k++) here[k] = list[k]![i]!; here.sort(); out[i] = here[list.length >> 1]!; }
    return out;
  };
  // every quarter lined up with what they have in common, twice over
  let common = middleOf(quarters), ranked: { q: Float32Array; score: number }[] = [];
  for (let pass = 0; pass < 2; pass++) {
    ranked = quarters.map((q) => {
      let best = { score: -2, dx: 0, dy: 0 };
      for (let dy = -TRY; dy <= TRY; dy += 2) for (let dx = -TRY; dx <= TRY; dx += 2) {
        const score = alike(half, read(q, dx, dy), read(common, 0, 0), 3);
        if (score > best.score) best = { score, dx, dy };
      }
      const moved = new Float32Array(half * half), at = read(q, best.dx, best.dy);
      for (let y = 0; y < half; y++) for (let x = 0; x < half; x++) moved[y * half + x] = at(x, y);
      return { q: moved, score: best.score };
    }).sort((a, b) => b.score - a.score);
    common = middleOf(ranked.slice(0, 24).map((r) => r.q));
    quarters = ranked.map((r) => r.q);
  }
  // the clearest that is like the rest, judged at the size of a petal: by the finest detail the noisiest would win, by likeness alone the dullest
  const bold = (q: Float32Array): number => {
    const soft = blur(q, half, half, 3), usual = blur(common, half, half, 3);
    const mean = soft.reduce((a, v) => a + v, 0) / soft.length, contrast = Math.sqrt(soft.reduce((a, v) => a + (v - mean) ** 2, 0) / soft.length);
    // (a flower on a square block is mostly the same across its diagonal too; a quarter taken off its centre is not)
    const across = alike(half, read(soft, 0, 0), (x, y) => soft[x * half + y]!, 2);
    // (and one full of scratches and grain is a worse guess at the carving than a calm one)
    const grain = Math.sqrt(q.reduce((a, v, i) => a + (v - soft[i]!) ** 2, 0) / q.length);
    return (Math.max(0, alike(half, read(soft, 0, 0), read(usual, 0, 0), 2)) * contrast * (1 + Math.max(0, across))) / (0.35 + grain / (contrast || 1));
  };
  const best = ranked.slice(0, 40).map((r) => ({ ...r, worth: bold(r.q) })).sort((a, b) => b.worth - a.worth).slice(0, 6);
  // the likeliest choices, each unlike those before it
  const choices: Float32Array[] = [], taken: Float32Array[] = [];
  for (const pick of best) {
    if (choices.length >= 6 || taken.some((t) => alike(half, read(t, 0, 0), read(pick.q, 0, 0), 2) > 0.8)) continue;
    taken.push(pick.q);
    choices.push(whole(mended(pick.q, ranked.slice(0, 12).map((r) => r.q), common, half), half));
  }
  return { choices, size: 2 * half, scale: K };
}

/** Piece by piece the quarter stays as it is, unless another copy's piece is clearly more like what the copies have in common (a worn or
 *  broken spot). */
function mended(quarter: Float32Array, others: Float32Array[], common: Float32Array, half: number): Float32Array {
  const cells = 4, size = half / cells, m = Math.ceil(size);
  const chosen = Array.from({ length: cells * cells }, (_, n) => {
    const x0 = Math.floor((n % cells) * size), y0 = Math.floor(((n / cells) | 0) * size);
    const piece = (q: Float32Array) => (x: number, y: number): number => q[clamp(y0 + y, 0, half - 1) * half + clamp(x0 + x, 0, half - 1)]!;
    const fit = (q: Float32Array): number => alike(m, piece(q), piece(common), 1);
    let pick = { q: quarter, fit: fit(quarter) + 0.3 };
    for (const other of others) { const f = fit(other); if (f > pick.fit) pick = { q: other, fit: f }; }
    return pick.q;
  });
  const out = new Float32Array(half * half);
  for (let y = 0; y < half; y++) for (let x = 0; x < half; x++) {
    // (mixed across the pieces' edges, so that no join shows)
    const a = clamp(x / size - 0.5, 0, cells - 1), b = clamp(y / size - 0.5, 0, cells - 1), i = Math.min(cells - 2, a | 0), j = Math.min(cells - 2, b | 0), fa = clamp(a - i, 0, 1), fb = clamp(b - j, 0, 1), k = y * half + x;
    const of = (ci: number, cj: number): number => chosen[cj * cells + ci]![k]!;
    out[k] = (of(i, j) * (1 - fa) + of(i + 1, j) * fa) * (1 - fb) + (of(i, j + 1) * (1 - fa) + of(i + 1, j + 1) * fa) * fb;
  }
  return out;
}

/** The quarter mirrored into the whole unit, the faint wash gone: cuts and petals at full strength. */
function whole(quarter: Float32Array, half: number): Float32Array {
  const n = 2 * half, out = new Float32Array(n * n), calm = blur(quarter, half, half, 1);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) out[y * n + x] = Math.tanh(1.3 * calm[Math.min(y, n - 1 - y) * half + Math.min(x, n - 1 - x)]!);
  return out;
}

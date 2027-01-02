// The level lines of the front and side pictures, set by what the two show (`dec_scan_views`). Pure: pixels in, lines out.
// The two views show different outlines and surfaces, but a ledge, a band or a step stands at one height in both. Each picture's object is
// read row by row (how much of the row lies on a level edge, on an upright one, how fast the width changes), the rows of the two are
// matched in order (dynamic time warping), and five lines are put where their stretch follows that match best.

import type { Lines } from "./setup.ts";

/** A picture's object, cut to its box: its pixels (RGBA) and which of them are object. */
export interface Seen { rgba: Uint8ClampedArray; mask: Uint8Array; w: number; h: number }

// rows a picture is read at, rows matched, the farthest two matched rows stand apart (share of the height), and what standing apart costs
const ROWS = 480, N = 240, BAND = 0.12, STIFF = 40;
// lines put, the steepest and flattest stretch between two, the fewest rows between two, and the most one row's miss counts
const LINES = 5, STEEP = 1.65, FLAT = 0.6, NEAR = 20, MISS = 0.0025;

/** An array resampled from `n` to `m`, each new cell the mean of what it covers. */
function area(from: ArrayLike<number>, n: number, m: number): Float64Array {
  const out = new Float64Array(m), k = n / m;
  for (let i = 0; i < m; i++) {
    const a = i * k, b = (i + 1) * k;
    for (let s = Math.floor(a); s < b && s < n; s++) out[i]! += from[s]! * (Math.min(b, s + 1) - Math.max(a, s));
    out[i]! /= k;
  }
  return out;
}

/** The mean over `size` cells round each, the ends mirrored. */
function boxed(a: Float64Array, size: number): Float64Array {
  const r = size >> 1, n = a.length, at = (i: number): number => a[i < 0 ? -i : i >= n ? 2 * n - 2 - i : i]!;
  return Float64Array.from(a, (_, i) => { let s = 0; for (let k = -r; k <= r; k++) s += at(i + k); return s / size; });
}

/** What each of the `N` rows of a picture's object shows, three numbers a row, each against its surroundings. */
function profile({ rgba, mask, w, h }: Seen): Float64Array[] {
  const wide = Math.max(8, Math.round((w * ROWS) / h));
  const across = new Float64Array(wide * h), grey = new Float64Array(wide * ROWS), inside = new Uint8Array(wide * ROWS);
  for (let y = 0; y < h; y++) across.set(area(Array.from({ length: w }, (_, x) => { const p = 4 * (y * w + x); return 0.299 * rgba[p]! + 0.587 * rgba[p + 1]! + 0.114 * rgba[p + 2]!; }), w, wide), y * wide);
  for (let x = 0; x < wide; x++) area(Array.from({ length: h }, (_, y) => across[y * wide + x]!), h, ROWS).forEach((v, y) => { grey[y * wide + x] = v; });
  const object = (x: number, y: number): number => mask[Math.floor((y * h) / ROWS) * w + Math.floor((x * w) / wide)]!;
  // (two pixels inside the outline: the outline itself is an edge of every kind)
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < wide; x++) {
    let all = 1;
    for (let dy = -2; all && dy <= 2; dy++) for (let dx = -2; all && dx <= 2; dx++) all = object(Math.min(wide - 1, Math.max(0, x + dx)), Math.min(ROWS - 1, Math.max(0, y + dy)));
    inside[y * wide + x] = all;
  }
  const at = (x: number, y: number): number => grey[(y < 0 ? 1 : y >= ROWS ? ROWS - 2 : y) * wide + (x < 0 ? 1 : x >= wide ? wide - 2 : x)]!;
  const gx = new Float64Array(wide * ROWS), gy = new Float64Array(wide * ROWS), strong: number[] = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < wide; x++) {
    const p = y * wide + x;
    gx[p] = at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1);
    gy[p] = at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1);
    if (inside[p]) strong.push(Math.hypot(gx[p]!, gy[p]!));
  }
  strong.sort((a, b) => a - b);
  const least = strong[Math.floor(strong.length * 0.6)] ?? 0;
  const level = new Float64Array(ROWS), upright = new Float64Array(ROWS), widths = new Float64Array(ROWS);
  for (let y = 0; y < ROWS; y++) {
    let n = 0;
    for (let x = 0; x < wide; x++) {
      widths[y]! += object(x, y) / wide;
      const p = y * wide + x;
      if (!inside[p]) continue;
      n++;
      const ax = Math.abs(gx[p]!), ay = Math.abs(gy[p]!);
      if (ay > least && ay > 2 * ax) level[y]!++;
      if (ax > least && ax > 2 * ay) upright[y]!++;
    }
    level[y]! /= Math.max(1, n); upright[y]! /= Math.max(1, n);
  }
  const kernel = [1, 4, 6, 4, 1], mirrored = (i: number): number => widths[i < 0 ? -i : i >= ROWS ? 2 * ROWS - 2 - i : i]!;
  const soft = Float64Array.from(widths, (_, y) => kernel.reduce((s, k, i) => s + (k / 16) * mirrored(y + i - 2), 0));
  const step = Float64Array.from(soft, (_, y) => {
    const a = Math.max(0, y - 1), b = Math.min(ROWS - 1, y + 1);
    return Math.min(3, (Math.abs(soft[b]! - soft[a]!) / (b - a)) * ROWS);
  });
  return ([[level, 1], [upright, 0.4], [step, 0.6]] as const).map(([values, weight]) => {
    const v = area(values, ROWS, N), base = boxed(v, 41), spread = boxed(v.map((x, i) => (x - base[i]!) ** 2), 61);
    const mean = v.reduce((s, x) => s + x, 0) / N, whole = Math.sqrt(v.reduce((s, x) => s + (x - mean) ** 2, 0) / N);
    return v.map((x, i) => weight * Math.min(3, Math.max(-3, (x - base[i]!) / (Math.sqrt(Math.max(0, spread[i]!)) + 0.25 * whole + 1e-6))));
  });
}

/** For each row of the first picture, the row of the second that goes with it: in order, never far off, stretched at most twofold. */
function matched(a: Float64Array[], b: Float64Array[]): Float64Array {
  const band = Math.floor(BAND * N), cost = new Float64Array(N * N), total = new Float64Array(N * N).fill(Infinity), came = new Int32Array(N * N).fill(-1);
  const from = (i: number): number => Math.max(0, i - band), to = (i: number): number => Math.min(N - 1, i + band);
  for (let i = 0; i < N; i++) for (let j = from(i); j <= to(i); j++) {
    let apart = 0, both = 0;
    for (let c = 0; c < a.length; c++) { const p = a[c]![i]!, q = b[c]![j]!; apart += (p - q) ** 2; both += Math.max(0, p) * Math.max(0, q); }
    cost[i * N + j] = 0.15 * apart - both + STIFF * 8 * ((i - j) / N) ** 2;
  }
  for (let i = 0; i < N; i++) for (let j = from(i); j <= to(i); j++) {
    const p = i * N + j;
    if ((i < 2 || j < 2) && Math.abs(i - j) <= band >> 1 && Math.min(i, j) < 2) total[p] = cost[p]!;
    for (const [di, dj, extra] of [[1, 1, 0], [2, 1, 0.6], [1, 2, 0.6]] as const) {
      if (i < di || j < dj) continue;
      const q = (i - di) * N + j - dj, v = total[q]! + (cost[p]! * (di + dj)) / 2 + extra;
      if (v < total[p]!) { total[p] = v; came[p] = q; }
    }
  }
  let end = -1;
  for (let j = N - (band >> 1); j < N; j++) if (end < 0 || total[(N - 1) * N + j]! < total[end]!) end = (N - 1) * N + j;
  for (let i = N - (band >> 1); i < N; i++) if (total[i * N + N - 1]! < total[end]!) end = i * N + N - 1;
  const rows: number[] = [], partners: number[] = [];
  for (let p = end; p >= 0; p = came[p]!) { rows.push(Math.floor(p / N)); partners.push(p % N); }
  rows.reverse(); partners.reverse();
  let k = 0;
  return Float64Array.from({ length: N }, (_, i) => {
    while (k < rows.length - 1 && rows[k + 1]! <= i) k++;
    const next = Math.min(rows.length - 1, k + 1), span = rows[next]! - rows[k]!;
    return span > 0 && i > rows[k]! ? partners[k]! + ((partners[next]! - partners[k]!) * (i - rows[k]!)) / span : partners[k]!;
  });
}

/** The lines that set the side picture level with the front: how far down each of the two the same feature stands. */
export function autoLines(front: Seen, side: Seen): Lines {
  const a = profile(front), b = profile(side), partner = matched(a, b);
  const share = (i: number): number => (i + 0.5) / N, goes = Float64Array.from(partner, (j) => share(j));
  // (a row counts for more where something stands out in both pictures)
  const weight = Float64Array.from(partner, (j, i) => 0.1 + Math.min(Math.max(0, a[0]![i]! + a[2]![i]!), Math.max(0, b[0]![Math.round(j)]! + b[2]![Math.round(j)]!)) ** 2);
  const places: number[] = [];
  for (let i = Math.floor(0.05 * N); i < Math.floor(0.975 * N); i += 3) places.push(i);
  const n = places.length, slope = (p: number, q: number): number => (goes[places[q]!]! - goes[places[p]!]!) / (share(places[q]!) - share(places[p]!));
  /** how far a straight stretch through a line's place misses the match, over rows `lo` to `hi` */
  const miss = (through: number, steep: number, lo: number, hi: number): number => {
    let sum = 0;
    for (let i = lo; i < hi; i++) sum += weight[i]! * Math.min(MISS, (goes[places[through]!]! + steep * (share(i) - share(places[through]!)) - goes[i]!) ** 2);
    return sum;
  };
  // (past the outer lines, as `linedUp` runs them on)
  const outer = (s: number): number => Math.min(1.4, Math.max(0.7, s));
  const piece = new Float64Array(n * n).fill(Infinity);
  for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
    if (places[q]! - places[p]! < NEAR) continue;
    const s = slope(p, q);
    if (s >= FLAT && s <= STEEP) piece[p * n + q] = miss(p, s, places[p]!, places[q]!);
  }
  // the best stretch ending on each pair of lines, one line more at a time
  let best = piece.map((e, k) => (e < Infinity ? e + miss(Math.floor(k / n), outer(slope(Math.floor(k / n), k % n)), 0, places[Math.floor(k / n)]!) : Infinity));
  const before: Int32Array[] = [];
  for (let count = 2; count < LINES; count++) {
    const next = new Float64Array(n * n).fill(Infinity), back = new Int32Array(n * n);
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
      const so = best[p * n + q]!;
      if (so === Infinity) continue;
      for (let r = q + 1; r < n; r++) {
        const v = so + piece[q * n + r]!;
        if (v < next[q * n + r]!) { next[q * n + r] = v; back[q * n + r] = p; }
      }
    }
    best = next; before.push(back);
  }
  let end = -1, least = Infinity;
  best.forEach((so, k) => {
    if (so === Infinity) return;
    const p = Math.floor(k / n), q = k % n, v = so + miss(q, outer(slope(p, q)), places[q]!, N);
    if (v < least) { least = v; end = k; }
  });
  if (end < 0) return [[0.2, 0.2], [0.5, 0.5], [0.8, 0.8]];
  let p = Math.floor(end / n), q = end % n;
  const chosen = [q, p];
  for (let c = before.length - 1; c >= 0; c--) { const o = before[c]![p * n + q]!; chosen.push(o); q = p; p = o; }
  return chosen.reverse().map((c): [number, number] => [share(places[c]!), goes[places[c]!]!]);
}

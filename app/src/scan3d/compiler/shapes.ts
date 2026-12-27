// The depth model's answer taken as measurements, and the panel rebuilt from them (`dec_scan_rebuild`): straight frames with one
// cross-section, round rims about their own centres, a border's shape worked out from all its copies and set out evenly, and a mirror only
// where the two sides already agree. Nothing here knows what a flower is. Pure: numbers in, numbers out.
import type { Depth, Pixels, Found } from "./relief.ts";

/** A rectangle inside the panel's edge: how far in each side of it stands (top, right, bottom, left), as shares of the height (top, bottom) or the width. */
export type Rail = [number, number, number, number];
export type Zone =
  /** `counts`: how many times a border repeats along its top and its right side */
  | { kind: "frame" | "border"; outer: number; inner: number; counts?: [number, number] }
  /** centre as shares of the width and height, the two radii as shares of the width */
  | { kind: "rim"; cx: number; cy: number; r0: number; r1: number }
  | { kind: "mirror"; axis: "across" | "down" };
export interface Shapes { rails: Rail[]; zones: { zone: Zone; on: boolean }[] }
/** A panel to work on: its depth (0 to 1, its lean taken off) and the photo's small marks, on square points. */
export interface Plate { w: number; h: number; z: Float32Array; marks: Float32Array }

type Grid = { v: Float32Array; w: number; h: number };
const at = ({ v, w, h }: Grid, x: number, y: number): number => {
  const cx = Math.max(0, Math.min(w - 1.001, x)), cy = Math.max(0, Math.min(h - 1.001, y)), x0 = cx | 0, y0 = cy | 0, fx = cx - x0, fy = cy - y0, i = y0 * w + x0;
  return (v[i]! * (1 - fx) + v[i + 1]! * fx) * (1 - fy) + (v[i + w]! * (1 - fx) + v[i + w + 1]! * fx) * fy;
};
const clamp = (v: number, lo = 0, hi = 1): number => Math.max(lo, Math.min(hi, v));
const median = (a: number[] | Float32Array | Float64Array): number => { const s = Float64Array.from(a).sort(); return s.length ? (s[(s.length - 1) >> 1]! + s[s.length >> 1]!) / 2 : 0; };

/** The mean of each point's square of `r` each way, by running sums. */
function blur(v: Float32Array, w: number, h: number, r: number): Float32Array {
  const sum = new Float64Array((w + 1) * (h + 1)), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += v[y * w + x]!; sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1]! + row; } }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1), y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    out[y * w + x] = (sum[y1 * (w + 1) + x1]! - sum[y0 * (w + 1) + x1]! - sum[y1 * (w + 1) + x0]! + sum[y0 * (w + 1) + x0]!) / ((x1 - x0) * (y1 - y0));
  }
  return out;
}

/** The panel on square points, `long` on its longer side. */
export function plateOf(picture: Pixels, { box: [bx, by, bw, bh] }: Found, depth: Depth, long = 720): Plate {
  const k = long / Math.max(bw, bh), w = Math.max(32, Math.round(bw * k)), h = Math.max(32, Math.round(bh * k));
  const z = new Float32Array(w * h), grey = new Float32Array(w * h), d: Grid = { v: depth.data, w: depth.w, h: depth.h };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    z[y * w + x] = at(d, x / (w - 1) * (depth.w - 1), y / (h - 1) * (depth.h - 1));
    const p = 4 * ((by + Math.round(y / (h - 1) * (bh - 1))) * picture.w + bx + Math.round(x / (w - 1) * (bw - 1)));
    grey[y * w + x] = 0.299 * picture.data[p]! + 0.587 * picture.data[p + 1]! + 0.114 * picture.data[p + 2]!;
  }
  // the lean taken off (the plane of least squares), then 0 to 1 but for the very highest and lowest points
  let n = 0, sz = 0, xx = 0, yy = 0, xz = 0, yz = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = x - (w - 1) / 2, v = y - (h - 1) / 2, q = z[y * w + x]!; n++; sz += q; xx += u * u; yy += v * v; xz += u * q; yz += v * q; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) z[y * w + x] = z[y * w + x]! - (xz / xx) * (x - (w - 1) / 2) - (yz / yy) * (y - (h - 1) / 2) - sz / n;
  const sorted = Float32Array.from(z).sort(), lo = sorted[(sorted.length * 0.005) | 0]!, span = sorted[(sorted.length * 0.995) | 0]! - lo || 1;
  for (let i = 0; i < z.length; i++) z[i] = (z[i]! - lo) / span;
  const soft = blur(grey, w, h, 3), fine = blur(grey, w, h, 1);
  return { w, h, z, marks: fine.map((v, i) => v - soft[i]!) };
}

// ---- the sides of a band ----

interface Side { length: number; depth: number; /** the panel's point at `u` along the side and the share `v` of the way in */ point(u: number, v: number): [number, number] }
/** The four sides of the band between two rails, without its corner squares, each running clockwise with `v` going inwards. */
function sidesOf({ w, h }: Plate, a: Rail, b: Rail): Side[] {
  const [t, r, bt, l] = [a[0] * h, a[1] * w, a[2] * h, a[3] * w], [T, R, B, L] = [b[0] * h, b[1] * w, b[2] * h, b[3] * w];
  return [
    { length: w - R - L, depth: T - t, point: (u, v) => [L + u, t + v * (T - t)] },
    { length: h - B - T, depth: R - r, point: (u, v) => [w - 1 - r - v * (R - r), T + u] },
    { length: w - R - L, depth: B - bt, point: (u, v) => [w - 1 - R - u, h - 1 - bt - v * (B - bt)] },
    { length: h - B - T, depth: L - l, point: (u, v) => [l + v * (L - l), h - 1 - B - u] },
  ];
}
/** For a point of the band: its side, how far along it and how far in; or the corner square it is in. */
function placeIn({ w, h }: Plate, a: Rail, b: Rail, x: number, y: number): { side: number; u: number; v: number; corner: [number, number] | null } | null {
  const [t, r, bt, l] = [a[0] * h, a[1] * w, a[2] * h, a[3] * w], [T, R, B, L] = [b[0] * h, b[1] * w, b[2] * h, b[3] * w];
  const X = w - 1 - x, Y = h - 1 - y;
  if (x < l || y < t || X < r || Y < bt) return null; // outside the outer rail
  if (x >= L && X >= R && y >= T && Y >= B) return null; // inside the inner one
  const share = [(y - t) / Math.max(1, T - t), (X - r) / Math.max(1, R - r), (Y - bt) / Math.max(1, B - bt), (x - l) / Math.max(1, L - l)];
  let side = 0;
  for (let i = 1; i < 4; i++) if (share[i]! < share[side]!) side = i;
  const u = side === 0 ? x - L : side === 1 ? y - T : side === 2 ? X - R : Y - B;
  const across = x < L ? share[3]! : X < R ? share[1]! : -1, down = y < T ? share[0]! : Y < B ? share[2]! : -1;
  return { side, u, v: clamp(share[side]!), corner: across >= 0 && down >= 0 ? [clamp(across), clamp(down)] : null };
}

/** A side laid flat: `rows` deep and a column for each point along it. */
function strip(g: Grid, s: Side, rows: number): Grid {
  const n = Math.max(8, Math.round(s.length)), v = new Float32Array(n * rows);
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const [x, y] = s.point(i, (j + 0.5) / rows); v[j * n + i] = at(g, x, y); }
  return { v, w: n, h: rows };
}

// ---- a border: what repeats along it ----

const CW = 64, CH = 48;
const like = (a: Float32Array, b: Float32Array): number => {
  let ma = 0, mb = 0;
  for (let i = 0; i < a.length; i++) { ma += a[i]!; mb += b[i]!; }
  ma /= a.length; mb /= b.length;
  let ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < a.length; i++) { const p = a[i]! - ma, q = b[i]! - mb; ab += p * q; aa += p * p; bb += q * q; }
  return ab / (Math.sqrt(aa * bb) || 1);
};

/** What one side shows of a repeat: the spacing at which it looks most like itself moved along, and its mean height along the way.
 *  Null when nothing repeats along it. */
function repeating(s: Grid, width: number): { period: number; line: Grid } | null {
  // what each row has all along (the rails of the band) is taken off, so that only what changes along the side is compared
  const flat = new Float32Array(s.v.length);
  for (let j = 0; j < s.h; j++) { let m = 0; for (let i = 0; i < s.w; i++) m += s.v[j * s.w + i]!; m /= s.w; for (let i = 0; i < s.w; i++) flat[j * s.w + i] = s.v[j * s.w + i]! - m; }
  const from = Math.max(8, Math.round(width * 0.6)), to = Math.min(Math.round(width * 2.6), Math.floor(s.w / 3)), scores: number[] = [];
  for (let d = from; d <= to; d++) {
    let ab = 0, aa = 0, bb = 0;
    for (let j = 0; j < s.h; j++) for (let i = 0; i + d < s.w; i++) { const p = flat[j * s.w + i]!, q = flat[j * s.w + i + d]!; ab += p * q; aa += p * p; bb += q * q; }
    scores.push(ab / (Math.sqrt(aa * bb) || 1));
  }
  const best = Math.max(0, ...scores);
  if (best < 0.2) return null;
  const i = scores.findIndex((v, k) => v >= 0.7 * best && v >= (scores[k - 1] ?? 2) && v >= (scores[k + 1] ?? 2));
  if (i < 0) return null;
  const column = new Float32Array(s.w);
  for (let x = 0; x < s.w; x++) for (let j = 0; j < s.h; j++) column[x] = column[x]! + s.v[j * s.w + x]! / s.h;
  return { period: from + i, line: { v: Float32Array.from([...column, ...column]), w: s.w, h: 2 } };
}

/** Where a side's grooves fall for a spacing: low on the cuts and high half way between them (the lower the score the better). */
function grooves(line: Grid, step: number): { score: number; start: number } {
  let found = { score: Infinity, start: 0 };
  for (let start = -Math.round(step / 2); start <= step / 2; start++) {
    let score = 0, n = 0;
    for (let c = start; c <= line.w + 1; c += step) { if (c >= 0 && c <= line.w - 1) { score += at(line, c, 0); n++; } const m = c + step / 2; if (m >= 0 && m <= line.w - 1) { score -= at(line, m, 0); n++; } }
    if (n && score / n < found.score) found = { score: score / n, start };
  }
  return found;
}

/** The part of a copy away from the band's rails, which run along every copy and would say nothing about where it sits. */
const middleRows = (v: Float32Array): Float32Array => v.subarray(CW * (CH >> 3), CW * (CH - (CH >> 3)));
/** A copy moved by whole points of the motif, its edge carried on. */
const moved = (v: Float32Array, dx: number, dy: number): Float32Array => v.map((_, n) => v[clamp((n / CW | 0) + dy, 0, CH - 1) * CW + clamp((n % CW) + dx, 0, CW - 1)]!);

interface Motif { z: Float32Array; marks: Float32Array; /** how high each side's copies stand, and all of them */ levels: number[]; level: number; /** how many along each side */ counts: number[] }
/** The one shape of a border: at each of its points the middle value of all its copies', mirrored onto itself where it is all but
 *  its own mirror image. Null when nothing repeats along two sides or more, or the copies are not alike. */
function motifOf(plate: Plate, a: Rail, b: Rail): Motif | null {
  const { w, h } = plate, z: Grid = { v: plate.z, w, h }, marks: Grid = { v: plate.marks, w, h };
  const sides = sidesOf(plate, a, b), cells: Float32Array[] = [], fine: Float32Array[] = [], counts = [0, 0, 0, 0], levels: number[][] = [[], [], [], []];
  const shown = sides.map((s) => (s.length < 3 * s.depth || s.depth < 6 ? null : repeating(strip(z, s, 24), s.depth)));
  const periods = shown.flatMap((r) => (r ? [r.period] : []));
  if (periods.length < 2) return null;
  // a border is made of one unit: one spacing for all its sides, the one whose grooves fit them best together
  const usual = median(periods);
  let step = usual, best = Infinity;
  for (let d = usual * 0.94; d <= usual * 1.06; d += 0.25) {
    const score = shown.reduce((sum, r) => sum + (r ? grooves(r.line, d).score : 0), 0);
    if (score < best) { best = score; step = d; }
  }
  sides.forEach((s, k) => {
    if (!shown[k]) return;
    const { start } = grooves(shown[k]!.line, step);
    counts[k] = Math.round(s.length / step);
    // carved copies are never quite evenly spaced: each groove is found where it is, near where it should be, and a copy runs from groove to groove
    const line = shown[k]!.line, cuts: number[] = [];
    for (let c = start - step; c <= s.length + step; c += step) {
      let low = Math.round(c);
      for (let x = Math.round(c - 0.18 * step); x <= c + 0.18 * step; x++) if (x >= 0 && x < line.w && (low < 0 || low >= line.w || line.v[x]! < line.v[low]!)) low = x;
      cuts.push(low);
    }
    for (let c = 0; c + 1 < cuts.length; c++) {
      const from = cuts[c]!, wide = cuts[c + 1]! - from;
      if (from < -0.2 * step || from + wide > s.length + 0.2 * step || wide < 0.7 * step || wide > 1.3 * step) continue;
      const cell = new Float32Array(CW * CH), mark = new Float32Array(CW * CH);
      for (let j = 0; j < CH; j++) for (let i = 0; i < CW; i++) { const [x, y] = s.point(from + (i + 0.5) / CW * wide, (j + 0.5) / CH); cell[j * CW + i] = at(z, x, y); mark[j * CW + i] = at(marks, x, y); }
      // each copy's height is its side's own affair: the copies are compared as shapes
      const level = cell.reduce((sum, v) => sum + v, 0) / cell.length;
      levels[k]!.push(level); cells.push(cell.map((v) => v - level)); fine.push(mark);
    }
  });
  if (cells.length < 6) return null;
  const middle = (list: Float32Array[]): Float32Array => { const out = new Float32Array(CW * CH), here = new Float64Array(list.length); for (let i = 0; i < out.length; i++) { for (let k = 0; k < list.length; k++) here[k] = list[k]![i]!; here.sort(); out[i] = (here[(list.length - 1) >> 1]! + here[list.length >> 1]!) / 2; } return out; };
  // the copies are lined up with their middle shape, twice over: a few points off each and the carving cancels itself out
  let one = middle(cells);
  for (let pass = 0; pass < 2; pass++) {
    cells.forEach((cell, k) => {
      let best = { score: -Infinity, dx: 0, dy: 0 };
      for (let dy = -4; dy <= 4; dy++) for (let dx = -2; dx <= 2; dx++) { const score = like(middleRows(moved(cell, dx, dy)), middleRows(one)); if (score > best.score) best = { score, dx, dy }; }
      cells[k] = moved(cell, best.dx, best.dy); fine[k] = moved(fine[k]!, best.dx, best.dy);
    });
    one = middle(cells);
  }
  let mark = middle(fine);
  if (cells.reduce((sum, c) => sum + like(middleRows(c), middleRows(one)), 0) / cells.length < 0.3) return null;
  for (const turn of [(i: number, j: number) => j * CW + CW - 1 - i, (i: number, j: number) => (CH - 1 - j) * CW + i]) {
    const flip = (v: Float32Array): Float32Array => v.map((_, n) => v[turn(n % CW, (n / CW) | 0)]!);
    if (like(one, flip(one)) > 0.6) { const [p, q] = [flip(one), flip(mark)]; one = one.map((v, n) => (v + p[n]!) / 2); mark = mark.map((v, n) => (v + q[n]!) / 2); }
  }
  // a side that did not show the repeat takes the count of the one across from it
  for (let k = 0; k < 4; k++) counts[k] ||= Math.max(1, Math.round(sides[k]!.length / step));
  const all = median(levels.flat());
  return { z: one, marks: mark, levels: levels.map((l) => (l.length ? median(l) : all)), level: all, counts };
}

// ---- rims ----

const AROUND = 240, TURN = Array.from({ length: AROUND }, (_, i) => { const a = 2 * Math.PI * i / AROUND; return [Math.cos(a), Math.sin(a)] as const; });
/** How much of a whole circle is a step up (more than 0) or down going outwards. */
function rising(gx: Grid, gy: Grid, cx: number, cy: number, r: number): number {
  let sum = 0;
  for (const [c, s] of TURN) sum += Math.tanh((at(gx, cx + r * c, cy + r * s) * c + at(gy, cx + r * c, cy + r * s) * s) * 40);
  return sum / AROUND;
}
function slopes({ w, h, z }: Plate): [Grid, Grid] {
  const soft = blur(z, w, h, 1), gx = new Float32Array(w * h), gy = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; gx[i] = (soft[i + 1]! - soft[i - 1]!) / 2; gy[i] = (soft[i + w]! - soft[i - w]!) / 2; }
  return [{ v: gx, w, h }, { v: gy, w, h }];
}

/** Raised circles: a step up and then a step down, each most of the way round, about a centre near the panel's. */
function rimsOf(plate: Plate): Zone[] {
  const { w, h } = plate, [gx, gy] = slopes(plate), size = Math.min(w, h), most = size / 2 - 3;
  let centre = { score: 0, x: w / 2, y: h / 2 };
  for (let dy = -0.06 * size; dy <= 0.06 * size; dy += 6) for (let dx = -0.06 * size; dx <= 0.06 * size; dx += 6) {
    let top = 0, second = 0;
    for (let r = 0.08 * size; r < most; r += 3) { const s = Math.abs(rising(gx, gy, w / 2 + dx, h / 2 + dy, r)); if (s > top) { second = top; top = s; } else if (s > second) second = s; }
    if (top + second > centre.score) centre = { score: top + second, x: w / 2 + dx, y: h / 2 + dy };
  }
  const radii: number[] = [];
  for (let r = 0.06 * size; r < most; r += 1) radii.push(r);
  const curve = radii.map((r) => rising(gx, gy, centre.x, centre.y, r));
  const rims: Zone[] = [];
  for (let i = 1; i < radii.length - 1; i++) {
    if (!(curve[i]! > 0.4 && curve[i]! >= curve[i - 1]! && curve[i]! > curve[i + 1]!)) continue;
    let j = -1;
    for (let k = i + 4; k < radii.length && radii[k]! - radii[i]! < 0.12 * size; k++) if (curve[k]! < -0.4 && (j < 0 || curve[k]! < curve[j]!)) j = k;
    if (j < 0) continue;
    // each rim has its own centre
    let best = { score: -1, x: centre.x, y: centre.y, r0: radii[i]!, r1: radii[j]! };
    for (let dy = -10; dy <= 10; dy += 2) for (let dx = -10; dx <= 10; dx += 2) for (let d0 = -4; d0 <= 4; d0 += 2) for (let d1 = -4; d1 <= 4; d1 += 2) {
      const score = rising(gx, gy, centre.x + dx, centre.y + dy, radii[i]! + d0) - rising(gx, gy, centre.x + dx, centre.y + dy, radii[j]! + d1);
      if (score > best.score) best = { score, x: centre.x + dx, y: centre.y + dy, r0: radii[i]! + d0, r1: radii[j]! + d1 };
    }
    rims.push({ kind: "rim", cx: best.x / w, cy: best.y / h, r0: best.r0 / w, r1: best.r1 / w });
    i = j;
  }
  return rims;
}

// ---- finding ----

/** A band this close to its one cross-section, all but a tenth of its points, is a plain frame. */
const PLAIN = 0.035;

/** How far in from each edge a straight step runs most of the way along it. */
function railsOf(plate: Plate): Rail[] {
  const { w, h } = plate, [gx, gy] = slopes(plate);
  const steep = Float32Array.from(gx.v, (v, i) => Math.hypot(v, gy.v[i]!)).sort()[(w * h * 0.8) | 0]!;
  const sides = [0, 1, 2, 3].map((side) => {
    const flat = side % 2 === 0, length = flat ? w : h, deep = flat ? h : w, reach = Math.round(0.34 * Math.min(w, h)), share: number[] = [];
    for (let d = 0; d < reach; d++) {
      let hit = 0, n = 0;
      for (let u = Math.round(0.22 * length); u < 0.78 * length; u += 2) {
        let most = 0;
        for (let e = d - 2; e <= d + 2; e++) { const k = Math.max(1, Math.min(deep - 2, e)), q = side === 0 || side === 3 ? k : deep - 1 - k; most = Math.max(most, Math.abs(flat ? gy.v[q * w + u]! : gx.v[u * w + q]!)); }
        n++; if (most > steep) hit++;
      }
      share.push(hit / n);
    }
    const peaks: number[] = [];
    for (const d of share.map((_, i) => i).sort((p, q) => share[q]! - share[p]!)) {
      if (share[d]! < 0.6) break;
      if (d > 0.025 * deep && peaks.every((p) => Math.abs(p - d) > 0.03 * Math.min(w, h))) peaks.push(d);
    }
    return peaks.sort((p, q) => p - q);
  });
  const rails: Rail[] = [[0, 0, 0, 0]];
  const all = sides.flat().sort((p, q) => p - q), near = 0.035 * Math.min(w, h);
  let last = 0;
  for (const d of all) {
    if (d - last < near) continue;
    const each = sides.map((list) => list.find((p) => Math.abs(p - d) <= near));
    const got = each.filter((p): p is number => p !== undefined);
    if (got.length < 3) continue;
    const usual = median(got);
    rails.push(each.map((p, side) => (p ?? usual) / (side % 2 === 0 ? h : w)) as Rail);
    last = usual;
  }
  return rails;
}

/** The share of the inside of the panel where it and its mirror image stand at nearly the same height. */
function mirrored(plate: Plate, axis: "across" | "down"): { other: Float32Array; agree: Float32Array; share: number } {
  const { w, h, z } = plate, g: Grid = { v: z, w, h };
  const turned = (x: number, y: number, off: number): number => (axis === "across" ? at(g, w - 1 - x + off, y) : at(g, x, h - 1 - y + off));
  let best = { score: Infinity, off: 0 };
  for (let off = -16; off <= 16; off += 2) {
    let sum = 0;
    for (let y = (h * 0.15) | 0; y < h * 0.85; y += 4) for (let x = (w * 0.15) | 0; x < w * 0.85; x += 4) sum += Math.abs(z[y * w + x]! - turned(x, y, off));
    if (sum < best.score) best = { score: sum, off };
  }
  const other = new Float32Array(w * h), apart = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; other[i] = turned(x, y, best.off); apart[i] = Math.abs(z[i]! - other[i]!); }
  const agree = blur(apart, w, h, 6).map((d) => clamp((0.2 - d) / 0.1));
  let n = 0, yes = 0;
  for (let y = (h * 0.15) | 0; y < h * 0.85; y += 4) for (let x = (w * 0.15) | 0; x < w * 0.85; x += 4) { n++; if (agree[y * w + x]! > 0.5) yes++; }
  return { other, agree, share: yes / n };
}

/** What the panel seems to be made of. A mirror is offered and left off: it is the guess most likely to be wrong. */
export function findShapes(plate: Plate): Shapes {
  const rails = railsOf(plate), zones: Shapes["zones"] = [];
  for (let i = 0; i + 1 < rails.length; i++) {
    const depth = median(sidesOf(plate, rails[i]!, rails[i + 1]!).map((s) => s.depth)), size = Math.min(plate.w, plate.h);
    if (depth < 0.025 * size || depth > 0.16 * size) continue;
    // a plain band is a frame, whatever faint repeat its grain may show; a carved one that repeats is a border
    const plain = crossSection(plate, rails[i]!, rails[i + 1]!).apart < PLAIN;
    const motif = plain ? null : motifOf(plate, rails[i]!, rails[i + 1]!);
    if (motif) zones.push({ zone: { kind: "border", outer: i, inner: i + 1, counts: [motif.counts[0]!, motif.counts[1]!] }, on: true });
    // (a band that is neither is carving: offered as a frame, but left as it is until ticked)
    else zones.push({ zone: { kind: "frame", outer: i, inner: i + 1 }, on: plain });
  }
  for (const zone of rimsOf(plate)) zones.push({ zone, on: true });
  for (const axis of ["across", "down"] as const) if (mirrored(plate, axis).share > 0.45) zones.push({ zone: { kind: "mirror", axis }, on: false });
  return { rails, zones };
}

// ---- rebuilding ----

/** A band against one cross-section for all its sides: each side laid flat, the cross-section, and how far each point stands from it
 *  once a side's broad unevenness along it is allowed for. */
function crossSection(plate: Plate, a: Rail, b: Rail): { wander: Grid[]; apart: number } {
  const z: Grid = { v: plate.z, w: plate.w, h: plate.h }, rows = 48;
  const strips = sidesOf(plate, a, b).map((s) => strip(z, s, rows));
  const profile = new Float32Array(rows);
  for (let j = 0; j < rows; j++) profile[j] = median(strips.flatMap((s) => Array.from(s.v.subarray(j * s.w, (j + 1) * s.w))));
  const rest: number[] = [];
  const wander = strips.map((s) => {
    const v = new Float32Array(s.v.length), r = Math.max(8, Math.round(s.w / 14));
    for (let j = 0; j < rows; j++) {
      const sum = new Float64Array(s.w + 1);
      for (let i = 0; i < s.w; i++) sum[i + 1] = sum[i]! + s.v[j * s.w + i]!;
      for (let i = 0; i < s.w; i++) { const p = Math.max(0, i - r), q = Math.min(s.w, i + r + 1); v[j * s.w + i] = (sum[q]! - sum[p]!) / (q - p) - profile[j]!; }
    }
    // (the band's own edges are steps, where a point's slip is a large difference: they are left out of the measure)
    for (let j = rows >> 3; j < rows - (rows >> 3); j++) for (let i = 0; i < s.w; i++) rest.push(Math.abs(s.v[j * s.w + i]! - profile[j]! - v[j * s.w + i]!));
    return { v, w: s.w, h: rows };
  });
  rest.sort((p, q) => p - q);
  return { wander, apart: rest[(rest.length * 0.9) | 0] ?? 0 };
}

function straightFrame(plate: Plate, out: Float32Array, a: Rail, b: Rail): void {
  const { w, h } = plate, { wander } = crossSection(plate, a, b);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = placeIn(plate, a, b, x, y);
    if (p) out[y * w + x] = plate.z[y * w + x]! - at(wander[p.side]!, p.u, p.v * 48 - 0.5);
  }
}

function evenBorder(plate: Plate, out: Float32Array, a: Rail, b: Rail): void {
  const motif = motifOf(plate, a, b);
  if (!motif) return straightFrame(plate, out, a, b);
  const { w, h } = plate, sides = sidesOf(plate, a, b);
  // the photo's small marks, the same in every copy, give the shape its fine carving
  const whole: Grid = { v: motif.z.map((v, i) => v + 0.001 * motif.marks[i]!), w: CW, h: CH };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = placeIn(plate, a, b, x, y);
    if (!p) continue;
    // (a corner is one copy of its own, standing at the usual height so that no seam runs across it)
    const u = p.corner ? p.corner[0] : ((p.u / sides[p.side]!.length) * motif.counts[p.side]!) % 1;
    const v = p.corner ? p.corner[1] : p.v;
    out[y * w + x] = (p.corner ? motif.level : motif.levels[p.side]!) + at(whole, u * CW - 0.5, v * CH - 0.5);
  }
}

function roundRim(plate: Plate, out: Float32Array, rim: Extract<Zone, { kind: "rim" }>): void {
  const { w, h } = plate, z: Grid = { v: plate.z, w, h }, cx = rim.cx * w, cy = rim.cy * h, r0 = rim.r0 * w, r1 = rim.r1 * w;
  const from = Math.floor(r0 - 6), profile: number[] = [];
  for (let r = from; r <= r1 + 6; r++) profile.push(median(TURN.map(([c, s]) => at(z, cx + r * c, cy + r * s))));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const r = Math.hypot(x - cx, y - cy), f = clamp(Math.min(r - r0 + 2, r1 + 2 - r) / 3 + 1);
    if (!f) continue;
    const k = clamp(r - from, 0, profile.length - 1.001), i = k | 0, ideal = profile[i]! + (profile[i + 1]! - profile[i]!) * (k - i);
    out[y * w + x] = out[y * w + x]! + f * (ideal - out[y * w + x]!);
  }
}

function halfMirror(plate: Plate, out: Float32Array, axis: "across" | "down", shapes: Shapes): void {
  const { w, h } = plate, { other, agree } = mirrored(plate, axis);
  // only inside the frames, and not on the rims, which are round already
  const inner = shapes.zones.reduce((deep, { zone }) => (zone.kind === "frame" || zone.kind === "border" ? Math.max(deep, zone.inner) : deep), 0), a = shapes.rails[inner]!;
  const rims = shapes.zones.filter((z) => z.on && z.zone.kind === "rim").map((z) => z.zone as Extract<Zone, { kind: "rim" }>);
  for (let y = Math.ceil(a[0] * h); y < h - a[2] * h; y++) for (let x = Math.ceil(a[3] * w); x < w - a[1] * w; x++) {
    if (rims.some((r) => { const d = Math.hypot(x - r.cx * w, y - r.cy * h); return d > r.r0 * w - 6 && d < r.r1 * w + 6; })) continue;
    const i = y * w + x;
    out[i] = out[i]! + agree[i]! * (other[i]! - plate.z[i]!) / 2;
  }
}

/** The depth with the ticked shapes put to use, `much` (0 to 1) of the way from the depth as read. */
export function rebuilt(plate: Plate, shapes: Shapes, much: number): Depth {
  const out = plate.z.slice(), on = shapes.zones.filter((z) => z.on).map((z) => z.zone);
  for (const zone of on) if (zone.kind === "frame" || zone.kind === "border") (zone.kind === "frame" ? straightFrame : evenBorder)(plate, out, shapes.rails[zone.outer]!, shapes.rails[zone.inner]!);
  for (const zone of on) if (zone.kind === "rim") roundRim(plate, out, zone);
  for (const zone of on) if (zone.kind === "mirror") halfMirror(plate, out, zone.axis, shapes);
  return { data: out.map((v, i) => plate.z[i]! + much * (v - plate.z[i]!)), w: plate.w, h: plate.h };
}

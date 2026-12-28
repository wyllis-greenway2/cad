// The depth model's answer taken as measurements, and the panel rebuilt from them (`dec_scan_rebuild`): straight frames with one
// cross-section, round rims about their own centres, a border's shape worked out from all its copies and set out evenly, and a mirror only
// where the two sides already agree. Nothing here knows what a flower is. Pure: numbers in, numbers out.
import type { Depth, Pixels, Found } from "./relief.ts";
import { ornamentOf, idealAt, evened, sample, type Ornament } from "./ornament.ts";
import { carvedLines } from "./lines.ts";
import { periodOf, repeatOf, type Repeat, type Strip } from "./repeat.ts";

/** A rectangle inside the panel's edge: how far in each side of it stands (top, right, bottom, left), as shares of the height (top, bottom) or the width. */
export type Rail = [number, number, number, number];
export type Zone =
  /** `counts`: how many times a border repeats along its top and its right side */
  | { kind: "frame" | "border"; outer: number; inner: number; counts?: [number, number]; /** a border whose unit is carved: its spacing, its carving as it may be, and which is chosen */ carved?: { carving: Ornament; pick: number } }
  /** centre as shares of the width and height, the two radii as shares of the width */
  | { kind: "rim"; cx: number; cy: number; r0: number; r1: number }
  /** a repeat of any size over everything inside a rail, running across or down */
  | { kind: "repeat"; rail: number; axis: "across" | "down"; period: number; times: number }
  | { kind: "mirror"; axis: "across" | "down" };
export interface Shapes { rails: Rail[]; zones: { zone: Zone; on: boolean }[] }
/** A panel to work on: its depth (0 to 1, its lean taken off) and the photo's small marks, on square points. */
export interface Plate { w: number; h: number; z: Float32Array; /** the photo's cuts and ridges, -1 to 1 */ carve: Float32Array; grey: Float32Array; marks: Float32Array; edges: Float32Array }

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
  const slope = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; slope[i] = Math.hypot(fine[i + 1]! - fine[i - 1]!, fine[i + w]! - fine[i - w]!); }
  const usual = blur(slope, w, h, 20), mean = slope.reduce((a, v) => a + v, 0) / slope.length;
  return { w, h, z, carve: evened(grey, w, h, 8).map((v) => Math.tanh(1.3 * v)), grey, marks: fine.map((v, i) => v - soft[i]!), edges: slope.map((v, i) => Math.min(3, v / (usual[i]! + mean + 1e-6))) };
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

// ---- what repeats ----

/** The band's four sides as strips of one depth, each running clockwise, its first row outermost. */
function bandStrips(plate: Plate, a: Rail, b: Rail): { sides: Side[]; strips: Strip[]; rows: number } {
  const { w, h } = plate, z: Grid = { v: plate.z, w, h }, e: Grid = { v: plate.edges, w, h }, m: Grid = { v: plate.marks, w, h };
  const sides = sidesOf(plate, a, b), rows = Math.max(6, Math.round(median(sides.map((s) => s.depth))));
  return { sides, rows, strips: sides.map((s) => { const [zz, ee, mm] = [z, e, m].map((g) => strip(g, s, rows)); return { w: zz!.w, h: rows, z: zz!.v, e: ee!.v, m: mm!.v }; }) };
}

/** A border repeats one unit, not much longer or shorter than it is deep, along at least two of its sides. */
function borderOf(plate: Plate, a: Rail, b: Rail): (Repeat & { sides: Side[] }) | null {
  const { sides, strips, rows } = bandStrips(plate, a, b);
  const periods = strips.flatMap((s) => { if (s.w < 3 * rows) return []; const p = periodOf(s, 0.6 * rows, Math.min(3 * rows, s.w / 3)); return p ? [p.period] : []; });
  if (periods.length < 2) return null;
  const made = repeatOf(strips, median(periods));
  return made ? { ...made, sides } : null;
}

function carvingOf(plate: Plate, sides: Side[], period: number, rows: number): Ornament | null {
  const grey: Grid = { v: plate.grey, w: plate.w, h: plate.h };
  return ornamentOf(sides.map((s) => ({ length: s.length, grey: (u: number, v: number) => { const [x, y] = s.point(u, v / rows); return at(grey, x, y); } })), period, rows);
}

/** Everything inside a rail, as one strip running across or down. */
function insideStrip(plate: Plate, rail: Rail, axis: "across" | "down"): { strip: Strip; put(out: Float32Array, z: Float32Array): void } {
  const { w, h } = plate;
  const x0 = Math.ceil(rail[3] * w), x1 = w - Math.ceil(rail[1] * w), y0 = Math.ceil(rail[0] * h), y1 = h - Math.ceil(rail[2] * h);
  const along = axis === "across" ? x1 - x0 : y1 - y0, deep = axis === "across" ? y1 - y0 : x1 - x0;
  const at_ = (u: number, v: number): number => (axis === "across" ? (y0 + v) * w + x0 + u : (y0 + u) * w + x0 + v);
  const take = (from: Float32Array): Float32Array => { const out = new Float32Array(along * deep); for (let v = 0; v < deep; v++) for (let u = 0; u < along; u++) out[v * along + u] = from[at_(u, v)]!; return out; };
  return {
    strip: { w: along, h: deep, z: take(plate.z), e: take(plate.edges), m: take(plate.marks) },
    put: (out, z) => { for (let v = 0; v < deep; v++) for (let u = 0; u < along; u++) out[at_(u, v)] = z[v * along + u]!; },
  };
}

/** The repeat of any size, if there is one, inside one of the rails: three copies or more, clearly alike. */
function wholeRepeat(plate: Plate, rails: Rail[]): Zone | null {
  let best: { score: number; zone: Zone } | null = null;
  rails.forEach((rail, i) => {
    for (const axis of ["across", "down"] as const) {
      const { strip: s } = insideStrip(plate, rail, axis);
      if (s.w < 96 || s.h < 48) continue;
      const p = periodOf(s, Math.max(32, 0.08 * s.w), s.w / 2.6);
      const made = p && repeatOf([s], p.period);
      // (an inner rail that does as well is the better one: the frame is not part of the pattern)
      if (p && made && made.score >= 0.4 && (!best || made.score > best.score - 0.03)) best = { score: made.score, zone: { kind: "repeat", rail: i, axis, period: p.period, times: made.counts[0]! } };
    }
  });
  return (best as { zone: Zone } | null)?.zone ?? null;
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

/** What the panel seems to be made of. A mirror is offered and left off: it is the guess most likely to be wrong. */
export function findShapes(plate: Plate): Shapes {
  const rails = railsOf(plate), zones: Shapes["zones"] = [];
  for (let i = 0; i + 1 < rails.length; i++) {
    const depth = median(sidesOf(plate, rails[i]!, rails[i + 1]!).map((s) => s.depth)), size = Math.min(plate.w, plate.h);
    if (depth < 0.025 * size || depth > 0.16 * size) continue;
    // a plain band is a frame, whatever faint repeat its grain may show; a carved one that repeats is a border
    const plain = crossSection(plate, rails[i]!, rails[i + 1]!).apart < PLAIN;
    const made = plain ? null : borderOf(plate, rails[i]!, rails[i + 1]!);
    if (made) {
      const carving = carvingOf(plate, made.sides, made.p, made.h);
      zones.push({ zone: { kind: "border", outer: i, inner: i + 1, counts: [made.counts[0]!, made.counts[1]!], ...(carving ? { carved: { carving, pick: 0 } } : {}) }, on: true });
    }
    // (a band that is neither is carving: offered as a frame, but left as it is until ticked)
    else zones.push({ zone: { kind: "frame", outer: i, inner: i + 1 }, on: plain });
  }
  const rims = rimsOf(plate);
  for (const zone of rims) zones.push({ zone, on: true });
  // (round a centre, the carving inside does not run across or down)
  const over = rims.length ? null : wholeRepeat(plate, rails);
  if (over) zones.push({ zone: over, on: true });
  for (const axis of ["across", "down"] as const) if (mirrorShapes(plate, plate.z.slice(), axis) >= 2) zones.push({ zone: { kind: "mirror", axis }, on: false });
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

/** A border whose unit is carved. The blocks and the cuts between them stay as read; on each, its own carving from the photo, drawn
 *  toward the ideal unit as it lies on that very block. It fades out before the frames beside it. */
function carvedBorder(plate: Plate, out: Float32Array, a: Rail, b: Rail, { carving, pick }: { carving: Ornament; pick: number }): void {
  const { w, h } = plate, sides = sidesOf(plate, a, b), rows = Math.max(6, Math.round(median(sides.map((s) => s.depth))));
  straightFrame(plate, out, a, b);
  const choice = carving.choices[pick] ?? carving.choices[0]!, K = carving.scale, half = carving.size / 2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = placeIn(plate, a, b, x, y);
    if (!p) continue;
    const v = p.corner ? p.corner[1] * (rows - 1) : p.v * (rows - 1), inward = clamp((Math.min(v, rows - 1 - v) - 2) / 3);
    let value = 0, on = 0;
    if (p.corner) { value = plate.carve[y * w + x]!; on = clamp((Math.min(p.corner[0], 1 - p.corner[0]) * rows - 2) / 3); }
    else {
      const image = carving.sides[p.side]!, fx = p.u * K, fy = v * K + carving.margin;
      const own = Math.tanh(1.3 * sample(image.fine, image.w, image.h, fx, fy));
      let near: (typeof carving.placed)[number] | null = null;
      for (const c of carving.placed) if (c.side === p.side && (!near || Math.abs(c.x - fx) < Math.abs(near.x - fx))) near = c;
      const off = near ? Math.abs(near.x - fx) : Infinity;
      on = clamp((half + 2 * K - off) / (2 * K));
      // (a copy unlike the ideal keeps more of itself: worn, broken or another figure)
      const ideal = near && idealAt(carving, choice, near, fx, fy), snap = 0.8 * clamp((near?.score ?? 0) / 0.45);
      value = ideal == null ? own : own + snap * (Math.tanh(1.3 * ideal) - own);
    }
    out[y * w + x] = out[y * w + x]! + 0.06 * value * on * inward;
  }
}

function evenBorder(plate: Plate, out: Float32Array, a: Rail, b: Rail): void {
  const made = borderOf(plate, a, b);
  straightFrame(plate, out, a, b);
  if (!made) return;
  const { w, h } = plate, { sides, h: rows } = made;
  const moved: Grid[] = made.out.map((v, k) => { const read_ = bandStrips(plate, a, b).strips[k]!; return { v: v.map((q, i) => q - read_.z[i]!), w: read_.w, h: rows }; });
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = placeIn(plate, a, b, x, y);
    if (p && !p.corner) out[y * w + x] = out[y * w + x]! + at(moved[p.side]!, p.u * (moved[p.side]!.w / sides[p.side]!.length), p.v * rows - 0.5);
  }
}

/** A ring made true: at each radius its broad height round the circle is set to the ring's one cross-section, so that what is carved on
 *  it stays; the photo's finer carving is laid on. */
function roundRim(plate: Plate, out: Float32Array, rim: Extract<Zone, { kind: "rim" }>): void {
  const { w, h } = plate, z: Grid = { v: plate.z, w, h }, cx = rim.cx * w, cy = rim.cy * h, r0 = rim.r0 * w, r1 = rim.r1 * w;
  const from = Math.floor(r0 - 6), profile: number[] = [], broad: Float32Array[] = [], arc = AROUND >> 5;
  for (let r = from; r <= r1 + 6; r++) {
    const ring = TURN.map(([c, s]) => at(z, cx + r * c, cy + r * s));
    profile.push(median(ring));
    broad.push(Float32Array.from(ring, (_, i) => { let sum = 0; for (let k = -arc; k <= arc; k++) sum += ring[(i + k + AROUND) % AROUND]!; return sum / (2 * arc + 1); }));
  }
  const within = (x: number, y: number): number => { const r = Math.hypot(x - cx, y - cy); return clamp(Math.min(r - r0 + 2, r1 + 2 - r) / 3 + 1); };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const f = within(x, y);
    if (!f) continue;
    const r = Math.hypot(x - cx, y - cy), k = clamp(r - from, 0, profile.length - 1.001), i = k | 0, t = (Math.atan2(y - cy, x - cx) / (2 * Math.PI) + 1) % 1 * AROUND, a = t | 0;
    const fix = (j: number): number => profile[j]! - (broad[j]![a % AROUND]! * (1 - (t - a)) + broad[j]![(a + 1) % AROUND]! * (t - a));
    out[y * w + x] = out[y * w + x]! + f * (fix(i) + (fix(i + 1) - fix(i)) * (k - i));
  }
}

// ---- single shapes mirrored ----

/** Each raised shape of its own that is all but its own mirror image (a palmette, a flute, a bud) is drawn toward being one, about its own
 *  middle. Nothing else is touched: a band that goes over another, or a shape that is not alike on both sides, stays. */
function mirrorShapes(plate: Plate, out: Float32Array, axis: "across" | "down"): number {
  const { w, h, z } = plate, broad = blur(z, w, h, Math.round(Math.min(w, h) / 30));
  const raised = Uint8Array.from(z, (v, i) => (v - broad[i]! > 0.03 ? 1 : 0)), seen = new Uint8Array(w * h);
  let shapes = 0;
  for (let start = 0; start < w * h; start++) {
    if (!raised[start] || seen[start]) continue;
    const part = [start]; seen[start] = 1;
    let x0 = w, x1 = 0, y0 = h, y1 = 0;
    for (let k = 0; k < part.length; k++) {
      const i = part[k]!, x = i % w, y = (i / w) | 0;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && raised[j] && !seen[j]) { seen[j] = 1; part.push(j); }
    }
    // (specks, and what spreads over the panel, are not shapes)
    if (part.length < 250 || part.length > 0.08 * w * h || x1 - x0 > 0.6 * w || y1 - y0 > 0.6 * h) continue;
    const inside = new Set(part), across = axis === "across", middle = across ? x0 + x1 : y0 + y1;
    const turned = (i: number, c: number): number => { const x = i % w, y = (i / w) | 0, tx = across ? c - x : x, ty = across ? y : c - y; return tx < 0 || ty < 0 || tx >= w || ty >= h ? -1 : ty * w + tx; };
    let best = { score: 0, c: middle };
    for (let c = middle - 16; c <= middle + 16; c++) { let hit = 0; for (const i of part) if (inside.has(turned(i, c))) hit++; if (hit / (2 * part.length - hit) > best.score) best = { score: hit / (2 * part.length - hit), c }; }
    if (best.score < 0.6) continue;
    shapes++;
    for (const i of part) {
      const j = turned(i, best.c);
      if (j < 0) continue;
      const d = z[j]! - z[i]!;
      out[i] = out[i]! + 0.5 * clamp((0.16 - Math.abs(d)) / 0.08) * d;
    }
  }
  return shapes;
}

/** The depth with the ticked shapes put to use, `much` (0 to 1) of the way from the depth as read. */
export function rebuilt(plate: Plate, shapes: Shapes, much: number): Depth {
  const out = plate.z.slice(), on = shapes.zones.filter((z) => z.on).map((z) => z.zone);
  for (const zone of on) if (zone.kind === "frame" || zone.kind === "border") {
    const a = shapes.rails[zone.outer]!, b = shapes.rails[zone.inner]!;
    if (zone.kind === "frame") {
      straightFrame(plate, out, a, b);
    }
    else if (zone.carved) carvedBorder(plate, out, a, b, zone.carved);
    else evenBorder(plate, out, a, b);
  }
  for (const zone of on) if (zone.kind === "repeat") {
    const inside = insideStrip(plate, shapes.rails[zone.rail]!, zone.axis), made = repeatOf([inside.strip], zone.period);
    if (made) inside.put(out, made.out[0]!);
  }
  for (const zone of on) if (zone.kind === "rim") roundRim(plate, out, zone);
  for (const zone of on) if (zone.kind === "mirror") mirrorShapes(plate, out, zone.axis);
  return { data: out.map((v, i) => plate.z[i]! + much * (v - plate.z[i]!)), w: plate.w, h: plate.h };
}

/** The photo's carved lines pressed into the depth, `much` (0 to 1) as deep: cuts in, ridges out. Not where the depth already falls
 *  steeply (the photo's line there is that step's own shadow), nor on a border whose carving has been built. */
export function lined(plate: Plate, depth: Depth, lines: Float32Array, shapes: Shapes | null, much: number): Depth {
  const { w, h } = plate, steep = slopes(plate);
  const bands = shapes?.zones.flatMap((z) => (z.on && z.zone.kind === "border" && z.zone.carved ? [[shapes.rails[z.zone.outer]!, shapes.rails[z.zone.inner]!] as const] : [])) ?? [];
  const data = depth.data.map((v, i) => {
    const x = i % w, y = (i / w) | 0;
    if (!lines[i] || bands.some(([a, b]) => placeIn(plate, a, b, x, y))) return v;
    return v + much * 0.07 * lines[i]! * clamp((0.09 - Math.hypot(steep[0].v[i]!, steep[1].v[i]!)) / 0.05);
  });
  return { data, w, h };
}
export const linesOf = (plate: Plate): Float32Array => carvedLines(plate.grey, plate.w, plate.h);

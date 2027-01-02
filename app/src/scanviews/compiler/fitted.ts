// Cross Impression's fitted sheets (`dec_scan_views`, "Fitted Impressions"): each upright picture's whole Impression is a sheet in space, placed
// row by row on where the other view's outline begins. The solid lies behind every sheet. A front or back sheet owns the ground where it faces
// its viewer: there the flank sheets do not cut, so the side picture does not break through what the front one saw; they meet where the front
// surface turns away, about 45 degrees.
import type { Job, View } from "./solid.ts";

// how far a sheet's depth runs, per unit of its reading, as a share of the object's width: a front or back sheet, then a flank; at the usual
// "Depth" (mm). Set by eye on one model.
const FRONTAL = 0.87, FLANK = 0.5, USUAL_DEPTH = 20;
// the facing (cosine) from which a sheet starts to own a place and from which it owns it wholly; how near the sheet a place must be for that, as
// a share of the width; and, of the half width, what a flank is held to leave
const FROM = 0.5, WHOLLY = 0.8, REACH = 0.15, LEAST = 0.6;
// as shares of the half width from the middle: where a flank begins to be slowed, and what it never passes
const KNEE = 0.75, END = 0.08;
// how far the front face falls away towards its edges, as a share of the half width there, up to which its corners are left square and from
// which they are rounded as usual; and how far out that is looked at
const SQUARE = 0.05, ROUNDED = 0.15, OUT = 0.75;
// of the picture's height: the rows about that steady a row's nearest place, the smoothing of the rows' placing, and how far behind most of its
// row a sheet may run (at its outline a reading runs away backwards in shreds)
const STEADY = 0.02, SOFT = 0.0175, RUNAWAY = 0.06;
// which way a sheet faces is read from its broad shape (this share of the height about): an eyelid is not a turn of the surface
const BROAD = 0.025;
// how far an owner lifts the other sheets' cuts off its ground, in reaches
const LIFT = 3;

/** A sheet's depth (mm from its own side, growing away from the viewer) and how squarely it faces the viewer, over its picture's box. */
interface Sheet { w: number; h: number; far: Float32Array; face: Float32Array }

function blurred(a: Float64Array, sigma: number): Float64Array {
  const r = Math.max(1, Math.round(3 * sigma));
  return a.map((_, i) => {
    let sum = 0, of = 0;
    for (let k = -r; k <= r; k++) { const g = Math.exp(-(k * k) / (2 * sigma * sigma)); sum += g * a[Math.min(a.length - 1, Math.max(0, i + k))]!; of += g; }
    return sum / of;
  });
}

/** `start(v)`: how far from the viewer the object begins in the row at `v` (0 the head, 1 the foot), NaN where nothing says. `limit(v)`: the
 *  farthest the sheet may stand there. Null: no reading. */
function sheetOf(view: View, run: number, height: number, start: (v: number) => number, limit: (v: number) => number): Sheet | null {
  if (!view.relief) return null;
  const { nx, ny, height: read, inside } = view.relief, w = nx + 1, h = ny + 1;
  const top = new Float64Array(h).fill(NaN), filled = Float32Array.from(read);
  for (let y = 0; y < h; y++) {
    const row: number[] = [];
    let last = -1;
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (inside[i]) { row.push(read[i]!); if (last < 0) filled.fill(read[i]!, y * w, i); last = x; } else if (last >= 0) filled[i] = read[y * w + last]!;
    }
    if (row.length) { row.sort((a, b) => a - b); top[y] = row[Math.floor(0.98 * (row.length - 1))]!; }
  }
  const rows = [...top.keys()].filter((y) => !Number.isNaN(top[y]!) && !Number.isNaN(start(y / ny)));
  if (rows.length < 8) return null;
  // (rows that say nothing take the nearest that does)
  const nearestRow = (y: number): number => rows.reduce((best, r) => (Math.abs(r - y) < Math.abs(best - y) ? r : best), rows[0]!);
  const about = Math.max(2, Math.round(STEADY * h));
  const steady = Float64Array.from({ length: h }, (_, y) => {
    const near: number[] = [];
    for (let k = Math.max(0, y - about); k <= Math.min(h - 1, y + about); k++) if (!Number.isNaN(top[k]!)) near.push(top[k]!);
    near.sort((a, b) => a - b);
    return near.length ? near[near.length >> 1]! : top[nearestRow(y)]!;
  });
  // (placed by one smooth line down the picture: a jump from row to row stripes the sheet)
  const placed = blurred(Float64Array.from({ length: h }, (_, y) => start(nearestRow(y) / ny) + run * steady[nearestRow(y)]!), Math.max(1, SOFT * h));
  const far = new Float32Array(w * h), cap = new Float64Array(h);
  for (let y = 0; y < h; y++) {
    const row: number[] = [];
    for (let x = 0; x < w; x++) { const i = y * w + x; far[i] = placed[y]! - run * filled[i]!; if (inside[i]) row.push(far[i]!); }
    row.sort((a, b) => a - b);
    cap[y] = row.length ? row[Math.floor(0.75 * (row.length - 1))]! + RUNAWAY * height : Infinity;
  }
  for (let y = 0; y < h; y++) if (cap[y] === Infinity) cap[y] = cap[nearestRow(y)]!;
  const soft = blurred(cap, 2);
  for (let y = 0; y < h; y++) {
    // (a front or back sheet stops at its limit; a flank goes on curving inwards, ever more slowly, since stopping there flat made a shelf)
    const least = limit(y / ny), flank = Number.isFinite(least), half = -least / LEAST, knee = -KNEE * half, end = -END * half;
    for (let x = 0; x < w; x++) {
      let f = Math.min(far[y * w + x]!, soft[y]!, flank ? Infinity : least);
      if (flank && f > knee && end > knee) f = knee + (end - knee) * Math.tanh((f - knee) / (end - knee));
      far[y * w + x] = f;
    }
  }
  // how squarely it faces: the slope of its broad shape
  const broad = Float32Array.from(far), about2 = Math.max(1, Math.round(BROAD * h)), row = new Float32Array(Math.max(w, h));
  const even = (start: number, stride: number, length: number): void => {
    let sum = 0;
    for (let k = 0; k < length; k++) row[k] = broad[start + k * stride]!;
    for (let k = -about2; k <= about2; k++) sum += row[Math.min(length - 1, Math.max(0, k))]!;
    for (let k = 0; k < length; k++) {
      broad[start + k * stride] = sum / (2 * about2 + 1);
      sum += row[Math.min(length - 1, k + about2 + 1)]! - row[Math.max(0, k - about2)]!;
    }
  };
  for (let turn = 0; turn < 2; turn++) {
    for (let y = 0; y < h; y++) even(y * w, 1, w);
    for (let x = 0; x < w; x++) even(x, w, h);
  }
  const face = new Float32Array(w * h), dx = (height * (view.w / view.h)) / nx, dz = height / ny;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const a = broad[y * w + Math.max(0, x - 2)]!, b = broad[y * w + Math.min(w - 1, x + 2)]!, c = broad[Math.max(0, y - 2) * w + x]!, d = broad[Math.min(h - 1, y + 2) * w + x]!;
    face[y * w + x] = 1 / Math.hypot(1, (b - a) / (4 * dx), (d - c) / (4 * dz));
  }
  return { w, h, far, face };
}

export interface Sheets {
  /** how near a sheet a place must be to be owned by it, mm */ reach: number;
  /** each sheet's cut at a place (mm behind it: positive inside), a flank's lifted where a front or back sheet owns, into `cuts`; returns how
   *  much the place is owned (0 to 1) */
  at(x: number, y: number, z: number, cuts: Float64Array): number;
  count: number;
  /** how flat the front face is out to its edges at a height (`v`: 0 the head, 1 the foot): 1 flat, so the corners there are square */
  flat(v: number): number;
}

/** The sheets of a job, or null when the front or the side has none (a line drawing, no reading, "Depth" at 0): then the block is carved. */
export function sheetsOf(job: Job, width: number, depth: number): Sheets | null {
  const { front, side, back, other, height, flip, deep } = job;
  if (!(deep > 0) || front.drawn || side.drawn || !front.relief || !side.relief) return null;
  const scale = deep / USUAL_DEPTH;
  /** the first and last object pixel of a view's row at `v`, as shares across; null: none */
  const span = (view: View, v: number): [number, number] | null => {
    const y = Math.min(view.h - 1, Math.max(0, Math.floor(v * view.h)));
    let a = 0, b = view.w - 1;
    while (a < view.w && !view.mask[y * view.w + a]) a++;
    while (b >= 0 && !view.mask[y * view.w + b]) b--;
    return a > b ? null : [a / view.w, (b + 1) / view.w];
  };
  /** front to back, what the side outline spans at `v` */
  const length = (v: number): [number, number] | null => { const s = span(side, v); return s && (flip ? [depth * (1 - s[1]), depth * (1 - s[0])] : [depth * s[0], depth * s[1]]); };
  /** the middle (X) and half width of the front outline at `v` */
  const across = (v: number): [number, number] | null => { const s = span(front, v); return s && [((s[0] + s[1]) / 2 - 0.5) * width, ((s[1] - s[0]) / 2) * width]; };
  const half = (v: number): number => across(v)?.[1] ?? NaN, free = (): number => Infinity;
  const least = (v: number): number => -LEAST * (across(v)?.[1] ?? width / 2);

  // each sheet with where a place falls on it and how far from its viewer that place is (`m`: the middle of the front outline there)
  type Placed = Sheet & { u(x: number, y: number): number; far_(x: number, y: number, m: number): number };
  const placed: Placed[] = [];
  const add = (sheet: Sheet | null, u: Placed["u"], far_: Placed["far_"]): void => { if (sheet) placed.push({ ...sheet, u, far_ }); };
  const along = (y: number): number => (flip ? (depth - y) / depth : y / depth), near = flip ? -1 : 1;
  add(sheetOf(front, FRONTAL * scale * width, height, (v) => length(v)?.[0] ?? NaN, free), (x) => (x + width / 2) / width, (_x, y) => y);
  if (back) add(sheetOf(back, FRONTAL * scale * width, height, (v) => { const l = length(v); return l ? depth - l[1] : NaN; }, free), (x) => (width / 2 - x) / width, (_x, y) => depth - y);
  const flank = FLANK * scale * width, frontal = placed.length;
  add(sheetOf(side, flank, height, (v) => -half(v), least), (_x, y) => along(y), (x, _y, m) => -near * (x - m));
  // (a flank without a picture of its own is the pictured one mirrored)
  add(sheetOf(other ?? side, flank, height, (v) => -half(v), least), (_x, y) => (other ? 1 - along(y) : along(y)), (x, _y, m) => near * (x - m));
  if (placed.length < 3) return null;

  const reach = REACH * width;
  const middles = Float64Array.from({ length: front.h }, (_, y) => across((y + 0.5) / front.h)?.[0] ?? NaN);
  for (let y = 1; y < front.h; y++) if (Number.isNaN(middles[y]!)) middles[y] = middles[y - 1]!;
  for (let y = front.h - 2; y >= 0; y--) if (Number.isNaN(middles[y]!)) middles[y] = middles[y + 1]!;
  // (a box's face stands as far forward near its edges as in its middle; a round thing's runs back)
  const face = placed[0]!;
  const flats = blurred(Float64Array.from({ length: front.h }, (_, y) => {
    const v = (y + 0.5) / front.h, a = across(v);
    if (!a || !length(v)) return 0;
    const at = (out: number): number => face.far[Math.round(v * (face.h - 1)) * face.w + Math.round(Math.min(1, Math.max(0, face.u(a[0] + out * a[1], 0))) * (face.w - 1))]!;
    const fall = (Math.max(at(-OUT), at(OUT)) - at(0)) / Math.max(1e-6, a[1]);
    return Math.min(1, Math.max(0, (ROUNDED - fall) / (ROUNDED - SQUARE)));
  }), Math.max(1, 0.015 * front.h));
  return {
    reach, count: placed.length,
    flat: (v) => flats[Math.min(front.h - 1, Math.max(0, Math.floor(v * front.h)))]!,
    at(x, y, z, cuts) {
      const v = Math.min(1, Math.max(0, (height - z) / height)), m = middles[Math.min(front.h - 1, Math.floor(v * front.h))] || 0;
      let owned = 0;
      for (let s = 0; s < placed.length; s++) {
        const p = placed[s]!, col = Math.min(p.w - 1.001, Math.max(0, p.u(x, y) * (p.w - 1))), row = Math.min(p.h - 1.001, v * (p.h - 1));
        const x0 = Math.floor(col), y0 = Math.floor(row), fx = col - x0, fy = row - y0, i = y0 * p.w + x0;
        const read = (a: Float32Array): number => (a[i]! * (1 - fx) + a[i + 1]! * fx) * (1 - fy) + (a[i + p.w]! * (1 - fx) + a[i + p.w + 1]! * fx) * fy;
        const g = p.far_(x, y, m) - read(p.far), t = Math.min(1, Math.max(0, (read(p.face) - FROM) / (WHOLLY - FROM)));
        cuts[s] = g;
        // (a front or back sheet's cut always stands. It owns the ground at and just behind it, where it faces its viewer: a flank's cut is
        // lifted off that ground, so that the side picture never breaks through what the front one saw)
        if (s < frontal) owned = Math.max(owned, t * t * (3 - 2 * t) * Math.max(0, 1 - Math.max(0, g) / reach));
      }
      for (let s = frontal; s < placed.length; s++) cuts[s] = cuts[s]! + LIFT * reach * owned;
      return owned;
    },
  };
}

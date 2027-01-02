// A picture of a carved panel made into a solid relief (`dec_scan3d`). Pure: pixels in, triangles out.
// The depth is a guess from light and shade (bright stands out, dark is cut in): one picture holds no measure of depth.

import { filtered, NO_FILTERS, type Filters } from "./filters.ts";
import { cleaned, shadows, carvedLines } from "./detail.ts";
import { netOf, CLOSE } from "./tin.ts";

export interface Pixels { data: Uint8ClampedArray; w: number; h: number }
/** The panel found in the picture: its box in the picture's pixels, and which pixels of the box are panel (1). */
export interface Found { box: [number, number, number, number]; mask: Uint8Array }

/** The plain background round the panel is what can be reached from the picture's border in nearly the border's colour. */
export function findPanel({ data, w, h }: Pixels): Found {
  const n = w * h, border: number[] = [];
  for (let x = 0; x < w; x++) border.push(x, (h - 1) * w + x);
  for (let y = 1; y < h - 1; y++) border.push(y * w, y * w + w - 1);
  const ground = [0, 1, 2].map((c) => border.map((i) => data[4 * i + c]!).sort((a, b) => a - b)[border.length >> 1]!);
  const like = (i: number): boolean => Math.hypot(data[4 * i]! - ground[0]!, data[4 * i + 1]! - ground[1]!, data[4 * i + 2]! - ground[2]!) < 36;
  const out = new Uint8Array(n), stack: number[] = [];
  const reach = (i: number): void => { if (!out[i] && like(i)) { out[i] = 1; stack.push(i); } };
  border.forEach(reach);
  while (stack.length) {
    const i = stack.pop()!, x = i % w;
    if (x > 0) reach(i - 1);
    if (x < w - 1) reach(i + 1);
    if (i >= w) reach(i - w);
    if (i < n - w) reach(i + w);
  }
  // the largest thing left is the panel: a thin shadow line or a speck is not
  const seen = new Uint8Array(n);
  let best: number[] = [];
  for (let s = 0; s < n; s++) {
    if (out[s] || seen[s]) continue;
    const part = [s]; seen[s] = 1;
    for (let k = 0; k < part.length; k++) {
      const i = part[k]!, x = i % w;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < n && !out[j] && !seen[j]) { seen[j] = 1; part.push(j); }
    }
    if (part.length > best.length) best = part;
  }
  if (best.length < n * 0.05) return { box: [0, 0, w, h], mask: new Uint8Array(n).fill(1) }; // (no plain background: the whole picture)
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (const i of best) { const x = i % w, y = (i / w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  // carving left outside means the "background" was the wood round it (a dark photo): nothing is cut then
  if (leftOut(data, w, h, [x0, y0, bw, bh]) > LEFT_OUT) return { box: [0, 0, w, h], mask: new Uint8Array(n).fill(1) };
  const mask = new Uint8Array(bw * bh);
  if (best.length > bw * bh * 0.96) mask.fill(1); // (a rectangle, but for a ragged edge)
  else for (const i of best) mask[(((i / w) | 0) - y0) * bw + (i % w) - x0] = 1;
  return { box: [x0, y0, bw, bh], mask };
}

// how much of the photo's busy parts a cut may leave outside it
const LEFT_OUT = 0.06;
/** The share of the photo's busy patches (as busy as most within the box, or near it) that lie wholly outside the box. */
function leftOut(data: Uint8ClampedArray, w: number, h: number, [bx, by, bw, bh]: Found["box"]): number {
  const side = Math.ceil(Math.max(w, h) / 64), busy: number[] = [], within: boolean[] = [];
  const grey = (p: number): number => 0.2 * data[p]! + 0.7 * data[p + 1]! + 0.1 * data[p + 2]!;
  for (let y0 = 0; y0 + side <= h; y0 += side) for (let x0 = 0; x0 + side <= w; x0 += side) {
    let sum = 0, count = 0;
    for (let y = y0; y < y0 + side - 1; y += 2) for (let x = x0; x < x0 + side - 1; x += 2) {
      const p = 4 * (y * w + x);
      sum += Math.abs(grey(p) - grey(p + 4)) + Math.abs(grey(p) - grey(p + 4 * w)); count++;
    }
    busy.push(sum / Math.max(1, count));
    within.push(x0 + side > bx - side && x0 < bx + bw + side && y0 + side > by - side && y0 < by + bh + side);
  }
  const inner = busy.filter((_, k) => within[k]).sort((a, b) => a - b), usual = inner[inner.length >> 1] ?? 0;
  let all = 0, out = 0;
  busy.forEach((v, k) => { if (v > 0.6 * usual && v > 3) { all++; if (!within[k]) out++; } });
  return out / Math.max(1, all);
}

/** The mean over a square of side 2r+1 round each point (the edge's value carried on past the edge). */
export function blur(a: Float32Array, w: number, h: number, r: number): Float32Array {
  const pass = (from: Float32Array, count: number, length: number, step: number, next: number): Float32Array => {
    const to = new Float32Array(from.length);
    for (let line = 0; line < count; line++) {
      const at = (k: number): number => from[line * next + Math.min(length - 1, Math.max(0, k)) * step]!;
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += at(k);
      for (let k = 0; k < length; k++) { to[line * next + k * step] = sum / (2 * r + 1); sum += at(k + r + 1) - at(k - r); }
    }
    return to;
  };
  return r < 1 ? a : pass(pass(a, h, w, 1, w), w, h, w, 1);
}

/** The cleaned fine detail last worked out for each picture: it takes a moment, and most changes to the panel leave it as it is. */
const fines = new WeakMap<Pixels, { key: string; fine: Float32Array }>();
function fineOf(picture: Pixels, key: string, form: Float32Array, light: Float32Array, inside: Uint8Array, w: number, h: number): Float32Array {
  const held = fines.get(picture);
  if (held?.key === key) return held.fine;
  const broad = blur(form, w, h, Math.max(1, Math.round(Math.max(w, h) / 400))), dark = shadows(light, w, h);
  // (only in and beside the photo's shadows: on an open face there is nothing to add but grain)
  const fine = cleaned(form.map((v, i) => v - broad[i]!), inside, w, h).map((v, i) => v * dark[i]!);
  fines.set(picture, { key, fine });
  return fine;
}

/** The panel sampled on a grid of cells: a height (from 0; 1 is the depth asked for) and whether it is panel, at each corner of a cell. */
export interface Relief { nx: number; ny: number; height: Float32Array; inside: Uint8Array; /** where Mesh detail was brushed up or down, -1 to 1 */ mesh?: Float32Array }

/** What the depth model says of the panel's box: a number for each of its points, larger is nearer, in no unit (`depth.ts`). */
export interface Depth { data: Float32Array; w: number; h: number }

/** `a` set so that the panel's points run from 0 to 1, but for the lowest and highest `tail` of them; outside the panel 0. */
function levelled(a: Float32Array, inside: Uint8Array, tail = 0.02): Float32Array {
  const sorted = a.filter((_, i) => inside[i] === 1).sort();
  const lo = sorted[Math.floor(sorted.length * tail)] ?? 0, hi = sorted[Math.floor((sorted.length - 1) * (1 - tail))] ?? 1;
  return a.map((v, i) => (inside[i] ? Math.min(1, Math.max(0, (v - lo) / Math.max(1e-6, hi - lo))) : 0));
}

/** The relief within each area `boost` times as deep, the broad shape as it is: what differs from the mean of the panel's points round
 *  about is scaled. Nothing is squeezed to fit, so heights may pass 1; the lowest point of the panel is 0. */
function boosted(a: Float32Array, inside: Uint8Array, w: number, h: number, r: number, boost: number): Float32Array {
  const sum = blur(a.map((v, i) => (inside[i] ? v : 0)), w, h, r), count = blur(Float32Array.from(inside), w, h, r);
  const out = a.map((v, i) => { const broad = sum[i]! / Math.max(1e-6, count[i]!); return broad + boost * (v - broad); });
  let low = Infinity;
  for (let i = 0; i < out.length; i++) if (inside[i]) low = Math.min(low, out[i]!);
  return out.map((v, i) => (inside[i] ? v - low : 0));
}

/** The model's depth at each corner of the grid, any overall slant taken out: the panel is flat, and a slant is the model's guess about a room. */
function sampled({ data, w, h }: Depth, nx: number, ny: number, inside: Uint8Array): Float32Array {
  const out = new Float32Array((nx + 1) * (ny + 1));
  const m = [0, 0, 0, 0, 0, 0, 0, 0, 0], v = [0, 0, 0]; // (the plane of least squares through the panel's points: m p = v)
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const x = (i / nx) * (w - 1), y = (j / ny) * (h - 1), x0 = Math.min(w - 2, Math.floor(x)), y0 = Math.min(h - 2, Math.floor(y)), fx = x - x0, fy = y - y0, at = y0 * w + x0;
    const d = (data[at]! * (1 - fx) + data[at + 1]! * fx) * (1 - fy) + (data[at + w]! * (1 - fx) + data[at + w + 1]! * fx) * fy;
    const k = j * (nx + 1) + i;
    out[k] = d;
    if (!inside[k]) continue;
    const row = [i / nx - 0.5, j / ny - 0.5, 1];
    for (let a = 0; a < 3; a++) { v[a]! += row[a]! * d; for (let b = 0; b < 3; b++) m[3 * a + b]! += row[a]! * row[b]!; }
  }
  const det = (q: number[]): number => q[0]! * (q[4]! * q[8]! - q[5]! * q[7]!) - q[1]! * (q[3]! * q[8]! - q[5]! * q[6]!) + q[2]! * (q[3]! * q[7]! - q[4]! * q[6]!);
  const whole = det(m);
  if (Math.abs(whole) < 1e-9) return out;
  const [a, b, c] = [0, 1, 2].map((col) => det(m.map((q, i) => (i % 3 === col ? v[(i / 3) | 0]! : q))) / whole) as [number, number, number];
  return out.map((d, k) => d - (a * ((k % (nx + 1)) / nx - 0.5) + b * (((k / (nx + 1)) | 0) / ny - 0.5) + c));
}

export function reliefOf(picture: Pixels, found: Found, long: number, smoothing: number, depth: Depth | null = null, detail = 0, boost = 1, filters: Filters = NO_FILTERS, carved = 0, calm = false): Relief {
  const [bx, by, bw, bh] = found.box;
  const k = Math.min(1, long / Math.max(bw, bh));
  const nx = Math.max(2, Math.round(bw * k)), ny = Math.max(2, Math.round(bh * k)), w = nx + 1, n = w * (ny + 1);
  const light = new Float32Array(n), inside = new Uint8Array(n);
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    // the mean of the picture's pixels round this corner
    const cx = (i / nx) * (bw - 1), cy = (j / ny) * (bh - 1), half = 0.5 / k;
    let sum = 0, count = 0;
    for (let y = Math.max(0, Math.floor(cy - half + 0.5)); y <= Math.min(bh - 1, Math.floor(cy + half)); y++) for (let x = Math.max(0, Math.floor(cx - half + 0.5)); x <= Math.min(bw - 1, Math.floor(cx + half)); x++) {
      const p = 4 * ((by + y) * picture.w + bx + x);
      sum += 0.2126 * picture.data[p]! + 0.7152 * picture.data[p + 1]! + 0.0722 * picture.data[p + 2]!; count++;
    }
    const at = j * w + i;
    light[at] = count ? sum / count / 255 : 0;
    inside[at] = found.mask[Math.round(cy) * bw + Math.round(cx)]!;
  }
  const side = Math.max(nx, ny);
  let height: Float32Array = new Float32Array(n);
  // (the light's own guess at the shape: not needed once the model's depth is in, but for Fine detail)
  if (!depth || detail > 0) {
    // form is the light over a few pixels, less half of the light over a wide patch (so a side lit more than the other does not stand higher); grain is what is finer than the form
    // (with a model's depth this is only for Fine detail, which wants a narrow brush: the light as sharp as it is)
    const near = blur(light, w, ny + 1, depth ? 1 : Math.max(1, Math.round(side / 160))), wide = blur(light, w, ny + 1, Math.round(side / 12));
    const grain = 0.5 * (1 - smoothing);
    for (let i = 0; i < n; i++) height[i] = near[i]! - 0.5 * wide[i]! + grain * (light[i]! - near[i]!);
    if (!depth) height = blur(height, w, ny + 1, Math.round(smoothing * side / 200));
    height = levelled(height, inside);
  }
  if (depth) {
    // the shape is the model's alone, nothing of it cut off at the top or the bottom; `detail` adds back the light's finer part, which finds fine
    // lines but also makes bumps of highlights and shadows
    let model = levelled(sampled(depth, nx, ny, inside), inside, 0);
    if (detail > 0) {
      const fine = fineOf(picture, `${found.box.join()} ${nx} ${ny} ${smoothing}`, height, light, inside, w, ny + 1);
      const heed = calm ? carvingOf(model, w, ny + 1) : null;
      model = model.map((d, i) => d + 0.5 * detail * fine[i]! * (heed ? heed[i]! : 1));
    }
    height = boosted(filtered(model, inside, w, ny + 1, filters), inside, w, ny + 1, Math.round(side / 30), boost);
  } else height = filtered(height, inside, w, ny + 1, filters);
  // Smooth all last, so that it smooths everything (with a model's depth; without one the light was smoothed above)
  if (depth && smoothing > 0) {
    const r = Math.round(smoothing * side / 200), sum = blur(blur(height.map((v, i) => (inside[i] ? v : 0)), w, ny + 1, r), w, ny + 1, r), count = blur(blur(Float32Array.from(inside), w, ny + 1, r), w, ny + 1, r);
    height = height.map((v, i) => (inside[i] ? sum[i]! / Math.max(1e-6, count[i]!) : v));
  }
  if (depth && carved > 0) height = incised(height, linesOf(picture, `${found.box.join()} ${nx} ${ny}`, light, w, ny + 1), inside, carved);
  return { nx, ny, height, inside };
}

// how much the model's depth must vary near a point for it to count as carving, from hardly to wholly; and the share of Fine detail left on flat ground
const FLAT = 0.008, CARVING = 0.025, LEFT_FLAT = 0.1;
/** How far Fine detail is heeded at each point: wholly on the carving, little on flat ground, where the light's finer part is the wood's grain. */
function carvingOf(model: Float32Array, w: number, h: number): Float32Array {
  const r = Math.max(2, Math.round((Math.max(w, h) - 1) / 90)), mean = blur(model, w, h, r);
  const busy = blur(model.map((d, i) => Math.abs(d - mean[i]!)), w, h, r);
  return busy.map((v) => { const k = Math.min(1, Math.max(0, (v - FLAT) / (CARVING - FLAT))); return LEFT_FLAT + (1 - LEFT_FLAT) * k * k * (3 - 2 * k); });
}

const grooves = new WeakMap<Pixels, { key: string; lines: Float32Array }>();
function linesOf(picture: Pixels, key: string, light: Float32Array, w: number, h: number): Float32Array {
  let made = grooves.get(picture);
  if (made?.key !== key) grooves.set(picture, (made = { key, lines: carvedLines(light, w, h) }));
  return made.lines;
}
// how deep a line is cut at 100%, as a share of the depth; and how far over the ground the carving begins
const INCISED = 0.045, OVER = 0.03, WHOLLY = 0.1;
/** The lines cut into the carving. The flat ground (the lowest third or so) is left alone, or the wood's grain would be cut into it. */
function incised(height: Float32Array, lines: Float32Array, inside: Uint8Array, amount: number): Float32Array {
  const sorted = height.filter((_, i) => inside[i]).sort(), ground = sorted[Math.floor(sorted.length * 0.3)] ?? 0;
  return height.map((v, i) => (inside[i] ? v - amount * INCISED * lines[i]! * Math.min(1, Math.max(0, (v - ground - OVER) / WHOLLY)) : v));
}

/** How far the surface may leave the heights where cells are joined, as a share of the depth asked for; and the longest side of a joined stretch. */
const LOOSE = 0.004, LARGEST = 16;

/** A closed surface: x to the picture's right, y to its top, z out of it, millimetres, standing on z = 0 and centred. `uv` is each corner's place in the panel's picture. */
export interface PanelMesh { positions: Float32Array; uvs: Float32Array; triangles: Uint32Array }

export function panelMesh(r: Relief, width: number, depth: number, thickness: number, limit = 0): PanelMesh {
  const { nx, ny } = r, w = nx + 1;
  const cell = new Uint8Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * w + i; cell[j * nx + i] = r.inside[a]! + r.inside[a + 1]! + r.inside[a + w]! + r.inside[a + w + 1]! >= 3 ? 1 : 0; }
  const on = (i: number, j: number): boolean => i >= 0 && j >= 0 && i < nx && j < ny && cell[j * nx + i] === 1;
  // two cells touching only at a corner would leave the surface pinched there: one of the other two is filled
  for (let again = true; again;) {
    again = false;
    for (let j = 0; j + 1 < ny; j++) for (let i = 0; i + 1 < nx; i++) {
      if (on(i, j) === on(i + 1, j + 1) && on(i + 1, j) === on(i, j + 1) && on(i, j) !== on(i + 1, j)) { cell[on(i, j) ? j * nx + i + 1 : j * nx + i] = 1; again = true; }
    }
  }
  const whole = cell.every((c) => c === 1);
  // a whole rectangle's triangles are placed by the shape itself; one cut to an outline keeps to the grid
  if (limit && whole) return netted(r, limit, width, depth, thickness);
  // flat stretches take larger cells; if that is still too many triangles for `limit`, the surface is let stray further
  for (let loose = limit ? LOOSE : -1, largest = limit ? Math.min(LARGEST, sizeFor(r, limit)) : LARGEST; ; loose *= 1.7, largest *= 1.25) {
    const mesh = triangulated(r, on, whole, loose, width, depth, thickness, largest);
    if (!limit || loose > 1 || mesh.triangles.length / 3 <= limit) return mesh;
  }
}

// the share of `limit` that even triangles over the whole panel may take; the rest goes where the shape needs more
const EVEN = 0.6;
/** The longest side, in cells, a triangle may have where the shape asks for nothing: it follows Mesh detail, or flat places stay coarse at any setting. */
const sizeFor = ({ nx, ny }: Relief, limit: number): number => Math.max(2, Math.ceil(Math.sqrt((2 * nx * ny) / (EVEN * limit))));
// above this many triangles the surface is followed more closely too
const FOLLOWS = 165000;

/** The closed surface over a whole rectangle with its top as a net of triangles (`tin.ts`), no more than `limit` in all. */
function netted(r: Relief, limit: number, width: number, depth: number, thickness: number): PanelMesh {
  const { nx, ny } = r, w = nx + 1, step = width / nx, tall = step * ny;
  const net = netOf(r.height, nx, ny, limit, { size: sizeFor(r, limit), close: CLOSE * Math.min(1, FOLLOWS / limit), finer: r.mesh });
  const positions: number[] = [], uvs: number[] = [], triangles: number[] = [];
  const made = new Int32Array(2 * w * (ny + 1)).fill(-1);
  const corner = (i: number, j: number, top: boolean): number => {
    const key = 2 * (j * w + i) + (top ? 1 : 0);
    if (made[key]! < 0) {
      made[key] = positions.length / 3;
      positions.push(i * step - width / 2, tall / 2 - j * step, top ? thickness + depth * r.height[j * w + i]! : 0);
      uvs.push(i / nx, j / ny);
    }
    return made[key]!;
  };
  for (const p of net.triangles) triangles.push(corner(p % w, (p / w) | 0, true));
  // the points of the net on the panel's edge, in order round it
  const rim: [number, number][] = [];
  const add = (i: number, j: number): void => { if (made[2 * (j * w + i) + 1]! >= 0) rim.push([i, j]); };
  for (let i = 0; i < nx; i++) add(i, 0);
  for (let j = 0; j < ny; j++) add(nx, j);
  for (let i = nx; i > 0; i--) add(i, ny);
  for (let j = ny; j > 0; j--) add(0, j);
  const back = rim.map(([i, j]) => corner(i, j, false)), middle = positions.length / 3;
  positions.push(0, 0, 0); uvs.push(0.5, 0.5);
  rim.forEach(([i, j], k) => {
    const n = (k + 1) % rim.length, [ni, nj] = rim[n]!;
    const a = corner(i, j, true), b = corner(ni, nj, true);
    triangles.push(a, b, back[n]!, a, back[n]!, back[k]!, middle, back[k]!, back[n]!);
  });
  return { positions: Float32Array.from(positions), uvs: Float32Array.from(uvs), triangles: Uint32Array.from(triangles) };
}

/** A stretch of the grid's cells meshed as one. */
type Leaf = [x0: number, y0: number, x1: number, y1: number];

/** The stretches the cells `on` are meshed in: each cell by itself (`loose` below 0), else quartered until every height within is within `loose` of
 *  the flat stretch through its corners. */
function leavesOf({ nx, ny, height, mesh }: Relief, on: (i: number, j: number) => boolean, loose: number, largest: number): Leaf[] {
  const w = nx + 1, leaves: Leaf[] = [];
  if (loose < 0) {
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (on(i, j)) leaves.push([i, j, i + 1, j + 1]);
    return leaves;
  }
  const flat = (x0: number, y0: number, x1: number, y1: number): boolean => {
    for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) if (!on(i, j)) return false;
    if (x1 - x0 === 1 && y1 - y0 === 1) return true;
    const finer = mesh ? 4 ** mesh[((y0 + y1) >> 1) * w + ((x0 + x1) >> 1)]! : 1;
    if (Math.max(x1 - x0, y1 - y0) > largest / finer) return false;
    const a = height[y0 * w + x0]!, b = height[y0 * w + x1]!, c = height[y1 * w + x0]!, d = height[y1 * w + x1]!;
    if (Math.abs(a + d - b - c) / 4 > loose / finer) return false;
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
      const u = (i - x0) / (x1 - x0), v = (j - y0) / (y1 - y0);
      if (Math.abs(height[j * w + i]! - ((a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v)) > loose / finer) return false;
    }
    return true;
  };
  const split = (x0: number, y0: number, x1: number, y1: number): void => {
    if (flat(x0, y0, x1, y1)) { leaves.push([x0, y0, x1, y1]); return; }
    if (x1 - x0 === 1 && y1 - y0 === 1) return; // (a cell that is not panel)
    const xs = x1 - x0 > 1 ? [x0, (x0 + x1) >> 1, x1] : [x0, x1], ys = y1 - y0 > 1 ? [y0, (y0 + y1) >> 1, y1] : [y0, y1];
    for (let b = 0; b + 1 < ys.length; b++) for (let a = 0; a + 1 < xs.length; a++) split(xs[a]!, ys[b]!, xs[a + 1]!, ys[b + 1]!);
  };
  // (room for stretches larger than usual where fewer triangles were asked for)
  const most = mesh ? 4 * LARGEST : LARGEST;
  for (let j = 0; j < ny; j += most) for (let i = 0; i < nx; i += most) split(i, j, Math.min(nx, i + most), Math.min(ny, j + most));
  return leaves;
}

/** The closed surface over these cells. Every corner of a stretch that lies on a neighbour's side is a corner of the neighbour's triangles too,
 *  so nothing is left open where large cells meet small ones. */
function triangulated(r: Relief, on: (i: number, j: number) => boolean, whole: boolean, loose: number, width: number, depth: number, thickness: number, largest: number): PanelMesh {
  const { nx, ny } = r, w = nx + 1, step = width / nx, tall = step * ny;
  const leaves = leavesOf(r, on, loose, largest);
  const used = new Uint8Array(w * (ny + 1));
  for (const [x0, y0, x1, y1] of leaves) used[y0 * w + x0] = used[y0 * w + x1] = used[y1 * w + x0] = used[y1 * w + x1] = 1;
  const positions: number[] = [], uvs: number[] = [], triangles: number[] = [];
  const made = new Int32Array(2 * w * (ny + 1)).fill(-1);
  const point = (i: number, j: number, z: number): number => { positions.push(i * step - width / 2, tall / 2 - j * step, z); uvs.push(i / nx, j / ny); return positions.length / 3 - 1; };
  const corner = (i: number, j: number, top: boolean): number => {
    const key = 2 * (j * w + i) + (top ? 1 : 0);
    if (made[key]! < 0) made[key] = point(i, j, top ? thickness + depth * r.height[j * w + i]! : 0);
    return made[key]!;
  };
  const quad = (a: number, b: number, c: number, d: number): void => { triangles.push(a, b, c, a, c, d); };
  for (const [x0, y0, x1, y1] of leaves) {
    // the corners round the stretch: down its left side, along the bottom, up the right and back along the top
    const ring: [number, number][] = [];
    for (let j = y0; j < y1; j++) if (used[j * w + x0]) ring.push([x0, j]);
    for (let i = x0; i < x1; i++) if (used[y1 * w + i]) ring.push([i, y1]);
    for (let j = y1; j > y0; j--) if (used[j * w + x1]) ring.push([x1, j]);
    for (let i = x1; i > x0; i--) if (used[y0 * w + i]) ring.push([i, y0]);
    const faces = (top: boolean): void => {
      const at = ring.map(([i, j]) => corner(i, j, top));
      if (at.length === 4) { if (top) quad(at[0]!, at[1]!, at[2]!, at[3]!); else quad(at[0]!, at[3]!, at[2]!, at[1]!); return; }
      // (more corners than four: a fan from the middle)
      const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
      const h = (r.height[Math.floor(my) * w + Math.floor(mx)]! + r.height[Math.floor(my) * w + Math.ceil(mx)]! + r.height[Math.ceil(my) * w + Math.floor(mx)]! + r.height[Math.ceil(my) * w + Math.ceil(mx)]!) / 4;
      const middle = point(mx, my, top ? thickness + depth * h : 0);
      at.forEach((a, k) => { const b = at[(k + 1) % at.length]!; if (top) triangles.push(middle, a, b); else triangles.push(middle, b, a); });
    };
    faces(true);
    if (!whole) faces(false);
    // a wall under each piece of the rim with no panel beyond it
    ring.forEach((p, k) => {
      const q = ring[(k + 1) % ring.length]!;
      const open = p[0] === x0 && q[0] === x0 ? !on(x0 - 1, p[1]) : p[1] === y1 && q[1] === y1 ? !on(p[0], y1) : p[0] === x1 && q[0] === x1 ? !on(x1, q[1]) : !on(q[0], y0 - 1);
      if (open) quad(corner(q[0], q[1], true), corner(p[0], p[1], true), corner(p[0], p[1], false), corner(q[0], q[1], false));
    });
  }
  if (whole) { // (a rectangle's back is a fan from its middle: as many triangles as its rim, not as its face)
    const rim: number[] = [];
    const add = (i: number, j: number): void => { if (used[j * w + i]) rim.push(corner(i, j, false)); };
    for (let i = 0; i < nx; i++) add(i, 0);
    for (let j = 0; j < ny; j++) add(nx, j);
    for (let i = nx; i > 0; i--) add(i, ny);
    for (let j = ny; j > 0; j--) add(0, j);
    const middle = positions.length / 3;
    positions.push(0, 0, 0); uvs.push(0.5, 0.5);
    rim.forEach((a, k) => triangles.push(middle, a, rim[(k + 1) % rim.length]!));
  }
  return { positions: Float32Array.from(positions), uvs: Float32Array.from(uvs), triangles: Uint32Array.from(triangles) };
}

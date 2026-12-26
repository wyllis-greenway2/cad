// Repeated shape for the Scan screen (`dec_scan_repeat`): one copy is boxed, the other copies are found, and they are combined into one
// only if that is shown to help: the others together must predict a left-out copy better than one other copy does. Nothing is made
// symmetrical. Pure.
import { traceFilled, type LineResult } from "./linetrace.ts";

export type CopyBox = [number, number, number, number]; // left, top, width, height, the picture's pixels
export interface GreyImage { data: Uint8Array; w: number; h: number }
export interface RepeatResult extends LineResult {
  /** every copy found, the boxed one first; `used`: not left out by hand */
  copies: { box: CopyBox; used: boolean }[];
  combined: boolean;
  /** why they were not combined */
  why: "few" | "disagree" | null;
  /** how many went in */
  count: number;
  one: GreyImage;
  unit: GreyImage;
}
type Photo = { data: Uint8ClampedArray; w: number; h: number };

/** Fewer than this and there is nothing to combine: two halves averaged only blur each other. */
const LEAST = 4;

function greyOf(photo: Photo): Float32Array {
  const g = new Float32Array(photo.w * photo.h), d = photo.data;
  for (let i = 0; i < g.length; i++) g[i] = 0.299 * d[4 * i]! + 0.587 * d[4 * i + 1]! + 0.114 * d[4 * i + 2]!;
  return g;
}

function at(g: Float32Array, W: number, H: number, x: number, y: number): number {
  const cx = Math.max(0, Math.min(W - 1.001, x)), cy = Math.max(0, Math.min(H - 1.001, y)), x0 = cx | 0, y0 = cy | 0, fx = cx - x0, fy = cy - y0, i = y0 * W + x0;
  return (g[i]! * (1 - fx) + g[i + 1]! * fx) * (1 - fy) + (g[i + W]! * (1 - fx) + g[i + W + 1]! * fx) * fy;
}

/** The mean taken off and the length made one, so that two of them multiply to their correlation. */
function unitVector(a: Float32Array): Float32Array {
  let m = 0;
  for (const v of a) m += v;
  m /= a.length;
  let q = 0;
  for (let i = 0; i < a.length; i++) { a[i] = a[i]! - m; q += a[i]! * a[i]!; }
  q = Math.sqrt(q) || 1;
  for (let i = 0; i < a.length; i++) a[i] = a[i]! / q;
  return a;
}
const dot = (a: Float32Array, b: Float32Array): number => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]! * b[i]!; return s; };

/** The places that look like the boxed one, the boxed one first. */
export function findCopies(photo: Photo, box: CopyBox): CopyBox[] {
  const { w: W, h: H } = photo, [bx, by, w, h] = box, g = greyOf(photo);
  const step = Math.max(1, Math.floor(Math.max(w, h) / 24)), stride = Math.max(1, Math.floor(Math.min(w, h) / 16));
  const offsets: [number, number][] = [];
  for (let y = step / 2; y < h; y += step) for (let x = step / 2; x < w; x += step) offsets.push([x, y]);
  const patch = new Float32Array(offsets.length);
  const look = (x: number, y: number): Float32Array => { offsets.forEach(([u, v], i) => { patch[i] = at(g, W, H, x + u, y + v); }); return unitVector(patch); };
  // Matching takes brightness and contrast out, so a faint line on blank paper, or one hard edge beside it, can look like a copy. A copy must
  // also have detail where the boxed one has it: in each ninth of the box that is busy there.
  const ninth = offsets.map(([u, v]) => Math.min(2, Math.floor(3 * u / w)) + 3 * Math.min(2, Math.floor(3 * v / h)));
  const detail = (x: number, y: number): number[] => {
    const n = Array(9).fill(0) as number[], sum = [...n], sq = [...n];
    offsets.forEach(([u, v], i) => { const k = ninth[i]!, q = at(g, W, H, x + u, y + v); n[k]!++; sum[k]! += q; sq[k]! += q * q; });
    return n.map((c, k) => Math.sqrt(Math.max(0, sq[k]! / (c || 1) - (sum[k]! / (c || 1)) ** 2)));
  };
  const boxed = detail(bx, by), busy = boxed.filter((d) => d > 8).length;
  const alike = (x: number, y: number): boolean => detail(x, y).filter((d, k) => boxed[k]! > 8 && d > 0.4 * boxed[k]!).length >= 0.85 * busy;
  /** The places that look like `want`, the boxed one first. */
  const search = (want: Float32Array): { x: number; y: number }[] => {
    const hits: { x: number; y: number; s: number }[] = [];
    for (let y = 0; y + h <= H; y += stride) for (let x = 0; x + w <= W; x += stride) { const s = dot(want, look(x, y)); if (s > 0.42) hits.push({ x, y, s }); }
    hits.sort((a, b) => b.s - a.s);
    const kept: { x: number; y: number }[] = [{ x: bx, y: by }];
    for (const q of hits) {
      if (kept.length >= 60) break;
      if (kept.some((k) => Math.abs(k.x - q.x) < 0.7 * w && Math.abs(k.y - q.y) < 0.7 * h)) continue;
      let best = q.s, px = q.x, py = q.y;
      for (let dy = -stride; dy <= stride; dy++) for (let dx = -stride; dx <= stride; dx++) { const s = dot(want, look(q.x + dx, q.y + dy)); if (s > best) { best = s; px = q.x + dx; py = q.y + dy; } }
      if (best > 0.47 && alike(px, py)) kept.push({ x: px, y: py });
    }
    return kept;
  };
  let kept = search(look(bx, by).slice());
  // once more with the average of what was found, which carries less of one copy's light and wear: it finds more of them
  if (kept.length >= 3) {
    const sum = new Float32Array(offsets.length);
    for (const k of kept) look(k.x, k.y).forEach((v, i) => { sum[i] = sum[i]! + v; });
    kept = search(unitVector(sum));
  }
  return kept.map((k): CopyBox => [k.x, k.y, w, h]);
}

/** Pixel by pixel the middle value, so that one odd copy cannot drag the result. */
function middle(list: Float32Array[]): Float32Array {
  const n = list.length, v = new Float64Array(n), out = new Float32Array(list[0]!.length);
  for (let i = 0; i < out.length; i++) {
    for (let j = 0; j < n; j++) v[j] = list[j]![i]!;
    v.sort();
    out[i] = (v[(n - 1) >> 1]! + v[n >> 1]!) / 2;
  }
  return out;
}

/** How sharply the tone changes: it cares less than the tone about which side the light is on. */
function edges(a: Float32Array, w: number, h: number): Float32Array {
  const out = new Float32Array((w - 2) * (h - 2));
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; out[(y - 1) * (w - 2) + x - 1] = Math.hypot(a[i + 1]! - a[i - 1]!, a[i + w]! - a[i - w]!); }
  return unitVector(out);
}

function image(a: Float32Array, w: number, h: number): GreyImage {
  const sorted = Float32Array.from(a).sort(), lo = sorted[(a.length * 0.01) | 0]!, hi = sorted[(a.length * 0.99) | 0]!;
  return { data: Uint8Array.from(a, (v) => Math.max(0, Math.min(255, (v - lo) / (hi - lo || 1) * 255))), w, h };
}

/** The copies lined up, tested and (when the test says so) combined, and the outlines of what came of it. */
export function combineCopies(photo: Photo, found: CopyBox[], removed: readonly number[], dark: number): RepeatResult {
  const { w: W, h: H } = photo, [, , w, h] = found[0]!, g = greyOf(photo);
  const R = Math.max(1, Math.min(4, Math.round(200 / Math.max(w, h)))), PW = w * R, PH = h * R;
  const full = (x: number, y: number): Float32Array => { const a = new Float32Array(PW * PH); for (let v = 0; v < PH; v++) for (let u = 0; u < PW; u++) a[v * PW + u] = at(g, W, H, x + u / R, y + v / R); return unitVector(a); };
  const some = (x: number, y: number): Float32Array => { const a = new Float32Array(Math.ceil(PW / 3) * Math.ceil(PH / 3)); let n = 0; for (let v = 0; v < PH; v += 3) for (let u = 0; u < PW; u += 3) a[n++] = at(g, W, H, x + u / R, y + v / R); return unitVector(a); };
  const used = found.map((_, i) => i === 0 || !removed.includes(i));
  const places = found.filter((_, i) => used[i]).map((b) => ({ x: b[0], y: b[1] }));
  // lined up: each nudged by half pixels to lie best on the middle of them all; the boxed one stays
  const thin = (a: Float32Array): Float32Array => { const out = new Float32Array(Math.ceil(PW / 3) * Math.ceil(PH / 3)); let n = 0; for (let v = 0; v < PH; v += 3) for (let u = 0; u < PW; u += 3) out[n++] = a[v * PW + u]!; return unitVector(out); };
  let patches = places.map((p) => full(p.x, p.y));
  for (let round = 0; round < 2 && places.length >= LEAST; round++) {
    const ref = thin(middle(patches));
    places.forEach((p, i) => {
      if (!i) return;
      let best = -2, bx = p.x, by = p.y;
      for (let dy = -2; dy <= 2; dy += 0.5) for (let dx = -2; dx <= 2; dx += 0.5) { const s = dot(ref, some(p.x + dx, p.y + dy)); if (s > best) { best = s; bx = p.x + dx; by = p.y + dy; } }
      p.x = bx; p.y = by;
    });
    patches = places.map((p) => full(p.x, p.y));
  }
  // the test: a left-out copy against one other, and against the others together
  let why: RepeatResult["why"] = places.length < LEAST ? "few" : null;
  if (!why) {
    const e = patches.map((a) => edges(a, PW, PH)), n = e.length, held = Math.min(n, 12);
    let single = 0, together = 0;
    for (let k = 0; k < held; k++) {
      const i = Math.floor(k * n / held), others = [...Array(n).keys()].filter((j) => j !== i).slice(0, 12);
      single += others.reduce((s, j) => s + dot(e[i]!, e[j]!), 0) / others.length;
      together += dot(e[i]!, edges(middle(others.map((j) => patches[j]!)), PW, PH));
    }
    if (!(single / held > 0.15 && together / held > single / held + 0.03)) why = "disagree";
  }
  const combined = !why;
  const one = image(patches[0]!, PW, PH), unit = combined ? image(middle(patches), PW, PH) : one;
  const rgba = new Uint8ClampedArray(PW * PH * 4);
  for (let i = 0; i < PW * PH; i++) rgba.set([unit.data[i]!, unit.data[i]!, unit.data[i]!, 255], 4 * i);
  const traced = traceFilled({ data: rgba, w: PW, h: PH }, dark, []);
  const back = (list: LineResult["lines"]): LineResult["lines"] => list.map((l) => l.map(([x, y]): [number, number] => [x / R, y / R]));
  return { curves: back(traced.curves), lines: back(traced.lines), copies: found.map((box, i) => ({ box, used: used[i]! })), combined, why, count: combined ? places.length : 1, one, unit };
}

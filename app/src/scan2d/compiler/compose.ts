// What repeats and what mirrors in a picture, found over the whole of it, with no knowledge of what the shapes are (`dec_scan_compose`).
// A repeat, a mirror and a turn are one thing: a way of moving the picture onto itself. Each is tried, scored against what chance scores,
// and the places it brings together then vote on where the lines are. Pure.
import { traceLines, simplify, type LinesTraced, type LineSource } from "./linetrace.ts";

export interface Grid { v: Float32Array; w: number; h: number }

/** A way of moving the picture onto itself: (x, y) goes to (a x + b y + c, d x + e y + f). */
export type Move = [number, number, number, number, number, number];

export type Found =
  | { kind: "repeat"; axis: "across" | "down"; period: number; score: number; chance: number }
  | { kind: "mirror"; axis: "upright" | "level" | "falling" | "rising"; at: [number, number]; score: number; chance: number }
  | { kind: "turn"; order: number; at: [number, number]; score: number; chance: number };

export function greyOf(data: Uint8ClampedArray, w: number, h: number): Grid {
  const v = new Float32Array(w * h);
  for (let i = 0; i < v.length; i++) v[i] = 0.299 * data[4 * i]! + 0.587 * data[4 * i + 1]! + 0.114 * data[4 * i + 2]!;
  return { v, w, h };
}

export function sampleAt(g: Grid, x: number, y: number): number {
  const cx = Math.max(0, Math.min(g.w - 1.001, x)), cy = Math.max(0, Math.min(g.h - 1.001, y)), x0 = cx | 0, y0 = cy | 0, fx = cx - x0, fy = cy - y0, i = y0 * g.w + x0;
  return (g.v[i]! * (1 - fx) + g.v[i + 1]! * fx) * (1 - fy) + (g.v[i + g.w]! * (1 - fx) + g.v[i + g.w + 1]! * fx) * fy;
}

/** The picture made `k` times as large (each pixel the mean of what it covers when smaller). */
export function resize(g: Grid, k: number): Grid {
  const w = Math.max(8, Math.round(g.w * k)), h = Math.max(8, Math.round(g.h * k)), v = new Float32Array(w * h), n = Math.max(1, Math.round(1 / k));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) s += sampleAt(g, (x + (i + 0.5) / n) / k - 0.5, (y + (j + 0.5) / n) / k - 0.5);
    v[y * w + x] = s / (n * n);
  }
  return { v, w, h };
}

/** The mean of each pixel's square of `r` each way, by running sums. */
function boxMean(g: Grid, r: number): Grid {
  const { w, h } = g, sum = new Float64Array((w + 1) * (h + 1)), v = new Float32Array(w * h);
  for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += g.v[y * w + x]!; sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1]! + row; } }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1), y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    v[y * w + x] = (sum[y1 * (w + 1) + x1]! - sum[y0 * (w + 1) + x1]! - sum[y1 * (w + 1) + x0]! + sum[y0 * (w + 1) + x0]!) / ((x1 - x0) * (y1 - y0));
  }
  return { v, w, h };
}

/** A drawing's own lines: how dark each place is against the paper round it. 0 to 1. */
export function ink(grey: Grid): Grid {
  const around = boxMean(grey, Math.max(6, Math.round(Math.max(grey.w, grey.h) / 30)));
  return { v: grey.v.map((t, i) => Math.max(0, Math.min(1, (around.v[i]! - t) / 90))), w: grey.w, h: grey.h };
}

/** How much the tone changes at each place, set against how much it changes round about: faint and strong carving count alike, and it
 *  matters little which side the light came from. 0 to 1. */
export function evidence(grey: Grid): Grid {
  const { w, h } = grey, soft = boxMean(grey, 1), m = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; m[i] = Math.hypot(soft.v[i + 1]! - soft.v[i - 1]!, soft.v[i + w]! - soft.v[i - w]!); }
  const around = boxMean({ v: m, w, h }, Math.max(4, Math.round(Math.max(w, h) / 30)));
  let all = 0;
  for (const x of m) all += x;
  const floor = all / m.length; // (blank ground stays blank)
  for (let i = 0; i < m.length; i++) m[i] = Math.min(1, m[i]! / (2.5 * (around.v[i]! + floor) || 1));
  return { v: m, w, h };
}

/** How alike the picture is with itself once moved (-1 to 1), over the places that stay on it; nothing if too few do. */
export function likeness(g: Grid, m: Move, step = 2, least = 0.35, inside?: (x: number, y: number) => boolean): number {
  let n = 0, all = 0, sa = 0, sb = 0, aa = 0, bb = 0, ab = 0;
  for (let y = 0; y < g.h; y += step) for (let x = 0; x < g.w; x += step) {
    if (inside && !inside(x, y)) continue;
    all++;
    const u = m[0] * x + m[1] * y + m[2], v = m[3] * x + m[4] * y + m[5];
    if (u < 0 || v < 0 || u > g.w - 1 || v > g.h - 1) continue;
    const a = g.v[y * g.w + x]!, b = sampleAt(g, u, v);
    n++; sa += a; sb += b; aa += a * a; bb += b * b; ab += a * b;
  }
  if (n < least * all || n < 50) return -1;
  const va = aa - sa * sa / n, vb = bb - sb * sb / n;
  return va > 1e-9 && vb > 1e-9 ? (ab - sa * sb / n) / Math.sqrt(va * vb) : -1;
}

export const shiftBy = (dx: number, dy: number): Move => [1, 0, dx, 0, 1, dy];
export const mirrorBy = (axis: "upright" | "level" | "falling" | "rising", [cx, cy]: [number, number]): Move =>
  axis === "upright" ? [-1, 0, 2 * cx, 0, 1, 0] : axis === "level" ? [1, 0, 0, 0, -1, 2 * cy] : axis === "falling" ? [0, 1, cx - cy, 1, 0, cy - cx] : [0, -1, cx + cy, -1, 0, cx + cy];
export const turnBy = (angle: number, [cx, cy]: [number, number]): Move => {
  const c = Math.cos(angle), s = Math.sin(angle);
  return [c, -s, cx - c * cx + s * cy, s, c, cy - s * cx - c * cy];
};

const median = (a: number[]): number => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1] ?? 0; };

/** The best place along a line of tries, and what an ordinary place scores there. */
function peakOf(tries: number[], score: (at: number) => number): { at: number; score: number; chance: number; scores: number[] } {
  const scores = tries.map(score);
  let best = 0;
  scores.forEach((s, i) => { if (s > scores[best]!) best = i; });
  return { at: tries[best]!, score: scores[best]!, chance: median(scores.filter((s) => s > -1)), scores };
}

/** By how much a found thing must beat an ordinary try, and what it must score at least. */
const CLEAR = 0.12, LEAST = 0.18;
const holds = (score: number, chance: number): boolean => score >= LEAST && score - chance >= CLEAR;

const range = (from: number, to: number, step: number): number[] => { const out: number[] = []; for (let v = from; v <= to; v += step) out.push(v); return out; };

/** Everything that moves this picture onto itself better than chance, the surest first. `g` is the evidence of a picture small enough to
 *  try every shift (some 300 pixels); what comes back is in its pixels. */
export function findStructure(g: Grid): Found[] {
  const { w, h } = g, out: Found[] = [];
  // repeats: a shift, to a whole number of pixels, then refined
  for (const axis of ["across", "down"] as const) {
    const size = axis === "across" ? w : h, at = (d: number): Move => (axis === "across" ? shiftBy(d, 0) : shiftBy(0, d));
    const tries = range(Math.round(size / 24), Math.round(size * 0.55), 1);
    const p = peakOf(tries, (d) => likeness(g, at(d), 2, 0.4));
    if (!holds(p.score, p.chance)) continue;
    // the shortest shift that is nearly as good as the best is the period; its multiples match too
    const i = p.scores.findIndex((s, k) => s >= p.chance + 0.7 * (p.score - p.chance) && s >= (p.scores[k - 1] ?? 2) && s >= (p.scores[k + 1] ?? 2));
    const near = peakOf(range((i < 0 ? p.at : tries[i]!) - 1, (i < 0 ? p.at : tries[i]!) + 1, 0.25), (d) => likeness(g, at(d), 1, 0.4));
    if (holds(near.score, p.chance)) out.push({ kind: "repeat", axis, period: near.at, score: near.score, chance: p.chance });
  }
  // mirrors: upright and level anywhere in the middle part, the slanted ones through where those two cross
  const middle: [number, number] = [(w - 1) / 2, (h - 1) / 2];
  const cross: [number, number] = [...middle];
  for (const axis of ["upright", "level"] as const) {
    const size = axis === "upright" ? w : h, at = (c: number): [number, number] => (axis === "upright" ? [c, middle[1]] : [middle[0], c]);
    const p = peakOf(range(size * 0.3, size * 0.7, 0.5), (c) => likeness(g, mirrorBy(axis, at(c)), 2, 0.55));
    if (!holds(p.score, p.chance)) continue;
    out.push({ kind: "mirror", axis, at: at(p.at), score: p.score, chance: p.chance });
    cross[axis === "upright" ? 0 : 1] = p.at;
  }
  for (const axis of ["falling", "rising"] as const) {
    if (Math.max(w, h) > 1.25 * Math.min(w, h)) break; // (a long picture has no slanted mirror of the whole of it)
    const p = peakOf(range(-6, 6, 0.5), (d) => likeness(g, mirrorBy(axis, [cross[0] + d, cross[1]]), 2, 0.6));
    const chance = median([15, 30, 60, 75, 115, 160].map((a) => likeness(g, turnBy(a * Math.PI / 180, cross), 2, 0.5)));
    if (holds(p.score, chance)) out.push({ kind: "mirror", axis, at: [cross[0] + p.at, cross[1]], score: p.score, chance });
  }
  // turns about that crossing, within the circle that stays on the picture
  const reach = Math.min(cross[0], cross[1], w - 1 - cross[0], h - 1 - cross[1]);
  const disc = (x: number, y: number): boolean => { const d = Math.hypot(x - cross[0], y - cross[1]); return d < reach && d > reach * 0.12; };
  if (reach > 0.3 * Math.min(w, h) && Math.max(w, h) < 1.6 * Math.min(w, h)) {
    let found: { order: number; score: number; chance: number } | null = null;
    const step = 1;
    const chanceAt = median(range(7, 173, 9.7).map((a) => likeness(g, turnBy(a * Math.PI / 180, cross), 2, 0.5, disc)));
    for (const order of [16, 12, 10, 8, 6, 5, 4, 3, 2]) {
      const score = likeness(g, turnBy(2 * Math.PI / order, cross), step, 0.5, disc);
      // a higher order is taken over its divisors when it holds nearly as well
      if (holds(score, chanceAt) && (!found || (score > found.score + 0.05 && order % found.order !== 0))) found = { order, score, chance: chanceAt };
    }
    if (found) out.push({ kind: "turn", order: found.order, at: cross, score: found.score, chance: found.chance });
  }
  return out.sort((a, b) => (b.score - b.chance) - (a.score - a.chance));
}

/** The moves a found thing stands for, each but staying put. */
export function movesOf(f: Found, w: number, h: number): Move[] {
  if (f.kind === "mirror") return [mirrorBy(f.axis, f.at)];
  if (f.kind === "turn") return range(1, f.order - 1, 1).map((k) => turnBy(2 * Math.PI * k / f.order, f.at));
  const n = Math.floor((f.axis === "across" ? w : h) / f.period);
  return range(-n, n, 1).filter((k) => k).map((k) => (f.axis === "across" ? shiftBy(k * f.period, 0) : shiftBy(0, k * f.period)));
}

/** A box scaled with the picture: found things given in the small picture's pixels, set in the large one's. */
export function scaled(f: Found, k: number): Found {
  return f.kind === "repeat" ? { ...f, period: f.period * k } : { ...f, at: [f.at[0] * k, f.at[1] * k] };
}

/** The picture as a move brings it onto itself, lined up tile by tile (hand work is never exact, so each tile may sit a few pixels off
 *  where the move puts it), and at each place how alike the two are round about. Places the move takes off the picture are -1. */
function aligned(a: Grid, m: Move, tile: number, slack: number): { v: Float32Array; alike: Float32Array } {
  const { w, h } = a, nx = Math.ceil(w / tile) + 1, ny = Math.ceil(h / tile) + 1;
  const off = new Float32Array(nx * ny * 2), same = new Float32Array(nx * ny);
  const base = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = m[0] * x + m[1] * y + m[2], v = m[3] * x + m[4] * y + m[5];
    base[y * w + x] = u < -0.5 || v < -0.5 || u > w - 0.5 || v > h - 0.5 ? -1 : sampleAt(a, u, v);
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    let best = -Infinity, alike = 0, bx = 0, by = 0;
    for (let dy = -slack; dy <= slack; dy++) for (let dx = -slack; dx <= slack; dx++) {
      let s = 0, sa = 0, sb = 0, aa = 0, bb = 0, n = 0;
      for (let y = (j - 1) * tile; y < (j + 1) * tile; y += 2) for (let x = (i - 1) * tile; x < (i + 1) * tile; x += 2) {
        if (x < 0 || y < 0 || x >= w || y >= h || x + dx < 0 || y + dy < 0 || x + dx >= w || y + dy >= h) continue;
        const p = a.v[y * w + x]!, q = base[(y + dy) * w + x + dx]!;
        if (q < 0) continue;
        s += p * q; sa += p; sb += q; aa += p * p; bb += q * q; n++;
      }
      if (n < tile) continue;
      const c = (s - sa * sb / n) / (Math.sqrt((aa - sa * sa / n) * (bb - sb * sb / n)) || 1), worth = c - 0.004 * Math.hypot(dx, dy);
      if (worth > best) { best = worth; alike = c; bx = dx; by = dy; }
    }
    off[(j * nx + i) * 2] = bx; off[(j * nx + i) * 2 + 1] = by; same[j * nx + i] = alike;
  }
  const v = new Float32Array(w * h), alike = new Float32Array(w * h), moved: Grid = { v: base, w, h };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = Math.floor(x / tile), j = Math.floor(y / tile), fx = x / tile - i, fy = y / tile - j, p = y * w + x;
    let dx = 0, dy = 0, c = 0;
    for (const [a0, b0, k] of [[0, 0, (1 - fx) * (1 - fy)], [1, 0, fx * (1 - fy)], [0, 1, (1 - fx) * fy], [1, 1, fx * fy]] as const) {
      const at = (j + b0) * nx + i + a0;
      dx += k * off[at * 2]!; dy += k * off[at * 2 + 1]!; c += k * same[at]!;
    }
    const q = Math.round(y + dy) * w + Math.round(x + dx), on = x + dx >= 0 && y + dy >= 0 && x + dx <= w - 1 && y + dy <= h - 1 && base[q]! >= 0;
    v[p] = on ? sampleAt(moved, x + dx, y + dy) : -1;
    alike[p] = c;
  }
  return { v, alike };
}

export interface Fused { evidence: Grid; /** of the places with something in them, the share where a copy agrees (0 to 1) */ share: number; /** 1 at the places where a copy agrees */ where: Uint8Array /* 1 where most of the copies agree */ }

/** The evidence as the places brought together agree on it: at each place the middle value of its own and its copies'. One copy that is
 *  chipped or in glare is outvoted by the others, and a line only one of them has is dropped. A copy that is not alike round about has no
 *  say there (`agrees`: how alike they must be), so a symmetric frame does not force a symmetry on what it holds. `much` (0 to 1) is how far it goes from the picture's own
 *  evidence to the agreed one. */
export function fuse(g: Grid, moves: Move[], much: number, agrees = 0.22): Fused {
  if (!moves.length) return { evidence: g, share: 0, where: new Uint8Array(g.v.length) };
  const tile = Math.max(16, Math.round(Math.max(g.w, g.h) / 16)), slack = Math.max(2, Math.round(Math.max(g.w, g.h) / 160));
  const copies = moves.map((m) => aligned(g, m, tile, slack));
  const v = new Float32Array(g.v.length), where = new Uint8Array(g.v.length), here = new Float64Array(copies.length + 1);
  let busy = 0, agreed = 0;
  for (let i = 0; i < v.length; i++) {
    let n = 0, there = 0;
    here[n++] = g.v[i]!;
    for (const c of copies) if (c.v[i]! >= 0) { there++; if (c.alike[i]! > agrees) here[n++] = c.v[i]!; }
    if (n > 1 && n - 1 >= 0.6 * there) where[i] = 1;
    if (g.v[i]! > 0.2) { busy++; if (n > 1) agreed++; }
    const s = here.subarray(0, n).sort(), mid = (s[(n - 1) >> 1]! + s[n >> 1]!) / 2;
    v[i] = g.v[i]! + much * (mid - g.v[i]!);
  }
  return { evidence: { v, w: g.w, h: g.h }, share: agreed / (busy || 1), where };
}

/** Every move the found things make together (a mirror after a mirror is a turn, a repeat after a repeat a longer one), staying put first.
 *  Only moves that keep some of the picture on itself, and at most `most` of them. */
export function together(found: Found[], w: number, h: number, most = 48): Move[] {
  const stay: Move = [1, 0, 0, 0, 1, 0];
  const gens = found.flatMap((f) => movesOf(f, w, h));
  const after = (a: Move, b: Move): Move => [a[0] * b[0] + a[1] * b[3], a[0] * b[1] + a[1] * b[4], a[0] * b[2] + a[1] * b[5] + a[2], a[3] * b[0] + a[4] * b[3], a[3] * b[1] + a[4] * b[4], a[3] * b[2] + a[4] * b[5] + a[5]];
  const near = (a: Move, b: Move): boolean => [0, 1, 3, 4].every((i) => Math.abs(a[i]! - b[i]!) < 0.1) && Math.abs(a[2] - b[2]) < w / 40 && Math.abs(a[5] - b[5]) < h / 40;
  const stays = (m: Move): boolean => {
    let on = 0;
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const x = (i + 0.5) * w / 8, y = (j + 0.5) * h / 8, u = m[0] * x + m[1] * y + m[2], v = m[3] * x + m[4] * y + m[5]; if (u >= 0 && v >= 0 && u < w && v < h) on++; }
    return on >= 1;
  };
  const out: Move[] = [stay];
  for (let i = 0; i < out.length && out.length < most; i++) for (const g of gens) {
    const m = after(g, out[i]!);
    if (out.length < most && stays(m) && !out.some((o) => near(o, m))) out.push(m);
  }
  return out;
}

type P = [number, number];
/** The lines made exactly as the moves say: where the copies agree, only the lines of the part that stands for the whole are kept, and
 *  each is laid down again at every place the moves take it. Where they do not agree, the lines stay as traced. Lines that reach a mirror
 *  meet their own image there. `runs` are lines as points, strongest first, in the picture's pixels; so is what comes back. */
export function laidAgain(runs: { pts: P[]; score: number }[], moves: Move[], where: Uint8Array, w: number, h: number): { pts: P[]; score: number }[] {
  const to = (m: Move, [x, y]: P): P => [m[0] * x + m[1] * y + m[2], m[3] * x + m[4] * y + m[5]];
  const on = ([x, y]: P): boolean => x >= 0 && y >= 0 && x <= w - 1 && y <= h - 1;
  const agreed = (p: P): boolean => on(p) && where[Math.round(p[1]) * w + Math.round(p[0])] === 1;
  // of a place and its copies on the picture, the one nearest a point off to one side stands for them all
  const [mx, my] = [(w - 1) / 2, (h - 1) / 2], side: P = [mx - 0.31 * Math.min(w, h), my - 0.17 * Math.min(w, h)];
  const far = ([x, y]: P): number => (x - side[0]) ** 2 + (y - side[1]) ** 2;
  const stands = (p: P): boolean => { const own = far(p); return moves.every((m) => { const q = to(m, p); return !agreed(q) || far(q) >= own - 1; }); };
  const split = (pts: P[], keep: (p: P) => boolean): P[][] => {
    const out: P[][] = [];
    let run: P[] = [];
    for (const p of [...pts, null]) {
      if (p && keep(p)) run.push(p);
      else { if (run.length > 1) out.push(run); run = []; }
    }
    return out;
  };
  const dense = (pts: P[]): P[] => pts.flatMap((p, i): P[] => {
    if (!i) return [p];
    const q = pts[i - 1]!, n = Math.max(1, Math.ceil(Math.hypot(p[0] - q[0], p[1] - q[1]) / 2));
    return range(1, n, 1).map((k) => [q[0] + (p[0] - q[0]) * k / n, q[1] + (p[1] - q[1]) * k / n]);
  });
  /** An end all but on its own image is set on the line between them. */
  const met = (p: P): P => {
    for (const m of moves.slice(1)) { const q = to(m, p); if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 6) return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; }
    return p;
  };
  const out: { pts: P[]; score: number }[] = [];
  for (const r of runs) {
    const line = dense(r.pts);
    for (const rest of split(line, (p) => !agreed(p))) out.push({ pts: rest, score: r.score });
    for (const own of split(line, (p) => agreed(p) && stands(p))) {
      const whole = [met(own[0]!), ...own.slice(1, -1), met(own[own.length - 1]!)];
      for (const m of moves) for (const copy of split(whole.map((p) => to(m, p)), agreed)) out.push({ pts: copy, score: r.score });
    }
  }
  return out.sort((a, b) => b.score - a.score);
}

/** Evidence as a drawing (dark lines on white), for the line tracer. */
export function asDrawing(g: Grid): { data: Uint8ClampedArray; w: number; h: number } {
  const data = new Uint8ClampedArray(g.w * g.h * 4);
  for (let i = 0; i < g.v.length; i++) { const t = 255 - Math.max(0, Math.min(255, (g.v[i]! - 0.08) * 420)); data.set([t, t, t, 255], 4 * i); }
  return { data, w: g.w, h: g.h };
}

/** A thing found, with the share of the picture that bears it out. */
export type Pattern = Found & { share: number };
export interface Looked { patterns: Pattern[]; /** the evidence the lines are traced from, and how many of its pixels make one of the picture's */ big: Grid; k: number }

/** Every pattern of the picture, those borne out nowhere left out. */
export function lookFor(photo: { data: Uint8ClampedArray; w: number; h: number }, source: LineSource): Looked {
  const grey = greyOf(photo.data, photo.w, photo.h), seen = (g: Grid): Grid => (source === "drawing" ? ink(g) : evidence(g));
  const long = Math.max(photo.w, photo.h), small = Math.min(1, 320 / long), k = Math.min(2, 860 / long), big = seen(resize(grey, k));
  const patterns = findStructure(seen(resize(grey, small))).map((f) => {
    const there = scaled(f, k / small);
    return { ...there, share: fuse(big, movesOf(there, big.w, big.h).slice(0, 3), 1).share };
  }).filter((p) => p.share >= 0.4);
  return { patterns, big, k };
}

/** The lines with the chosen patterns put to use, in the picture's pixels. `perfect` (0 to 100): how far the copies' vote is followed, and
 *  at 100 the lines are laid down again as exact copies. `strict` (0 to 100): how alike copies must be to have a say. */
export function composed(looked: Looked, on: readonly boolean[], perfect: number, strict: number): LinesTraced {
  const { big, k } = looked;
  const moves = together(looked.patterns.filter((_, i) => on[i]), big.w, big.h, 32);
  const fused = fuse(big, moves.slice(1, 12), perfect / 100, 0.02 + 0.45 * strict / 100); // (a dozen copies are enough to vote, and each costs time)
  const traced = traceLines(asDrawing(fused.evidence), "drawing");
  const runs = perfect >= 100 ? laidAgain(traced.strokes, moves, fused.where, big.w, big.h).map((r) => ({ pts: simplify(r.pts, 0.9), score: r.score })) : traced.strokes;
  return { strokes: runs.map((r) => ({ score: r.score, pts: r.pts.map(([x, y]): [number, number] => [x / k, y / k]) })) };
}

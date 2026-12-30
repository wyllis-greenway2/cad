// The Fit brush's Ridge (`dec_sculpt`): one drag along a ridge or a groove. The surface on each side of the drag is fitted as its own smooth sheet and the two are carried on until they
// meet, so the spine is where they cross and bumps along the crest do not decide it. With a roundness, the meeting is a soft one. Pure numbers.
import type { Vec } from "./fitsurface.ts";

const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec, b: Vec, k = 1): Vec => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
const dot = (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec): Vec => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Weighted least squares; null when there is no one answer. The terms but the first and the slope (`free`) are held back a little. */
function least(rows: number[][], target: number[], w: number[], free: readonly number[]): number[] | null {
  const n = rows[0]!.length, m = Array.from({ length: n }, () => Array<number>(n + 1).fill(0));
  rows.forEach((t, i) => {
    for (let j = 0; j < n; j++) { for (let k = 0; k < n; k++) m[j]![k]! += w[i]! * t[j]! * t[k]!; m[j]![n]! += w[i]! * t[j]! * target[i]!; }
  });
  const hold = m[0]![0]! * 1e-4;
  for (let j = 0; j < n; j++) if (!free.includes(j)) m[j]![j]! += hold;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let i = c + 1; i < n; i++) if (Math.abs(m[i]![c]!) > Math.abs(m[p]![c]!)) p = i;
    if (Math.abs(m[p]![c]!) < 1e-12) return null;
    [m[c], m[p]] = [m[p]!, m[c]!];
    for (let i = 0; i < n; i++) {
      if (i === c) continue;
      const k = m[i]![c]! / m[c]![c]!;
      for (let j = c; j <= n; j++) m[i]![j]! -= k * m[c]![j]!;
    }
  }
  return m.map((row, i) => row[n]! / row[i]!);
}

/** The dragged line, its points `step` apart and its shake taken out. */
function steady(path: readonly Vec[], step: number): Vec[] {
  const out: Vec[] = [path[0]!];
  for (let i = 1; i < path.length; i++) {
    const a = out[out.length - 1]!, d = sub(path[i]!, a), far = Math.hypot(d[0], d[1], d[2]);
    for (let k = 1; k * step <= far; k++) out.push(add(a, d, (k * step) / far));
  }
  let line = out;
  for (let round = 0; round < 12; round++) {
    const was = line;
    line = was.map((p, i): Vec => (i === 0 || i === was.length - 1 ? p : [0, 1, 2].map((k) => 0.25 * was[i - 1]![k]! + 0.5 * p[k]! + 0.25 * was[i + 1]![k]!) as Vec));
  }
  return line;
}

// how a side's height varies: along the line (u) as a cubic, across (x) as a straight slope with a little bend
const terms = (u: number, x: number): number[] => [1, u, u * u, u * u * u, x, x * u, x * u * u, x * x, x * x * u];
const value = (s: number[], u: number, x: number): number => terms(u, x).reduce((sum, t, i) => sum + t * s[i]!, 0);

/** A point the drag may move: where it is, the way the surface faces there, and the points (by their place in the list) it shares a triangle side with. */
export interface RidgePoint { at: Vec; facing: Vec; next: number[] }
/** For each point, where it goes and how much of the way (0 to 1); null for one that is left. Or why nothing can be done. */
export type RidgeMoves = { to: ({ at: Vec; share: number } | null)[] } | { why: "short" | "nosides" };

/** The moves of a drag along `path` over `points`, `radius` to each side, mm; `round`: how round the meeting is, mm (0 crisp). */
export function ridgeMoves(points: readonly RidgePoint[], path: readonly Vec[], radius: number, round: number): RidgeMoves {
  const line = steady(path, radius / 4);
  if (line.length < 4) return { why: "short" };
  const last = line.length - 1;
  const along = line.map((_, i) => unit(sub(line[Math.min(last, i + 2)]!, line[Math.max(0, i - 2)]!)));

  // each point: the nearest place of the line
  const near = points.map((q) => {
    let far = Infinity, at = 0, part = 0;
    for (let i = 0; i < last; i++) {
      const d = sub(line[i + 1]!, line[i]!), t = Math.max(0, Math.min(1, dot(sub(q.at, line[i]!), d) / (dot(d, d) || 1))), off = sub(q.at, add(line[i]!, d, t)), r = Math.hypot(off[0], off[1], off[2]);
      if (r < far) { far = r; at = i; part = t; }
    }
    return { far, at, part, x: 0, z: 0, u: 0, n: [0, 0, 1] as Vec, across: [1, 0, 0] as Vec };
  });
  if (near.filter((q) => q.far < radius).length < 30) return { why: "nosides" };

  // the way "up" at each place: the facing of all that is round it, so that the two sides count alike
  const up: Vec[] = line.map(() => [0, 0, 0]);
  near.forEach((q, k) => { if (q.far < radius) for (let i = Math.max(0, q.at - 6); i <= Math.min(last, q.at + 6); i++) up[i] = add(up[i]!, points[k]!.facing); });
  const n = up.map((s, i) => unit(add(s, along[i]!, -dot(s, along[i]!)))), across = n.map((d, i) => unit(cross(along[i]!, d)));
  near.forEach((q, k) => {
    const mix = (a: Vec, b: Vec): Vec => add(a, sub(b, a), q.part);
    q.n = unit(mix(n[q.at]!, n[q.at + 1]!)); q.across = unit(mix(across[q.at]!, across[q.at + 1]!));
    const d = sub(points[k]!.at, mix(line[q.at]!, line[q.at + 1]!));
    q.x = dot(d, q.across); q.z = dot(d, q.n); q.u = ((q.at + q.part) / last) * 2 - 1;
  });
  const use = near.map((q, k) => q.far < radius && dot(points[k]!.facing, q.n) > -0.2); // (not the far side of a thin wall)
  const fitted = near.filter((_, k) => use[k]);

  // the spine's place across the line, a gentle curve along it; first taken as the line dragged
  let spine = [0, 0, 0, 0];
  const spineAt = (u: number): number => spine[0]! + spine[1]! * u + spine[2]! * u * u + spine[3]! * u * u * u;
  let sides: [number[], number[]] | null = null, convex = true;
  const gap = radius * 0.18 + round; // (the crest is left out of the fit: it is what is being remade)
  const side = (dir: number): number[] | null => {
    const mine = fitted.filter((q) => dir * (q.x - spineAt(q.u)) > gap);
    if (mine.length < 12) return null;
    let w = mine.map(() => 1), s: number[] | null = null;
    for (let k = 0; k < 4; k++) {
      s = least(mine.map((q) => terms(q.u, q.x / radius)), mine.map((q) => q.z), w, [0, 4]);
      if (!s) return null;
      const at = s, miss = mine.map((q) => Math.abs(q.z - value(at, q.u, q.x / radius)));
      const typical = [...miss].sort((a, b) => a - b)[miss.length >> 1]! * 2.5 + 0.05;
      w = miss.map((m) => (m < typical ? 1 : typical / m));
    }
    return s;
  };
  for (let pass = 0; pass < 4; pass++) {
    const before = side(-1), after = side(1);
    if (!before || !after) return { why: "nosides" };
    sides = [before, after];
    // where the two cross, place by place
    const rows: number[][] = [], found: number[] = [];
    for (let k = 0; k <= 20; k++) {
      const u = k / 10 - 1;
      let x = spineAt(u);
      for (let step = 0; step < 12; step++) {
        const apart = (at: number): number => value(before, u, at / radius) - value(after, u, at / radius), slope = (apart(x + 0.01) - apart(x - 0.01)) / 0.02;
        if (Math.abs(slope) < 0.08) { x = NaN; break; } // (the sides run nearly as one: there is no ridge to find)
        x -= apart(x) / slope;
      }
      if (Math.abs(x) < radius * 0.6) { rows.push([1, u, u * u, u * u * u]); found.push(x); }
    }
    if (found.length < 8) return { why: "nosides" };
    spine = least(rows, found, found.map(() => 1), [0]) ?? spine;
    const climbs = (s: number[]): number => value(s, 0, (spineAt(0) + 0.5) / radius) - value(s, 0, (spineAt(0) - 0.5) / radius);
    convex = climbs(before) > climbs(after); // (the side before the spine climbs the faster: a ridge; else a groove)
  }

  const height = (u: number, x: number): number => {
    const a = value(sides![0], u, x / radius), b = value(sides![1], u, x / radius), sign = convex ? 1 : -1, low = Math.min(sign * a, sign * b);
    if (round <= 0.01) return sign * low;
    const h = Math.max(0, 1 - Math.abs(a - b) / round);
    return sign * (low - (h * h * round) / 4);
  };
  // a row of points is brought onto a crisp spine itself: of each triangle side that crosses it, the nearer end
  const onSpine = new Set<number>();
  if (round <= 0.01) {
    points.forEach((q, k) => {
      if (!use[k]) return;
      const mine = near[k]!.x - spineAt(near[k]!.u);
      for (const j of q.next) {
        if (!use[j]) continue;
        const theirs = near[j]!.x - spineAt(near[j]!.u);
        if (mine * theirs < 0 && Math.abs(mine) <= Math.abs(theirs)) onSpine.add(k);
      }
    });
  }
  const fade = (d: number, from: number): number => { const t = Math.min(1, Math.max(0, (1 - d) / (1 - from))); return t * t * (3 - 2 * t); };
  return {
    to: near.map((q, k) => {
      const share = use[k] ? fade(q.far / radius, 0.6) * fade(Math.abs(q.u), 0.9) : 0;
      if (share <= 0) return null;
      const x = onSpine.has(k) ? spineAt(q.u) : q.x, at = add(add(points[k]!.at, q.across, x - q.x), q.n, height(q.u, x) - q.z), step = sub(at, points[k]!.at);
      return Math.hypot(step[0], step[1], step[2]) > radius * 0.5 ? null : { at, share };
    }),
  };
}

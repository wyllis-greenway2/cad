// The surfaces the Fit brush settles a patch onto (`dec_sculpt`), each fitted to weighted points: a plane, a cylinder, a ball, and a curved sheet (a cubic height over the
// patch's own plane). Stray bumps count for little. Pure numbers.

export type Vec = [number, number, number];
export type FitKind = "flat" | "cylinder" | "ball" | "sheet";
/** `auto`: the simplest kind that is nearly as close as the closest one. */
export type FitShape = FitKind | "auto";
/** `near`: the point of the surface that a point goes to; `off`: how far the points stood from it, mm, root mean square. */
export interface Fitted { kind: FitKind; off: number; near(p: Vec): Vec }

const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec, b: Vec, k = 1): Vec => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
const dot = (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec): Vec => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Solves a small square system (rows of `m`, right side `r`); null when it has no one answer. */
function solve(m: number[][], r: number[]): number[] | null {
  const n = r.length, a = m.map((row, i) => [...row, r[i]!]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let i = c + 1; i < n; i++) if (Math.abs(a[i]![c]!) > Math.abs(a[p]![c]!)) p = i;
    if (Math.abs(a[p]![c]!) < 1e-10) return null;
    [a[c], a[p]] = [a[p]!, a[c]!];
    for (let i = 0; i < n; i++) {
      if (i === c) continue;
      const k = a[i]![c]! / a[c]![c]!;
      for (let j = c; j <= n; j++) a[i]![j]! -= k * a[c]![j]!;
    }
  }
  return a.map((row, i) => row[n]! / row[i]!);
}

/** Weighted least squares of `target` on the `terms` of each point. */
function least(terms: number[][], target: number[], w: number[], ridge = 0): number[] | null {
  const n = terms[0]!.length, m = Array.from({ length: n }, () => Array<number>(n).fill(0)), r = Array<number>(n).fill(0);
  terms.forEach((row, i) => {
    for (let j = 0; j < n; j++) { r[j]! += w[i]! * row[j]! * target[i]!; for (let k = 0; k < n; k++) m[j]![k]! += w[i]! * row[j]! * row[k]!; }
  });
  for (let j = 3; j < n; j++) m[j]![j]! += ridge * m[0]![0]!; // (the higher terms are held back a little)
  return solve(m, r);
}

/** The height at the middle of the cubic fitted to heights `h` at places (x, y), weights `w`; null when it cannot be told. */
export function cubicAtMiddle(x: number[], y: number[], h: number[], w: number[]): number | null {
  // (`least` over ten terms, worked in place: the Magic brush asks for thousands of these at a touch)
  const row = TEN, m = SUMS;
  m.fill(0);
  for (let i = 0; i < x.length; i++) {
    const a = x[i]!, b = y[i]!;
    row[0] = 1; row[1] = a; row[2] = b; row[3] = a * a; row[4] = a * b; row[5] = b * b; row[6] = a * a * a; row[7] = a * a * b; row[8] = a * b * b; row[9] = b * b * b;
    for (let j = 0; j < 10; j++) {
      const some = w[i]! * row[j]!;
      for (let k = 0; k < 10; k++) m[11 * j + k]! += some * row[k]!;
      m[11 * j + 10]! += some * h[i]!;
    }
  }
  for (let j = 3; j < 10; j++) m[12 * j]! += 1e-4 * m[0]!; // (the higher terms are held back a little)
  for (let c = 0; c < 10; c++) {
    let p = c;
    for (let i = c + 1; i < 10; i++) if (Math.abs(m[11 * i + c]!) > Math.abs(m[11 * p + c]!)) p = i;
    if (Math.abs(m[11 * p + c]!) < 1e-10) return null;
    if (p !== c) for (let j = 0; j < 11; j++) { const kept = m[11 * c + j]!; m[11 * c + j] = m[11 * p + j]!; m[11 * p + j] = kept; }
    for (let i = 0; i < 10; i++) {
      if (i === c) continue;
      const k = m[11 * i + c]! / m[11 * c + c]!;
      for (let j = c; j < 11; j++) m[11 * i + j]! -= k * m[11 * c + j]!;
    }
  }
  return m[10]! / m[0]!;
}
const TEN = new Float64Array(10), SUMS = new Float64Array(110);

/** The sum of the weighted outer products of some directions. */
function spread(of: Vec[], w: number[]): number[][] {
  const m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  of.forEach((d, i) => { for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) m[j]![k]! += w[i]! * d[j]! * d[k]!; });
  return m;
}

/** The directions of a symmetric 3x3, smallest spread first (Jacobi turns). */
function directions(m: number[][]): [Vec, Vec, Vec] {
  const a = m.map((r) => [...r]), v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const turn = (x: number, y: number, c: number, s: number): [number, number] => [c * x - s * y, s * x + c * y];
  for (let sweep = 0; sweep < 12; sweep++) {
    for (const [p, q] of [[0, 1], [0, 2], [1, 2]] as const) {
      if (Math.abs(a[p]![q]!) < 1e-15) continue;
      const angle = 0.5 * Math.atan2(2 * a[p]![q]!, a[q]![q]! - a[p]![p]!), c = Math.cos(angle), s = Math.sin(angle);
      for (let k = 0; k < 3; k++) [a[k]![p], a[k]![q]] = turn(a[k]![p]!, a[k]![q]!, c, s);
      for (let k = 0; k < 3; k++) [a[p]![k], a[q]![k]] = turn(a[p]![k]!, a[q]![k]!, c, s);
      for (let k = 0; k < 3; k++) [v[k]![p], v[k]![q]] = turn(v[k]![p]!, v[k]![q]!, c, s);
    }
  }
  const order = [0, 1, 2].sort((i, j) => a[i]![i]! - a[j]![j]!).map((i): Vec => [v[0]![i]!, v[1]![i]!, v[2]![i]!]);
  return order as [Vec, Vec, Vec];
}

/** The middle of the points and their own directions: `n` the one they spread least along. */
function frame(points: Vec[], w: number[]): { mid: Vec; n: Vec; u: Vec; v: Vec } {
  let total = 0, mid: Vec = [0, 0, 0];
  points.forEach((p, i) => { total += w[i]!; mid = add(mid, p, w[i]!); });
  mid = [mid[0] / total, mid[1] / total, mid[2] / total];
  const [n, v, u] = directions(spread(points.map((p) => sub(p, mid)), w));
  return { mid, n, u, v };
}

type Fitter = (points: Vec[], normals: Vec[], w: number[]) => ((p: Vec) => Vec) | null;

const flat: Fitter = (points, _normals, w) => {
  const { mid, n } = frame(points, w);
  return (p) => add(p, n, -dot(sub(p, mid), n));
};

const ball: Fitter = (points, _normals, w) => {
  const { mid } = frame(points, w), q = points.map((p) => sub(p, mid));
  const s = least(q.map((p) => [1, p[0], p[1], p[2]]), q.map((p) => dot(p, p)), w);
  if (!s) return null;
  const c: Vec = [s[1]! / 2, s[2]! / 2, s[3]! / 2], radius = Math.sqrt(Math.max(0, s[0]! + dot(c, c))), centre = add(mid, c);
  if (!(radius > 0 && radius < 1e4)) return null;
  return (p) => add(centre, unit(sub(p, centre)), radius);
};

const cylinder: Fitter = (points, normals, w) => {
  const axis = directions(spread(normals, w))[0]; // (the way the normals turn about)
  const a = unit(cross(axis, Math.abs(axis[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), b = cross(axis, a);
  const { mid } = frame(points, w);
  const q = points.map((p) => { const d = sub(p, mid); return [dot(d, a), dot(d, b)] as const; });
  const s = least(q.map(([x, y]) => [1, x, y]), q.map(([x, y]) => x * x + y * y), w);
  if (!s) return null;
  const cx = s[1]! / 2, cy = s[2]! / 2, radius = Math.sqrt(Math.max(0, s[0]! + cx * cx + cy * cy));
  if (!(radius > 0 && radius < 1e4)) return null;
  const centre = add(add(mid, a, cx), b, cy);
  return (p) => {
    const d = sub(p, centre), along = dot(d, axis), out = unit(add(d, axis, -along));
    return add(add(centre, axis, along), out, radius);
  };
};

const sheet: Fitter = (points, _normals, w) => {
  const { mid, n, u, v } = frame(points, w);
  const local = points.map((p) => { const d = sub(p, mid); return [dot(d, u), dot(d, v), dot(d, n)] as const; });
  const size = Math.max(...local.map(([x, y]) => Math.hypot(x, y))) || 1;
  const terms = (x: number, y: number): number[] => [1, x, y, x * x, x * y, y * y, x * x * x, x * x * y, x * y * y, y * y * y];
  const s = least(local.map(([x, y]) => terms(x / size, y / size)), local.map((l) => l[2]), w, 1e-3);
  if (!s) return null;
  return (p) => {
    const d = sub(p, mid), x = dot(d, u), y = dot(d, v);
    const h = terms(x / size, y / size).reduce((sum, t, i) => sum + t * s[i]!, 0);
    return add(add(add(mid, u, x), v, y), n, h);
  };
};

const FITTERS: Record<FitKind, Fitter> = { flat, ball, cylinder, sheet };

/** A surface of one kind: fitted, then fitted again with the points far from it weighted down. */
function sturdy(kind: FitKind, points: Vec[], normals: Vec[], w: number[]): Fitted | null {
  let weights = w, near: ((p: Vec) => Vec) | null = null, off = 0;
  for (let round = 0; round < 4; round++) {
    near = FITTERS[kind](points, normals, weights);
    if (!near) return null;
    const at = near, miss = points.map((p) => { const d = sub(p, at(p)); return Math.hypot(d[0], d[1], d[2]); });
    const typical = [...miss].sort((a, b) => a - b)[miss.length >> 1]! * 2.5 + 0.05;
    weights = w.map((x, i) => x * (miss[i]! < typical ? 1 : typical / miss[i]!));
    let sum = 0, total = 0;
    miss.forEach((m, i) => { const c = Math.min(m, 3 * typical); sum += w[i]! * c * c; total += w[i]!; });
    off = Math.sqrt(sum / total);
  }
  return { kind, off, near: near! };
}

/** The surface of the points, or null when there are too few of them. `normals`: the way the surface faces at each. */
export function fitSurface(points: Vec[], normals: Vec[], w: number[], want: FitShape = "auto"): Fitted | null {
  if (points.length < 12) return null;
  if (want !== "auto") return sturdy(want, points, normals, w);
  const found = (["flat", "ball", "cylinder", "sheet"] as const).flatMap((k) => sturdy(k, points, normals, w) ?? []);
  const best = Math.min(...found.map((f) => f.off));
  return found.find((f) => f.off <= best * 1.2 + 0.03) ?? null;
}

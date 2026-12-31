// An edge on a scanned mesh, which arrives rounded and ragged: the surface on each side of it is read on its own, as a gently curved sheet, and the edge is where the two sheets cross. (`sculptmesh.ts`: Magic's Crisp edges.)
import type { Point } from "./sculptmesh.ts";

const SPAN = 2.5, FIT = 9, BESIDE = 2; // mm: the turn is measured over SPAN; a side is read over FIT; what is this near a turn goes onto its sheet

const add = (a: Point, b: Point): Point => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: Point, k: number): Point => [a[0] * k, a[1] * k, a[2] * k], dot = (a: Point, b: Point): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Point, b: Point): Point => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const length = (a: Point): number => Math.hypot(a[0], a[1], a[2]), unit = (a: Point): Point => mul(a, 1 / (length(a) || 1));
const angle = (a: Point, b: Point): number => Math.acos(Math.max(-1, Math.min(1, dot(a, b))));

function grid(points: readonly Point[], cell: number): (p: Point, r: number) => number[] {
  const cells = new Map<string, number[]>(), key = (x: number, y: number, z: number): string => `${x},${y},${z}`;
  points.forEach((p, i) => { const k = key(Math.floor(p[0] / cell), Math.floor(p[1] / cell), Math.floor(p[2] / cell)); const at = cells.get(k); if (at) at.push(i); else cells.set(k, [i]); });
  return (p, r) => {
    const out: number[] = [], n = Math.ceil(r / cell), x0 = Math.floor(p[0] / cell), y0 = Math.floor(p[1] / cell), z0 = Math.floor(p[2] / cell);
    for (let x = -n; x <= n; x++) for (let y = -n; y <= n; y++) for (let z = -n; z <= n; z++) for (const i of cells.get(key(x0 + x, y0 + y, z0 + z)) ?? []) if (length(sub(points[i]!, p)) <= r) out.push(i);
    return out;
  };
}

interface Sheet { n: Point; at(p: Point): { d: number; g: Point } }
function solve(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r]![c]!) > Math.abs(A[p]![c]!)) p = r;
    [A[c], A[p]] = [A[p]!, A[c]!]; [b[c], b[p]] = [b[p]!, b[c]!];
    if (Math.abs(A[c]![c]!) < 1e-9) return null;
    for (let r = c + 1; r < n; r++) { const k = A[r]![c]! / A[c]![c]!; for (let j = c; j < n; j++) A[r]![j]! -= k * A[c]![j]!; b[r]! -= k * b[c]!; }
  }
  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) { let s = b[r]!; for (let j = r + 1; j < n; j++) s -= A[r]![j]! * x[j]!; x[r] = s / A[r]![r]!; }
  return x;
}

/** The two sheets that meet at an edge near a point. */
export class Corner {
  private readonly a: Sheet; private readonly b: Sheet; private readonly out: number;
  constructor(a: Sheet, b: Sheet, out: number) { this.a = a; this.b = b; this.out = out; }
  /** Which of the two a point belongs to. */
  side(p: Point): 0 | 1 { return this.out * this.a.at(p).d > this.out * this.b.at(p).d ? 0 : 1; }
  /** The point moved onto the sheets: onto its own, stopping where they cross, or with `r` going round from one to the other on that radius. */
  onto(p: Point, r = 0): Point {
    for (let k = 0; k < 10; k++) {
      const x = this.a.at(p), y = this.b.at(p), d = this.out * x.d, e = this.out * y.d;
      if (r > 0 && d > -r && e > -r) {
        const far = Math.hypot(d + r, e + r) || 1, g = mul(add(mul(x.g, d + r), mul(y.g, e + r)), this.out / far), steep = dot(g, g);
        if (steep < 1e-6) break;
        p = sub(p, mul(g, (far - r) / steep));
      } else { const h = d > e ? x : y; p = sub(p, mul(h.g, h.d)); }
    }
    return p;
  }
  /** The nearest point of the line where they cross. */
  line(p: Point): Point | null {
    for (let k = 0; k < 12; k++) {
      const x = this.a.at(p), y = this.b.at(p), c = dot(x.g, y.g), det = 1 - c * c;
      if (det < 0.05) return null;
      p = sub(p, add(mul(x.g, (x.d - c * y.d) / det), mul(y.g, (y.d - c * x.d) / det)));
    }
    return p;
  }
}

/** Reads the edges of a mesh as it is now (positions `P`, triangles `T`, a dead one marked -1); `u` is the mesh's millimetre. For a touch at `c`, gives what finds the corner at a point, or nothing where there is no edge. */
export function edgeReader(P: ArrayLike<number>, T: ArrayLike<number>, u: number): (c: Point, radius: number, turned: number) => ((p: Point) => Corner | null) | null {
  const at = (v: number): Point => [P[3 * v]!, P[3 * v + 1]!, P[3 * v + 2]!];
  const faces: number[] = [];
  for (let t = 0; t < T.length / 3; t++) if (T[3 * t]! >= 0) faces.push(t);
  const corners = faces.map((t) => [T[3 * t]!, T[3 * t + 1]!, T[3 * t + 2]!] as const);
  const centres = corners.map((c) => mul(add(add(at(c[0]), at(c[1])), at(c[2])), 1 / 3));
  const areas = corners.map((c) => cross(sub(at(c[1]), at(c[0])), sub(at(c[2]), at(c[0]))));
  const near = grid(centres, SPAN * u), evened = new Map<number, Point>(), turns = new Map<number, number>();
  const even = (i: number): Point => { let n = evened.get(i); if (!n) evened.set(i, (n = unit(near(centres[i]!, (SPAN / 2) * u).reduce((s, j) => add(s, areas[j]!), [0, 0, 0] as Point)))); return n; };
  const turn = (i: number): number => { let m = turns.get(i); if (m === undefined) turns.set(i, (m = near(centres[i]!, SPAN * u).reduce((best, j) => Math.max(best, angle(even(i), even(j))), 0))); return m; };

  return (c, radius, turned) => {
    const local = near(c, radius + FIT * u), inside = new Set(local), byCorner = new Map<number, number[]>();
    for (const i of local) for (const v of corners[i]!) { const list = byCorner.get(v); if (list) list.push(i); else byCorner.set(v, [i]); }
    const beside = (i: number): number[] => corners[i]!.flatMap((v) => byCorner.get(v)!);
    const groups = (from: ReadonlySet<number>): number[][] => {
      const seen = new Set<number>(), out: number[][] = [];
      for (const i of from) {
        if (seen.has(i)) continue;
        const g = [i]; seen.add(i);
        for (let h = 0; h < g.length; h++) for (const j of beside(g[h]!)) if (from.has(j) && !seen.has(j)) { seen.add(j); g.push(j); }
        out.push(g);
      }
      return out;
    };
    // (the turns, only long ones: a lone ugly triangle is roughness, not an edge. Carried on over what turns a little less, and widened by a triangle, so that there are no gaps)
    const band = new Set<number>();
    for (const g of groups(new Set(local.filter((i) => turn(i) > turned)))) {
      const lo: Point = [Infinity, Infinity, Infinity], hi: Point = [-Infinity, -Infinity, -Infinity];
      for (const i of g) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k]!, centres[i]![k]!); hi[k] = Math.max(hi[k]!, centres[i]![k]!); }
      if (length(sub(hi, lo)) >= Math.max(8 * u, radius)) for (const i of g) band.add(i);
    }
    if (!band.size) return null;
    for (const i of band) for (const j of beside(i)) if (inside.has(j) && turn(j) > 0.6 * turned) band.add(j);
    for (const i of [...band]) for (const j of beside(i)) band.add(j);
    const surfaces = groups(new Set(local.filter((i) => !band.has(i)))).filter((g) => g.reduce((s, i) => s + length(areas[i]!) / 2, 0) > 20 * u * u);
    if (surfaces.length < 2) return null;
    const normals = new Map<number, Point>();
    for (const i of local) for (const v of corners[i]!) normals.set(v, add(normals.get(v) ?? [0, 0, 0], areas[i]!));
    const sides = surfaces.map((g) => { const ids = [...new Set(g.flatMap((i) => corners[i]!))], points = ids.map(at); return { ids, points, find: grid(points, 3 * u) }; });
    const banded = [...band].flatMap((i) => corners[i]!.map(at)), nearBand = grid(banded, BESIDE * u);

    const sheet = (side: (typeof sides)[number], p: Point): Sheet | null => {
      const ids = side.find(p, FIT * u);
      if (ids.length < 12) return null;
      const n = unit(ids.reduce((s, j) => add(s, unit(normals.get(side.ids[j]!)!)), [0, 0, 0] as Point));
      const e = unit(cross(n, Math.abs(n[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0])), f = cross(n, e);
      const o = mul(ids.reduce((s, j) => add(s, side.points[j]!), [0, 0, 0] as Point), 1 / ids.length);
      const A = Array.from({ length: 6 }, () => new Array<number>(6).fill(0)), b = new Array<number>(6).fill(0);
      for (const j of ids) {
        const d = sub(side.points[j]!, o), x = dot(d, e) / u, y = dot(d, f) / u, z = dot(d, n) / u, row = [1, x, y, x * x, x * y, y * y];
        const k = (1 - (length(sub(side.points[j]!, p)) / (FIT * u)) ** 2) ** 2 + 1e-3;
        for (let r = 0; r < 6; r++) { b[r]! += k * row[r]! * z; for (let s = 0; s < 6; s++) A[r]![s]! += k * row[r]! * row[s]!; }
      }
      for (let r = 3; r < 6; r++) A[r]![r]! += 1; // (a little pull toward flat)
      const w = solve(A, b);
      if (!w) return null;
      return {
        n,
        at(q) {
          const d = sub(q, o), x = dot(d, e) / u, y = dot(d, f) / u, hx = w[1]! + 2 * w[3]! * x + w[4]! * y, hy = w[2]! + w[4]! * x + 2 * w[5]! * y;
          const g = unit(sub(sub(n, mul(e, hx)), mul(f, hy)));
          return { d: (dot(d, n) - u * (w[0]! + w[1]! * x + w[2]! * y + w[3]! * x * x + w[4]! * x * y + w[5]! * y * y)) / Math.sqrt(1 + hx * hx + hy * hy), g };
        },
      };
    };
    return (p) => {
      if (!nearBand(p, BESIDE * u).length) return null;
      const two = sides.map((s) => ({ s, ids: s.find(p, 9 * u) })).filter((x) => x.ids.length)
        .map((x) => ({ s: x.s, far: x.ids.reduce((best, j) => Math.min(best, length(sub(x.s.points[j]!, p))), Infinity) })).sort((x, y) => x.far - y.far).slice(0, 2);
      if (two.length < 2) return null;
      const a = sheet(two[0]!.s, p), b = sheet(two[1]!.s, p);
      // (less than 30 degrees between them, and the line where they cross is not steady)
      if (!a || !b || dot(a.n, b.n) > 0.87) return null;
      // (an outward corner or an inward one: whether what is between them lies behind each sheet or in front of it)
      return new Corner(a, b, a.at(p).d + b.at(p).d <= 0 ? 1 : -1);
    };
  };
}

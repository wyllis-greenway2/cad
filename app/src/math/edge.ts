// An edge on a scanned mesh, which arrives rounded and ragged: the surface on each side of it is read on its own, as a gently curved sheet, and the edge is where the two sheets cross. (`sculptmesh.ts`: Magic's Crisp edges.)
import type { Point } from "./sculptmesh.ts";

const SPAN = 2.5, FIT = 9, BESIDE = 2, PATCH = 0.8, LINE = 3; // mm: the turn is measured over SPAN; a side is read over FIT; what is this near a turn goes onto its sheet

const add = (a: Point, b: Point): Point => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: Point, k: number): Point => [a[0] * k, a[1] * k, a[2] * k], dot = (a: Point, b: Point): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Point, b: Point): Point => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const length = (a: Point): number => Math.hypot(a[0], a[1], a[2]), unit = (a: Point): Point => mul(a, 1 / (length(a) || 1));
const angle = (a: Point, b: Point): number => Math.acos(Math.max(-1, Math.min(1, dot(a, b))));

// (cells are numbered, not named: this is looked up for every face and corner near the brush, and text keys were a quarter of the brush's time)
const cellKey = (x: number, y: number, z: number): number => ((x + 32768) * 65536 + y + 32768) * 65536 + z + 32768;
function grid(points: readonly Point[], cell: number): (p: Point, r: number) => number[] {
  const cells = new Map<number, number[]>();
  points.forEach((p, i) => { const k = cellKey(Math.floor(p[0] / cell), Math.floor(p[1] / cell), Math.floor(p[2] / cell)); const at = cells.get(k); if (at) at.push(i); else cells.set(k, [i]); });
  return (p, r) => {
    const out: number[] = [], rr = r * r;
    const x1 = Math.floor((p[0] + r) / cell), y1 = Math.floor((p[1] + r) / cell), z1 = Math.floor((p[2] + r) / cell);
    for (let x = Math.floor((p[0] - r) / cell); x <= x1; x++) for (let y = Math.floor((p[1] - r) / cell); y <= y1; y++) for (let z = Math.floor((p[2] - r) / cell); z <= z1; z++) {
      const here = cells.get(cellKey(x, y, z));
      if (here) for (const i of here) { const q = points[i]!, dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2]; if (dx * dx + dy * dy + dz * dz <= rr) out.push(i); }
    }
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
      } else { const h = d > e ? x : y; p = sub(p, mul(h.g, h.d)); if (Math.abs(h.d) < 1e-3) break; }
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

/** What a touch finds: whether a point is on a ridge (a long, narrow turn of the surface, not a shard by itself), and what finds the corner there, where the ridge parts two surfaces. */
export interface Found { on: (p: Point) => boolean; corner: ((p: Point) => Corner | null) | null }

/** Reads the edges of a mesh as it is now (positions `P`, triangles `T`, a dead one marked -1); `u` is the mesh's millimetre. For a touch at `c`, gives what is found there, or nothing where there is no ridge. A ridge has to run `least` far. */
export function edgeReader(P: ArrayLike<number>, T: ArrayLike<number>, u: number): (c: Point, radius: number, turned: number, least?: number) => Found | null {
  const at = (v: number): Point => [P[3 * v]!, P[3 * v + 1]!, P[3 * v + 2]!];
  // (a face is read the first time a touch comes near it, and kept for the rest of the stroke)
  const count = T.length / 3;
  const corners: (readonly [number, number, number])[] = [], centres: Point[] = [], areas: Point[] = [];
  const evened = new Map<number, Point>(), turns = new Map<number, number>();
  const read = (i: number): void => {
    if (corners[i]) return;
    const c = [T[3 * i]!, T[3 * i + 1]!, T[3 * i + 2]!] as const, p = at(c[0]), q = at(c[1]), r = at(c[2]);
    corners[i] = c; centres[i] = mul(add(add(p, q), r), 1 / 3); areas[i] = cross(sub(q, p), sub(r, p));
  };
  /** The faces with a corner in the box round a ball: cheap enough to look through the whole mesh for. */
  const boxed = (c: Point, r: number): number[] => {
    const out: number[] = [], x = c[0], y = c[1], z = c[2];
    for (let i = 0; i < count; i++) {
      const v = T[3 * i]!;
      if (v >= 0 && Math.abs(P[3 * v]! - x) <= r && Math.abs(P[3 * v + 1]! - y) <= r && Math.abs(P[3 * v + 2]! - z) <= r) out.push(i);
    }
    return out;
  };

  return (c, radius, turned, least = Math.max(8 * u, radius)) => {
    const reach = radius + FIT * u, around = boxed(c, reach + 2 * SPAN * u);
    for (const i of around) read(i);
    const found = grid(around.map((i) => centres[i]!), SPAN * u), near = (p: Point, r: number): number[] => found(p, r).map((j) => around[j]!);
    const even = (i: number): Point => { let n = evened.get(i); if (!n) evened.set(i, (n = unit(near(centres[i]!, (SPAN / 2) * u).reduce((s, j) => add(s, areas[j]!), [0, 0, 0] as Point)))); return n; };
    const turn = (i: number): number => { let m = turns.get(i); if (m === undefined) turns.set(i, (m = near(centres[i]!, SPAN * u).reduce((best, j) => Math.max(best, angle(even(i), even(j))), 0))); return m; };
    const local = near(c, reach), inside = new Set(local), byCorner = new Map<number, number[]>();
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
    /** Long and narrow, as an edge is: a patch of rough triangles as large as that is as wide as it is long. */
    const isLine = (g: readonly number[]): boolean => {
      const mine = new Set(g), along = (from: number): [number, number] => {
        const gone = new Map([[from, 0]]), queue = [from];
        let far = from;
        for (let h = 0; h < queue.length; h++) {
          const i = queue[h]!;
          for (const j of beside(i)) if (mine.has(j) && !gone.has(j)) { gone.set(j, gone.get(i)! + length(sub(centres[j]!, centres[i]!))); queue.push(j); if (gone.get(j)! > gone.get(far)!) far = j; }
        }
        return [far, gone.get(far)!];
      };
      const long = along(along(g[0]!)[0])[1];
      return long * long >= LINE * g.reduce((s, i) => s + length(areas[i]!) / 2, 0);
    };
    // (the turns, only long ones: a lone ugly triangle is roughness, not an edge. Carried on over what turns a little less, and widened by a triangle, so that there are no gaps)
    const band = new Set<number>();
    for (const g of groups(new Set(local.filter((i) => turn(i) > turned)))) {
      const lo: Point = [Infinity, Infinity, Infinity], hi: Point = [-Infinity, -Infinity, -Infinity];
      for (const i of g) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k]!, centres[i]![k]!); hi[k] = Math.max(hi[k]!, centres[i]![k]!); }
      if (length(sub(hi, lo)) >= least && isLine(g)) for (const i of g) band.add(i);
    }
    if (!band.size) return null;
    for (const i of band) for (const j of beside(i)) if (inside.has(j) && turn(j) > 0.6 * turned) band.add(j);
    for (const i of [...band]) for (const j of beside(i)) band.add(j);
    const banded = [...band].flatMap((i) => corners[i]!.map(at)), nearBand = grid(banded, BESIDE * u);
    const on = (p: Point): boolean => nearBand(p, BESIDE * u).length > 0;
    const surfaces = groups(new Set(local.filter((i) => !band.has(i)))).filter((g) => g.reduce((s, i) => s + length(areas[i]!) / 2, 0) > 20 * u * u);
    if (surfaces.length < 2) return { on, corner: null };
    const normals = new Map<number, Point>();
    for (const i of local) for (const v of corners[i]!) normals.set(v, add(normals.get(v) ?? [0, 0, 0], areas[i]!));
    const sides = surfaces.map((g) => { const ids = [...new Set(g.flatMap((i) => corners[i]!))], points = ids.map(at); return { ids, points, find: grid(points, 3 * u) }; });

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
    // (which two sides, and their sheets, are found once for each small patch and serve all the points in it)
    const patches = new Map<number, [Sheet | null, Sheet | null] | null>();
    const patch = (p: Point): [Sheet | null, Sheet | null] | null => {
      const cell = PATCH * u, x = Math.floor(p[0] / cell), y = Math.floor(p[1] / cell), z = Math.floor(p[2] / cell), key = cellKey(x, y, z);
      let got = patches.get(key);
      if (got === undefined) {
        const mid: Point = [(x + 0.5) * cell, (y + 0.5) * cell, (z + 0.5) * cell];
        const two = sides.map((s) => ({ s, far: s.find(mid, 9 * u).reduce((best, j) => Math.min(best, length(sub(s.points[j]!, mid))), Infinity) }))
          .filter((x) => x.far < Infinity).sort((x, y) => x.far - y.far).slice(0, 2);
        patches.set(key, (got = two.length < 2 ? null : [sheet(two[0]!.s, mid), sheet(two[1]!.s, mid)]));
      }
      return got;
    };
    return { on, corner: (p) => {
      if (!on(p)) return null;
      const got = patch(p);
      if (!got) return null;
      const [a, b] = got;
      // (less than 30 degrees between them, and the line where they cross is not steady)
      if (!a || !b || dot(a.n, b.n) > 0.87) return null;
      // (an outward corner or an inward one: whether what is between them lies behind each sheet or in front of it)
      return new Corner(a, b, a.at(p).d + b.at(p).d <= 0 ? 1 : -1);
    } };
  };
}

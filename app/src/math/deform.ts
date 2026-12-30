// A mesh deformed as if it were rubber (`dec_deform_cage`): an overall bow and twist taken out of it ("flatten"), then a lattice round it whose points carry everything inside along (a Bezier volume).
// The same maths makes what is shown while a point is dragged and what the step makes, so the two are one.

type V3 = [number, number, number];

export interface Deform {
  /** the part's own frame: its middle, and its long, middle and thin ways */
  o: V3; x: V3; y: V3; z: V3;
  /** the lattice's points along each way */
  n: [number, number, number];
  /** how far each point has been moved, in the frame's own lengths (x, y, z for each; x runs fastest) */
  d: number[];
  /** the warp found in the part: half-widths, the middle height, then the weights of the bends and twists */
  warp: number[];
  /** how much of the warp is taken out, 0 to 1 */
  flat: number;
}

export interface Soup { vertices: ArrayLike<number>; triangles: ArrayLike<number> }

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** The ways a symmetric 3 by 3 matrix stretches, largest first (Jacobi's turns). */
function ways(m: number[][]): V3[] {
  const a = m.map((r) => [...r]), v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let sweep = 0; sweep < 30; sweep++) for (const [p, q] of [[0, 1], [0, 2], [1, 2]] as const) {
    if (Math.abs(a[p]![q]!) < 1e-12) continue;
    const th = 0.5 * Math.atan2(2 * a[p]![q]!, a[q]![q]! - a[p]![p]!), c = Math.cos(th), s = Math.sin(th);
    for (const row of a) { const i = row[p]!, j = row[q]!; row[p] = c * i - s * j; row[q] = s * i + c * j; }
    for (let k = 0; k < 3; k++) { const i = a[p]![k]!, j = a[q]![k]!; a[p]![k] = c * i - s * j; a[q]![k] = s * i + c * j; }
    for (const row of v) { const i = row[p]!, j = row[q]!; row[p] = c * i - s * j; row[q] = s * i + c * j; }
  }
  return [0, 1, 2].sort((i, j) => a[j]![j]! - a[i]![i]!).map((i) => [v[0]![i]!, v[1]![i]!, v[2]![i]!]);
}

/** The two ways across the part turned, in their own plane, to where the rectangle round it is smallest, so that the lattice lines up with its edges (a square part spreads alike every way). */
function squared(V: ArrayLike<number>, o: V3, x: V3, y: V3): [V3, V3] {
  const step = 3 * Math.max(1, Math.floor(V.length / 3 / 4000)), at: [number, number][] = [];
  for (let i = 0; i < V.length; i += step) { const p = sub([V[i]!, V[i + 1]!, V[i + 2]!], o); at.push([dot(p, x), dot(p, y)]); }
  const size = (angle: number): [number, number] => {
    const c = Math.cos(angle), s = Math.sin(angle);
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const [u, v] of at) { const a = c * u + s * v, b = c * v - s * u; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
    return [a1 - a0, b1 - b0];
  };
  let best = 0, least = Infinity;
  for (let d = -45; d < 45; d += 0.5) { const [a, b] = size((d * Math.PI) / 180); if (a * b < least - 1e-9) { least = a * b; best = (d * Math.PI) / 180; } }
  const [a, b] = size(best), c = Math.cos(best), s = Math.sin(best);
  const u = unit([0, 1, 2].map((k) => c * x[k]! + s * y[k]!) as V3), v = unit([0, 1, 2].map((k) => c * y[k]! - s * x[k]!) as V3);
  return a >= b ? [u, v] : [v, [-u[0], -u[1], -u[2]]];
}

/** The bends and twists the warp is made of, at a place given from -1 to 1 across the part (a plain tilt is not one: it is no warp). */
const bends = (a: number, b: number): number[] => [a * a, a * b, b * b, a * a * a, a * a * b, a * b * b, b * b * b];

/** Solves the small square system (Gauss, the largest pivot first). */
function solve(m: number[][], r: number[]): number[] {
  const n = r.length, a = m.map((row, i) => [...row, r[i]!]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let i = c + 1; i < n; i++) if (Math.abs(a[i]![c]!) > Math.abs(a[p]![c]!)) p = i;
    [a[c], a[p]] = [a[p]!, a[c]!];
    if (Math.abs(a[c]![c]!) < 1e-12) continue;
    for (let i = 0; i < n; i++) {
      if (i === c) continue;
      const k = a[i]![c]! / a[c]![c]!;
      for (let j = c; j <= n; j++) a[i]![j]! -= k * a[c]![j]!;
    }
  }
  return a.map((row, i) => (Math.abs(row[i]!) < 1e-12 ? 0 : row[n]! / row[i]!));
}

export const local = (df: Deform, p: V3): V3 => { const q = sub(p, df.o); return [dot(q, df.x), dot(q, df.y), dot(q, df.z)]; };
const world = (df: Deform, q: V3): V3 => [0, 1, 2].map((k) => df.o[k]! + df.x[k]! * q[0] + df.y[k]! * q[1] + df.z[k]! * q[2]) as V3;

/** A point with the warp taken out, in the part's frame. */
function flattened(df: Deform, p: V3): V3 {
  const q = local(df, p), [ha, hb, mid, ...w] = df.warp;
  if (df.flat) {
    const f = bends(q[0] / ha!, q[1] / hb!);
    q[2] -= df.flat * (f.reduce((t, v, i) => t + v * w[i]!, 0) - mid!);
  }
  return q;
}

/** How far the warp found stands off flat, at its most (mm). */
export function warpOf(df: Deform): number {
  const [, , mid, ...w] = df.warp;
  let most = 0;
  for (let a = -1; a <= 1; a += 0.25) for (let b = -1; b <= 1; b += 0.25) most = Math.max(most, Math.abs(bends(a, b).reduce((t, v, i) => t + v * w[i]!, 0) - mid!));
  return most;
}

/** A lattice with no point moved, round this mesh, and the warp found in it: the part's ways are those its surface spreads along, each triangle counting by its size. */
export function deformFor(mesh: Soup, points: number): Deform {
  const V = mesh.vertices, T = mesh.triangles;
  const mids: V3[] = [], areas: number[] = [];
  for (let t = 0; t < T.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => { const i = 3 * T[t + k]!; return [V[i]!, V[i + 1]!, V[i + 2]!] as V3; }) as [V3, V3, V3];
    areas.push(Math.hypot(...cross(sub(b, a), sub(c, a))) / 2);
    mids.push([(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3]);
  }
  const all = areas.reduce((s, a) => s + a, 0) || 1;
  const o = [0, 1, 2].map((k) => mids.reduce((s, p, i) => s + p[k]! * areas[i]!, 0) / all) as V3;
  const spread = [0, 1, 2].map((r) => [0, 1, 2].map((c) => mids.reduce((s, p, i) => s + (p[r]! - o[r]!) * (p[c]! - o[c]!) * areas[i]!, 0) / all));
  const [x, y] = ways(spread) as [V3, V3, V3];
  const [long, wide] = squared(mesh.vertices, o, unit(x), unit(y));
  const df: Deform = { o, x: long, y: wide, z: unit(cross(long, wide)), n: [2, 2, 2], d: [], warp: [], flat: 0 };
  const q = mids.map((p) => local(df, p));
  const half = [0, 1].map((k) => q.reduce((most, p) => Math.max(most, Math.abs(p[k]!)), 1e-6)); // (one at a time: a large mesh has too many to pass in one call)
  // The warp is read from one face, the one that lies smoothest (the back of a carved panel): the carving and a raised border on the other side are design, not warp.
  const facing = mids.map((_, t) => { const [a, b, c] = [0, 1, 2].map((k) => { const i = 3 * T[3 * t + k]!; return [V[i]!, V[i + 1]!, V[i + 2]!] as V3; }) as [V3, V3, V3]; return dot(unit(cross(sub(b, a), sub(c, a))), df.z); });
  // (least squares over the triangles' middles: a tilt and a level are fitted beside the bends, and left in the part)
  const terms = q.map((p) => [1, p[0] / half[0]!, p[1] / half[1]!, ...bends(p[0] / half[0]!, p[1] / half[1]!)]);
  const fit = (use: (t: number) => boolean): { w: number[]; off: number; area: number } => {
    const m = Array.from({ length: 10 }, () => new Array<number>(10).fill(0)), r = new Array<number>(10).fill(0);
    let area = 0;
    terms.forEach((f, i) => { if (!use(i)) return; area += areas[i]!; for (let a = 0; a < 10; a++) { r[a]! += f[a]! * q[i]![2] * areas[i]!; for (let b = 0; b < 10; b++) m[a]![b]! += f[a]! * f[b]! * areas[i]!; } });
    const w = solve(m, r);
    let off = 0;
    terms.forEach((f, i) => { if (use(i)) off += (q[i]![2] - f.reduce((t, v, k) => t + v * w[k]!, 0)) ** 2 * areas[i]!; });
    return { w, off: off / (area || 1), area };
  };
  const faces = [1, -1].map((side) => fit((t) => facing[t]! * side > 0.7)).filter((f) => f.area > 0.15 * all);
  const w = (faces.sort((a, b) => a.off - b.off)[0] ?? fit(() => true)).w.slice(3);
  const middle = terms.reduce((s, f, i) => s + f.slice(3).reduce((t, v, k) => t + v * w[k]!, 0) * areas[i]!, 0) / all;
  df.warp = [half[0]!, half[1]!, middle, ...w];
  return withPoints(df, mesh, points);
}

/** The same with another number of points along the long ways, and none of them moved. A thin part has two through its thickness, moved as one. */
export function withPoints(df: Deform, mesh: Soup, points: number): Deform {
  const { lo, hi } = boundsOf(df, mesh);
  const thin = hi[2]! - lo[2]! < 0.35 * (hi[1]! - lo[1]!);
  const n: [number, number, number] = [points, points, thin ? 2 : points];
  return { ...df, n, d: new Array<number>(3 * n[0] * n[1] * n[2]).fill(0) };
}

const boxes = new WeakMap<Soup, { warp: number[]; flat: number; box: { lo: V3; hi: V3 } }>(); // (asked for at every turn of the view)
/** The box the lattice stands in: round the part as it is once flattened. */
export function boundsOf(df: Deform, mesh: Soup): { lo: V3; hi: V3 } {
  const had = boxes.get(mesh);
  if (had && had.warp === df.warp && had.flat === df.flat) return had.box;
  const lo: V3 = [Infinity, Infinity, Infinity], hi: V3 = [-Infinity, -Infinity, -Infinity], V = mesh.vertices;
  for (let i = 0; i < V.length; i += 3) {
    const q = flattened(df, [V[i]!, V[i + 1]!, V[i + 2]!]);
    for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k]!, q[k]!); hi[k] = Math.max(hi[k]!, q[k]!); }
  }
  for (let k = 0; k < 3; k++) if (!(hi[k]! - lo[k]! > 1e-6)) hi[k] = lo[k]! + 1;
  boxes.set(mesh, { warp: df.warp, flat: df.flat, box: { lo, hi } });
  return { lo, hi };
}

const CHOOSE = [[1], [1, 1], [1, 2, 1], [1, 3, 3, 1], [1, 4, 6, 4, 1], [1, 5, 10, 10, 5, 1]];
const weights = (n: number, t: number): number[] => CHOOSE[n - 1]!.map((c, i) => c * t ** i * (1 - t) ** (n - 1 - i));

/** What stays the same while points are dragged: each corner flattened, and how much each point's row of the lattice pulls on it. */
const steady = new WeakMap<Soup, { warp: number[]; flat: number; n: string; q: Float64Array; w: Float32Array }>();
function prepared(df: Deform, mesh: Soup): { q: Float64Array; w: Float32Array } {
  const n = df.n.join(), had = steady.get(mesh);
  if (had && had.warp === df.warp && had.flat === df.flat && had.n === n) return had;
  const { lo, hi } = boundsOf(df, mesh), V = mesh.vertices, count = V.length / 3, wide = df.n[0] + df.n[1] + df.n[2];
  const q = new Float64Array(V.length), w = new Float32Array(count * wide);
  for (let i = 0; i < count; i++) {
    const at = flattened(df, [V[3 * i]!, V[3 * i + 1]!, V[3 * i + 2]!]);
    q.set(at, 3 * i);
    let o = i * wide;
    for (let k = 0; k < 3; k++) for (const v of weights(df.n[k]!, Math.max(0, Math.min(1, (at[k]! - lo[k]!) / (hi[k]! - lo[k]!))))) w[o++] = v;
  }
  const made = { warp: df.warp, flat: df.flat, n, q, w };
  steady.set(mesh, made);
  return made;
}

/** Every corner of the mesh where the deforming puts it (into `out`, when one is given). */
export function deformed(df: Deform, mesh: Soup, out: Float32Array = new Float32Array(mesh.vertices.length)): Float32Array {
  const { q, w } = prepared(df, mesh), [nx, ny, nz] = df.n, wide = nx + ny + nz;
  // (only the points that were moved pull)
  const pulls: number[][] = [];
  for (let c = 0, at = 0; c < nz; c++) for (let b = 0; b < ny; b++) for (let a = 0; a < nx; a++, at += 3)
    if (df.d[at] || df.d[at + 1] || df.d[at + 2]) pulls.push([a, nx + b, nx + ny + c, df.d[at]!, df.d[at + 1]!, df.d[at + 2]!]);
  const [ox, oy, oz] = df.o, [xx, xy, xz] = df.x, [yx, yy, yz] = df.y, [zx, zy, zz] = df.z;
  for (let i = 0, o = 0; i < q.length; i += 3, o += wide) {
    let x = q[i]!, y = q[i + 1]!, z = q[i + 2]!;
    for (const p of pulls) {
      const k = w[o + p[0]!]! * w[o + p[1]!]! * w[o + p[2]!]!;
      x += k * p[3]!; y += k * p[4]!; z += k * p[5]!;
    }
    out[i] = ox + xx * x + yx * y + zx * z;
    out[i + 1] = oy + xy * x + yy * y + zy * z;
    out[i + 2] = oz + xz * x + yz * y + zz * z;
  }
  return out;
}

/** What is taken hold of: the lattice's points, or on a thin part each pair through the thickness as one. Each with where it shows. */
export function handles(df: Deform, mesh: Soup): { at: V3; points: number[] }[] {
  const { lo, hi } = boundsOf(df, mesh), [nx, ny, nz] = df.n;
  const place = (a: number, b: number, c: number): { at: V3; point: number } => {
    const point = a + nx * (b + ny * c);
    const q = [a / (nx - 1), b / (ny - 1), c / (nz - 1)].map((t, k) => lo[k]! + (hi[k]! - lo[k]!) * t + df.d[3 * point + k]!) as V3;
    return { at: world(df, q), point };
  };
  const out: { at: V3; points: number[] }[] = [];
  for (let b = 0; b < ny; b++) for (let a = 0; a < nx; a++) {
    if (nz === 2) {
      const low = place(a, b, 0), high = place(a, b, 1);
      out.push({ at: low.at.map((v, k) => (v + high.at[k]!) / 2) as V3, points: [low.point, high.point] });
    } else for (let c = 0; c < nz; c++) if (a % (nx - 1) === 0 || b % (ny - 1) === 0 || c % (nz - 1) === 0) { const p = place(a, b, c); out.push({ at: p.at, points: [p.point] }); }
  }
  return out;
}

/** The lines between handles that stand next to each other, as pairs of ends. */
export function netOf(df: Deform, mesh: Soup): Float32Array {
  const got = handles(df, mesh), [nx, ny, nz] = df.n, where = new Map<number, V3>();
  for (const h of got) for (const p of h.points) where.set(p, h.at);
  const out: number[] = [];
  for (let c = 0; c < (nz === 2 ? 1 : nz); c++) for (let b = 0; b < ny; b++) for (let a = 0; a < nx; a++) {
    const here = where.get(a + nx * (b + ny * c));
    for (const [da, db, dc] of [[1, 0, 0], [0, 1, 0], [0, 0, 1]] as const) {
      if (a + da >= nx || b + db >= ny || c + dc >= (nz === 2 ? 1 : nz)) continue;
      const next = where.get(a + da + nx * (b + db + ny * (c + dc)));
      if (here && next) out.push(...here, ...next);
    }
  }
  return Float32Array.from(out);
}

/** A handle moved by `by` (in the world). */
export function moved(df: Deform, points: readonly number[], by: V3): Deform {
  const d = [...df.d], q: V3 = [dot(by, df.x), dot(by, df.y), dot(by, df.z)];
  for (const p of points) for (let k = 0; k < 3; k++) d[3 * p + k]! += q[k]!;
  return { ...df, d };
}

/** The mesh with no edge longer than the length given, the long ones halved until so: a large flat triangle could not bend. Both sides of an edge halve it alike, so what closed still closes. */
export function refined(mesh: Soup, long: number): { vertices: number[]; triangles: number[] } {
  const V = Array.from(mesh.vertices);
  let T = Array.from(mesh.triangles);
  // (a square root written out: `Math.hypot` of three numbers is many times slower, and a large mesh asks this millions of times)
  const length = (a: number, b: number): number => { const x = V[3 * a]! - V[3 * b]!, y = V[3 * a + 1]! - V[3 * b + 1]!, z = V[3 * a + 2]! - V[3 * b + 2]!; return Math.sqrt(x * x + y * y + z * z); };
  for (let pass = 0; pass < 12; pass++) {
    const halves = new Map<number, number>();
    const half = (a: number, b: number): number | null => {
      if (!(length(a, b) > long)) return null;
      const key = a < b ? a * 67108864 + b : b * 67108864 + a; // (a number for the pair, far quicker than a text on a large mesh)
      let m = halves.get(key);
      if (m === undefined) { m = V.length / 3; V.push((V[3 * a]! + V[3 * b]!) / 2, (V[3 * a + 1]! + V[3 * b + 1]!) / 2, (V[3 * a + 2]! + V[3 * b + 2]!) / 2); halves.set(key, m); }
      return m;
    };
    const next: number[] = [];
    for (let t = 0; t < T.length; t += 3) {
      const c = [T[t]!, T[t + 1]!, T[t + 2]!], m = [half(c[0]!, c[1]!), half(c[1]!, c[2]!), half(c[2]!, c[0]!)];
      const cut = m.filter((v) => v !== null).length;
      if (!cut) next.push(...c);
      else if (cut === 3) next.push(c[0]!, m[0]!, m[2]!, m[0]!, c[1]!, m[1]!, m[2]!, m[1]!, c[2]!, m[0]!, m[1]!, m[2]!);
      else {
        // (turned so that the one edge cut is the first, or the two cut are the first two)
        let k = 0;
        while (cut === 1 ? m[k] === null : m[k] === null || m[(k + 1) % 3] === null) k++;
        const a = c[k]!, b = c[(k + 1) % 3]!, d = c[(k + 2) % 3]!, ab = m[k]!, bd = m[(k + 1) % 3]!;
        if (cut === 1) next.push(a, ab, d, ab, b, d);
        else next.push(ab, b, bd, a, ab, bd, a, bd, d);
      }
    }
    T = next;
    if (!halves.size) break;
  }
  return { vertices: V, triangles: T };
}

/** The mesh made ready to be deformed: fine enough to bend smoothly (no edge longer than a twentieth of its size). */
export function readied(mesh: Soup): { vertices: number[]; triangles: number[] } {
  const V = mesh.vertices, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < V.length; i++) { lo[i % 3] = Math.min(lo[i % 3]!, V[i]!); hi[i % 3] = Math.max(hi[i % 3]!, V[i]!); }
  return refined(mesh, Math.hypot(hi[0]! - lo[0]!, hi[1]! - lo[1]!, hi[2]! - lo[2]!) / 20);
}

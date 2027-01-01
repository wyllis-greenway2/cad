// Mesh to CAD test bed: odd meshes through convert() (prototype: never imported by app code).
//   node prototypes/mesh-cad/check-odd.ts [nameFilter] [--each] [--list] [--plans] [--only=exactName]
// Each case makes a mesh the bench does not have (empty, one triangle, soup, open, inside out, flat, tiny, huge, far off, rough, crossing itself, NaN, many triangles), runs convert, and checks:
// - it does not throw and does not take over 10 s (under 100,000 triangles);
// - no NaN or Infinity anywhere in the answer;
// - every plan's recipe is a valid one (`recipeFaults`: outlines closed, not crossing themselves, no side without length, slabs of positive height, holes inside their outer and apart,
//   a revolve's profile not left of the axis, a loft's sections of equal counts and rising, a frame square and of unit length);
// - every plan's recipe tessellates to a closed mesh of positive volume;
// - a first plan that is not the mesh itself stands within what its Fit says, measured again here with other points (and within what convert calls acceptable).
// `rot:` cases: a corpus part as it is, turned a random way and mirrored: level, kind and fit are compared. `knob:` cases: extreme knobs. `snap:` cases: every snap of the first plan turned off,
// one at a time.
// --each: one node process per case (120 s each), so a case that hangs is named and the rest still run. Rows: ok, warn (a difference worth reading, not a fault), FAIL.
import { spawnSync } from "node:child_process";
import type { Mesh, Recipe, Knobs, Answer, Outline, Region, Frame, V2, Plan } from "../../app/src/meshcad/compiler/types.ts";
import { DEFAULT_KNOBS, isRing } from "../../app/src/meshcad/compiler/types.ts";
import { prepared, nearestOn, samples, type Prepared } from "../../app/src/meshcad/compiler/prepare.ts";
import { tessellate, outlinePoints, areaOf, volumeOfMesh } from "../../app/src/meshcad/compiler/tessellate.ts";
import { convert } from "../../app/src/meshcad/compiler/convert.ts";
import { rng } from "../../app/src/meshcad/compiler/kit.ts";
import { CORPUS } from "./corpus.ts";
import { noisy, refined } from "./noise.ts";

type M = { vertices: number[]; triangles: number[] };
const TAU = 2 * Math.PI;
const args = process.argv.slice(2), flag = (name: string): string | null => { const a = args.find((x) => x === `--${name}` || x.startsWith(`--${name}=`)); return a === undefined ? null : a.includes("=") ? a.slice(a.indexOf("=") + 1) : ""; };
const filter = args.find((a) => !a.startsWith("--")) ?? "", only = flag("only");
const clock = (): number => Number(process.hrtime.bigint()) / 1e9;
const f = (x: number, d = 3): string => (Number.isFinite(x) ? x.toFixed(d) : String(x));

// ---------- meshes ----------
/** A box as a closed grid of quads over the given coordinates (two each: 12 triangles). `skip`: a face left out (0 to 5: -x +x -y +y -z +z). */
function gridBox(xs: number[], ys: number[], zs: number[], skip = -1): M {
  const c = [xs, ys, zs], id = new Map<string, number>(), vertices: number[] = [], triangles: number[] = [];
  const v = (i: number, j: number, k: number): number => { const key = `${i},${j},${k}`; let n = id.get(key); if (n === undefined) { n = vertices.length / 3; id.set(key, n); vertices.push(xs[i]!, ys[j]!, zs[k]!); } return n; };
  for (let axis = 0; axis < 3; axis++) for (let side = 0; side < 2; side++) {
    if (skip === 2 * axis + side) continue;
    const u = (axis + 1) % 3, w = (axis + 2) % 3, at = side ? c[axis]!.length - 1 : 0;
    const q = (a: number, b: number): number => { const ijk = [0, 0, 0]; ijk[axis] = at; ijk[u] = a; ijk[w] = b; return v(ijk[0]!, ijk[1]!, ijk[2]!); };
    for (let a = 0; a + 1 < c[u]!.length; a++) for (let b = 0; b + 1 < c[w]!.length; b++) {
      const p = [q(a, b), q(a + 1, b), q(a + 1, b + 1), q(a, b + 1)];
      if (!side) p.reverse();
      triangles.push(p[0]!, p[1]!, p[2]!, p[0]!, p[2]!, p[3]!);
    }
  }
  return { vertices, triangles };
}
const box = (w: number, h: number, d: number, skip = -1): M => gridBox([0, w], [0, h], [0, d], skip);
const steps = (n: number, len: number): number[] => Array.from({ length: n + 1 }, (_, i) => (i * len) / n);
/** Coordinates from 0 to `len` whose steps grow by `ratio` from the first to the last. */
function graded(n: number, len: number, ratio: number): number[] {
  const w = Array.from({ length: n }, (_, i) => Math.pow(ratio, i / (n - 1))), sum = w.reduce((a, b) => a + b, 0), out = [0];
  for (const x of w) out.push(out[out.length - 1]! + (x * len) / sum);
  return out;
}
function cylinder(r: number, h: number, n: number, caps: boolean, rings = 1): M {
  const vertices: number[] = [], triangles: number[] = [];
  for (let k = 0; k <= rings; k++) for (let i = 0; i < n; i++) vertices.push(r * Math.cos((TAU * i) / n), r * Math.sin((TAU * i) / n), (h * k) / rings);
  for (let k = 0; k < rings; k++) for (let i = 0; i < n; i++) { const a = k * n + i, b = k * n + ((i + 1) % n); triangles.push(a, b, b + n, a, b + n, a + n); }
  if (caps) {
    const lo = vertices.length / 3; vertices.push(0, 0, 0, 0, 0, h);
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; triangles.push(lo, j, i, lo + 1, rings * n + i, rings * n + j); }
  }
  return { vertices, triangles };
}
function sphere(r: number, n: number, m: number): M {
  const vertices: number[] = [0, 0, -r], triangles: number[] = [];
  for (let k = 1; k < m; k++) { const a = -Math.PI / 2 + (Math.PI * k) / m; for (let i = 0; i < n; i++) vertices.push(r * Math.cos(a) * Math.cos((TAU * i) / n), r * Math.cos(a) * Math.sin((TAU * i) / n), r * Math.sin(a)); }
  const top = vertices.length / 3; vertices.push(0, 0, r);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; triangles.push(0, 1 + j, 1 + i, top, 1 + (m - 2) * n + i, 1 + (m - 2) * n + j); }
  for (let k = 0; k < m - 2; k++) for (let i = 0; i < n; i++) { const a = 1 + k * n + i, b = 1 + k * n + ((i + 1) % n); triangles.push(a, b, b + n, a, b + n, a + n); }
  return { vertices, triangles };
}
function torus(R: number, r: number, nu: number, nv: number): M {
  const vertices: number[] = [], triangles: number[] = [];
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const u = (TAU * i) / nu, w = (TAU * j) / nv, d = R + r * Math.cos(w); vertices.push(d * Math.cos(u), d * Math.sin(u), r * Math.sin(w)); }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * nv + j, b = ((i + 1) % nu) * nv + j, c = ((i + 1) % nu) * nv + ((j + 1) % nv), d = i * nv + ((j + 1) % nv); triangles.push(a, b, c, a, c, d); }
  return { vertices, triangles };
}
/** A round wire of radius r wound as a spring, closed at both ends. */
function spring(R: number, r: number, pitch: number, turns: number, nu: number, nv: number): M {
  const vertices: number[] = [], triangles: number[] = [], c = pitch / TAU, L = Math.hypot(R, c);
  for (let i = 0; i <= nu; i++) {
    const t = (TAU * turns * i) / nu, o = [R * Math.cos(t), R * Math.sin(t), c * t], N = [-Math.cos(t), -Math.sin(t), 0], B = [(c * Math.sin(t)) / L, (-c * Math.cos(t)) / L, R / L];
    for (let j = 0; j < nv; j++) { const w = (TAU * j) / nv, x = r * Math.cos(w), y = r * Math.sin(w); vertices.push(o[0]! + x * N[0]! + y * B[0]!, o[1]! + x * N[1]! + y * B[1]!, o[2]! + x * N[2]! + y * B[2]!); }
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * nv + j, b = (i + 1) * nv + j, cc = (i + 1) * nv + ((j + 1) % nv), d = i * nv + ((j + 1) % nv); triangles.push(a, cc, b, a, d, cc); }
  const lo = vertices.length / 3; vertices.push(R, 0, 0, R * Math.cos(TAU * turns), R * Math.sin(TAU * turns), c * TAU * turns);
  for (let j = 0; j < nv; j++) { const k = (j + 1) % nv; triangles.push(lo, j, k, lo + 1, nu * nv + k, nu * nv + j); }
  return { vertices, triangles };
}
function sheet(w: number, h: number, n: number): M {
  const vertices: number[] = [], triangles: number[] = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) vertices.push((w * i) / n, (h * j) / n, 0);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; triangles.push(a, a + 1, a + n + 2, a, a + n + 2, a + n + 1); }
  return { vertices, triangles };
}
const plain = (m: Mesh): M => ({ vertices: Array.from(m.vertices), triangles: Array.from(m.triangles) });
const moved = (m: Mesh, g: (x: number, y: number, z: number) => number[]): M => { const v: number[] = []; for (let i = 0; i + 2 < m.vertices.length; i += 3) v.push(...g(m.vertices[i]!, m.vertices[i + 1]!, m.vertices[i + 2]!)); return { vertices: v, triangles: Array.from(m.triangles) }; };
const scaled = (m: Mesh, s: number): M => moved(m, (x, y, z) => [s * x, s * y, s * z]);
const shifted = (m: Mesh, dx: number, dy: number, dz: number): M => moved(m, (x, y, z) => [x + dx, y + dy, z + dz]);
const flipped = (m: Mesh): M => { const t = Array.from(m.triangles); for (let i = 0; i + 2 < t.length; i += 3) { const a = t[i + 1]!; t[i + 1] = t[i + 2]!; t[i + 2] = a; } return { vertices: Array.from(m.vertices), triangles: t }; };
const mirrored = (m: Mesh): M => flipped(moved(m, (x, y, z) => [-x, y, z]));
/** Turned a random way about the origin (the same for the same seed). */
function turned(m: Mesh, seed: number): M {
  const r = rng(seed), u1 = r(), u2 = TAU * r(), u3 = TAU * r(), a = Math.sqrt(1 - u1) * Math.sin(u2), b = Math.sqrt(1 - u1) * Math.cos(u2), c = Math.sqrt(u1) * Math.sin(u3), d = Math.sqrt(u1) * Math.cos(u3);
  const R = [1 - 2 * (b * b + c * c), 2 * (a * b - c * d), 2 * (a * c + b * d), 2 * (a * b + c * d), 1 - 2 * (a * a + c * c), 2 * (b * c - a * d), 2 * (a * c - b * d), 2 * (b * c + a * d), 1 - 2 * (a * a + b * b)];
  return moved(m, (x, y, z) => [R[0]! * x + R[1]! * y + R[2]! * z, R[3]! * x + R[4]! * y + R[5]! * z, R[6]! * x + R[7]! * y + R[8]! * z]);
}
/** Every triangle with three corners of its own. */
function soup(m: Mesh): M {
  const vertices: number[] = [], triangles: number[] = [];
  for (let i = 0; i < m.triangles.length; i++) { const v = 3 * m.triangles[i]!; vertices.push(m.vertices[v]!, m.vertices[v + 1]!, m.vertices[v + 2]!); triangles.push(i); }
  return { vertices, triangles };
}
function joined(...all: Mesh[]): M {
  const vertices: number[] = [], triangles: number[] = [];
  for (const m of all) { const at = vertices.length / 3; for (let i = 0; i < m.vertices.length; i++) vertices.push(m.vertices[i]!); for (let i = 0; i < m.triangles.length; i++) triangles.push(m.triangles[i]! + at); }
  return { vertices, triangles };
}
/** Triangles without area put in: a corner named twice, three corners on one line (a new corner in the middle of a side), and a sliver a millionth of a side high. */
function withDegenerate(m: Mesh, every: number): M {
  const out = plain(m), nt = m.triangles.length / 3;
  for (let t = 0; t < nt; t += every) {
    const a = m.triangles[3 * t]!, b = m.triangles[3 * t + 1]!, c = m.triangles[3 * t + 2]!, mid = out.vertices.length / 3;
    out.vertices.push((m.vertices[3 * a]! + m.vertices[3 * b]!) / 2, (m.vertices[3 * a + 1]! + m.vertices[3 * b + 1]!) / 2, (m.vertices[3 * a + 2]! + m.vertices[3 * b + 2]!) / 2);
    out.triangles.push(a, a, b, a, mid, b, c, c, c);
  }
  return out;
}
/** Some triangles cut in four at the middles of their sides, their neighbours left whole: corners in the middle of a neighbour's side, as a CAD export of faces meshed one by one has them. */
function splitSome(m: Mesh, pick: (t: number) => boolean): M {
  const out: M = { vertices: Array.from(m.vertices), triangles: [] }, mid = new Map<string, number>();
  const half = (a: number, b: number): number => { const key = a < b ? `${a},${b}` : `${b},${a}`; let k = mid.get(key); if (k === undefined) { k = out.vertices.length / 3; mid.set(key, k); for (let c = 0; c < 3; c++) out.vertices.push((m.vertices[3 * a + c]! + m.vertices[3 * b + c]!) / 2); } return k; };
  for (let t = 0; 3 * t + 2 < m.triangles.length; t++) {
    const a = m.triangles[3 * t]!, b = m.triangles[3 * t + 1]!, c = m.triangles[3 * t + 2]!;
    if (!pick(t)) { out.triangles.push(a, b, c); continue; }
    const ab = half(a, b), bc = half(b, c), ca = half(c, a);
    out.triangles.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
  }
  return out;
}
const part = (name: string): (typeof CORPUS)[number] => { const p = CORPUS.find((x) => x.name === name); if (!p) throw new Error(`no part ${name}`); return p; };
const lBracket = (): M => plain(part("l-bracket").mesh());

// ---------- the validator ----------
const finite = (...x: number[]): boolean => x.every((v) => typeof v === "number" && Number.isFinite(v));
/** Every number of a value (deep) is finite: the path of the first that is not, or "". */
function notFinite(v: unknown, path = "", depth = 0): string {
  if (typeof v === "number") return Number.isFinite(v) ? "" : `${path}=${v}`;
  if (v === null || v === undefined || typeof v !== "object" || depth > 12) return "";
  if (ArrayBuffer.isView(v) || Array.isArray(v)) { const a = v as ArrayLike<unknown>; for (let i = 0; i < a.length; i++) { const x = a[i]; if (typeof x === "number") { if (!Number.isFinite(x)) return `${path}[${i}]=${x}`; } else { const r = notFinite(x, `${path}[${i}]`, depth + 1); if (r) return r; } } return ""; }
  for (const [k, x] of Object.entries(v)) { const r = notFinite(x, `${path}.${k}`, depth + 1); if (r) return r; }
  return "";
}
/** Whether two straight pieces cross properly (not merely touch at an end), pieces of a scale `eps`. */
function cross(a: V2, b: V2, c: V2, d: V2, eps: number): boolean {
  const o = (p: V2, q: V2, r: V2): number => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const la = Math.hypot(b[0] - a[0], b[1] - a[1]), lc = Math.hypot(d[0] - c[0], d[1] - c[1]);
  if (la < eps || lc < eps) return false;
  const d1 = o(a, b, c) / la, d2 = o(a, b, d) / la, d3 = o(c, d, a) / lc, d4 = o(c, d, b) / lc;
  return ((d1 > eps && d2 < -eps) || (d1 < -eps && d2 > eps)) && ((d3 > eps && d4 < -eps) || (d3 < -eps && d4 > eps));
}
function crossings(p: V2[], q: V2[] | null, eps: number): number {
  let n = 0;
  if (q) { for (let i = 0; i < p.length; i++) for (let j = 0; j < q.length; j++) if (cross(p[i]!, p[(i + 1) % p.length]!, q[j]!, q[(j + 1) % q.length]!, eps)) n++; return n; }
  for (let i = 0; i < p.length; i++) for (let j = i + 2; j < p.length; j++) { if (i === 0 && j === p.length - 1) continue; if (cross(p[i]!, p[i + 1]!, p[j]!, p[(j + 1) % p.length]!, eps)) n++; }
  return n;
}
function inside(p: V2[], x: number, y: number): boolean {
  let inn = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i]!, b = p[j]!; if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) inn = !inn; }
  return inn;
}
/** How far (x, y) lies from the outline's pieces. */
function offOutline(p: V2[], x: number, y: number): number {
  let best = Infinity;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[j]!, b = p[i]!, ux = b[0] - a[0], uy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * ux + (y - a[1]) * uy) / (ux * ux + uy * uy || 1))); best = Math.min(best, Math.hypot(a[0] + t * ux - x, a[1] + t * uy - y)); }
  return best;
}
/** The faults of one outline, and its points (for the checks between outlines). `scale`: the size of the part. */
function outlineFaults(o: Outline, scale: number, where: string, faults: string[], soft: string[]): V2[] {
  const eps = 1e-7 * Math.max(scale, 1e-9);
  if (isRing(o)) {
    if (!finite(o.c[0], o.c[1], o.r)) { faults.push(`${where}: ring not finite`); return []; }
    if (!(o.r > eps)) faults.push(`${where}: ring of radius ${o.r}`);
    return outlinePoints(o, Math.max(1e-4 * scale, o.r / 500));
  }
  if (!o || !Array.isArray(o.sides) || !o.start) { faults.push(`${where}: not an outline`); return []; }
  if (notFinite(o)) { faults.push(`${where}: ${notFinite(o)}`); return []; }
  if (o.sides.length < 2 && o.sides[0]?.kind !== "curve") { faults.push(`${where}: ${o.sides.length} side(s)`); if (!o.sides.length) return []; } // (one curve side that ends where it starts is a closed free curve)
  let at = o.start;
  for (let i = 0; i < o.sides.length; i++) {
    const s = o.sides[i]!, l = Math.hypot(s.to[0] - at[0], s.to[1] - at[1]);
    if (s.kind !== "line" && s.kind !== "arc" && s.kind !== "curve") faults.push(`${where}: side ${i} of kind ${(s as { kind: string }).kind}`);
    if (l <= eps && !(s.kind === "curve" && s.through.length >= 2)) faults.push(`${where}: side ${i} (${s.kind}) of length ${l.toExponential(1)}`);
    else if (l < 1e-5 * scale) soft.push(`${where}: side ${i} (${s.kind}) only ${l.toExponential(1)} long`);
    if (s.kind === "arc" && Math.abs(s.bulge) > 20) faults.push(`${where}: side ${i} arc of bulge ${s.bulge}`);
    if (s.kind === "curve" && !s.through.length) soft.push(`${where}: side ${i} a curve through nothing`);
    at = s.to;
  }
  if (Math.hypot(at[0] - o.start[0], at[1] - o.start[1]) > eps) faults.push(`${where}: open by ${Math.hypot(at[0] - o.start[0], at[1] - o.start[1]).toExponential(1)}`);
  let p: V2[];
  try { p = outlinePoints(o, 2e-4 * Math.max(scale, 1e-9)); } catch (e) { faults.push(`${where}: outlinePoints threw ${(e as Error).message}`); return []; }
  if (p.length < 3) { faults.push(`${where}: ${p.length} points`); return p; }
  if (p.length <= 4000) { const n = crossings(p, null, 1e-6 * scale); if (n) faults.push(`${where}: crosses itself ${n} times`); }
  const area = areaOf(o);
  if (!(Math.abs(area) > 1e-10 * scale * scale)) faults.push(`${where}: area ${area}`);
  return p;
}
function regionFaults(regions: Region[], scale: number, where: string, faults: string[], soft: string[]): void {
  if (!Array.isArray(regions) || !regions.length) { faults.push(`${where}: no region`); return; }
  const outers: V2[][] = [], tol = 1e-6 * scale;
  regions.forEach((g, gi) => {
    const w = `${where} region ${gi}`, outer = outlineFaults(g.outer, scale, `${w} outer`, faults, soft), holes = g.holes.map((h, hi) => outlineFaults(h, scale, `${w} hole ${hi}`, faults, soft));
    if (areaOf(g.outer) < 0) soft.push(`${w} outer clockwise`);
    outers.push(outer);
    if (outer.length < 3) return;
    holes.forEach((h, hi) => {
      if (h.length < 3) return;
      let out = 0, worst = 0;
      for (const q of h) if (!inside(outer, q[0], q[1])) { const d = offOutline(outer, q[0], q[1]); if (d > tol) { out++; worst = Math.max(worst, d); } }
      if (out) faults.push(`${w} hole ${hi}: ${out} of ${h.length} points outside the outer (by ${worst.toExponential(1)})`);
      else if (h.length * outer.length < 4e6 && crossings(h, outer, tol)) faults.push(`${w} hole ${hi} crosses the outer`);
      for (let hj = 0; hj < hi; hj++) { const o = holes[hj]!; if (o.length < 3) continue; if ((h.length * o.length < 4e6 && crossings(h, o, tol)) || inside(o, h[0]![0], h[0]![1]) || inside(h, o[0]![0], o[0]![1])) faults.push(`${w} holes ${hj} and ${hi} overlap`); }
    });
  });
  for (let i = 0; i < outers.length; i++) for (let j = 0; j < i; j++) { const a = outers[i]!, b = outers[j]!; if (a.length < 3 || b.length < 3) continue; if (a.length * b.length < 4e6 && crossings(a, b, tol)) faults.push(`${where}: regions ${j} and ${i} cross`); }
}
function frameFaults(fr: Frame, where: string, faults: string[]): void {
  if (!fr || notFinite(fr)) { faults.push(`${where}: frame ${fr ? notFinite(fr) : "missing"}`); return; }
  const d = (a: number[], b: number[]): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!, { x, y, z } = fr;
  const c = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
  if (Math.abs(d(x, x) - 1) > 1e-6 || Math.abs(d(y, y) - 1) > 1e-6 || Math.abs(d(z, z) - 1) > 1e-6) faults.push(`${where}: frame not of unit length`);
  else if (Math.abs(d(x, y)) > 1e-6 || Math.abs(d(y, z)) > 1e-6 || Math.abs(d(x, z)) > 1e-6) faults.push(`${where}: frame not square`);
  else if (d(c, z) < 0.999) faults.push(`${where}: frame left-handed`);
}
/** What is wrong with a recipe (`faults`), and what is merely odd (`soft`). `scale`: the size of the mesh it was made from. */
export function recipeFaults(r: Recipe, scale: number): { faults: string[]; soft: string[] } {
  const faults: string[] = [], soft: string[] = [], bad = notFinite(r);
  if (bad) { faults.push(`not finite: ${bad}`); return { faults, soft }; }
  const tiny = 1e-7 * Math.max(scale, 1e-9);
  if (r.kind === "surfaces") {
    const nv = r.vertices.length / 3, nt = r.triangles.length / 3;
    if (nv !== Math.floor(nv) || nt !== Math.floor(nt) || nt < 4) faults.push(`surfaces: ${nv} corners, ${nt} triangles`);
    if (r.triangles.some((v) => !(v >= 0 && v < nv) || v !== Math.floor(v))) faults.push("surfaces: a triangle names no corner");
    if (r.label.length !== nt) faults.push(`surfaces: ${r.label.length} labels for ${nt} triangles`);
    if (r.label.some((l) => !(l >= -1 && l < r.shapes.length) || l !== Math.floor(l))) faults.push("surfaces: a label names no shape");
    r.shapes.forEach((s, i) => {
      if (s.type !== "plane" && !(s.type === "cone" ? (s.half ?? 0) > 0 && (s.half ?? 0) < Math.PI / 2 : (s.r ?? 0) > 0)) faults.push(`surfaces: shape ${i} (${s.type}) r ${s.r} half ${s.half}`);
      if (s.type === "torus" && !((s.small ?? 0) > 0)) faults.push(`surfaces: shape ${i} torus small ${s.small}`);
      if (s.type !== "sphere" && !(s.a && Math.abs(Math.hypot(s.a[0], s.a[1], s.a[2]) - 1) < 1e-6)) faults.push(`surfaces: shape ${i} (${s.type}) direction not of unit length`);
    });
    return { faults, soft };
  }
  frameFaults(r.frame, r.kind, faults);
  if (r.kind === "revolve") {
    const p = outlineFaults(r.profile, scale, "profile", faults, soft);
    let left = 0;
    for (const q of p) left = Math.min(left, q[0]);
    if (left < -tiny) faults.push(`profile left of the axis by ${(-left).toExponential(1)}`);
    if (isRing(r.profile as Outline)) faults.push("profile is a ring");
  } else if (r.kind === "prism") {
    if (!Array.isArray(r.slabs) || !r.slabs.length) faults.push("prism: no slab");
    (r.slabs ?? []).forEach((s, i) => { if (!(s.z1 - s.z0 > tiny)) faults.push(`slab ${i}: height ${s.z1 - s.z0}`); else if (s.z1 - s.z0 < 1e-4 * scale) soft.push(`slab ${i}: only ${(s.z1 - s.z0).toExponential(1)} high`); regionFaults(s.regions, scale, `slab ${i}`, faults, soft); });
  } else if (r.kind === "loft") {
    const n = r.sections[0]?.points.length ?? 0;
    if (r.sections.length < 2) faults.push(`loft: ${r.sections.length} section(s)`);
    if (n < 3) faults.push(`loft: ${n} points in a section`);
    r.sections.forEach((s, i) => {
      if (s.points.length !== n) faults.push(`loft: section ${i} has ${s.points.length} points, the first ${n}`);
      if (i && !(s.z - r.sections[i - 1]!.z > tiny)) faults.push(`loft: section ${i} at z ${s.z}, the one before at ${r.sections[i - 1]!.z}`);
      let area = 0;
      for (let a = 0, b = s.points.length - 1; a < s.points.length; b = a++) area += s.points[b]![0] * s.points[a]![1] - s.points[a]![0] * s.points[b]![1];
      if (!(area > 1e-10 * scale * scale)) faults.push(`loft: section ${i} of area ${(area / 2).toExponential(2)} (clockwise or flat)`);
      if (s.points.length >= 3 && s.points.length <= 2000 && crossings(s.points, null, 1e-6 * scale)) faults.push(`loft: section ${i} crosses itself`);
      for (let a = 0, b = s.points.length - 1; a < s.points.length; b = a++) if (Math.hypot(s.points[a]![0] - s.points[b]![0], s.points[a]![1] - s.points[b]![1]) <= tiny) { faults.push(`loft: section ${i} has two points in one place`); break; }
    });
  } else faults.push(`kind ${(r as { kind: string }).kind}`);
  if (r.kind !== "loft") (r.cuts ?? []).forEach((c, i) => { frameFaults(c.frame, `cut ${i}`, faults); if (!(c.z1 - c.z0 > tiny)) faults.push(`cut ${i}: height ${c.z1 - c.z0}`); regionFaults(c.regions, scale, `cut ${i}`, faults, soft); });
  return { faults, soft };
}

// ---------- one answer checked ----------
interface Checked { faults: string[]; soft: string[]; seconds: number; answer: Answer | null; nt: number }
/** The largest piece of the mesh as convert takes it (by area), to measure a plan against. */
function largestOf(m: Prepared): Prepared {
  if (m.comps < 2) return m;
  const area = new Float64Array(m.comps); for (let t = 0; t < m.nt; t++) area[m.comp[t]!]! += m.ta[t]!;
  let best = 0; for (let c = 1; c < m.comps; c++) if (area[c]! > area[best]!) best = c;
  const T: number[] = []; for (let t = 0; t < m.nt; t++) if (m.comp[t] === best) T.push(m.T[3 * t]!, m.T[3 * t + 1]!, m.T[3 * t + 2]!);
  return prepared({ vertices: m.P, triangles: T });
}
/** Both ways between the mesh and a model, with points of its own (other seeds and counts than convert's). */
function measured(m: Prepared, model: Prepared, within: number): { mean: number; p95: number; worst: number; twice: number } {
  const a = samples(m, 5000, 31).points, b = samples(model, 5000, 32).points, toModel = nearestOn(model), toMesh = nearestOn(m), d: number[] = [];
  let sum = 0, twice = 0;
  for (let i = 0; i < a.length; i += 3) { const x = toModel(a[i]!, a[i + 1]!, a[i + 2]!).d; if (x <= 2 * within) twice++; sum += x; d.push(x); }
  for (let i = 0; i < b.length; i += 3) { const x = toMesh(b[i]!, b[i + 1]!, b[i + 2]!).d; sum += x; d.push(x); }
  d.sort((x, y) => x - y);
  return { mean: sum / d.length, p95: d[Math.floor(0.95 * d.length)] ?? Infinity, worst: d[d.length - 1] ?? Infinity, twice: twice / Math.max(1, a.length / 3) };
}
/** The sides of a mesh as it is (corners in one place taken as one): how many have one triangle, more than two, or two that run the same way along it (one of them faces the other way). */
function sidesOf(mesh: Mesh): { open: number; crowded: number; against: number } {
  const V = mesh.vertices, T = mesh.triangles, id = new Map<string, number>(), of = new Int32Array(V.length / 3), count = new Map<number, number>(), n = V.length / 3 + 1;
  for (let i = 0; i < of.length; i++) { const key = `${V[3 * i]},${V[3 * i + 1]},${V[3 * i + 2]}`; let k = id.get(key); if (k === undefined) { k = id.size; id.set(key, k); } of[i] = k; }
  // (each side counted with its direction: 1 one way, 1000 the other)
  for (let t = 0; t + 2 < T.length; t += 3) for (let e = 0; e < 3; e++) { const a = of[T[t + e]!]!, b = of[T[t + ((e + 1) % 3)]!]!; if (a === b) continue; const key = a < b ? a * n + b : b * n + a; count.set(key, (count.get(key) ?? 0) + (a < b ? 1 : 1000)); }
  let open = 0, crowded = 0, against = 0;
  for (const c of count.values()) { const all = (c % 1000) + Math.floor(c / 1000); if (all === 1) open++; else if (all > 2) crowded++; else if (c !== 1001) against++; }
  return { open, crowded, against };
}
const KEYS = ["level", "recipe", "fit", "snaps", "notes"];
function check(mesh: Mesh, knobs: Knobs, opts: { closedOnly?: boolean } = {}): Checked {
  const faults: string[] = [], soft: string[] = [], nt = Math.floor((mesh?.triangles?.length ?? 0) / 3), t0 = clock();
  let answer: Answer | null = null;
  try { answer = convert(mesh, knobs); } catch (e) { faults.push(`convert threw: ${((e as Error).stack ?? String(e)).split("\n").slice(0, 3).join(" | ")}`); }
  const seconds = clock() - t0;
  if (seconds > 10 && nt < 100000) faults.push(`took ${f(seconds, 1)} s for ${nt} triangles`);
  else if (seconds > 30) faults.push(`took ${f(seconds, 1)} s for ${nt} triangles`);
  if (!answer) return { faults, soft, seconds, answer, nt };
  const bad = notFinite(answer); if (bad) faults.push(`answer not finite: ${bad}`);
  if (!Array.isArray(answer.plans) || !answer.plans.length) { faults.push("no plan"); return { faults, soft, seconds, answer, nt }; }
  if (answer.plans.filter((p) => p.level === 4 && p.recipe === null).length !== 1) faults.push("not exactly one plan of level 4");
  if (!(answer.size >= 0) || !(answer.noise >= 0)) faults.push(`size ${answer.size} noise ${answer.noise}`);
  const k = answer.knobs;
  if (!(k.within >= 0) || !(k.angle >= 0) || !(k.size >= 0) || !(k.detail >= 0)) faults.push(`knobs as used: within ${k.within} angle ${k.angle} size ${k.size} detail ${k.detail}`);
  let whole: Prepared | null = null, given: Prepared | null = null;
  try { whole = prepared(mesh); given = largestOf(whole); } catch { whole = null; }
  const within = k.within, chord = Math.min(0.2, Math.max(Math.min(0.02, 5e-4 * answer!.size), within / 4)); // (as `convert.ts` `judge` has it)
  answer.plans.forEach((p: Plan, i) => {
    const w = `plan ${i} (L${p.level} ${p.recipe?.kind ?? "mesh"})`;
    if (Object.keys(p).some((key) => !KEYS.includes(key))) faults.push(`${w}: unknown key`);
    if ((p.level === 4) !== (p.recipe === null)) faults.push(`${w}: level and recipe disagree`);
    if (!p.fit || !finite(p.fit.mean, p.fit.p95, p.fit.worst, p.fit.share) || p.fit.mean < 0 || p.fit.share < 0 || p.fit.share > 1 || p.fit.p95 > p.fit.worst + 1e-12) faults.push(`${w}: fit ${JSON.stringify(p.fit)}`);
    const ids = new Set<string>(); for (const s of p.snaps) { if (ids.has(s.id)) faults.push(`${w}: snap id ${s.id} twice`); ids.add(s.id); if (!finite(s.moved, ...s.what) || s.moved < 0) faults.push(`${w}: snap ${s.id} moved ${s.moved} what ${s.what}`); if (s.on && s.off) faults.push(`${w}: snap ${s.id} on and off`); }
    if (!p.recipe) return;
    const v = recipeFaults(p.recipe, answer!.size);
    for (const x of v.faults) faults.push(`${w}: ${x}`);
    for (const x of v.soft) soft.push(`${w}: ${x}`);
    if (v.faults.some((x) => x.startsWith("not finite"))) return;
    let model: Prepared, raw: Mesh;
    try { raw = tessellate(p.recipe, chord); model = prepared(raw); } catch (e) { faults.push(`${w}: tessellate threw ${(e as Error).message}`); return; }
    const bad2 = notFinite(raw.vertices); if (bad2) { faults.push(`${w}: tessellation not finite`); return; }
    const open = p.recipe.kind === "surfaces" && whole !== null && (whole.open > 0 || whole.crowded > 0 || whole.volume <= 0), sides = sidesOf(raw), holds = volumeOfMesh(shifted(raw, -(model.box.min[0] + model.box.max[0]) / 2, -(model.box.min[1] + model.box.max[1]) / 2, -(model.box.min[2] + model.box.max[2]) / 2)); // (about its own middle: far from the origin the sum loses its digits)
    if (model.nt < 4) faults.push(`${w}: tessellation of ${model.nt} triangles`);
    else if (p.recipe.kind === "prism" && !sides.open && !sides.against && sides.crowded && p.recipe.slabs.every((sl) => sl.regions.every((g) => { const one = sidesOf(tessellate({ kind: "prism", frame: p.recipe!.frame, slabs: [{ z0: sl.z0, z1: sl.z1, regions: [g] }] } as Recipe, chord)); return !one.open && !one.crowded && !one.against; }))) soft.push(`${w}: slabs or areas whose outlines touch: each closed on its own, lying against each other (${sides.crowded} sides shared by more than two)`);
    else if ((sides.open || sides.crowded || sides.against) && !open) faults.push(`${w}: tessellation not closed (of ${raw.triangles.length / 3} triangles: open sides ${sides.open}, shared by more than two ${sides.crowded}, facing against each other ${sides.against})`);
    else if (!(holds > 1e-12 * answer!.size ** 3) && !open) faults.push(`${w}: tessellation holds ${holds}`);
    else if ((model.open || model.crowded) && !open) soft.push(`${w}: tessellation has triangles without area (made ready: open sides ${model.open}, crowded ${model.crowded})`);
    if (!given || model.nt < 4) return;
    const got = measured(given, model, within), tol = Math.max(0.1 * within, 1e-6 * answer!.size);
    if (got.mean > 1.25 * p.fit.mean + tol || got.p95 > 1.3 * p.fit.p95 + 2 * tol) (i === 0 ? faults : soft).push(`${w}: fit says mean ${f(p.fit.mean, 4)} p95 ${f(p.fit.p95, 4)}, measured again mean ${f(got.mean, 4)} p95 ${f(got.p95, 4)}`);
    if (i === 0 && !opts.closedOnly && knobs.level === 0) {
      // (the first plan, when it is not the mesh itself, is one convert calls acceptable: p95 at most 2.5 within, 0.9 of the mesh within twice within; a tenth of slack for other points)
      if (got.p95 > 2.5 * 1.1 * within + tol) faults.push(`${w}: first plan stands p95 ${f(got.p95, 4)} off, within is ${f(within, 4)}`);
      if (got.twice < 0.9 - 0.03) faults.push(`${w}: first plan has ${f(got.twice, 3)} of the mesh within twice within`);
    }
  });
  return { faults, soft, seconds, answer, nt };
}
const brief = (a: Answer | null): string => (a ? `size ${f(a.size, 2)} noise ${f(a.noise, 4)} within ${f(a.knobs.within, 4)} | ` + a.plans.map((p) => `L${p.level} ${p.recipe?.kind ?? "mesh"}${p.recipe ? ` ${f(p.fit.mean, 4)}/${f(p.fit.p95, 4)} s${p.snaps.filter((s) => s.on).length}/${p.snaps.length}` : ""}${p.notes.length ? ` [${p.notes.join(",")}]` : ""}`).join(" ; ") : "no answer");
const first = (a: Answer | null): string => (a ? `L${a.plans[0]!.level} ${a.plans[0]!.recipe?.kind ?? "mesh"}` : "none");

// ---------- the cases ----------
interface Case { name: string; run(): { faults: string[]; soft: string[]; text: string } }
const cases: Case[] = [];
const K = DEFAULT_KNOBS;
/** A mesh through convert; `want`: what the first plan should be ("L1 prism"), a difference is a warning. */
function odd(name: string, make: () => Mesh, opts: { knobs?: Partial<Knobs>; want?: string; closedOnly?: boolean } = {}): void {
  cases.push({ name, run: () => {
    const c = check(make(), { ...K, ...(opts.knobs ?? {}) }, opts);
    if (opts.want && first(c.answer) !== opts.want) c.soft.unshift(`first plan ${first(c.answer)}, expected ${opts.want}`);
    return { faults: c.faults, soft: c.soft, text: `${String(c.nt).padStart(7)} tri ${f(c.seconds, 2).padStart(6)} s  ${brief(c.answer)}` };
  } });
}
const cube = (): M => box(20, 20, 20), brick = (): M => box(50, 30, 20), fineBrick = (): M => gridBox(steps(25, 50), steps(15, 30), steps(10, 20));

odd("empty", () => ({ vertices: [], triangles: [] }), { want: "L4 mesh" });
odd("empty-typed", () => ({ vertices: new Float32Array(0), triangles: new Uint32Array(0) }), { want: "L4 mesh" });
odd("null-fields", () => ({ vertices: null, triangles: undefined }) as unknown as Mesh, { want: "L4 mesh" });
odd("one-triangle", () => ({ vertices: [0, 0, 0, 10, 0, 0, 0, 10, 0], triangles: [0, 1, 2] }), { want: "L4 mesh" });
odd("two-triangles", () => ({ vertices: [0, 0, 0, 10, 0, 0, 10, 10, 0, 0, 10, 0], triangles: [0, 1, 2, 0, 2, 3] }), { want: "L4 mesh" });
odd("tetrahedron", () => ({ vertices: [0, 0, 0, 10, 0, 0, 0, 10, 0, 0, 0, 10], triangles: [0, 2, 1, 0, 1, 3, 1, 2, 3, 0, 3, 2] }));
odd("cube-12", cube, { want: "L1 prism" });
odd("cube-12-typed32", () => { const m = cube(); return { vertices: Float32Array.from(m.vertices), triangles: Uint32Array.from(m.triangles) }; }, { want: "L1 prism" });
odd("brick-12", brick, { want: "L1 prism" });
odd("brick-degenerate", () => withDegenerate(fineBrick(), 7), { want: "L1 prism" });
odd("all-degenerate", () => ({ vertices: [0, 0, 0, 1, 0, 0, 2, 0, 0, 3, 0, 0, 4, 0, 0], triangles: [0, 1, 2, 1, 2, 3, 2, 3, 4, 0, 2, 4, 0, 0, 1] }), { want: "L4 mesh" });
odd("all-one-point", () => ({ vertices: new Array(30).fill(5), triangles: [0, 1, 2, 3, 4, 5, 6, 7, 8, 0, 4, 8, 1, 5, 9] }), { want: "L4 mesh" });
odd("soup-brick", () => soup(fineBrick()), { want: "L1 prism" });
odd("soup-l-bracket", () => soup(lBracket()), { want: "L1 prism" });
odd("soup-cylinder", () => soup(cylinder(15, 40, 96, true)), { want: "L1 revolve" });
odd("open-cylinder-no-caps", () => cylinder(15, 40, 96, false, 8));
odd("open-cylinder-one-cap", () => { const m = cylinder(15, 40, 96, true); m.triangles = m.triangles.filter((_, i) => Math.floor(i / 3) % 2 === 0 || i < 6 * 96); return m; });
odd("open-box-no-top", () => gridBox(steps(25, 50), steps(15, 30), steps(10, 20), 5));
odd("open-box-12-no-top", () => box(50, 30, 20, 5));
odd("open-hole-torn", () => { const m = fineBrick(); m.triangles = m.triangles.slice(0, m.triangles.length - 90); return m; });
odd("two-pieces", () => joined(brick(), shifted(cylinder(10, 30, 64, true), 100, 0, 0)), { want: "L1 prism" });
odd("two-pieces-equal", () => joined(cube(), shifted(cube(), 50, 0, 0)), { want: "L1 prism" });
odd("fifty-pieces", () => joined(...Array.from({ length: 50 }, (_, i) => shifted(box(8, 8, 8 + (i % 3)), 12 * (i % 10), 12 * Math.floor(i / 10), 0))), { want: "L1 prism" });
odd("fifty-spheres", () => joined(...Array.from({ length: 50 }, (_, i) => shifted(sphere(4, 16, 8), 12 * (i % 10), 12 * Math.floor(i / 10), 0))));
odd("inside-out-cube", () => flipped(cube()), { want: "L1 prism" });
odd("inside-out-l-bracket", () => flipped(lBracket()), { want: "L1 prism" });
odd("inside-out-cylinder", () => flipped(cylinder(15, 40, 96, true)), { want: "L1 revolve" });
odd("inside-out-mug", () => flipped(part("mug").mesh()));
odd("half-flipped-brick", () => { const m = fineBrick(); for (let i = 0; i + 2 < m.triangles.length; i += 6) { const a = m.triangles[i + 1]!; m.triangles[i + 1] = m.triangles[i + 2]!; m.triangles[i + 2] = a; } return m; });
odd("flat-sheet", () => sheet(50, 30, 20), { want: "L4 mesh" });
odd("flat-sheet-two-sided", () => joined(sheet(50, 30, 20), flipped(sheet(50, 30, 20))));
odd("flat-disc", () => { const m = cylinder(20, 0, 64, true); return m; });
odd("thin-plate-0.2", () => gridBox(steps(40, 80), steps(25, 50), [0, 0.2]), { want: "L1 prism" });
odd("thin-plate-0.2-12tri", () => box(80, 50, 0.2), { want: "L1 prism" });
odd("thin-plate-0.001", () => box(80, 50, 0.001));
odd("thin-disc-0.2", () => cylinder(30, 0.2, 128, true));
odd("needle", () => cylinder(0.25, 80, 24, true, 40), { want: "L1 revolve" });
odd("needle-box", () => box(0.3, 0.3, 120));
odd("needle-cone", () => { const m = cylinder(0.5, 100, 24, true, 20); return moved(m, (x, y, z) => [x * (1 - z / 100.001), y * (1 - z / 100.001), z]); });
for (const [name, s] of [["tiny-0.5", 0.5 / 61.6], ["tiny-0.01", 0.01 / 61.6], ["huge-5000", 5000 / 61.6], ["huge-1e6", 1e6 / 61.6]] as [string, number][]) {
  odd(`${name}-brick`, () => scaled(brick(), s), { want: "L1 prism" });
  odd(`${name}-cylinder`, () => scaled(cylinder(15, 58, 96, true), s), { want: "L1 revolve" });
  odd(`${name}-plate-4-holes`, () => scaled(part("plate-4-holes").mesh(), s * 0.65), { want: "L1 prism" });
  odd(`${name}-stepped-shaft`, () => scaled(part("stepped-shaft").mesh(), s * 0.6), { want: "L1 revolve" });
  odd(`${name}-pebble`, () => scaled(part("pebble").mesh(), s));
  odd(`${name}-mug`, () => scaled(part("mug").mesh(), s * 0.5));
}
for (const [name, d] of [["far-1e5", 1e5], ["far-1e7", 1e7]] as [string, number][]) {
  odd(`${name}-brick`, () => shifted(brick(), d, -d, d), { want: "L1 prism" });
  odd(`${name}-plate-4-holes`, () => shifted(part("plate-4-holes").mesh(), d, -d, d), { want: "L1 prism" });
  odd(`${name}-stepped-shaft`, () => shifted(part("stepped-shaft").mesh(), d, d, -d), { want: "L1 revolve" });
  odd(`${name}-pebble`, () => shifted(part("pebble").mesh(), d, d, d), { want: "L3 loft" });
}
odd("far-1e5-float32-plate", () => { const m = shifted(part("plate-4-holes").mesh(), 1e5, -1e5, 1e5); return { vertices: Float32Array.from(m.vertices), triangles: m.triangles }; });
odd("far-1e5-float32-shaft", () => { const m = shifted(part("stepped-shaft").mesh(), 1e5, 1e5, -1e5); return { vertices: Float32Array.from(m.vertices), triangles: m.triangles }; });
odd("non-uniform-brick", () => gridBox(graded(30, 50, 100), graded(20, 30, 100), graded(16, 20, 100)), { want: "L1 prism" });
odd("non-uniform-brick-1e4", () => gridBox(graded(30, 50, 1e4), graded(20, 30, 1e4), [0, 20]), { want: "L1 prism" });
odd("non-uniform-cylinder", () => { const m = cylinder(15, 40, 200, true, 1); return moved(m, (x, y, z) => { const a = Math.atan2(y, x), b = Math.sign(a) * Math.PI * Math.pow(Math.abs(a) / Math.PI, 4); return [15 * Math.cos(b) * Math.sign(Math.hypot(x, y)), 15 * Math.sin(b) * Math.sign(Math.hypot(x, y)), z]; }); });
odd("big-430k-bracket", () => { const m = prepared(refined(lBracket(), 0.4)); return { vertices: m.P, triangles: m.T }; }, { want: "L1 prism" });
for (const g of [0.5, 1, 2]) {
  odd(`noise-${g}-brick`, () => noisy(fineBrick(), { grain: g, seed: 7 }));
  odd(`noise-${g}-shaft`, () => noisy(part("stepped-shaft").mesh(), { grain: g, seed: 8 }));
  odd(`noise-${g}-lumps-plate`, () => noisy(part("plate-4-holes").mesh(), { grain: g / 2, lumps: g, seed: 9 }));
  odd(`noise-${g}-pebble`, () => noisy(part("pebble").mesh(), { grain: g, seed: 10 }));
}
odd("noise-5-sphere", () => noisy(sphere(25, 64, 32), { grain: 5, seed: 11 }));
odd("noise-xyz-cube", () => { const r = rng(5); return moved(gridBox(steps(20, 20), steps(20, 20), steps(20, 20)), (x, y, z) => [x + 0.8 * (r() - 0.5), y + 0.8 * (r() - 0.5), z + 0.8 * (r() - 0.5)]); });
odd("self-cross-two-boxes", () => joined(brick(), shifted(brick(), 25, 15, 10)));
odd("self-cross-box-through-box-soup", () => soup(joined(fineBrick(), shifted(box(10, 10, 60), 20, 10, -20))));
odd("self-cross-spindle-torus", () => torus(5, 10, 64, 48));
odd("self-cross-folded-cylinder", () => moved(cylinder(10, 60, 64, true, 40), (x, y, z) => [x, y + (z > 30 ? 0 : 0), z > 40 ? 80 - z : z]));
odd("bow-tie-prism", () => { const a = box(20, 20, 10), b = moved(a, (x, y, z) => [x > 10 ? x : x, x > 10 ? 20 - y : y, z]); return b; });
odd("hollow-sphere", () => joined(sphere(25, 64, 32), flipped(sphere(20, 64, 32))));
odd("hollow-box-welded-void", () => joined(gridBox(steps(20, 40), steps(20, 40), steps(20, 40)), flipped(shifted(gridBox(steps(10, 20), steps(10, 20), steps(10, 20)), 10, 10, 10))));
odd("sphere-uv", () => sphere(25, 64, 32), { want: "L1 revolve" });
odd("sphere-coarse", () => sphere(25, 8, 4));
odd("torus", () => torus(30, 8, 96, 32), { want: "L1 revolve" });
odd("torus-fat", () => torus(12, 10, 96, 48), { want: "L1 revolve" });
odd("torus-coarse", () => torus(30, 8, 12, 6));
odd("spring", () => spring(20, 3, 12, 5, 400, 16));
odd("spring-tight", () => spring(20, 3, 6.5, 8, 600, 12));
odd("spring-one-turn", () => spring(20, 4, 15, 1, 120, 16));
odd("moebius-like-twisted-bar", () => moved(gridBox(steps(4, 8), steps(4, 8), steps(60, 120)), (x, y, z) => { const a = (Math.PI * z) / 120, c = Math.cos(a), s = Math.sin(a); return [(x - 4) * c - (y - 4) * s, (x - 4) * s + (y - 4) * c, z]; }));
odd("t-junctions-brick", () => splitSome(fineBrick(), (t) => t % 5 === 0), { want: "L1 prism" });
odd("t-junctions-brick-12", () => splitSome(splitSome(brick(), (t) => t < 2), (t) => t === 0), { want: "L1 prism" });
odd("t-junctions-shaft", () => splitSome(part("stepped-shaft").mesh(), (t) => t % 3 === 0), { want: "L1 revolve" });
odd("doubled-brick", () => { const m = fineBrick(); return { vertices: m.vertices, triangles: [...m.triangles, ...m.triangles] }; });
odd("doubled-both-ways-brick", () => joined(fineBrick(), flipped(fineBrick())));
odd("cubes-sharing-an-edge", () => { const a = gridBox(steps(8, 20), steps(8, 20), steps(8, 20)); return joined(a, shifted(a, 20, 20, 0)); });
odd("cubes-sharing-a-corner", () => { const a = gridBox(steps(8, 20), steps(8, 20), steps(8, 20)); return joined(a, shifted(a, 20, 20, 20)); });
odd("cubes-sharing-a-face", () => { const a = gridBox(steps(8, 20), steps(8, 20), steps(8, 20)); return joined(a, shifted(a, 20, 0, 0)); });
odd("brick-with-wall-inside", () => joined(fineBrick(), moved(sheet(30, 20, 10), (x, y) => [25, x, y])));
odd("brick-with-fin-outside", () => joined(fineBrick(), moved(sheet(30, 20, 10), (x, y) => [50 + y, x, 10])));
odd("wide-plate-1000x1000x1", () => gridBox(steps(40, 1000), steps(40, 1000), [0, 1]), { want: "L1 prism" });
odd("sheet-bent", () => moved(sheet(80, 40, 40), (x, y) => [x, y, 0.02 * (x - 40) ** 2]));
odd("sheet-sphere-cap", () => { const m = sphere(25, 48, 24); m.triangles = m.triangles.filter((_, i) => m.vertices[3 * m.triangles[3 * Math.floor(i / 3)]! + 2]! > 5); return m; });
odd("nan-corner", () => { const m = fineBrick(); m.vertices[7] = NaN; return m; }, { want: "L4 mesh" });
odd("infinite-corner", () => { const m = fineBrick(); m.vertices[9] = -Infinity; return m; }, { want: "L4 mesh" });
odd("nan-corner-unused", () => { const m = fineBrick(); m.vertices.push(NaN, 0, 0); return m; });
odd("index-out-of-range", () => { const m = fineBrick(); m.triangles[5] = 1e9; return m; }, { want: "L4 mesh" });
odd("index-negative-fraction", () => { const m = fineBrick(); m.triangles[5] = -1; m.triangles[9] = 1.5; return m; }, { want: "L4 mesh" });
odd("triangles-not-by-three", () => { const m = fineBrick(); m.triangles.push(0, 1); m.vertices.push(1); return m; });
odd("huge-coordinates-1e300", () => scaled(brick(), 1e298));
odd("tiny-coordinates-1e-300", () => scaled(brick(), 1e-300));
odd("corner-1e30-outlier", () => { const m = fineBrick(); m.vertices[0] = 1e30; return m; });
odd("strings-for-numbers", () => ({ vertices: brick().vertices.map(String), triangles: brick().triangles }) as unknown as Mesh);
odd("big-300k-sphere", () => sphere(40, 548, 275));
odd("big-300k-plate", () => { const m = prepared(refined(part("plate-4-holes").mesh(), 0.83)); return { vertices: m.P, triangles: m.T }; });
odd("big-300k-noisy-bracket", () => noisy(refined(lBracket(), 0.48), { grain: 0.1, lumps: 0.3, seed: 3, edge: 0 }));
odd("big-90k-noisy-mug", () => noisy(refined(part("mug").mesh(), 1.28), { grain: 0.1, lumps: 0.3, seed: 3, edge: 0 }));

// ---------- a corpus part as it is, turned, mirrored ----------
CORPUS.forEach((p, pi) => cases.push({ name: `rot:${p.name}`, run: () => {
  const faults: string[] = [], soft: string[] = [], base = plain(p.mesh()), rows: string[] = [];
  const got = [["as it is", base], ["turned", turned(base, 100 + pi)], ["turned again", turned(base, 500 + pi)], ["mirrored", mirrored(base)]].map(([what, mesh]) => {
    const c = check(mesh as M, K);
    for (const x of c.faults) faults.push(`${what}: ${x}`);
    for (const x of c.soft) soft.push(`${what}: ${x}`);
    rows.push(`${what} size ${f(c.answer?.size ?? NaN, 1)} ${first(c.answer)} ${f(c.answer?.plans[0]!.fit.mean ?? NaN, 4)}/${f(c.answer?.plans[0]!.fit.p95 ?? NaN, 4)} s${c.answer?.plans[0]!.snaps.filter((s) => s.on).length} ${f(c.seconds, 1)}s`);
    return { what: what as string, c };
  });
  const a = got[0]!.c.answer;
  if (a) for (const g of got.slice(1)) {
    const b = g.c.answer; if (!b) continue;
    const pa = a.plans[0]!, pb = b.plans[0]!, w = a.knobs.within;
    if (first(a) !== first(b)) soft.push(`${g.what}: first plan ${first(b)}, as it is ${first(a)}`);
    else if (Math.abs(pa.fit.mean - pb.fit.mean) > Math.max(0.25 * w, 0.5 * pa.fit.mean) || Math.abs(pa.fit.p95 - pb.fit.p95) > Math.max(0.5 * w, 0.5 * pa.fit.p95)) soft.push(`${g.what}: fit ${f(pb.fit.mean, 4)}/${f(pb.fit.p95, 4)}, as it is ${f(pa.fit.mean, 4)}/${f(pa.fit.p95, 4)} (within ${f(w, 3)})`);
    // (the size is the diagonal of the box along the world's axes, so it turns with the part, and `within` with it: said in the row, not a difference. Nor is the number of snaps against the
    // part as it is: lying straight, its directions are upright already)
    if (Math.abs(a.noise - b.noise) > 0.1 * a.noise + 1e-6 * a.size) soft.push(`${g.what}: noise ${f(b.noise, 5)}, as it is ${f(a.noise, 5)}`);
  }
  return { faults, soft, text: rows.join(" | ") };
} }));

// ---------- extreme knobs ----------
const KNOBBED: [string, () => Mesh][] = [["plate-4-holes", () => part("plate-4-holes").mesh()], ["stepped-shaft", () => part("stepped-shaft").mesh()], ["pebble", () => part("pebble").mesh()], ["mug", () => part("mug").mesh()],
  ["scan-bracket", () => noisy(lBracket(), { grain: 0.1, lumps: 0.3, seed: 4 })]];
const EXTREME: [string, Partial<Knobs>][] = [["within-0", { within: 0 }], ["within-1e-9", { within: 1e-9 }], ["within-100", { within: 100 }], ["within-1e6", { within: 1e6 }], ["angle-0", { angle: 0 }], ["angle-45", { angle: 45 }],
  ["angle-90", { angle: 90 }], ["size-0", { size: 0 }], ["size-0.01", { size: 0.01 }], ["size-50", { size: 50 }], ["detail-0", { detail: 0 }], ["detail-1e3", { detail: 1e3 }],
  ["all-wide", { within: 100, angle: 45, size: 50, detail: 1e3 }], ["all-zero", { within: 0, angle: 0, size: 0, detail: 0, mirror: 0, repeat: 0 }], ["nan-knobs", { within: NaN, angle: NaN, size: NaN, detail: NaN }],
  ["infinite-knobs", { within: Infinity, angle: Infinity, size: Infinity, detail: Infinity }], ["level-1", { level: 1 }], ["level-2", { level: 2 }], ["level-3", { level: 3 }], ["level-4", { level: 4 }],
  ["off-unknown", { off: ["no-such-snap", ""] }]];
for (const [pn, make] of KNOBBED) for (const [kn, knobs] of EXTREME) odd(`knob:${kn}:${pn}`, make, { knobs, closedOnly: true });

// ---------- every snap turned off, one at a time ----------
for (const [pn, make] of [...KNOBBED.slice(0, 2), ["boss-plate", () => part("boss-plate").mesh()], ["flanged-bushing", () => part("flanged-bushing").mesh()], KNOBBED[4]!] as [string, () => Mesh][]) cases.push({ name: `snap:${pn}`, run: () => {
  const faults: string[] = [], soft: string[] = [], mesh = make(), base = check(mesh, K), a = base.answer;
  for (const x of base.faults) faults.push(`all on: ${x}`);
  if (!a || !a.plans[0]!.recipe) return { faults, soft, text: `no plan to turn snaps off in: ${brief(a)}` };
  const p0 = a.plans[0]!, on0 = new Map(p0.snaps.map((s) => [s.id, s.on]));
  let others = 0, moved = 0, seconds = base.seconds;
  for (const s of p0.snaps) {
    const c = check(mesh, { ...K, off: [s.id] }), b = c.answer; seconds += c.seconds;
    for (const x of c.faults) faults.push(`off ${s.id}: ${x}`);
    if (!b) continue;
    const q = b.plans.find((x) => x.recipe?.kind === p0.recipe!.kind);
    if (first(b) !== first(a)) soft.push(`off ${s.id}: first plan ${first(b)}, with all on ${first(a)}`);
    if (!q) continue;
    const me = q.snaps.find((x) => x.id === s.id);
    if (!me) soft.push(`off ${s.id} (${s.kind}): the snap is gone from the list`);
    else if (me.on || me.off !== "person") faults.push(`off ${s.id}: comes back on ${me.on} off ${me.off}`);
    // (what else changed: a snap that was on and is off, or off and on; new ones are counted too)
    const changed = q.snaps.filter((x) => x.id !== s.id && on0.has(x.id) && on0.get(x.id) !== x.on).map((x) => `${x.id}${x.on ? "+" : "-"}`), fresh = q.snaps.filter((x) => !on0.has(x.id)).map((x) => `${x.id}*`), lost = p0.snaps.filter((x) => x.id !== s.id && !q.snaps.some((y) => y.id === x.id)).map((x) => `${x.id}~`);
    if (changed.length + fresh.length + lost.length) { others++; soft.push(`off ${s.id} (${s.kind}, was ${s.on ? "on" : `off ${s.off}`}): also ${[...changed, ...fresh, ...lost].slice(0, 8).join(" ")}`); }
    if (s.on && s.moved > 1e-9 && JSON.stringify(q.recipe) === JSON.stringify(p0.recipe)) soft.push(`off ${s.id} (${s.kind}, moved ${f(s.moved, 4)}): the recipe is the same`);
    if (JSON.stringify(q.recipe) !== JSON.stringify(p0.recipe)) moved++;
  }
  return { faults, soft, text: `${p0.snaps.length} snaps (${p0.snaps.filter((s) => s.on).length} on) of ${first(a)}; turning one off changed the recipe ${moved} times, other snaps ${others} times; ${f(seconds, 1)} s` };
} });

// ---------- running ----------
const chosen = cases.filter((c) => (only !== null ? c.name === only : c.name.includes(filter)));
if (flag("list") !== null) { for (const c of chosen) console.log(c.name); process.exit(0); }
let ok = 0, warn = 0, fail = 0;
const failed: string[] = [];
if (flag("each") !== null) {
  for (const c of chosen) {
    const t0 = clock(), r = spawnSync(process.execPath, ["--stack-size=4000", process.argv[1]!, `--only=${c.name}`, ...(flag("plans") !== null ? ["--plans"] : [])], { encoding: "utf8", timeout: 120000, maxBuffer: 1 << 26 });
    const out = (r.stdout ?? "").trimEnd();
    if (r.error || r.status !== 0 || !out) { fail++; failed.push(c.name); console.log(`FAIL ${c.name}: ${r.error ? `stopped after ${f(clock() - t0, 0)} s (${(r.error as Error).message})` : `exit ${r.status}`} ${(r.stderr ?? "").split("\n").slice(0, 4).join(" | ")}`); if (out) console.log(out); continue; }
    console.log(out.split("\n").filter((l) => !l.startsWith("== ")).join("\n"));
    if (out.startsWith("FAIL")) { fail++; failed.push(c.name); } else if (out.startsWith("warn")) warn++; else ok++;
  }
} else {
  for (const c of chosen) {
    let r: { faults: string[]; soft: string[]; text: string };
    try { r = c.run(); } catch (e) { r = { faults: [`the check itself threw: ${((e as Error).stack ?? String(e)).split("\n").slice(0, 3).join(" | ")}`], soft: [], text: "" }; }
    const word = r.faults.length ? "FAIL" : r.soft.length ? "warn" : "ok  ";
    if (r.faults.length) { fail++; failed.push(c.name); } else if (r.soft.length) warn++; else ok++;
    console.log(`${word} ${c.name.padEnd(34)} ${r.text}`);
    for (const x of r.faults.slice(0, 12)) console.log(`       FAULT ${x}`);
    for (const x of r.soft.slice(0, flag("plans") !== null ? 40 : 6)) console.log(`       note  ${x}`);
  }
}
console.log(`== ${chosen.length} cases: ${ok} ok, ${warn} warn, ${fail} FAIL${failed.length ? ` (${failed.join(", ")})` : ""}`);

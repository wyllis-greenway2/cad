// The ghost of a hollow wall (`dec_arrow_ghost`, stage 2, `in_2309`): the body's own surface moved inward along its normals by the dragged thickness, drawn while the kernel works the wall out.
// An estimate: where two moved faces cross the kernel trims them and this does not. Pure: the kernel's answer for the body before the step in, triangles out; nothing is picked from it and nothing is made from it.
import type { Vec3 } from "../math/vec.ts";
import type { KernelResult } from "./engine.ts";

/** Most triangles a ghost may move in a frame (a body with more is left to the kernel's picture alone: the ghost must cost a few milliseconds). */
export const GHOST_TRIANGLES_MAX = 150000;

/** `shift`: for each vertex, how far it moves for one millimetre of wall (the corner's mitre: a vertex where faces meet moves to where their moved planes meet, as the kernel's sharp join does). */
export interface WallBase { positions: Float32Array; shift: Float32Array }

/** The faces `openFaces` names (`nx,ny,nz,d,px,py,pz` joined by `;`, as the hollow step keeps them) read into planes. */
function planesOf(openFaces: string): { n: Vec3; d: number }[] {
  return openFaces.split(";").filter(Boolean).map((t) => t.split(",").map(Number)).filter((a) => a.length >= 4 && a.slice(0, 4).every(Number.isFinite)).map((a) => ({ n: [a[0]!, a[1]!, a[2]!] as Vec3, d: a[3]! }));
}

/** The points `openFaces` keeps for its curved faces (`in_3179`), all of them. */
function curvedPointsOf(openFaces: string): Vec3[] {
  return openFaces.split(";").flatMap((t) => t.split(",")[8]?.split("/") ?? []).map((q) => q.split(" ").map(Number) as unknown as Vec3).filter((q) => q.length === 3 && q.every(Number.isFinite));
}
/** Whether one of the points is the middle of one of these triangles (they were taken as such, from the same picture of the body). */
function hasPoint(m: NonNullable<KernelResult["mesh"]>, ranges: { start: number; count: number }[], points: Vec3[]): boolean {
  for (const r of ranges) for (let i = r.start; i + 2 < r.start + r.count; i += 3) {
    const at = [0, 1, 2].map((k) => (m.vertices[m.triangles[i]! * 3 + k]! + m.vertices[m.triangles[i + 1]! * 3 + k]! + m.vertices[m.triangles[i + 2]! * 3 + k]!) / 3);
    if (points.some((q) => Math.abs(q[0] - at[0]!) + Math.abs(q[1] - at[1]!) + Math.abs(q[2] - at[2]!) < 1e-2)) return true;
  }
  return false;
}

/**
 * The triangles of the body (by its place among the kernel's bodies, null when there is one) that are wall: with the mode `open` the faces named are left out, with `keep` only those are kept, with `closed` all are. Null when the
 * body cannot be told from others or has too many triangles.
 */
export function wallBase(k: Pick<KernelResult, "mesh" | "faces" | "bodies">, body: number | null, mode: "open" | "keep" | "closed", openFaces: string): WallBase | null {
  const m = k.mesh;
  if (!m || !k.faces) return null;
  const several = (k.bodies?.length ?? 1) > 1;
  if (several && body === null) return null;
  const named = planesOf(openFaces), onCurved = curvedPointsOf(openFaces);
  const isNamed = (n: Vec3 | undefined, d: number | undefined) => !!n && d !== undefined && named.some((q) => Math.abs(q.n[0] - n[0]) + Math.abs(q.n[1] - n[1]) + Math.abs(q.n[2] - n[2]) < 1e-3 && Math.abs(q.d - d) < 1e-2);
  const pos: number[] = [], nor: number[] = [];
  for (const f of k.faces) {
    if (several && f.body !== body) continue;
    const ranges = (f.ranges as { start: number; count: number }[] | undefined) ?? [{ start: f.start, count: f.count }];
    const named1 = isNamed(f.n as Vec3 | undefined, f.d) || (!f.n && onCurved.length > 0 && hasPoint(m, ranges, onCurved));
    if ((mode === "open" && named1) || (mode === "keep" && !named1)) continue;
    for (const r of ranges) {
      for (let i = r.start; i + 2 < r.start + r.count; i += 3) {
        for (let c = 0; c < 3; c++) { const vi = m.triangles[i + c]! * 3; pos.push(m.vertices[vi]!, m.vertices[vi + 1]!, m.vertices[vi + 2]!); nor.push(m.normals[vi]!, m.normals[vi + 1]!, m.normals[vi + 2]!); }
      }
      if (pos.length / 9 > GHOST_TRIANGLES_MAX) return null;
    }
  }
  return pos.length ? { positions: Float32Array.from(pos), shift: mitres(pos, nor) } : null;
}

/** The longest a corner's shift may be for one millimetre of wall (two faces at a very sharp angle meet far away; the picture must not spike). */
const MITRE_MAX = 4;
/**
 * Where the vertices of the surface go for a wall of 1: a vertex that several faces meet at (the same place, different normals) goes where their planes, each moved by 1, meet; one normal alone, along it. Least squares over the distinct
 * normals at the place (the faces of a round are all but the same normal, so they agree), so a corner of three faces, an edge of two and a flat face are one rule.
 */
function mitres(pos: number[], nor: number[]): Float32Array {
  const out = new Float32Array(nor.length);
  const at = new Map<string, number[]>();
  for (let i = 0; i < pos.length; i += 3) {
    const key = `${Math.round(pos[i]! * 1e3)},${Math.round(pos[i + 1]! * 1e3)},${Math.round(pos[i + 2]! * 1e3)}`;
    const list = at.get(key);
    if (list) list.push(i); else at.set(key, [i]);
  }
  for (const list of at.values()) {
    const ns: Vec3[] = [];
    for (const i of list) {
      const n: Vec3 = [nor[i]!, nor[i + 1]!, nor[i + 2]!];
      if (!ns.some((q) => q[0] * n[0] + q[1] * n[1] + q[2] * n[2] > 0.999)) ns.push(n);
    }
    const d = ns.length === 1 ? ns[0]! : solve(ns);
    for (const i of list) { out[i] = d[0]; out[i + 1] = d[1]; out[i + 2] = d[2]; }
  }
  return out;
}
/** The shift d with d . n = 1 for every n, as nearly as can be (least squares, a little ridge so parallel normals do not blow it up), no longer than `MITRE_MAX`. */
function solve(ns: Vec3[]): Vec3 {
  const a = [[1e-6, 0, 0], [0, 1e-6, 0], [0, 0, 1e-6]], b = [0, 0, 0];
  for (const n of ns) for (let r = 0; r < 3; r++) { b[r]! += n[r]!; for (let c = 0; c < 3; c++) a[r]![c]! += n[r]! * n[c]!; }
  const det = a[0]![0]! * (a[1]![1]! * a[2]![2]! - a[1]![2]! * a[2]![1]!) - a[0]![1]! * (a[1]![0]! * a[2]![2]! - a[1]![2]! * a[2]![0]!) + a[0]![2]! * (a[1]![0]! * a[2]![1]! - a[1]![1]! * a[2]![0]!);
  const x = [0, 0, 0] as number[];
  for (let k = 0; k < 3; k++) {
    const m = a.map((row, r) => row.map((v, c) => (c === k ? b[r]! : v)));
    x[k] = (m[0]![0]! * (m[1]![1]! * m[2]![2]! - m[1]![2]! * m[2]![1]!) - m[0]![1]! * (m[1]![0]! * m[2]![2]! - m[1]![2]! * m[2]![0]!) + m[0]![2]! * (m[1]![0]! * m[2]![1]! - m[1]![1]! * m[2]![0]!)) / det;
  }
  const len = Math.hypot(...x);
  return len > MITRE_MAX ? [(x[0]! * MITRE_MAX) / len, (x[1]! * MITRE_MAX) / len, (x[2]! * MITRE_MAX) / len] : [x[0]!, x[1]!, x[2]!];
}

/** The base surface moved inward by `thickness` (outward when negative): along its normals, and at a corner to where the moved faces meet. */
export function wallGhost(base: WallBase, thickness: number): { tris: number[]; rim: [Vec3, Vec3][]; look: "body"; stable: ArrayLike<number> } {
  const out = new Array<number>(base.positions.length);
  for (let i = 0; i < out.length; i++) out[i] = base.positions[i]! - base.shift[i]! * thickness;
  return { tris: out, rim: [], look: "body", stable: base.positions }; // (`stable`: the surface as it was, which stays while the wall moves, `in_2816`)
}

/** The place among the kernel's bodies of the body that has one of the faces `openFaces` names (null when none is found). */
export function bodyOfFaces(k: Pick<KernelResult, "faces">, openFaces: string): number | null {
  const named = planesOf(openFaces);
  for (const f of k.faces ?? []) if (f.body !== undefined && f.n && f.d !== undefined && named.some((q) => Math.abs(q.n[0] - f.n![0]!) + Math.abs(q.n[1] - f.n![1]!) + Math.abs(q.n[2] - f.n![2]!) < 1e-3 && Math.abs(q.d - f.d!) < 1e-2)) return f.body;
  return null;
}

// ---- the ghost's score (`dec_arrow_ghost`, stage 3): each time the kernel's answer comes for a size the ghost was made for, how close the ghost was; a kind of operation whose ghosts miss too often is not drawn ----
/** A ghost triangle is close when its middle is this near the kernel's surface (mm). */
export const GHOST_NEAR_MM = 0.5;
/** A ghost is a good one when this share of the triangles sampled is close. */
export const GHOST_GOOD_SHARE = 0.7;
/** How many answers are remembered for a kind, how many it takes before the kind can be switched off, and the share of misses over which it is. To be set with the human from measured numbers (`in_2299`: a small share wrong is accepted). */
export const GHOST_WINDOW = 20, GHOST_MIN_SCORED = 5, GHOST_MAX_MISS = 0.25;
/** At most this many triangles of the ghost are looked at, against at most this many of the answer (a bigger answer is not scored: the score must cost a few milliseconds). */
const SAMPLE = 60, ANSWER_MAX = 3000;

function pointTriangle(p: Vec3, a: Vec3, b: Vec3, c: Vec3): number {
  const sub = (x: Vec3, y: Vec3): Vec3 => [x[0] - y[0], x[1] - y[1], x[2] - y[2]];
  const dot = (x: Vec3, y: Vec3) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2];
  const to = (q: Vec3) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a);
  const d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return to(a);
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return to(b);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return to([a[0] + v * ab[0], a[1] + v * ab[1], a[2] + v * ab[2]]); }
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return to(c);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return to([a[0] + w * ac[0], a[1] + w * ac[1], a[2] + w * ac[2]]); }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + (d5 - d6)); return to([b[0] + w * (c[0] - b[0]), b[1] + w * (c[1] - b[1]), b[2] + w * (c[2] - b[2])]); }
  const den = 1 / (va + vb + vc), v = vb * den, w = vc * den;
  return to([a[0] + ab[0] * v + ac[0] * w, a[1] + ab[1] * v + ac[1] * w, a[2] + ab[2] * v + ac[2] * w]);
}

/**
 * The share of the ghost's triangles (a spread of them, by their middles) that lie within `GHOST_NEAR_MM` of the surface the kernel answered with; null when the answer is too big to be looked at or the ghost has nothing.
 * Both surfaces are the whole body's (the answer has the outer faces too), so a ghost triangle that lands on any face of the answer counts as close.
 */
export function ghostShare(ghost: readonly number[], answer: { vertices: ArrayLike<number>; triangles: ArrayLike<number> }): number | null {
  const nGhost = Math.floor(ghost.length / 9), nAnswer = Math.floor(answer.triangles.length / 3);
  if (nGhost === 0 || nAnswer === 0 || nAnswer > ANSWER_MAX) return null;
  const step = Math.max(1, Math.floor(nGhost / SAMPLE));
  const at = (i: number): Vec3 => [answer.vertices[answer.triangles[i]! * 3]!, answer.vertices[answer.triangles[i]! * 3 + 1]!, answer.vertices[answer.triangles[i]! * 3 + 2]!];
  let near = 0, seen = 0;
  for (let g = 0; g < nGhost; g += step) {
    const o = g * 9;
    const p: Vec3 = [(ghost[o]! + ghost[o + 3]! + ghost[o + 6]!) / 3, (ghost[o + 1]! + ghost[o + 4]! + ghost[o + 7]!) / 3, (ghost[o + 2]! + ghost[o + 5]! + ghost[o + 8]!) / 3];
    let best = Infinity;
    for (let t = 0; t < nAnswer * 3 && best > GHOST_NEAR_MM / 100; t += 3) { const d = pointTriangle(p, at(t), at(t + 1), at(t + 2)); if (d < best) best = d; }
    seen++;
    if (best <= GHOST_NEAR_MM) near++;
  }
  return seen ? near / seen : null;
}

const scores = new Map<string, boolean[]>();
/** Record one answer's score for a kind of operation (true: the ghost was a good one). */
export function recordGhost(kind: string, good: boolean): void {
  const list = scores.get(kind) ?? [];
  list.push(good);
  if (list.length > GHOST_WINDOW) list.shift();
  scores.set(kind, list);
}
/** Whether ghosts of this kind may be drawn: until enough have been scored, yes; then while no more than `GHOST_MAX_MISS` of the last answers missed. A kind that is off keeps being scored (its ghost is still made and compared), so it comes back when it is right again. */
export function ghostAllowed(kind: string): boolean {
  const list = scores.get(kind);
  if (!list || list.length < GHOST_MIN_SCORED) return true;
  return list.filter((g) => !g).length / list.length <= GHOST_MAX_MISS;
}
/** What has been scored, by kind: for the page's own report and for tests. */
export function ghostStats(): Record<string, { scored: number; missed: number; allowed: boolean }> {
  return Object.fromEntries([...scores].map(([k, l]) => [k, { scored: l.length, missed: l.filter((g) => !g).length, allowed: ghostAllowed(k) }]));
}
export function resetGhostScores(): void { scores.clear(); }

/** The place among the kernel's bodies of the body whose box holds `at` (the nearest middle of those that do), or with one body, 0; null when none holds it (`in_2816`: where the ghost of a hollow has no body to go by). */
export function bodyOfPoint(k: Pick<KernelResult, "bodies">, at: Vec3): number | null {
  const list = k.bodies ?? [];
  if (list.length < 2) return 0;
  let best: { i: number; d: number } | null = null;
  list.forEach((b, i) => {
    if (![0, 1, 2].every((a) => at[a]! >= b.min[a]! - 1e-3 && at[a]! <= b.max[a]! + 1e-3)) return;
    const d = Math.hypot(...[0, 1, 2].map((a) => (b.min[a]! + b.max[a]!) / 2 - at[a]!));
    if (!best || d < best.d) best = { i, d };
  });
  return best ? (best as { i: number }).i : null;
}

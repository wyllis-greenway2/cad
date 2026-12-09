// The ghost of a hollow wall (`dec_arrow_ghost`, stage 2, `in_2309`): the body's own surface moved inward along its normals by the dragged thickness, drawn while the kernel works the wall out.
// An estimate: where two moved faces cross the kernel trims them and this does not. Pure: the kernel's answer for the body before the step in, triangles out; nothing is picked from it and nothing is made from it.
import type { Vec3 } from "../math/vec.ts";
import type { KernelResult } from "../compiler/kernel/adapter.ts";

/** Most triangles a ghost may move in a frame (a body with more is left to the kernel's picture alone: the ghost must cost a few milliseconds). */
export const GHOST_TRIANGLES_MAX = 150000;

/** `shift`: for each vertex, how far it moves for one millimetre of wall (the corner's mitre: a vertex where faces meet moves to where their moved planes meet, as the kernel's sharp join does). */
export interface WallBase { positions: Float32Array; shift: Float32Array }

/** The faces `openFaces` names (`nx,ny,nz,d,px,py,pz` joined by `;`, as the hollow step keeps them) read into planes. */
function planesOf(openFaces: string): { n: Vec3; d: number }[] {
  return openFaces.split(";").filter(Boolean).map((t) => t.split(",").map(Number)).filter((a) => a.length >= 4 && a.slice(0, 4).every(Number.isFinite)).map((a) => ({ n: [a[0]!, a[1]!, a[2]!] as Vec3, d: a[3]! }));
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
  const named = planesOf(openFaces);
  const isNamed = (n: Vec3 | undefined, d: number | undefined) => !!n && d !== undefined && named.some((q) => Math.abs(q.n[0] - n[0]) + Math.abs(q.n[1] - n[1]) + Math.abs(q.n[2] - n[2]) < 1e-3 && Math.abs(q.d - d) < 1e-2);
  const pos: number[] = [], nor: number[] = [];
  for (const f of k.faces) {
    if (several && f.body !== body) continue;
    const named1 = isNamed(f.n as Vec3 | undefined, f.d);
    if ((mode === "open" && named1) || (mode === "keep" && !named1)) continue;
    const ranges = (f.ranges as { start: number; count: number }[] | undefined) ?? [{ start: f.start, count: f.count }];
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
export function wallGhost(base: WallBase, thickness: number): { tris: number[]; rim: [Vec3, Vec3][] } {
  const out = new Array<number>(base.positions.length);
  for (let i = 0; i < out.length; i++) out[i] = base.positions[i]! - base.shift[i]! * thickness;
  return { tris: out, rim: [] };
}

/** The place among the kernel's bodies of the body that has one of the faces `openFaces` names (null when none is found). */
export function bodyOfFaces(k: Pick<KernelResult, "faces">, openFaces: string): number | null {
  const named = planesOf(openFaces);
  for (const f of k.faces ?? []) if (f.body !== undefined && f.n && f.d !== undefined && named.some((q) => Math.abs(q.n[0] - f.n![0]!) + Math.abs(q.n[1] - f.n![1]!) + Math.abs(q.n[2] - f.n![2]!) < 1e-3 && Math.abs(q.d - f.d!) < 1e-2)) return f.body;
  return null;
}

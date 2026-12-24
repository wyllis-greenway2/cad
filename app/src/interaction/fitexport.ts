// The surface clearances in a mesh made for a file (`dec_clearance_tool`): the mesh is made fresh from the true body, at its own fineness, so each of its faces is found among the model's faces by where it lies,
// and moved by that face's clearance. Pure.
import type { Scene } from "../operation/scene.ts";
import type { Plane } from "../operation/part.ts";
import type { Vec3 } from "../math/vec.ts";
import { adjusted, surfaceOf } from "./fitmesh.ts";
import { clearanceOf } from "./fits.ts";

/** how far from a model face's triangles (which are coarser) a point of the file's mesh may lie and still be of it, mm */
const NEAR = 0.5;

export interface FileMesh { vertices: Float32Array; triangles: Uint32Array; faces?: { start: number; count: number }[] }

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: Vec3, b: Vec3, c: Vec3): Vec3 => {
  const u = sub(b, a), v = sub(c, a);
  const n: Vec3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const l = Math.hypot(...n) || 1;
  return [n[0] / l, n[1] / l, n[2] / l];
};
/** how far `p` is from the triangle `a b c` */
function away(p: Vec3, a: Vec3, b: Vec3, c: Vec3): number {
  const n = unit(a, b, c), h = dot(sub(p, a), n);
  const q: Vec3 = [p[0] - h * n[0], p[1] - h * n[1], p[2] - h * n[2]];
  const inside = [[a, b, c], [b, c, a], [c, a, b]].every(([s, e, o]) => dot(unit(s!, e!, q), unit(s!, e!, o!)) > 0);
  if (inside) return Math.abs(h);
  const toEdge = (s: Vec3, e: Vec3): number => {
    const d = sub(e, s), t = Math.max(0, Math.min(1, dot(sub(p, s), d) / (dot(d, d) || 1)));
    return Math.hypot(p[0] - s[0] - t * d[0], p[1] - s[1] - t * d[1], p[2] - s[2] - t * d[2]);
  };
  return Math.min(toEdge(a, b), toEdge(b, c), toEdge(c, a));
}
const pointOf = (m: ArrayLike<number>, i: number): Vec3 => [m[3 * i]!, m[3 * i + 1]!, m[3 * i + 2]!];

/**
 * The mesh's vertices with the clearances in them; `missed`: how many faces that have a clearance were not found in it. Null when no face of the model has one.
 */
export function fileWithClearances(scene: Scene, mesh: FileMesh): { vertices: Float32Array; missed: number } | null {
  if (!scene.fits) return null;
  const parts = Object.values(scene.parts).filter((p): p is Plane => p.kind === "plane" && p.origin === "body" && !p.cap && !!p.mesh?.length);
  const wanted = new Set(parts.filter((p) => clearanceOf(scene, p) !== 0));
  if (!wanted.size) return null;
  if (!mesh.faces) return { vertices: mesh.vertices, missed: wanted.size };
  const boxes = parts.map((p) => [0, 1, 2].map((j) => { let lo = Infinity, hi = -Infinity; for (let i = j; i < p.mesh!.length; i += 3) { lo = Math.min(lo, p.mesh![i]!); hi = Math.max(hi, p.mesh![i]!); } return [lo - NEAR, hi + NEAR] as const; }));
  const corner = (k: number): Vec3 => pointOf(mesh.vertices, mesh.triangles[k]!);
  // which model face each face of the file is: the nearest that looks the same way, at three of its triangles
  const of = mesh.faces.map(({ start, count }) => {
    const samples = [0, Math.floor(count / 6) * 3, count - 3].map((k) => {
      const [a, b, c] = [corner(start + k), corner(start + k + 1), corner(start + k + 2)];
      return { at: [0, 1, 2].map((j) => (a[j]! + b[j]! + c[j]!) / 3) as unknown as Vec3, n: unit(a, b, c) };
    });
    let best: Plane | null = null, near = NEAR;
    parts.forEach((p, pi) => {
      let worst = 0;
      for (const s of samples) {
        if (!boxes[pi]!.every(([lo, hi], j) => s.at[j]! >= lo && s.at[j]! <= hi)) return;
        let d = Infinity;
        const m = p.mesh!;
        for (let i = 0; i + 8 < m.length; i += 9) {
          const [a, b, c] = [pointOf(m, i / 3), pointOf(m, i / 3 + 1), pointOf(m, i / 3 + 2)];
          if (dot(unit(a, b, c), s.n) > 0.9) d = Math.min(d, away(s.at, a, b, c));
        }
        worst = Math.max(worst, d);
        if (worst >= near) return;
      }
      near = worst;
      best = p;
    });
    return best as Plane | null;
  });
  const out = new Float32Array(mesh.vertices);
  const found = new Set<Plane>();
  const places = new Map<string, Vec3>();
  const placeOf = (i: number): string => pointOf(mesh.vertices, i).map((x) => Math.round(x * 1e3)).join(",");
  // a body at a time: two bodies that touch share places and must not move each other
  for (const body of new Set(of.flatMap((p) => (p ? [p.of ?? ""] : [])))) {
    const mine = mesh.faces.flatMap((f, i) => (of[i] && (of[i]!.of ?? "") === body ? [{ ...f, part: of[i]! }] : []));
    const surface = surfaceOf(mine.map(({ start, count }) => Array.from({ length: count }, (_, k) => corner(start + k)).flat()));
    const moved = adjusted(surface, mine.map((f) => clearanceOf(scene, f.part)));
    mine.forEach(({ start, count, part }, i) => {
      found.add(part);
      for (let k = 0; k < count; k++) {
        const v = mesh.triangles[start + k]!, to = pointOf(moved, surface.indices[surface.faces[i]!.start + k]!);
        out.set(to, 3 * v);
        if (to.some((x, j) => Math.abs(x - mesh.vertices[3 * v + j]!) > 1e-4)) places.set(placeOf(v), to);
      }
    });
  }
  // a face that was not told apart goes with its neighbours, so the mesh stays closed
  mesh.faces.forEach(({ start, count }, i) => {
    if (of[i]) return;
    for (let k = start; k < start + count; k++) { const v = mesh.triangles[k]!, to = places.get(placeOf(v)); if (to) out.set(to, 3 * v); }
  });
  return { vertices: out, missed: [...wanted].filter((p) => !found.has(p)).length };
}

/** A face of the model has a clearance that is not nothing. */
export const hasClearances = (scene: Scene): boolean => !!scene.fits && Object.values(scene.parts).some((p) => p.kind === "plane" && p.origin === "body" && clearanceOf(scene, p) !== 0);

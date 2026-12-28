// Whether a fastener hole stays inside its body (`dec_connect_tool`'s rule for sockets, here for holes): lines run beside the hole, a wall of material out, and must be in the material as far as the hole's centre
// is. A hole may go out of the far side (that is its depth's business); it may not break out of a side or into another hole.
import type { Vec3 } from "../math/vec.ts";
import { add, scale, dot, cross, sub, normalize } from "../math/vec.ts";

/** The material left round a hole, mm (the AI's number: two printed perimeters). */
export const HOLE_WALL = 0.8;
export interface Surface { vertices: Float32Array; triangles: Uint32Array }
/** The triangles of one body (`body` null: all of them), as flat xyz, nine numbers to a triangle. */
export function bodyTriangles(mesh: Surface, faces: readonly { start: number; count: number; body?: number; ranges?: unknown }[], body: number | null): number[] {
  const out: number[] = [];
  for (const f of faces) {
    if (body !== null && f.body !== body) continue;
    for (const r of (f.ranges as { start: number; count: number }[] | undefined) ?? [f]) for (let i = r.start; i < r.start + r.count; i++) { const v = mesh.triangles[i]! * 3; out.push(mesh.vertices[v]!, mesh.vertices[v + 1]!, mesh.vertices[v + 2]!); }
  }
  return out;
}
/** Where a line from `from` along `d` crosses the surface (both ways of it), in order, a crossing through a shared side counted once. */
function crossings(tris: readonly number[], from: Vec3, d: Vec3): number[] {
  const at: number[] = [];
  for (let i = 0; i + 8 < tris.length; i += 9) {
    const a: Vec3 = [tris[i]!, tris[i + 1]!, tris[i + 2]!];
    const e1 = sub([tris[i + 3]!, tris[i + 4]!, tris[i + 5]!], a), e2 = sub([tris[i + 6]!, tris[i + 7]!, tris[i + 8]!], a);
    const p = cross(d, e2), den = dot(e1, p);
    if (Math.abs(den) < 1e-12) continue;
    const s = sub(from, a), u = dot(s, p) / den;
    if (u < -1e-7 || u > 1 + 1e-7) continue;
    const q = cross(s, e1), v = dot(d, q) / den;
    if (v < -1e-7 || u + v > 1 + 1e-7) continue;
    at.push(dot(e2, q) / den);
  }
  at.sort((x, y) => x - y);
  return at.filter((t, i) => i === 0 || t - at[i - 1]! > 1e-4);
}
/**
 * Whether a hole at `at` on a face, going `into` the body (unit), has its wall. `rings`: a radius and how deep the hole is that wide (the head's part, the shaft). `filled`: holes about to be taken out (a cut made
 * again), counted as material: their middles and radius.
 */
export function roomFor(tris: readonly number[], at: Vec3, into: Vec3, rings: readonly { r: number; to: number }[], filled: readonly { at: Vec3; r: number }[] = []): boolean {
  const side = normalize(cross(into, Math.abs(into[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), other = cross(into, side);
  const far = Math.max(...rings.map((x) => x.to));
  /** how far down a line beside the hole the material goes without a break, up to `far` */
  const depthOf = (from: Vec3): number => {
    const hits = crossings(tris, from, into);
    const solid = (t: number): boolean => {
      if (hits.filter((h) => h > t).length % 2 === 1) return true;
      const p = add(from, scale(into, t));
      return filled.some((f) => { const d = sub(p, f.at), off = sub(d, scale(into, dot(d, into))); return Math.hypot(...off) <= f.r; });
    };
    const step = Math.max(0.1, far / 120);
    let t = 0.05;
    while (t < far && solid(t)) t += step;
    return t >= far ? far : t <= 0.05 ? 0 : t - step;
  };
  const centre = depthOf(add(at, scale(side, 1.3e-4)));
  if (centre <= 0) return true; // (in a hole that is there already: said elsewhere)
  return rings.every(({ r, to }) => {
    const need = Math.max(0.05, Math.min(to, centre - r) - Math.max(0.1, far / 120) - 0.02);
    return Array.from({ length: 16 }, (_, i) => ((i + 0.37) * Math.PI) / 8).every((a) => depthOf(add(at, add(scale(side, r * Math.cos(a)), scale(other, r * Math.sin(a))))) >= need);
  });
}

// Surfaces as triangles (flat xyz), for drawing a part's highlight and its fill: a world pane, a flat face of the body, a closed loop of lines, a disk.
// Pure; the view turns these into meshes.
import type { Vec3 } from "../math/vec.ts";
import { add, scale, sub, dot } from "../math/vec.ts";
import type { Lookup, Part } from "../operation/part.ts";
import { circleOf, loopPoints, localOf, liftOf } from "../operation/part.ts";
import { triangulate, joinTouching, withHoles2d } from "../operation/polygon.ts";
export { triangulate, joinTouching }; // (kept here for the callers that ask the surfaces for them)

/** How far an infinite plane is drawn for highlighting (mm): far past anything you will look at. */
const INFINITE = 20000;

type Ring = [number, number][];
const size = (r: Ring): number => Math.abs(r.reduce((a, p, i) => { const q = r[(i + 1) % r.length]!; return a + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
const middle = (r: Ring): [number, number] => [r.reduce((a, p) => a + p[0], 0) / r.length, r.reduce((a, p) => a + p[1], 0) / r.length];
const within = (q: [number, number], r: Ring): boolean => r.reduce((in_, a, i) => { const b = r[(i + 1) % r.length]!; return a[1] > q[1] !== b[1] > q[1] && q[0] < a[0] + ((q[1] - a[1]) / (b[1] - a[1])) * (b[0] - a[0]) ? !in_ : in_; }, false);

/** The holes that are each cut once: one given twice (a circle drawn on the rim of a hole of the body) or lying wholly in a bigger one is left out. Given both, the triangles came out wrong and left most of the face unfilled. */
function apart(holes: Ring[]): Ring[] {
  const kept: Ring[] = [];
  for (const h of [...holes].sort((a, b) => size(b) - size(a))) {
    const c = middle(h);
    const covered = kept.some((k) => { const d = middle(k); return (Math.hypot(c[0] - d[0], c[1] - d[1]) < 0.05 && Math.abs(size(k) - size(h)) < 0.01 * size(k)) || h.every((q) => within(q, k)); });
    if (!covered) kept.push(h);
  }
  return kept;
}

/** The triangles of a surface part, or null if the part is not a surface. */
export function surfaceTriangles(get: Lookup, p: Part): number[] | null {
  if (p.kind === "plane") {
    if (p.mesh) return [...p.mesh];
    const e = p.infinite ? INFINITE : p.extent;
    if (e === undefined) return null;
    const from = p.infinite ? -INFINITE : 0;
    const c = (x: number, y: number): Vec3 => add(p.at, add(scale(p.u, from + x * (e - from)), scale(p.v, from + y * (e - from))));
    return [c(0, 0), c(1, 0), c(1, 1), c(0, 0), c(1, 1), c(0, 1)].flat();
  }
  if (p.kind !== "face") return null;
  const pl = p.plane ? get(p.plane) : undefined;
  if (!pl || pl.kind !== "plane") return null;
  const flat2d = (q: Vec3): [number, number] => localOf(pl, q);
  const lift = (x: number, y: number): Vec3 => liftOf(pl, [x, y]);
  const shape = (f: Extract<Part, { kind: "face" }>): [number, number][] | null => {
    if (f.disk) {
      const c = circleOf(get, f.disk);
      if (!c) return null;
      const [cx, cy] = flat2d(c.center);
      return Array.from({ length: 64 }, (_, i): [number, number] => [cx + Math.cos((i / 64) * Math.PI * 2) * c.radius, cy + Math.sin((i / 64) * Math.PI * 2) * c.radius]);
    }
    return loopPoints(get, f.loop, f.corners).map(flat2d);
  };
  const holes = (p.holes ?? []).map((h) => get(h)).flatMap((h) => (h?.kind === "face" ? [shape(h)] : [])).filter((h): h is [number, number][] => !!h);
  if (holes.length) {
    const outer = shape(p);
    if (!outer) return null;
    const merged = withHoles2d(outer, joinTouching(apart(holes)));
    return triangulate(merged).flatMap((i) => [...lift(merged[i]![0], merged[i]![1])]);
  }
  let poly: [number, number][];
  if (p.disk) {
    const c = circleOf(get, p.disk);
    if (!c) return null;
    const [cx, cy] = flat2d(c.center);
    poly = Array.from({ length: 64 }, (_, i) => [cx + Math.cos((i / 64) * Math.PI * 2) * c.radius, cy + Math.sin((i / 64) * Math.PI * 2) * c.radius]);
  } else {
    poly = loopPoints(get, p.loop, p.corners).map(flat2d);
  }
  return triangulate(poly).flatMap((i) => [...lift(poly[i]![0], poly[i]![1])]);
}


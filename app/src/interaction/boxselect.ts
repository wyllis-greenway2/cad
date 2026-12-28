// Drag select (`in_230`): a drag with the right button draws a rectangle; what is inside it when it is let go is selected (what it touches too, when it is dragged from right to left; Shift
// adds to what is selected). Edges (lines, arcs, circles) are what it picks; only when there are none in it, the corners. What a face of the body hides is not picked, nor what a step used up.
import { isBodyHidden } from "../operation/commands.ts";
import { inHiddenBody } from "./objects.ts";
import type { Ref } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import { add, scale, sub, dot, cross, normalize } from "../math/vec.ts";
import type { Scene } from "../operation/scene.ts";
import { lookup } from "../operation/scene.ts";
import { outlineOf } from "../operation/part.ts";
import { consumed } from "../operation/ownership.ts";
import type { PointerView } from "../operation/part.ts";
import { candidatesAt } from "./picking.ts";
import { brushed, looped, type PickShape, type PickWhat } from "./pickarea.ts";

export interface Box { x0: number; y0: number; x: number; y: number; /** not a rectangle: the round brush or a loop drawn free, along `path` */ shape?: PickShape; path?: readonly (readonly [number, number])[]; radius?: number }
/** Pulled from the right to the left: what it only touches is picked too. */
export const crossing = (b: Box): boolean => b.x < b.x0;

const RING = 24;
const PIECES = 16;
/** The points a part is drawn through: a corner is one, a line two, an arc its curve, a circle its ring. */
function samples(scene: Scene, ref: Ref): Vec3[] {
  const p = scene.parts[ref];
  if (!p) return [];
  const o = outlineOf(lookup(scene), p);
  const along = (pts: Vec3[]): Vec3[] => pts.flatMap((a, i) => (i === 0 ? [a] : Array.from({ length: PIECES }, (_, k) => { const b = pts[i - 1]!; const t = (k + 1) / PIECES; return add(b, scale(sub(a, b), t)); })));
  switch (o.shape) {
    case "point": return [o.at];
    case "segment": return along([o.a, o.b]);
    case "polyline": return along(o.pts);
    case "circle": {
      const n = normalize(o.normal);
      const u = normalize(Math.abs(n[2]) < 0.9 ? cross(n, [0, 0, 1]) : cross(n, [1, 0, 0]));
      const v = cross(n, u);
      return Array.from({ length: RING }, (_, k) => { const t = (k / RING) * Math.PI * 2; return add(o.center, scale(add(scale(u, Math.cos(t)), scale(v, Math.sin(t))), o.radius)); });
    }
    default: return [];
  }
}

/** What the area picks, in the order of the scene: `how.through` also what the model hides, `how.what` one kind only. `view` makes the picking view of a pixel; `project` takes a point of the scene to the pixels. */
export function boxSelect(scene: Scene, box: Box, project: (p: Vec3) => [number, number], view: (x: number, y: number) => PointerView, how: { through?: boolean; what?: PickWhat } = {}): Ref[] {
  const [lo, hi] = [[Math.min(box.x0, box.x), Math.min(box.y0, box.y)], [Math.max(box.x0, box.x), Math.max(box.y0, box.y)]] as const;
  const shape = box.shape ?? "box", path = box.path ?? [], radius = box.radius ?? 30, what = how.what ?? "any";
  const inside = (q: readonly [number, number]) => shape === "round" ? brushed(q, q, path, radius) : shape === "free" ? looped(q, path) : q[0] >= lo[0] && q[0] <= hi[0] && q[1] >= lo[1] && q[1] <= hi[1];
  const touch = shape === "round" || (shape === "box" && crossing(box)); // (the brush takes what it touches; a loop, what is inside it)
  const used = consumed(scene);
  const hidden = (at: Vec3, q: [number, number]): boolean => {
    if (how.through) return false;
    const pv = view(q[0], q[1]);
    if (!pv.ray) return false;
    const t = dot(sub(at, pv.ray.o), pv.ray.d);
    return candidatesAt(scene, pv, { pointTol: 0, lineTol: 0 }).some((c) => c.rank === 2 && scene.parts[c.ref]?.origin !== "world" && c.score < t - (0.002 * t + 0.05));
  };
  const hit = (ref: Ref): boolean => {
    const pts = samples(scene, ref);
    if (!pts.length) return false;
    const px = pts.map(project);
    const ok = shape === "round" ? px.some((q, i) => brushed(q, px[i + 1] ?? q, path, radius)) : touch ? px.some(inside) : px.every(inside); // (the brush may pass between two points of a long edge)
    if (!ok) return false;
    const mid = Math.floor(pts.length / 2);
    if (!touch) return !hidden(pts[mid]!, px[mid]!);
    // crossing: seen if the part of it inside the rectangle is seen somewhere along it (a quarter, a half, three quarters of the way): its first sample inside is often its end, at the corner of a silhouette, which looks seen for an edge that is wholly behind the body (`camera-02`, `in_2612`)
    const inIdx = px.map((q, i) => (inside(q) ? i : -1)).filter((i) => i >= 0);
    if (!inIdx.length) return !hidden(pts[mid]!, px[mid]!);
    return [0.25, 0.5, 0.75].some((f) => { const i = inIdx[Math.min(inIdx.length - 1, Math.floor(f * inIdx.length))]!; return !hidden(pts[i]!, px[i]!); });
  };
  const edges: Ref[] = [];
  const corners: Ref[] = [];
  for (const p of Object.values(scene.parts)) {
    if (p.origin === "world" || used.has(p.ref) || ("derived" in p && p.derived) || inHiddenBody(scene, p)) continue;
    if (p.kind === "line" || p.kind === "circle") { if (hit(p.ref)) edges.push(p.ref); }
    else if (p.kind === "corner") { if (hit(p.ref)) corners.push(p.ref); }
  }
  // the faces: by their corners, and for a brush or a loop also what lies first under the path (the middle of a large flat face has no corner)
  const faces = (): Ref[] => {
    const got = new Set<Ref>();
    for (const p of Object.values(scene.parts)) {
      if (p.kind !== "plane" || p.origin !== "body" || !p.mesh || used.has(p.ref) || inHiddenBody(scene, p)) continue;
      // by points of its triangles; whether it is seen is asked a little inside each one, since a face's corners are shared with the faces that can be seen
      const m = p.mesh, step = 9 * Math.max(1, Math.floor(m.length / 9 / 60)), corners: Vec3[] = [], within: Vec3[] = [];
      for (let n = 0; n + 8 < m.length; n += step) {
        const tri = [0, 3, 6].map((k): Vec3 => [m[n + k]!, m[n + k + 1]!, m[n + k + 2]!]);
        const middle = scale(add(add(tri[0]!, tri[1]!), tri[2]!), 1 / 3);
        corners.push(...tri);
        within.push(middle, ...tri.map((q) => add(middle, scale(sub(q, middle), 0.8))));
      }
      const px = within.map(project), at = px.flatMap((q, i) => (inside(q) ? [i] : []));
      if (!(touch ? at.length : corners.every((q) => inside(project(q))))) continue;
      if (at.filter((_, i) => i % Math.max(1, Math.floor(at.length / 8)) === 0).some((i) => !hidden(within[i]!, px[i]!))) got.add(p.ref);
    }
    if (shape === "round") {
      let last: readonly [number, number] | null = null;
      for (const q of path) {
        if (last && Math.hypot(q[0] - last[0], q[1] - last[1]) < radius / 2) continue;
        last = q;
        const hit = candidatesAt(scene, view(q[0], q[1]), { pointTol: 0, lineTol: 0 }).find((c) => c.rank === 2 && scene.parts[c.ref]?.origin === "body");
        if (hit) got.add(hit.ref);
      }
    }
    return [...got];
  };
  // a body whose whole box is inside the area is taken whole, with no edge of its own: a careless drag round it no longer selects nine edges and opens Fillet (`camera-11`, `in_2671`)
  const wholeBodies: Ref[] = [];
  for (const p of Object.values(scene.parts)) {
    if (p.kind !== "body" || !p.bbox || isBodyHidden(scene, p.ref)) continue;
    const { min, max } = p.bbox;
    if ([min[0], max[0]].every((x) => [min[1], max[1]].every((y) => [min[2], max[2]].every((z) => inside(project([x, y, z] as Vec3)))))) wholeBodies.push(p.ref);
  }
  if (what === "edge") return edges;
  if (what === "vertex") return corners;
  if (what === "face") return faces();
  if (what === "body") {
    // (asked for bodies: one that is touched is taken, not only one wholly inside)
    const owners = touch ? faces().flatMap((r) => { const p = scene.parts[r]; return p?.kind === "plane" && p.of ? [p.of] : []; }) : [];
    return [...new Set([...wholeBodies, ...owners])];
  }
  if (wholeBodies.length && shape !== "round") return [...wholeBodies, ...edges.filter((r) => scene.parts[r]?.origin !== "body")];
  return edges.length ? edges : corners.length || shape === "box" ? corners : faces();
}

// A sketch on a curve (`in_2400`): a click on a curve (an edge of a body, or a line, circle, arc or spline that is drawn) sets a sketch plane square to the curve at the point clicked: the plane's normal is the curve's direction there.
import type { Vec3 } from "../math/vec.ts";
import { add, sub, dot, cross, scale, normalize } from "../math/vec.ts";
import type { Scene } from "../operation/scene.ts";
import { lookup, nextId } from "../operation/scene.ts";
import { outlineOf, roundOf } from "../operation/part.ts";
import type { Command } from "../operation/commands.ts";
import type { Ref } from "../shared/ref.ts";
import { drawnRef } from "../shared/ref.ts";

export interface CurveHit { ref: Ref; at: Vec3; tangent: Vec3 }

/** The point of a curve nearest the ray (a click), and the curve's direction there; null for what is no curve, or a ray that is parallel to it. */
export function curveHit(scene: Scene, ref: Ref, ray: { o: Vec3; d: Vec3 }): CurveHit | null {
  const p = scene.parts[ref];
  if (!p || (p.kind !== "line" && p.kind !== "circle")) return null;
  const o = outlineOf(lookup(scene), p);
  const d = normalize(ray.d);
  /** the point of the segment a-b nearest the ray, and how far from it */
  const onSeg = (a: Vec3, b: Vec3): { at: Vec3; gap: number } | null => {
    const e = sub(b, a), w = sub(ray.o, a), ee = dot(e, e), de = dot(d, e), ww = dot(d, w), we = dot(e, w);
    const den = ee - de * de;
    if (ee < 1e-12) return null;
    // the nearest points of two lines: the ray (point o, direction d) and the segment (point a, direction e), s along e
    let t = Math.abs(den) < 1e-12 ? 0 : (de * ww - we) / den * -1;
    t = Math.max(0, Math.min(1, t));
    const at = add(a, scale(e, t));
    const along = dot(sub(at, ray.o), d);
    const gap = Math.hypot(...sub(at, add(ray.o, scale(d, along))));
    return { at, gap };
  };
  if (o.shape === "circle") {
    const n = normalize(o.normal), N = 360;
    let best: { at: Vec3; gap: number } | null = null;
    for (let k = 0; k < N; k++) {
      const a0 = (k / N) * 2 * Math.PI, a1 = ((k + 1) / N) * 2 * Math.PI;
      const ex = Math.abs(n[0]) < 0.9 ? ([1, 0, 0] as Vec3) : ([0, 1, 0] as Vec3), u = normalize(cross(n, ex)), v = cross(n, u);
      const at = (a: number): Vec3 => add(o.center, add(scale(u, o.radius * Math.cos(a)), scale(v, o.radius * Math.sin(a))));
      const q = onSeg(at(a0), at(a1));
      if (q && (!best || q.gap < best.gap)) best = q;
    }
    if (!best) return null;
    const radial = normalize(sub(best.at, o.center));
    return { ref, at: add(o.center, scale(radial, o.radius)), tangent: normalize(cross(n, radial)) };
  }
  const pts: Vec3[] = o.shape === "segment" ? [o.a, o.b] : o.shape === "polyline" ? o.pts : [];
  let best: { at: Vec3; gap: number; dir: Vec3 } | null = null;
  for (let k = 0; k + 1 < pts.length; k++) {
    const q = onSeg(pts[k]!, pts[k + 1]!);
    if (q && (!best || q.gap < best.gap)) best = { ...q, dir: normalize(sub(pts[k + 1]!, pts[k]!)) };
  }
  return best ? { ref, at: best.at, tangent: best.dir } : null;
}

/** The plane square to the curve at the point: a drawn plane of its own, which the sketch is on. */
export function planeAcrossCurve(scene: Scene, hit: CurveHit): { plane: Ref; command: Command } {
  const t = normalize(hit.tangent);
  const h: Vec3 = Math.abs(t[0]) <= Math.abs(t[1]) && Math.abs(t[0]) <= Math.abs(t[2]) ? [1, 0, 0] : Math.abs(t[1]) <= Math.abs(t[2]) ? [0, 1, 0] : [0, 0, 1];
  const u = normalize(cross(h, t)), v = cross(t, u); // (u x v = the curve's direction: the plane looks along the curve)
  const ref = drawnRef(nextId(scene, "p"));
  return { plane: ref, command: { type: "addPart", part: { ref, kind: "plane", origin: "drawn", plane: null, movable: false, at: hit.at, u, v } } };
}

/** Two directions across a normal: u x v = n. */
function across(n: Vec3, hint: Vec3): { u: Vec3; v: Vec3 } {
  const h: Vec3 = Math.abs(dot(n, hint)) < 0.9 ? hint : Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const u = normalize(cross(h, n)), v = cross(n, u);
  return { u, v };
}

/** The point of the triangles nearest `q`, and the way that triangle looks out. */
function triangleAt(m: ArrayLike<number>, q: Vec3): { at: Vec3; n: Vec3 } | null {
  let best: { at: Vec3; n: Vec3 } | null = null, gap = Infinity;
  for (let i = 0; i + 8 < m.length; i += 9) {
    const v = [0, 3, 6].map((k): Vec3 => [m[i + k]!, m[i + k + 1]!, m[i + k + 2]!]);
    const c = cross(sub(v[1]!, v[0]!), sub(v[2]!, v[0]!));
    if (Math.hypot(...c) < 1e-12) continue;
    const n = normalize(c), foot = sub(q, scale(n, dot(sub(q, v[0]!), n)));
    let at = foot;
    if (![0, 1, 2].every((k) => dot(cross(sub(v[(k + 1) % 3]!, v[k]!), sub(foot, v[k]!)), n) >= -1e-9)) { // (off the triangle: the nearest point of its sides)
      let near = Infinity;
      for (let k = 0; k < 3; k++) {
        const a = v[k]!, e = sub(v[(k + 1) % 3]!, a), t = Math.max(0, Math.min(1, dot(sub(foot, a), e) / dot(e, e))), on = add(a, scale(e, t)), d = Math.hypot(...sub(on, foot));
        if (d < near) { near = d; at = on; }
      }
    }
    const d = Math.hypot(...sub(at, q));
    if (d < gap) { gap = d; best = { at, n }; }
  }
  return best;
}

/**
 * A round face of a body (the side of a cylinder, a ball) and a point on it: the flat plane that touches it there, its normal the way the face looks out at that point (`in_2400`); a drawn plane of its own.
 * Any other curved face, and a face of a mesh body, takes the plane of the triangle of it under the point: a mesh is flat there, so that is its surface exactly (`dec_sketch_on_surface`).
 */
export function planeTouchingFace(scene: Scene, face: Ref, point: Vec3): { plane: Ref; command: Command } | null {
  const p = scene.parts[face];
  if (!p || p.kind !== "plane" || p.origin !== "body") return null;
  const r = roundOf(lookup(scene), face);
  let at: Vec3, n: Vec3, hint: Vec3;
  const ball = (p as { sphere?: Vec3 }).sphere;
  if (r && r.normal && !ball) { // a cylinder's wall: out from its axis
    const axis = normalize(r.normal), rel = sub(point, r.center), along = dot(rel, axis);
    const radial = sub(rel, scale(axis, along));
    if (Math.hypot(...radial) < 1e-9) return null;
    n = normalize(radial); at = add(add(r.center, scale(axis, along)), scale(n, r.radius)); hint = axis;
  } else if (ball && (p as { radius?: number }).radius) { // a ball: out from its middle
    const d = sub(point, ball);
    if (Math.hypot(...d) < 1e-9) return null;
    n = normalize(d); at = add(ball, scale(n, (p as { radius: number }).radius)); hint = [0, 0, 1];
  } else {
    const tri = triangleAt((p as { mesh?: number[] }).mesh ?? [], point);
    if (!tri) return null;
    ({ n, at } = tri); hint = [0, 0, 1];
  }
  const { u, v } = across(n, hint);
  const ref = drawnRef(nextId(scene, "p"));
  return { plane: ref, command: { type: "addPart", part: { ref, kind: "plane", origin: "drawn", plane: null, movable: false, at, u, v } } };
}

// A part of a body as a point, a line or a plane (`dec_body_alignment` section 1, `in_2662`): every relation between two bodies is written over these three kinds (`aligntable.ts`), so a new part is a line here
// and not a new rule. A corner is a point; a straight edge is a line with its two ends; a round face and a circular edge are the line of their axis; a flat face is a plane, taken at the middle of the face (a
// point ON the face: `Plane.at` of a flat face is only somewhere on its plane). The world's origin, axes and planes are the same three kinds with no body (they are only ever moved to). Pure: the scene in, numbers out.
import type { Ref } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import { sub, add, scale, dot, mid, dist, length, normalize } from "../math/vec.ts";
import { across, offPlane, lineAngle } from "../math/turn.ts";
import type { Scene } from "./scene.ts";
import { lookup } from "./scene.ts";
import type { Part } from "./part.ts";
import { normalOfPlane, roundOf, segmentOf } from "./part.ts";
import { bodyOfPart } from "./roundbody.ts";
import { faceMiddle, bodyPart } from "./mates.ts";

/** `body`: the body the part is of, as the scene names it (null: a part of the world, which stands still); `ref`: the part. A name of a part of a body is its place: it is gone once the body moves, so it is never kept across a step. */
export type AlignPart = ({ kind: "point"; at: Vec3 } | { kind: "line"; at: Vec3; dir: Vec3; /** its two ends, when it has them (an edge; a round face, from end to end of it) */ ends?: [Vec3, Vec3]; /** the axis of a round face or of a circular edge */ axis?: true } | { kind: "plane"; at: Vec3; normal: Vec3 }) & { body: Ref | null; ref: Ref };

/** From end to end of a round face along its axis, read from its triangles (a round face that is not a whole post along a world axis keeps no ends of its own). */
function endsAlong(mesh: readonly number[] | undefined, at: Vec3, dir: Vec3): [Vec3, Vec3] | null {
  if (!mesh || mesh.length < 9) return null;
  let [lo, hi] = [Infinity, -Infinity];
  for (let i = 0; i + 2 < mesh.length; i += 3) { const t = (mesh[i]! - at[0]) * dir[0] + (mesh[i + 1]! - at[1]) * dir[1] + (mesh[i + 2]! - at[2]) * dir[2]; if (t < lo) lo = t; if (t > hi) hi = t; }
  return hi - lo > 1e-9 ? [add(at, scale(dir, lo)), add(at, scale(dir, hi))] : null;
}

function partFrom(scene: Scene, p: Part, body: Ref | null): AlignPart | null {
  const ref = p.ref;
  if (p.origin === "world") { // the origin, an axis, a plane of the world: only ever what a body is moved to
    if (p.kind === "corner") return { kind: "point", at: p.at, body: null, ref };
    if (p.kind === "axis") return { kind: "line", at: p.at, dir: normalize(p.dir), body: null, ref };
    return p.kind === "plane" ? { kind: "plane", at: p.at, normal: normalOfPlane(p), body: null, ref } : null;
  }
  if (p.origin !== "body" || !body) return null; // (what is drawn has the sketch's own relations; a part whose body is not known is not guessed at)
  const get = lookup(scene);
  if (p.kind === "corner") return { kind: "point", at: p.at, body, ref };
  if (p.kind === "line") {
    if (p.cut || p.piece) return null; // (an edge of a section's cut face, a chord of a curve: no edges of the body)
    if (p.circle) { const r = roundOf(get, ref); return r?.normal ? { kind: "line", at: r.center, dir: normalize(r.normal), axis: true, body, ref } : null; } // a rim: the axis through its centre
    if (p.mid || p.path || p.curve) return null; // (another curve: it has no direction and no axis)
    const ends = segmentOf(get, ref);
    return ends && dist(ends[0], ends[1]) > 1e-9 ? { kind: "line", at: mid(ends[0], ends[1]), dir: normalize(sub(ends[1], ends[0])), ends, body, ref } : null;
  }
  if (p.kind !== "plane" || p.cap) return null;
  if (p.curved || (p.round && p.radius)) { // a round face: its axis, and from end to end of the face along it when that can be read
    const r = roundOf(get, ref);
    if (!r?.normal) return null;
    const dir = normalize(r.normal);
    const low = p.curved && !p.curved.dir ? add(r.center, scale(dir, dot(sub(p.curved.center, r.center), dir))) : null; // (a whole post along a world axis keeps where its axis starts and how long it is)
    const ends = endsAlong(p.mesh, r.center, dir) ?? (low && p.curved && p.curved.hi - p.curved.lo > 1e-9 ? ([low, add(low, scale(dir, p.curved.hi - p.curved.lo))] as [Vec3, Vec3]) : null);
    return { kind: "line", at: ends ? mid(ends[0], ends[1]) : r.center, dir, ...(ends ? { ends } : {}), axis: true, body, ref };
  }
  if (p.round || p.rounded || p.sphere || p.cone || !p.mesh) return null; // (a ball, a cone, a fillet, a gear's teeth: none of the three kinds yet)
  return { kind: "plane", at: faceMiddle(scene, ref) ?? p.at, normal: normalOfPlane(p), body, ref };
}

/** A corner, an edge or a face of a body, or a part of the world, as the point, line or plane it is taken as; null for anything else (a whole body is not one of the three: its rows read its box, `bodyBox`). */
export function alignPartOf(scene: Scene, ref: Ref): AlignPart | null {
  const p = scene.parts[ref];
  return p ? partFrom(scene, p, p.origin === "body" ? bodyOfPart(scene, ref) : null) : null;
}

/** The box round a body along the world's axes, as the kernel measures it: its low side, its middle and its high side (the rows for whole bodies read these). */
export function bodyBox(scene: Scene, body: Ref): { low: Vec3; mid: Vec3; high: Vec3 } | null {
  const b = bodyPart(scene, body);
  return b?.bbox ? { low: b.bbox.min, mid: mid(b.bbox.min, b.bbox.max), high: b.bbox.max } : null;
}

const memo = new WeakMap<Scene, Map<Ref, AlignPart[]>>();
/**
 * Every corner, straight edge, round axis and flat face of a body that is not hidden (`dec_hidden_bodies`: a hidden body is not snapped to), each as its point, line or plane: what a drag's helpers look
 * through. Kept for the scene, as the list of faces of `bodysnap.ts` is. Not exported until the drag reads it (stage D of
 * `dec_body_alignment`): outside this file it is read through `findPart` only.
 */
function partsOfBody(scene: Scene, body: Ref): AlignPart[] {
  let all = memo.get(scene);
  if (!all) {
    all = new Map();
    const bodies = Object.values(scene.parts).filter((q) => q.kind === "body");
    const only = bodies.length === 1 ? bodies[0]!.ref : null; // (in a scene of one body its parts do not say whose they are)
    const hidden = new Set(scene.hiddenBodies ?? []);
    const twins = new Set<Ref>(); // (a rim made of two half circles is one axis, not two)
    for (const p of Object.values(scene.parts)) {
      if (p.origin !== "body" || p.kind === "body") continue;
      const owner = p.of ?? only;
      if (!owner || hidden.has(owner) || twins.has(p.ref)) continue;
      const part = partFrom(scene, p, owner);
      if (!part) continue;
      if (p.kind === "line" && p.twin) twins.add(p.twin);
      const list = all.get(owner);
      if (list) list.push(part); else all.set(owner, [part]);
    }
    memo.set(scene, all);
  }
  return all.get(body) ?? [];
}

const ON_MM = 1e-3, ON_DEG = 0.05; // (how near counts as the same place and the same way: the steps of an alignment are rounded far finer than this)
/** Whether a part stands where `like` did: a point at its place; a line along its line (an axis for an axis, an edge for an edge; either way round); a face in its plane, facing its way. */
function standsAs(p: AlignPart, like: AlignPart): boolean {
  if (p.kind === "point") return like.kind === "point" && dist(p.at, like.at) <= ON_MM;
  if (p.kind === "line") return like.kind === "line" && !p.axis === !like.axis && lineAngle(p.dir, like.dir) <= ON_DEG && length(across(sub(p.at, like.at), like.dir)) <= ON_MM;
  return like.kind === "plane" && dot(p.normal, like.normal) >= 1 - 1e-6 && Math.abs(offPlane(p.at, like.at, like.normal)) <= ON_MM;
}
/**
 * The part of a body that stands where `like` says, or null when none does. The name of a part of a body is its place, so after the body has moved the part is found again by what it is: the part `like` names
 * if that still stands so, else the nearest of its kind that does (as a drag's snaps find their faces once the step is made, `bodysnap.ts` `settleSnaps`). `body`: the body as the scene or a mate names it.
 */
export function findPart(scene: Scene, body: Ref, like: AlignPart): AlignPart | null {
  const own = bodyPart(scene, body)?.ref;
  if (!own) return null;
  const named = alignPartOf(scene, like.ref);
  if (named && named.body === own && standsAs(named, like)) return named;
  let best: AlignPart | null = null;
  for (const p of partsOfBody(scene, own)) if (standsAs(p, like) && (!best || dist(p.at, like.at) < dist(best.at, like.at))) best = p;
  return best;
}

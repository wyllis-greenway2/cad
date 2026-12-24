// A part of a body as a point, a line or a plane (`dec_body_alignment` section 1, `in_2662`): every relation between two bodies is written over these three kinds (`aligntable.ts`), so a new part is a line here
// and not a new rule. A corner is a point; a straight edge is a line with its two ends; a round face and a circular edge are the line of their axis; a flat face is a plane, taken at the middle of the face (a
// point ON the face: `Plane.at` of a flat face is only somewhere on its plane). The world's origin, axes and planes are the same three kinds with no body (they are only ever moved to). Pure: the scene in, numbers out.
import { isBodyHidden } from "./commands.ts";
import type { Ref } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import { sub, add, scale, dot, cross, mid, dist, length, normalize } from "../math/vec.ts";
import { across, offPlane, lineAngle } from "../math/turn.ts";
import type { Scene } from "./scene.ts";
import { lookup } from "./scene.ts";
import type { Part } from "./part.ts";
import { normalOfPlane, roundOf, segmentOf } from "./part.ts";
import { bodyOfPart } from "./roundbody.ts";
import { faceMiddle, bodyPart } from "./mates.ts";

/** `body`: the body the part is of, as the scene names it (null: a part of the world, which stands still); `ref`: the part. A name of a part of a body is its place: it is gone once the body moves, so it is never kept across a step. */
export type AlignPart = ({ kind: "point"; at: Vec3 } | { kind: "line"; at: Vec3; dir: Vec3; /** its two ends, when it has them (an edge; a round face, from end to end of it) */ ends?: [Vec3, Vec3]; /** the axis of a round face or of a circular edge */ axis?: true } | { kind: "plane"; at: Vec3; normal: Vec3; /** the triangles of a body's flat face as they stand now: read only to find the face's own straight sides, for a face turned exactly over (`aligntable.ts` `faceTurn`; `in_2689`, `multi-touching-flips-twists-and-floats`) */ mesh?: readonly number[] }) & { body: Ref | null; ref: Ref };

/** From end to end of a round face along its axis, read from its triangles (a round face that is not a whole post along a world axis keeps no ends of its own). */
function endsAlong(mesh: readonly number[] | undefined, at: Vec3, dir: Vec3): [Vec3, Vec3] | null {
  if (!mesh || mesh.length < 9) return null;
  let [lo, hi] = [Infinity, -Infinity];
  for (let i = 0; i + 2 < mesh.length; i += 3) { const t = (mesh[i]! - at[0]) * dir[0] + (mesh[i + 1]! - at[1]) * dir[1] + (mesh[i + 2]! - at[2]) * dir[2]; if (t < lo) lo = t; if (t > hi) hi = t; }
  return hi - lo > 1e-9 ? [add(at, scale(dir, lo)), add(at, scale(dir, hi))] : null;
}

/**
 * The middle of a flat face by its area (each triangle's middle weighed by its size), so it is the same however the face is cut into triangles: a lock that keeps a face centred (`mates.ts` `centred`) reads the
 * same middle after the model is made again, where the mean of the triangles' corners (`faceMiddle`) leans to wherever the corners are many. Null for a face with no triangles or no area.
 */
function areaMiddle(mesh: readonly number[] | undefined): Vec3 | null {
  if (!mesh || mesh.length < 9) return null;
  let [x, y, z, area] = [0, 0, 0, 0];
  for (let i = 0; i + 8 < mesh.length; i += 9) {
    const [a, b, c]: [Vec3, Vec3, Vec3] = [[mesh[i]!, mesh[i + 1]!, mesh[i + 2]!], [mesh[i + 3]!, mesh[i + 4]!, mesh[i + 5]!], [mesh[i + 6]!, mesh[i + 7]!, mesh[i + 8]!]];
    const size = length(cross(sub(b, a), sub(c, a))) / 2;
    x += ((a[0] + b[0] + c[0]) / 3) * size; y += ((a[1] + b[1] + c[1]) / 3) * size; z += ((a[2] + b[2] + c[2]) / 3) * size; area += size;
  }
  return area > 1e-12 ? [x / area, y / area, z / area] : null;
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
  const [normal, m] = [normalOfPlane(p), areaMiddle(p.mesh) ?? faceMiddle(scene, ref) ?? p.at];
  return { kind: "plane", at: sub(m, scale(normal, offPlane(m, p.at, normal))) /* (set exactly in the face's own plane: the triangles are only as fine as the picture) */, normal, mesh: p.mesh, body, ref };
}

/**
 * A corner, an edge or a face of a body, or a part of the world, as the point, line or plane it is taken as; null for anything else (a whole body is not one of the three: its rows read its box, `bodyBox`).
 * `of`: the body it is taken as a part of, as the scene names it: a corner or a straight edge where two bodies meet is ONE part with one name (`sharersOf`), and is each body's; null when it is no part of that body.
 */
export function alignPartOf(scene: Scene, ref: Ref, of?: Ref | null): AlignPart | null {
  const p = scene.parts[ref];
  if (!p) return null;
  const own = p.origin === "body" ? bodyOfPart(scene, ref) : null;
  if (of && p.origin === "body" && of !== own) return sharersOf(scene, ref).includes(of) ? partFrom(scene, p, of) : null;
  return partFrom(scene, p, own);
}

/** The box round a body along the world's axes, as the kernel measures it: its low side, its middle and its high side (the rows for whole bodies read these). */
export function bodyBox(scene: Scene, body: Ref): { low: Vec3; mid: Vec3; high: Vec3 } | null {
  const b = bodyPart(scene, body);
  return b?.bbox ? { low: b.bbox.min, mid: mid(b.bbox.min, b.bbox.max), high: b.bbox.max } : null;
}

interface Kept { parts: Map<Ref, AlignPart[]>; sharers: Map<Ref, Ref[]> }
const memo = new WeakMap<Scene, Kept>();
/**
 * The parts of every body, kept for the scene. A corner is named by its place alone, and so is a straight edge (by its ends and its middle): where two bodies meet at a corner, or along one whole edge, the
 * scene has ONE part for it, which says it is of one of them (two corners brought together are one corner the moment they are together, `dec_body_alignment` stage 4). It is a part of the other body all the
 * same: a corner is also of every body that has an edge ending at it, a straight edge of every body that has both its ends. Such a part is in the list of each (with that body as its `body`), and `sharers`
 * says which bodies besides the one it names.
 */
function keptFor(scene: Scene): Kept {
  const had = memo.get(scene);
  if (had) return had;
  const kept: Kept = { parts: new Map(), sharers: new Map() };
  const put = (owner: Ref, part: AlignPart): void => { const list = kept.parts.get(owner); if (list) list.push(part); else kept.parts.set(owner, [part]); };
  const bodies = Object.values(scene.parts).filter((q) => q.kind === "body");
  const only = bodies.length === 1 ? bodies[0]!.ref : null; // (in a scene of one body its parts do not say whose they are)
  const twins = new Set<Ref>(); // (a rim made of two half circles is one axis, not two)
  for (const p of Object.values(scene.parts)) {
    if (p.origin !== "body" || p.kind === "body") continue;
    const owner = p.of ?? only;
    if (!owner || twins.has(p.ref)) continue;
    const part = partFrom(scene, p, owner);
    if (!part) continue;
    if (p.kind === "line" && p.twin) twins.add(p.twin);
    put(owner, part);
  }
  if (!only) { // several bodies: the corners and straight edges where they meet
    const cornerOf = new Map<Ref, Set<Ref>>(); // (a corner, and the bodies it is a corner of)
    const has = (corner: Ref, body: Ref): boolean => { const s = cornerOf.get(corner); if (s?.has(body)) return true; if (s) s.add(body); else cornerOf.set(corner, new Set([body])); return false; };
    const share = (p: Part, body: Ref): void => { const part = partFrom(scene, p, body); if (!part || (part.kind === "line" && part.axis)) return; put(body, part); kept.sharers.set(p.ref, [...(kept.sharers.get(p.ref) ?? []), body]); };
    const edges = Object.values(scene.parts).flatMap((p) => (p.origin === "body" && p.kind === "line" && !!p.of && !p.cut && !p.piece ? [p] : []));
    for (const p of Object.values(scene.parts)) if (p.origin === "body" && p.kind === "corner" && p.of) has(p.ref, p.of);
    for (const e of edges) for (const c of [e.a, e.b]) { const q = scene.parts[c]; if (q?.kind === "corner" && q.origin === "body" && !has(c, e.of!)) share(q, e.of!); }
    for (const e of edges) { const [at, to] = [cornerOf.get(e.a), cornerOf.get(e.b)]; if (at && to) for (const body of at) if (body !== e.of && to.has(body)) share(e, body); }
  }
  memo.set(scene, kept);
  return kept;
}
/** The bodies, besides the one it names, that a corner or a straight edge of a body is also a part of (those that meet the first there); none for any other part. As the scene names them. */
export const sharersOf = (scene: Scene, ref: Ref): readonly Ref[] => keptFor(scene).sharers.get(ref) ?? [];
/**
 * Every corner, straight edge, round axis and flat face of a body that is not hidden (`dec_hidden_bodies`: a hidden body is not snapped to), each as its point, line or plane: what a drag's helpers look
 * through (`interaction/bodysnap.ts` `moveSnap`). Kept for the scene, as the list of faces of `bodysnap.ts` is. `body`: the body as the scene names it. `hiddenToo`: of a hidden body as well (a mate finds its
 * corner or edge again among these, `mates.ts` `findFeature`: hiding a body does not undo its mates). A corner or an edge where the body meets another is in the lists of both (`keptFor`).
 */
export function partsOfBody(scene: Scene, body: Ref, hiddenToo = false): AlignPart[] {
  return !hiddenToo && isBodyHidden(scene, body) ? [] : keptFor(scene).parts.get(body) ?? [];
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

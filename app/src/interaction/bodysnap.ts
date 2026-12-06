// Snaps between bodies, as a sketch has them between what is drawn (`in_2016`..`in_2018`): a face that is pulled, or a body that is dragged free, stops where one of its flat faces comes into the plane of a flat
// face of another body, or the axis of one of its round faces onto the axis of another's, when it is within the snap distance of that. Every snap is paired with the mate that would keep it (`BODY_SNAP_OF`,
// `snapmap.ts`), offered after the drag as a sketch's snaps are; nothing is made unless the offer is clicked. Pure: the scene and the numbers in, the place and the snaps out.
import type { Ref } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import { sub, add, scale, dot, normalize, cross } from "../math/vec.ts";
import type { Scene } from "../operation/scene.ts";
import { lookup } from "../operation/scene.ts";
import { normalOfPlane, roundOf } from "../operation/part.ts";
import { bodyOfPart } from "../operation/roundbody.ts";
import { faceMiddle } from "../operation/mates.ts";
import { inHiddenBody } from "./objects.ts";
import { BODY_SNAP_OF } from "./snapmap.ts";

/** A snap a drag has taken: the face of the other body it came to (amber while it holds), and a point of the dragged face or axis where it stands, by which that face is found again once the step is made. */
export interface BodySnap { kind: "flat" | "axis"; target: Ref; at: Vec3 }

interface Flat { ref: Ref; body: Ref | null; at: Vec3; mid: Vec3; n: Vec3 }
interface Round { ref: Ref; body: Ref | null; c: Vec3; d: Vec3 }
const PARALLEL = 1 - 1e-6;
const ON_MM = 1e-3; // (how near two faces are to count as in one plane, once the step is made)

const memo = new WeakMap<Scene, { flats: Flat[]; rounds: Round[] }>();
function facesOf(scene: Scene): { flats: Flat[]; rounds: Round[] } {
  const had = memo.get(scene);
  if (had) return had;
  const get = lookup(scene);
  const flats: Flat[] = [], rounds: Round[] = [];
  for (const p of Object.values(scene.parts)) {
    if (p.kind !== "plane" || p.origin !== "body" || inHiddenBody(scene, p)) continue;
    const body = bodyOfPart(scene, p.ref);
    if (p.curved || p.round) { const r = roundOf(get, p.ref); if (r?.normal) rounds.push({ ref: p.ref, body, c: r.center, d: normalize(r.normal) }); continue; }
    if (p.rounded || p.sphere || p.cone) continue;
    flats.push({ ref: p.ref, body, at: p.at, mid: faceMiddle(scene, p.ref) ?? p.at, n: normalOfPlane(p) });
  }
  const out = { flats, rounds };
  memo.set(scene, out);
  return out;
}
const across = (w: Vec3, d: Vec3): Vec3 => sub(w, scale(d, dot(w, d)));
const len = (v: Vec3) => Math.hypot(v[0], v[1], v[2]);

/**
 * A face pulled along `normal` from `origin` (the arrow of a push / pull or an extrude): the value at which it comes into the plane of a flat face of a body, if `value` is within `tol` of it. `skip`: the faces
 * pulled; `not`: a value that is no snap (where the face stands now, when the step is already made: its own plane). `seen`: whether a point is on the page (a face out of view is not snapped to).
 */
export function pullSnap(scene: Scene, origin: Vec3, normal: Vec3, value: number, skip: readonly Ref[], not: number | null, tol: number, seen: (p: Vec3) => boolean): { value: number; snap: BodySnap } | null {
  const n = normalize(normal);
  let best: { value: number; snap: BodySnap } | null = null;
  for (const f of facesOf(scene).flats) {
    if (skip.includes(f.ref) || Math.abs(dot(f.n, n)) < PARALLEL) continue;
    const v = dot(sub(f.at, origin), n);
    if (Math.abs(v) < ON_MM || (not !== null && Math.abs(v - not) < ON_MM) || Math.abs(v - value) > tol || !seen(f.mid)) continue;
    if (!best || Math.abs(v - value) < Math.abs(best.value - value)) best = { value: Math.round(v * 1e6) / 1e6, snap: { kind: "flat", target: f.ref, at: add(origin, scale(n, v)) } };
  }
  return best;
}

/**
 * Bodies dragged free by `free`: the shift that brings a flat face of theirs into the plane of a flat face of another body, or a round face's axis onto another's, when it is within `tol` of it. Up to three
 * are taken together, each across the others (a face against a wall and another against the floor), the nearest first.
 */
export function moveSnap(scene: Scene, bodies: ReadonlySet<Ref>, free: Vec3, tol: number, seen: (p: Vec3) => boolean): { free: Vec3; snaps: BodySnap[] } | null {
  const { flats, rounds } = facesOf(scene);
  const mine = <T extends { body: Ref | null }>(f: T) => f.body !== null && bodies.has(f.body);
  const found: { shift: Vec3; holds: Vec3[]; snap: BodySnap }[] = [];
  const others = flats.filter((f) => !mine(f) && seen(f.mid));
  for (const m of flats) {
    if (!mine(m)) continue;
    for (const t of others) {
      if (Math.abs(dot(m.n, t.n)) < PARALLEL) continue;
      const d = dot(sub(t.at, add(m.at, free)), t.n);
      if (Math.abs(d) <= tol) found.push({ shift: scale(t.n, d), holds: [t.n], snap: { kind: "flat", target: t.ref, at: add(add(m.mid, free), scale(t.n, d)) } });
    }
  }
  const otherRounds = rounds.filter((r) => !mine(r) && seen(r.c));
  for (const m of rounds) {
    if (!mine(m)) continue;
    for (const t of otherRounds) {
      if (Math.abs(dot(m.d, t.d)) < PARALLEL) continue;
      const w = across(sub(t.c, add(m.c, free)), t.d);
      if (len(w) > tol) continue;
      const u = normalize(cross(Math.abs(t.d[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], t.d));
      found.push({ shift: w, holds: [u, cross(t.d, u)], snap: { kind: "axis", target: t.ref, at: add(add(m.c, free), w) } });
    }
  }
  if (!found.length) return null;
  found.sort((a, b) => len(a.shift) - len(b.shift));
  const taken: typeof found = [];
  for (const f of found) if (taken.length < 3 && taken.every((k) => k.holds.every((a) => f.holds.every((b) => Math.abs(dot(a, b)) < 1e-6)))) taken.push(f);
  let out = free;
  for (const k of taken) out = add(out, k.shift);
  return { free: [Math.round(out[0] * 1e6) / 1e6, Math.round(out[1] * 1e6) / 1e6, Math.round(out[2] * 1e6) / 1e6], snaps: taken.map((k) => ({ ...k.snap, at: add(k.snap.at, sub(out, add(free, k.shift))) })) };
}

/**
 * The snaps of a drag, once its step is made, as the constraints they are paired with: for each, the face of another body that now lies in the target's plane (or the round face on its axis), nearest to where the
 * dragged one stood. Faces that face each other are touching; faces that face the same way are level. A snap whose two faces are of one body has no mate to offer and is left out.
 */
export function settleSnaps(scene: Scene, snaps: readonly BodySnap[]): { kind: string; parts: Ref[] }[] {
  const { flats, rounds } = facesOf(scene);
  const out: { kind: string; parts: Ref[] }[] = [];
  for (const s of snaps) {
    if (s.kind === "flat") {
      const t = flats.find((f) => f.ref === s.target);
      if (!t) continue;
      let best: Flat | null = null;
      for (const f of flats) {
        if (f.body === t.body || Math.abs(dot(f.n, t.n)) < PARALLEL || Math.abs(dot(sub(f.at, t.at), t.n)) > ON_MM) continue;
        if (!best || len(sub(f.mid, s.at)) < len(sub(best.mid, s.at))) best = f;
      }
      if (best) out.push({ kind: dot(best.n, t.n) < 0 ? BODY_SNAP_OF.touching : BODY_SNAP_OF.level, parts: [best.ref, t.ref] });
    } else {
      const t = rounds.find((r) => r.ref === s.target);
      if (!t) continue;
      let best: Round | null = null;
      for (const r of rounds) {
        if (r.body === t.body || Math.abs(dot(r.d, t.d)) < PARALLEL || len(across(sub(r.c, t.c), t.d)) > ON_MM) continue;
        if (!best || len(across(sub(r.c, s.at), t.d)) + len(sub(r.c, s.at)) * 1e-3 < len(across(sub(best.c, s.at), t.d)) + len(sub(best.c, s.at)) * 1e-3) best = r;
      }
      if (best) out.push({ kind: BODY_SNAP_OF.sameAxis, parts: [best.ref, t.ref] });
    }
  }
  return out;
}

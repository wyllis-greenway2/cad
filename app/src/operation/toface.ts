// A sketch, or a gear, moved onto a face picked anew (Pick again, `interaction/repickplace.ts`): its plane becomes a plane of that face, and what is drawn keeps its place across the plane (the same
// numbers along its two directions). The command carries both frames, so a file read again moves it the same way whatever the body under it has done since.
import type { Ref } from "../shared/ref.ts";
import type { Result } from "../shared/result.ts";
import { ok, err } from "../shared/result.ts";
import { add, sub, scale, dot, cross, type Vec3 } from "../math/vec.ts";
import type { Part } from "./part.ts";
import type { Scene } from "./scene.ts";
import { bumpCounter, frozenOf } from "./scene.ts";
import { NONE, applyPoint, applyDir, inverse, laterMotion } from "./frames.ts";
import { sketchesOfStep } from "./ownership.ts";
import { textsOf, textsMoved } from "./text.ts";
import { setGear } from "./gearscene.ts";

export type PlanePart = Extract<Part, { kind: "plane" }>;
export interface Frame { at: Vec3; u: Vec3; v: Vec3 }
export interface ToFace { type: "toFace"; /** the sketch that moves, or */ sketch?: string; /** the gear */ gear?: string; /** the plane it was on, and that plane as it stood */ from: Ref; frame: Frame; /** the plane of the face it goes to (`ref`: the name a new plane gets) */ plane: PlanePart }

/** A point, or (with `dir`) a direction, carried from the old frame to the new one. */
export function carried(from: Frame, to: Frame): (p: Vec3, dir?: boolean) => Vec3 {
  const n0 = cross(from.u, from.v), n1 = cross(to.u, to.v);
  return (p, dir = false) => {
    const d = dir ? p : sub(p, from.at);
    const r = add(add(scale(to.u, dot(d, from.u)), scale(to.v, dot(d, from.v))), scale(n1, dir ? dot(d, n0) : 0)); // (a point of the sketch is in its plane: what it was off it by is not carried)
    return dir ? r : add(to.at, r);
  };
}

/** The drawn corners, lines and circles that go. */
export const sketchMembers = (s: Scene, sketch: string, plane: Ref): Part[] => Object.values(s.parts).filter((p) => p.origin === "drawn" && p.plane === plane && p.sketch === sketch && p.kind !== "face");

export function toFace(s: Scene, c: ToFace): Result<Scene> {
  const oldRef = s.parts[c.from] ? c.from : s.planeAlias?.[c.from] ?? c.from;
  const old = s.parts[oldRef];
  if (!old || old.kind !== "plane") return err(`${c.from} is not a plane`);
  const gear = c.gear ? s.gears?.find((g) => g.id === c.gear) : undefined;
  if (c.gear && !gear) return err(`gear ${c.gear} does not exist`);
  const moving = c.sketch ? sketchMembers(s, c.sketch, oldRef) : [];
  if (c.sketch && !moving.length) return err("the sketch is not there"); // i18n:ok a replayed file only, never from a click
  const ids = new Set(moving.map((p) => p.ref));
  const writes = textsOf(s).filter((t) => (c.sketch ? t.sketch === c.sketch : false));
  const own = (ref: Ref): boolean => ids.has(ref) || (!!c.gear && ref.startsWith(`d/${c.gear}.`));
  // (others drawn on the same plane keep it where it is: what moves gets a plane of its own)
  const shared = Object.values(s.parts).some((p) => p.origin === "drawn" && p.plane === oldRef && p.kind !== "face" && !own(p.ref))
    || (s.gears ?? []).some((g) => g.plane === oldRef && g.id !== c.gear);
  if (shared && c.plane.ref in s.parts) return err(`${c.plane.ref} already exists`);
  const target = shared ? c.plane.ref : oldRef;
  const move = carried(c.frame, c.plane);
  const parts: Record<Ref, Part> = { ...s.parts, [target]: { ...c.plane, ref: target } };
  for (const p of moving) {
    if (p.origin !== "drawn") continue;
    if (p.kind === "corner") parts[p.ref] = { ...p, at: move(p.at), plane: target };
    else if (p.kind === "line" || p.kind === "circle") parts[p.ref] = { ...p, plane: target };
  }
  let next: Scene = bumpCounter(shared ? { ...s, parts } : { ...s, parts, planeAlias: { ...s.planeAlias, [c.plane.ref]: oldRef } }, c.plane.ref.slice(c.plane.ref.lastIndexOf("/") + 1));
  if (writes.length) next = textsMoved(next, new Set(writes.map((t) => t.id)), target, 1);
  if (gear) {
    next = { ...next, gears: next.gears!.map((g) => (g.id === gear.id ? { ...g, plane: target } : g)) };
    return setGear(next, gear.id, gear.spec, move(gear.at));
  }
  // What a step keeps as numbers of its own is in the numbers from before the later moves of its body, the planes are in those after them: taken back through them, moved, and taken forward again for the new body.
  const n0 = cross(c.frame.u, c.frame.v);
  const steps = s.steps.map((st, i) => {
    let p = st.params;
    if (!c.sketch || !sketchesOfStep(s, st).includes(c.sketch)) return st;
    const later = (pl: PlanePart) => (pl.onBody === true && pl.body !== undefined ? laterMotion(s.steps, i, (b) => b === pl.body, false, pl.body) : NONE);
    const fwd = later(old), back = inverse(later(c.plane));
    const point = (q: Vec3): Vec3 => applyPoint(back, move(applyPoint(fwd, q)));
    const dir = (q: Vec3): Vec3 => applyDir(back, move(applyDir(fwd, q), true));
    // a turn about an axis drawn in the sketch's plane goes with the sketch
    if (st.type === "revolve" && p.ax !== undefined) {
      const a: Vec3 = [Number(p.ax), Number(p.ay), Number(p.az)], d: Vec3 = [Number(p.dx), Number(p.dy), Number(p.dz)];
      if (Math.abs(dot(sub(applyPoint(fwd, a), c.frame.at), n0)) <= 1e-6 && Math.abs(dot(applyDir(fwd, d), n0)) <= 1e-6) {
        const [b, e] = [point(a), dir(d)];
        p = { ...p, ax: b[0], ay: b[1], az: b[2], dx: e[0], dy: e[1], dz: e[2] };
      }
    }
    // an unlinked extrusion is made of the figures it kept (`dec_sketch_body_link`): those go to the face as they were kept, or the drawing would move and the body not
    const kept = frozenOf(st);
    if (kept) {
      type Kept = { frame?: { origin: Vec3; xDir: Vec3; normal: Vec3 }; on?: { plane: Ref; points?: Vec3[] } & Record<string, unknown> };
      const ops = (kept.ops as Kept[]).map((o) => {
        if (!o.on || !o.frame || (o.on.plane !== c.from && o.on.plane !== oldRef)) return o;
        const { cuts: _c, outline: _o, side: _s, points, ...on } = o.on;
        const { face, faceCuts, faceOutline, faceSide } = c.plane;
        return { ...o, frame: { origin: point(o.frame.origin), xDir: dir(o.frame.xDir), normal: dir(o.frame.normal) }, on: { ...on, name: face, plane: target, ...(faceCuts ? { cuts: faceCuts, ...(faceOutline ? { outline: faceOutline } : {}), ...(faceSide ? { side: faceSide } : {}), points: (points ?? []).map(point) } : {}) } };
      });
      p = { ...p, frozen: JSON.stringify({ ...kept, ops }) };
    }
    return p === st.params ? st : { ...st, params: p };
  });
  return ok({ ...next, steps });
}

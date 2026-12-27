// Pick again for a sketch drawn on a face, and for a gear placed on one (`repick.ts` runs the pick): which rows offer it, the face it stands on now, and the command that puts it on the face picked.
// Nothing moves before Apply. A face that cannot take the figures is refused with the reason, never made to fit.
import type { Ref } from "../shared/ref.ts";
import { drawnRef } from "../shared/ref.ts";
import { add, sub, scale, dot, cross, normalize, type Vec3 } from "../math/vec.ts";
import type { Scene, Step } from "../operation/scene.ts";
import { NONE, applyPoint, applyDir, inverse, laterMotion, motionOf, type Rigid } from "../operation/frames.ts";
import { outlineText } from "./engine.ts";
import { nextId, figuresOf } from "../operation/scene.ts";
import { normalOfPlane, type Part } from "../operation/part.ts";
import { sketchesOfStep, planeOfSketch } from "../operation/ownership.ts";
import { projectionsOf } from "../operation/projection.ts";
import { textsOf, partsOfText } from "../operation/text.ts";
import { canStayThrough, askAll } from "../operation/throughcut.ts";
import { carried, sketchMembers, type Frame, type PlanePart, type ToFace } from "../operation/toface.ts";
import type { Command } from "../operation/commands.ts";
import { TURNED_BACK, GEAR_ADRIFT } from "./engine.ts";
import { astray } from "../operation/pivotgap.ts";
import { facePlaneFields } from "./tools.ts";
import type { Session } from "./session.ts";

/** Whether what is said of a sketch or a gear step is about which face it is on. */
const aboutFace = (words: string | undefined): boolean => !!words && (words.includes("divided this face again: check which piece") /* i18n:ok matched, not shown */ || words.includes("the cut has changed: check which piece") /* i18n:ok matched, not shown */ || words.includes(TURNED_BACK) || words.includes(GEAR_ADRIFT));

const gearOfStep = (sc: Scene, st: Step | undefined): string | null => (st && typeof st.params.gear === "string" && sc.gears?.some((g) => g.id === st.params.gear) ? st.params.gear : null);
/** The gear a target is about: a gear's step, or the row of one that has no step. */
const gearOf = (sc: Scene, target: string): string | null => (target.startsWith("gear:") ? (sc.gears?.some((g) => g.id === target.slice(5)) ? target.slice(5) : null) : gearOfStep(sc, sc.steps.find((x) => x.id === target)));

/** The History row of a gear that has no step (a flat outline) and whose face is lost. */
export const GEAR_ROW = "gear:";
const flatLost = (s: Session, gear: string): boolean => {
  const g = s.history.scene.gears?.find((x) => x.id === gear), pl = g ? s.history.scene.parts[g.plane] : undefined;
  return s.outcome.adrift?.[gear] !== undefined && pl?.kind === "plane" && !!(pl.onBody || pl.face);
};
/** The flat gears whose face is lost: each is a row of the History (they have no step to show it on). */
export const lostGears = (s: Session): string[] => (s.history.scene.gears ?? []).map((g) => g.id).filter((id) => s.outcome.adrift?.[id] !== undefined);

/** What a row's Pick again is about: the sketch (`sk:`) or gear step whose face is lost or in doubt; null when the row has nothing of the kind. */
export function placeTarget(s: Session, row: string): string | null {
  const h = s.history, sc = h.scene, { adrift = {}, doubts = {} } = s.outcome;
  if (h.inserting || h.cursor < h.commands.length) return null;
  const sketch = (k: string): string | null => {
    if (adrift[k] === undefined && !aboutFace(doubts[`sk:${k}`])) return null;
    const plane = planeOfSketch(sc, k), pl = plane ? sc.parts[plane] : undefined;
    return pl?.kind === "plane" && (pl.onBody || pl.face) ? `sk:${k}` : null;
  };
  if (row.startsWith("sk:")) return sketch(row.slice(3));
  if (row.startsWith(GEAR_ROW)) return flatLost(s, row.slice(GEAR_ROW.length)) ? row : null;
  const st = sc.steps.find((x) => x.id === row);
  if (!st || st.suppressed) return null;
  const gear = gearOfStep(sc, st);
  if (gear) { const pl = sc.parts[sc.gears!.find((g) => g.id === gear)!.plane]; return aboutFace(doubts[row]) && pl?.kind === "plane" && (pl.onBody || pl.face) ? row : null; }
  if (!aboutFace(doubts[row])) return null;
  const of = sketchesOfStep(sc, st);
  return of.length === 1 ? sketch(of[0]!) : null;
}

const firstOf = (sc: Scene, target: string): number => sc.steps.findIndex((st) => (target.startsWith("sk:") ? sketchesOfStep(sc, st).includes(target.slice(3)) : st.id === target));

/**
 * The steps before the first one made from the sketch, or before the gear's own: the model it was drawn on. The later moves and turns that carried the sketches on faces are kept (they are stored where those left
 * them): without them the model shown is not the one drawn on, and its faces are in other numbers than the figure.
 */
export function stepsBeforePlace(sc: Scene, target: string): Step[] {
  // (a flat gear's view ends before the first step made from its outline: that body would stand on the face)
  const at = target.startsWith("gear:") ? sc.steps.findIndex((st) => st.parts.some((r) => r.startsWith(`d/${target.slice(5)}.`))) : firstOf(sc, target);
  if (at < 0) return [...sc.steps];
  return [...sc.steps.slice(0, at), ...sc.steps.slice(at).filter((st) => Number(st.params.follow) === 1 && !!motionOf(st)).map(({ suppressed: _off, ...st }) => asMade(st))];
}

/** A turn kept from the middle of the body (`rx`) is made in the view about the very point the model's was (`ux`, when it is the recorded one): the view lacks later steps, and its middle would be another. */
function asMade(st: Step): Step {
  if (st.params.ux === undefined || st.params.rx === undefined || astray(st)) return st; // (astray: the drawing was not carried by that point)
  const { rx: _x, ry: _y, rz: _z, rr: _r, ...params } = st.params;
  return { ...st, params: { ...params, px: st.params.ux, py: st.params.uy!, pz: st.params.uz! } };
}

/** What the moves after the sketch's or gear's first step do to a thing on that body. */
const later = (real: Scene, target: string, body: string | undefined): Rigid => { const at = firstOf(real, target); return at < 0 || body === undefined ? NONE : laterMotion(real.steps, at, (b) => b === body, false, body); };

type BodyFace = Extract<Part, { kind: "plane" }> & { mesh: readonly number[] };

/**
 * A face of the model shown, in the numbers of what is moved onto it. A sketch is stored where the later moves left it, as the face is shown; a gear is stored as it was before them, so the face is taken back.
 * The outline kept is always the one the step finds: before the moves.
 */
function faceIn(real: Scene, view: Scene, target: string, face: BodyFace) {
  const fields = facePlaneFields(view, face);
  const back = inverse(later(real, target, fields.body));
  const moved = (mesh: readonly number[]): number[] => { const out: number[] = []; for (let i = 0; i + 2 < mesh.length; i += 3) out.push(...applyPoint(back, [mesh[i]!, mesh[i + 1]!, mesh[i + 2]!])); return out; };
  const n = face.kernelPlane?.n ?? normalOfPlane(face), d = face.kernelPlane?.d ?? dot(n, face.at);
  const before = back === NONE ? face.mesh : moved(face.mesh);
  const outline = fields.faceOutline && back !== NONE ? outlineText(before as number[], applyDir(back, n)) : fields.faceOutline;
  const { faceOutline: _o, ...rest } = fields;
  const kept = { ...rest, ...(outline ? { faceOutline: outline } : {}) };
  if (target.startsWith("sk:") || back === NONE) return { fields: kept, at: face.at, u: face.u, v: face.v, n, d, mesh: face.mesh };
  const at = applyPoint(back, face.at), n1 = applyDir(back, n);
  return { fields: kept, at, u: applyDir(back, face.u), v: applyDir(back, face.v), n: n1, d: dot(n1, applyPoint(back, scale(n, d))), mesh: before };
}

/** What goes: the plane it is on, the drawn parts, and points of the figure as it lies there. */
function placed(real: Scene, target: string): { sketch?: string; gear?: string; plane: PlanePart; points: Vec3[]; centre: Vec3 } | null {
  const gear = gearOf(real, target);
  const sketch = target.startsWith("sk:") ? target.slice(3) : undefined;
  const planeRef = sketch !== undefined ? planeOfSketch(real, sketch) : gear ? real.gears!.find((g) => g.id === gear)!.plane : null;
  const plane = planeRef ? real.parts[planeRef] : undefined;
  if (!plane || plane.kind !== "plane") return null;
  const members = sketch !== undefined ? sketchMembers(real, sketch, plane.ref) : Object.values(real.parts).filter((p) => p.origin === "drawn" && p.ref.startsWith(`d/${gear}.`));
  const at = (ref: Ref): Vec3[] => { const q = real.parts[ref]; return q?.kind === "corner" ? [q.at] : []; };
  const points = members.flatMap((p): Vec3[] => {
    if (p.kind === "corner") return [p.at];
    if (p.kind !== "circle") return [];
    return at(p.center).flatMap((c) => [plane.u, plane.v].flatMap((d) => [-p.radius, p.radius].map((r) => add(c, scale(d, r)))));
  });
  const centre = gear ? real.gears!.find((g) => g.id === gear)!.at : middle(points);
  if (gear) points.push(centre);
  return { ...(sketch !== undefined ? { sketch } : { gear: gear! }), plane, points, centre };
}

const middle = (pts: readonly Vec3[]): Vec3 => scale(pts.reduce((a, b) => add(a, b), [0, 0, 0] as Vec3), 1 / pts.length);

/** The flat body face the figure lies on now (its name in doubt: the one it has come to), to be confirmed or changed; none when it lies on none, or on several. */
export function faceUnder(view: Scene, real: Scene, target: string): Ref[] {
  const got = placed(real, target);
  if (!got?.points.length) return [];
  const n = normalOfPlane(got.plane), c = got.centre;
  const on = Object.values(view.parts).filter((q) => {
    if (q.kind !== "plane" || q.origin !== "body" || q.curved || q.rounded || !q.stable || !q.mesh) return false;
    const f = faceIn(real, view, target, q as BodyFace);
    return dot(f.n, n) > 1 - 1e-6 && Math.abs(f.d - dot(f.n, c)) < 1e-3 && liesOn(f.mesh, f.n, got.points, c);
  });
  return on.length === 1 ? [on[0]!.ref] : [];
}

/**
 * Whether the figure is on the face, not only touching it: its middle is, or every point of it (a ring round a hole). A figure that only meets an edge of the face would be accepted and cut nothing.
 */
function liesOn(mesh: readonly number[], n: Vec3, pts: readonly Vec3[], centre: Vec3): boolean {
  const u = normalize(cross(Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], n)), v = cross(n, u);
  const flat = (p: Vec3): [number, number] => [dot(u, p), dot(v, p)];
  const side = (p: [number, number], q: [number, number], r: [number, number]): number => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const on = (p3: Vec3): boolean => {
    const p = flat(p3);
    for (let i = 0; i + 8 < mesh.length; i += 9) {
      const [a, b, c] = [0, 3, 6].map((j) => flat([mesh[i + j]!, mesh[i + j + 1]!, mesh[i + j + 2]!])) as [[number, number], [number, number], [number, number]];
      if (Math.abs(side(a, b, c)) < 1e-9) continue;
      const s = [side(a, b, p), side(b, c, p), side(c, a, p)];
      if (s.every((x) => x >= -1e-3) || s.every((x) => x <= 1e-3)) return true;
    }
    return false;
  };
  return on(centre) || pts.every(on);
}

/** The frame turned the least way from facing `n0` to facing `n1`, the middle `c0` of the figure carried straight onto the plane at `d1` along `n1`. */
function turnedFrame(f: Frame, n1: Vec3, d1: number, c0: Vec3): Frame {
  const n0 = cross(f.u, f.v), cos = dot(n0, n1), axis0 = cross(n0, n1), sin = Math.hypot(...axis0);
  const axis = sin > 1e-9 ? scale(axis0, 1 / sin) : normalize(f.u); // (facing the other way: turned over about the plane's first direction)
  const c = cos > 1 - 1e-12 ? 1 : cos, s = sin > 1e-9 ? sin : 0;
  const turn = (p: Vec3): Vec3 => add(add(scale(p, c), scale(cross(axis, p), s)), scale(axis, dot(axis, p) * (1 - c)));
  const c1 = add(c0, scale(n1, d1 - dot(n1, c0)));
  return { at: add(c1, turn(sub(f.at, c0))), u: turn(f.u), v: turn(f.v) };
}

/** Why the sketch or gear cannot be moved at all, whatever the face; null when it can. */
function held(real: Scene, got: NonNullable<ReturnType<typeof placed>>): string | null {
  if (got.gear !== undefined) {
    const g = real.gears!.find((x) => x.id === got.gear)!;
    const tied = g.meshWith || g.follower || g.spec.cam || g.spec.bevel?.with || real.gears!.some((x) => x.meshWith === g.id || x.spec.bevel?.with === g.id) || real.planetaries?.some((p) => [p.sunId, p.ringId, ...p.planetIds].includes(g.id));
    return tied ? "this gear turns with another part, so it cannot be moved to a face by itself" : null;
  }
  const k = got.sketch!, members = sketchMembers(real, k, got.plane.ref), ids = new Set(members.map((p) => p.ref));
  const apart = Object.values(real.parts).some((p) => p.origin === "drawn" && p.sketch === k && p.plane !== got.plane.ref); // (parts of it on another plane would be left behind)
  if (apart) return "this sketch shares its figures with another, so it cannot be moved by itself";
  if (projectionsOf(real).some((r) => r.sketch === k)) return "this sketch holds lines projected from the body: delete them, then pick the face again";
  if (real.patterns?.some((r) => r.parts.some((q) => ids.has(q))) || members.some((p) => "derived" in p && p.derived)) return "this sketch holds a repeat of figures: break the repeat, then pick the face again";
  // (a figure that shares a corner with another sketch, or a step's figure partly drawn elsewhere, would be torn apart)
  const shared = Object.values(real.parts).some((p) => p.origin === "drawn" && !ids.has(p.ref) && (p.kind === "line" ? ids.has(p.a) || ids.has(p.b) : p.kind === "circle" && ids.has(p.center)));
  const written = new Set(textsOf(real).flatMap((t) => partsOfText(real, t.id)));
  const mixed = real.steps.some((st) => sketchesOfStep(real, st).includes(k) && figuresOf(st).some((f) => [...f.outer, ...f.holes.flat()].some((r) => { const p = real.parts[r]; return p?.origin === "drawn" && (p.kind === "line" || p.kind === "circle") && !ids.has(r) && !written.has(r); })));
  return shared || mixed ? "this sketch shares its figures with another, so it cannot be moved by itself" : null;
}

export interface PlaceMove { command: Command; /** where the drawn corners and the gear's middle are to end up */ expect: Map<Ref, Vec3>; sketch?: string; gear?: string }

/** The command that puts the sketch or the gear on the face picked, or why it cannot. */
export function placeCommand(real: Scene, view: Scene, target: string, picked: readonly Ref[]): PlaceMove | string {
  const got = placed(real, target);
  if (!got || !got.points.length) return "there is nothing left to move";
  const face = picked.length === 1 ? view.parts[picked[0]!] : undefined;
  if (face?.kind !== "plane" || face.origin !== "body" || face.curved || face.rounded || !face.mesh) return "select a flat face of the body first";
  if (!face.stable) return "this face cannot be followed by a sketch: choose another face";
  const why = held(real, got);
  if (why) return why;
  const on = faceIn(real, view, target, face as BodyFace), n1 = on.n;
  const frame: Frame = { at: got.plane.at, u: got.plane.u, v: got.plane.v };
  const to = turnedFrame(frame, n1, on.d, got.centre);
  const move = carried(frame, to);
  if (!liesOn(on.mesh, n1, got.points.map((p) => move(p)), move(got.centre))) return "the figures would not lie on this face: choose a face under them";
  const plane: PlanePart = { ref: drawnRef(nextId(real, "p")), kind: "plane", origin: "drawn", plane: null, movable: false, ...to, ...on.fields };
  const toFace: ToFace = { type: "toFace", ...(got.sketch !== undefined ? { sketch: got.sketch } : { gear: got.gear! }), from: got.plane.ref, frame, plane };
  const expect = new Map<Ref, Vec3>();
  if (got.sketch !== undefined) for (const p of sketchMembers(real, got.sketch, got.plane.ref)) if (p.kind === "corner") expect.set(p.ref, move(p.at));
  // (a cut from the sketch asks afresh whether it comes out of the far side, as a push picked again does)
  const through = got.sketch === undefined ? [] : real.steps.flatMap((st): Command[] => (st.params.through !== undefined && canStayThrough(st) && sketchesOfStep(real, st).includes(got.sketch!) ? [{ type: "setStepParams", id: st.id, params: { through: askAll(st.params, st.type as "extrude") } }] : []));
  return { command: through.length ? { type: "batch", commands: [toFace, ...through] } : toFace, expect, ...(got.sketch !== undefined ? { sketch: got.sketch } : { gear: got.gear! }) };
}

/** After the command: why it is not to be kept (the figures did not go where they were put), or null. */
export function placeRefused(after: Session, move: PlaceMove): string | null {
  const sc = after.history.scene;
  const held = [...move.expect].some(([ref, at]) => { const p = sc.parts[ref]; return p?.kind !== "corner" || Math.hypot(...sub(p.at, at)) > 1e-4; });
  // (without a constraint it is not one that holds them: the model put them elsewhere, as it can after a turn whose middle has moved since)
  if (held) return sc.relations.length ? "constraints hold the figures where they are: delete them, then pick the face again" : "this face cannot take the sketch: choose another face";
  if (after.outcome.kernel?.stale) return null;
  if (move.gear !== undefined && after.outcome.adrift?.[move.gear] !== undefined) return "this face cannot take the gear: choose another face";
  return move.sketch !== undefined && after.outcome.adrift?.[move.sketch] !== undefined ? "this face cannot take the sketch: choose another face" : null;
}

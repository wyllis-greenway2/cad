// A screw put into a hole of the Fastener tool (`dec_feature_assembly_aids`; `in_2703` F15: "the bolts may want to be associated in some way with our fastener cutting tool that cuts fastener holes and or puts
// fasteners in them"; `in_2704`). Pure: the scene and what is selected in, the screw, the hole and the command that puts the one in the other out. A screw and a hole are known by what the steps that made them
// keep (`operation/fasteners.ts` `screwOfStep`, `holeOfStep`), followed through the moves and turns made since (where they cannot be followed, that is said and nothing is offered); the screw is placed as an alignment places a body (`align.ts` `poseCommand`): ordinary turn and
// move steps in one batch, nothing kept. It is an offer: nothing is put anywhere until it is asked for.
import { t } from "../shared/i18n.ts";
import type { Ref } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import { sub, add, scale, dot, cross, length, normalize } from "../math/vec.ts";
import { turnBetween, turned, flat } from "../math/turn.ts";
import type { Scene, Step } from "../operation/scene.ts";
import { lookup, isSuppressed } from "../operation/scene.ts";
import type { Command } from "../operation/commands.ts";
import type { Rigid } from "../operation/frames.ts";
import { NONE, compose, applyPoint, applyDir, leftAlone } from "../operation/frames.ts";
import { motionUsed } from "../operation/holehost.ts";
import type { Part } from "../operation/part.ts";
import { roundOf } from "../operation/part.ts";
import { bodyOfPart } from "../operation/roundbody.ts";
import type { ScrewRecord, HoleRecord } from "../operation/fasteners.ts";
import { screwOfStep, holeOfStep, screwFor } from "../operation/fasteners.ts";
import { settings } from "../shared/settings.ts";
import { poseCommand } from "./align.ts";

/** A screw that is selected, where it is now: its body, what it is, its seat (the point of its axis that sits on the hole) and the direction from its shank to its head. */
export interface ScrewNow { body: Ref; record: ScrewRecord; seat: Vec3; dir: Vec3 }
/** A hole of the Fastener tool a selected face is of, where it is now: the face, the step that cut it, what it is, the point of its axis on the face it was cut from and the direction out of the body. */
export interface HoleNow { face: Ref; step: string; record: HoleRecord; at: Vec3; dir: Vec3 }

const stepOfBodyId = (id: string): string => id.replace(/^x_/, "").replace(/\.\d+$/, "");
const bodyIdOf = (scene: Scene, body: Ref | null): string | null => { const b = body ? scene.parts[body] : undefined; return b?.kind === "body" && typeof b.id === "string" ? b.id : null; };

/**
 * What the steps after the one at `index` did to the body named `body`: the moves and turns of the whole model and of that body, one after another, whether or not a sketch was carried with them (the body is
 * moved either way). A sentence in place of the motion when where the body is now cannot be told from the steps: a turn about a point that was not recorded, or a scale (what was made at a size is no longer
 * that size). As a repeat of a feature refuses the same (`operation/featurerepeat.ts` `motionBetween`): it is said, never guessed.
 */
/** Where a body has been moved and turned to since a step: what is shown of that step (a connector's places) is carried there. Nothing moved, or it cannot be told: stays. */
export function movedSince(steps: readonly Step[], step: string, body: string): Rigid {
  const at = steps.findIndex((x) => x.id === step);
  const m = at < 0 ? NONE : since(steps, at, body, "hole");
  return typeof m === "string" ? NONE : m;
}
function since(steps: readonly Step[], index: number, body: string | null, what: "screw" | "hole"): Rigid | string {
  const screw = what === "screw"; // (whole sentences for a screw and for a body with a hole, `dec_languages`)
  let m = NONE;
  for (let i = index + 1; i < steps.length; i++) {
    const st = steps[i]!;
    if (isSuppressed(st) || (st.type !== "move" && st.type !== "rotate" && st.type !== "scale")) continue;
    if (st.parts.length && !st.parts.every((r) => r.startsWith("b/"))) continue; // (a move of what is drawn, not of a body)
    if (st.params.body) {
      if (body === null) return screw ? "a body was moved after it was made, and which body that was cannot be told: add the screw again" : "a body was moved after a fastener hole was cut in it, and which body that was cannot be told: cut the hole again";
      if (String(st.params.body) !== body) continue;
    } else if (body !== null && leftAlone(steps, st, body)) continue; // (a step of the whole model leaves a body made later than itself as it is, `in_3017`, `leftAlone`)
    if (st.type === "scale") return what === "screw" ? "the screw was scaled after it was made, so it is no longer the size it was made as: add a screw of the size you want" : "this body was scaled after a fastener hole was cut in it, so the hole is no longer the size it was cut as: cut the hole again with the Fastener tool";
    const s = motionUsed(st);
    if (!s) return screw ? "the screw was turned after it was made, about a point that was not recorded, so where it stands now cannot be told: take that Rotate step out of the History list, or add the screw again" : "this body was turned after a fastener hole was cut in it, about a point that was not recorded, so where the hole is now cannot be told: take that Rotate step out of the History list, or cut the hole again";
    m = compose(m, s);
  }
  return m;
}

/** The screw a body is, where it stands now; null for any other body (and for a screw made before screws kept what they are); the reason when it is a screw and the steps since do not say where it stands. */
function screwAt(scene: Scene, body: Ref): ScrewNow | { why: string } | null {
  const id = bodyIdOf(scene, body);
  if (!id) return null;
  const at = scene.steps.findIndex((st) => st.id === stepOfBodyId(id));
  const record = at >= 0 ? screwOfStep(scene.steps[at]!) : null;
  if (!record) return null;
  const moved = since(scene.steps, at, id, "screw");
  if (typeof moved === "string") return { why: moved };
  return { body, record, seat: applyPoint(moved, record.seat), dir: normalize(applyDir(moved, record.dir)) };
}
/** The screw a body is, where it stands now; null for any other body, and for a screw that cannot be followed to where it stands (`screwAndHole` says why). */
export function screwOfBody(scene: Scene, body: Ref): ScrewNow | null { const s = screwAt(scene, body); return s && !("why" in s) ? s : null; }

type PlanePart = Extract<Part, { kind: "plane" }>;
/** The axis of a round face of a body (a cylinder's wall, a cone): a point on it and its direction; null for a flat face. */
function axisOfFace(scene: Scene, p: PlanePart): { at: Vec3; dir: Vec3 } | null {
  if (p.origin !== "body") return null;
  if (p.cone) return { at: p.cone.apex, dir: normalize(p.cone.axis) };
  const r = roundOf(lookup(scene), p.ref);
  return r?.normal ? { at: r.center, dir: normalize(r.normal) } : null;
}
/** How far a face reaches along a direction (the least and the most of its points along it): from its triangles, else from what a round wall keeps of its two ends; null when neither is there. */
function spanOf(p: PlanePart, dir: Vec3): [number, number] | null {
  const m = p.mesh;
  if (m && m.length >= 3) { let lo = Infinity, hi = -Infinity; for (let i = 0; i + 2 < m.length; i += 3) { const h = m[i]! * dir[0] + m[i + 1]! * dir[1] + m[i + 2]! * dir[2]; lo = Math.min(lo, h); hi = Math.max(hi, h); } return [lo, hi]; }
  return p.curved && !p.cone ? [p.curved.lo, p.curved.hi] : null; // (a round wall's two ends are kept along its own axis, which is `dir` here)
}

/**
 * The hole of the Fastener tool a face is of, where it is now, or why that cannot be told, or null for any other face. A hole's step does not say which body it cut (a cut is made in whatever it meets), so
 * the face has to show it: it is the inside of something round, not the outside of a post, a boss or a shaft; its axis is the hole's; it lies at or under the hole's mouth, not above it; and the mouth (the
 * point of the axis on the face the hole was cut from) is on the body the face is on. Of several holes on one axis (plates bolted together, each with its own hole) it is the one whose mouth is nearest
 * above the face; of two as near, the one cut last.
 */
function holeAt(scene: Scene, ref: Ref): HoleNow | { why: string } | null {
  const p = scene.parts[ref];
  if (p?.kind !== "plane") return null;
  const axis = axisOfFace(scene, p);
  if (!axis || (p.curved?.convex ?? p.round?.convex) === true) return null; // (the outside of something round is not the inside of a hole)
  const span = spanOf(p, axis.dir);
  if (!span) return null;
  const bodyRef = bodyOfPart(scene, ref), body = bodyIdOf(scene, bodyRef);
  const bodyPart = bodyRef ? scene.parts[bodyRef] : undefined, box = bodyPart?.kind === "body" ? bodyPart.bbox : undefined;
  const { axisTolMm, axisTolSin, mouthTolMm } = settings.assembly;
  let best: { hole: HoleNow; gap: number } | null = null, lost: string | null = null;
  for (let i = scene.steps.length - 1; i >= 0; i--) {
    const st = scene.steps[i]!, record = isSuppressed(st) ? null : holeOfStep(st);
    if (!record || (p.cone && record.kind !== "countersunk")) continue; // (a cone on a hole's axis is the countersink of a countersunk hole, or it is not of the hole)
    const moved = since(scene.steps, i, body, "hole"); // (the moves and turns of the body the face is on, made after the hole was cut)
    if (typeof moved === "string") { lost ??= moved; continue; }
    const [at, dir] = [applyPoint(moved, record.at), normalize(applyDir(moved, record.dir))];
    const off = sub(axis.at, at);
    if (length(cross(dir, axis.dir)) > axisTolSin || length(sub(off, scale(dir, dot(off, dir)))) > axisTolMm) continue;
    if (box && [0, 1, 2].some((k) => at[k]! < box.min[k]! - mouthTolMm || at[k]! > box.max[k]! + mouthTolMm)) continue; // (the mouth is not on this body: the hole was cut in another one)
    const base = dot(at, axis.dir), top = dot(dir, axis.dir) >= 0 ? span[1] - base : base - span[0]; // (how far above the mouth the face reaches, along the way out of the hole)
    if (top > mouthTolMm) continue; // (it stands above the mouth: the bore of another body on the same axis)
    const gap = Math.max(0, -top);
    if (!best || gap < best.gap - mouthTolMm) best = { hole: { face: ref, step: st.id, record, at, dir }, gap };
  }
  return best ? best.hole : lost ? { why: lost } : null;
}
/** The hole of the Fastener tool a round face is the wall of (or the cone of its countersink), where it is now; null for any other face, and for one whose hole cannot be followed to where it is. */
export function holeOfFace(scene: Scene, ref: Ref): HoleNow | null { const h = holeAt(scene, ref); return h && !("why" in h) ? h : null; }

const screwWords = (r: ScrewRecord): string => t(r.family === "countersunk" ? "{0} countersunk socket screw" : "{0} socket head cap screw", r.size);
/** "M4 clearance hole", "M4 counterbored hole": the word hole said once; each a whole text, so each can be translated (`dec_languages`). */
const HOLE_WORDS: Record<HoleRecord["kind"], string> = { clearance: "{0} clearance hole", countersunk: "{0} countersunk hole", counterbore: "{0} counterbored hole", tapped: "{0} hole to tap", nutPocket: "{0} nut pocket hole", drillTap: "{0} drill + tap hole" };
const holeWords = (r: HoleRecord): string => t(HOLE_WORDS[r.kind], r.size);

/** What a selection has of a screw and a hole: both, with the words for them; or why not. `both`: one screw and one hole were found, and the reason is about the two of them (their sizes, their kinds). */
export type ScrewAndHole = { ok: true; screw: ScrewNow; hole: HoleNow; text: string } | { ok: false; why: string; both: boolean };

/**
 * The screw and the hole of a selection: one body that is a screw (itself, or a face or an edge of it) and one face of a fastener hole of another body, of the same size, the screw being the one that hole
 * takes (a countersunk screw in a countersunk hole, a socket head screw in the others).
 */
export function screwAndHole(scene: Scene, selection: readonly Ref[]): ScrewAndHole {
  const ask = "select a screw (made by the Fastener tool or by Add part) and the inside of a hole the Fastener tool cut";
  const screws = new Map<Ref, ScrewNow>(), isScrew = new Set<Ref>();
  let lostScrew: string | null = null, lostHole: string | null = null; // (a screw, or a body with a hole, that the steps since do not say the place of: said, not guessed)
  for (const r of selection) {
    const body = bodyOfPart(scene, r);
    if (!body || isScrew.has(body)) continue;
    const s = screwAt(scene, body);
    if (!s) continue;
    isScrew.add(body);
    if ("why" in s) lostScrew ??= s.why; else screws.set(body, s);
  }
  const holes = new Map<string, HoleNow>();
  for (const r of selection) {
    const body = bodyOfPart(scene, r);
    if (body && isScrew.has(body)) continue;
    const h = holeAt(scene, r);
    if (h && "why" in h) lostHole ??= h.why; else if (h && !holes.has(h.step)) holes.set(h.step, h);
  }
  if (screws.size > 1 || holes.size > 1) return { ok: false, why: screws.size > 1 ? `${ask}: one screw at a time` : `${ask}: one hole at a time`, both: false };
  if (!screws.size && lostScrew) return { ok: false, why: lostScrew, both: holes.size === 1 }; // (with the hole found, the reason is about the two selected: the bottom line says it too)
  if (!holes.size && lostHole && screws.size === 1) return { ok: false, why: lostHole, both: false };
  if (screws.size !== 1 || holes.size !== 1) return { ok: false, why: ask, both: false };
  const [screw, hole] = [[...screws.values()][0]!, [...holes.values()][0]!];
  const text = t("a {0} and a {1}", screwWords(screw.record), holeWords(hole.record));
  if (screw.record.size !== hole.record.size) return { ok: false, why: `the screw is ${screw.record.size} and the hole ${hole.record.size}: they must match`, both: true };
  const takes = screwFor(hole.record.kind);
  if (!takes) return { ok: false, why: "a nut pocket holds a nut: the screw comes in from the other side", both: true };
  if (takes !== screw.record.family) return { ok: false, why: t(takes === "countersunk" ? "a {0} takes a countersunk screw: this one is a {1}" : "a {0} takes a socket head screw: this one is a {1}", holeWords(hole.record), screwWords(screw.record)), both: true };
  if (hole.record.unknownSeat) return { ok: false, why: "this counterbore was cut with typed sizes: cut the hole again with the Fastener tool first", both: true };
  return { ok: true, screw, hole, text };
}

/** Where the screw goes: its axis turned onto the hole's by the shortest way, its seat on the hole's seat (flush with the face, or on the floor of the counterbore). */
function screwInPose(screw: ScrewNow, hole: HoleNow): Rigid {
  const m = turnBetween(screw.dir, hole.dir);
  const target = add(hole.at, scale(hole.dir, -hole.record.seat));
  return { turn: flat(m), shift: sub(target, turned(m, screw.seat)), k: 1 };
}

/** What the move of "Screw in" keeps: its name, and the hole and where its mouth and way out are now, so that the screw goes with them when the hole goes elsewhere (`followHosts`). */
function into(scene: Scene, hole: HoleNow, label: string): Record<string, number | string> {
  const body = bodyIdOf(scene, bodyOfPart(scene, hole.face));
  return { label, into: hole.step, ...(body ? { ibody: body } : {}), ix: hole.at[0], iy: hole.at[1], iz: hole.at[2], idx: hole.dir[0], idy: hole.dir[1], idz: hole.dir[2] };
}

/** The command that puts the selected screw into the selected hole (turn and move steps of the screw's body in one batch, named for what they did), or why not. Nothing is kept: the screw is placed, not held. */
export function screwInCommand(scene: Scene, selection: readonly Ref[], ignoreHard = false): { command: Command; said: string } | { why: string; into?: Ref[] } {
  const both = screwAndHole(scene, selection);
  if (!both.ok) return { why: both.why };
  const made = poseCommand(scene, both.screw.body, screwInPose(both.screw, both.hole), both.screw.seat, into(scene, both.hole, `Screw ${both.screw.record.size} into its hole`), "the screw is in that hole already: nothing moves", ignoreHard);
  return "why" in made ? made : { command: made.command, said: `the screw is in the hole: it is placed, not held (a Concentric constraint between the two holds it there)` };
}

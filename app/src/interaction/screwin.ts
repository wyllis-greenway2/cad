// A screw put into a hole of the Fastener tool (`dec_feature_assembly_aids`; `in_2703` F15: "the bolts may want to be associated in some way with our fastener cutting tool that cuts fastener holes and or puts
// fasteners in them"; `in_2704`). Pure: the scene and what is selected in, the screw, the hole and the command that puts the one in the other out. A screw and a hole are known by what the steps that made them
// keep (`operation/fasteners.ts` `screwOfStep`, `holeOfStep`), followed through the moves and turns made since; the screw is placed as an alignment places a body (`align.ts` `poseCommand`): ordinary turn and
// move steps in one batch, nothing kept. It is an offer: nothing is put anywhere until it is asked for.
import type { Ref } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import { sub, add, scale, dot, cross, length, normalize } from "../math/vec.ts";
import { turnBetween, turned, flat } from "../math/turn.ts";
import type { Scene } from "../operation/scene.ts";
import { lookup } from "../operation/scene.ts";
import type { Command } from "../operation/commands.ts";
import type { Rigid } from "../operation/frames.ts";
import { laterMotion, applyPoint, applyDir } from "../operation/frames.ts";
import { roundOf } from "../operation/part.ts";
import { bodyOfPart } from "../operation/roundbody.ts";
import type { ScrewRecord, HoleRecord } from "../operation/fasteners.ts";
import { screwOfStep, holeOfStep, screwFor, FASTENER_FAMILIES, RECEIVER_KINDS } from "../operation/fasteners.ts";
import { settings } from "../shared/settings.ts";
import { poseCommand } from "./align.ts";

/** A screw that is selected, where it is now: its body, what it is, its seat (the point of its axis that sits on the hole) and the direction from its shank to its head. */
export interface ScrewNow { body: Ref; record: ScrewRecord; seat: Vec3; dir: Vec3 }
/** A hole of the Fastener tool a selected face is of, where it is now: the face, the step that cut it, what it is, the point of its axis on the face it was cut from and the direction out of the body. */
export interface HoleNow { face: Ref; step: string; record: HoleRecord; at: Vec3; dir: Vec3 }

const stepOfBodyId = (id: string): string => id.replace(/^x_/, "").replace(/\.\d+$/, "");
const bodyIdOf = (scene: Scene, body: Ref | null): string | null => { const b = body ? scene.parts[body] : undefined; return b?.kind === "body" && typeof b.id === "string" ? b.id : null; };

/** The screw a body is, where it stands now; null for any other body (and for a screw made before screws kept what they are). */
export function screwOfBody(scene: Scene, body: Ref): ScrewNow | null {
  const id = bodyIdOf(scene, body);
  if (!id) return null;
  const at = scene.steps.findIndex((st) => st.id === stepOfBodyId(id));
  const record = at >= 0 ? screwOfStep(scene.steps[at]!) : null;
  if (!record) return null;
  const since = laterMotion(scene.steps, at, (b) => b === id);
  return { body, record, seat: applyPoint(since, record.seat), dir: normalize(applyDir(since, record.dir)) };
}

/** The axis of a round face of a body (a cylinder's wall, a cone): a point on it and its direction; null for a flat face. */
function axisOfFace(scene: Scene, ref: Ref): { at: Vec3; dir: Vec3 } | null {
  const p = scene.parts[ref];
  if (p?.kind !== "plane" || p.origin !== "body") return null;
  if (p.cone) return { at: p.cone.apex, dir: normalize(p.cone.axis) };
  const r = roundOf(lookup(scene), ref);
  return r?.normal ? { at: r.center, dir: normalize(r.normal) } : null;
}

/** The hole of the Fastener tool a round face is the wall of (or the cone of its countersink), where it is now: the last hole cut whose axis the face's own axis runs along. Null for any other face. */
export function holeOfFace(scene: Scene, ref: Ref): HoleNow | null {
  const axis = axisOfFace(scene, ref);
  if (!axis) return null;
  const body = bodyIdOf(scene, bodyOfPart(scene, ref));
  const { axisTolMm, axisTolSin } = settings.assembly;
  for (let i = scene.steps.length - 1; i >= 0; i--) {
    const st = scene.steps[i]!, record = holeOfStep(st);
    if (!record || st.suppressed) continue;
    const since = laterMotion(scene.steps, i, (b) => b === body, false); // (the moves and turns of the body the face is on, made after the hole was cut)
    const [at, dir] = [applyPoint(since, record.at), normalize(applyDir(since, record.dir))];
    const off = sub(axis.at, at);
    if (length(cross(dir, axis.dir)) <= axisTolSin && length(sub(off, scale(dir, dot(off, dir)))) <= axisTolMm) return { face: ref, step: st.id, record, at, dir };
  }
  return null;
}

const screwWords = (r: ScrewRecord): string => `${r.size} ${(FASTENER_FAMILIES.find((f) => f.id === r.family)?.label ?? "screw").toLowerCase()}`;
/** "M4 clearance hole", "M4 counterbored hole": the short name of the kind, the word hole said once. */
const holeWords = (r: HoleRecord): string => { const kind = (RECEIVER_KINDS.find((k) => k.id === r.kind)?.short ?? "").toLowerCase(); return `${r.size} ${/hole/.test(kind) ? kind : `${kind} hole`.trim()}`; };

/** What a selection has of a screw and a hole: both, with the words for them; or why not. `both`: one screw and one hole were found, and the reason is about the two of them (their sizes, their kinds). */
export type ScrewAndHole = { ok: true; screw: ScrewNow; hole: HoleNow; text: string } | { ok: false; why: string; both: boolean };

/**
 * The screw and the hole of a selection: one body that is a screw (itself, or a face or an edge of it) and one face of a fastener hole of another body, of the same size, the screw being the one that hole
 * takes (a countersunk screw in a countersunk hole, a socket head screw in the others).
 */
export function screwAndHole(scene: Scene, selection: readonly Ref[]): ScrewAndHole {
  const ask = "select a screw (made by the Fastener tool or by Add part) and the inside of a hole the Fastener tool cut";
  const screws = new Map<Ref, ScrewNow>();
  for (const r of selection) { const body = bodyOfPart(scene, r); const s = body && !screws.has(body) ? screwOfBody(scene, body) : null; if (s) screws.set(s.body, s); }
  const holes = new Map<string, HoleNow>();
  for (const r of selection) { const body = bodyOfPart(scene, r); if (body && screws.has(body)) continue; const h = holeOfFace(scene, r); if (h && !holes.has(h.step)) holes.set(h.step, h); }
  if (screws.size !== 1 || holes.size !== 1) return { ok: false, why: screws.size > 1 ? `${ask}: one screw at a time` : holes.size > 1 ? `${ask}: one hole at a time` : ask, both: false };
  const [screw, hole] = [[...screws.values()][0]!, [...holes.values()][0]!];
  const text = `a ${screwWords(screw.record)} and a ${holeWords(hole.record)}`;
  if (screw.record.size !== hole.record.size) return { ok: false, why: `the screw is ${screw.record.size} and the hole is ${hole.record.size}: a screw goes into a hole of its own size`, both: true };
  const takes = screwFor(hole.record.kind);
  if (!takes) return { ok: false, why: "a nut pocket holds a nut: its screw comes in from the other side of the body", both: true };
  if (takes !== screw.record.family) return { ok: false, why: `a ${holeWords(hole.record)} takes a ${takes === "countersunk" ? "countersunk" : "socket head"} screw: this one is a ${screwWords(screw.record)}`, both: true };
  if (hole.record.unknownSeat) return { ok: false, why: "this counterbore was cut with typed sizes before the app kept how deep it is: cut the hole again with the Fastener tool, then put the screw in", both: true };
  return { ok: true, screw, hole, text };
}

/** Where the screw goes: its axis turned onto the hole's by the shortest way, its seat on the hole's seat (flush with the face, or on the floor of the counterbore). */
export function screwInPose(screw: ScrewNow, hole: HoleNow): Rigid {
  const m = turnBetween(screw.dir, hole.dir);
  const target = add(hole.at, scale(hole.dir, -hole.record.seat));
  return { turn: flat(m), shift: sub(target, turned(m, screw.seat)), k: 1 };
}

/** The command that puts the selected screw into the selected hole (turn and move steps of the screw's body in one batch, named for what they did), or why not. Nothing is kept: the screw is placed, not held. */
export function screwInCommand(scene: Scene, selection: readonly Ref[], ignoreHard = false): { command: Command; said: string } | { why: string; into?: Ref[] } {
  const both = screwAndHole(scene, selection);
  if (!both.ok) return { why: both.why };
  const made = poseCommand(scene, both.screw.body, screwInPose(both.screw, both.hole), both.screw.seat, { label: `Screw ${both.screw.record.size} into its hole` }, "the screw is in that hole already: nothing moves", ignoreHard);
  return "why" in made ? made : { command: made.command, said: `the screw is in the hole: it is placed, not held (a Concentric constraint between the two holds it there)` };
}

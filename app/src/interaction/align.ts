// An alignment applied (`dec_body_alignment` section 4, stage 1 "move", `in_2662`): a row of the one table (`operation/aligntable.ts`) made true by moving and turning the first body, as ordinary turn and
// move steps in one batch (one history entry), so it undoes, saves and replays (`dec_modifications_are_steps`). It is built as a mate is (`mate.ts` `mateCommand`: turns about X, Y and Z about a point of the
// mover's own part, then one move, the body's sketches carried, hard bodies not gone into) but NOTHING is kept: no relation is made here; the lock is the mate, asked for on its own (`dec_hints_place_only`).
// Each step keeps the row's number (`align`), by which the history names it ("Align: touching").
import type { Ref } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import { sub, length } from "../math/vec.ts";
import { eulerXYZ, rowsOf } from "../math/turn.ts";
import type { Scene } from "../operation/scene.ts";
import { nextId } from "../operation/scene.ts";
import type { Command } from "../operation/commands.ts";
import type { Rigid } from "../operation/frames.ts";
import { applyPoint } from "../operation/frames.ts";
import { canonBody, bodyPart } from "../operation/mates.ts";
import type { AlignPart } from "../operation/alignparts.ts";
import { alignPartOf, bodyBox } from "../operation/alignparts.ts";
import type { AlignRow } from "../operation/aligntable.ts";
import { ALIGN_ROWS, rowsFor, bodyRows, rowName } from "../operation/aligntable.ts";
import { carrySketches } from "./operations.ts";
import { hardCollision, hardNames } from "./hard.ts";

const r6 = (v: Vec3): Vec3 => [Math.round(v[0] * 1e6) / 1e6, Math.round(v[1] * 1e6) / 1e6, Math.round(v[2] * 1e6) / 1e6];
const KIND_WORDS = { point: "a corner", line: "a straight edge or a round face", plane: "a flat face" } as const;
const intoWords = (scene: Scene, into: readonly Ref[]): string => `this would put the body into ${hardNames(scene, into)}: hard bodies do not go into each other${(scene.clearance ?? 0) > 0 ? ` (or nearer than the clearance, ${scene.clearance} mm)` : ""}`;
/** A name for the steps of one alignment that no step has yet (the steps of a mate are named from its id in the same way, so the id alone does not show that it is taken). */
function freeStepId(scene: Scene): string {
  let id = nextId(scene, "s");
  while (scene.steps.some((st) => st.id.startsWith(id))) id = `${id}_`;
  return id;
}

/** The two parts, the row and the motion of an alignment, or why it cannot be. */
function resolve(scene: Scene, rowId: string, mover: Ref, target: Ref, gap: number | null): { a: AlignPart & { body: Ref }; b: AlignPart; row: AlignRow; rigid: Rigid } | { why: string } {
  const [a, b] = [alignPartOf(scene, mover), alignPartOf(scene, target)];
  if (!a || !b) return { why: "choose a corner, a straight edge, a round face or a flat face of a body, then one of another body (or a plane, an axis or the origin of the world)" };
  const body = a.body;
  if (!body) return { why: "the world does not move: choose the part of the body that moves first" };
  if (body === b.body) return { why: "the two are of one body: choose a part of each of two bodies" };
  const row = ALIGN_ROWS.find((r) => r.id === rowId);
  if (!row) return { why: "that is no alignment" };
  const fit = rowsFor(a, b);
  if (!fit.includes(row)) return { why: `"${rowName(row).label}" is for ${KIND_WORDS[row.kinds[0]]} moved to ${KIND_WORDS[row.kinds[1]]}${row.fits ? " (both with two ends)" : ""}${fit.length ? `; these two can be: ${[...new Set(fit.map((r) => rowName(r, a, b).label))].join(", ")}` : ""}` };
  return { a: { ...a, body }, b, row, rigid: row.motion(a, b, row.hasGap ? gap : null) };
}

/**
 * Where an alignment would put the mover's body (for its ghost, before it is made), or null when it cannot be. Not exported until the bubbles show the ghost (stage B of the build): nothing outside this
 * file uses it yet.
 */
function alignPose(scene: Scene, rowId: string, mover: Ref, target: Ref, gap?: number): Rigid | null {
  const r = resolve(scene, rowId, mover, target, gap ?? null);
  return "why" in r ? null : r.rigid;
}

/**
 * The command that makes a row of the table true between two parts by moving the first one's body (turns about a point of that part, then a move; the body's sketches carried; one batch), or why not.
 * `gap`: the number of a row that takes one (the gap of faces that touch, the distance of parallel ones); none: touching, or only turned. Nothing is recorded: the body is placed, not held.
 */
export function alignCommand(scene: Scene, rowId: string, mover: Ref, target: Ref, gap?: number, ignoreHard = false): { command: Command } | { why: string; into?: Ref[] } {
  const r = resolve(scene, rowId, mover, target, gap ?? null);
  if ("why" in r) return r;
  const { a, b, row, rigid } = r;
  const part = bodyPart(scene, a.body);
  if (!part?.id) return { why: "this body cannot be moved by itself" };
  const [canon, bodyId] = [canonBody(scene, a.body), part.id];
  const pivot = a.at; // (a point of the mover's own part: it stays where it is under the turn, and only then moves)
  const turns = eulerXYZ(rowsOf(rigid.turn));
  const translate = r6(sub(applyPoint(rigid, pivot), pivot));
  const { label, align } = rowName(row, a, b);
  if (!turns.length && length(translate) < 1e-9) return { why: `that is so already (${label}): nothing moves` };
  if (!ignoreHard && scene.hard?.length) { // an alignment that would put a hard body into another is not made, as a mate is not (`in_477`)
    const into = hardCollision(scene, [canon], () => rigid);
    if (into.length) return { why: intoWords(scene, into), into };
  }
  const id = freeStepId(scene);
  const steps: Command[] = turns.map((t, k): Command => ({ type: "addStep", step: { id: `${id}${"xyz"[t.axis]}${k}`, type: "rotate", parts: [canon], params: { axis: t.axis, value: t.angle, px: pivot[0], py: pivot[1], pz: pivot[2], follow: 1, body: bodyId, align } } }));
  if (length(translate) > 1e-9) steps.push({ type: "addStep", step: { id: `${id}m`, type: "move", parts: [canon], params: { axis: 0, value: 0, vx: translate[0], vy: translate[1], vz: translate[2], follow: 1, body: bodyId, align } } });
  return { command: { type: "batch", commands: [...steps, ...carrySketches(scene, turns, translate, pivot, 1, bodyId)] } };
}

/**
 * The same for a row between whole bodies, no part chosen (their boxes along the world's axes): a move of each body the row moves, in one batch. In the order selected: all but the last move to the last
 * (with two, the first, `in_229`); for equal gaps the outer two stay; down to the ground moves each.
 */
export function alignBodiesCommand(scene: Scene, rowId: string, bodies: readonly Ref[], ignoreHard = false): { command: Command } | { why: string; into?: Ref[] } {
  const row = bodyRows(Infinity).find((r) => r.id === rowId);
  if (!row) return { why: "select a part of the body that moves, then (with Shift) a part of what it goes to" };
  if (bodies.length < row.least) return { why: `"${row.label}" needs ${row.least === 1 ? "a body" : row.least === 2 ? "two bodies" : "three bodies or more"} selected` };
  const parts = bodies.map((ref) => bodyPart(scene, ref));
  const boxes = bodies.map((ref) => bodyBox(scene, ref));
  if (parts.some((p) => !p?.id) || boxes.some((box) => !box)) return { why: "a body here has no size yet: try again in a moment" };
  const shifts = row.shifts(boxes.map((box) => box!)).map(r6);
  if (shifts.every((v) => length(v) < 1e-9)) return { why: `that is so already (${row.label}): nothing moves` };
  const canon = bodies.map((ref) => canonBody(scene, ref));
  if (!ignoreHard && scene.hard?.length) { // (the bodies that move go together; what stays is what they may run into)
    const moving = canon.filter((_, i) => length(shifts[i]!) >= 1e-9);
    const into = hardCollision(scene, moving, (ref) => ({ turn: [1, 0, 0, 0, 1, 0, 0, 0, 1], shift: shifts[canon.indexOf(ref)] ?? [0, 0, 0], k: 1 }));
    if (into.length) return { why: intoWords(scene, into), into };
  }
  const id = freeStepId(scene);
  const { align } = rowName(row);
  const commands: Command[] = [];
  shifts.forEach((v, i) => {
    if (length(v) < 1e-9) return;
    commands.push({ type: "addStep", step: { id: `${id}b${i}m`, type: "move", parts: [canon[i]!], params: { axis: 0, value: 0, vx: v[0], vy: v[1], vz: v[2], follow: 1, body: parts[i]!.id!, align } } }); // (named as the steps that put several bodies at their poses are, `mate.ts` `poseCommands`)
    commands.push(...carrySketches(scene, [], v, [0, 0, 0], 1, parts[i]!.id));
  });
  return { command: { type: "batch", commands } };
}

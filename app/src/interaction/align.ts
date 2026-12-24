// An alignment applied (`dec_body_alignment` section 4, stage 1 "move", `in_2662`): a row of the one table (`operation/aligntable.ts`) made true by moving and turning the first body, as ordinary turn and
// move steps in one batch (one history entry), so it undoes, saves and replays (`dec_modifications_are_steps`). It is built as a mate is (`mate.ts` `mateCommand`: turns about X, Y and Z about a point of the
// mover's own part, then one move, the body's sketches carried, hard bodies not gone into) but NOTHING is kept: no relation is made here; the lock is the mate, asked for on its own (`dec_hints_place_only`).
// Each step keeps the row's number (`align`), by which the history names it ("Align: touching").
import type { Ref } from "../shared/ref.ts";
import { drawnRef } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import { sub, add, scale, dot, cross, length, normalize } from "../math/vec.ts";
import { eulerXYZ, rowsOf, across, square, without } from "../math/turn.ts";
import type { Scene } from "../operation/scene.ts";
import { nextId } from "../operation/scene.ts";
import type { Command } from "../operation/commands.ts";
import type { Rigid } from "../operation/frames.ts";
import { applyPoint, applyDir, compose, inverse, laterMotion } from "../operation/frames.ts";
import { canonBody, bodyPart, mateStatus } from "../operation/mates.ts";
import { bodyOfPart } from "../operation/roundbody.ts";
import type { AlignPart } from "../operation/alignparts.ts";
import { alignPartOf, bodyBox, findPart, sharersOf } from "../operation/alignparts.ts";
import type { AlignRow } from "../operation/aligntable.ts";
import { ALIGN_ROWS, rowsFor, bodyRows, rowName, mateOf } from "../operation/aligntable.ts";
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
function resolve(scene: Scene, rowId: string, mover: Ref, target: Ref, gap: number | null, plain = false, held: readonly Aligned[] = []): { a: AlignPart & { body: Ref }; b: AlignPart; row: AlignRow; rigid: Rigid } | { why: string } {
  const [a, b] = [alignPartOf(scene, mover), alignPartOf(scene, target)];
  if (!a || !b) return { why: "pick a corner, edge or face, then its target on another body, plane or axis" };
  const body = a.body;
  if (!body) return { why: "the world does not move: choose the part of the body that moves first" };
  if (body === b.body) return { why: "the two are of one body: choose a part of each of two bodies" };
  const row = ALIGN_ROWS.find((r) => r.id === rowId);
  if (!row) return { why: "that is no alignment" };
  const fit = rowsFor(a, b);
  if (!fit.includes(row)) return { why: `"${rowName(row).label}" is for ${KIND_WORDS[row.kinds[0]]} moved to ${KIND_WORDS[row.kinds[1]]}${row.fits ? " (both with two ends)" : ""}${fit.length ? `; these two can be: ${[...new Set(fit.map((r) => rowName(r, a, b).label))].join(", ")}` : ""}` };
  const rigid = row.motion(a, b, row.hasGap ? gap : null);
  // *Touching* asked for over two parts (a bubble, the Align tool) also brings the face over the face it goes to, its middle over the other's, so that the two meet: the table's row is the planes meeting only, which
  // left two cubes with their faces in one plane and 15 mm apart along it (`in_2691`, question 20 a, `dec_body_alignment`; `in_2689`, `print-align-touching-leaves-diagonal`, `multi-touching-flips-twists-and-floats`).
  // Only here: a drag's helper and the lock (the flush mate) read the table's row, so a body that touches still slides in that plane. Not onto a plane of the world, which has no middle to come over, and not for
  // the gap typed afterwards (`plain`), which only sets how far apart the two faces are and leaves the body where it was slid to.
  let over: Vec3 = row.id === "touching" && b.body && !plain ? scale(across(sub(applyPoint(rigid, a.at), b.at), b.kind === "plane" ? b.normal : [0, 0, 1]), -1) : [0, 0, 0];
  if (length(over) > 1e-9) {
    // (only along what the other alignments held for this body leave free, section 4 rule 1: "the body only slides in that plane, by a drag or by the next bubble". A box set touching the floor and then a wall was
    // slid up the wall to its middle, off the floor, and the floor's alignment was forgotten without a word. And not at all for a body a standing mate holds: the mate is not to be moved across. Review of `in_2689`.)
    const canon = canonBody(scene, body);
    const room = heldRoom(scene, held.filter((e) => !(e.row === row.id && e.a.ref === a.ref && e.b.ref === b.ref)), [body]);
    if (mateStatus(scene).some((m) => m.standing && m.state !== "lost" && (m.mover?.body === canon || m.other?.body === canon))) over = [0, 0, 0];
    else if (room) {
      const n = b.kind === "plane" ? normalize(b.normal) : ([0, 0, 1] as Vec3);
      const p = room.reduce<Vec3>((sum, x) => add(sum, scale(x, dot(n, x))), [0, 0, 0]), size = length(p);
      const left = size > 1e-6 ? without(room, scale(p, 1 / size)) : room; // (and still in the plane of the face it goes to)
      const o = over;
      over = left.reduce<Vec3>((sum, x) => add(sum, scale(x, dot(o, x))), [0, 0, 0]);
    }
  }
  return { a: { ...a, body }, b, row, rigid: length(over) > 1e-9 ? { ...rigid, shift: add(rigid.shift, over) } : rigid };
}

/**
 * The two parts of a selection that an alignment is between, the one of the body that moves first: the first selected (`in_229`), but a part of the world is always what is moved to. The two halves of one rim
 * count as one part. Null when the selection is not two parts.
 */
export function alignPair(scene: Scene, selection: readonly Ref[]): [Ref, Ref] | null {
  const sel = selection.filter((r, i) => { const p = scene.parts[r]; return !(p?.kind === "line" && p.twin && selection.indexOf(p.twin) >= 0 && selection.indexOf(p.twin) < i); });
  if (sel.length !== 2) return null;
  return scene.parts[sel[0]!]?.origin === "world" && scene.parts[sel[1]!]?.origin !== "world" ? [sel[1]!, sel[0]!] : [sel[0]!, sel[1]!];
}

/** Where an alignment would put the mover's body (for its ghost, before it is made), or null when it cannot be. */
export function alignPose(scene: Scene, rowId: string, mover: Ref, target: Ref, gap?: number, held: readonly Aligned[] = []): Rigid | null {
  const r = resolve(scene, rowId, mover, target, gap ?? null, false, held);
  return "why" in r ? null : r.rigid;
}

/**
 * The command that makes a row of the table true between two parts by moving the first one's body (turns about a point of that part, then a move; the body's sketches carried; one batch), or why not.
 * `gap`: the number of a row that takes one (the gap of faces that touch, the distance of parallel ones); none: touching, or only turned. Nothing is recorded: the body is placed, not held.
 */
export function alignCommand(scene: Scene, rowId: string, mover: Ref, target: Ref, gap?: number, ignoreHard = false, plain = false, /** the alignments held (`Aligned`): *Touching* slides the body over the face only along what they leave free */ held: readonly Aligned[] = []): { command: Command } | { why: string; into?: Ref[] } {
  const r = resolve(scene, rowId, mover, target, gap ?? null, plain, held);
  if ("why" in r) return r;
  const { a, b, row, rigid } = r;
  const part = bodyPart(scene, a.body);
  if (!part?.id) return { why: "this body cannot be moved by itself" };
  const { label, align } = rowName(row, a, b);
  // (the pivot is a point of the mover's own part: it stays where it is under the turn, and only then moves)
  return poseCommand(scene, a.body, rigid, a.at, { align }, `that is so already (${label}): nothing moves`, ignoreHard);
}

/**
 * A whole body put where a motion takes it, as an alignment puts it: turns about X, Y and Z about `pivot` (a point of the body), then one move, the body's sketches carried, in one batch; hard bodies are not
 * gone into. `tag` is what each step keeps to be named by in the history (an alignment's row number, or a name of its own); `already` is what is said when the motion moves nothing. An alignment is made by it,
 * and a screw put into its hole (`screwin.ts`, `dec_feature_assembly_aids`).
 */
export function poseCommand(scene: Scene, body: Ref, rigid: Rigid, pivot: Vec3, tag: Record<string, number | string>, already: string, ignoreHard = false): { command: Command } | { why: string; into?: Ref[] } {
  const part = bodyPart(scene, body);
  if (!part?.id) return { why: "this body cannot be moved by itself" };
  const [canon, bodyId] = [canonBody(scene, body), part.id];
  const turns = eulerXYZ(rowsOf(rigid.turn));
  const translate = r6(sub(applyPoint(rigid, pivot), pivot));
  if (!turns.length && length(translate) < 1e-9) return { why: already };
  if (!ignoreHard && scene.hard?.length) { // an alignment that would put a hard body into another is not made, as a mate is not (`in_477`)
    const into = hardCollision(scene, [canon], () => rigid);
    if (into.length) return { why: intoWords(scene, into), into };
  }
  const id = freeStepId(scene);
  const steps: Command[] = turns.map((t, k): Command => ({ type: "addStep", step: { id: `${id}${"xyz"[t.axis]}${k}`, type: "rotate", parts: [canon], params: { axis: t.axis, value: t.angle, px: pivot[0], py: pivot[1], pz: pivot[2], follow: 1, body: bodyId, ...tag } } }));
  if (length(translate) > 1e-9 || "into" in tag) steps.push({ type: "addStep", step: { id: `${id}m`, type: "move", parts: [canon], params: { axis: 0, value: 0, vx: translate[0], vy: translate[1], vz: translate[2], follow: 1, body: bodyId, ...tag } } });
  return { command: { type: "batch", commands: [...steps, ...carrySketches(scene, turns, translate, pivot, 1, bodyId)] } };
}

/**
 * The same for a row between whole bodies, no part chosen (their boxes along the world's axes): a move of each body the row moves, in one batch. In the order selected: all but the last move to the last
 * (with two, the first, `in_229`); for equal gaps the outer two stay; down to the ground moves each.
 */
export function alignBodiesCommand(scene: Scene, rowId: string, bodies: readonly Ref[], ignoreHard = false): { command: Command } | { why: string; into?: Ref[] } {
  const row = bodyRows(Infinity).find((r) => r.id === rowId);
  if (!row) return { why: "select a part of the moving body, then Shift-select a part of what it goes to" };
  if (bodies.length < row.least) return { why: row.least === 1 ? `"${row.label}" needs a body selected` : row.least === 2 ? `"${row.label}" needs two bodies selected` : `"${row.label}" needs three bodies or more selected` };
  const parts = bodies.map((ref) => bodyPart(scene, ref));
  const boxes = bodies.map((ref) => bodyBox(scene, ref));
  if (parts.some((p) => !p?.id) || boxes.some((box) => !box)) return { why: "a body here has no size yet: try again in a moment" };
  const shifts = row.shifts(boxes.map((box) => box!)).map(r6);
  if (shifts.every((v) => length(v) < 1e-9)) return { why: `that is so already (${row.label}): nothing moves` };
  const canon = bodies.map((ref) => canonBody(scene, ref));
  if (!ignoreHard && scene.hard?.length) { // (the bodies that move go together; what stays is what they may run into)
    const moving = canon.filter((_, i) => length(shifts[i]!) >= 1e-9);
    const by = (shift: Vec3): Rigid => ({ turn: [1, 0, 0, 0, 1, 0, 0, 0, 1], shift, k: 1 });
    const stopped = hardCollision(scene, moving, (ref) => by(shifts[canon.indexOf(ref)] ?? [0, 0, 0]));
    // (the bodies that move are not all moved by the same: each is tried against each other one too, or two that are level along X after it could stand in each other, `in_477`. Seen from one of two bodies
    // the other moves by the difference of their moves; only that other one is read from the answer, what stays having been tried above)
    const each = canon.map((_, i) => i).filter((i) => length(shifts[i]!) >= 1e-9);
    const among = each.flatMap((i) => each.filter((j) => j > i && length(sub(shifts[i]!, shifts[j]!)) >= 1e-9 && hardCollision(scene, [canon[i]!], () => by(sub(shifts[i]!, shifts[j]!))).includes(canon[j]!)).flatMap((j) => [canon[i]!, canon[j]!]));
    const into = [...new Set([...stopped, ...among])];
    if (into.length) return { why: intoWords(scene, into), into };
  }
  const id = freeStepId(scene);
  const { align } = rowName(row);
  // Each body that moves has its own sketches to carry (what is drawn on its faces). The reducer of a batch carries only for the body of the FIRST move step in it (`operation/commands.ts`, "batch": a sketch on a
  // face goes with the moves of the body whose face it is), so with several bodies moving, the step of one that carries a sketch and that carrying are a batch of their own inside the one change (still one
  // history entry, one undo): each is then read with its own body. The planes the carryings make are numbered across the bodies (`carrySketches` names them from the scene alone, the same for each body).
  const base = nextId(scene, "p");
  const moves = shifts.flatMap((v, i): { step: Command; carry: Command[] }[] => (length(v) < 1e-9 ? [] : [{
    step: { type: "addStep", step: { id: `${id}b${i}m`, type: "move", parts: [canon[i]!], params: { axis: 0, value: 0, vx: v[0], vy: v[1], vz: v[2], follow: 1, body: parts[i]!.id!, align } } }, // (named as the steps that put several bodies at their poses are, `mate.ts` `poseCommands`)
    carry: carrySketches(scene, [], v, [0, 0, 0], 1, parts[i]!.id).map((c, k): Command => (c.type === "transformFigure" ? { ...c, newPlane: drawnRef(`${base}.b${i}k${k}`) } : c)),
  }]));
  const commands = moves.flatMap((m): Command[] => (moves.length > 1 && m.carry.length ? [{ type: "batch", commands: [m.step, ...m.carry] }] : [m.step, ...m.carry])); // (one body moving: as it was, flat)
  return { command: { type: "batch", commands } };
}

/**
 * The moves a row between whole bodies would make, one for each body in the order given (nothing for one that stays), or null when the row is not for that many bodies or one has no size yet. Read by the
 * tool's bubbles (a row that would move nothing is not offered) and by the ghost of the one pointed at; `alignBodiesCommand` makes the same moves.
 */
export function alignBodiesShifts(scene: Scene, rowId: string, bodies: readonly Ref[]): Vec3[] | null {
  const row = bodyRows(bodies.length).find((r) => r.id === rowId);
  const boxes = bodies.map((ref) => bodyBox(scene, ref));
  return !row || boxes.some((box) => !box) ? null : row.shifts(boxes.map((box) => box!)).map(r6);
}
const bodyGhosts = new WeakMap<Scene, Map<string, { tris: number[]; to: Ref[] }>>();
/**
 * The ghost of a row between whole bodies whose bubble is pointed at (`dec_body_alignment` section 4: "the pointer over a bubble shows a ghost of the body where it would go"): the triangles of every body it
 * would move, where it would put them, and `to`: the bodies they are moved to, which stay (amber, rule 5; none for a row of one body, which is moved to the ground and to no body). A move is exact: no guess is
 * in it and the kernel is not asked (`dec_drag_preview_without_kernel`). Kept for the scene, the row and the bodies, so the same list is given while the pointer stays.
 */
export function alignBodiesGhost(scene: Scene, rowId: string, bodies: readonly Ref[]): { tris: number[]; to: Ref[] } | null {
  const kept = bodyGhosts.get(scene) ?? new Map<string, { tris: number[]; to: Ref[] }>();
  bodyGhosts.set(scene, kept);
  const key = `${rowId}|${bodies.join(",")}`;
  const had = kept.get(key);
  if (had) return had;
  const shifts = alignBodiesShifts(scene, rowId, bodies);
  if (!shifts) return null;
  const moves = (i: number): boolean => length(shifts[i]!) >= 1e-9;
  const out = { tris: bodies.flatMap((ref, i) => (moves(i) ? bodyTrisAt(scene, ref, { turn: [1, 0, 0, 0, 1, 0, 0, 0, 1], shift: shifts[i]!, k: 1 }) : [])), to: (bodyRows(bodies.length).find((r) => r.id === rowId)?.least ?? 1) < 2 ? [] : bodies.filter((_, i) => !moves(i)) };
  if (kept.size > 8) kept.clear();
  kept.set(key, out);
  return out;
}

// ---------- the two stages of one bubble (`dec_body_alignment` section 4, `in_2662`): an alignment that was applied is remembered while its body stays selected, so that it can be kept by its padlock ----------

/**
 * An alignment that was applied and still stands: the row, the body that moved and what it moved to (a body as a mate names it, or a part of the world), and the two parts AS THEY STAND NOW (their names are
 * the scene's of the moment they were last found; a name of a part of a body is its place). `gap`: the number typed for a row that takes one (rule 6, `control/modal.ts` `typedGap`); 0 while none is.
 * `picked`: its part of the body that moved was selected when it was applied, and that name went with the move: the part is selected again under its new name once the model has it (`settleAligned`).
 * `stood`: all the moves and turns of each of the two bodies (none for the world's part) when its part was last found; by what has been added to them since, the part is looked for where the body has taken it
 * (a body that is held and slid in the plane it touches is still held, rule 1). None until the parts are first found in the model.
 */
export interface Aligned { row: string; mover: Ref; target: Ref; gap: number; a: AlignPart; b: AlignPart; picked?: true; stood?: [Rigid | null, Rigid | null] }

const TRUE_MM = 1e-3; // (how far from true a row may be and count as so: the same as an offer that is "already true" and is not made, `suggest.ts`)
/** A part carried by a motion of its body. */
const carried = (p: AlignPart, r: Rigid): AlignPart => (p.kind === "point" ? { ...p, at: applyPoint(r, p.at) } : p.kind === "line" ? { ...p, at: applyPoint(r, p.at), dir: applyDir(r, p.dir), ...(p.ends ? { ends: [applyPoint(r, p.ends[0]), applyPoint(r, p.ends[1])] as [Vec3, Vec3] } : {}) } : { ...p, at: applyPoint(r, p.at), normal: applyDir(r, p.normal), mesh: undefined /* (the triangles are where the body was) */ });
/** An entry whose parts were carried by hand: where its bodies stood when they were last found says nothing of them now. */
const unstood = (e: Aligned): Aligned => { const { stood: _was, ...rest } = e; return rest; };
/** All the moves and turns of a body so far, one after another (what a mate reads its faces through, `mates.ts` `predicted`); null for a body that cannot be told. */
function motionSoFar(scene: Scene, body: Ref): Rigid | null {
  const b = bodyPart(scene, body);
  return b?.id ? laterMotion(scene.steps, -1, (id) => id === b.id, true, b.id) : null;
}
const sameMotion = (a: Rigid, b: Rigid): boolean => a.turn.every((x, i) => Math.abs(x - b.turn[i]!) < 1e-9) && a.shift.every((x, i) => Math.abs(x - b.shift[i]!) < 1e-9);
/** How far from true an entry's row is between its two parts as they stand (mm, or degrees, `AlignRow.off`). */
const offOf = (e: Aligned): number => { const row = ALIGN_ROWS.find((r) => r.id === e.row); return row && row.kinds[0] === e.a.kind && row.kinds[1] === e.b.kind ? row.off(e.a, e.b, null) : Infinity; };
/** Whether an entry is as true after something moved as it was before (a drag's snap takes faces a hair off parallel as parallel: such an entry is not undone by a move that changes nothing of it). */
const noWorse = (after: Aligned, before: Aligned): boolean => offOf(after) <= Math.max(TRUE_MM, offOf(before) + TRUE_MM);

/**
 * What is held once this alignment is applied (to be read BEFORE its command is run, from the scene it is made in): the alignments of the same body that were held and are still so after its move, carried
 * with it (a body that touches and is then centred still touches), and this one, its moving part where the move puts it. Null when the alignment cannot be made.
 */
export function alignedAfter(scene: Scene, held: readonly Aligned[], rowId: string, mover: Ref, target: Ref, gap?: number, plain = false): Aligned[] | null {
  const r = resolve(scene, rowId, mover, target, gap ?? null, plain, held);
  if ("why" in r) return null;
  const body = canonBody(scene, r.a.body);
  const made: Aligned = { row: r.row.id, mover: body, target: r.b.body ? canonBody(scene, r.b.body) : r.b.ref, gap: r.row.hasGap ? gap ?? 0 : 0, a: carried(r.a, r.rigid), b: r.b, picked: true };
  // (the one it replaces is the same row between the same two PARTS, as `settleAligned` tells entries apart: the same row between two other parts of the same two bodies, a box set touching the floor and then
  // the wall of one body, is another alignment and is kept while it is still so, for "Lock all", rule 2)
  const kept = held.filter((e) => !(e.row === made.row && e.a.ref === made.a.ref && e.b.ref === made.b.ref)).map((e) => (e.mover === body ? [unstood({ ...e, a: carried(e.a, r.rigid) }), e] : e.target === body ? [unstood({ ...e, b: carried(e.b, r.rigid) }), e] : [e, e])).filter(([now, was]) => noWorse(now!, was!)).map(([now]) => now!); // (as true as it was: a drag's snap takes faces a hair off parallel as parallel, and a slide in their plane does not undo that)
  return [...kept, made];
}

/**
 * The mate that keeps a row between these two parts (the padlock of its bubble, the second stage), as a drag's snap names it (`snapmap.ts` `BODY_SNAPS`); null for a row that has no lock, or none between
 * parts like these (`aligntable.ts` `mateOf`: corners, straight edges and flat faces have the mates of points, lines and planes, `dec_body_alignment` stage 4; two axes the coaxial one).
 */
export function lockKind(rowId: string, a: AlignPart, b: AlignPart): string | null {
  const row = ALIGN_ROWS.find((r) => r.id === rowId);
  const mate = row ? mateOf(row, a, b) : null;
  return !row || !mate ? null : row.id === "level" ? "mate:level" : `mate:${mate}`; // (level faces are a parallel mate nothing apart: the snap's own name for it)
}
/** The snaps of a drag once its step is made (`bodysnap.ts` `settleSnaps`: the row of the table each is, and its two parts) as alignments that were applied: a drag ends at the second stage, as a click on a bubble does. */
export function snapAligned(scene: Scene, snaps: readonly { row: string; parts: readonly Ref[]; of?: readonly [Ref, Ref] }[]): Aligned[] {
  return snaps.flatMap((sn): Aligned[] => {
    const row = ALIGN_ROWS.find((r) => r.id === sn.row); // (a drag's snap says which row of the table it is: one with no mate, a corner level with a corner, has no other name)
    const [a, b] = [sn.parts[0] ? alignPartOf(scene, sn.parts[0], sn.of?.[0]) : null, sn.parts[1] ? alignPartOf(scene, sn.parts[1], sn.of?.[1]) : null]; // (`of`: whose part each is, where the two are one part by now: a corner dropped on a corner)
    if (!row || !a?.body || !b?.body || a.body === b.body || a.kind !== row.kinds[0] || b.kind !== row.kinds[1]) return [];
    return [{ row: row.id, mover: canonBody(scene, a.body), target: canonBody(scene, b.body), gap: 0, a, b }];
  });
}

/**
 * The alignments that are still held, and the selection with them (rule 1 of the decision: an alignment that was applied holds while the body stays selected; when the selection is dropped it is forgotten and
 * the body stays where it is). An entry is kept while both its parts are found standing as they were left (so an undo, or a move of either body, forgets it) and a part of its body, or the body, is selected.
 * `late`: the model's answer has not come, so the parts are those of the model before: nothing is looked for yet. `steady`: nothing was selected or let go by this input (names that went with the model do not
 * count); only then is the part that moved, whose name went with the move, put back in the selection under its new name. The same lists are given back when nothing changed.
 * `also`: bodies that count as selected though the selection does not hold them (those of a Move that is open, whose own drag emptied the selection, `controller.ts`).
 * A body that has moved or turned since its part was last found (a drag along what the alignments leave free, an undo of it): the part is looked for where that motion takes it, and the entry is kept only if
 * its row is still true there, so a slide in the plane keeps "Touching" and a pull off it forgets it (`dec_body_alignment` section 4, rule 1).
 */
export function settleAligned(scene: Scene, held: readonly Aligned[], selection: readonly Ref[], late: boolean, steady: boolean, also: readonly Ref[] = []): { held: readonly Aligned[]; selection: readonly Ref[] } {
  let sel = selection;
  const unpicked = (e: Aligned): Aligned => { const { picked: _was, ...rest } = e; return rest; };
  const waiting = steady ? held : held.map((e) => (e.picked ? unpicked(e) : e)); // (something else was chosen meanwhile: the selection is the person's)
  const again = (body: Ref, p: AlignPart, was: Rigid | null | undefined): { part: AlignPart | null; now: Rigid | null; went: boolean } => {
    const now = motionSoFar(scene, body);
    const went = !!was && !!now && !sameMotion(was, now);
    return { part: findPart(scene, body, went ? carried(p, compose(inverse(was!), now!)) : p), now, went }; // (undo what it had made then, make what it has made now: where the part is, if only its moves and turns changed)
  };
  const found = late ? waiting : waiting.flatMap((e): Aligned[] => {
    const fa = again(e.mover, e.a, e.stood?.[0]);
    const fb = e.b.body ? again(e.target, e.b, e.stood?.[1]) : { part: e.b.ref in scene.parts ? e.b : null, now: null, went: false };
    const [a, b] = [fa.part, fb.part];
    if (!a || !b) return [];
    const next: Aligned = { ...unpicked(e), a, b, stood: [fa.now, fb.now] };
    if ((fa.went || fb.went) && !noWorse(next, e)) return []; // (it was moved off what it was aligned to: forgotten, the body stays where it is)
    if (e.picked && !sel.includes(a.ref)) sel = [a.ref, ...sel.filter((r) => r !== e.a.ref)]; // (first: the part of the body that moves, `in_229`)
    return a.ref === e.a.ref && b.ref === e.b.ref && !e.picked && !!e.stood && !fa.went && !fb.went ? [e] : [next];
  });
  const selected = new Set([...sel, ...also].flatMap((r) => { const p = scene.parts[r]; const own = p && (p.kind === "body" || p.origin === "body") ? bodyOfPart(scene, r) : null; return [...(own ? [own] : []), ...sharersOf(scene, r)].map((b) => canonBody(scene, b)); })); // (a corner or an edge where two bodies meet is one part and names one of them: it is a part of each, so a corner brought onto another's is still its own body's, selected)
  const kept = found.filter((e, i) => selected.has(e.mover) && (late || !found.some((x, k) => k > i && x.row === e.row && x.a.ref === e.a.ref && x.b.ref === e.b.ref))); // (the same two parts aligned the same way twice, by a bubble and then a drag's snap, or two drags: one entry, the later, so one padlock)
  return { held: kept.length === held.length && kept.every((e, i) => e === held[i]) ? held : kept, selection: sel };
}

// ---------- holding (`dec_body_alignment` section 4, rules 1 and 3): while its body stays selected an alignment that was applied is kept true by every move, and only the handles of what is still free are shown ----------

const WORLD: readonly Vec3[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
/** The alignments held that tie one of these bodies to something that does not move with it (both moved together, or neither: nothing is asked of the move). `mover`: it is the entry's first body that moves. */
function holding(scene: Scene, held: readonly Aligned[], bodies: Iterable<Ref>): { e: Aligned; mover: boolean }[] {
  const moving = new Set([...bodies].map((b) => canonBody(scene, b)));
  return held.flatMap((e) => { const [m, t] = [moving.has(e.mover), !!e.b.body && moving.has(e.target)]; return m === t ? [] : [{ e, mover: m }]; });
}
/**
 * The directions (unit, square to each other) along which a move of one of its bodies would undo an alignment: read from the row itself, as a drag's helpers read what a row fixes (`bodysnap.ts`): along the
 * part moved to (its normal or its line and two across it; for a point the world's axes), those where a millimetre of move takes the row a millimetre from true. A plane's row gives its normal, a line's the
 * two across it, a point's all three, "Centred" the two across the normal, a row that only turns none.
 */
function fixedBy(e: Aligned): Vec3[] {
  const row = ALIGN_ROWS.find((r) => r.id === e.row);
  if (!row || row.kinds[0] !== e.a.kind || row.kinds[1] !== e.b.kind) return [];
  const d = e.b.kind === "point" ? null : e.b.kind === "line" ? e.b.dir : e.b.normal;
  const u = d ? square(d) : null;
  const now = row.off(e.a, e.b, null);
  return (d && u ? [u, cross(d, u), d] : WORLD).filter((x) => row.off(carried(e.a, { turn: [1, 0, 0, 0, 1, 0, 0, 0, 1], shift: x, k: 1 }), e.b, null) - now > 0.5);
}
/**
 * What the alignments held leave these bodies free to move along (rule 1: "after Touching the body only slides in that plane"): unit directions square to each other, none when nothing is left, or null when
 * no alignment holds them (they move as they did). `within`: the directions the move is asked along (an arrow, the two of a pane; none: any way); what is given back lies in them. `bodies`: the bodies that
 * move, as the scene names them.
 */
export function heldRoom(scene: Scene, held: readonly Aligned[], bodies: Iterable<Ref>, within?: readonly Vec3[]): Vec3[] | null {
  const fixed = holding(scene, held, bodies).flatMap(({ e }) => fixedBy(e));
  if (!fixed.length) return null;
  const given = (within ?? WORLD).map(normalize);
  let room: Vec3[] = given.length === 1 ? [given[0]!] : given.length === 2 ? [given[0]!, normalize(across(given[1]!, given[0]!))] : [...WORLD];
  for (const h of fixed) {
    const p = room.reduce<Vec3>((sum, x) => add(sum, scale(x, dot(h, x))), [0, 0, 0]), size = length(p);
    if (size > 1e-6) room = without(room, scale(p, 1 / size)); // (any of it along what is still free: that direction goes)
  }
  return room;
}
/** The name of an alignment held that this motion of the bodies would undo (a turn about a ring, a number typed for an arrow), or null when every one stays true. */
export function heldBroken(scene: Scene, held: readonly Aligned[], bodies: Iterable<Ref>, motion: Rigid): string | null {
  for (const { e, mover } of holding(scene, held, bodies)) {
    if (noWorse(mover ? { ...e, a: carried(e.a, motion) } : { ...e, b: carried(e.b, motion) }, e)) continue;
    const row = ALIGN_ROWS.find((r) => r.id === e.row);
    return row ? rowName(row, e.a, e.b).label : e.row;
  }
  return null;
}

const ghosts = new WeakMap<Scene, Map<string, number[]>>();
/** The triangles of a body's faces where a motion would put it (flat xyz, three corners a triangle): the ghost of an alignment whose bubble is pointed at. Kept for the scene, the body and the motion. */
export function bodyTrisAt(scene: Scene, body: Ref, pose: Rigid): number[] {
  const own = bodyPart(scene, body);
  if (!own) return [];
  const key = `${own.ref}|${[...pose.turn, ...pose.shift].map((x) => x.toFixed(6)).join(",")}`;
  const kept = ghosts.get(scene) ?? new Map<string, number[]>();
  ghosts.set(scene, kept);
  const had = kept.get(key);
  if (had) return had;
  const tris: number[] = [];
  for (const p of Object.values(scene.parts)) {
    if (p.kind !== "plane" || p.origin !== "body" || !p.mesh || p.cap || bodyOfPart(scene, p.ref) !== own.ref) continue;
    for (let i = 0; i + 2 < p.mesh.length; i += 3) tris.push(...applyPoint(pose, [p.mesh[i]!, p.mesh[i + 1]!, p.mesh[i + 2]!]));
  }
  if (kept.size > 16) kept.clear(); // (one bubble is pointed at at a time: a handful is plenty)
  kept.set(key, tris);
  return tris;
}

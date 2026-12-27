// The compiler pipeline (`dec_clean_engine_design` section 7): solve the relations, build the kernel graph from the steps, run the kernel, and put the
// body back into the scene as parts. The result is a derived view; the saved thing stays the drawn parts, relations and steps.
import { touchingHoles, ZERO_WALL } from "./touching.ts";
import { pinchedEdges } from "./stl.ts";
import type { Scene } from "../operation/scene.ts";
import type { Ref } from "../shared/ref.ts";
import { withBody, withDerived, isSuppressed } from "../operation/scene.ts";
import { withSketchNames } from "../operation/sketchnames.ts";
import type { Kernel, KernelGraph, KernelResult } from "./kernel/adapter.ts";
import { solveScene } from "./solve.ts";
import { followHosts } from "../operation/holehost.ts";
import { offPivot } from "../operation/pivotgap.ts";
import { wantsFacts, probesOf, factsKept, factsRead } from "./hostfacts.ts";
import type { SolveOutcome } from "./solve.ts";
import { buildGraph, drawnPoints, isAside, ASIDE } from "./graph.ts";
import type { GraphResult } from "./graph.ts";
import { cuttingSheets } from "../operation/cutface.ts";
import { withWalls } from "../operation/throughcut.ts";
import type { Sheet } from "../operation/cutface.ts";
import type { Part } from "../operation/part.ts";
import type { GearShape } from "../operation/gearshape.ts";
import { gearShapes } from "../operation/gearshape.ts";
import { bodyParts } from "./body.ts";
import { rebindAnchors } from "../operation/anchors.ts";
import { usedBySteps } from "../operation/ownership.ts";
import { NONE, laterMotion, applyDir } from "../operation/frames.ts";
import { normalOfPlane } from "../operation/part.ts";
import { projectionRequests, withProjected, withProjections, projectionsOf, projectionOfPart } from "../operation/projection.ts";
import type { Vec3 } from "../math/vec.ts";
import { piecesOf, pieceUnder, pieceBeside, withHalves, turnedBack, TURNED_BACK } from "./kernel/splitfaces.mjs";
import { outlineText, sidesOf } from "./kernel/faceoutline.mjs";
import { sketchLabel } from "../operation/sketchnames.ts";
import { sketchesOfStep } from "../operation/ownership.ts";
import { stepMark, sketchMark } from "./keptchoice.ts";
import { judgeFooting } from "./footing.ts";

export interface CompileOutcome {
  /** The scene with solved positions and the current body parts. */
  scene: Scene;
  solve: SolveOutcome;
  /** null when there is no body (no steps, or all failed). */
  kernel: KernelResult | null;
  /** Step id -> why it could not be built (from the graph builder or the kernel). */
  errors: Record<string, string>;
  /** Step id -> the parts of the step that are the problem (the edges of a fillet or chamfer that cannot take the size), when the kernel could tell (`in_266`): they flash red when the step is refused */
  problems?: Record<string, Ref[]>;
  /** Projection id -> why its lines could not be made again from the body (what it was projected from is gone): they are where they last were (`dec_feature_project_edges`) */
  projections?: Record<string, string>;
  /** Step id -> something to say about a step that was made (a fillet or chamfer that was made together with the edges meeting it at a corner, `in_379`) */
  notes?: Record<string, string>;
  /** Step id, or `sk:` and a sketch's id -> the step was made (the sketch drawn), but which face or edge it means is not sure; there for as long as that is so */
  doubts?: Record<string, string>;
  /** For each key of `doubts` that "Keep it" can answer by its mark (`keptchoice.ts`, `Scene.kept`): the mark it has now */
  marks?: Record<string, string>;
  /** Step id -> why a round or chamfer was left out: it could not be made on the body as a later pull, built before it, left it (`dec_rounds_belong_to_edges`, `in_2050`); the model goes on without it */
  skipped?: Record<string, string>;
  /** Steps of `errors` that the model is built on without (`dec_skip_broken_step`): a move, turn or scale whose body is not there; the steps after it are made */
  passed?: string[];
  /** Step id -> what an extrusion or revolve that did not say whether it cuts, joins or stands apart came to (a cut, a piece joined on, a piece of its own): the session makes the step say it (`in_436`) */
  modes?: Record<string, "cut" | "add" | "new">;
  /** steps whose record of the pieces they cut a body in has more to say than the step has (`pieces` in its numbers): written into the step (`piecesAnswered`) */
  pieces?: Record<string, string>;
  /** steps whose record of how their figures stand on the body (`footing.ts`) is not what the step has: written into the step (`piecesAnswered`) */
  footing?: Record<string, string>;
  /** steps of which `footing.ts` says something: the record "Keep it" writes, the figures as they stand now */
  footingKept?: Record<string, string>;
  /** Step id -> a cut that asked whether it comes out of the far side of what it cuts: the kernel's answer, the ways it does (bit 1 the way its depth points, bit 2 the other way, and above them what each such way came out of, `withWalls`; `dec_feature_through_cut`, `operation/throughcut.ts`) */
  through?: Record<string, number>;
  /** relations to an edge of the body that is gone and that no edge looks like now (`in_309`): they hold nothing until the body is as it was */
  lost?: string[];
  /** Sketch id -> a sketch drawn on a face of a body whose face is gone, or faces another way now (`in_1978`): it stays where it was drawn, and it is said */
  adrift?: Record<string, "gone" | "turned" | "split">;
}

/** Two things to say of one step, each said once (`{0}. Also: {1}` in the tables). */
const also = (a: string | undefined, b: string): string => (!a ? b : a.includes(b) ? a : `${a}. Also: ${b}`);
/** What is said of each step when it is made: its remark and what is not sure of it, both when it has both. A remark on a step with no doubt comes after the doubts, for what says the last one. */
export const saidOf = (o: Pick<CompileOutcome, "notes" | "doubts">): Record<string, string> => {
  const out: Record<string, string> = { ...o.doubts };
  for (const [id, note] of Object.entries(o.notes ?? {})) out[id] = out[id] ? also(note, out[id]!) : note;
  return out;
};

/**
 * Scenes that came out of a compile are already solved: their drawn parts satisfy the relations (or the plane was left as it was). Compiling one again, as when the kernel's newer answer is taken in
 * (`refresh`, after every undo and redo in the browser), would solve every plane again to move nothing, which for a sketch with a hundred constraints is most of a tenth of a second (`in_248`).
 */
const settled = new WeakMap<Scene, SolveOutcome>();
/** The scenes whose model the kernel could only make with the rounds where they stood (`dec_rounds_belong_to_edges`, the second try in `compile`): the graph for a file or a mesh of them is made the same way. */
const plainRounds = new WeakSet<Scene>();
/** The steps that were left out of the graph a scene's model was made of, with what each says (`failed` of `buildGraph`: a round wall's pull whose name is gone), so `graphOf` gives the same graph. */
const leftOut = new WeakMap<Scene, Readonly<Record<string, string>>>();
/** The rounds that were kept in front of a later step in the graph a scene's model was made of (`held` of `buildGraph`, `heldRounds`), so `graphOf` gives the same graph. */
const heldBack = new WeakMap<Scene, Readonly<Record<string, readonly string[]>>>();
/** What a pull says when it is made after a cut it meets on a rounded, turned body, where the body may not be the right one (`in_3049`). */
export const GEAR_ADRIFT = "the face this gear was placed on is gone or faces another way: it stays where it was";
const ANCHOR_GUESS = "A constraint now holds another edge or face: check it";
const PROJECTION_GUESS = "A projected line may now follow another edge: check it";
const PROJECTION_DIVIDED = "A projected face was divided again: check the projected lines";
const OFF_TURNED = "the body's middle moved, so the drawing may show off its face. The body is right: press Keep it";
const TURNED_PULL_NOTE = "A cut made before this pull reaches what the pull adds, so the cut goes through the new part too. Look at it, or undo";

/** The pulls that were made where the list has them, after a cut they cross, in the graph a scene's model was made of (`standing` of `buildGraph`, `crossedPulls`), so `graphOf` gives the same graph. */
const stoodBehind = new WeakMap<Scene, ReadonlySet<string>>();

/** Where the time of each compile went (ms), the last few and the total since the page began: what a snapshot says when a change is slow (`in_448`). */
const recent: { at: number; solveMs: number; graphMs: number; kernelMs: number; placeMs: number; totalMs: number; ops: number }[] = [];
let compiles = 0;
let compileMs = 0;
export function compileTimings(): { compiles: number; totalMs: number; recent: typeof recent } {
  const r = (v: number) => Math.round(v * 10) / 10;
  return { compiles, totalMs: Math.round(compileMs), recent: recent.map((c) => ({ ...c, solveMs: r(c.solveMs), graphMs: r(c.graphMs), kernelMs: r(c.kernelMs), placeMs: r(c.placeMs), totalMs: r(c.totalMs) })) };
}
function logged(t: number[], ops: number, o: CompileOutcome): CompileOutcome {
  const [t0, t1, t2, t3, t4] = t as [number, number, number, number, number];
  recent.push({ at: Math.round(t0), solveMs: t1 - t0, graphMs: t2 - t1, kernelMs: t3 - t2, placeMs: t4 - t3, totalMs: t4 - t0, ops });
  if (recent.length > 30) recent.shift();
  compiles++;
  compileMs += t4 - t0;
  return o;
}

/**
 * The parts of the body for a kernel answer, kept while it is the same answer (`in_727`): the kernel hands back the very same result for a graph it has made, and a change that leaves the kernel's graph as it was (a figure drawn, a
 * constraint) asked for the parts of every body of it again, a face and edges for each of thousands, and made new part objects for them, which everything worked out from the parts then did again too.
 */
const bodyKept = new WeakMap<object, { key: string; parts: Part[] }>();
function bodyPartsOf(result: KernelResult, sheets: Sheet[], gears: GearShape[]): Part[] {
  const key = JSON.stringify([sheets, gears]);
  const kept = bodyKept.get(result);
  if (kept && kept.key === key) return kept.parts;
  const parts = bodyParts(result, sheets, gears);
  bodyKept.set(result, { key, parts });
  return parts;
}

/** The outcome each derived scene came from (kept while the scene is), so what only the outcome has (the kernel's mesh, with the walls of a gear's teeth) can be found from the scene alone (`in_1020`). */
const outcomes = new WeakMap<Scene, CompileOutcome>();
export const registerOutcome = (o: CompileOutcome): void => { outcomes.set(o.scene, o); };
export const outcomeOfScene = (s: Scene): CompileOutcome | undefined => outcomes.get(s);
/** What is said of a step that was made before the rounds and the turns the list has before it (`floatRounds`) and left no body for them to be made on: the step is left out and the model stays as it stood. */
export const LEAVES_NO_BODY = "this would take the whole body away, so it was not made";
/** What the kernel says of an op whose body an earlier op left nothing of (`ctx.get` in `kernel/occt/interpreter.mjs`, `in_2073`). */
const BODY_CUT_AWAY = "an earlier step cut the whole body away";
/** The op a failed op says it failed behind (`upstream <id> failed`, the same place), or null. */
const upstreamOf = (error: string): string | null => /^upstream (\S+) failed$/.exec(error)?.[1] ?? null;
/**
 * How many steps of the kernel's answer failed or were left out (a round that could not be made on the body a later step left). What is made beside the model is no step (`isAside`; `in_2977`, after review): a
 * round left out there is left out of the model as well and was counted twice, which could give the model to the second try for a fault it has too. The kernel counts the same way for `onlyIfFewer`.
 */
export const troubles = (r: Pick<KernelResult, "ops">): number => r.ops.filter((o) => (!!o.error || !!o.skipped) && !isAside(o.id)).length;
/**
 * The rounds that are to stay in front of a later step (`held` of `buildGraph`), from the kernel's answer for the model with the rounds last: each round that, made after such a step, changed a face the
 * step made and that the round's edge does not touch (`ranInto`; row 10 of the modelling session of `in_2991`, a hole drilled 3 mm from the edge of a fillet of 6). Only that round and that step change
 * places; every other round goes on following its edge. (As first built in `in_2997`, such a round sent the whole model to the list's own order, where a pull made after the rounds is made on the rounded
 * body: after review.)
 * A pull the list has after such a step is made before the rounds (`floatRounds`); with the round kept in front of the step, the pull has to go in front of the step as well, or it would be made on the
 * rounded body. A pull of a flat face that has a lasting name does go in front of a cut (`in_3017`, `cutsPassed` in `graph.ts`). Where a pull cannot (a round wall's, one the kernel says the cut
 * crosses), the round is not kept in front of that step and the model is ordered as before `in_2997`, the round after the step: `compile` looks at the graph it would ask for (`withHeld` there).
 */
function heldRounds(r: Pick<KernelResult, "ops">, steps: readonly { id: string; type: string }[]): Record<string, string[]> | null {
  const out: Record<string, string[]> = {};
  for (const o of r.ops) {
    if (!o.ranInto?.length || isAside(o.id)) continue;
    const ids = o.ranInto.filter((id) => steps.some((s) => id === `x_${s.id}` || id.startsWith(`x_${s.id}_`)));
    if (ids.length) out[o.id] = ids;
  }
  return Object.keys(out).length ? out : null;
}
/**
 * The pulls, by step id, that were put in front of a cut which then did not stand clear of them (`crossed` of the kernel's answer, `pullsMet` there; `in_3017`): each is to be made where the list has it,
 * after the cut (`standing` of `buildGraph`). What is made beside the model is no step's and says nothing here.
 */
function crossedPulls(r: Pick<KernelResult, "ops">, steps: readonly { id: string }[]): string[] {
  const out = new Set<string>();
  for (const o of r.ops) if (o.crossed?.length && !isAside(o.id)) for (const id of o.crossed) { const st = steps.find((s) => id === `x_${s.id}`); if (st) out.add(st.id); }
  return [...out];
}
/**
 * The rounds that are to stay in front of a pull that was put in front of them (`held` of `buildGraph`), from the kernel's answer: a pull of a flat side whose round walls beside it could not move with it
 * (`parted` of `faceExtend`: the face's own prism, a step between the side and each wall). The edges of the side ran smoothly into the walls' and a round on one ran on round the walls; made after such a
 * pull it stops at the step, and the walls lose their round (`hollow-rotated`: a pull of 0.001 mm changed the volume by 106 mm3). The pull is then made where the list has it, on the rounded body.
 */
export function partedRounds(r: Pick<KernelResult, "ops">): Record<string, string[]> | null {
  const out: Record<string, string[]> = {};
  r.ops.forEach((o, i) => {
    if (!o.parted || isAside(o.id)) return;
    for (const later of r.ops.slice(i + 1)) if (later.type === "edgeMod" && !isAside(later.id)) out[later.id] = [...(out[later.id] ?? []), o.id];
  });
  return Object.keys(out).length ? out : null;
}
/** What the kernel says of a cut that took nothing, and what is said instead of one copy of a repeated cut (the other copies may well have cut). */
const CUT_IDLE = "this cut takes nothing away from the body", COPY_IDLE = "a copy of this cut takes nothing away from the body";
export function compile(scene: Scene, kernel: Kernel, second = false, /** how often the holes have been put back on what the kernel said (`hostfacts.ts`) */ rounds = 0): CompileOutcome {
  const T0 = performance.now();
  const known = settled.get(scene);
  const solved0 = known ? { ...known, scene, moves: [] } : solveScene(scene);
  let hosted = followHosts(solved0.scene); // (the holes of a Cut are put back on their face, `dec_fastener_holes_follow_face`)
  const asks = wantsFacts(hosted);
  if (asks) hosted = followHosts(hosted, factsKept(hosted, buildGraph(withDerived(hosted)).graph));
  const solved = { ...solved0, scene: hosted }; // (a copy: the points the turns were made about are written into it when the answer comes)
  const T1 = performance.now();
  let built = buildGraph(withDerived(solved.scene));
  let errors = built.errors;
  const sheets0 = cuttingSheets(solved.scene);
  const asked = projectionRequests(solved.scene); // (what the reference projections of the sketches see of the body is asked with the model, so they follow it, `dec_feature_project_edges`)
  const asking = (g0: KernelGraph): KernelGraph => {
    const probes = asks ? probesOf(solved.scene, g0) : [];
    const g2: KernelGraph = probes.length ? { ...g0, probes } : g0;
    const g1: KernelGraph = asked.length ? { ...g2, projections: asked } : g2;
    return sheets0.length ? { ...g1, sheets: sheets0.map((h) => ({ at: [h.at[0], h.at[1], h.at[2]] as [number, number, number], n: [h.n[0], h.n[1], h.n[2]] as [number, number, number], ...(h.bodies ? { bodies: h.bodies } : {}) })) } : g1;
  };
  let graph: KernelGraph = asking(built.graph);
  const T2 = performance.now();
  // (a model with nothing for the kernel asks it nothing; what the kernel drew last is put away by the page when such a model is what is drawn, `in_951`, not here: the picture of a size being dragged takes the step back to work
  // out each size, and that emptied what was drawn between the kernel's answers, so the body went and came back all through the drag, `in_1942`)
  if (!graph.ops.length) return remembered({ scene: withSketchNames(withDerived(withBody(solved.scene, []))), solve: solved, kernel: null, errors });
  let result = kernel.evaluate(graph);
  // A step that was put in front of the rounds and the turns and that the kernel could not make (`ahead` of `buildGraph`): the rounds and the turns made on it failed with it, and the body shown was the last
  // that could be made, the one before the rounds, upright. The model is asked again with that step left out and in error (`failed` of `buildGraph`), so the rounds and turns are made as they stood and the
  // step alone is in error. First for a round wall's pull whose name is gone (`in_2977`, after review); after review of `in_2992` for whatever the kernel says of such a step (a pull that it cannot carry the
  // next faces on for), since the second try below puts the step in front again and is no help. Only what the step itself could not do counts: when the body it is made on failed, it is not the one to leave
  // out. Asked again while a further such step shows (a second pull of the same wall, which the first one's failing hid): each time at least one more step is left out.
  // A step put in front that the kernel did make, but that left no body for the rounds and the turns put behind it (a top pushed in by the body's height: `in_2992`, open item ii): they failed, "an earlier
  // step cut the whole body away", and the errors stood on the fillet and the turn, which the person had made before and which were right. They are that step's doing, so it is the one left out and in
  // error (`LEAVES_NO_BODY`) and the model stays as it stood without it. A round is never such a failure when there is a body (it is left out and said, `lenient`); so what fails behind the step is a body
  // gone. Should one of them fail without the step as well, the step was not the cause: it is put back and not asked about again (`cleared`).
  const gone: Record<string, string> = {};
  const cleared = new Set<string>();
  const blamed = new Map<string, string[]>(); // (a step left out for what failed behind it -> those ops)
  const moreGone = (r: KernelResult): boolean => {
    let more = false;
    const failedOps = new Set(r.ops.filter((o) => !!o.error && !o.passed).map((o) => o.id)); // (a step that was only left out handed its body on: what is made on it is judged, `dec_skip_broken_step`)
    // (After the targeted tests of `in_3012`.) What failed for want of a body: an op the kernel says it of (`BODY_CUT_AWAY`), and each op that failed behind such a one. A step that failed for a reason of
    // its own (a pull whose wall's name is gone) also fails the rounds and the turns behind it, and those are behind every step put in front before it too: they are no sign that one of those took the
    // body away. As built, the last step made before it was left out for it (the owner's file with a pull by a lost name: `s_018`, "this would take the whole body away").
    const bodyGone = new Set<string>();
    for (const o of r.ops) { if (!o.error) continue; const up = upstreamOf(o.error); if (o.error === BODY_CUT_AWAY || (up !== null && bodyGone.has(up))) bodyGone.add(o.id); }
    const bad = new Set(failedOps); // (and the steps found in this pass: a step made on one of them is judged in the next, on the model without it)
    // (After review, `in_2997`.) Several steps put in front have the same rounds and turns behind them, so the same failure shows behind each. The one that took the body away is the last of them that was
    // itself made: the ones before it left a body, or it could not have been. As first built the first was taken: of a top pushed in 5 and then 15 on a block 20 high, the pull of 5 was left out and in
    // error, and the model became the block 5 high, a body that never was. When the model still fails without the last, it is put back (`cleared`) and the one before it is next.
    let last: { id: string; op: string; after: string[] } | null = null;
    const blame = (): void => { if (!last) return; gone[last.id] = LEAVES_NO_BODY; blamed.set(last.id, last.after); more = true; bad.add(last.op); last = null; };
    for (const id of built.ahead ?? []) {
      if (gone[id] !== undefined) continue;
      const op = r.ops.find((o) => o.id === `x_${id}`);
      const target = (built.graph.ops.find((o) => o.id === `x_${id}`) as { target?: string | null } | undefined)?.target;
      if (!op || (target && bad.has(target))) continue;
      if (op.error) {
        if (last && target === last.op && bodyGone.has(op.id)) { blame(); continue; } // (it could not be made on what the step before it left: that one's doing, and this one is judged in the next pass, on the model without it)
        gone[id] = op.error; more = true; bad.add(op.id); continue;
      }
      const after = cleared.has(id) ? [] : (built.behind?.[id] ?? []).filter((b) => bodyGone.has(b));
      if (after.length) last = { id, op: op.id, after };
    }
    blame();
    return more;
  };
  const askWithout = (): boolean => {
    built = buildGraph(withDerived(solved.scene), undefined, false, gone);
    if (!built.graph.ops.length) return false;
    errors = built.errors;
    graph = asking(built.graph);
    result = kernel.evaluate(graph);
    return true;
  };
  while (!result.stale && moreGone(result)) {
    if (!askWithout()) break;
    if (result.stale) break;
    let back = false;
    for (const [id, after] of blamed) if (after.some((b) => !!result.ops.find((o) => o.id === b)?.error)) { delete gone[id]; cleared.add(id); back = true; }
    blamed.clear();
    if (back && !askWithout()) break;
  }
  const without = Object.keys(gone).length ? gone : undefined;
  // Another order of the same model is used only if it has fewer than `than` troubles: the kernel is told, so that one that loses is not described (`onlyIfFewer`). Who wins is as if it had been made whole.
  const onlyIfFewer = (g: KernelGraph, than: number): KernelResult => kernel.evaluate({ ...g, onlyIfFewer: { than, aside: ASIDE } });
  // A round that cut into what a later step made when it was made after that step is kept in front of it (`heldRounds`), and the model asked again: used unless more of it fails or is left out that way.
  let held: Record<string, string[]> | undefined;
  let standing: Set<string> | undefined;
  let cutHeld: Record<string, string[]> | null = null;
  // The graph with these rounds kept in front of later steps. A round is not kept in front of a cut when that leaves a pull behind: a pull the list has after the cut, which the graph without the hold
  // (`base`) makes before the round, and which with the hold would be made after it, on the rounded body (a pull that cannot be put in front of the cut; `heldRounds`). Such a hold is dropped and the
  // graph built again, until none is.
  // A pull of one piece of a face a cut divided (`fcuts`) does not stand in the way of holding a round in front of that cut, when only the hold divides the face: the cut reaches across the face only once the
  // round has taken its rim (a slot that stops at the outline of a rounded top; `undivided` of the kernel's first answer). Where the cut divides the face with the rounds made last too, the model stays as it
  // is: a piece pulled on the rounded body there left steps and slivers (`namefield.test.ts`).
  let unheld: KernelResult | null = null;
  const pickedAfter = (s: { id: string; type: string }, cut: string): boolean => s.type === "pushPull" && !!unheld?.ops.find((o) => o.id === `x_${s.id}`)?.undivided?.includes(cut);
  const withHeld = (ran: Record<string, string[]>, base: GraphResult): { built: GraphResult; held: Record<string, string[]> | undefined } => {
    const steps = solved.scene.steps;
    const was = new Map(base.graph.ops.map((o, i) => [o.id, i]));
    let h: Record<string, string[]> = ran;
    for (;;) {
      const again = buildGraph(withDerived(solved.scene), undefined, false, without, h, standing);
      const at = new Map(again.graph.ops.map((o, i) => [o.id, i]));
      const before = (m: Map<string, number>, a: string, b: string): boolean => m.has(a) && m.has(b) && m.get(a)! < m.get(b)!;
      const leftBehind = (round: string, id: string): boolean => {
        const i = steps.findIndex((s) => id === `x_${s.id}` || id.startsWith(`x_${s.id}_`));
        return i >= 0 && steps.slice(i + 1).some((s) => s.type === "pushPull" && !pickedAfter(s, id) && before(was, `x_${s.id}`, round) && !before(at, `x_${s.id}`, round));
      };
      const next: Record<string, string[]> = {};
      let dropped = false;
      for (const [round, ids] of Object.entries(h)) {
        const keep = ids.filter((id) => !(cutHeld?.[round]?.includes(id) && leftBehind(round, id)));
        if (keep.length !== ids.length) dropped = true;
        if (keep.length) next[round] = keep;
      }
      if (!dropped) return { built: again, held: h };
      if (!Object.keys(next).length) return { built: base, held: undefined };
      h = next;
    }
  };
  if (built.floated && !result.stale) {
    unheld = result;
    const cut = heldRounds(result, solved.scene.steps), parted = partedRounds(result);
    const ran = cut || parted ? { ...cut, ...parted } : null;
    cutHeld = cut;
    const fit = ran ? withHeld(ran, built) : null;
    if (fit?.held) {
      const graph2 = asking(fit.built.graph);
      // (used when it has no more troubles; or when a pull picked a piece the held cut made: only with the round kept there is that piece there to pull, and a pull that cannot be made on it is said)
      const picked = Object.values(fit.held).flat().some((id) => solved.scene.steps.some((s) => pickedAfter(s, id)));
      const result2 = picked ? kernel.evaluate(graph2) : onlyIfFewer(graph2, troubles(result) + 1);
      if (result2.stale || picked || troubles(result2) <= troubles(result)) { built = fit.built; graph = graph2; result = result2; errors = fit.built.errors; held = fit.held; }
    }
  }
  // A pull that was put in front of a cut the kernel then said it crosses (`crossedPulls`; `in_3017`): the cut made after such a pull is not the cut the person made, so the model is asked again with
  // that pull where the list has it, after the cut, as before `in_3017` (and a round that was kept in front of the cut for it goes back behind it, `withHeld`). Asked while a further such pull shows:
  // each time at least one more pull stands, so it ends.
  const meetsCut = new Set<string>(); // (pulls put in front of a cut the kernel says meets what they add, on a body whose rounds were made last)
  while (!result.stale) {
    const crossed = crossedPulls(result, solved.scene.steps).filter((id) => !standing?.has(id));
    // On a body whose rounds were made last, the pull made after the cut is made on the rounded body, where it is wrong by thousands of mm3 (`in_3059`, piece 6; the same block gave 47 327 for 54 850): so the pull stays in front
    // of the cut it meets, the cut is made as it was after it, and the step says the cut goes through what the pull added. A body with no rounds made last keeps the pull where the list has it, as before.
    const met = built.floated ? [] : crossed;
    for (const id of crossed) if (built.floated) meetsCut.add(id);
    if (!met.length) break;
    standing = new Set([...(standing ?? []), ...met]);
    const base = buildGraph(withDerived(solved.scene), undefined, false, without, undefined, standing);
    const fit: { built: GraphResult; held: Record<string, string[]> | undefined } = held ? withHeld(held, base) : { built: base, held: undefined };
    if (!fit.built.graph.ops.length) break;
    built = fit.built; held = fit.held; errors = built.errors;
    graph = asking(built.graph);
    result = kernel.evaluate(graph);
  }
  // The second try (`dec_rounds_belong_to_edges`): rounds are made last, past the steps that came after them; when the kernel's answer for that has a step that failed or was left out, the model is asked again with the
  // rounds where they stood, and the answer with fewer such steps is the one used (the first when they are equal). While the second answer is awaited it is the one that is waited for, so the page asks again when it comes.
  let plain = false;
  if (built.floated && !result.stale && troubles(result) > 0) {
    const again = buildGraph(withDerived(solved.scene), undefined, true, without, undefined, standing);
    const graph2 = asking(again.graph);
    const result2 = onlyIfFewer(graph2, troubles(result));
    if (result2.stale || troubles(result2) < troubles(result)) {
      graph = graph2; result = result2; errors = again.errors; plain = true; held = undefined;
      const still = crossedPulls(result, solved.scene.steps); // (a pull that this order makes after the cut is not said to be cut through)
      for (const id of meetsCut) if (!still.includes(id)) meetsCut.delete(id);
    }
  }
  const T3 = performance.now();
  const problems: Record<string, Ref[]> = {};
  const notes: Record<string, string> = {};
  const doubts: Record<string, string> = {};
  // A pull that stands behind a cut it meets, on a body whose rounds were made last and that was turned (`in_3049`, the pinned case of `in_3017`): the body is made on the rounded one and may be wrong with no error to say so (the bottom pulled +5 under a through hole gave 47 280 for 58 609 mm3). The step says so, in words, and the person can look, undo or Unlink.
  for (const id of meetsCut) if (solved.scene.steps.some((x) => x.id === id)) doubts[id] = TURNED_PULL_NOTE;
  const skipped: Record<string, string> = {};
  const passed: string[] = [];
  const modes: Record<string, "cut" | "add" | "new"> = {};
  const cuts: Record<string, string[]> = {};
  const pieces: Record<string, string> = {};
  const footing: Record<string, string> = {};
  const footingSaid: Record<string, string> = {}, footingKept: Record<string, string> = {};
  const through: Record<string, number> = {};
  const reach: Record<string, [number | null, number | null]> = {};
  for (const op of result.ops) {
    if (op.through !== undefined || op.reach) { const made = solved.scene.steps.find((s) => `x_${s.id}` === op.id); if (made && op.through !== undefined) through[made.id] = withWalls(op.through, op.walls); if (made && op.reach) reach[made.id] = op.reach; }
    if (op.cutInto) { const made = solved.scene.steps.find((s) => `x_${s.id}` === op.id); if (made) cuts[made.id] = op.cutInto; }
    if (op.pieces) { const made = solved.scene.steps.find((s) => `x_${s.id}` === op.id); if (made) pieces[made.id] = op.pieces; }
    if (op.used) { const made = solved.scene.steps.find((s) => `x_${s.id}` === op.id); if (made) modes[made.id] = op.used; }
    if (op.skipped) { const made = solved.scene.steps.find((s) => `x_${s.id}` === op.id); if (made) skipped[made.id] = op.skipped; }
    if (op.note) { const made = solved.scene.steps.find((s) => `x_${s.id}` === op.id || `s_${s.id}` === op.id || op.id.startsWith(`s_${s.id}_f`)); if (made) notes[made.id] = op.note; }
    if (op.doubt && !isAside(op.id)) { const made = solved.scene.steps.find((s) => `x_${s.id}` === op.id || `s_${s.id}` === op.id || op.id.startsWith(`s_${s.id}_f`) || op.id.startsWith(`x_${s.id}_r`) || op.id.startsWith(`s_${s.id}_r`)); if (made) doubts[made.id] = also(doubts[made.id], made.type === "pattern" ? op.doubt.replace(CUT_IDLE, COPY_IDLE) : op.doubt); } // (`_r<n>`: a repeat's copy, as below)
    if (!op.error) continue;
    const step = solved.scene.steps.find((s) => `x_${s.id}` === op.id || `s_${s.id}` === op.id || op.id.startsWith(`x_${s.id}_r`) || op.id.startsWith(`s_${s.id}_r`)); // (`_r<n>`: a copy a repeat of a feature made, `dec_feature_feature_repeat`: its failure is the repeat's)
    if (step && op.passed) passed.push(step.id);
    if (step) { errors[step.id] ??= op.error; if (op.culprits?.length) problems[step.id] = op.culprits.flatMap((i) => (step.parts[i] ? [step.parts[i]!] : [])); }
  }
  // how the figures of each step stand on the body, against what the step remembers (`footing.ts`); the copies of a repeat are judged together, as the one step they are
  if (!result.stale) {
    for (const made of solved.scene.steps) {
      const feet = result.ops.filter((op) => op.foot && !op.error && (op.id === `x_${made.id}` || (made.type === "pattern" && op.id.startsWith(`x_${made.id}_r`))));
      if (!feet.length) continue;
      const numbers = made.type === "pattern" ? JSON.stringify(Object.entries(made.params).filter(([k]) => !["footing", "pieces", "fside", "oside", "esides", "dside"].includes(k)).sort()) : undefined;
      const got = judgeFooting(graph, feet.map((op) => ({ id: op.id, foot: op.foot! })), made.params.footing, numbers);
      if (got.record && got.record !== made.params.footing) footing[made.id] = got.record;
      // (where the kernel already says that the step takes nothing, or stands apart, that is what is said)
      if (got.said && !feet.some((op) => op.doubt?.includes(CUT_IDLE) || op.doubt?.includes("stands apart")) /* i18n:ok the kernel's own sentence, looked for */) { footingSaid[made.id] = got.said; footingKept[made.id] = got.kept!; }
    }
  }
  // a hole that touches the line round it is made, and said (`touching.ts`), while the model still has the wall with no thickness it leaves
  const touching = result.stale || !result.mesh ? [] : touchingHoles(graph.ops);
  if (touching.length && pinchedEdges(result.mesh!.vertices, result.mesh!.triangles)) {
    for (const st of solved.scene.steps) if (touching.includes(`x_${st.id}`)) notes[st.id] = also(notes[st.id], ZERO_WALL);
  }
  // an answer that is not the answer for this graph (the browser: the last one shown while the new one is made) would give the body parts of another model: the figure of a step just made, taken from the face it was drawn on, loses its
  // pieces named after the body's edges and the step is "gone" (`in_1354`: an arrow pulled, then a number typed). While the answer is awaited the parts the scene has are kept; the answer's parts come with it.
  // the answer says where a named face of a hole stands, and the point a turn was made about: a hole that is not there yet is put there, and the model asked again (`dec_fastener_holes_follow_face`)
  if ((asks || solved.scene.steps.some((st) => st.params.rx !== undefined)) && !result.stale) {
    const moved = followHosts(solved.scene, factsRead(solved.scene, graph, result));
    if (moved.parts !== solved.scene.parts && rounds < 3) return compile(moved, kernel, second, rounds + 1);
    solved.scene = moved; // (only the points the turns were made about are new: nothing to ask again)
  }
  const keep = !!result.stale && Object.values(solved.scene.parts).some((p) => p.origin === "body");
  // the projections' curves as the body is now: only from an answer that is this graph's own (the browser's last answer, shown while the new one is made, is of the model before)
  const projected = result.stale ? solved.scene : withProjected(solved.scene, result.projections);
  const placed = keep ? projected : withBody(projected, bodyPartsOf(result, cuttingSheets(solved.scene), gearShapes(solved.scene)));
  // (while the answer is awaited the sketches stay where they are, and what is said of them stays too: gone and back again, it would be said again at every change)
  const faced = keep ? { scene: placed, adrift: {}, doubts: onFaces(placed, graph, result).doubts } : onFaces(placed, graph, result);
  Object.assign(doubts, faced.doubts); // (by sketch, for one no step is made from)
  for (const k of offPivot(faced.scene)) for (const key of [`sk:${k}`, ...faced.scene.steps.filter((st) => !isSuppressed(st) && sketchesOfStep(faced.scene, st).includes(k)).map((st) => st.id)]) doubts[key] = also(doubts[key], OFF_TURNED);
  const bound = rebindAnchors(faced.scene); // (a relation to an edge of the body that the change took away is moved to the edge that looks most like it, `in_309`)
  // the drawn parts held to such an edge are solved again against the edge as it is now (the first solve was made before the body was)
  // a projection whose curves changed and that a constraint or a dimension of the drawing is to: its lines are put where the body now has them before the drawing is solved again (`dec_feature_project_edges`).
  // Such a relation is a reference (`projectionReferences` in solve.ts): a sketch a step is built from is not held against it, so it moves with the line, and the model is then made again below, once.
  const follows = projected !== solved.scene && projected.relations.some((r) => r.parts.some((q) => !!projectionOfPart(projected, q)));
  const again = bound.moved.size || follows ? solveScene(follows ? withProjections(bound.scene) : bound.scene, bound.moved) : null;
  const lostProjections = Object.fromEntries(projectionsOf(projected).flatMap((r) => (r.lost ? [[r.id, r.lost]] : [])));
  // a part a step was built from moved to follow its edge: the kernel was asked with it where it was, so the model is made again with it where it is now (once: the relations point at edges that are there)
  if (again && !second && (bound.moved.size || follows) && again.moves.some((m) => m.type === "movePart" && usedBySteps(again.scene).has(m.ref))) return compile(again.scene, kernel, true, rounds);
  const derived = withSketchNames(withDerived(again ? again.scene : bound.scene));
  // a doubt the person has answered ("Keep it") is not said while what it was answered about is as it was (`keptchoice.ts`); what is guessed by likeness below has a flag of its own, taken off by the same answer
  const marks: Record<string, string> = {};
  for (const key of Object.keys(doubts)) {
    const mark = key.startsWith("sk:") ? sketchMark(key.slice(3), doubts[key]!, derived, result, graph) : stepMark(key, doubts[key]!, graph);
    if (derived.kept?.[key] === mark) delete doubts[key];
    else marks[key] = mark;
  }
  // (not answered by a mark, which any change before the step would undo: "Keep it" writes the figures as they stand into the step's record, `footingKept`)
  for (const [key, words] of Object.entries(footingSaid)) doubts[key] = also(doubts[key], words);
  // what the drawing took to another edge by likeness is said on its sketch and on the steps made from it (`in_3487`)
  const sketchDoubt = (sketch: string, words: string): void => {
    doubts[`sk:${sketch}`] = also(doubts[`sk:${sketch}`], words);
    for (const st of derived.steps) if (sketchesOfStep(derived, st).includes(sketch)) doubts[st.id] = also(doubts[st.id], words);
  };
  for (const r of derived.relations) {
    if (!r.anchors || !r.parts.some((q) => r.anchors![q]?.guessed)) continue;
    for (const q of r.parts) { const p = derived.parts[q]; if (p?.origin === "drawn" && "sketch" in p && p.sketch) sketchDoubt(p.sketch, ANCHOR_GUESS); }
  }
  for (const r of projectionsOf(derived)) if (r.unsure?.length && r.sketch) sketchDoubt(r.sketch, PROJECTION_GUESS);
  for (const r of projectionsOf(derived)) if (r.guess && r.guess !== r.agreed && r.sketch) sketchDoubt(r.sketch, PROJECTION_DIVIDED);
  return logged([T0, T1, T2, T3, performance.now()], graph.ops.length, remembered({ scene: Object.keys(cuts).length || Object.keys(reach).length ? { ...derived, ...(Object.keys(cuts).length ? { cutOf: cuts } : {}), ...(Object.keys(reach).length ? { cutReach: reach } : {}) } : derived, solve: again ? { ...again, moves: [...solved.moves, ...again.moves] } : solved, kernel: result, errors, ...(bound.lost.length ? { lost: bound.lost } : {}), ...(Object.keys(lostProjections).length ? { projections: lostProjections } : {}), ...(Object.keys(faced.adrift).length ? { adrift: faced.adrift } : {}), ...(Object.keys(notes).length ? { notes } : {}), ...(Object.keys(doubts).length ? { doubts } : {}), ...(Object.keys(marks).length ? { marks } : {}), ...(Object.keys(skipped).length ? { skipped } : {}), ...(passed.length ? { passed } : {}), ...(Object.keys(modes).length ? { modes } : {}), ...(Object.keys(pieces).length ? { pieces } : {}), ...(Object.keys(footing).length ? { footing } : {}), ...(Object.keys(footingKept).length ? { footingKept } : {}), ...(Object.keys(through).length ? { through } : {}), ...(Object.keys(problems).length ? { problems } : {}) }, plain, without, held, standing));
}
/**
 * The sketches drawn on a face that the kernel placed again where the face is now (`dec_normal_cad_sketches` stage 6, `in_1975`): their plane and what is drawn on it are put there in the scene too, so the drawing is
 * seen, picked and compared with the body where the body was made from it. Each drawn point of a sketch on a face is brought onto its plane along the plane's facing, so one drawn after the face moved, already there, stays.
 * Worked out each time, kept nowhere: the stored drawing is as it was drawn.
 */
function onFaces(scene: Scene, graph: KernelGraph, result: KernelResult): { scene: Scene; adrift: Record<string, "gone" | "turned" | "split">; doubts: Record<string, string> } {
  let parts: Record<string, Part> | null = null;
  const done = new Set<string>();
  const adrift: Record<string, "gone" | "turned" | "split"> = {};
  const doubts: Record<string, string> = {};
  const lose = (plane: Ref, how: "gone" | "turned" | "split"): void => { for (const p of Object.values(scene.parts)) if (p.origin === "drawn" && p.plane === plane && p.sketch) adrift[p.sketch] ??= how; };
  // (a gear has no sketch of its own to say its face is lost: its first step does)
  // (one with no step of its own, a flat gear, has no row: it is said by the gear, `adriftSaid`, and on the steps made from its outline)
  const loseGear = (plane: Ref, how: "gone" | "turned" | "split"): void => { for (const g of scene.gears ?? []) { if (g.plane !== plane) continue; const st = scene.steps.find((x) => x.params.gear === g.id); if (st) doubts[st.id] = GEAR_ADRIFT; else { adrift[g.id] = how; for (const x of scene.steps) if (x.parts.some((r) => r.startsWith(`d/${g.id}.`))) doubts[x.id] = GEAR_ADRIFT; } } };
  for (const r of result.ops) {
    if (!r.shift && !r.adrift && !r.doubt) continue;
    const on = (graph.ops.find((o) => o.id === r.id) as { on?: { plane: Ref; step: string } } | undefined)?.on;
    if (on && r.doubt) { // (the sketch's own row too, not only the step's: the sketches of that step alone, not every one drawn on the plane)
      const st = scene.steps.find((s) => s.id === on.step), of = st ? sketchesOfStep(scene, st) : [];
      for (const p of Object.values(scene.parts)) if (p.origin === "drawn" && p.plane === on.plane && p.sketch && of.includes(p.sketch)) doubts[`sk:${p.sketch}`] = r.doubt;
    }
    if (on && r.adrift) { lose(on.plane, r.adrift); loseGear(on.plane, r.adrift); }
    if (!r.shift) continue;
    const pl = on ? scene.parts[on.plane] : undefined;
    if (!on || !pl || pl.kind !== "plane" || done.has(pl.ref)) continue;
    done.add(pl.ref);
    const fwd = laterMotion(scene.steps, scene.steps.findIndex((s) => s.id === on.step), (b) => pl.body === b, false, pl.body); // (the kernel's answer is for the sketch as its step has it: taken through the moves of its body since)
    const n = normalOfPlane(pl), v = applyDir(fwd, r.shift as unknown as Vec3);
    const by = (v[0] * n[0] + v[1] * n[1] + v[2] * n[2]) * fwd.k;
    if (Math.abs(by) < 1e-7) continue;
    parts ??= { ...scene.parts };
    parts[pl.ref] = { ...pl, at: [pl.at[0] + n[0] * by, pl.at[1] + n[1] * by, pl.at[2] + n[2] * by] };
  }
  // a sketch on a face that no step is made from yet has no operation in the kernel: it goes where the body as it is now has the face of that name (one a step is made from was placed, or left, by the kernel above)
  const asked = new Set<string>(graph.ops.flatMap((o) => { const on = (o as { on?: { plane: Ref } }).on; return on ? [on.plane] : []; }));
  for (const pl of Object.values(scene.parts)) {
    if (pl.kind !== "plane" || pl.origin !== "drawn" || !pl.face || asked.has(pl.ref)) continue;
    const n = normalOfPlane(pl);
    // (a gear is not carried by the later moves of its body as a sketch on a face is: it is compared with the faces as those moves leave them, or a turn of the body read as a lost face)
    const gear = scene.gears?.find((g) => g.plane === pl.ref), first = gear ? scene.steps.findIndex((x) => x.params.gear === gear.id) : -1;
    const fwd = first < 0 ? NONE : laterMotion(scene.steps, first, (b) => pl.body === b, false, pl.body), facing = applyDir(fwd, n);
    // (the face in pieces, `dec_split_face_both_pieces`, as the kernel reads it: level, the sketch goes with them; else it has no one plane to go with and stays)
    const order = new Map(graph.ops.map((o, i) => [o.id, i]));
    let got = pl.faceCuts ? piecesOf(result.faceNames, pl.face, pl.faceCuts, order) : null;
    // (the piece it was drawn on first, told by what bounds it, `faceSide`, as the kernel tells it for a sketch a step is made from)
    const holder = result.faceNames?.find((q) => q.name === pl.face) ?? result.faceNames?.find((q) => q.also?.includes(pl.face!));
    const told = got && !got.unsure && pl.faceSide && !turnedBack(result.faceNames, pl.face, n, pl.at) ? pieceBeside(result.faceNames ?? [], result.edgeNames ?? [], pl.faceSide, pl.faceCuts!, holder, n) : null;
    if (told?.gone) { lose(pl.ref, "gone"); loseGear(pl.ref, "gone"); continue; }
    if (told?.pieces) got = { ...got!, faces: withHalves(result.faceNames ?? [], told.pieces, pl.faceCuts!, order) };
    const meant = told?.pieces ? told.pieces.find((q) => q === holder) ?? told.pieces[0] : undefined;
    const pieces = got?.faces ?? [];
    const height = (q: (typeof pieces)[number]): number => q.n[0]! * q.c[0]! + q.n[1]! * q.c[1]! + q.n[2]! * q.c[2]!;
    const doubt = (): void => { for (const p of Object.values(scene.parts)) if (p.origin === "drawn" && p.plane === pl.ref && p.sketch) doubts[`sk:${p.sketch}`] = `a cut added earlier in the history divided this face again: check which piece ${sketchLabel(p.sketch, scene)} is on`; };
    // (each piece judged by the triangles shown of it, where the plane kept its face's outline; a piece with no part of its own is judged by its box)
    const sidesIn = pl.faceOutline ? (m: (typeof pieces)[number]) => { const f = Object.values(scene.parts).find((q) => q.kind === "plane" && q.origin === "body" && q.stable === m.name); return sidesOf(f?.kind === "plane" ? outlineText(f.mesh, n) : undefined); } : undefined;
    const pick = got ? pieceUnder(got, n, drawnPoints(scene, pl), 1e-4, sidesIn) : null;
    if (pick?.apart || (!pick?.follow && pieces.some((q) => Math.abs(height(q) - height(pieces[0]!)) > 1e-4 || q.n.some((v, k) => Math.abs(v - pieces[0]!.n[k]!) > 1e-6)))) { lose(pl.ref, "split"); loseGear(pl.ref, "split"); continue; }
    if (pick?.stay) { doubt(); continue; }
    const renamed = turnedBack(result.faceNames, pl.face, n, pl.at); // (a pocket floor saved under its old name)
    const want = renamed ?? meant?.name ?? pl.face;
    const face = pick?.follow ? undefined : Object.values(scene.parts).find((f) => f.kind === "plane" && f.origin === "body" && f.stable === want);
    // (a face part shows one name, and this sketch's face may answer to it as another name only, or be a piece the part is not named after: then it is found among the kernel's names, the name itself first, as the kernel finds it)
    const kept = face ? undefined : pick?.follow ?? meant ?? result.faceNames?.find((q) => !q.kind && q.name === want) ?? result.faceNames?.find((q) => !q.kind && q.also?.includes(want)) ?? pieces[0];
    const there = face?.kind === "plane" ? { n: normalOfPlane(face), at: face.at } : kept ? { n: kept.n as Vec3, at: kept.c as Vec3 } : null;
    if (!there) { if (Object.values(scene.parts).some((f) => f.kind === "plane" && f.origin === "body" && !!f.stable)) { lose(pl.ref, "gone"); loseGear(pl.ref, "gone"); } continue; } // (the bodies have names and none is this face's)
    const fn = there.n;
    if (fn[0] * facing[0] + fn[1] * facing[1] + fn[2] * facing[2] < 1 - 1e-6) { lose(pl.ref, "turned"); loseGear(pl.ref, "turned"); continue; } // (a face that turned: the sketch stays where it was drawn)
    if (told?.unsure && !told.joined) for (const p of Object.values(scene.parts)) { if (p.origin === "drawn" && p.plane === pl.ref && p.sketch) doubts[`sk:${p.sketch}`] = `the cut has changed: check which piece ${sketchLabel(p.sketch, scene)} is on`; }
    else if (got?.unsure || pick?.follow) doubt();
    else if (renamed) for (const p of Object.values(scene.parts)) if (p.origin === "drawn" && p.plane === pl.ref && p.sketch) doubts[`sk:${p.sketch}`] = TURNED_BACK;
    if (fwd !== NONE) continue; // (the gear stands where it was placed: the move takes it along)
    const d = there.at[0] * n[0] + there.at[1] * n[1] + there.at[2] * n[2], by = d - (pl.at[0] * n[0] + pl.at[1] * n[1] + pl.at[2] * n[2]);
    if (Math.abs(by) < (face ? 1e-7 : 1e-4)) continue; // (the kernel's own numbers are not rounded as a part's are: a sketch already on the face is not moved by the difference)
    parts ??= { ...scene.parts };
    parts[pl.ref] = { ...pl, at: [pl.at[0] + n[0] * by, pl.at[1] + n[1] * by, pl.at[2] + n[2] * by] };
  }
  // The drawn corners of a sketch on a face lie in its plane, whether or not the plane was moved just now. When the project is made again (opened, or a step before it changed by its pencil) the plane goes to the
  // face as soon as it is made, and the commands that draw on it still put their corners where the face was when they were drawn: found on the plane already, the plane is not moved, and they stayed behind.
  for (const c of Object.values(parts ?? scene.parts)) {
    if (c.kind !== "corner" || c.origin !== "drawn" || !c.plane) continue;
    const pl = (parts ?? scene.parts)[c.plane];
    if (pl?.kind !== "plane" || pl.origin !== "drawn" || !pl.face) continue;
    const n = normalOfPlane(pl), k = (pl.at[0] - c.at[0]) * n[0] + (pl.at[1] - c.at[1]) * n[1] + (pl.at[2] - c.at[2]) * n[2];
    if (Math.abs(k) < 1e-6) continue; // (numbers rounded as they were drawn are not moved)
    parts ??= { ...scene.parts };
    parts[c.ref] = { ...c, at: [c.at[0] + n[0] * k, c.at[1] + n[1] * k, c.at[2] + n[2] * k] };
  }
  return { scene: parts ? { ...scene, parts } : scene, adrift, doubts };
}
function remembered(o: CompileOutcome, plain = false, without?: Readonly<Record<string, string>>, held?: Readonly<Record<string, readonly string[]>>, standing?: ReadonlySet<string>): CompileOutcome {
  settled.set(o.scene, { ...o.solve, scene: o.scene, moves: [] });
  if (plain) plainRounds.add(o.scene);
  if (without) leftOut.set(o.scene, without);
  if (held) heldBack.set(o.scene, held);
  if (standing) stoodBehind.set(o.scene, standing);
  return o;
}

/** The graph the kernel is given for a scene (the same as `compile` builds): for asking it something else of the same model, such as a mesh for a file. */
export function graphOf(scene: Scene): KernelGraph {
  const known = settled.get(scene);
  return buildGraph(withDerived((known ? { ...known, scene } : solveScene(scene)).scene), undefined, plainRounds.has(scene), leftOut.get(scene), heldBack.get(scene), stoodBehind.get(scene)).graph;
}

/** The sketch figures each of the given extrusions is made of now, as the text an unlinked step keeps (`dec_sketch_body_link`): the same as the graph asks the kernel, taken before anything else is changed. Steps that cannot be made are left out. */
export function frozenFigures(scene: Scene, ids: readonly string[]): Record<string, string> {
  const capture = new Map<string, string>();
  const known = settled.get(scene);
  buildGraph(withDerived((known ? { ...known, scene } : solveScene(scene)).scene), capture);
  const out: Record<string, string> = {};
  for (const id of ids) { const t = capture.get(id); if (t) out[id] = t; }
  return out;
}

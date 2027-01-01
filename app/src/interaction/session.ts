// A session: the history of the scene (every scene already compiled: solved, with body parts and derived faces), the selection, and what the pointer is over.
// This is the one object the app holds. Commands are checked against the whole scene, so a relation to a body corner or a drawing on a body face is valid
// (the gap noted in Handoff 084).
import { LOOKS_MOVED, anyLooked, looksJoined, looksMoved, looksTurned, reshuffles, wallPullSaid } from "./bodylooks.ts";
import { t } from "../shared/i18n.ts";
import { carriedByEdit, sketchesOverFaces, sketchesLeftBehind } from "./editcarry.ts";
import type { OverFace } from "./editcarry.ts";
import { seatedHoles, bodyGoneWith, holeState } from "../operation/holehost.ts";
import { holeOfStep } from "../operation/fasteners.ts";
import { adoptHoles, hardwareIn } from "./holeadopt.ts";
import { markPulls } from "./holecarry.ts";
import { plainError, canRepick, skippedNamed } from "./stepwords.ts";
import { suppressSaid } from "./suppress.ts";
import { ROWS } from "./rows.ts";
import { actionsFor } from "./actions.ts";
import { lookup, isLinked, figureRefs } from "../operation/scene.ts";
import { planeOfParts } from "../operation/part.ts";
import { structuralRelations } from "../operation/ownership.ts";
import type { Relation } from "../operation/scene.ts";
import { usedBySteps, TOOL_SKETCH } from "../operation/ownership.ts";
import { mateStatus, mateNamesDue } from "../operation/mates.ts";
import { MATE_LOST, MATE_UNSURE } from "./matewords.ts";
import { putMatesBack, solveStanding, projectOnMates, mateHolders } from "./mate.ts";
import { isExplosionStep, openExplosion } from "../operation/explosion.ts";
import { changeWords } from "./changewords.ts";
import { bodyLabel, stepLabel, stepRowName, stepsNamed } from "./panels.ts";
import { describedCommand } from "../operation/anchors.ts";
import type { Ref } from "../shared/ref.ts";
import type { Kernel } from "./engine.ts";
import { compile, registerOutcome, saidOf, solveScene } from "./engine.ts";
import type { CompileOutcome } from "./engine.ts";
import type { Command } from "../operation/commands.ts";
import { coneRetry } from "../operation/spiralretry.ts";
import { apply } from "../operation/commands.ts";
import { freezeNew } from "./linkstate.ts";
import { relinkRedrawn, lostRefs } from "./relinkline.ts";
import type { Vec3 } from "../math/vec.ts";
import type { History } from "../operation/history.ts";
import { newHistory, exec, undo, redo, goTo, toggleInsert, sceneAt, takeBack, putBack, undoOff, redoOn, lastDoneAt, drain, dropAhead } from "../operation/history.ts";
import type { Scene } from "../operation/scene.ts";
import type { Result } from "../shared/result.ts";
import { ok } from "../shared/result.ts";
import { settled as settledHistory } from "../operation/history.ts";
import { fromSettled, fromText, fromTextSteps, readsBody, toText } from "../operation/file.ts";
import type { About } from "../operation/file.ts";
import { emptyScene } from "../operation/scene.ts";
import type { Selection } from "./selection.ts";
import { goIn, afterClick } from "./groupsel.ts";
import { click as clickGrammar, initialClick } from "./selection.ts";
import type { ClickState } from "./selection.ts";
import { askThrough, askAll, canStayThrough, askingSteps, setsThrough, answerThrough, answeredScene, addsStep } from "../operation/throughcut.ts";
import { amend, movesSteps } from "../operation/history.ts";

export interface Session {
  readonly history: History;
  readonly click: ClickState;
  readonly hover: Ref | undefined;
  /** The compile result for the scene at the cursor (kernel result, step errors, solver reports). */
  readonly outcome: CompileOutcome;
  /** The last message worth showing ("2 of 3 here", an error), or null. */
  readonly message: string | null;
  readonly outcomeOf: (h: History) => CompileOutcome;
  /** the kernel answers later than it is asked (its own thread): what is shown is made again when the answer comes, and after an undo or redo */
  readonly lagging: boolean;
  /** steps just made while the kernel's answer was still to come: when it comes and one of them could not be made, it is taken back */
  /** the model as it was before a change that may leave a name or a Move elsewhere, while the answer is awaited (`looksSaid`) */
  readonly checkLooks?: { scene: Scene; reshuffled: boolean };
  /** The model at the end of the History, kept while it is rolled back (`goToCursor`). */
  readonly beforeRoll?: Scene;
  /** the same for the radius of a round wall pulled (`wallPullTold`) */
  readonly checkPull?: { before: Scene; body: string | undefined; part: boolean };
  readonly checkSteps?: string[];
  /** the steps that were in error before the change whose answer is awaited: one newly in error is said when the answer comes (`refresh`, `in_4151`) */
  readonly checkErrors?: string[];
  /** a sketch put on a face picked anew while the answer was awaited: taken back if the answer says the face did not take it (`interaction/repick.ts`) */
  readonly checkPlace?: { sketch: string; made: Command };
  /** extrusions made while the kernel's answer was still to come: whether they add a piece, join or cut is decided when it comes, from the volume and the number of bodies before (`in_412`: decided from the older answer they all read as joined, and a hole was kept as an addition) */
  readonly modeFrom?: { volume: number; count: number; extrudes: number };
  /** a step suppressed or unsuppressed while the kernel's answer was still to come (`dec_feature_history_rows`, `in_2704`): what it left unable to be made or hanging is said when the answer comes (`suppressTold`) */
  readonly awaitSuppress?: { id: string; name: string; on: boolean; before: Standing };
  /** what to do instead if one of those steps could not be made (an edit of the step that made a face, refused late: the prism the old way) */
  readonly fallback?: Command;
  /** the holes that were on a face before a change whose answer is still awaited: looked at again when it comes */
  readonly checkSeats?: string[];
  /** likewise the sketches that were over their face before it (`sketchesLeftBehind`) */
  readonly checkFaces?: OverFace[];
  /** the last command that was refused because it could not be done without breaking constraints: who tried (`culprits`: relation ids) and what it would have broken (`victims`) */
  /** constraints that already held when the same one was asked for: they flash green (`inv_constraint_uniformity`, `in_1103`) */
  readonly already?: string[];
  readonly conflict: { culprits: string[]; victims: string[]; /** what to do once the constraints in `victims` are deleted (the button "Delete constraint to proceed", `in_366`): the refused command itself */ retry?: Command; /** a move refused by the mates to bodies that were not selected: the same move of this body and every body mated to it, together (the button "Move the mated bodies with it", `in_2691` question 18 b, `dec_body_mates`; `in_2689`, `multi-base-part-cannot-move-with-mates`) */ together?: Command; /** a refused dimension, as a read-only one that follows the drawing (the button "Add as read-only", `in_3488` question 19) */ readOnly?: Command; /** `victims` only make something already true (a read-only dimension's padlock): red, with no button, since deleting them all is more than is needed */ implied?: true; /** parts of a refused step that are the problem (the edges that cannot take a fillet or chamfer of that size): they flash red (`in_266`) */ parts?: string[]; /** hard or fixed bodies whose hardness stopped the change: the constraint to delete is their hardness (`inv_constraint_uniformity`, `in_1087`): the body names */ soften?: string[] } | null;
  /** the sketch plane whose hidden sketch is shown while a tool sketches in it (`in_211`) */
  readonly reveal?: Ref | null;
  /** with `reveal`: the one sketch of that plane that is shown, when it was asked for by its body or its row (`in_1960`) */
  readonly revealSketch?: string | null;
  /** the sketch being drawn in and its plane (`dec_normal_cad_sketches` stage 1): what is drawn on that plane next belongs to it. Null when none is open: the next thing drawn begins a new one. */
  readonly sketchNow?: { id: string; plane: Ref } | null;
  /** the Part cutter is up: everything drawn is of this one cut, whichever face it is on (`dec_part_cutter`) */
  readonly cutSketch?: string;
}
const revealed = new WeakMap<Scene, Map<string, Scene>>();
/** The scene as it is worked on: with the hidden sketch of the plane being sketched in shown (`in_211`). One object for the same model and plane, so what is kept by scene stays kept. */
export function scene(s: Session): Scene {
  return withReveal(s, s.history.scene);
}
/** A scene with the session's shown sketch shown in it: the model, or the picture of an operation being dragged (`in_2009`: there the sketch was left out, so a sketch that was shown faded while a face was pulled and came back when it was let go). */
function withReveal(s: Session, base: Scene): Scene {
  if (!s.reveal) return base;
  const m = revealed.get(base) ?? new Map<string, Scene>();
  revealed.set(base, m);
  const key = s.revealSketch ? `${s.reveal}|${s.revealSketch}` : s.reveal;
  return m.get(key) ?? (m.set(key, { ...base, reveal: s.reveal, ...(s.revealSketch ? { revealSketch: s.revealSketch } : {}) }), m.get(key)!);
}
export const selection = (s: Session): Selection => s.click.selection;

/** The compile step and its cache: the outcome of the latest derive of each scene is kept beside the history, so the view shows errors and the kernel result without compiling twice. */
function makeCompiler(kernel: Kernel) {
  const cache = new WeakMap<Scene, CompileOutcome>();
  const derive = (sc: Scene): Scene => {
    const o = compile(sc, kernel);
    cache.set(o.scene, o);
    registerOutcome(o);
    return o.scene;
  };
  return { derive, outcomeOf: (h: History): CompileOutcome => cache.get(h.scene)! };
}
const wrap = (history: History, outcomeOf: (h: History) => CompileOutcome, lagging: boolean): Session => ({ history, click: initialClick(), hover: undefined, outcome: outcomeOf(history), message: null, outcomeOf, lagging, conflict: null });

export function createSession(kernel: Kernel, base: Scene = emptyScene()): Session {
  const c = makeCompiler(kernel);
  return wrap(newHistory(base, c.derive), c.outcomeOf, !!kernel.lagging);
}
/** A session from the text of a project file (see `operation/file.ts`), or why it cannot be opened. */
export function openSession(kernel: Kernel, text: string): Result<Session> {
  return drain(openSessionSteps(kernel, text));
}
/** `openSession` with a pause between commands, for a page that must go on drawing while it reads (`in_3097`). */
export function* openSessionSteps(kernel: Kernel, text: string): Generator<void, Result<Session>> {
  const c = makeCompiler(kernel);
  const h = yield* fromTextSteps(text, c.derive);
  return h.ok ? ok(wrap(h.value, c.outcomeOf, !!kernel.lagging)) : h;
}
/**
 * Whether a project has to be made again against the kernel's answers (`in_2100`): its kernel is on a thread of its own and its steps read the body (`readsBody`). Anywhere else `openSession` makes it, as it always did.
 */
export const needsKernelReplay = (kernel: Kernel, text: string): boolean => !!kernel.replay && readsBody(text);
/** A session from a project made again by the kernel's thread (`kernel.replay`): the scenes after each command are the thread's, this kernel makes the bodies of the scene shown. */
export function openReplayed(kernel: Kernel, text: string, snapshots: readonly Scene[], failed?: readonly (readonly [number, string])[]): Result<Session> {
  const c = makeCompiler(kernel);
  const h = fromSettled(text, snapshots, c.derive, failed);
  return h.ok ? ok(wrap(h.value, c.outcomeOf, !!kernel.lagging)) : h;
}
/** The session when the kernel's thread has made its history again (`History.unsettled`): its scenes replace the ones made here, if the commands are still the ones that were sent. */
export function settleSession(s: Session, text: string, snapshots: readonly Scene[]): Session | null {
  if (toText(s.history) !== text) return null;
  const h = settledHistory(s.history, snapshots);
  return h ? withHistory(s, h, s.message) : null;
}
/** The project as text. `extra` is written beside the model under its own names (`in_1083`: what the page knew when it was saved, for a file to send when something is to be looked into); opening a project ignores it. */
/**
 * The session as it would be saved with `c` done, for a tool in hand that keeps its work after each stroke (`dec_tool_drafts`): the command is put in the history with nothing worked out, so it costs no
 * rebuild of the model, and only its saved text is read. Null when there is no command, or it cannot be put.
 */
export function drafted(s: Session, c: Command | null): Session | null {
  if (!c) return null;
  const r = exec({ ...s.history, derive: (x) => x }, c);
  return r.ok ? { ...s, history: r.value } : null;
}
export const saveText = (s: Session, about?: About, extra?: Record<string, unknown>): string => {
  const text = toText(s.history, about);
  if (!extra) return text;
  try { return JSON.stringify({ ...JSON.parse(text), ...extra }); } catch { return text; }
};
/** A step that was made and then taken back by the answer (a refusal, a failed import) is not kept to be done again with redo: the redo would put the failing step into the history (`in_2680`). */
export function dropRedo(s: Session): Session {
  const h = s.history;
  if (h.inserting || h.cursor >= h.commands.length) return s;
  return withHistory(s, { ...h, commands: h.commands.slice(0, h.cursor), snapshots: h.snapshots.slice(0, h.cursor + 1) }, s.message);
}
function withHistory(s: Session, h0: History, message: string | null = null): Session {
  // a cut that asked whether it comes out of the far side has its answer written into the command that asked, once the kernel has said (`dec_feature_through_cut`)
  const h1 = throughAnswered(h0, s.outcomeOf(h0)) ?? h0;
  const h = piecesAnswered(h1, s.outcomeOf(h1)) ?? h1;
  // the selection keeps only parts that still exist
  return { ...s, history: h, outcome: s.outcomeOf(h), message, conflict: null, already: undefined, click: { ...s.click, selection: s.click.selection.filter((r) => r in h.scene.parts) } };
}
/**
 * The history with the kernel's answers about its cuts written in (`dec_feature_through_cut`, `in_2703`, `in_2704`): a cut that was made, or whose depth was changed, asks whether it comes out of the far side of
 * what it cuts (`askThrough`); when the kernel's answer for the model shown is here, the last command that asked for each such step is the same command with the answer in it (`amend`: not a step, nothing for
 * Ctrl+Z to see), so the file says which cuts stay through and replays to the same model. Null when there is nothing to write: no step is asking, the answer is still awaited, or it says nothing of them.
 */
export function throughAnswered(h: History, o: CompileOutcome | undefined): History | null {
  if (!o?.through || o.kernel?.stale) return null;
  let out: History | null = null;
  for (const id of askingSteps(h.scene)) {
    const answer = o.through[id];
    if (answer === undefined) continue;
    const now: History = out ?? h;
    let index = -1;
    for (let i = now.cursor - 1; i >= 0; i--) if (setsThrough(now.commands[i]!, id)) { index = i; break; }
    if (index < 0 || !setsThrough(now.commands[index]!, id, true)) continue; // (asked by nothing that is in the list: left as it is)
    let upto = now.commands.length;
    for (let i = index + 1; i < now.commands.length; i++) if (setsThrough(now.commands[i]!, id)) { upto = i; break; }
    const drop = addsStep(now.commands[index]!, id);
    const next = amend(now, index, answerThrough(now.commands[index]!, id, answer), (sc) => answeredScene(sc, id, answer, drop), upto, (c) => setsThrough(c, id));
    if (next !== now) out = next;
  }
  return out;
}

/**
 * The history with what the kernel found tells the pieces of a cut body apart written into the step that cut it (`pieces`): from then on each piece keeps its own name, however the cut is moved or resized.
 * So too how a step's figures stood on the body when it was made (`footing`, `compiler/footing.ts`).
 * Written into the last command that makes or sets the step, as `throughAnswered` writes (`amend`: not a step of its own). Null when there is nothing to write.
 */
export function piecesAnswered(h: History, o: CompileOutcome | undefined): History | null {
  if (!(o?.pieces || o?.footing) || o.kernel?.stale) return null;
  // ("Keep it" sets a step's `footing` too: what is written later goes into it, or made again it would bring the answered one back)
  const sets = (c: Command, id: string): boolean => (c.type === "batch" ? c.commands.some((x) => sets(x, id)) : (c.type === "addStep" && c.step.id === id) || (c.type === "setStepParams" && c.id === id) || (c.type === "keepChoice" && c.footing?.[id] !== undefined));
  let out: History | null = null;
  for (const [id, key, value] of [...Object.entries(o.pieces ?? {}).map(([id, v]) => [id, "pieces", v] as const), ...Object.entries(o.footing ?? {}).map(([id, v]) => [id, "footing", v] as const)]) {
    const now: History = out ?? h;
    if (now.scene.steps.find((x) => x.id === id)?.params[key] === value) continue;
    let index = now.cursor - 1;
    while (index >= 0 && !sets(now.commands[index]!, id)) index--;
    if (index < 0) continue;
    const written = (c: Command): Command => c.type === "batch" ? { ...c, commands: c.commands.map(written) } : c.type === "addStep" && c.step.id === id ? { ...c, step: { ...c.step, params: { ...c.step.params, [key]: value } } } : c.type === "setStepParams" && c.id === id ? { ...c, params: { ...c.params, [key]: value } } : c.type === "keepChoice" && key === "footing" && c.footing?.[id] !== undefined ? { ...c, footing: { ...c.footing, [id]: value } } : c;
    const patch = (sc: Scene): Scene => (sc.steps.some((x) => x.id === id && x.params[key] !== value) ? { ...sc, steps: sc.steps.map((x) => (x.id === id ? { ...x, params: { ...x.params, [key]: value } } : x)) } : sc);
    const next = amend(now, index, written(now.commands[index]!), patch, now.commands.length, (c) => sets(c, id));
    if (next !== now) out = next;
  }
  return out;
}

/** The relations a command adds or changes (the ones that "tried" if it cannot be done). */
function relationsOf(c: Command): string[] {
  if (c.type === "addRelation") return [c.relation.id];
  if (c.type === "lapseRelations" || c.type === "restoreRelations") return c.ids;
  if (c.type === "setRelationValue" || (c.type === "linkRelation" && c.expr !== null)) return [c.id];
  if (c.type === "batch") return c.commands.flatMap(relationsOf);
  return [];
}
/** The parts a command changes or ties together. */
function partsOf(c: Command): string[] {
  if (c.type === "movePart" || c.type === "setRadius" || c.type === "setSpline") return [c.ref];
  if (c.type === "addRelation") return [...c.relation.parts];
  if (c.type === "batch") return c.commands.flatMap(partsOf);
  return [];
}
const conflictsOf = (o: CompileOutcome): { planes: string[]; ids: string[] } => ({
  planes: o.solve.planes.filter((p) => p.status === "conflict").map((p) => p.plane),
  ids: o.solve.planes.flatMap((p) => p.conflicts),
});

/** The commands that put the standing mates back, one at a time (each may move what the next rests on); empty when none is off or one cannot be put back. */
/** What is said when standing mates cannot all hold: which ones (`in_329`). */
const atOddsMessage = (scene: Scene, ids: readonly string[], change: string, hard?: string): string => {
  const names = mateStatus(scene).filter((m) => ids.includes(m.id)).map((m) => {
    const rel = scene.relations.find((r) => r.id === m.id);
    const bodies = (rel?.parts ?? []).filter((q) => scene.parts[q]?.kind === "body").map((q) => bodyLabel(scene, q));
    return `${m.mode.replace(/([A-Z])/g, " $1").toLowerCase()}${bodies.length === 2 ? ` between ${bodies[0]} and ${bodies[1]}` : ""}`;
  });
  const What = change[0]!.toUpperCase() + change.slice(1);
  if (hard) return `${What} would put the bodies of these standing mates into ${hard} where they hold: hard bodies do not go into each other. Take one of the mates away, or move the hard body first: ${names.join("; ")}`;
  return `${What} would leave these standing mates unable to hold at once: ${names.join("; ")}. Take one of them away or change it first, or change something else`;
};
function standingFixes(h: History, stale: (h: History) => boolean): { fixes: Command[]; atOdds: string[]; hard?: string } {
  // all the standing mates solved together first (`in_329`); the ones put back one at a time (`in_321`) only if that did not hold
  const sol = solveStanding(h.scene);
  if (sol.atOdds.length) return { fixes: [], atOdds: sol.atOdds, ...(sol.hard ? { hard: sol.hard } : {}) };
  if (sol.commands.length) {
    const batch: Command = { type: "batch", commands: sol.commands };
    const r = exec(h, batch);
    // (checked against the faces after it, unless the kernel has not answered for them yet: the solver has already checked its own numbers, and the browser's answer for the new steps is a moment away)
    if (r.ok && (stale(r.value) || !mateStatus(r.value.scene).some((m) => m.standing && m.state === "off" && !m.guess))) return { fixes: [batch], atOdds: [] };
  }
  const out: Command[] = [];
  let cur = h;
  for (let k = 0; k < 8; k++) {
    const back = putMatesBack(cur.scene, undefined, true);
    if (!back) break;
    const r = exec(cur, back.command);
    if (!r.ok) return { fixes: [], atOdds: [] };
    out.push(back.command);
    cur = r.value;
  }
  return { fixes: putMatesBack(cur.scene, undefined, true) ? [] : out, atOdds: [] };
}
/**
 * Do a command. A command that cannot be done is refused and changes nothing: its reason is in `message`; and one that cannot be done without breaking constraints that were
 * holding says which (`conflict`): the ones it tried to change, and the ones it would have broken, so the view can show them.
 */
/** The kinds of the constraints `ids`, by the names their buttons have: never by their ids. */
const kindsOf = (scene: Scene, ids: readonly string[]): string => [...new Set(ids.map((id) => { const kind = scene.relations.find((x) => x.id === id)?.kind ?? "constraint"; return kind === "mate" ? "Mate" : ROWS.find((q) => q.id === kind)?.label ?? kind; }))].join(", ");
/** What the constraints named in a refusal are, in words: their kinds (a mate, Concentric, Tangent...) and how many, so the refusal says what flashes (`inv_constraint_uniformity`: it always makes itself known). */
function wordsOf(scene: Scene, ids: readonly string[], colour = ""): string {
  const names = [...new Set(ids.map((id) => { const r = scene.relations.find((x) => x.id === id); return !r ? "a constraint" : r.kind === "mate" ? "the mate" : `the ${ROWS.find((q) => q.id === r.kind)?.label ?? r.kind} constraint`; }))];
  const many = ids.length;
  const flash = many > 1 ? (colour === "green" ? ` (${many} flash green)` : colour === "red" ? ` (${many} flash red)` : ` (${many} flash)`) : colour === "green" ? " (it flashes green)" : colour === "red" ? " (it flashes red)" : " (it flashes)";
  return `${names.slice(0, 3).join(", ")}${flash}`;
}
/**
 * The constraints a command would add that already hold exactly as asked (`inv_constraint_uniformity`, `in_1103`): the same kind between the same parts with the same number, or a mate that is made and true. Nothing is added a second time: it is said, and the constraint that is there flashes green.
 * Empty when the command is anything else, or does anything more than add them.
 */
function alreadyApplied(scene: Scene, c: Command): string[] {
  const list = c.type === "batch" ? c.commands : [c];
  const adds = list.flatMap((x) => (x.type === "addRelation" ? [x.relation] : []));
  if (!adds.length) return [];
  const key = (r: { parts: readonly string[] }) => JSON.stringify([...r.parts].sort());
  const found = adds.map((a) => scene.relations.find((r) => r.kind === a.kind && key(r) === key(a) && JSON.stringify(r.params ?? null) === JSON.stringify(a.params ?? null) && JSON.stringify(r.faces ?? null) === JSON.stringify(a.faces ?? null) /* (a mate kept or picked again records other names) */ && ((r.value ?? null) === (a.value ?? null) || !!r.driven /* (a read-only dimension follows the drawing: the number it was made at says nothing) */)));
  if (found.some((f) => !f)) return [];
  const mates = found.every((f) => f!.kind === "mate");
  if (mates) { const state = mateStatus(scene); if (!found.every((f) => state.find((m) => m.id === f!.id)?.state === "ok")) return []; } // (a mate that is made and true moves nothing: whatever else the command does is nothing)
  else if (list.some((x) => x.type !== "addRelation" && !(x.type === "removeRelation" && found.some((f) => f!.id === x.id)) && !(x.type === "batch" && x.commands.length === 0))) return []; // (a sketch constraint is only "already" when it is all the command does)
  return [...new Set(found.map((f) => f!.id))];
}
/** The dimension a command adds (alone, or with the moves that go with an arc's radius), or null: what can be added as read-only when it clashes. */
function dimensionAdded(c: Command): Relation | null {
  const list = (x: Command): Command[] => (x.type === "batch" ? x.commands.flatMap(list) : [x]);
  const all = list(c);
  if (all.some((x) => x.type === "removeRelation" || x.type === "addPart" || x.type === "addStep" || x.type === "removeStep" || x.type === "setStepParams" /* (Link and Unlink make a lock of their own: not a dimension the person added) */ || x.type === "linkRelation")) return null;
  const adds = all.flatMap((x) => (x.type === "addRelation" ? [x.relation] : []));
  return adds.length === 1 && adds[0]!.value !== undefined && adds[0]!.locked !== false && adds[0]!.kind !== "mate" ? adds[0]! : null;
}
/** The command that adds a dimension as read-only, at what the parts measure now (`dec_feature_driven_dimensions`, `in_3488` question 19); null when they cannot be measured. */
function asReadOnly(scene: Scene, rel: Relation): Command | null {
  const v = actionsFor(scene, rel.parts).find((a) => a.id === rel.kind && a.dimensional)?.measure();
  return v === null || v === undefined ? null : { type: "addRelation", relation: { ...rel, value: Math.round(v * 1e6) / 1e6, locked: false, driven: true } };
}
/** The constraints that make `id` already true: each one without which it would not be (they are shown red, `in_3488` question 19). The joins of an outline are left out, as they are wherever constraints are shown. */
function impliedBy(scene: Scene, id: string): string[] {
  const get = lookup(scene);
  const planeOf = (r: Relation): Ref | undefined => planeOfParts(get, r.parts)?.ref;
  const mine = scene.relations.find((r) => r.id === id);
  if (!mine) return [];
  const plane = planeOf(mine), rels = scene.relations.filter((r) => planeOf(r) === plane);
  if (rels.length > 80) return []; // (one solve each: a very large sketch says it in words alone)
  const hidden = structuralRelations(scene);
  return rels.filter((r) => r.id !== id && r.locked !== false && r.kind !== "arcEnds" && !hidden.has(r.id))
    .filter((r) => !solveScene({ ...scene, relations: rels.filter((x) => x !== r) }).planes.some((p) => p.redundant.includes(id))).map((r) => r.id);
}
/** The ids of the steps a command adds. */
const stepsOf = (c: Command): string[] => (c.type === "addStep" ? [c.step.id] : c.type === "batch" ? c.commands.flatMap(stepsOf) : []);

/**
 * The fillets, chamfers and hollows whose size this command changes, of those that were made: one that the new size leaves unable to be made is refused as at its creation, and keeps the size it had
 * (`solid-4`, `in_3176` question 7). It was committed, red, and the round gone. A size that still makes a shape is kept (`in_2691`).
 */
const resized = (s: Session, c: Command): string[] => (c.type === "batch" ? c.commands.flatMap((x) => resized(s, x)) : (c.type === "setStepParams" || c.type === "linkParam") && s.history.scene.steps.some((x) => x.id === c.id && (x.type === "edgeMod" || x.type === "hollow")) && !s.outcome.errors[c.id] && !s.outcome.skipped?.[c.id] ? [c.id] : []);

/**
 * A step's numbers set again let go of the formula of each number written (`dec_named_parameters` point 6), and a step opened again writes them all, also those nobody touched: a depth tied to `wall + 1` was a plain
 * number after the pencil and Enter. So the command says which stay tied (`keep`): a tied number written as the step has it, unless the person gave it (`typed`: the number it has, typed as a plain one, lets it go,
 * as in its box of the History list). What is kept is written as the step has it, not as a rounded copy. A depth both ways goes as far each way whatever its sign, so there another sign is no change.
 */
function keepingLinks(scene: Scene, c: Command, typed: readonly string[]): Command {
  if (c.type === "batch") { const commands = c.commands.map((x) => keepingLinks(scene, x, typed)); return commands.every((x, i) => x === c.commands[i]) ? c : { ...c, commands }; }
  if (c.type !== "setStepParams" || c.keep) return c;
  const st = scene.steps.find((x) => x.id === c.id);
  if (!st?.links) return c;
  const same = (k: string): boolean => { const was = Number(st.params[k]), now = Number(c.params[k]); return Math.abs(was - now) <= 1e-6 || (k === "depth" && Number(c.params.both) === 1 && Math.abs(was + now) <= 1e-6); };
  const keep = Object.keys(st.links).filter((k) => k in c.params && !typed.includes(k) && same(k));
  return { ...c, params: { ...c.params, ...Object.fromEntries(keep.map((k) => [k, st.params[k]!])) }, keep };
}

/** What flashes red when a step is refused and no constraint is to blame: the parts of the step the kernel found cannot take it (the edges of a fillet or chamfer), else all of its parts (`in_266`). */
function stepProblem(before: Session, after: Session, stepId: string): { culprits: string[]; victims: string[]; parts: string[] } | null {
  const st = after.history.scene.steps.find((x) => x.id === stepId) ?? before.history.scene.steps.find((x) => x.id === stepId);
  if (st?.type !== "edgeMod") return null;
  const parts = after.outcome.problems?.[stepId] ?? st.parts;
  return parts.length ? { culprits: [], victims: [], parts: [...parts] } : null;
}
/**
 * The constraints that held a move back (`in_366`): the corners the command moved that the solver put somewhere else. They are the ones that tie the moved parts to parts that did not move.
 * One answer for every way to move something (the Move tool on a figure or a vertex, a typed number, the preview of either), so none refuses without saying why.
 */
function heldBy(before: Scene, c: Command, after: Scene): string[] {
  const list = c.type === "batch" ? c.commands : [c];
  if (!list.some((x) => x.type === "transformFigure") || list.some((x) => x.type === "addRelation" || x.type === "removeRelation" || x.type === "setRelationValue")) return [];
  const raw = apply(before, c);
  if (!raw.ok) return [];
  const far = (a: Vec3, b: Vec3) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) > 1e-3;
  const moved = new Set<string>();
  const held = new Set<string>();
  for (const [ref, p] of Object.entries(raw.value.parts)) {
    const was = before.parts[ref as Ref];
    if (p.kind !== "corner" || was?.kind !== "corner" || !far(p.at, was.at)) continue;
    moved.add(ref);
    const got = after.parts[ref as Ref];
    if (got?.kind === "corner" && far(p.at, got.at)) held.add(ref);
  }
  if (!held.size) return [];
  // a line or circle goes with its corners
  const goes = new Set<string>(moved);
  const near = new Set<string>(held);
  for (const q of Object.values(after.parts)) {
    if (q.kind === "line") { if (moved.has(q.a) && moved.has(q.b)) goes.add(q.ref); if (held.has(q.a) || held.has(q.b) || (q.center && held.has(q.center))) near.add(q.ref); }
    if (q.kind === "circle") { if (moved.has(q.center)) goes.add(q.ref); if (held.has(q.center)) near.add(q.ref); }
  }
  return after.relations.filter((r) => r.locked !== false && r.kind !== "arcEnds" && r.parts.some((x) => near.has(x)) && r.parts.some((x) => !goes.has(x))).map((r) => r.id);
}
/** A circle's new radius that the solver put back (a locked diameter or radius holds it): the constraints that hold it, so it is refused as a held move is, and does not stay in the history as a step that did nothing (`in_2913`, the page check of the linked wall's lock). */
function heldRadius(before: Scene, c: Command, after: Scene): string[] {
  const list = c.type === "batch" ? c.commands : [c];
  if (list.some((x) => x.type === "addRelation" || x.type === "removeRelation" || x.type === "setRelationValue")) return [];
  const held = new Set<string>();
  for (const x of list) {
    if (x.type !== "setRadius") continue;
    const was = before.parts[x.ref], got = after.parts[x.ref];
    if (was?.kind !== "circle" || got?.kind !== "circle" || Math.abs(was.radius - x.radius) < 1e-9 || Math.abs(got.radius - x.radius) < 1e-3) continue;
    for (const r of after.relations) if (r.locked !== false && (r.kind === "diameter" || r.kind === "radius") && r.parts.length === 1 && r.parts[0] === x.ref) held.add(r.id); // (only a locked size of that circle: other constraints may move a radius on purpose)
  }
  return [...held];
}
/**
 * The sketch of what a command draws (`dec_normal_cad_sketches` stage 1, `in_1960`): every corner, line and circle a command adds to a plane is marked with the sketch that is open on that plane; if none is, or the
 * open one is on another plane, a new sketch begins there. The mark is put in the command itself, so the history, undo and a saved file hold it. Parts made another way (a gear's outline, a repeat's copies) have none.
 * What a tool draws for itself (`tool`) joins no open sketch and begins sketches marked as the tool's (`TOOL_SKETCH`, `in_3323`).
 */
function inSketch(s: Session, c: Command, tool = false): { c: Command; now: Session["sketchNow"] } {
  let now = tool ? null : s.sketchNow ?? null;
  const prefix = tool ? TOOL_SKETCH : "k_";
  let top = -1; // (the highest number a sketch has, found only if a new one is needed)
  const fresh = (): string => {
    // (gone back to an earlier step, the scene has no sketch of the steps after it: the scene at the end is looked through too, or two sketches got one id)
    const end = s.history.cursor < s.history.commands.length ? s.history.snapshots[s.history.commands.length] : undefined;
    if (top < 0) { top = 0; for (const p of [...Object.values(s.history.scene.parts), ...Object.values(end?.parts ?? {})]) { if (p.sketch?.startsWith(prefix)) top = Math.max(top, Number(p.sketch.slice(prefix.length)) || 0); } }
    return `${prefix}${String(++top).padStart(3, "0")}`;
  };
  const walk = (x: Command): Command => {
    if (x.type === "batch") { const list = x.commands.map(walk); return list.some((y, i) => y !== x.commands[i]) ? { ...x, commands: list } : x; }
    if (x.type === "addProjection") { // (a reference projection is of the sketch that is open on its plane, as what is drawn there is, `dec_feature_project_edges`)
      if (x.record.sketch) return x;
      if (!now || now.plane !== x.record.plane) now = { id: fresh(), plane: x.record.plane };
      return { ...x, record: { ...x.record, sketch: now.id } };
    }
    if (x.type === "addText") { // (a text is of the sketch that is open on its plane, as what is drawn there is, `dec_feature_text`)
      if (x.record.sketch) return x;
      if (!now || now.plane !== x.record.plane) now = { id: fresh(), plane: x.record.plane };
      return { ...x, record: { ...x.record, sketch: now.id } };
    }
    if (x.type !== "addPart") return x;
    const p = x.part;
    if (p.origin !== "drawn" || !p.plane || p.sketch || (p.kind !== "corner" && p.kind !== "line" && p.kind !== "circle") || ("derived" in p && p.derived)) return x;
    if (!tool && s.cutSketch) now = { id: s.cutSketch, plane: p.plane };
    else if (!now || now.plane !== p.plane) now = { id: fresh(), plane: p.plane };
    return { ...x, part: { ...p, sketch: now.id } };
  };
  return { c: walk(c), now };
}

/** What is said when a change takes away the edge of the body a constraint was to (`in_309`); the change stays. */
const lostSaid = (lost: readonly string[]): string => `a constraint to an edge of the body has lost it (${lost.join(", ")}): no edge looks like it now; it holds nothing until the body is as it was`;
const GEAR_LOST = "a gear was placed on a face that is gone or faces another way: it stays where it was. Press Pick again on Gear outline in the History";
/** What is said of the sketches on a face that a change took away or turned (`in_1978`): one sentence for several (`in_2689`). */
function adriftSaid(all: readonly (readonly [string, string])[]): string {
  const gear = (k: string): boolean => k.startsWith("g_"); // (a flat gear is listed by its id, `compiler/compile.ts`: its row is `repick.ts`'s)
  if (all.some(([k]) => gear(k))) { const rest = all.filter(([k]) => !gear(k)); return [GEAR_LOST, ...(rest.length ? [adriftSaid(rest)] : [])].join("; "); }
  const name = (k: string): string => `Sketch ${Number(k.replace(/^\D+/, "")) || k}`;
  // (a face cut into pieces that are not level has its own words, `dec_split_face_both_pieces`)
  const divided = all.filter(([, how]) => how === "split").map(([k]) => `${name(k)} was drawn on a face of the body that is now in pieces that are not level: it stays where it was drawn and no longer follows the body`);
  const adrift = all.filter(([, how]) => how !== "split");
  if (divided.length) return [...divided, ...(adrift.length ? [adriftSaid(adrift)] : [])].join("; ");
  if (adrift.length > 1) { const names = adrift.map(([k]) => name(k)); return `${names.slice(0, -1).join(", ")} and ${names.at(-1)} were drawn on faces of the body that are gone or face another way now: they stay where they were drawn and no longer follow the body`; }
  return adrift.map(([k, how]) => (how === "gone" ? `${name(k)} was drawn on a face of the body that is gone: it stays where it was drawn and no longer follows the body` : `${name(k)} was drawn on a face of the body that faces another way now: it stays where it was drawn and no longer follows the body`)).join("; ");
}
/** The mates a change left without a face, or newly unsure which face they are on (`dec_stable_references`: never silently): what is said, and which flash. */
function mateDoubts(before: Scene, after: Scene): { message: string; ids: string[] } | null {
  const now = mateStatus(after);
  if (!now.some((m) => m.state === "lost" || m.unsure)) return null;
  const was = new Map(mateStatus(before).map((m) => [m.id, m]));
  const lost = now.filter((m) => m.state === "lost" && was.has(m.id) && was.get(m.id)!.state !== "lost");
  const unsure = now.filter((m) => m.state !== "lost" && m.unsure && was.has(m.id) && !was.get(m.id)!.unsure);
  return lost.length || unsure.length ? { message: lost.length ? MATE_LOST : MATE_UNSURE, ids: [...lost, ...unsure].map((m) => m.id) } : null;
}
/** What is said of the mates that were true and are not after a change (`in_315`); the change stays. */
const matesOffSaid = (off: ReturnType<typeof mateStatus>): string => {
  if (off.some((m) => m.state === "lost")) return MATE_LOST;
  const why = off.map(() => "the bodies have come apart").join(", ");
  return off.length === 1 ? `a mate is no longer true (${why}): "Put the mates back" in the ⋯ menu makes them again` : `${off.length} mates are no longer true (${why}): "Put the mates back" in the ⋯ menu makes them again`;
};
/** What is said of the steps made before that a change leaves unable to be made (`in_1365`). */
const cannotBeMadeSaid = (scene: Scene, broke: readonly string[], outcome: Session["outcome"]): string => broke.length && broke.every((id) => outcome.passed?.includes(id)) ? skippedNamed(scene, broke, outcome.errors[broke[0]!]!, true) : lostALine(scene, broke) ? `${stepRowName(scene, broke[0]!)} has lost a line of its sketch: open the sketch and draw it again there, Unlink the body, or undo` : `${broke.map((id) => stepRowName(scene, id)).join(", ")} cannot be made any more: ${plainError(outcome.errors[broke[0]!], scene)}; undo takes the change back`;
/** Whether the first of these is a linked extrusion with a line of its sketch gone (`relinkline.ts`). */
const lostALine = (scene: Scene, broke: readonly string[]): boolean => { const st = scene.steps.find((x) => x.id === broke[0]); if (st?.type !== "extrude" || !isLinked(st)) return false; const lost = lostRefs(scene), refs = figureRefs(st); return refs.some((r) => lost.has(r)) && !refs.every((r) => lost.has(r)); }; // (all of its figure gone: there may be no sketch left to draw in, so the plain sentence with undo is said, `in_4151`)
/** A step that was there before the command and is now only left out, the rest built (`dec_skip_broken_step`): such a change is not refused or taken back, it is made and the step is said. A step the command makes (`own`) is not: it is refused as any that cannot be made. */
const onlySkipped = (o: Session["outcome"], id: string, own: readonly string[]): boolean => !!o.passed?.includes(id) && !own.includes(id);

/** What stood before a step was suppressed or unsuppressed, to tell what the change newly left unable to be made or hanging (`suppressTold`). */
export interface Standing { errors: string[]; skipped: Record<string, string>; lost: string[]; adrift: string[]; matesOff: string[] }
export const standingOf = (s: Session): Standing => ({ errors: Object.keys(s.outcome.errors), skipped: { ...(s.outcome.skipped ?? {}) }, lost: [...(s.outcome.lost ?? [])], adrift: Object.keys(s.outcome.adrift ?? {}), matesOff: mateStatus(s.history.scene).filter((m) => m.state !== "ok").map((m) => m.id) });
/**
 * What is said of a step suppressed or unsuppressed (`dec_feature_history_rows`, `in_2704`), on the session the change gave (`out`): the step's name and how many later steps it newly left unable to be made,
 * and after it what the change left hanging, which is never dropped: a constraint that lost its edge, a sketch whose face is gone, a mate that is no longer true (they flash, as after any change), or whatever
 * else the change itself said. `before` is what stood before the change. While the kernel's answer is still to come (the page) the count is not known: the plain sentence is said and the session remembers to
 * say the rest when the answer comes (`refresh`); `late` is that second saying, which changes nothing when there is nothing to add.
 */
export function suppressTold(before: Standing, out: Session, what: { id: string; name: string; on: boolean }, late: { prior: string | null } | null = null): Session {
  const last = out.history.commands[out.history.cursor - 1];
  const mine = (c: Command | undefined): boolean => !!c && (c.type === "batch" ? c.commands.some(mine) : c.type === "suppressStep" && c.id === what.id && c.on === what.on);
  if (!mine(last)) return { ...out, awaitSuppress: undefined }; // (taken back, or something else was done since: nothing of it is said)
  const failed = [...Object.keys(out.outcome.errors), ...Object.keys(out.outcome.skipped ?? {})];
  const broke = what.on ? new Set(failed.filter((k) => !before.errors.includes(k) && !(k in before.skipped))).size : 0;
  // what the change itself said, other than the count of steps said here in the suppress's own words
  const own = [late?.prior ?? null, cannotBeMadeSaid(out.history.scene, Object.keys(out.outcome.errors).filter((k) => !before.errors.includes(k)), out.outcome), leftOutSaid(before.skipped, out.outcome.skipped, out.history)];
  let extra = out.message && !own.includes(out.message) ? out.message : null;
  let conflict = out.conflict;
  if (out.outcome.kernel?.stale) return { ...out, ...(late ? {} : { message: extra ? `${suppressSaid(what.name, what.on, 0)}. Also: ${extra}` : suppressSaid(what.name, what.on, 0) }), awaitSuppress: { id: what.id, name: what.name, on: what.on, before } }; // (the answer is still to come: the rest is said when it is here)
  if (!extra) { // (nothing was said of them: the answer came after the change, or the count stood in the way)
    const spent = usedBySteps(out.history.scene);
    const lost = (out.outcome.lost ?? []).filter((id) => !before.lost.includes(id)).filter((id) => { const mineOf = (out.history.scene.relations.find((r) => r.id === id)?.parts ?? []).filter((r) => r.startsWith("d/")); return !(mineOf.length && mineOf.every((r) => spent.has(r as Ref))); });
    const adrift = Object.entries(out.outcome.adrift ?? {}).filter(([k]) => !before.adrift.includes(k));
    const off = mateStatus(out.history.scene).filter((m) => m.state !== "ok" && !before.matesOff.includes(m.id));
    const said = [lost.length ? lostSaid(lost) : "", adrift.length ? adriftSaid(adrift) : "", off.length ? matesOffSaid(off) : ""].filter((x) => x);
    if (said.length) extra = said.join("; ");
    const flash = [...lost, ...off.map((m) => m.id)];
    if (flash.length && !conflict) conflict = { culprits: lost, victims: flash };
  }
  if (late && !broke && !extra) return { ...out, awaitSuppress: undefined };
  const base = suppressSaid(what.name, what.on, broke);
  return { ...out, awaitSuppress: undefined, conflict, message: extra ? `${base}. Also: ${extra}` : base };
}
/**
 * The holes of the Fastener tool that a change may leave buried or floating (`dec_fastener_holes_follow_face`): those on a face now. None when the change only adds to the history (a later cut may take the face away
 * on purpose; only a push / pull outward covers a hole), nor for one whose face is changed by a cut made after it.
 */
function seatsToWatch(s: Session, c: Command): string[] {
  const list = (x: Command): Command[] => (x.type === "batch" ? x.commands.flatMap(list) : [x]);
  const all = list(c);
  const added = all.flatMap((x) => (x.type === "addStep" ? [x.step] : []));
  if (added.length && !added.some((st) => st.type === "pushPull" && Number(st.params.depth) > 0)) return [];
  const steps = s.history.scene.steps;
  const cutting = (id: string): number => { const i = steps.findIndex((x) => x.id === id), st = steps[i]; return st && (st.params.mode === "cut" || (st.type === "pushPull" && Number(st.params.depth) < 0)) ? i : -1; };
  const edited = all.flatMap((x) => (x.type === "setStepParams" ? [cutting(x.id)] : []));
  const seated = seatedHoles(s.history.scene);
  return edited.length && edited.every((i) => i >= 0) ? seated.filter((id) => steps.findIndex((x) => x.id === id) > Math.min(...edited)) : seated;
}
const LEFT_BEHIND = "a sketch drawn on a face is no longer over that face: the face moved and the sketch stayed where it was. Check what was made from it, or undo";
/** Whether a command changes what is there already (and so may move a face): anything but drawing and adding steps, and a push / pull, which is a step that moves one. */
const changesShapes = (c: Command): boolean => (c.type === "batch" ? c.commands.some(changesShapes) : c.type === "addStep" ? c.step.type === "pushPull" : c.type !== "addPart");
/** What is said of the holes that were on a face and are not now, or null: the worst of what happened to them (`holeState`). */
function unseatedSaid(watched: readonly string[], now: Scene): string | null {
  if (!watched.length || !Object.values(now.parts).some((p) => p.kind === "plane" && p.origin === "body")) return null;
  const on = new Set(seatedHoles(now));
  const off = watched.filter((id) => !on.has(id) && now.steps.some((x) => x.id === id && !x.suppressed && !bodyGoneWith(now, x)));
  if (!off.length) return null;
  const how = off.map((id) => ({ id, state: holeState(now, id) }));
  const lost = how.filter((h) => h.state?.state !== "open").length;
  if (lost) return lost === 1 ? "a hole is no longer on a face of the body: it is buried or floating. Take it out of the History list and cut it again, or undo" : t("{0} holes are no longer on a face of the body: they are buried or floating. Take them out of the History list and cut them again, or undo", lost);
  // (material added over a hole runs the hole on up through it: what had a seat under the face now has it that much deeper)
  for (const h of how) {
    const st = now.steps.find((x) => x.id === h.id)!, kind = holeOfStep(st)!.kind, depth = Math.round((h.state as { depth: number }).depth * 100) / 100;
    if (kind === "countersunk") return t("a countersink is now {0} mm under the face. Take the hole out of the History list and cut it again, or undo", depth);
    if (kind === "counterbore") return t("a counterbore is now {0} mm under the face: a screw head in it sits that much deeper. Take the hole out of the History list and cut it again, or undo", depth);
    if (kind === "nutPocket") return t("a nut pocket is now {0} mm under the face. Take the hole out of the History list and cut it again, or undo", depth);
    if (hardwareIn(now, h.id)) return t("the screw or washer in a hole is now {0} mm under the face. Take the hole out of the History list and cut it again, or undo", depth);
  }
  return how.length === 1 ? "a hole now runs up through the new material: it is longer than it was cut" : t("{0} holes now run up through the new material: they are longer than they were cut", how.length);
}
/** What is said of a hole that was buried already (an older file) when the body it is in is changed, or null. */
function stillBuriedSaid(before: Scene, now: Scene): string | null {
  const volumeAt = (s: Scene, at: readonly number[]): number => Object.values(s.parts).reduce((a, p) => a + (p.kind === "body" && p.bbox && [0, 1, 2].every((k) => at[k]! >= p.bbox!.min[k]! - 1e-3 && at[k]! <= p.bbox!.max[k]! + 1e-3) ? (p.volume ?? 0) : 0), 0);
  const n = now.steps.filter((st) => { const hole = st.suppressed ? null : holeOfStep(st); return !!hole && holeState(now, st.id)?.state === "buried" && holeState(before, st.id)?.state === "buried" && Math.abs(volumeAt(before, hole.at) - volumeAt(now, hole.at)) > 1e-3; }).length;
  if (!n) return null;
  return n === 1 ? "a hole in this body is buried under its face, and was before this change. Take it out of the History list and cut it again" : t("{0} holes in this body are buried under its face, and were before this change. Take them out of the History list and cut them again", n);
}
/** What is said when a change leaves a round or a chamfer with nothing to be made on (`in_2050`): it is left out, the change stays; null when none is newly so. */
/** The commands that change the numbers of steps that are already made: what they do to the steps after is said when the answer comes. */
const EDITS = new Set<string>(["setStepParams", "linkParam", "setParameter", "removeParameter", "moveSteps" /* (a step moved in the list makes no step either, and the steps after it are made again, `dec_feature_history_rows`, `in_2705`) */]);
function leftOutSaid(before: Record<string, string> | undefined, now: Record<string, string> | undefined, h: History): string | null {
  const ids = Object.keys(now ?? {}).filter((id) => !(id in (before ?? {})));
  if (!ids.length) return null;
  const one = ids.length === 1, why = plainError(now![ids[0]!], h.scene);
  if (ids.every((id) => canRepick(h, id))) return one
    ? `a round or chamfer could not be made on the body as it is now and is left out (${why}): press Pick again in the History, or undo`
    : `${ids.length} rounds or chamfers could not be made on the body as it is now and are left out (${why}): press Pick again on each in the History, or undo`;
  return one
    ? `a round or chamfer could not be made on the body as it is now and is left out (${why}): the History marks it; make it again on the new edge, or undo`
    : `${ids.length} rounds or chamfers could not be made on the body as it is now and are left out (${why}): the History marks them; make them again on the new edge, or undo`;
}

/**
 * Of the constraints that are in a conflict, the fewest that have to be deleted for the command to be made: the numbers (a locked length or angle) first, one at a time, then all the numbers, and only
 * then all of them. A rectangle's two Verticals are in the conflict of two different lengths, but the lengths are what is asked for and what disagrees: the shape is not given up for them (`constraints-02`).
 */
function fewest(s: Session, c: Command, all: string[], opts: Parameters<typeof run>[2]): string[] {
  if (all.length < 2) return all;
  const rels = s.history.scene.relations;
  const numbers = all.filter((id) => rels.find((r) => r.id === id)?.value !== undefined);
  if (!numbers.length || numbers.length === all.length && numbers.length < 2) return all;
  const works = (ids: string[]): boolean => {
    const without = run(s, { type: "batch", commands: ids.map((id): Command => ({ type: "removeRelation", id })) }, { trial: true });
    if (without.history.commands.length <= s.history.commands.length) return false;
    const r = run(without, c, { ...opts, trial: true });
    return r.history.commands.length > without.history.commands.length && !r.conflict?.victims?.length;
  };
  for (const id of numbers) if (works([id])) return [id];
  if (numbers.length > 1 && works(numbers)) return numbers;
  return all;
}

export function run(s: Session, c: Command, opts: { watchAll?: boolean; fallback?: Command; /** the caller checks for moves that were held back itself (a body moved whole) */ ownHold?: boolean; /** what the command draws is a tool's own, not the person's (`in_3323`) */ tool?: boolean; /** the command is being tried with some constraints taken away, to find the fewest that must go: no more trying inside (`constraints-02`) */ trial?: boolean; /** the numbers of a step that the person gave: theirs even where they are the ones it had (`keepingLinks`) */ typed?: readonly string[] } = {}): Session {
  const first: typeof opts & { carried?: boolean } = { ...opts, carried: false } as typeof opts;
  let out = runOnce(s, c, first);
  // (a carried sketch with a dimension to something its own face does not carry cannot go: the number is then changed alone, as it always could be, and the sketch left behind is said)
  if (first.carried && out.history === s.history) out = runOnce(s, c, { ...opts, uncarried: true });
  if (out.history === s.history) return out;
  if (reshuffles(c)) return looksSaid(out, { scene: s.history.scene, reshuffled: true });
  // (a new step is what the person asks for now; only what a change does to the steps there are is compared)
  return !adds(c) && anyLooked(s.history.scene) ? looksSaid(out, { scene: s.history.scene, reshuffled: false }) : out;
}
/** Says that a round wall's new radius joined, removed or changed a body that was not picked (`bodylooks.ts`), or keeps what was there to be compared when the answer comes. */
export function wallPullTold(out: Session, pull: { before: Scene; body: string | undefined; /** the wall picked is a piece of a round wall, not all the way round */ part: boolean }): Session {
  if (out.outcome.kernel?.stale) return { ...out, checkPull: pull };
  const said = wallPullSaid(pull.before, out.history.scene, pull.body, pull.part);
  return said ? { ...out, checkPull: undefined, message: out.message ? `${out.message}. Also: ${said}` : said } : { ...out, checkPull: undefined };
}
/** Says that a name, colour or Move did not stay with its body (`bodylooks.ts`), or, while the answer is awaited, keeps what was there to be compared when it comes. `reshuffled`: steps were removed, suppressed or moved; else numbers or drawings changed. */
function looksSaid(out: Session, was: NonNullable<Session["checkLooks"]>): Session {
  if (out.outcome.kernel?.stale) return { ...out, checkLooks: was };
  const unmade = new Set([...Object.keys(out.outcome.errors), ...Object.keys(out.outcome.skipped ?? {}), ...(out.outcome.passed ?? [])]);
  const after = out.history.scene;
  if (!((was.reshuffled ? looksMoved(was.scene, after, unmade) : looksJoined(was.scene, after, unmade)) || looksTurned(was.scene, after))) return { ...out, checkLooks: undefined };
  return { ...out, checkLooks: undefined, message: out.message ? `${out.message}. Also: ${LOOKS_MOVED}` : LOOKS_MOVED };
}
/** Whether a command makes an Explode or a Reassemble. */
const explodes = (c: Command): boolean => (c.type === "batch" ? c.commands.some(explodes) : c.type === "addStep" && isExplosionStep(c.step));
const adds = (c: Command): boolean => (c.type === "batch" ? c.commands.some(adds) : c.type === "addStep");
function runOnce(s: Session, c: Command, opts: { watchAll?: boolean; fallback?: Command; /** the caller checks for moves that were held back itself (a body moved whole) */ ownHold?: boolean; /** what the command draws is a tool's own, not the person's (`in_3323`) */ tool?: boolean; /** the command is being tried with some constraints taken away, to find the fewest that must go: no more trying inside (`constraints-02`) */ trial?: boolean; /** the numbers of a step that the person gave: theirs even where they are the ones it had (`keepingLinks`) */ typed?: readonly string[]; /** do not carry the sketches on faces with a changed number (`editcarry.ts`) */ uncarried?: boolean; /** set here when some were carried */ carried?: boolean }): Session {
  c = keepingLinks(s.history.scene, c, opts.typed ?? []);
  c = freezeNew(s.history.scene, c); // (a new extrusion starts unlinked: the figures it is made of are kept in the same step of the history, `dec_sketch_body_link`)
  if (!opts.tool) c = relinkRedrawn(s, c).command; // (a lost line of a linked step drawn again is that line, `relinkline.ts`)
  // `watchAll`: the command changes a step already in the history, so any step after it may stop working: those that worked before are watched too
  let steps = opts.watchAll ? s.history.scene.steps.map((x) => x.id).filter((id) => !s.outcome.errors[id] && !s.outcome.skipped?.[id]) : [...stepsOf(c), ...resized(s, c)]; // (a round that was already left out did not work before: it does not stop the change, `in_4151`)
  // a command that is only a refusal (an action that could not make its command): said, shown, and never kept as a step (`in_1109`)
  const refuse = (function find(x: Command): Extract<Command, { type: "refuse" }> | null { return x.type === "refuse" ? x : x.type === "batch" ? x.commands.map(find).find((y) => !!y) ?? null : null; })(c);
  if (refuse) return { ...s, message: refuse.why, already: undefined, conflict: refuse.soften?.length ? { culprits: [], victims: [], soften: refuse.soften, parts: refuse.into ?? [], ...(refuse.retry ? { retry: refuse.retry } : {}) } : refuse.victims?.length ? { culprits: [], victims: refuse.victims, ...(refuse.retry ? { retry: refuse.retry } : {}) } : null };
  // a command that says the constraints that are there already make it true (a mate between two faces that a sketch's constraint already holds together): said, and they flash green (`in_1111`)
  const holds = (function find(x: Command): Extract<Command, { type: "held" }> | null { return x.type === "held" ? x : x.type === "batch" ? x.commands.map(find).find((y) => !!y) ?? null : null; })(c);
  if (holds) return { ...s, message: `that already holds: ${wordsOf(s.history.scene, holds.ids, "green")} makes it true`, already: holds.ids, conflict: null };
  // a constraint that already holds as asked is not made again: it is said, and it flashes green (`in_1103`)
  if (!opts.watchAll) { const held = alreadyApplied(s.history.scene, c); if (held.length) return { ...s, message: `that is already applied: ${wordsOf(s.history.scene, held, "green")}`, already: held, conflict: null }; }
  // a step is built on what is shown: while the kernel is still answering for the last change what is shown is the older model, and a step made now could mean something else (`in_142`)
  if (steps.length && !opts.watchAll && s.outcome.kernel?.stale) return { ...s, message: "the model is still being worked out: try again in a moment" };
  // a move or turn of a body with standing mates is made as the pose they leave it at, never as one they do not (`in_343`)
  if (!opts.watchAll && !openExplosion(s.history.scene) && !explodes(c)) { // (mates wait while the bodies are apart, `operation/explosion.ts`)
    const held = projectOnMates(s.history.scene, c);
    if (held === null) { // refused by the standing mates: they flash and a button offers to delete them and go on (`in_366`, `in_436`)
      const victims = mateHolders(s.history.scene, c);
      return { ...s, message: "the mates of this body leave it nowhere to go that way", ...(victims.length ? { conflict: { culprits: [], victims, retry: c } } : {}) };
    }
    if (held !== c) { c = held; steps = [...stepsOf(c), ...resized(s, c)]; }
  }
  const drawn = inSketch(s, c, opts.tool); // (what is drawn belongs to the sketch that is open, or begins one, `in_1960`)
  c = askThrough(s.history.scene, drawn.c); // (a cut that is made, or whose depth is changed, asks whether it comes out of the far side, `dec_feature_through_cut`)
  // a command that may move faces: holes from before they kept their face are given it first, from the model as it stands, in the same step of the history
  const adopt = opts.watchAll || changesShapes(c) ? adoptHoles(s.history.scene) : [];
  c = markPulls(s.history.scene, c, adopt); // (a push / pull of a face with holes of the Cut takes them along, `holecarry.ts`)
  const withAdopted = (x: Command): Command => (adopt.length ? { type: "batch", commands: [...adopt, ...(x.type === "batch" ? x.commands : [x])] } : x);
  const due = s.outcome.kernel?.stale ? [] : mateNamesDue(s.history.scene); // (a mate made before names were kept is given them as the model stands before the change, so it follows its own faces through it)
  if (due.length) c = { ...c, mateNames: due };
  // a number of a move or a repeat changed: what is drawn on the faces it moves goes with them, in the same command (`editcarry.ts`)
  const asked = c;
  const carry = opts.uncarried ? [] : carriedByEdit(s.history.scene, c);
  if (carry.length) c = { type: "batch", commands: [c, ...carry] };
  if (carry.length) opts.carried = true;
  const overBefore = s.checkFaces ?? (changesShapes(asked) ? sketchesOverFaces(s.history.scene) : []);
  const r = exec(s.history, withAdopted(describedCommand(s.history.scene, c))); // (a relation to a part of the body is saved with its description, `in_316`)
  if (!r.ok) return { ...s, message: stepsNamed(s.history.scene, r.error) };
  const next = withHistory({ ...s, sketchNow: stepsOf(c).length && !opts.watchAll ? null : drawn.now }, r.value); // (a step that was made ends the sketch: what is drawn next is a new one)
  // a step the kernel cannot make is refused, not kept to break the steps after it
  const failed = next.outcome.kernel?.stale ? undefined : steps.find((id) => (next.outcome.errors[id] && !onlySkipped(next.outcome, id, stepsOf(c))) || next.outcome.skipped?.[id]);
  if (!next.outcome.kernel?.stale && (c.type === "gear" || c.type === "setGear" || c.type === "batch")) { // a spiral bevel gear's own steps that the kernel could not make: the next place of its cones is tried (`spiralretry.ts`)
    const bad = next.history.scene.steps.find((st) => typeof st.params.gear === "string" && next.outcome.errors[st.id]);
    const again = bad ? coneRetry(next.history.scene, c, bad.id, next.outcome.errors[bad.id]!) : null;
    if (again) return run(s, again, opts);
  }
  if (failed) {
    // the steps could not take it: the constraints that hold the parts it changes are shown, as for any other change that is refused (`in_210`)
    const changed = new Set(partsOf(c));
    for (const q of [...changed]) { const l = s.history.scene.parts[q]; if (l?.kind === "line") [l.a, l.b, ...(l.center ? [l.center] : [])].forEach((e) => changed.add(e)); } // (a line is held by what holds its ends)
    const own = relationsOf(c);
    const culprits = s.history.scene.relations.filter((rel) => !own.includes(rel.id) && rel.locked !== false && rel.kind !== "arcEnds" && rel.parts.some((q) => changed.has(q))).map((rel) => rel.id);
    const named = ((st) => (st ? next.history.scene.names?.[st.id] ?? stepLabel(st) : null))(next.history.scene.steps.find((x) => x.id === failed)); // (the step is named, `in_2689`, `change-kernel-words-on-refused-sketch-edit`: the refusal said neither which step nor, in plain words, why)
    const own0 = asked.type === "setStepParams" && asked.id === failed && asked.params.restore !== undefined; // (Make solid on the import itself: it is no step made from it)
    return { ...s, message: opts.watchAll && !own0 ? (named ? `that would break ${named}, a step made from it (${plainError((next.outcome.errors[failed] ?? next.outcome.skipped?.[failed]), next.history.scene) ?? "it could not be made"})` : `that would break a step made from it (${plainError((next.outcome.errors[failed] ?? next.outcome.skipped?.[failed]), next.history.scene) ?? "it could not be made"})`) : plainError((next.outcome.errors[failed] ?? next.outcome.skipped?.[failed]), next.history.scene) ?? "that could not be made", conflict: culprits.length ? { culprits, victims: culprits, retry: c } : stepProblem(s, next, failed) ?? s.conflict }; // (the constraints that hold what the step could not take flash and can be deleted, to go on with the change: `inv_constraint_uniformity`)
  }
  const before = conflictsOf(s.outcome);
  const after = conflictsOf(next.outcome);
  // a dimension that clashes can be added as read-only instead (`in_3488` question 19); and a read-only one that is locked is a new dimension as far as clashing goes
  const dim = opts.trial ? null : dimensionAdded(c);
  const readOnly = dim ? asReadOnly(s.history.scene, dim) : null;
  const locking = c.type === "setRelationValue" && c.locked === true && s.history.scene.relations.some((r) => r.id === c.id && r.driven) ? c.id : null;
  // a constraint that the others already make true is said, and not kept: kept, it only blocks the next ordinary edit with a refusal that names things the person did not touch (`constraints-09`, `in_2590`)
  const added = c.type === "addRelation" ? c.relation.id : dim?.id ?? locking;
  if (added && !opts.trial) {
    const redundantNow = next.outcome.solve.planes.flatMap((p) => p.redundant);
    const redundantBefore = s.outcome.solve.planes.flatMap((p) => p.redundant);
    if (redundantNow.includes(added) && !redundantBefore.includes(added) && !after.planes.length) return { ...s, message: locking ? `other constraints already set it, so it stays read-only` : `already true of this sketch (other constraints make it so), so it was not added`, already: undefined, conflict: readOnly || locking ? { culprits: locking ? [locking] : [], victims: impliedBy(next.history.scene, added), ...(readOnly ? { readOnly } : { implied: true as const }) } : null };
  }
  const fresh = after.planes.filter((p) => !before.planes.includes(p));
  if (fresh.length) {
    const culprits = relationsOf(c);
    const ends = new Set(s.history.scene.relations.filter((r) => r.kind === "arcEnds").map((r) => r.id)); // (an arc's own tie to its ends is not the person's to delete or to read of, `in_4151`)
    const fresher = after.ids.filter((id) => !culprits.includes(id) && !before.ids.includes(id) && !ends.has(id));
    const all = fresher.length ? fresher : after.ids.filter((id) => !culprits.includes(id) && !ends.has(id)); // (a sketch that was already in conflict moves to a new plane with the body: its conflicting constraints are named all the same, `in_1045`)
    const victims = opts.trial ? all : fewest(s, c, all, opts); // (only what must go to make it, not all that are in the conflict, `constraints-02`, `in_2590`)
    return { ...s, message: !victims.length ? "that cannot be done without breaking other constraints" : victims.length === 1 ? `that cannot be done without breaking other constraints: ${wordsOf(s.history.scene, victims)} holds what it would move` : `that cannot be done without breaking other constraints: ${wordsOf(s.history.scene, victims)} hold what it would move`, conflict: { culprits, victims, ...(victims.length ? { retry: c } : {}), ...(readOnly ? { readOnly } : {}) } };
  }
  // a move the solver quietly undid (a corner or circle held where it was by a constraint to something that stays) is refused the same way (`in_366`)
  const held = opts.ownHold ? [] : [...heldBy(s.history.scene, c, next.history.scene), ...heldRadius(s.history.scene, c, next.history.scene)];
  if (held.length) return { ...s, message: held.length === 1 ? `that would break a constraint (${kindsOf(s.history.scene, held)}): delete it to go on` : `that would break constraints (${kindsOf(s.history.scene, held)}): delete them to go on`, conflict: { culprits: [], victims: held, retry: c, ...(readOnly ? { readOnly } : {}) } };
  // a constraint to an edge of the body that the change took away, with no edge that looks like it: said, and the constraint flashes; the change stays (`in_309`)
  // (not one of a sketch the step used up, to a corner the step itself took away: a corner drawn on the body's corner is tied to it, `in_310`, and the cut made from it then flashed that tie red, `in_2031`; it holds nothing and says nothing)
  const spent = usedBySteps(next.history.scene);
  const lost = (next.outcome.lost ?? []).filter((id) => !(s.outcome.lost ?? []).includes(id)).filter((id) => { const rel = next.history.scene.relations.find((r) => r.id === id); const mine = (rel?.parts ?? []).filter((r) => r.startsWith("d/")); return !(mine.length && mine.every((r) => spent.has(r as Ref))); });
  if (lost.length) return { ...next, message: lostSaid(lost), conflict: { culprits: lost, victims: lost } }; // (the constraint holds nothing now: it flashes and can be deleted, `inv_constraint_uniformity`)
  // a sketch on a face whose face the change took away, or turned: said once; the change stays and the sketch stays where it was drawn (`in_1978`)
  const adrift = Object.entries(next.outcome.adrift ?? {}).filter(([k]) => !(k in (s.outcome.adrift ?? {})));
  if (adrift.length && !next.message) return { ...next, message: adriftSaid(adrift) }; // (several at once are one sentence, not the same one over for each, `in_2689`, `change-delete-first-sketch-no-warning`)
  let odds: string[] = []; // (the standing mates that cannot all hold, `in_329`)
  // standing mates (`in_321`): the ones the change broke are put back in the same step, so one undo takes back the change and the corrections together
  if (!next.outcome.kernel?.stale && !openExplosion(next.history.scene)) { // (not while bodies are apart; a Reassemble ends that, and its mates are put back with it, `in_3904`)
    const { fixes, atOdds, hard } = standingFixes(next.history, (q) => !!withHistory(s, q).outcome.kernel?.stale);
    odds = atOdds;
    // a change that leaves mates that held with no placement where they all hold is refused, as one that breaks sketch constraints is: the mates are named and nothing is made (`in_330`, `in_331`); a conflict that was already there is not the change's
    const held = new Set(mateStatus(s.history.scene).filter((m) => m.state === "ok").map((m) => m.id));
    const brought = atOdds.filter((id) => held.has(id) || !s.history.scene.relations.some((r) => r.id === id));
    if (brought.length) {
      // the button "Delete constraint to proceed" takes away the standing mates that are there and makes the change: one refusal rule (`in_596`); not for an undo or a redo, which do not go through here
      const there = atOdds.filter((id) => s.history.scene.relations.some((r) => r.id === id));
      return { ...s, message: atOddsMessage(next.history.scene, atOdds, changeWords(s.history.scene, c), hard), conflict: { culprits: [], victims: atOdds, ...(there.length ? { retry: c } : {}) } };
    }
    if (fixes.length) {
      const again = exec(s.history, withAdopted({ type: "batch", commands: [describedCommand(s.history.scene, c), ...fixes] }));
      if (again.ok) { const after = withHistory(s, again.value), doubt = mateDoubts(s.history.scene, after.history.scene); return { ...after, conflict: doubt ? { culprits: [], victims: doubt.ids } : null, message: doubt?.message ?? "the standing mates were put back with the change" }; }
    }
  }
  // a mate (`in_315`) that was true and is not any more after this change: said, so it can be put back from the menu; the change stays
  const wasOff = new Set(mateStatus(s.history.scene).filter((m) => m.state !== "ok").map((m) => m.id));
  // (while the kernel is still answering the faces are the older ones, and a mate just made would read as not true: said only when the answer is there)
  const nowOff = next.outcome.kernel?.stale ? [] : mateStatus(next.history.scene).filter((m) => m.state !== "ok" && !wasOff.has(m.id));
  if (odds.length) return { ...next, conflict: { culprits: [], victims: odds }, message: atOddsMessage(next.history.scene, odds, changeWords(s.history.scene, c)) }; // (mates that cannot all hold: they flash and can be deleted; the change stays)
  const doubt = next.outcome.kernel?.stale ? null : mateDoubts(s.history.scene, next.history.scene);
  if (doubt) return { ...next, conflict: { culprits: [], victims: doubt.ids }, message: doubt.message };
  if (nowOff.length) return { ...next, conflict: { culprits: [], victims: nowOff.map((m) => m.id) }, message: matesOffSaid(nowOff) };
  // a step made before that this change leaves unable to be made (its figure is gone, a size it needs): said, never silent (`in_1365`); the change stays, and one undo takes it back
  const broke = next.outcome.kernel?.stale ? [] : Object.keys(next.outcome.errors).filter((id) => !(id in s.outcome.errors) && (onlySkipped(next.outcome, id, stepsOf(c)) || !steps.includes(id)));
  if (broke.length) return { ...next, conflict: null, message: cannotBeMadeSaid(next.history.scene, broke, next.outcome) };
  // a round or a chamfer this change left with nothing to be made on: left out and said; the change stays (`in_2050`)
  const leftOut = next.outcome.kernel?.stale ? null : leftOutSaid(s.outcome.skipped, next.outcome.skipped, next.history);
  if (leftOut) return { ...next, conflict: null, message: leftOut };
  // a hole that was on a face and is not now: said, never refused (`in_3234`); while the answer is awaited the faces are the older ones, so it is looked at when it comes
  const seats = [...new Set([...(s.checkSeats ?? []), ...seatsToWatch(s, c)])];
  const unseated = next.outcome.kernel?.stale ? null : unseatedSaid(seats, next.history.scene);
  if (unseated) return { ...next, conflict: null, checkSeats: undefined, message: unseated };
  // a sketch that was over its face and is not, the face having moved under it: said (a cut from it may take nothing, a boss may stand beside the body)
  const off = next.outcome.kernel?.stale ? [] : sketchesLeftBehind(overBefore, next.history.scene);
  if (off.length) return { ...next, conflict: { culprits: [], victims: off }, checkSeats: undefined, checkFaces: undefined, message: LEFT_BEHIND };
  const buried = next.outcome.kernel?.stale || !(opts.watchAll || changesShapes(c)) ? null : stillBuriedSaid(s.history.scene, next.history.scene);
  if (buried) return { ...next, conflict: null, message: buried };
  const late = !!next.outcome.kernel?.stale && (steps.length > 0 || EDITS.has(asked.type) || movesSteps(asked)); // (a change of a step's numbers or of a parameter makes no step, but what it does to the steps after it is said when the answer comes, `history-oversize-fillet-after-edit-is-silent`)
  const now = saidOf(next.outcome), was = saidOf(s.outcome);
  const said = steps.map((id) => now[id]).find((n) => !!n) ?? (next.outcome.kernel?.stale ? undefined : Object.entries(now).find(([id, n]) => !!n && was[id] !== n)?.[1]); // (a step made in a way that is worth saying: a fillet with the edges at its corner, `in_379`; or one that is unsure)
  if (said && !late) return { ...next, conflict: null, checkSeats: undefined, message: said };
  // (a second change made while the first is still awaited: the part answer already knows what the first left out, so what the whole answer is compared with stays as it was before both, and it is still said)
  const awaited = late && s.checkSteps ? { outcome: { ...next.outcome, passed: s.outcome.passed, skipped: s.outcome.skipped, notes: s.outcome.notes, doubts: s.outcome.doubts, marks: s.outcome.marks } } : {};
  return { ...next, ...awaited, conflict: null, checkSteps: late ? steps : undefined, checkErrors: late ? (s.checkSteps && s.checkErrors ? s.checkErrors : Object.keys(s.outcome.errors)) : undefined, fallback: late ? opts.fallback : undefined, checkSeats: next.outcome.kernel?.stale && seats.length ? seats : undefined, checkFaces: next.outcome.kernel?.stale && overBefore.length ? overBefore : undefined };
}
/**
 * A step's numbers with what it came to (a cut, a piece joined on, a piece of its own). An extrusion that has just been found to be a cut asks whether it comes out of the far side of what it cuts
 * (`dec_feature_through_cut`). That is so too for a step tagged late (made while the answer was awaited and followed by something else before it came), and so for the steps of a file from before steps said
 * what they are (`in_436`), which cannot be told from those: such a cut is judged once, as it stands, which leaves the body as it is.
 */
function saidMode(params: Record<string, number | string>, mode: string): Record<string, number | string> {
  const { through: _t, ...rest } = params;
  const next = { ...rest, mode };
  return canStayThrough({ type: "extrude", params: next }) ? { ...next, through: askAll(next, "extrude") } : next;
}
export const bodyVolume = (x: Session): number => Object.values(x.history.scene.parts).reduce((a, q) => a + (q.kind === "body" ? (q.volume ?? 0) : 0), 0);
const bodyCount = (x: Session): number => Object.values(x.history.scene.parts).filter((q) => q.kind === "body").length;
/** The same history compiled again (the kernel's worker has an answer that was not there when the history was last compiled). */
export function refresh(s: Session): Session {
  const got = refreshed(s);
  // (only while the change asked about is still the last thing done)
  const same = got.history.cursor === s.history.cursor && got.history.commands.length === s.history.commands.length;
  const looked = s.checkLooks && same ? looksSaid(got, s.checkLooks) : { ...got, checkLooks: undefined };
  const out = s.checkPull && same ? wallPullTold(looked, s.checkPull) : { ...looked, checkPull: undefined };
  // a step suppressed while the answer was awaited: what it left unable to be made, or hanging, is said now that the answer is here (`dec_feature_history_rows`, `in_2704`)
  return s.awaitSuppress ? suppressTold(s.awaitSuppress.before, out, s.awaitSuppress, { prior: s.message }) : out;
}
function refreshed(s: Session): Session {
  const h = s.history;
  const scene = h.derive(h.scene); // the same scene derived again: the body parts come from the kernel's newest answer
  const snapshots = [...h.snapshots];
  snapshots[h.cursor] = scene;
  const derived = withHistory(s, { ...h, scene, snapshots }, s.message);
  // a part answer (the shape before its section cut, or some of the parts) already knows what was left out and made another way: what the whole answer is compared with stays as it was before the change, so it is still said
  const now = derived.outcome.kernel?.stale && s.checkSteps ? { ...derived, outcome: { ...derived.outcome, passed: s.outcome.passed, skipped: s.outcome.skipped, notes: s.outcome.notes, doubts: s.outcome.doubts, marks: s.outcome.marks } } : derived;
  // the change the answer is about is the thing last done. At the end of the history that is the last command of the list, or, after a number of an earlier step was changed by its pencil (the model is back at the
  // end when the answer comes), a command in the middle of it (`History.order`, `in_2801` after review): `mid`. What is taken back or made again below is that command, not the last of the list.
  const done = h.cursor === h.commands.length && !h.inserting ? lastDoneAt(h) : h.cursor - 1;
  const mid = done >= 0 && done < h.cursor - 1;
  const last = h.commands[mid ? done : h.cursor - 1];
  // the answer for the last step has come and it could not be made: it is taken back (it was shown before the answer came), and the reason says why. A step made before that is only left out is kept (`onlySkipped`)
  const failed = !now.outcome.kernel?.stale ? (s.checkSteps ?? []).find((id) => (now.outcome.errors[id] && !onlySkipped(now.outcome, id, last ? stepsOf(last) : [])) || now.outcome.skipped?.[id]) : undefined;
  const badGear = !now.outcome.kernel?.stale && last && (last.type === "gear" || last.type === "setGear" || last.type === "batch") ? now.history.scene.steps.find((st) => typeof st.params.gear === "string" && now.outcome.errors[st.id])?.id : undefined;
  const spiralAgain = badGear && last ? coneRetry(now.history.scene, last, badGear, now.outcome.errors[badGear] ?? "") : null; // (a spiral bevel gear the kernel could not cut: the next place of its cones is tried, `spiralretry.ts`)
  if (spiralAgain && !mid) return run(refresh({ ...withHistory(s, undo(h)), checkSteps: undefined, fallback: undefined }), spiralAgain);
  const unplaced = !now.outcome.kernel?.stale && !!s.checkPlace && s.checkPlace.made === last && now.outcome.adrift?.[s.checkPlace.sketch] !== undefined;
  if (unplaced && !failed) {
    const u = undo(h); // (taken back, not kept to be done again with redo)
    return { ...refresh({ ...withHistory(s, { ...u, commands: u.commands.slice(0, u.cursor), snapshots: u.snapshots.slice(0, u.cursor + 1) }), checkPlace: undefined, checkSteps: undefined, fallback: undefined }), message: "this face cannot take the sketch: choose another face" };
  }
  if (failed) {
    const back = refresh({ ...withHistory(s, ((u) => ({ ...u, undone: u.undone?.length ? u.undone.slice(0, -1) : undefined }))(mid ? undoOff(h) : undo(h))), checkSteps: undefined, fallback: undefined }); // (a step the kernel refused is taken back for good: Redo does not put it in again, `bodies-05`, `files-07`; a change in the middle is taken out where it stands and the commands after it are made again, as Ctrl+Z does)
    const again = last && !mid ? coneRetry(now.history.scene, last, failed, now.outcome.errors[failed] ?? now.outcome.skipped?.[failed] ?? "") : null;
    if (again) return run(back, again);
    if (s.fallback) {
      const made = run(back, s.fallback);
      const corner = s.fallback.type === "addStep" && s.fallback.step.type === "edgeMod"; // (a fillet or chamfer made with the edges at its corner, `in_379`)
      if (corner ? made.history.scene.steps.length > back.history.scene.steps.length : !made.message) return { ...made, message: corner ? made.message ?? "the kernel could not round that edge alone: it was made together with the edges that meet it at a corner" : "the step that made this face could not take that size: a push / pull was added instead" };
    }
    // (a step that was there before the change, which the change left unable to be made, is named: the answer that comes late, as it does in the page, said only the kernel's reason, `in_2689`, `change-kernel-words-on-refused-sketch-edit`)
    const was = back.history.scene.steps.find((x) => x.id === failed), why = plainError(now.outcome.errors[failed] ?? now.outcome.skipped?.[failed], back.history.scene) ?? "that could not be made";
    return { ...back, message: was ? `${back.history.scene.names?.[was.id] ?? stepLabel(was)} could not be made with this change: ${why}` : why, conflict: stepProblem(back, now, failed) ?? back.conflict };
  }
  const fresh = !now.outcome.kernel?.stale;
  // the extrusions made before the answer came: now it is known whether they cut, stand apart or join, and the steps keep it (`in_295`, `in_412`)
  if (fresh && s.modeFrom && h.cursor === h.commands.length && h.cursor > 0) {
    const [vol, cnt] = [bodyVolume(now), bodyCount(now)];
    const mode = vol < s.modeFrom.volume - 1e-6 * Math.max(1, s.modeFrom.volume) ? "cut" : cnt - s.modeFrom.count >= s.modeFrom.extrudes ? "new" : "add";
    const last = h.commands[h.cursor - 1]!;
    const tag = (c: Command): Command => (c.type === "addStep" && (c.step.type === "extrude" || c.step.type === "revolve" || c.step.type === "loft" || c.step.type === "sweep") ? { ...c, step: { ...c.step, params: c.step.type === "extrude" ? saidMode(c.step.params, mode) : { ...c.step.params, mode } } } : c); // (`dec_extrude_cut_or_add_rule`)
    const tagged: Command = last.type === "batch" ? { ...last, commands: last.commands.map(tag) } : tag(last);
    const again = exec(takeBack(h), tagged); // (taken back as an operation does: the step it took the place of, if any, stays remembered for Ctrl+Z, `History.replaced`)
    if (again.ok) return { ...withHistory(s, again.value), modeFrom: undefined };
    return { ...now, modeFrom: undefined };
  }
  // an extrusion or revolve onto the body that never said whether it cuts, joins or stands apart (a file from before the step said it, or one made while the answer was late) is made to say it, once, from what it came to:
  // left to be worked out again at every change, making a piece bigger could turn it into a cut of the body beside it (`in_436`). The steps' own commands are rewritten where they stand (a change undone stays to be redone)
  if (fresh && now.outcome.modes) {
    const modes = now.outcome.modes;
    const untagged = new Set(h.scene.steps.filter((st) => (st.type === "extrude" || st.type === "revolve") && st.params.mode === undefined && modes[st.id] && !now.outcome.errors[st.id]).map((st) => st.id));
    if (untagged.size) {
      const tag = (c: Command): Command => c.type === "batch" ? { ...c, commands: c.commands.map(tag) } : c.type === "addStep" && untagged.has(c.step.id) ? { ...c, step: { ...c.step, params: c.step.type === "extrude" ? saidMode(c.step.params, modes[c.step.id]!) : { ...c.step.params, mode: modes[c.step.id]! } } } : c;
      const file = JSON.parse(toText(h)) as { commands: Command[] };
      file.commands = file.commands.map(tag);
      const again = fromText(JSON.stringify(file), h.derive);
      if (again.ok) return { ...withHistory(s, readsBody(JSON.stringify(file)) ? { ...again.value, unsettled: true as const } : again.value), checkSteps: s.checkSteps, fallback: s.fallback }; // (made again here, over a kernel that may not have had its answers: the kernel's thread makes it once more, `in_2102`)
    }
  }
  // the answer has come for a change made while it was awaited (the browser): the standing mates it broke are put back now, in the same step as the change (`in_321`, `in_328`: they were not before)
  // (not for a change in the middle of the list, `mid`: the fixes are worked out for the model at the end and were put into the last command of the list, which is not the change, so Ctrl+Z took that command
  // and left the change; and the change was "taken back" by cutting that command off. Such a change is left standing and the sentence below says that a mate is not true: pinned in `docs/roadmap.md`)
  const apart = !!openExplosion(now.history.scene); // (bodies apart: no mate is put back or called untrue, `operation/explosion.ts`)
  if (!apart && fresh && s.outcome.kernel?.stale && h.cursor === h.commands.length && h.cursor > 0 && !mid) {
    const { fixes, atOdds, hard } = standingFixes(now.history, (q) => !!withHistory(s, q).outcome.kernel?.stale);
    if (fixes.length) {
      const again = exec(takeBack(now.history), { type: "batch", commands: [h.commands[h.cursor - 1]!, ...fixes] });
      if (again.ok) { const after = withHistory(now, again.value), doubt = mateDoubts(sceneAt(h, h.cursor - 1), after.history.scene); return { ...after, checkSteps: undefined, fallback: undefined, message: doubt?.message ?? "the standing mates were put back with the change" }; }
    }
    // the answer shows the change leaves mates that held with no placement where they all hold: it is taken back, as when it is made with the answer at hand (`in_331`)
    const held = new Set(mateStatus(sceneAt(h, h.cursor - 1)).filter((m) => m.state === "ok").map((m) => m.id));
    if (atOdds.some((id) => held.has(id) || !sceneAt(h, h.cursor - 1).relations.some((r) => r.id === id))) {
      const undone = undo(h);
      const back = withHistory(s, { ...undone, commands: undone.commands.slice(0, undone.cursor), snapshots: undone.snapshots.slice(0, undone.cursor + 1) }); // (taken back, not kept to be done again with redo)
      return { ...back, checkSteps: undefined, fallback: undefined, message: atOddsMessage(now.history.scene, atOdds, changeWords(sceneAt(h, h.cursor - 1), h.commands[h.cursor - 1]!), hard), conflict: { culprits: [], victims: atOdds, ...(atOdds.some((id) => (h.snapshots[h.cursor - 1] ?? h.base).relations.some((r) => r.id === id)) ? { retry: h.commands[h.cursor - 1]! } : {}) } }; // (the button of the refusal, when the answer came late too, `in_596`)
    }
  }
  // and a mate that is not true now, with nothing said when the change was made (the answer was awaited): said once the answer is here
  const off = !apart && fresh && s.outcome.kernel?.stale && !now.message ? mateStatus(now.history.scene).filter((m) => m.state !== "ok" && m.standing) : []; // (a standing one the change broke and nothing could put back: the others were left off knowingly)
  const doubt = !apart && fresh && s.outcome.kernel?.stale && !now.message && h.cursor > 0 ? mateDoubts(sceneAt(h, h.cursor - 1), now.history.scene) : null;
  const said = doubt ? doubt.message : off.length ? (off.length === 1 ? "a mate is not true and could not be put back with the change (it may be at odds with another mate, or a face is gone)" : `${off.length} mates are not true and could not be put back with the change (it may be at odds with another mate, or a face is gone)`) : now.message;
  const leftOut = !now.outcome.kernel?.stale && s.checkSteps ? leftOutSaid(s.outcome.skipped, now.outcome.skipped, now.history) : null; // (the answer came after the change was shown)
  const noted = !now.outcome.kernel?.stale && s.checkSteps ? Object.entries(saidOf(now.outcome)).find(([id, n]) => !!n && saidOf(s.outcome)[id] !== n)?.[1] : undefined; // (a step that is now made in a way worth saying: a round that became a region, `in_379`)
  // (a step the change newly left out, seen only now that the answer is here)
  const passedNow = !now.outcome.kernel?.stale && s.checkSteps ? (now.outcome.passed ?? []).filter((id) => !s.outcome.passed?.includes(id)) : [];
  const skippedNow = passedNow.length ? cannotBeMadeSaid(now.history.scene, passedNow, now.outcome) : null;
  // (a step the change newly left unable to be made, known only now: said first, as when the answer is there at once; before, only a round left out after it was said, `in_4151`)
  const brokeNow = !now.outcome.kernel?.stale && s.checkSteps && s.checkErrors ? Object.keys(now.outcome.errors).filter((id) => !s.checkErrors!.includes(id)) : [];
  const brokeSaid = brokeNow.length ? cannotBeMadeSaid(now.history.scene, brokeNow, now.outcome) : null;
  const unseated = fresh && s.checkSeats ? unseatedSaid(s.checkSeats, now.history.scene) : null;
  const behind = fresh && s.checkFaces ? sketchesLeftBehind(s.checkFaces, now.history.scene) : [];
  return { ...now, checkPlace: fresh ? undefined : s.checkPlace, message: unseated ?? (behind.length ? LEFT_BEHIND : null) ?? brokeSaid ?? skippedNow ?? leftOut ?? noted ?? said, ...(behind.length ? { conflict: { culprits: [], victims: behind } } : {}), checkFaces: fresh ? undefined : s.checkFaces, checkSeats: fresh ? undefined : s.checkSeats, checkSteps: now.outcome.kernel?.stale ? s.checkSteps : undefined, checkErrors: now.outcome.kernel?.stale ? s.checkErrors : undefined, fallback: now.outcome.kernel?.stale ? s.fallback : undefined, modeFrom: now.outcome.kernel?.stale ? s.modeFrom : undefined };
}
/** Ctrl+Z and Ctrl+Y (`in_2023`): at the end, the step is taken off the list and put back on it; `undoLast` and `redoLast` only move the cursor, for what looks at the model one step back. */
// (with nothing to take back or put back the session is left as it is and that is said, `in_2689`, `print-redo-nothing-says-redid`, `change-undo-words-and-empty-undos`: the scene was derived again all the same, a new object, which the page took for a change and called "Undid: a change" / "Redid: a change")
export const undoUser = (s: Session): Session => { const h = undoOff(s.history); if (h === s.history) return { ...s, message: "nothing more to undo" }; const n = { ...withHistory(s, h), modeFrom: undefined }; return s.lagging ? refresh(n) : n; };
export const redoUser = (s: Session): Session => { const h = redoOn(s.history); if (h === s.history) return { ...s, message: "nothing to redo" }; const n = { ...withHistory(s, h), modeFrom: undefined }; return s.lagging ? refresh(n) : n; };
export const undoLast = (s: Session): Session => { const n = { ...withHistory(s, undo(s.history)), modeFrom: undefined }; return s.lagging ? refresh(n) : n; };
/** An operation takes back the step it made, to make it again (`takeBack`): out of the list for good while inserting, an undo otherwise. */
export const takeBackLast = (s: Session, keepOld = false): Session => { const n = { ...withHistory(s, takeBack(s.history, keepOld)), modeFrom: undefined }; return s.lagging ? refresh(n) : n; };
/** Nothing is left to be done again after a Cancel (`dropAhead`). */
export const dropTakenBack = (s: Session): Session => ({ ...s, history: dropAhead(s.history) });
/** The step an operation took out to make it again is put back as it was (`putBack`: Esc on a move, turn or scale opened again and changed); null when none is waiting. */
export const putBackLast = (s: Session): Session | null => { const r = putBack(s.history); if (!r?.ok) return null; const n = { ...withHistory(s, r.value), modeFrom: undefined }; return s.lagging ? refresh(n) : n; };
/** Move the cursor of the history to any point (`dec_history_navigation`): the model is shown as it was then; the steps after it stay, to be gone back to. */
/** Inserting on or off (`dec_insert_step`): while on, what is done before the end of the history goes in there and the steps after it are made again. */
export const toggleInserting = (s: Session): Session => { const n = { ...withHistory(s, toggleInsert(s.history)), modeFrom: undefined, message: null }; return s.lagging ? refresh(n) : n; };
export const goToCursor = (s: Session, cursor: number): Session => {
  const moved = { ...withHistory(s, goTo(s.history, cursor)), modeFrom: undefined, message: null };
  const n = s.lagging ? refresh(moved) : moved;
  // (the model as it ends is kept while the History is rolled back: steps put in among the old ones are compared with it when the end is reached again)
  const atEnd = (x: Session): boolean => x.history.cursor >= x.history.commands.length;
  const before = atEnd(s) ? s.history.scene : s.beforeRoll;
  if (!atEnd(n)) return { ...n, beforeRoll: before };
  return before && !atEnd(s) && anyLooked(before) ? { ...looksSaid(n, { scene: before, reshuffled: false }), beforeRoll: undefined } : { ...n, beforeRoll: undefined };
};
export const redoLast = (s: Session): Session => { const n = { ...withHistory(s, redo(s.history)), modeFrom: undefined }; return s.lagging ? refresh(n) : n; };

/** A click on the candidates under the pointer (see `picking.refsAt`). */
export function clickOn(s: Session, candidates: readonly Ref[], shift = false): Session {
  const sc = s.history.scene;
  // a click on a member of a group that is selected goes one level in (`in_257`)
  const first = candidates[0];
  const inner = !shift && first ? goIn(sc, s.click.selection, first) : null;
  if (inner) return { ...s, click: { ...s.click, selection: inner, spot: "" }, message: null };
  const r = clickGrammar(s.click, candidates, { shift });
  return { ...s, click: { ...r.state, selection: afterClick(sc, s.click.selection, r.state.selection) }, message: r.cycled ? `${r.cycled.index} of ${r.cycled.of} here` : null };
}
export const hoverOn = (s: Session, ref: Ref | undefined): Session => (s.hover === ref ? s : { ...s, hover: ref });
export const clearSelection = (s: Session): Session => ({ ...s, click: initialClick(), message: null });

/** What the scene would be if this command were done (not done): the compiled scene and its outcome, or null if the command is refused. Used to show an operation's real result while its number is set. */
export function previewCommand(s: Session, c: Command): { scene: Scene; outcome: CompileOutcome } | null {
  // what is shown while a number is dragged is the model at the step being worked at, with the command; the steps after it are not made again for it (`in_1995`): at an earlier step every move of the pointer made
  // them all again, and the kernel's newest answer was for the last of them, so the body drawn flipped between the step in hand and the end of the history
  // (a cut whose depth is being changed is shown as the change will leave it: judged at the depth in hand, not kept through at whatever depth is dragged, `dec_feature_through_cut`)
  const r = exec(s.history.inserting ? { ...s.history, inserting: false } : s.history, askThrough(s.history.scene, c));
  return r.ok ? { scene: withReveal(s, r.value.scene), outcome: s.outcomeOf(r.value) } : null;
}
/** Why a command would be refused, as `run` would say it (the preview shows what is there, not a move the commit would refuse, `in_366`). */
export function previewRefusal(s: Session, c: Command, shown: { scene: Scene; outcome: CompileOutcome }): { why: string; ids: string[] } | null {
  const before = conflictsOf(s.outcome);
  const after = conflictsOf(shown.outcome);
  const broken = after.planes.some((p) => !before.planes.includes(p)) ? after.ids.filter((id) => !relationsOf(c).includes(id) && !before.ids.includes(id)) : [];
  const held = broken.length ? broken : heldBy(s.history.scene, c, shown.scene);
  return held.length ? { why: held.length === 1 ? `that would break a constraint (${kindsOf(s.history.scene, held)})` : `that would break constraints (${kindsOf(s.history.scene, held)})`, ids: held } : null;
}

// Suppressing a step (`dec_feature_history_rows`, `in_2704`): a step is switched off by the icon on its History row, stays in the list, and the model is made as if it were not there; a later step that needs
// what it made is kept and marked with why, and comes back when the step is unsuppressed; it is one command (one undo), saved in the file, and on the Keyboard list with no key at first.
// Written to be run in a testing session.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { graphOf } from "../src/compiler/compile.ts";
import { buildGraph } from "../src/compiler/graph.ts";
import { worldRef } from "../src/shared/ref.ts";
import { settings } from "../src/shared/settings.ts";
import { createSession, openSession, saveText, run, scene, bodyVolume, refresh, suppressTold, standingOf } from "../src/interaction/session.ts";
import { createAsyncKernel } from "../src/kernel-async.ts";
import type { WorkerLike } from "../src/kernel-async.ts";
import type { Kernel, KernelGraph } from "../src/compiler/kernel/adapter.ts";
import { BODY_SUPPRESSED } from "../src/compiler/graph.ts";
import type { Session } from "../src/interaction/session.ts";
import { createState, reduce } from "../src/interaction/controller.ts";
import { doSuppress } from "../src/interaction/control/modal.ts";
import type { AppState } from "../src/interaction/controller.ts";
import { drawRectangle } from "../src/operation/build.ts";
import { isSuppressed, emptyScene } from "../src/operation/scene.ts";
import type { Scene, Step } from "../src/operation/scene.ts";
import { apply } from "../src/operation/commands.ts";
import { panelOf } from "../src/interaction/panels.ts";
import { suppressCommand, suppressRefusal, suppressSaid, afterSuppressed, SUPPRESS_WORDS } from "../src/interaction/suppress.ts";
import { keyIntents } from "../src/interaction/input/keys.ts";
import { KEY_ACTIONS } from "../src/interaction/preferences.ts";
import { iconSvg } from "../src/ui/icons.ts";
import { ROW_ICONS, SUPPRESSED_LOOK } from "../src/ui/look.ts";

await kernel.init();
const XY = worldRef("XY");
const env = { w: 800, h: 600, now: 0 } as never;
const step = (s: Session, id: string): Step => scene(s).steps.find((x) => x.id === id)!;
const bodies = (s: Session): number => Object.values(scene(s).parts).filter((p) => p.kind === "body").length;
const volume = (s: Session): number => Math.round(bodyVolume(s));
const historyRows = (st: AppState) => panelOf("history", scene(st.session), [], st.session.outcome.errors, null, st.session.history, st.stepEdit)!.rows;
const stepRow = (st: AppState, id: string) => historyRows(st).find((r) => r.id === id && !r.child)!;

/** A 10 x 10 x 10 block (`s_100`) with a 4 x 4 pocket 5 deep cut into it from the same plane (`s_101`): 1000 less 80. */
function pocket(): Session {
  let s = createSession(kernel);
  const a = drawRectangle(scene(s), XY, [0, 0, 0], [10, 10, 0], [1, 0, 0], [0, 1, 0]); s = run(s, a.command);
  s = run(s, { type: "addStep", step: { id: "s_100", type: "extrude", parts: a.lines, params: { depth: 10 } } } as never);
  const b = drawRectangle(scene(s), XY, [3, 3, 0], [7, 7, 0], [1, 0, 0], [0, 1, 0]); s = run(s, b.command);
  s = run(s, { type: "addStep", step: { id: "s_101", type: "extrude", parts: b.lines, params: { depth: 5, mode: "cut" } } } as never);
  return s;
}
/** Two blocks apart (`s_100`, `s_101`), each a body of its own. */
function two(): Session {
  let s = createSession(kernel);
  const a = drawRectangle(scene(s), XY, [0, 0, 0], [10, 10, 0], [1, 0, 0], [0, 1, 0]); s = run(s, a.command);
  s = run(s, { type: "addStep", step: { id: "s_100", type: "extrude", parts: a.lines, params: { depth: 10 } } } as never);
  const b = drawRectangle(scene(s), XY, [30, 0, 0], [40, 10, 0], [1, 0, 0], [0, 1, 0]); s = run(s, b.command);
  s = run(s, { type: "addStep", step: { id: "s_101", type: "extrude", parts: b.lines, params: { depth: 10, mode: "new" } } } as never);
  return s;
}

test("[in_2704] the command puts the mark on a step and takes it away again; an unsuppressed step is written as it was before, and a step that is not there is refused", () => {
  const st: Step = { id: "s_1", type: "move", parts: [], params: { axis: 0, value: 5 } };
  const base: Scene = { ...emptyScene(), steps: [st] };
  const on = apply(base, { type: "suppressStep", id: "s_1", on: true });
  assert.ok(on.ok);
  if (!on.ok) return;
  assert.equal(on.value.steps[0]!.suppressed, true);
  assert.equal(isSuppressed(on.value.steps[0]), true);
  assert.deepEqual(on.value.steps[0]!.params, st.params, "its numbers are kept");
  const again = apply(on.value, { type: "suppressStep", id: "s_1", on: true });
  assert.ok(again.ok && again.value === on.value, "suppressed already: nothing changes");
  const off = apply(on.value, { type: "suppressStep", id: "s_1", on: false });
  assert.ok(off.ok);
  if (!off.ok) return;
  assert.equal("suppressed" in off.value.steps[0]!, false, "the mark is taken away, not set to false");
  assert.deepEqual(off.value.steps[0], st);
  assert.equal(isSuppressed(st), false, "a step of a file from before has no mark and is not suppressed");
  assert.equal(apply(base, { type: "suppressStep", id: "s_9", on: true }).ok, false);
});

test("[in_2704] a suppressed step stays in the list and the model is made as if it were not there; unsuppressed, it is made again; one undo takes the suppressing back", () => {
  let s = pocket();
  assert.equal(volume(s), 920);
  const made = suppressCommand(scene(s), "s_101");
  assert.deepEqual(made, { ok: true, command: { type: "suppressStep", id: "s_101", on: true }, on: true });
  s = run(s, { type: "suppressStep", id: "s_101", on: true });
  assert.deepEqual(scene(s).steps.map((x) => [x.id, isSuppressed(x)]), [["s_100", false], ["s_101", true]], "it is still in the list of steps, in its place");
  assert.equal(step(s, "s_101").params.depth, 5, "with its numbers");
  assert.equal(volume(s), 1000, "the block without its pocket");
  assert.deepEqual(s.outcome.errors, {}, "a suppressed step is not a failed one");
  assert.ok(!graphOf(scene(s)).ops.some((o) => o.id === "x_s_101" || o.id.startsWith("s_s_101")), "nothing is asked of the kernel for it");
  assert.ok(graphOf(scene(s)).ops.some((o) => o.id === "x_s_100"));
  assert.deepEqual(suppressCommand(scene(s), "s_101"), { ok: true, command: { type: "suppressStep", id: "s_101", on: false }, on: false }, "the same icon unsuppresses it");
  const back = run(s, { type: "suppressStep", id: "s_101", on: false });
  assert.equal(volume(back), 920);
  const st = reduce(createState(s), { type: "undo" }, env);
  assert.equal(isSuppressed(step(st.session, "s_101")), false, "one undo");
  assert.equal(volume(st.session), 920);
  assert.equal(isSuppressed(step(reduce(st, { type: "redo" }, env).session, "s_101")), true, "and redo suppresses it again");
});

test("[in_2704] a step after a suppressed one that needs what it made is kept, marked, and says why; it comes back when the step is unsuppressed", () => {
  let st = createState(pocket());
  st = reduce({ ...st, panel: "history" }, { type: "panelRow", id: "s_100", act: "suppress" }, env);
  const s = st.session;
  assert.deepEqual(scene(s).steps.map((x) => x.id), ["s_100", "s_101"], "neither step is deleted");
  assert.equal(isSuppressed(step(s, "s_100")), true);
  assert.equal(bodies(s), 0, "the block is not made, and the cut has nothing to cut");
  assert.match(s.outcome.errors["s_101"] ?? "", /nothing to cut from/, "the cut fails as a step that cannot be made does");
  assert.equal(s.outcome.errors["s_100"], undefined);
  const cut = stepRow(st, "s_101");
  assert.match(cut.error ?? "", /nothing to cut from/);
  assert.match(cut.error ?? "", /is suppressed/, "its row says a step before it is suppressed");
  assert.match(cut.error ?? "", /unsuppressed/);
  assert.match(st.session.message ?? "", /is suppressed: the model is made without it/);
  assert.match(st.session.message ?? "", /1 later step could not be made without it/);
  assert.equal(st.stepSel, "s_100", "the step stays the chosen one");
  st = reduce(st, { type: "panelRow", id: "s_100", act: "suppress" }, env);
  assert.equal(isSuppressed(step(st.session, "s_100")), false);
  assert.deepEqual(st.session.outcome.errors, {}, "the cut is made again by itself");
  assert.equal(volume(st.session), 920);
  assert.match(st.session.message ?? "", /is unsuppressed/);
});

test("[in_2704] suppressing a step that made a body of its own takes only that body away", () => {
  let s = two();
  assert.equal(bodies(s), 2);
  s = run(s, { type: "suppressStep", id: "s_100", on: true });
  assert.equal(bodies(s), 1, "the second block is made without the first");
  assert.equal(volume(s), 1000);
  assert.deepEqual(s.outcome.errors, {});
  s = run(s, { type: "suppressStep", id: "s_100", on: false });
  assert.equal(bodies(s), 2);
});

test("[in_2704] it is saved in the file: opened again the step is still suppressed and the model is made without it; a file with nothing suppressed has no mark in it", () => {
  const s = run(pocket(), { type: "suppressStep", id: "s_101", on: true });
  const text = saveText(s);
  assert.ok(text.includes('"suppressStep"'));
  const opened = openSession(kernel, text);
  assert.ok(opened.ok);
  if (!opened.ok) return;
  assert.equal(isSuppressed(step(opened.value, "s_101")), true);
  assert.equal(volume(opened.value), 1000);
  const again = run(opened.value, { type: "suppressStep", id: "s_101", on: false });
  assert.equal(volume(again), 920, "and can be unsuppressed after opening");
  const plain = saveText(pocket());
  assert.ok(!plain.includes("suppress"), "a model with nothing suppressed is written as before");
  const old = openSession(kernel, plain);
  assert.ok(old.ok && scene(old.value).steps.every((x) => !isSuppressed(x)) && volume(old.value) === 920, "and reads as before");
});

test("[in_2704] the History rows: every step has the suppress icon; a suppressed step's row is marked, keeps its icon and its bin, and has no pencil; sketches and steps to come have no icon", () => {
  let st: AppState = { ...createState(pocket()), panel: "history" };
  assert.deepEqual(historyRows(st).filter((r) => !r.child && !r.id.startsWith("sk:")).map((r) => [r.id, !!r.suppress, !!r.suppressed, !!r.fields?.length]), [["s_100", true, false, true], ["s_101", true, false, true]]);
  assert.ok(historyRows(st).filter((r) => r.id.startsWith("sk:")).every((r) => !r.suppress), "a sketch is not a step");
  st = reduce(st, { type: "panelRow", id: "s_101", act: "suppress" }, env);
  const row = stepRow(st, "s_101");
  assert.deepEqual([row.suppressed, row.suppress, row.removable, row.fields, row.error], [true, true, true, undefined, undefined]);
  assert.equal(stepRow(st, "s_100").suppressed, undefined);
  // choosing the row says what it is, and lights nothing (it made nothing)
  const chosen = reduce(st, { type: "panelRow", id: "s_101", act: "select" }, env);
  assert.match(chosen.session.message ?? "", /is suppressed/);
  assert.deepEqual(chosen.session.click.selection, []);
  // at an earlier step gone to, the steps to come are faded and have no icons; a suppressed one is still struck through
  const gone = reduce(st, { type: "stepGo", id: "s_100" }, env);
  const later = historyRows(gone).find((r) => r.id === "s_101" && r.future)!;
  assert.deepEqual([later.suppress, later.suppressed], [undefined, true]);
});

test("[in_2704] a step of a gear is not suppressed by itself, and says so; a step that is not there cannot be", () => {
  const gearStep: Step = { id: "s_5", type: "extrude", parts: [], params: { depth: 4, gear: "g_1" } };
  const sc: Scene = { ...emptyScene(), steps: [gearStep, { id: "s_6", type: "move", parts: [], params: { axis: 0, value: 1 } }] };
  assert.equal(suppressRefusal(sc, "s_5"), SUPPRESS_WORDS.gear);
  assert.deepEqual(suppressCommand(sc, "s_5"), { ok: false, why: SUPPRESS_WORDS.gear });
  assert.equal(suppressRefusal(sc, "s_6"), null);
  assert.equal(suppressRefusal(sc, "s_7"), SUPPRESS_WORDS.nothing);
});

test("[in_2704] the words: what is said when a step is suppressed and unsuppressed, and what a failed step after a suppressed one adds to its reason", () => {
  assert.equal(suppressSaid("Extrude 10 mm", true, 0), "Extrude 10 mm is suppressed: the model is made without it");
  assert.match(suppressSaid("Extrude 10 mm", true, 2), /2 later steps could not be made without it: they are marked in the History list and come back when this step is unsuppressed/);
  assert.match(suppressSaid("Extrude 10 mm", true, 1), /1 later step could not be made without it: it is marked in the History list and comes back/);
  assert.equal(suppressSaid("Extrude 10 mm", false, 0), "Extrude 10 mm is unsuppressed: the model is made with it again");
  assert.equal(afterSuppressed("the edge is gone", []), "the edge is gone", "no step before it is suppressed: its reason as it was");
  assert.match(afterSuppressed("the edge is gone", ["Extrude 10 mm"]), /^the edge is gone\. Extrude 10 mm, before it, is suppressed: this step may need what it made/);
  assert.match(afterSuppressed("the edge is gone", ["Extrude 10 mm", "Fillet 2 mm"]), /Steps before it are suppressed \(Extrude 10 mm, Fillet 2 mm\)/);
});

test("[in_2704] Suppress is on the Keyboard list under Edit with no key at first; a key set for it suppresses the step chosen in the History list, and again unsuppresses it; with no step chosen it says what to do", () => {
  assert.deepEqual(KEY_ACTIONS.find((a) => a.id === "suppress"), { id: "suppress", label: SUPPRESS_WORDS.label, group: "Edit" });
  assert.equal(settings.input.keys.suppress, undefined, "no key until the person sets one");
  const keys = { ...settings.input.keys, suppress: ["q"] };
  const intents = keyIntents({ kind: "key", key: "q", down: true, mods: { shift: false, ctrl: false, alt: false }, t: 0 }, { ...settings.input, keys });
  assert.deepEqual(intents, [{ type: "runAction", id: "step:suppress" }]);
  let st: AppState = { ...createState(pocket()), panel: "history" };
  const none = reduce(st, intents[0]!, env);
  assert.equal(none.session.message, SUPPRESS_WORDS.nothing);
  assert.ok(scene(none.session).steps.every((x) => !isSuppressed(x)));
  st = reduce(st, { type: "panelRow", id: "s_101", act: "select" }, env);
  assert.equal(st.stepSel, "s_101");
  st = reduce(st, intents[0]!, env);
  assert.equal(isSuppressed(step(st.session, "s_101")), true);
  assert.equal(st.stepSel, "s_101", "it stays chosen, so the key pressed again puts it back");
  st = reduce(st, intents[0]!, env);
  assert.equal(isSuppressed(step(st.session, "s_101")), false);
  assert.equal(volume(st.session), 920);
});

test("[in_2704] a step is not suppressed while a step's numbers, an operation or a tool is open: it says to close it first", () => {
  const open: AppState = { ...createState(pocket()), panel: "history", stepEdit: "s_100" };
  const tried = doSuppress(open, "s_101");
  assert.equal(isSuppressed(step(tried.session, "s_101")), false);
  assert.match(tried.session.message ?? "", /finish or close what is open first/);
  assert.equal(doSuppress(open, "s_999"), open, "a step that is not there: nothing");
});

test("[in_2704] the row's icons: there is a suppress icon, and the four places take about the room the three took, so the name keeps its length", () => {
  assert.match(iconSvg("suppress"), /<svg/);
  assert.notEqual(iconSvg("suppress"), iconSvg("trash"), "it is not the bin");
  assert.equal(ROW_ICONS.places, 4);
  assert.ok(6 + ROW_ICONS.places * ROW_ICONS.width <= 3 * 26 + 3 * 6 + 14, "no more than a few px wider than the eye, the pencil and the bin with their gaps were");
  assert.deepEqual(SUPPRESSED_LOOK, { decoration: "line-through", opacity: ".5" });
});

/** The body the step `id` made, as a step names it (`params.body`) and as it is picked. */
const bodyOf = (s: Session, id: string) => Object.values(scene(s).parts).find((p) => p.kind === "body" && (p as { id?: string }).id === `x_${id}`)!;
/** Two blocks apart and a Move of the second by itself (`s_102`, which names the body `x_s_101`). */
function twoAndMove(s0: Session = two()): Session {
  return run(s0, { type: "addStep", step: { id: "s_102", type: "move", parts: [bodyOf(s0, "s_101").ref], params: { axis: 0, value: 5, body: "x_s_101" } } } as never);
}

test("[in_2704] a later step that names a body (a Move of one body of two) is not done to the body that is left when the step that made its body is suppressed: it is kept, marked, and says why", () => {
  let st = createState(twoAndMove());
  assert.deepEqual(st.session.outcome.errors, {});
  assert.ok(graphOf(scene(st.session)).ops.some((o) => o.id === "x_s_102"));
  st = reduce({ ...st, panel: "history" }, { type: "panelRow", id: "s_101", act: "suppress" }, env);
  assert.equal(bodies(st.session), 1, "the first block is left");
  assert.equal(st.session.outcome.errors["s_102"], BODY_SUPPRESSED, "the Move fails: its body is not there");
  assert.ok(!graphOf(scene(st.session)).ops.some((o) => o.id === "x_s_102"), "the kernel is not asked to move the body that is left");
  assert.match(stepRow(st, "s_102").error ?? "", /the step that made it is suppressed/);
  assert.match(st.session.message ?? "", /1 later step could not be made without it/);
  st = reduce(st, { type: "panelRow", id: "s_101", act: "suppress" }, env);
  assert.deepEqual(st.session.outcome.errors, {}, "unsuppressed, the Move is made again");
  assert.ok(graphOf(scene(st.session)).ops.some((o) => o.id === "x_s_102"));
  // a step that names a body another step made is not touched by the suppressing: the first block suppressed, the Move of the second is still made
  const other = run(twoAndMove(), { type: "suppressStep", id: "s_100", on: true });
  assert.deepEqual(other.outcome.errors, {});
  assert.ok(graphOf(scene(other)).ops.some((o) => o.id === "x_s_102"));
});

test("[in_2704] the same for a repeat and a reshape of a named body, and for the further bodies a step made (`x_<step>.1`)", () => {
  const base = two();
  const ref = bodyOf(base, "s_101").ref;
  const cases: Step[] = [
    { id: "s_102", type: "pattern", parts: [ref], params: { mode: "linear", nx: 2, ny: 1, nz: 1, dx: 20, dy: 0, dz: 0, body: "x_s_101" } },
    { id: "s_102", type: "reshape", parts: [ref], params: { moves: "30,0,10>30,0,12", body: "x_s_101" } },
    { id: "s_102", type: "rotate", parts: [ref], params: { axis: 2, value: 30, body: "x_s_101.1" } },
  ];
  for (const stp of cases) {
    const sc: Scene = { ...scene(base), steps: [...scene(base).steps.map((x) => (x.id === "s_101" ? { ...x, suppressed: true as const } : x)), stp] };
    const made = buildGraph(sc);
    assert.equal(made.errors["s_102"], BODY_SUPPRESSED, stp.type);
    assert.ok(!made.graph.ops.some((o) => o.id === "x_s_102"), stp.type);
  }
});

/** The kernel answering later, as in the page: `deliver` gives the answer that is awaited (as `untaggedmode.test.ts` has it). */
function lagging(onChange: () => void) {
  let job: { id: number; graph: KernelGraph; draft?: boolean } | null = null;
  const listeners: ((e: { data: unknown }) => void)[] = [];
  const worker: WorkerLike = { postMessage: (m) => { job = m as typeof job; }, addEventListener: (t, f) => { if (t === "message") { listeners.push(f); f({ data: { ready: true } }); } } };
  const k = createAsyncKernel(onChange, worker);
  return { kernel: k as Kernel, deliver: (): boolean => { if (!job) return false; const j = job; job = null; kernel.draft = !!j.draft; const result = kernel.evaluate(j.graph); for (const f of listeners) f({ data: { id: j.id, result } }); return true; } };
}

test("[in_2704] with the kernel answering later (the page), how many later steps could not be made is said when the answer comes", () => {
  let st!: AppState;
  const lag = lagging(() => { if (st) st = { ...st, session: refresh(st.session) }; });
  const drain = (): void => { for (let i = 0; i < 40 && lag.deliver(); i++); };
  st = createState(createSession(lag.kernel));
  const go = (c: unknown): void => { st = { ...st, session: run(st.session, c as never) }; drain(); };
  const a = drawRectangle(scene(st.session), XY, [0, 0, 0], [10, 10, 0], [1, 0, 0], [0, 1, 0]); go(a.command);
  go({ type: "addStep", step: { id: "s_100", type: "extrude", parts: a.lines, params: { depth: 10 } } });
  const b = drawRectangle(scene(st.session), XY, [30, 0, 0], [40, 10, 0], [1, 0, 0], [0, 1, 0]); go(b.command);
  go({ type: "addStep", step: { id: "s_101", type: "extrude", parts: b.lines, params: { depth: 10, mode: "new" } } });
  go({ type: "addStep", step: { id: "s_102", type: "move", parts: [bodyOf(st.session, "s_101").ref], params: { axis: 0, value: 5, body: "x_s_101" } } });
  const c = drawRectangle(scene(st.session), XY, [3, 3, 0], [7, 7, 0], [1, 0, 0], [0, 1, 0]); go(c.command);
  go({ type: "addStep", step: { id: "s_103", type: "extrude", parts: c.lines, params: { depth: 5, mode: "cut" } } }); // (a model the kernel has not made without `s_101`: its answer has to be awaited)
  assert.deepEqual(st.session.outcome.errors, {});
  st = reduce({ ...st, panel: "history" }, { type: "panelRow", id: "s_101", act: "suppress" }, env);
  assert.equal(st.session.outcome.kernel?.stale, true, "the answer is still to come");
  assert.match(st.session.message ?? "", /is suppressed: the model is made without it$/, "the plain sentence at once");
  assert.ok(st.session.awaitSuppress, "and the rest is owed");
  drain();
  assert.equal(st.session.outcome.kernel?.stale ?? false, false);
  assert.match(st.session.message ?? "", /1 later step could not be made without it/, "said when the answer came");
  assert.equal(st.session.awaitSuppress, undefined, "said once");
  assert.equal(isSuppressed(step(st.session, "s_101")), true);
  // taken back before the answer comes: nothing is said of it afterwards
  st = reduce(st, { type: "panelRow", id: "s_101", act: "suppress" }, env); drain();
  st = { ...st, session: { ...st.session, awaitSuppress: { id: "s_101", name: "Extrude", on: true, before: standingOf(st.session) }, message: null } };
  st = { ...st, session: refresh(st.session) };
  assert.equal(st.session.awaitSuppress, undefined);
  assert.equal(st.session.message, null, "the last change is not that suppress any more");
});

test("[in_2704] what the suppressing left hanging is said after it and still flashes: a warning of the change (a mate, a constraint, a sketch on a face) is not replaced by the suppress's own sentence", () => {
  const before = pocket();
  const next = run(before, { type: "suppressStep", id: "s_100", on: true });
  // the change's own count of steps is said in the suppress's words, once
  const plain = suppressTold(standingOf(before), next, { id: "s_100", name: "Extrude", on: true });
  assert.match(plain.message ?? "", /^Extrude is suppressed: the model is made without it\. 1 later step could not be made without it/);
  assert.ok(!/Also:/.test(plain.message ?? ""), plain.message ?? "");
  // a warning the change gave, and what it makes flash, are kept
  const warned = { ...next, message: "a mate is no longer true (a face is gone): \"Put the mates back\" in the ⋯ menu makes them again", conflict: { culprits: [], victims: ["m_1"] } };
  const told = suppressTold(standingOf(before), warned, { id: "s_100", name: "Extrude", on: true });
  assert.match(told.message ?? "", /^Extrude is suppressed/);
  assert.match(told.message ?? "", /Also: a mate is no longer true/);
  assert.deepEqual(told.conflict, { culprits: [], victims: ["m_1"] }, "the mate still flashes");
  // a constraint that lost its edge with the answer, said by nobody yet (the answer came late): said, and it flashes
  const lost = { ...next, message: null, outcome: { ...next.outcome, lost: ["r_9"] } };
  const late = suppressTold(standingOf(before), lost, { id: "s_100", name: "Extrude", on: true }, { prior: null });
  assert.match(late.message ?? "", /Also: a constraint to an edge of the body has lost it \(r_9\)/);
  assert.deepEqual(late.conflict?.victims, ["r_9"]);
  // late, with nothing to add: what is on screen is left as it is
  const calm = run(before, { type: "suppressStep", id: "s_101", on: true });
  const same = suppressTold(standingOf(before), { ...calm, message: "2 of 3 here" }, { id: "s_101", name: "Extrude", on: true }, { prior: "2 of 3 here" });
  assert.equal(same.message, "2 of 3 here");
});

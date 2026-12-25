// A cut that breaks through stays through (`dec_feature_through_cut`, `in_2703`, `in_2704`): the mark a step carries for it (`operation/throughcut.ts`), how a command asks for it and how the kernel's
// answer is written in, the words of the History row and of the number, and the ghost. No kernel here: the kernel's side is `throughkernel.test.ts`.
// Written to be run in a testing session; not run when written.
import test from "node:test";
import assert from "node:assert/strict";
import { emptyScene } from "../src/operation/scene.ts";
import type { Scene, Step } from "../src/operation/scene.ts";
import type { Command } from "../src/operation/commands.ts";
import { THROUGH, throughBits, canStayThrough, keptThrough, throughAsk, throughWalls, withWalls, askThrough, setsThrough, answerThrough, answeredScene, askingSteps, addsStep } from "../src/operation/throughcut.ts";
import { newHistory, exec, amend, undo, redo } from "../src/operation/history.ts";
import { stepLabel } from "../src/interaction/panels.ts";
import { throughWords } from "../src/interaction/bar.ts";
import { settings } from "../src/shared/settings.ts";

const cut = (params: Step["params"] = {}): Step => ({ id: "s_1", type: "extrude", parts: [], params: { depth: 10, mode: "cut", ...params } });
const sceneWith = (...steps: Step[]): Scene => ({ ...emptyScene(), steps });
const add = (st: Step): Command => ({ type: "addStep", step: st });
const stepOf = (c: Command): Step => (c as Extract<Command, { type: "addStep" }>).step;
const paramsOf = (c: Command): Record<string, number | string> => (c as Extract<Command, { type: "setStepParams" }>).params;

test("[in_2704] which steps can stay through: an extrusion that says it cuts and a flat face pushed in; not a piece, a slanted cut, a gear's cut or a pull", () => {
  assert.ok(canStayThrough(cut()));
  assert.ok(!canStayThrough(cut({ mode: "add" })), "a piece joined on");
  assert.ok(!canStayThrough({ type: "extrude", params: { depth: 10 } }), "an extrusion that has not said what it is, is asked when it says it cuts");
  assert.ok(!canStayThrough(cut({ slantx: 0.2 })), "a slanted cut");
  assert.ok(!canStayThrough(cut({ gear: "g_1" })), "a gear's own cut");
  assert.ok(canStayThrough({ type: "pushPull", params: { depth: -5, nx: 0, px: 0 } }), "a flat face pushed in");
  assert.ok(!canStayThrough({ type: "pushPull", params: { depth: 5 } }), "a face pulled out");
  assert.ok(!canStayThrough({ type: "pushPull", params: { depth: -5, extend: 1 } }), "a face moved with its neighbours carried on");
  assert.ok(!canStayThrough({ type: "pushPull", params: { depth: -5, cax: 2 } }), "a round face");
});

test("[in_2704] a cut that is made asks whether it comes out of the far side, every way it goes; a mark it came with is not taken over; a piece asks nothing", () => {
  const sc = sceneWith();
  assert.equal(stepOf(askThrough(sc, add(cut()))).params.through, THROUGH.askFwd, "one way");
  assert.equal(stepOf(askThrough(sc, add(cut({ both: 1 })))).params.through, THROUGH.askFwd | THROUGH.askBack, "both ways: each is asked");
  assert.equal(stepOf(askThrough(sc, add(cut({ through: 3 })))).params.through, THROUGH.askFwd, "a step copied with its mark is judged where it now stands");
  const piece = add(cut({ mode: "add" }));
  assert.equal(askThrough(sc, piece), piece, "a piece is left as it is");
  assert.equal("through" in stepOf(askThrough(sc, add(cut({ mode: "new", through: 1 })))).params, false, "a piece that came with a mark loses it");
  const batch = askThrough(sc, { type: "batch", commands: [add(cut())] }) as Extract<Command, { type: "batch" }>;
  assert.equal(stepOf(batch.commands[0]!).params.through, THROUGH.askFwd, "inside a batch too");
  assert.equal(stepOf(askThrough(sc, add({ id: "s_2", type: "pushPull", parts: [], params: { depth: -4, nx: 0, px: 0 } }))).params.through, THROUGH.askFwd, "a face pushed in asks");
});

test("[in_2704] a changed depth asks again (so a depth shorter than the body ends as an ordinary cut); the same depth given again keeps the mark", () => {
  const kept = sceneWith(cut({ through: THROUGH.fwd }));
  assert.equal(paramsOf(askThrough(kept, { type: "setStepParams", id: "s_1", params: { depth: 6 } })).through, THROUGH.askFwd, "a new depth: judged afresh");
  const same: Command = { type: "setStepParams", id: "s_1", params: { depth: 10 } };
  assert.equal(askThrough(kept, same), same, "the step opened and closed with its depth as it was: nothing is asked, the mark stays");
  const other: Command = { type: "setStepParams", id: "s_1", params: { locked: 1 } };
  assert.equal(askThrough(kept, other), other, "another number of the step: the mark stays");
  const old = sceneWith(cut());
  assert.equal(paramsOf(askThrough(old, { type: "setStepParams", id: "s_1", params: { depth: 12 } })).through, THROUGH.askFwd, "a cut of a file from before, once its depth is changed by hand, is asked as any cut is");
  assert.equal(paramsOf(askThrough(kept, { type: "setStepParams", id: "s_1", params: { depth: 10, mode: "cut" }, replace: true })).through, THROUGH.fwd, "all the step's numbers given again: the mark is one of them");
  assert.equal(paramsOf(askThrough(kept, { type: "setStepParams", id: "s_1", params: { mode: "add" } })).through, 0, "a cut turned into a piece loses the mark");
});

test("[in_2704] both ways: turning it on asks about the new way only, turning it off forgets the other way; each way is its own", () => {
  const kept = sceneWith(cut({ through: THROUGH.fwd }));
  assert.equal(paramsOf(askThrough(kept, { type: "setStepParams", id: "s_1", params: { both: 1 } })).through, THROUGH.fwd | THROUGH.askBack, "the way it was through stays, the new way is asked");
  const both = sceneWith(cut({ both: 1, through: THROUGH.fwd | THROUGH.back }));
  assert.equal(paramsOf(askThrough(both, { type: "setStepParams", id: "s_1", params: { both: 0 } })).through, THROUGH.fwd, "one way again: only that way's mark is left");
  assert.deepEqual(keptThrough(cut({ both: 1, through: THROUGH.back })), { fwd: false, back: true }, "through the other way only");
  assert.deepEqual(keptThrough(cut({ through: THROUGH.fwd | THROUGH.back })), { fwd: true, back: false }, "a cut that goes one way has no other way");
  assert.deepEqual(keptThrough(cut({ through: THROUGH.fwd | THROUGH.askFwd })), { fwd: false, back: false }, "a way that is still to be judged is not kept yet");
});

test("[in_2704] what the kernel is told: 1 for a way kept through, 2 for a way to be judged, nothing for an ordinary cut", () => {
  assert.equal(throughAsk(cut()), null, "an ordinary cut, and every cut of a file from before: nothing");
  assert.equal(throughAsk(cut({ through: 0 })), null);
  assert.deepEqual(throughAsk(cut({ through: THROUGH.fwd })), { fwd: 1 });
  assert.deepEqual(throughAsk(cut({ through: THROUGH.askFwd })), { fwd: 2 });
  assert.deepEqual(throughAsk(cut({ both: 1, through: THROUGH.fwd | THROUGH.askBack })), { fwd: 1, back: 2 });
  assert.deepEqual(throughAsk(cut({ through: THROUGH.fwd | THROUGH.back })), { fwd: 1 }, "the other way's mark says nothing while the cut goes one way");
  assert.equal(throughAsk(cut({ mode: "add", through: 1 })), null, "a piece says nothing");
  assert.equal(throughBits(cut({ through: "junk" })), 0, "a mark that is no number is none");
});

test("[in_2704] the answer is written into the command that asked: a mark when it is through, none at all on a step that is added and is not", () => {
  const asked = askThrough(sceneWith(), add(cut()));
  assert.ok(setsThrough(asked, "s_1", true) && addsStep(asked, "s_1"));
  assert.equal(stepOf(answerThrough(asked, "s_1", 1)).params.through, 1, "through: the step says so");
  assert.equal("through" in stepOf(answerThrough(asked, "s_1", 0)).params, false, "not through: the step is as steps always were");
  const edit = askThrough(sceneWith(cut({ through: 1 })), { type: "setStepParams", id: "s_1", params: { depth: 4 } });
  assert.equal(paramsOf(answerThrough(edit, "s_1", 0)).through, 0, "a depth changed to a blind one: the mark is cleared");
  assert.ok(!addsStep(edit, "s_1"));
  // the scene, as replaying the answered command leaves it
  const asking = sceneWith(cut({ through: THROUGH.askFwd }));
  assert.deepEqual(askingSteps(asking), ["s_1"]);
  assert.equal(answeredScene(asking, "s_1", 1, true).steps[0]!.params.through, 1);
  assert.equal("through" in answeredScene(asking, "s_1", 0, true).steps[0]!.params, false);
  assert.equal(answeredScene(asking, "s_1", 0, false).steps[0]!.params.through, 0);
  const settledScene = sceneWith(cut({ through: 1 }));
  assert.equal(answeredScene(settledScene, "s_1", 0, true), settledScene, "a step that is not asking is left alone");
});

test("[in_2704] amending the command keeps the list, the cursor and undo as they were, and the scenes after it say the same as a replay would", () => {
  let h = newHistory(emptyScene());
  const asked = askThrough(h.scene, add(cut()));
  h = (exec(h, asked) as { ok: true; value: typeof h }).value;
  h = (exec(h, { type: "setStepParams", id: "s_1", params: { locked: 1 } }) as { ok: true; value: typeof h }).value;
  const done = amend(h, [{ index: 0, command: (c) => answerThrough(c, "s_1", 1), patch: (sc) => answeredScene(sc, "s_1", 1, true) }]);
  assert.equal(done.commands.length, 2);
  assert.equal(done.cursor, 2);
  assert.equal(done.scene.steps[0]!.params.through, 1, "the scene shown has the answer");
  assert.equal(done.snapshots[1]!.steps[0]!.params.through, 1, "and the scene after the command that asked");
  assert.equal(done.snapshots[0]!.steps.length, 0, "the scene before it is untouched");
  const back = undo(done);
  assert.equal(back.scene.steps[0]!.params.through, 1, "one step back: the answer is there, it is not a step of its own");
  assert.equal(redo(back).scene.steps[0]!.params.locked, 1);
  // replaying the amended commands gives the same steps
  let again = newHistory(emptyScene());
  for (const c of done.commands) again = (exec(again, c) as { ok: true; value: typeof again }).value;
  assert.deepEqual(again.scene.steps, done.scene.steps);
  assert.equal(amend(h, [{ index: 5, command: () => asked, patch: (sc) => sc }]), h, "a command that is not in the list: nothing");
});

test("[in_2704] the History row of a cut kept through reads \"Cut through\" in the detailed display, and the button of a selected cut says it stays through", () => {
  const was = settings.display.detailed;
  try {
    settings.display.detailed = true;
    assert.equal(stepLabel(cut({ through: THROUGH.fwd })), "Cut through");
    assert.equal(stepLabel(cut({ both: 1, through: THROUGH.fwd | THROUGH.back })), "Cut through both ways");
    assert.match(stepLabel(cut({ both: 1, through: THROUGH.fwd })), /^Cut 10.*, through one way$/);
    assert.match(stepLabel(cut()), /^Cut 10/, "an ordinary cut keeps its number");
    assert.match(stepLabel(cut({ through: THROUGH.askFwd })), /^Cut 10/, "one that is still to be judged is not called through");
    settings.display.detailed = false;
    assert.match(stepLabel(cut({ through: THROUGH.fwd })), /^Extrude 10/, "the plain display names the operation only, as before");
  } finally { settings.display.detailed = was; }
  assert.equal(throughWords(undefined, false), "");
  assert.equal(throughWords({ fwd: false, back: false }, true), "");
  assert.match(throughWords({ fwd: true, back: false }, false), /stays through when the body changes/);
  assert.match(throughWords({ fwd: true, back: false }, true), /^\. One way/);
});

test("[in_2801] the mark says what each kept way came out of; a mark from before says nothing of it; a new depth forgets it, a turn to both ways keeps the first way's", () => {
  const two = withWalls(THROUGH.fwd, { fwd: { n: 2, far: true } });
  assert.equal(throughBits(cut({ through: two })), THROUGH.fwd, "the bits are the bits they were");
  assert.deepEqual(keptThrough(cut({ through: two })), { fwd: true, back: false });
  assert.deepEqual(throughAsk(cut({ through: two })), { fwd: 1 });
  assert.deepEqual(throughWalls(cut({ through: two })), { fwd: { n: 2, far: true } }, "two walls, and it left the far side of the body");
  assert.deepEqual(throughWalls(cut({ through: withWalls(THROUGH.fwd, { fwd: { n: 1, far: false } }) })), { fwd: { n: 1, far: false } }, "one wall, with more of the body beyond");
  assert.equal(throughWalls(cut({ through: THROUGH.fwd })), null, "a mark from before `in_2801`: nothing is said, and the kernel works it out from the depth as it did");
  assert.equal(withWalls(THROUGH.fwd, undefined), THROUGH.fwd, "an answer with no word of the walls is the mark as it was");
  assert.equal(withWalls(0, { fwd: { n: 2, far: true } }), 0, "a way that is not through says nothing of walls");
  assert.deepEqual(throughWalls(cut({ both: 1, through: withWalls(THROUGH.fwd | THROUGH.back, { fwd: { n: 2, far: true }, back: { n: 1, far: false } }) })), { fwd: { n: 2, far: true }, back: { n: 1, far: false } }, "each way its own");
  // the answer is written into the command with what it came out of
  const asked = askThrough(sceneWith(), add(cut()));
  assert.deepEqual(throughWalls(stepOf(answerThrough(asked, "s_1", two))), { fwd: { n: 2, far: true } });
  // a changed depth asks again and keeps nothing of the old answer
  const sc = sceneWith(cut({ through: two }));
  assert.equal(paramsOf(askThrough(sc, { type: "setStepParams", id: "s_1", params: { depth: 12 } })).through, THROUGH.askFwd);
  // turned to both ways: the first way keeps its mark whole, the new way is asked; the answer for both keeps the first way's walls
  const turned = paramsOf(askThrough(sc, { type: "setStepParams", id: "s_1", params: { both: 1 } })).through as number;
  assert.equal(turned, two | THROUGH.askBack);
  assert.deepEqual(throughWalls(cut({ both: 1, through: turned })), { fwd: { n: 2, far: true } }, "the kernel is told what the kept way came out of while the other is judged");
  // the same numbers given again keep the mark whole
  const same = { type: "setStepParams", id: "s_1", params: { depth: 10 } } as Command;
  assert.equal(askThrough(sc, same), same);
});

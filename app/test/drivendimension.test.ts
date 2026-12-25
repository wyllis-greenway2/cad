// A dimension that clashes can be added as a read-only number that follows the drawing, and what clashes is shown red (`dec_feature_driven_dimensions`, `in_3488` question 19).
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { createSession, run, scene } from "../src/interaction/session.ts";
import { solveScene } from "../src/interaction/engine.ts";
import type { Session } from "../src/interaction/session.ts";
import { createState, reduce } from "../src/interaction/controller.ts";
import type { AppState } from "../src/interaction/controller.ts";
import { frameOf } from "../src/interaction/frame.ts";
import { drawSquaredRectangle } from "../src/operation/build.ts";
import { actionsFor } from "../src/interaction/actions.ts";
import { annotationsOf, annotationsFor } from "../src/interaction/annotations.ts";
import { apply } from "../src/operation/commands.ts";
import type { Vec3 } from "../src/math/vec.ts";
import type { Ref } from "../src/shared/ref.ts";

await kernel.init();
const XY = "w/XY" as never;
type L = { ref: string; a: string; b: string };

function rectangle() {
  let s: Session = createSession(kernel);
  s = run(s, drawSquaredRectangle(scene(s), XY, [0, 0, 0], [40, 20, 0], [1, 0, 0], [0, 1, 0]).command);
  const lines = Object.values(scene(s).parts).filter((p) => p.kind === "line" && p.origin === "drawn") as unknown as L[];
  const at = (id: string) => (scene(s).parts[id as never] as unknown as { at: Vec3 }).at;
  const side = (y: number) => lines.find((l) => at(l.a)[1] === y && at(l.b)[1] === y)!;
  const length = (st: Session, l: L, n?: number) => run(st, actionsFor(scene(st), [l.ref as Ref]).find((x) => x.id === "length")!.run(n));
  return { s, bottom: side(0), top: side(20), length };
}
const lengths = (s: Session) => scene(s).relations.filter((r) => r.kind === "length");

test("a dimension the others already set is not added, and is offered as read-only; what sets it is named to be shown red", () => {
  const { s, bottom, top, length } = rectangle();
  const first = length(s, bottom, 40);
  const again = length(first, top);
  assert.match(again.message ?? "", /already true/);
  assert.equal(lengths(again).length, 1, "nothing was added");
  assert.ok(again.conflict?.readOnly, "offered as read-only");
  assert.ok(again.conflict!.victims.includes(lengths(first)[0]!.id), "the length that sets it is red");
  assert.equal(again.conflict!.retry, undefined, "nothing to delete to go on");

  const added = run(again, again.conflict!.readOnly!);
  assert.equal(added.conflict, null);
  const driven = lengths(added).find((r) => r.driven)!;
  assert.equal(driven.locked, false);
  assert.equal(driven.value, 40);
  const a = annotationsOf(scene(added), [driven.id])[0]!;
  assert.ok(a.driven && !a.editable && !a.locked, "a read-only number");
  assert.equal(a.value, 40);
});

test("a read-only dimension follows the drawing when the size that drives it changes", () => {
  const { s, bottom, top, length } = rectangle();
  let st = length(s, bottom, 40);
  st = run(st, length(st, top).conflict!.readOnly!);
  const driven = lengths(st).find((r) => r.driven)!;
  st = length(st, bottom, 55);
  assert.equal(st.message, null, "the read-only one holds nothing back");
  assert.equal(st.conflict, null);
  assert.ok(Math.abs(annotationsFor(scene(st), [top.ref as Ref], null).find((a) => a.relationId === driven.id)!.value! - 55) < 1e-6);
});

test("a clashing number is refused, red and deletable as before, and can also be added as read-only", () => {
  const { s, bottom, top, length } = rectangle();
  const first = length(s, bottom, 40);
  const refused = length(first, top, 25);
  assert.ok(refused.conflict?.victims.length && refused.conflict.retry && refused.conflict.readOnly);
  const added = run(refused, refused.conflict!.readOnly!);
  assert.equal(lengths(added).find((r) => r.driven)!.value, 40, "what the drawing measures, not what was typed");
});

test("locking a read-only dimension that others set is refused and it stays read-only; once free it drives", () => {
  const { s, bottom, top, length } = rectangle();
  let st = length(s, bottom, 40);
  st = run(st, length(st, top).conflict!.readOnly!);
  const driven = lengths(st).find((r) => r.driven)!;
  const lock = { type: "setRelationValue", id: driven.id, value: 40, locked: true } as const;
  const refused = run(st, lock);
  assert.ok(refused.conflict?.victims.length);
  assert.ok(refused.conflict!.implied && !refused.conflict!.retry, "red only: no button that would delete all of them at once");
  assert.ok(lengths(refused).find((r) => r.id === driven.id)!.driven);
  const freed = run(st, { type: "removeRelation", id: lengths(st).find((r) => !r.driven)!.id });
  const locked = run(freed, lock);
  const now = lengths(locked)[0]!;
  assert.equal(now.locked, true);
  assert.equal(now.driven, undefined);
});

test("letting go and putting back constraints leaves a read-only dimension as it was", () => {
  const { s, bottom, top, length } = rectangle();
  let st = length(s, bottom, 40);
  st = run(st, length(st, top).conflict!.readOnly!);
  const driven = lengths(st).find((r) => r.driven)!;
  const let_go = apply(scene(st), { type: "lapseRelations", ids: [driven.id] });
  assert.ok(let_go.ok);
  assert.equal(let_go.value.relations.find((r) => r.id === driven.id)!.lapsed, undefined);
});

test("the padlock of a read-only number that others set flashes them red and offers no deleting", () => {
  const { s, bottom, top, length } = rectangle();
  let st = length(s, bottom, 40);
  st = run(st, length(st, top).conflict!.readOnly!);
  const driven = lengths(st).find((r) => r.driven)!;
  let app: AppState = createState(st);
  app = reduce(app, { type: "relation", act: "lock", id: driven.id }, { w: 800, h: 600, now: 0 } as never);
  assert.ok(app.flash?.victims.length, "red");
  assert.equal(frameOf(app, { w: 800, h: 600 }).refusal, null);
});

test("relations that cannot all hold stay red, and are shown while their sketch is open", () => {
  const { s, bottom, top, length } = rectangle();
  // (a file can hold such a pair: the two sides of a rectangle locked at different numbers)
  const first = length(s, bottom, 40);
  const made = apply(scene(first), { type: "addRelation", relation: { id: "r_900", kind: "length", parts: [top.ref as Ref], value: 25, locked: true } });
  assert.ok(made.ok);
  const bad: Session = { ...first, history: { ...first.history, scene: made.value }, outcome: { ...first.outcome, solve: solveScene(made.value) } };
  const open = frameOf({ ...createState(bad), sketchOn: { ref: XY, centre: [0, 0, 0], n: [0, 0, 1] } }, { w: 800, h: 600 });
  const red = open.annotations.filter((a) => a.clash).map((a) => a.relationId);
  assert.ok(red.includes("r_900") && red.includes(lengths(first)[0]!.id), "both are red with nothing selected");
  assert.equal(frameOf(createState(bad), { w: 800, h: 600 }).annotations.filter((a) => a.clash).length, 0, "no sketch open and nothing selected: nothing is shown");
});

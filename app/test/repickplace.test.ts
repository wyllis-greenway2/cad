// Pick again for a sketch on a face, a gear on a face and a hollow's open faces (`interaction/repickplace.ts`, `interaction/repick.ts`, `in_3487`): nothing moves before Apply, a face that cannot take the
// figures is refused, one command does it, and undo puts it back.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { createSession, scene, run } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { createState, reduce } from "../src/interaction/controller.ts";
import { startRepick, offerRepick } from "../src/interaction/repick.ts";
import { changeWords } from "../src/interaction/undoghost.ts";
import { startOp, opCommand } from "../src/interaction/operations.ts";
import { planeForDrawing } from "../src/interaction/tools.ts";
import { panelOf, markUnsure } from "../src/interaction/panels.ts";
import { frozenFigures } from "../src/compiler/compile.ts";
import { refresh } from "../src/interaction/session.ts";
import { toText, fromText } from "../src/operation/file.ts";
import { worldRef, type Ref } from "../src/shared/ref.ts";
import { drawRectangle } from "../src/operation/build.ts";
import { drawnPoints } from "../src/compiler/graph.ts";

await kernel.init();

const env = { w: 800, h: 600, now: 0 };
const XY = worldRef("XY");
type Face = { ref: Ref; kind: string; origin: string; stable?: string; mesh?: number[]; at: number[] };

/** the flat face of the body level at z, its triangles all with x above `x0` and below `x1` */
const level = (s: Session, z: number, x0 = -1e9, x1 = 1e9): Ref => {
  const f = (Object.values(scene(s).parts) as unknown as Face[]).find((p) => p.kind === "plane" && p.origin === "body" && !!p.mesh && p.mesh.every((v, i) => (i % 3 === 0 ? v > x0 && v < x1 : i % 3 === 2 ? Math.abs(v - z) < 1e-4 : true)));
  assert.ok(f, `a face at ${z} between ${x0} and ${x1}`);
  return f.ref;
};
const rect = (s: Session, plane: Ref, x0: number, y0: number, x1: number, y1: number, z = 0) => {
  const a = drawRectangle(scene(s), plane, [x0, y0, z], [x1, y1, z], [1, 0, 0], [0, 1, 0]);
  return { s: run(s, a.command), lines: a.lines };
};
const extrude = (s: Session, id: string, lines: Ref[], depth: number, mode?: "cut") => run(s, { type: "addStep", step: { id, type: "extrude", parts: lines, params: { depth, ...(mode ? { mode } : {}) } } } as never);
/** a rectangle drawn on a face of the body */
const onFace = (s: Session, face: Ref, x0: number, y0: number, x1: number, y1: number, z: number) => {
  const p = planeForDrawing(scene(s), face);
  if (p.command) s = run(s, p.command);
  return { ...rect(s, p.plane, x0, y0, x1, y1, z), plane: p.plane };
};
const sketchOf = (s: Session, line: Ref): string => (scene(s).parts[line] as { sketch: string }).sketch;
/** a block 60 by 20 by 10 with a boss 20 by 20 by 5 on its top at x 5 to 25, and a pocket 2 deep drawn on the boss */
const withPocket = () => {
  let r = rect(createSession(kernel), XY, -30, 0, 30, 20);
  let s = extrude(r.s, "s_100", r.lines, 10);
  const boss = onFace(s, level(s, 10), 5, 0, 25, 20, 10);
  s = extrude(boss.s, "s_101", boss.lines, 5);
  const pocket = onFace(s, level(s, 15), 10, 5, 14, 9, 15);
  s = extrude(pocket.s, "s_102", pocket.lines, -2, "cut");
  assert.deepEqual(s.outcome.errors, {});
  return { s, k: sketchOf(s, pocket.lines[0]!), line: pocket.lines[0]! };
};
const rows = (s: Session) => offerRepick(markUnsure(panelOf("history", scene(s), [], { ...s.outcome.errors, ...Object.fromEntries(Object.keys(s.outcome.adrift ?? {}).map((k) => [`sk:${k}`, "gone"])) }, null, s.history), scene(s), s.outcome.doubts), s)!.rows;
const heights = (s: Session, line: Ref): number[] => { const l = scene(s).parts[line] as { a: Ref; b: Ref }; return [l.a, l.b].map((r) => (scene(s).parts[r] as unknown as { at: number[] }).at[2]!); };
const enter = (st: ReturnType<typeof createState>) => reduce(st, { type: "typed", key: "Enter" } as never, env);
const pick = (st: ReturnType<typeof createState>, ref: Ref) => ({ ...st, repick: { ...st.repick!, view: { ...st.repick!.view, click: { ...st.repick!.view.click, selection: [ref] } } } });
const volume = (s: Session): number => (s.outcome.kernel as unknown as { volume: number }).volume;
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-3, `${a} against ${b}`);

test("a sketch whose face is gone: its row offers Pick again, and the figure and the cut go to the face picked", () => {
  let { s, k, line } = withPocket();
  assert.equal(rows(s).find((r) => r.id === `sk:${k}`)!.repick, undefined, "nothing to pick while the face is there");
  s = run(s, { type: "suppressStep", id: "s_101", on: true });
  assert.equal(s.outcome.adrift?.[k], "gone");
  assert.equal(rows(s).find((r) => r.id === `sk:${k}`)!.repick, "Choose its face again");
  const picking = startRepick(createState(s), `sk:${k}`);
  assert.ok(picking.repick);
  assert.deepEqual(picking.repick.view.click.selection, [], "no face is chosen for the person");
  const top = level(picking.repick.view, 10);
  const done = enter(pick(picking, top));
  assert.equal(done.repick, null, done.repick?.view.message ?? "");
  const n = done.session;
  assert.equal(n.outcome.adrift?.[k], undefined);
  assert.deepEqual(n.outcome.errors, {});
  assert.deepEqual(heights(n, line), [10, 10]);
  const pl = scene(n).parts[(scene(n).parts[line] as { plane: Ref }).plane] as never;
  assert.deepEqual(drawnPoints(scene(n), pl).map((p) => p[0]).sort((a, b) => a - b)[0], 10, "the figure did not move across the face");
  near(volume(n), 60 * 20 * 10 - 4 * 4 * 2);
  // a saved file opens to the same
  const again = fromText(toText(n.history), n.history.derive);
  assert.ok(again.ok);
  // and undo puts it back where it was, the cross of the pick leaves all as it was
  const back = reduce(done, { type: "undo" } as never, env).session;
  assert.equal(changeWords(scene(n), scene(back), () => "a step", true), "choosing a face");
  assert.deepEqual(heights(back, line), [15, 15]);
  const left = reduce(picking, { type: "escape" } as never, env);
  assert.equal(left.repick, null);
  assert.equal(left.session.history, s.history);
});

test("a face the figure would not lie on is refused, and nothing moves", () => {
  let { s, k } = withPocket();
  const other = onFace(s, level(s, 10, -31, 6), -28, 0, -20, 20, 10);
  s = extrude(other.s, "s_103", other.lines, 3);
  s = run(s, { type: "suppressStep", id: "s_101", on: true });
  // (the second boss is made after the pocket, so it is not in the model the sketch was drawn on)
  const picking = startRepick(createState(s), `sk:${k}`);
  assert.ok(picking.repick);
  const bottom = level(picking.repick.view, 0);
  const tried = enter(pick(picking, bottom));
  assert.equal(tried.repick, null, "the bottom is under the figure, so it takes it");
  let r = rect(createSession(kernel), XY, -30, 0, -20, 20);
  let a = extrude(r.s, "s_100", r.lines, 10);
  r = rect(a, XY, 10, 0, 30, 20);
  a = extrude(r.s, "s_101", r.lines, 15);
  const pocket = onFace(a, level(a, 15), 14, 5, 18, 9, 15);
  a = extrude(pocket.s, "s_102", pocket.lines, -2, "cut");
  a = run(a, { type: "suppressStep", id: "s_101", on: true });
  const key = sketchOf(a, pocket.lines[0]!);
  const on = startRepick(createState(a), `sk:${key}`);
  assert.ok(on.repick);
  const no = enter(pick(on, level(on.repick.view, 10)));
  assert.equal(no.repick?.view.message, "the figures would not lie on this face: choose a face under them");
  assert.equal(no.session.history, a.history);
});

test("a gear whose face is gone says so on its row, and goes to the face picked", () => {
  let r = rect(createSession(kernel), XY, -30, -30, 30, 30);
  let s = extrude(r.s, "s_100", r.lines, 10);
  const boss = onFace(s, level(s, 10), -20, -20, 20, 20, 10);
  s = extrude(boss.s, "s_101", boss.lines, 5);
  const p = planeForDrawing(scene(s), level(s, 15));
  if (p.command) s = run(s, p.command);
  s = run(s, { type: "gear", id: "g_200", plane: p.plane, at: [0, 0, 15], spec: { teeth: 12, module: 1, width: 4 } } as never);
  const step = scene(s).steps.find((x) => x.params.gear === "g_200")!.id;
  assert.equal(s.outcome.errors[step], undefined);
  s = run(s, { type: "suppressStep", id: "s_101", on: true });
  assert.ok(s.outcome.doubts?.[step], "the gear's step is marked");
  assert.equal(rows(s).find((x) => x.id === step)!.repick, "Choose its face again");
  const picking = startRepick(createState(s), step);
  assert.ok(picking.repick);
  const done = enter(pick(picking, level(picking.repick.view, 10)));
  assert.equal(done.repick, null, done.repick?.view.message ?? "");
  assert.equal(done.session.outcome.doubts?.[step], undefined);
  near(scene(done.session).gears![0]!.at[2], 10);
});

test("a hollow whose open face is gone is picked again, faces in and out", () => {
  let r = rect(createSession(kernel), XY, -30, 0, 30, 20);
  let s = extrude(r.s, "s_100", r.lines, 10);
  const boss = onFace(s, level(s, 10), 5, 0, 25, 20, 10);
  s = extrude(boss.s, "s_101", boss.lines, 5);
  const got = startOp(scene(s), [level(s, 15)], "hollow");
  assert.ok(got.ok);
  s = run(s, opCommand(scene(s), { ...got.op, value: 1, typed: "" }, { raw: true })!);
  const id = scene(s).steps.at(-1)!.id;
  assert.equal(scene(s).steps.at(-1)!.type, "hollow");
  assert.deepEqual(s.outcome.errors, {});
  s = run(s, { type: "suppressStep", id: "s_101", on: true });
  assert.ok(s.outcome.errors[id], "the open face is gone with the boss");
  assert.equal(rows(s).find((x) => x.id === id)!.repick, "Choose its faces again");
  const picking = startRepick(createState(s), id);
  assert.ok(picking.repick);
  assert.deepEqual(picking.repick.view.click.selection, [], "no face is chosen for the person");
  assert.equal(enter(picking).session.history, s.history, "nothing picked, nothing done");
  const done = enter(pick(picking, level(picking.repick.view, 10)));
  assert.equal(done.repick, null, done.repick?.view.message ?? "");
  assert.equal(done.session.outcome.errors[id], undefined);
  const p = scene(done.session).steps.find((x) => x.id === id)!.params;
  assert.equal(p.mode, "open");
  assert.equal(p.thickness, 1);
});

test("a sketch in doubt shows the face it is on now, and picking it again takes the \"?\" off", () => {
  let r = rect(createSession(kernel), XY, -30, 0, 30, 10);
  let s = extrude(r.s, "s_100", r.lines, 20);
  const first = onFace(s, level(s, 20), -2, -5, 2, 15, 20);
  s = extrude(first.s, "s_050", first.lines, -6, "cut");
  const on = onFace(s, level(s, 20, 0, 31), 22, 3, 27, 7, 20);
  s = extrude(on.s, "s_101", on.lines, -2, "cut");
  const k = sketchOf(s, on.lines[0]!);
  assert.deepEqual(s.outcome.errors, {});
  // a second slot, cut right through and put before the pocket in the list: it divides the face the pocket's sketch is on
  const slot = rect(s, XY, 14, -5, 18, 15);
  s = extrude(slot.s, "s_300", slot.lines, 20, "cut");
  const n = run(s, { type: "moveSteps", ids: ["s_300"], before: "s_050" } as never);
  assert.deepEqual(n.outcome.errors, {});
  assert.ok(n.outcome.doubts?.[`sk:${k}`], "the face was divided by the earlier cut");
  assert.equal(rows(n).find((x) => x.id === `sk:${k}`)!.repick, "Choose its face again");
  const picking = startRepick(createState(n), `sk:${k}`);
  assert.equal(picking.repick!.view.click.selection.length, 1, "the piece under the figure is shown picked");
  const done = enter(picking);
  assert.equal(done.repick, null, done.repick?.view.message ?? "");
  assert.equal(done.session.outcome.doubts?.[`sk:${k}`], undefined);
  assert.deepEqual(heights(done.session, on.lines[0]!), [20, 20]);
  near(volume(done.session), volume(n));
});

const turnBody = (s: Session, kind: "move" | "rotate", axis: number, value: number): Session => {
  const body = (Object.values(scene(s).parts) as unknown as Face[]).find((p) => p.kind === "body")!.ref;
  const got = startOp(scene(s), [body], kind);
  assert.ok(got.ok);
  return run(s, opCommand(scene(s), { ...got.op, value, typed: "", axis } as never, { raw: true })!);
};

test("after the body was moved, Pick again still puts the sketch on the face and the cut is made", () => {
  for (const [axis, value] of [[0, 100], [2, 30]] as const) {
    let { s, k, line } = withPocket();
    s = run(turnBody(s, "move", axis, value), { type: "suppressStep", id: "s_101", on: true });
    const picking = startRepick(createState(s), `sk:${k}`);
    assert.ok(picking.repick);
    const done = enter(pick(picking, level(picking.repick.view, axis === 2 ? 10 + value : 10)));
    assert.equal(done.repick, null, done.repick?.view.message ?? "");
    assert.deepEqual(heights(done.session, line), axis === 2 ? [40, 40] : [10, 10]);
    near(volume(done.session), 60 * 20 * 10 - 4 * 4 * 2);
  }
});

test("an unlinked extrusion goes to the face with its sketch", () => {
  let { s, k } = withPocket();
  s = run(s, { type: "setStepParams", id: "s_102", params: { linked: 0, frozen: frozenFigures(scene(s), ["s_102"])["s_102"]! } } as never);
  s = run(s, { type: "suppressStep", id: "s_101", on: true });
  const picking = startRepick(createState(s), `sk:${k}`);
  assert.ok(picking.repick);
  const done = enter(pick(picking, level(picking.repick.view, 10)));
  assert.equal(done.repick, null, done.repick?.view.message ?? "");
  near(volume(done.session), 60 * 20 * 10 - 4 * 4 * 2);
});

test("a face the figure only touches at an edge is refused", () => {
  let r = rect(createSession(kernel), XY, -30, -15, 30, 15);
  let s = extrude(r.s, "s_100", r.lines, 10);
  const boss = onFace(s, level(s, 10), 0, -10, 20, 10, 10);
  s = extrude(boss.s, "s_101", boss.lines, 5);
  const pocket = onFace(s, level(s, 15), 5, -5, 9, -1, 15);
  s = extrude(pocket.s, "s_102", pocket.lines, -2, "cut");
  s = run(s, { type: "suppressStep", id: "s_101", on: true });
  const picking = startRepick(createState(s), `sk:${sketchOf(s, pocket.lines[0]!)}`);
  assert.ok(picking.repick);
  const sides = (Object.values(scene(picking.repick.view).parts) as unknown as Face[]).filter((p) => p.kind === "plane" && p.origin === "body" && !!p.stable?.includes(":side:"));
  assert.equal(sides.length, 4);
  for (const f of sides) assert.equal(enter(pick(picking, f.ref)).session.history, s.history, f.stable!);
});

test("a turn of the body after a gear does not say the gear's face is lost", () => {
  let r = rect(createSession(kernel), XY, -30, -30, 30, 30);
  let s = extrude(r.s, "s_100", r.lines, 10);
  const p = planeForDrawing(scene(s), level(s, 10));
  if (p.command) s = run(s, p.command);
  s = run(s, { type: "gear", id: "g_200", plane: p.plane, at: [0, 0, 10], spec: { teeth: 12, module: 1, width: 4 } } as never);
  const step = scene(s).steps.find((x) => x.params.gear === "g_200")!.id;
  s = turnBody(s, "rotate", 0, 90);
  assert.equal(s.outcome.doubts?.[step], undefined);
});

test("when the answer comes later and says the face did not take the sketch, the pick is taken back", () => {
  let lag = false, lose = false;
  const slow = { ...kernel, evaluate: (g: never) => {
    const got = kernel.evaluate(g), graph = g as unknown as { ops: { id: string; on?: unknown }[] };
    const on = new Set(graph.ops.filter((o) => o.on).map((o) => o.id));
    return lag ? { ...got, stale: true as const } : lose ? { ...got, ops: got.ops.map((o) => (on.has(o.id) ? { ...o, adrift: "gone" as const } : o)) } : got;
  } } as typeof kernel;
  let r = rect(createSession(slow), XY, -30, 0, 30, 20);
  let s = extrude(r.s, "s_100", r.lines, 10);
  const boss = onFace(s, level(s, 10), 5, 0, 25, 20, 10);
  s = extrude(boss.s, "s_101", boss.lines, 5);
  const pocket = onFace(s, level(s, 15), 10, 5, 14, 9, 15);
  s = extrude(pocket.s, "s_102", pocket.lines, -2, "cut");
  s = run(s, { type: "suppressStep", id: "s_101", on: true });
  const picking = startRepick(createState(s), `sk:${sketchOf(s, pocket.lines[0]!)}`);
  assert.ok(picking.repick);
  lag = true;
  const done = enter(pick(picking, level(picking.repick.view, 10)));
  assert.equal(done.repick, null, done.repick?.view.message ?? "");
  lag = false;
  lose = true;
  const back = refresh(done.session);
  assert.equal(back.message, "this face cannot take the sketch: choose another face");
  assert.equal(back.history.commands.length, s.history.commands.length);
});

// A step that names a face, an edge or a hollow of one body of two that stand in exactly the same place (`in_2743`, `dec_independent_bodies`): the step also says which body its face is on (`ofBody`, the step's
// `fbody`), and of bodies that have that face equally well the kernel takes the one named. A step that does not say (every file saved before) takes the first of the equals, as it did; a body that is told by the
// face alone (the bodies apart) is taken whatever the step says.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import type { KernelGraph } from "../src/compiler/kernel/adapter.ts";
import { worldRef } from "../src/shared/ref.ts";
import { createSession, run, scene } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { drawSquaredRectangle } from "../src/operation/build.ts";
import { nextId } from "../src/operation/scene.ts";
import { startOp, opCommand } from "../src/interaction/operations.ts";
import { normalOfPlane } from "../src/operation/part.ts";
import type { Part } from "../src/operation/part.ts";

await kernel.init();
const XY = worldRef("XY");
const rect = (id: string, x: number, y: number, w: number, d: number) => ({ id: `s_${id}`, type: "sketch", plane: "XY", origin: 0, shape: "rect", w, d, at: [x, y] });
const add = (id: string, target: string | null, depth = 10) => ({ id: `x_${id}`, type: "extrude", profile: `s_${id}`, distance: depth, mode: "add", ...(target ? { target } : {}) });
// two equal blocks of 10 (1000 mm3 each), `x_a` at x 0..10 and `x_b` at x 30..40
const apart = (): KernelGraph["ops"] => [rect("a", 5, 5, 10, 10), add("a", null), rect("b", 35, 5, 10, 10), add("b", "x_a")] as never;
// one slid exactly into the other: `which` is the one that was moved (it is then the last in the list of solids), `x0` is where the two now stand along X
const slid = (which: "a" | "b"): KernelGraph => ({ params: {}, ops: [...apart(), { id: "m1", type: "transform", target: "x_b", mode: "move", axis: 0, value: which === "b" ? -30 : 30, body: `x_${which}` }] } as unknown as KernelGraph);
const x0 = (which: "a" | "b") => (which === "b" ? 0 : 30);
const then = (g: KernelGraph, ...ops: object[]) => kernel.evaluate({ ...g, ops: [...g.ops, ...ops] } as never);
const named = (r: ReturnType<typeof kernel.evaluate>, id: string) => r.bodies!.find((b) => b.id === id)!;
const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
const other = (id: string) => (id === "x_a" ? "x_b" : "x_a");
const said = (on: string | null) => (on ? { ofBody: on } : {});

// the three steps, each made on the top of the blocks where they stand (`x`: their low side along X), on the body `of` (null: the step does not say)
const pull = (x: number, on: string | null, target = "m1") => ({ id: "p", type: "faceExtend", target, ref: { n: [0, 0, 1], d: 10, point: [x + 5, 5, 10] }, distance: 5, ...said(on) });
const round = (x: number, on: string | null, target = "m1") => ({ id: "p", type: "edgeMod", target, mode: "fillet", value: 2, ref: [{ a: [x, 0, 10], b: [x + 10, 0, 10], mid: [x + 5, 0, 10] }], ...said(on) });
const hollow = (x: number, on: string | null, target = "m1") => ({ id: "p", type: "shell", target, thickness: 1, refs: [{ n: [0, 0, 1], d: 10, point: [x + 5, 5, 10] }], ...said(on) });
const steps = { pull, round, hollow } as const;
const changed = (r: ReturnType<typeof kernel.evaluate>) => ["x_a", "x_b"].filter((id) => !near(named(r, id).volume, 1000));

for (const which of ["a", "b"] as const) for (const kind of ["pull", "round", "hollow"] as const) {
  test(`two equal blocks in the same place (${which} slid into the other): a ${kind} that says which body its face is on changes that body, and the names stay (\`in_2743\`)`, () => {
    for (const on of ["x_b", "x_a"]) {
      const r = then(slid(which), steps[kind](x0(which), on));
      assert.equal(r.ops.find((o) => o.id === "p")!.error ?? null, null);
      assert.deepEqual(r.bodies!.map((b) => b.id).sort(), ["x_a", "x_b"]);
      assert.deepEqual(changed(r), [on], `the ${kind} was made on ${on}, the body named, and ${other(on)} is as it was`);
      // the names are still on their bodies: a move that names the body changed takes the changed one away, and the other stays where it was
      const v = named(r, on).volume;
      const up = then(slid(which), steps[kind](x0(which), on), { id: "m3", type: "transform", target: "p", mode: "move", axis: 1, value: 100, body: on });
      assert.ok(near(named(up, on).volume, v) && named(up, on).min[1]! > 90, "the body changed, named, is the one that went");
      assert.ok(near(named(up, other(on)).volume, 1000) && named(up, other(on)).max[1]! < 90, "the other stayed, as it was");
    }
  });
}

// After a pull the two are no longer equal, but still have the same bottom edges in the same place, and the top of the lower one is in the box of the taller.
const low = (x: number, on: string | null, target: string) => ({ id: "q", type: "edgeMod", target, mode: "fillet", value: 2, ref: [{ a: [x, 0, 0], b: [x + 10, 0, 0], mid: [x + 5, 0, 0] }], ...said(on) });
for (const which of ["a", "b"] as const) for (const pulled of ["x_a", "x_b"]) {
  test(`two equal blocks in the same place (${which} slid into the other), ${pulled} pulled: a round of a bottom edge both still have, and a hollow, are made on the body the step names (\`in_2743\`)`, () => {
    const lower = other(pulled);
    for (const on of [pulled, lower]) {
      const r = then(slid(which), pull(x0(which), pulled), low(x0(which), on, "p"));
      assert.equal(r.ops.find((o) => o.id === "q")!.error ?? null, null);
      const whole = { [pulled]: 1500, [lower]: 1000 };
      assert.ok(named(r, on).volume < whole[on]! - 1 && near(named(r, other(on)).volume, whole[other(on)]!), `the round is on ${on}, and ${other(on)} is as it was`);
    }
    // (the lower block's top, at z 10, is its own: the taller one has no face there, though its box holds the point and its middle is the nearer)
    const h = then(slid(which), pull(x0(which), pulled), { ...hollow(x0(which), lower, "p"), id: "q" });
    assert.equal(h.ops.find((o) => o.id === "q")!.error ?? null, null);
    assert.ok(named(h, lower).volume < 600 && near(named(h, pulled).volume, 1500), "the lower block is hollow and the pulled one whole");
  });
}

for (const which of ["a", "b"] as const) for (const on of ["x_a", "x_b"]) {
  test(`two equal blocks in the same place (${which} slid into the other): steps that name ${on} stay on it through a move of both, a move of it alone and back, and in either order (\`in_2743\`)`, () => {
    // both moved together (their markers then have no solid to be known by until the bodies are told apart again), and the body moved away alone and back
    const x = x0(which) + 7;
    const moves = [{ id: "w", type: "transform", target: "m1", mode: "move", axis: 0, value: 7 }, { id: "o", type: "transform", target: "w", mode: "move", axis: 2, value: 50, body: on }, { id: "k", type: "transform", target: "o", mode: "move", axis: 2, value: -50, body: on }];
    const first = then(slid(which), ...moves, pull(x, on, "k"), low(x, on, "p"));
    for (const id of ["p", "q"]) assert.equal(first.ops.find((o) => o.id === id)!.error ?? null, null);
    assert.ok(near(named(first, other(on)).volume, 1000) && named(first, on).volume > 1400 && named(first, on).volume < 1500 - 1, "pulled and rounded, the other as it was");
    // the two steps the other way round: the round first (the two are then still equal but for it), then the pull
    const second = then(slid(which), ...moves, { ...low(x, on, "k") }, pull(x, on, "q"));
    for (const id of ["p", "q"]) assert.equal(second.ops.find((o) => o.id === id)!.error ?? null, null);
    assert.ok(near(named(second, other(on)).volume, 1000) && near(named(second, on).volume, named(first, on).volume), "the same body, the same shape");
  });
}

// A step that does not say its body is as it was before `in_2743`, the fault included (seen with the code as it was): which of the two names the change is under. (A pull is under `x_b` either way: the solid
// first in the list is the one pulled, and where that was `x_a`'s the names changed hands, since the other solid is then the nearer to `x_a`'s point.)
const BEFORE = { a: { pull: "x_b", round: "x_b", hollow: "x_b" }, b: { pull: "x_b", round: "x_a", hollow: "x_a" } } as const;
for (const which of ["a", "b"] as const) for (const kind of ["pull", "round", "hollow"] as const) {
  test(`two equal blocks in the same place (${which} slid into the other): a ${kind} that does not say its body (a file saved before), or names a body that is not there, is as it was (\`in_2743\`)`, () => {
    for (const on of [null, "x_gone"]) {
      const r = then(slid(which), steps[kind](x0(which), on));
      assert.equal(r.ops.find((o) => o.id === "p")!.error ?? null, null);
      assert.deepEqual(changed(r), [BEFORE[which][kind]]);
    }
  });
}

test("bodies apart: the face says which body, whatever body the step names (the name chooses among equals only; `in_2743`)", () => {
  const g = { params: {}, ops: apart() } as unknown as KernelGraph;
  for (const kind of ["pull", "round", "hollow"] as const) for (const on of ["x_a", "x_b", null]) {
    const onB = kernel.evaluate({ ...g, ops: [...g.ops, steps[kind](30, on, "x_b")] } as never);
    assert.equal(onB.ops.find((o) => o.id === "p")!.error ?? null, null);
    assert.deepEqual(changed(onB), ["x_b"], `${kind} of a face of x_b, the step naming ${on}: x_b`);
    const onA = kernel.evaluate({ ...g, ops: [...g.ops, steps[kind](0, on, "x_b")] } as never);
    assert.deepEqual(changed(onA), ["x_a"], `${kind} of a face of x_a, the step naming ${on}: x_a`);
  }
});

test("bodies that overlap but are not equal: the face still says which body, whatever the step names (`in_2743`)", () => {
  // (a low plate under a cube standing on it, `in_2689`: the point on the plate's top is in both boxes, and only the plate has that face)
  const g = { params: {}, ops: [rect("a", 20, 20, 40, 40), add("a", null, 4), rect("b", 20, 20, 10, 10), { id: "x_b", type: "extrude", profile: "s_b", distance: 30, mode: "new", target: "x_a" }] } as unknown as KernelGraph;
  const base = kernel.evaluate(g);
  const plate = base.bodies!.find((b) => near(b.volume, 6400))!.id, cube = base.bodies!.find((b) => b.id !== plate)!.id;
  for (const on of [plate, cube, null]) {
    const r = then(g, { id: "p", type: "faceExtend", target: "x_b", ref: { n: [0, 0, 1], d: 4, point: [20, 20, 4] }, distance: 2, ...said(on) });
    const now = r.bodies!.find((b) => b.id === plate)!;
    assert.ok(now.volume > 6400 + 1 && near(r.bodies!.find((b) => b.id === cube)!.volume, base.bodies!.find((b) => b.id === cube)!.volume), `the plate's top pulled, the step naming ${on}: the plate`);
  }
});

// Bodies that overlap without being in the same place: a pull that makes its body so much lower that the body's old middle is outside it and inside the other. The names then changed hands (the other body's
// solid is the only one that holds the pulled body's point); a step that says its body tells the others to be the solids they are, and a step that does not is named as it was, that fault included.
test("two plates a millimetre apart, the first pushed down to less than half: with the body said the names stay, without it they are as before (`in_2743`)", () => {
  const g = { params: {}, ops: [rect("a", 0, 0, 30, 20), add("a", null, 8), rect("b", 0, 32, 30, 20), { id: "x_b", type: "extrude", profile: "s_b", distance: 8, mode: "new", target: "x_a" },
    { id: "m1", type: "transform", target: "x_b", mode: "move", axis: 1, value: -31, body: "x_b" }] } as unknown as KernelGraph;
  const push = (on: string | null) => ({ id: "p", type: "faceExtend", target: "m1", ref: { n: [0, 0, 1], d: 8, point: [0, 0, 8] }, distance: -5, ...said(on) });
  const told = then(g, push("x_a"));
  assert.equal(told.ops.find((o) => o.id === "p")!.error ?? null, null);
  assert.deepEqual(told.bodies!.map((b) => [b.id, Math.round(b.volume)]).sort(), [["x_a", 1800], ["x_b", 4800]], "the plate pushed down is still x_a");
  const up = then(g, push("x_a"), { id: "m3", type: "transform", target: "p", mode: "move", axis: 2, value: 50, body: "x_b" });
  assert.ok(near(named(up, "x_b").volume, 4800) && named(up, "x_b").min[2]! > 40 && named(up, "x_a").max[2]! < 40, "and a move of x_b moves the whole plate");
  const untold = then(g, push(null));
  assert.deepEqual(untold.bodies!.map((b) => [b.id, Math.round(b.volume)]).sort(), [["x_a", 4800], ["x_b", 1800]], "a step that does not say: the names as they were before, changed hands");
});

// The app writes the body into the step when it is made (`fbody`), and the compiler hands it to the kernel (`ofBody`).
function box(s: Session, x: number): Session {
  const r = drawSquaredRectangle(scene(s), XY, [x, 0, 0], [x + 10, 10, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  return run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "extrude", parts: r.lines, params: { depth: 10 } } });
}
const bodiesOf = (s: Session) => Object.values(scene(s).parts).filter((p): p is Extract<Part, { kind: "body" }> => p.kind === "body");
/** Two equal blocks, one slid exactly into the other (`which`: the one that was moved). */
function together(which: "a" | "b"): { s: Session; a: string; b: string } {
  let s = box(box(createSession(kernel), 0), 40);
  const [a, b] = bodiesOf(s);
  const mv = startOp(scene(s), [(which === "b" ? b : a)!.ref], "move");
  assert.ok(mv.ok);
  s = run(s, opCommand(scene(s), { ...mv.op, axis: 0, value: which === "b" ? -40 : 40 })!);
  assert.equal(s.message, null);
  assert.deepEqual(bodiesOf(s).map((x) => x.bbox!.min.map((v) => Math.round(v))), which === "b" ? [[0, 0, 0], [0, 0, 0]] : [[40, 0, 0], [40, 0, 0]], "the two stand in the same place");
  return { s, a: a!.id!, b: b!.id! };
}
const volumeOf = (s: Session, id: string) => bodiesOf(s).find((x) => x.id === id)!.volume!;
// (the scene has one part for the two faces that lie in the same place, and it says which body it is of: that body is the one the step is to be made on)
const top = (s: Session) => Object.values(scene(s).parts).find((p) => p.kind === "plane" && p.origin === "body" && !p.curved && !!p.mesh && !!p.of && Math.abs(normalOfPlane(p)[2] - 1) < 1e-9)!;
const rim = (s: Session) => Object.values(scene(s).parts).find((p) => { if (p.kind !== "line" || p.origin !== "body" || !p.of) return false; const [a, b] = [scene(s).parts[p.a], scene(s).parts[p.b]]; return a?.kind === "corner" && b?.kind === "corner" && a.at[2] > 9.9 && b.at[2] > 9.9; })!;
const idOf = (s: Session, ref: string | undefined) => bodiesOf(s).find((x) => x.ref === ref)!.id!;
const lastStep = (s: Session) => scene(s).steps[scene(s).steps.length - 1]!;
/** The step made and run: it says `id`, only that body is changed, and so it is when the model is made again from an earlier step. */
function madeOn(made: { s: Session; a: string; b: string }, kind: "pushpull" | "edge" | "hollow", part: Part, id: string): void {
  const rest = id === made.a ? made.b : made.a;
  const st = startOp(scene(made.s), [part.ref], kind);
  if (!st.ok) return assert.fail(`no ${kind}: ${(st as { why: string }).why}`);
  const done = run(made.s, opCommand(scene(made.s), { ...st.op, value: 2 })!);
  assert.equal(done.message, null);
  assert.equal(lastStep(done).params.fbody, id, "the step says which body it is on");
  assert.ok(Math.abs(volumeOf(done, rest) - 1000) < 1e-6 && Math.abs(volumeOf(done, id) - 1000) > 1, `the ${kind} is on ${id}, and ${rest} is as it was`);
  // (the move's own number changed and put back: every step after it is made again)
  const mv = scene(done).steps.find((x) => x.type === "move")!;
  const again = run(run(done, { type: "setStepParams", id: mv.id, params: { value: Number(mv.params.value) + 1 } }), { type: "setStepParams", id: mv.id, params: { value: Number(mv.params.value) } });
  assert.ok(Math.abs(volumeOf(again, rest) - 1000) < 1e-6 && Math.abs(volumeOf(again, id) - volumeOf(done, id)) < 1e-6, "made again: the same body");
  // (the step left out and put back)
  const back = run(run(done, { type: "suppressStep", id: lastStep(done).id, on: true }), { type: "suppressStep", id: lastStep(done).id, on: false });
  assert.ok(Math.abs(volumeOf(back, rest) - 1000) < 1e-6 && Math.abs(volumeOf(back, id) - volumeOf(done, id)) < 1e-6, "left out and put back: the same body");
}

for (const which of ["a", "b"] as const) for (const kind of ["pushpull", "edge", "hollow"] as const) {
  test(`in the app (${which} slid into the other): a ${kind} made on a face or a line of two blocks in the same place says the body the part is of (\`fbody\`) and changes that one (\`in_2743\`)`, () => {
    const made = together(which);
    const part = kind === "edge" ? rim(made.s) : top(made.s);
    assert.ok(part && (part.kind === "plane" || part.kind === "line") && part.of, "there is a face (a line) to pick, and it says its body");
    madeOn(made, kind, part, idOf(made.s, (part as { of?: string }).of));
  });

  if (kind === "hollow") test(`in the app (${which} slid into the other): a body of two in the same place chosen whole and made hollow is the one made hollow, either of them (\`in_2743\`)`, () => {
    for (const id of ["a", "b"] as const) { const made = together(which); madeOn(made, "hollow", bodiesOf(made.s).find((x) => x.id === made[id])!, made[id]); }
  });
}

test("in the app: with one body the step says no body, as before (`in_2743`)", () => {
  const s = box(createSession(kernel), 0);
  const top = Object.values(scene(s).parts).find((p) => p.kind === "plane" && p.origin === "body" && !p.curved && !!p.mesh && Math.abs(normalOfPlane(p)[2] - 1) < 1e-9)!;
  const st = startOp(scene(s), [top.ref], "pushpull");
  assert.ok(st.ok);
  const done = run(s, opCommand(scene(s), { ...st.op, value: 2 })!);
  assert.equal(lastStep(done).params.fbody, undefined);
});

// After review (`in_2743`). The one part the app has for two faces (or two lines) in the same place says one body, and the lasting name it carried was the name of the first such face the kernel lists, which
// may be the other body's: the step then named a face of one body and said the other, and as soon as the two no longer stood in the same place (the move changed) the name won and the step changed body.
for (const which of ["a", "b"] as const) for (const kind of ["pushpull", "edge"] as const) {
  test(`in the app (${which} slid into the other): a ${kind} made on two blocks in the same place stays on its body when the move is changed so that they no longer stand in the same place (\`in_2743\`, after review)`, () => {
    const made = together(which);
    const part = kind === "edge" ? rim(made.s) : top(made.s);
    const id = idOf(made.s, (part as { of?: string }).of), rest = id === made.a ? made.b : made.a;
    const st = startOp(scene(made.s), [part.ref], kind);
    assert.ok(st.ok);
    const done = run(made.s, opCommand(scene(made.s), { ...st.op, value: 2 })!);
    assert.equal(done.message, null);
    const mv = scene(done).steps.find((x) => x.type === "move")!;
    for (const by of [1, -3, 60]) { // (a little, so that the boxes still overlap, and right away from one another)
      const off = run(done, { type: "setStepParams", id: mv.id, params: { value: Number(mv.params.value) + by } });
      assert.equal(off.message, null, `the move changed by ${by}`);
      assert.ok(Math.abs(volumeOf(off, rest) - 1000) < 1e-6 && Math.abs(volumeOf(off, id) - volumeOf(done, id)) < 1e-6, `the move changed by ${by}: the ${kind} is still on ${id}, and ${rest} is as it was`);
    }
    // (the move left out: the two stand apart as they were drawn; and the step put before the move)
    const out = run(done, { type: "suppressStep", id: mv.id, on: true });
    assert.ok(Math.abs(volumeOf(out, rest) - 1000) < 1e-6 && Math.abs(volumeOf(out, id) - volumeOf(done, id)) < 1e-6, `the move left out: the ${kind} is still on ${id}`);
  });
}

// Two bodies that touch have the line where they meet in common, exactly, and no face: a round of it is not the same round on the one as on the other (the faces it lies between are not the same), so the body
// the step says does not take it from the body found as before.
test("a plate with a block standing on it: a round of a line where they meet is made on the body it was made on before, whatever body the step says (`in_2743`, after review)", () => {
  const g = { params: {}, ops: [rect("a", 20, 20, 40, 40), add("a", null, 4), rect("b", 20, 20, 40, 40), { id: "x_b", type: "extrude", profile: "s_b", distance: 30, mode: "new", target: "x_a" },
    { id: "m1", type: "transform", target: "x_b", mode: "move", axis: 2, value: 4, body: "x_b" }] } as unknown as KernelGraph;
  const base = kernel.evaluate(g);
  assert.deepEqual(base.bodies!.map((b) => [b.id, Math.round(b.volume), Math.round(b.min[2]!)]).sort(), [["x_a", 6400, 0], ["x_b", 48000, 4]]);
  const seam = (on: string | null) => ({ id: "p", type: "edgeMod", target: "m1", mode: "fillet", value: 1, ref: [{ a: [0, 0, 4], b: [40, 0, 4], mid: [20, 0, 4] }], ...said(on) });
  const before = then(g, seam(null));
  assert.equal(before.ops.find((o) => o.id === "p")!.error ?? null, null);
  for (const on of ["x_a", "x_b"]) {
    const r = then(g, seam(on));
    assert.equal(r.ops.find((o) => o.id === "p")!.error ?? null, null);
    assert.deepEqual(r.bodies!.map((b) => [b.id, Math.round(b.volume * 1e3)]).sort(), before.bodies!.map((b) => [b.id, Math.round(b.volume * 1e3)]).sort(), `the step naming ${on}: as a step that says no body`);
  }
  // (and side by side: the upright line two blocks that touch have in common)
  const side = { params: {}, ops: [...apart(), { id: "m1", type: "transform", target: "x_b", mode: "move", axis: 0, value: -20, body: "x_b" }] } as unknown as KernelGraph;
  const up = (on: string | null) => ({ id: "p", type: "edgeMod", target: "m1", mode: "fillet", value: 1, ref: [{ a: [10, 0, 0], b: [10, 0, 10], mid: [10, 0, 5] }], ...said(on) });
  const was = then(side, up(null));
  assert.equal(was.ops.find((o) => o.id === "p")!.error ?? null, null);
  for (const on of ["x_a", "x_b"]) assert.deepEqual(changed(then(side, up(on))), changed(was), `side by side, the step naming ${on}: as a step that says no body`);
});

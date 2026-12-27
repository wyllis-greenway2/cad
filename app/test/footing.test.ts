// A step whose figure was all on the body when it was made, and after an edit is partly over nothing (or, one of several, cuts nothing), says so; a figure drawn that way, an ordinary edit and a change in the
// sketch itself do not (`compiler/footing.ts`).
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { worldRef } from "../src/shared/ref.ts";
import type { Ref } from "../src/shared/ref.ts";
import { createSession, openSession, saveText, run, scene, goToCursor, toggleInserting, undoUser } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { drawCircle, drawRectangle, drawChain } from "../src/operation/build.ts";
import { BODY_OBJECT } from "../src/compiler/body.ts";
import { figureParams } from "../src/operation/scene.ts";
import { PART_OVER_NOTHING, ONE_CUTS_NOTHING, COPY_OVER_NOTHING, ADDS_NOTHING, STARTS_INSIDE } from "../src/compiler/footing.ts";
import { startOp } from "../src/interaction/operations.ts";
import type { Op } from "../src/interaction/operations.ts";
import { runOp } from "../src/interaction/runop.ts";
import { keepCommand } from "../src/interaction/keep.ts";
import { onFace } from "./onface.ts";

await kernel.init();
const XY = worldRef("XY");
const top = (s: Session, z: number) => Object.values(scene(s).parts).find((p) => p.kind === "plane" && p.origin === "body" && p.ref.endsWith(`0,0,1,${z}`))!.ref as Ref;
const said = (s: Session, id = "s_100"): string => (s as unknown as { outcome: { doubts?: Record<string, string> } }).outcome.doubts?.[id] ?? "";
const step = (s: Session, id: string, parts: readonly string[], params: Record<string, unknown>): Session => run(s, { type: "addStep", step: { id, type: "extrude", parts, params } } as never);

/** a 100 x 60 x 20 block (`s_090`) */
function block(): { s: Session; lines: string[] } {
  let s = createSession(kernel);
  const r = drawRectangle(scene(s), XY, [0, 0, 0], [100, 60, 0], [1, 0, 0], [0, 1, 0]);
  s = step(run(s, r.command), "s_090", r.lines, { depth: 20 });
  return { s, lines: r.lines };
}
/** holes of radius 5 drawn on the top at these places, cut in one step `s_100` */
function holes(at: [number, number][], params: Record<string, unknown> = { depth: -30, mode: "cut" }, z = 20): Session {
  let { s } = block();
  const on = onFace(s, top(s, 20));
  s = on.s;
  const circles: string[] = [];
  for (const [x, y] of at) { const c = drawCircle(scene(s), on.plane, [x, y, z], 5); s = run(s, c.command); circles.push(c.circle); }
  return step(s, "s_100", [circles[0]!], { ...params, ...figureParams(circles.map((c) => ({ outer: [c as Ref], holes: [] }))) });
}
/** A step put into the History before the cut: a rectangle from `a` to `b` on the ground, cut right through. */
function before(s0: Session, a: [number, number], b: [number, number], id = "s_095"): Session {
  let s = toggleInserting(goToCursor(s0, scene(s0).steps.length ? indexOfCut(s0) : 0));
  const r = drawRectangle(scene(s), XY, [...a, 0], [...b, 0], [1, 0, 0], [0, 1, 0]);
  s = step(run(s, r.command), id, r.lines, { depth: 20, mode: "cut" });
  return goToCursor(toggleInserting(s), 1e9);
}
/** The block's sketch made `w` wide: its corners at x = 100 are moved. */
function narrower(s: Session, lines: string[], w: number, z = 0): Session {
  const corners = [...new Set(lines.flatMap((l) => { const p = scene(s).parts[l as Ref] as unknown as { a: Ref; b: Ref }; return [p.a, p.b]; }))];
  const commands = corners.flatMap((ref) => { const at = (scene(s).parts[ref] as unknown as { at: number[] }).at; return at[0]! > 50 ? [{ type: "movePart", ref, to: [w, at[1], z] }] : []; });
  return run(s, { type: "batch", commands } as never, { watchAll: true });
}
const indexOfCut = (s: Session): number => (s as unknown as { history: { commands: { type: string; step?: { id: string } }[] } }).history.commands.findIndex((c) => c.type === "addStep" && c.step?.id === "s_100");

test("the cut remembers that its figure was on the body, and says nothing", () => {
  const s = holes([[50, 30]]);
  assert.equal(said(s), "");
  assert.match(String(scene(s).steps.at(-1)!.params.footing), /=s$/);
});

test("a notch put before it in History that bites the edge of the face under part of the hole: said", () => {
  const s = before(holes([[50, 30]]), [52, 0], [70, 60]);
  assert.equal(said(s), PART_OVER_NOTHING);
  const back = openSession(kernel, saveText(s)) as unknown as { value: Session };
  assert.equal(said(back.value), PART_OVER_NOTHING, "and still said after the file is opened again");
});

test("a pocket inside the face under part of the hole (two cuts give the same body in either order): nothing said", () => {
  const s = before(holes([[50, 30]]), [52, 20], [70, 40]);
  assert.equal(said(s), "");
});

test("a notch that does not reach the hole, and a deeper or shallower cut: nothing said", () => {
  let s = before(holes([[50, 30]]), [70, 20], [90, 40]);
  assert.equal(said(s), "");
  for (const depth of [-5, -60]) { s = run(s, { type: "setStepParams", id: "s_100", params: { depth } }); assert.equal(said(s), ""); }
});

test("a thicker and a thinner block under a hole: nothing said", () => {
  let s = holes([[50, 30]]);
  for (const depth of [35, 8]) { s = run(s, { type: "setStepParams", id: "s_090", params: { depth } }, { watchAll: true }); assert.equal(said(s), ""); }
});

test("one hole of two left with nothing under it: said", () => {
  const s = before(holes([[20, 30], [80, 30]]), [70, 0], [100, 60]);
  assert.equal(said(s), ONE_CUTS_NOTHING);
});

test("a hole drawn over the edge from the start, the block made narrower under it: nothing said", () => {
  let s = holes([[98, 30]]);
  assert.equal(said(s), "");
  s = before(s, [99, 0], [100, 60]);
  assert.equal(said(s), "");
});

test("the hole itself moved over the edge in its sketch: nothing said", () => {
  let s = holes([[50, 30]]);
  const centre = Object.values(scene(s).parts).find((p) => p.kind === "corner" && p.origin === "drawn" && p.ref.endsWith(".c"))!.ref;
  s = run(s, { type: "movePart", ref: centre, to: [98, 30, 20] } as never, { watchAll: true });
  assert.equal((scene(s).parts[centre] as unknown as { at: number[] }).at[0], 98);
  assert.equal(said(s), "");
});

test("a boss on the face, then a notch under part of it: said", () => {
  const s = before(holes([[50, 30]], { depth: 5, mode: "add" }), [52, 20], [70, 40]);
  assert.equal(said(s), PART_OVER_NOTHING);
});

/** A push / pull (or a move of the body) put into the History before the cut. */
function inserted(s0: Session, make: (s: Session) => Session): Session {
  const s = make(toggleInserting(goToCursor(s0, indexOfCut(s0))));
  return goToCursor(toggleInserting(s), 1e9);
}
const pulled = (s: Session, ref: string, value: number): Session => runOp(s, { ...(startOp(scene(s), [ref as Ref], "pushpull") as { op: Op }).op, value })!.session;
const side = (s: Session) => Object.values(scene(s).parts).find((p) => p.kind === "plane" && p.origin === "body" && p.ref.endsWith("1,0,0,100"))!.ref;

test("the face of the hole raised, a side pushed in short of the hole: nothing said; pushed in past it: said", () => {
  const s = holes([[50, 30]]);
  assert.equal(said(inserted(s, (t) => pulled(t, top(t, 20), 6))), "");
  assert.equal(said(inserted(s, (t) => pulled(t, side(t), -30))), "");
  assert.equal(said(inserted(s, (t) => pulled(t, side(t), -48))), PART_OVER_NOTHING);
});

test("a second hole cut inside and round the first, as drawn: nothing said", () => {
  const s = holes([[50, 30]]);
  const on = onFace(s, top(s, 20));
  const c = drawCircle(scene(on.s), on.plane, [52, 30, 20], 8);
  const two = step(run(on.s, c.command), "s_101", [c.circle], { depth: -4, mode: "cut" });
  assert.equal(said(two, "s_101"), "");
  assert.equal(said(two), "");
});

test("two cuts that overlap, one dragged before the other: nothing said", () => {
  const first = holes([[50, 30]], { depth: -5, mode: "cut" });
  const on = onFace(first, top(first, 20));
  const c = drawCircle(scene(on.s), on.plane, [55, 30, 20], 5);
  const two = step(run(on.s, c.command), "s_101", [c.circle], { depth: -5, mode: "cut" });
  const moved = run(two, { type: "moveSteps", ids: ["s_101"], before: "s_100" } as never);
  assert.equal(said(moved), "");
  assert.equal(said(moved, "s_101"), "");
});

test("a boss over half of a hole, put before it: the hole is not over nothing, so nothing is said", () => {
  const s = inserted(holes([[50, 30]]), (t) => {
    const on = onFace(t, top(t, 20));
    const r = drawRectangle(scene(on.s), on.plane, [50, 10, 20], [80, 50, 20], [1, 0, 0], [0, 1, 0]);
    return step(run(on.s, r.command), "s_095", r.lines, { depth: 5, mode: "add" });
  });
  assert.equal(said(s), "");
});

test("a slot drawn from edge to edge, the block made narrower: nothing said", () => {
  const { s: b, lines } = block();
  const on = onFace(b, top(b, 20));
  const r = drawRectangle(scene(on.s), on.plane, [40, 0, 20], [50, 60, 20], [1, 0, 0], [0, 1, 0]);
  let s = step(run(on.s, r.command), "s_100", r.lines, { depth: -10, mode: "cut" });
  s = narrower(s, lines, 50);
  assert.equal(said(s), "");
});

test("a post drawn on the ground inside a plate, the plate made narrower than the post: nothing said", () => {
  const { s: b, lines } = block();
  const r = drawRectangle(scene(b), XY, [80, 20, 0], [95, 40, 0], [1, 0, 0], [0, 1, 0]);
  let s = step(run(b, r.command), "s_100", r.lines, { depth: 40, mode: "add" });
  s = narrower(s, lines, 90, 0);
  assert.equal(said(s), "");
});

test("\"Keep it\" is for good while the figure stands as it did: later changes do not ask again; undo asks", () => {
  let s = inserted(holes([[50, 30]]), (t) => pulled(t, side(t), -48));
  assert.equal(said(s), PART_OVER_NOTHING);
  const keep = keepCommand(s, "s_100")!;
  s = run(s, keep);
  assert.equal(said(s), "");
  for (const depth of [-12, -31]) { s = run(s, { type: "setStepParams", id: "s_100", params: { depth } }); assert.equal(said(s), "", `cut ${depth}`); }
  s = run(s, { type: "setStepParams", id: "s_090", params: { depth: 25 } }, { watchAll: true });
  assert.equal(said(s), "", "a taller block");
  const back = openSession(kernel, saveText(s)) as unknown as { value: Session };
  assert.equal(said(back.value), "");
});

test("the warning is back after the hole is moved inward and the move undone", () => {
  const { s: b, lines } = block();
  const on = onFace(b, top(b, 20));
  const c = drawCircle(scene(on.s), on.plane, [92, 30, 20], 5);
  let s = step(run(on.s, c.command), "s_100", [c.circle], { depth: -30, mode: "cut" });
  s = narrower(s, lines, 95);
  assert.equal(said(s), PART_OVER_NOTHING);
  const moved = run(s, { type: "movePart", ref: c.centre, to: [50, 30, 20] } as never);
  assert.equal(said(moved), "");
  assert.equal(said(undoUser(moved)), PART_OVER_NOTHING);
});

test("kept, a figure that is back on the body is watched again", () => {
  let s = holes([[50, 30]]);
  const notch = (t: Session, id?: string): Session => before(t, [52, 0], [70, 60], id);
  s = notch(s);
  assert.equal(said(s), PART_OVER_NOTHING);
  s = run(s, keepCommand(s, "s_100")!);
  assert.equal(said(s), "");
  s = run(s, { type: "removeStep", id: "s_095" } as never);
  s = notch(s, "s_096");
  assert.equal(said(s), PART_OVER_NOTHING);
});

test("a groove drawn flush with a shaft that is then thinned says nothing", () => {
  const c = drawCircle(scene(createSession(kernel)), XY, [0, 0, 0], 10);
  let s = step(run(createSession(kernel), c.command), "s_090", [c.circle], { depth: 40 });
  const r = drawRectangle(scene(s), worldRef("XZ"), [8, 0, 10], [10, 0, 15], [1, 0, 0], [0, 0, 1]);
  s = run(run(s, r.command), { type: "addStep", step: { id: "s_100", type: "revolve", parts: r.lines, params: { angle: 360, mode: "cut", ax: 0, ay: 0, az: 0, dx: 0, dy: 0, dz: 1 } } } as never);
  s = run(s, { type: "setRadius", ref: c.circle as Ref, radius: 9.8 } as never);
  assert.equal(said(s), "");
});

/** The hole at `x` repeated `n` times, `dx` apart, along X. */
const repeated = (s: Session, n: number, dx: number): Session => run(s, { type: "addStep", step: { id: "s_200", type: "pattern", parts: [BODY_OBJECT], params: { mode: "linear", nx: n, dx, ny: 1, dy: 0, nz: 1, dz: 0, feature: "s_100" } } } as never);

test("a notch that bites the face under a copy of a repeated hole: said on the repeat; kept; other counts and spacings say nothing", () => {
  let s = repeated(holes([[20, 30]]), 3, 25);
  assert.equal(said(s, "s_200"), "");
  s = before(s, [72, 0], [90, 60]);
  assert.equal(said(s), "", "the hole itself is not touched");
  assert.equal(said(s, "s_200"), COPY_OVER_NOTHING);
  assert.equal(said(run(s, keepCommand(s, "s_200")!), "s_200"), "");
  for (const params of [{ nx: 4 }, { dx: 27 }, { nx: 2, dx: 75 }] as Record<string, number>[]) assert.equal(said(run(s, { type: "setStepParams", id: "s_200", params }), "s_200"), "", JSON.stringify(params));
});

test("a copy drawn partly over nothing from the start: nothing said", () => {
  const s = repeated(holes([[20, 30]]), 3, 39);
  assert.equal(said(s, "s_200"), "");
  assert.equal(said(run(s, { type: "setStepParams", id: "s_090", params: { depth: 30 } }, { watchAll: true }), "s_200"), "");
});

test("a sweep cut and a loft cut from the top, then a notch under part of their shape: said; a thicker block: nothing said", () => {
  for (const kind of ["sweep", "loft"]) {
    let { s } = block();
    const on = onFace(s, top(s, 20));
    const c = drawCircle(scene(on.s), on.plane, [50, 30, 20], 5);
    s = run(on.s, c.command);
    if (kind === "sweep") {
      const path = drawChain(scene(s), worldRef("XZ"), [[50, 0, 20], [50, 0, 10]]);
      s = run(run(s, path.command), { type: "addStep", step: { id: "s_100", type: "sweep", parts: [c.circle], params: { mode: "cut", path: path.lines.join(",") } } } as never);
    } else {
      const c2 = drawCircle(scene(s), XY, [50, 30, 0], 3);
      s = run(run(s, c2.command), { type: "addStep", step: { id: "s_100", type: "loft", parts: [c.circle, c2.circle], params: { mode: "cut", ...figureParams([c.circle, c2.circle].map((q) => ({ outer: [q as Ref], holes: [] }))) } } } as never);
    }
    assert.deepEqual((s as unknown as { outcome: { errors: object } }).outcome.errors, {}, kind);
    assert.equal(said(s), "", kind);
    assert.equal(said(run(s, { type: "setStepParams", id: "s_090", params: { depth: 30 } }, { watchAll: true })), "", `${kind}, thicker`);
    assert.equal(said(before(s, [52, 0], [70, 60])), PART_OVER_NOTHING, kind);
  }
});

test("a boss on the face that a pad put before it covers whole adds nothing: said", () => {
  const s = holes([[50, 30]], { depth: 5, mode: "add" });
  const covered = inserted(s, (t) => {
    const on = onFace(t, top(t, 20));
    const r = drawRectangle(scene(on.s), on.plane, [20, 10, 20], [80, 50, 20], [1, 0, 0], [0, 1, 0]);
    return step(run(on.s, r.command), "s_095", r.lines, { depth: 8, mode: "add" });
  });
  assert.equal(said(covered), ADDS_NOTHING);
  assert.equal(said(run(covered, keepCommand(covered, "s_100")!)), "");
});

test("a hole drawn on the ground up into a block, the bottom face then pulled down: it starts inside the block, said", () => {
  let { s } = block();
  const c = drawCircle(scene(s), XY, [50, 30, 0], 5);
  s = step(run(s, c.command), "s_100", [c.circle], { depth: 10, mode: "cut" });
  assert.equal(said(s), "");
  const under = (t: Session) => Object.values(scene(t).parts).find((p) => p.kind === "plane" && p.origin === "body" && p.ref.includes("0,0,-1"))!.ref;
  assert.equal(said(inserted(s, (t) => pulled(t, under(t), 5))), STARTS_INSIDE);
  assert.equal(said(inserted(s, (t) => pulled(t, under(t), -3))), PART_OVER_NOTHING, "the bottom raised: the cut starts under the block");
});

test("a cut drawn in the middle of a block from the start stays quiet", () => {
  let { s } = block();
  const c = drawCircle(scene(s), XY, [50, 30, 0], 5);
  s = step(run(s, { type: "batch", commands: [c.command] } as never), "s_100", [c.circle], { depth: 10, mode: "cut" });
  s = run(s, { type: "setStepParams", id: "s_090", params: { depth: 40 } }, { watchAll: true });
  assert.equal(said(s), "");
});

test("a loft through two sections of one shape, and copies that differ only along the sketch's normal, are told apart: nothing said as made", () => {
  for (const mode of ["cut", "add"]) {
    let { s } = block();
    const on = onFace(s, top(s, 20));
    const inner = drawCircle(scene(on.s), XY, [50, 30, mode === "cut" ? 10 : 30], 5);
    s = run(on.s, inner.command);
    const face = drawCircle(scene(s), on.plane, [50, 30, 20], 5);
    s = run(s, face.command);
    const sections = [inner.circle, face.circle].map((q) => ({ outer: [q as Ref], holes: [] }));
    s = step(s, "s_100", [inner.circle, face.circle], {});
    s = run(s, { type: "removeStep", id: "s_100" } as never);
    s = run(s, { type: "addStep", step: { id: "s_100", type: "loft", parts: [inner.circle, face.circle], params: { mode, ...figureParams(sections) } } } as never);
    assert.equal(said(s), "", mode);
    assert.equal(said(run(s, { type: "setStepParams", id: "s_090", params: { depth: 20 } }, { watchAll: true })), "", mode);
  }
});

test("four radial holes about an axis, one drawn partly over a notch: quiet as made; a notch put in before that bites another: said", () => {
  const make = (notch: [number, number]): Session => {
    let s = createSession(kernel);
    const r = drawRectangle(scene(s), XY, [0, -20, 0], [100, 20, 0], [1, 0, 0], [0, 1, 0]);
    s = step(run(s, r.command), "s_090", r.lines, { depth: 40 });
    const on = onFace(s, top(s, 40));
    const n = drawRectangle(scene(on.s), on.plane, [52, notch[0], 40], [70, notch[1], 40], [1, 0, 0], [0, 1, 0]);
    s = step(run(on.s, n.command), "s_091", n.lines, { depth: -40, mode: "cut" });
    const again = onFace(s, top(s, 40));
    const c = drawCircle(scene(again.s), again.plane, [50, 0, 40], 5);
    s = step(run(again.s, c.command), "s_100", [c.circle], { depth: -5, mode: "cut" });
    return run(s, { type: "addStep", step: { id: "s_200", type: "pattern", parts: [BODY_OBJECT], params: { mode: "circular", count: 4, angle: 360, axis: 0, px: 50, py: 0, pz: 20, feature: "s_100" } } } as never);
  };
  assert.equal(said(make([-25, -12]), "s_200"), "");
  let s = make([12, 25]);
  assert.equal(said(s, "s_200"), "");
  s = toggleInserting(goToCursor(s, indexOfCut(s)));
  const on = onFace(s, top(s, 40));
  const n = drawRectangle(scene(on.s), on.plane, [52, -25, 40], [70, -12, 40], [1, 0, 0], [0, 1, 0]);
  s = goToCursor(toggleInserting(step(run(on.s, n.command), "s_095", n.lines, { depth: -40, mode: "cut" })), 1e9);
  assert.equal(said(s, "s_200"), COPY_OVER_NOTHING);
});

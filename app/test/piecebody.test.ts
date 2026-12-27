// A body cut in two keeps each half's own name when the cut is moved or the body resized: what tells the halves apart is kept on the step that cut them (`pieces`). A figure joined to a body that stands clear of it
// now is said to be a body of its own.
import { PART_OVER_NOTHING } from "../src/compiler/footing.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { createSession, openSession, scene, run, type Session } from "../src/interaction/session.ts";
import { planeForDrawing } from "../src/interaction/tools.ts";
import { drawRectangle, drawCircle, drawChain } from "../src/operation/build.ts";
import { toText } from "../src/operation/file.ts";
import { nextId } from "../src/operation/scene.ts";
import { worldRef } from "../src/shared/ref.ts";

await kernel.init();

type V = [number, number, number];
type Rect = ReturnType<typeof drawRectangle>;
type Body = { ref: string; id: string; bbox: { min: V; max: V } };

const step = (s: Session, parts: unknown[], params: Record<string, unknown>): Session => run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "extrude", parts, params } } as never);
const bodies = (s: Session) => Object.values(scene(s).parts).filter((p) => p.kind === "body" && p.ref !== "b/body/o") as unknown as Body[];
const xs = (b: Body) => [Math.round(b.bbox.min[0]), Math.round(b.bbox.max[0])];
const lows = (s: Session) => Object.fromEntries(bodies(s).map((b) => [b.id, xs(b)]));
const topOf = (s: Session, z: number) => Object.values(scene(s).parts).find((p) => p.kind === "plane" && p.origin === "body" && !!p.mesh && p.mesh.every((v, i) => i % 3 !== 2 || Math.abs(v - z) < 1e-6))!.ref;
const onto = (s: Session, face: unknown): { s: Session; plane: never } => {
  const on = planeForDrawing(scene(s), face as never), at = { ...s, sketchNow: null };
  return { s: on.command ? run(at, on.command) : at, plane: on.plane as never };
};
/** A box 40 x 30 x 20 with a slot across it at x 10..14, `depth` deep. */
function slotted(depth = 20): { s: Session; body: Rect; slot: Rect; cut: string } {
  const empty = createSession(kernel);
  const body = drawRectangle(scene(empty), worldRef("XY"), [0, 0, 0], [40, 30, 0], [1, 0, 0], [0, 1, 0]);
  const made = step(run(empty, body.command), body.lines, { depth: 20 });
  const on = onto(made, topOf(made, 20));
  const slot = drawRectangle(scene(on.s), on.plane, [10, -5, 20], [14, 35, 20], [1, 0, 0], [0, 1, 0]);
  const drawn = run(on.s, slot.command);
  const cut = nextId(scene(drawn), "s");
  return { s: step(drawn, slot.lines, { depth: -depth, mode: "cut" }), body, slot, cut };
}
const move = (s: Session, rect: Rect, to: (at: V) => V): Session => run(s, { type: "batch", commands: rect.corners.map((ref) => ({ type: "movePart", ref, to: to((scene(s).parts[ref] as unknown as { at: V }).at) })) } as never);
const slotTo = (g: { slot: Rect }, s: Session, a: number, b: number) => move(s, g.slot, (p) => [p[0] < 12 ? a : b, p[1], p[2]]);
const moved = (s: Session, ref: string): Session => run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "move", parts: [ref], params: { axis: 2, value: 5, body: bodies(s).find((x) => x.ref === ref)!.id } } } as never);
const EDITS = [[26, 30], [2, 6], [19, 23], [24, 28]] as const;

test("each half keeps its name, colour, material and hiding when the slot is moved", () => {
  for (const side of [0, 1]) {
    const g = slotted();
    const half = [...bodies(g.s)].sort((a, b) => a.bbox.min[0] - b.bbox.min[0])[side]!;
    let s = run(g.s, { type: "rename", id: half.id, name: "Mine" } as never);
    s = run(s, { type: "setMaterial", body: half.id, material: "PLA" } as never);
    s = run(s, { type: "colorBodies", refs: [half.ref], color: "#ff0000" } as never);
    s = run(s, { type: "hideBodies", refs: [half.ref], hidden: true } as never);
    for (const [a, b] of EDITS) {
      const t = slotTo(g, s, a, b);
      assert.deepEqual(lows(t)[half.id], side ? [b, 40] : [0, a], `${side} ${a}`);
      assert.deepEqual(t.outcome.doubts ?? {}, {}, `${side} ${a}`);
    }
  }
});

test("a move of one half stays on it, in the file read again too", () => {
  for (const side of [0, 1]) {
    const g = slotted();
    const half = [...bodies(g.s)].sort((a, b) => a.bbox.min[0] - b.bbox.min[0])[side]!;
    const s = moved(g.s, half.ref);
    const again = openSession(kernel, toText(s.history));
    assert.ok(again.ok);
    for (const from of [s, again.value]) {
      for (const [a, b] of EDITS) {
        const t = slotTo(g, from, a, b);
        assert.deepEqual(lows(t)[half.id], side ? [b, 40] : [0, a], `${side} ${a}`);
        const lifted = bodies(t).filter((x) => x.bbox.max[2] > 22).map((x) => x.id);
        assert.deepEqual(lifted, [half.id], `${side} ${a}`);
        assert.deepEqual(t.outcome.doubts ?? {}, {}, `${side} ${a}`);
        assert.deepEqual(t.outcome.errors, {}, `${side} ${a}`);
      }
    }
  }
});

test("a cut step set anew keeps what tells the halves apart", () => {
  const g = slotted();
  const left = bodies(g.s).find((b) => b.bbox.min[0] < 1)!;
  const st = scene(g.s).steps.find((x) => x.id === g.cut)!;
  assert.ok(st.params.pieces);
  const { pieces: _p, ...params } = st.params;
  const s = run(g.s, { type: "setStepParams", id: g.cut, params, replace: true } as never);
  assert.equal(scene(s).steps.find((x) => x.id === g.cut)!.params.pieces, st.params.pieces);
  assert.deepEqual(lows(slotTo(g, s, 26, 30))[left.id], [0, 26]);
});

test("a half trimmed away does not hand its name and steps to the one left", () => {
  const g = slotted();
  const [left, right] = [...bodies(g.s)].sort((a, b) => a.bbox.min[0] - b.bbox.min[0]);
  const s = moved(g.s, left!.ref);
  const t = slotTo(g, s, 0, 4); // the left half is cut away whole
  assert.match(Object.values(t.outcome.errors).join(), /that body is not there any more/);
  assert.ok((t.outcome.kernel as unknown as { bodies?: { id: string }[] }).bodies?.every((b) => b.id !== left!.id) ?? true);
  assert.ok(Math.max(...Object.values(scene(t).parts).flatMap((p) => (p.kind === "body" && p.bbox ? [p.bbox.max[2]] : []))) < 21);
  const kept = moved(g.s, right!.ref), u = slotTo(g, kept, 36, 40); // the other way round: the right half goes
  assert.match(Object.values(u.outcome.errors).join(), /that body is not there any more/);
});

test("a boss left standing clear of its body says so, and one that touches it does not", () => {
  const g = slotted(5);
  const on = onto(g.s, Object.values(scene(g.s).parts).find((p) => p.kind === "plane" && p.origin === "body" && !!p.mesh && p.mesh.every((v, i) => (i % 3 === 2 ? Math.abs(v - 20) < 1e-6 : i % 3 !== 0 || v < 10.001)))!.ref);
  const c = drawCircle(scene(on.s), on.plane, [2, 15, 20], 1);
  const boss = nextId(scene(run(on.s, c.command)), "s");
  const s = step(run(on.s, c.command), [c.circle], { depth: 3, mode: "add" });
  assert.equal(s.outcome.doubts?.[boss], undefined);
  assert.match(slotTo(g, s, 0.5, 6).outcome.doubts?.[boss] ?? "", /a body of its own/);
  assert.equal(slotTo(g, s, 2, 6).outcome.doubts?.[boss], PART_OVER_NOTHING, "half of it over the slot: said, `footing.ts`");
});

const spans = (s: Session) => Object.fromEntries(bodies(s).map((b) => [`${Math.round(b.bbox.min[0])}-${Math.round(b.bbox.max[0])}`, b.id]));
/** A figure through the corners `pts`, drawn on the top at 20 and cut `depth` deep. */
function cutFigure(s: Session, pts: [number, number][], depth = 20): { s: Session; rect: Rect; cut: string } {
  const on = onto(s, topOf(s, 20));
  const figure = drawChain(scene(on.s), on.plane, pts.map(([x, y]) => [x, y, 20]) as never, true) as Rect;
  const drawn = run(on.s, figure.command);
  const cut = nextId(scene(drawn), "s");
  return { s: step(drawn, figure.lines, { depth: -depth, mode: "cut" }), rect: figure, cut };
}

test("pieces with no face of the body of their own are told by the walls the cut made on them", () => {
  const empty = createSession(kernel);
  const body = drawRectangle(scene(empty), worldRef("XY"), [0, 0, 0], [80, 10, 0], [1, 0, 0], [0, 1, 0]);
  const made = step(run(empty, body.command), body.lines, { depth: 20 });
  const comb = cutFigure(made, [[10, -8], [54, -8], [54, 15], [50, 15], [50, -5], [34, -5], [34, 15], [30, 15], [30, -5], [14, -5], [14, 15], [10, 15]]);
  const was = spans(comb.s);
  const t = move(comb.s, body, (p) => [p[0] < 40 ? 20 : p[0], p[1], 0]); // the left piece is trimmed away
  assert.deepEqual(spans(t), { "20-30": was["14-30"], "34-50": was["34-50"], "54-80": was["54-80"] });
});

test("a second cut step keeps the names when the first is changed", () => {
  const g = slotted();
  const second = cutFigure(g.s, [[26, -5], [28, -5], [28, 35], [26, 35]]);
  const was = spans(second.s);
  const off = move(second.s, g.slot, (p) => [p[0] + 50, p[1], p[2]]); // the first slot off the body
  assert.deepEqual(spans(off), { "0-26": was["14-26"], "28-40": was["28-40"] });
  const shallow = run(second.s, { type: "setStepParams", id: g.cut, params: { depth: -5 } } as never);
  const back = run(shallow, { type: "setStepParams", id: g.cut, params: { depth: -20 } } as never);
  assert.deepEqual(spans(back), was);
});

test("a sketch on a piece is not doubted when the cut is moved off the body", () => {
  const g = slotted();
  const right = Object.values(scene(g.s).parts).find((p) => p.kind === "plane" && p.origin === "body" && !!p.mesh && p.mesh.every((v, i) => (i % 3 === 2 ? Math.abs(v - 20) < 1e-6 : i % 3 !== 0 || v > 13.999)))!.ref;
  const on = onto(g.s, right);
  const c = drawCircle(scene(on.s), on.plane, [30, 15, 20], 2);
  const s = step(run(on.s, c.command), [c.circle], { depth: -5, mode: "cut" });
  const off = move(s, g.slot, (p) => [p[0] + 50, p[1], p[2]]);
  assert.deepEqual(Object.values(off.outcome.doubts ?? {}), ["this cut takes nothing away from the body"]);
});

test("half of a round body cut away does not hand its name to the other", () => {
  const empty = createSession(kernel);
  const c = drawCircle(scene(empty), worldRef("XY"), [0, 0, 0], 20);
  const made = step(run(empty, c.command), [c.circle], { depth: 20 });
  const on = onto(made, topOf(made, 20));
  const slot = drawRectangle(scene(on.s), on.plane, [-30, 5, 20], [30, 8, 20], [1, 0, 0], [0, 1, 0]);
  const cut = step(run(on.s, slot.command), slot.lines, { depth: -20, mode: "cut" });
  const lower = bodies(cut).find((b) => b.bbox.min[1] < -19)!;
  const s = moved(cut, lower.ref);
  const t = move(s, slot, (p) => [p[0], p[1] < 6 ? -25 : -19, p[2]]); // the lower half is cut away
  assert.match(Object.values(t.outcome.errors).join(), /that body is not there any more/);
});

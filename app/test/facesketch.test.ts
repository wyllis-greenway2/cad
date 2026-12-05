// A sketch drawn on a face of a body (`dec_normal_cad_sketches` stages 5 and 6, `in_1969`, `in_1975`): it is tied to that body's face and goes where the face goes, and only that; a constraint from it to something
// that stays does not hold the body; it and a reference to an edge of the body find their face and edge by lasting name.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { worldRef } from "../src/shared/ref.ts";
import type { Ref } from "../src/shared/ref.ts";
import { createSession, run, scene } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { drawRectangle } from "../src/operation/build.ts";
import { planeForDrawing } from "../src/interaction/tools.ts";
import { startOp, carrySketches } from "../src/interaction/operations.ts";
import { runOp } from "../src/interaction/runop.ts";
import { annotationsFor } from "../src/interaction/annotations.ts";
import type { Part } from "../src/operation/part.ts";

await kernel.init();
const XY = worldRef("XY");
type Body = Extract<Part, { kind: "body" }>;
type Corner = Extract<Part, { kind: "corner" }>;
const partsOf = (s: Session): Part[] => Object.values(scene(s).parts);
const bodies = (s: Session): Body[] => partsOf(s).filter((p): p is Body => p.kind === "body");
const at = (s: Session, r: string) => (scene(s).parts[r as Ref] as Corner).at;
const firstCorner = (s: Session, line: string): Ref => (scene(s).parts[line as Ref] as Extract<Part, { kind: "line" }>).a;
const volume = (s: Session): number => bodies(s).reduce((t, b) => t + (b.volume ?? 0), 0);
/** The top face (z = `z`, facing up) of the body, or of the only body. */
const topOf = (s: Session, z: number, body?: Body) => partsOf(s).find((p) => p.kind === "plane" && p.origin === "body" && (!body || p.of === body.ref) && Math.abs(p.at[2] - z) < 1e-6 && p.ref.includes("0,0,1")) as Extract<Part, { kind: "plane" }>;

/** A 10 x 10 x 10 block at the origin (step `s_100`), and with `two` another the same 40 along x (`s_101`). */
function blocks(two: boolean): Session {
  let s = createSession(kernel);
  const a = drawRectangle(scene(s), XY, [0, 0, 0], [10, 10, 0], [1, 0, 0], [0, 1, 0]); s = run(s, a.command);
  s = run(s, { type: "addStep", step: { id: "s_100", type: "extrude", parts: a.lines, params: { depth: 10 } } } as never);
  if (!two) return s;
  const b = drawRectangle(scene(s), XY, [40, 0, 0], [50, 10, 0], [1, 0, 0], [0, 1, 0]); s = run(s, b.command);
  return run(s, { type: "addStep", step: { id: "s_101", type: "extrude", parts: b.lines, params: { depth: 10, mode: "new" } } } as never);
}
/** A 4 x 4 rectangle drawn on the top face of the first block, from (2, 2). */
function onTop(s0: Session, body?: Body) {
  const pd = planeForDrawing(scene(s0), topOf(s0, 10, body).ref);
  let s = run(s0, pd.command!);
  const c = drawRectangle(scene(s), pd.plane as never, [2, 2, 10], [6, 6, 10], [1, 0, 0], [0, 1, 0]);
  s = run(s, c.command);
  return { s, plane: pd.plane, lines: c.lines };
}

// ---------- stage 5 ----------

test("a plane drawn on a face names the face's body, with one body too, and the face by its lasting name (`in_1969`, `in_1975`)", () => {
  const { s, plane } = onTop(blocks(false));
  const pl = scene(s).parts[plane] as Extract<Part, { kind: "plane" }>;
  assert.equal(pl.onBody, true);
  assert.equal(pl.body, "x_s_100", "the one body is named");
  assert.equal(pl.face, "x_s_100:end", "the face it is on, by its lasting name");
});

test("what is drawn on a face is carried by a move of that face's body, and by no other body's (`in_1969`)", () => {
  const two = blocks(true);
  const [a, b] = [bodies(two).find((p) => p.bbox!.min[0] < 1)!, bodies(two).find((p) => p.bbox!.min[0] > 30)!];
  const { s, lines } = onTop(two, a);
  const mine = carrySketches(scene(s), [], [0, 7, 0], [0, 0, 0], 1, a.id);
  const carried = mine.flatMap((c) => (c.type === "transformFigure" ? c.parts : []));
  assert.ok(lines.every((l) => carried.includes(l as Ref)), "the face's body takes the sketch with it");
  assert.deepEqual(carrySketches(scene(s), [], [0, 7, 0], [0, 0, 0], 1, b.id), [], "the other body takes nothing");
});

test("a constraint from a sketch on a face to something that stays does not hold the body: the move is made, the constraint is let go and shown broken (`in_1969`)", () => {
  const two = blocks(true);
  const a = bodies(two).find((p) => p.bbox!.min[0] < 1)!;
  let { s, lines } = onTop(two, a);
  // the second block's sketch is fixed where it is, and a corner of the sketch on the face is tied level with a corner of it
  const stays = firstCorner(s, scene(s).steps.find((x) => x.id === "s_101")!.parts[0]!);
  const tied = firstCorner(s, lines[0]!);
  s = run(s, { type: "addRelation", relation: { id: "r_fix", kind: "fixed", parts: [stays] } } as never);
  s = run(s, { type: "addRelation", relation: { id: "r_tie", kind: "sameHeight", parts: [tied, stays] } } as never);
  assert.equal(s.message ?? null, null);
  const before = at(s, tied);
  const mv = startOp(scene(s), [a.ref], "move");
  if (!mv.ok) return assert.fail("no move");
  const out = runOp(s, { ...mv.op, axis: 1, value: 7 })!;
  assert.ok(out, "the move is made");
  assert.match(out.session.message ?? "", /no longer holds and is shown broken/);
  assert.notEqual(out.session.history, s.history, "a step, not a refusal");
  const box = bodies(out.session).find((p) => p.bbox!.min[0] < 1)!.bbox!;
  assert.ok(Math.abs(box.min[1] - 7) < 1e-6 && Math.abs(box.max[1] - 17) < 1e-6, "the body went whole");
  const now = at(out.session, tied);
  assert.ok(Math.abs(now[0] - before[0]) < 1e-6 && Math.abs(now[1] - before[1] - 7) < 1e-6 && Math.abs(now[2] - before[2]) < 1e-6, "the sketch went with its face, not pulled back");
  const rel = scene(out.session).relations.find((r) => r.id === "r_tie")!;
  assert.ok(rel, "the constraint is kept");
  assert.equal(rel.lapsed, true);
  assert.equal(rel.locked, false, "and nothing enforces it");
  const bubble = annotationsFor(scene(out.session), [tied], null, true).find((x) => x.relationId === "r_tie");
  assert.equal(bubble?.broken, true, "its bubble is shown broken");
  assert.ok(scene(out.session).relations.find((r) => r.id === "r_fix")!.lapsed !== true, "a constraint that is not between the sketch and what stays is left alone");
});

// ---------- stage 6 ----------

test("a pocket drawn on the top of a block stays as deep from the top when the block is made taller or shorter: the sketch follows its face (`in_1975`)", () => {
  let { s, plane, lines } = onTop(blocks(false));
  s = run(s, { type: "addStep", step: { id: "s_200", type: "extrude", parts: lines, params: { depth: -3, mode: "cut" } } } as never);
  assert.ok(Math.abs(volume(s) - (1000 - 48)) < 1e-6, `as drawn: ${volume(s)}`);
  for (const tall of [14, 6, 10]) {
    s = run(s, { type: "setStepParams", id: "s_100", params: { depth: tall } });
    assert.deepEqual(s.outcome.errors, {}, `${tall} tall: no error`);
    assert.ok(Math.abs(volume(s) - (100 * tall - 48)) < 1e-6, `${tall} tall: the pocket is 3 deep from the top (${volume(s)})`);
    assert.ok(Math.abs((scene(s).parts[plane] as Extract<Part, { kind: "plane" }>).at[2] - tall) < 1e-6, `${tall} tall: the plane is on the top`);
    assert.ok(Math.abs(at(s, firstCorner(s, lines[0]!))[2] - tall) < 1e-6, `${tall} tall: what is drawn is on the top`);
  }
});

test("a sketch on a face that no step is made from yet follows its face too (`in_1975`)", () => {
  let { s, plane, lines } = onTop(blocks(false));
  s = run(s, { type: "setStepParams", id: "s_100", params: { depth: 14 } });
  assert.ok(Math.abs((scene(s).parts[plane] as Extract<Part, { kind: "plane" }>).at[2] - 14) < 1e-6);
  assert.ok(lines.every((l) => Math.abs(at(s, firstCorner(s, l))[2] - 14) < 1e-6), "every corner is on the top");
});

test("a reference from a sketch to an edge of the body keeps the edge's lasting name and finds the edge by it, however far the edge went (`in_1975`)", () => {
  let { s, lines } = onTop(blocks(false));
  const edge = partsOf(s).find((p) => p.kind === "line" && p.origin === "body" && !!p.stable && [p.a, p.b].every((c) => at(s, c)[2] === 10 && at(s, c)[1] === 0)) as Extract<Part, { kind: "line" }>;
  assert.ok(edge, "the top edge along x has a lasting name");
  s = run(s, { type: "addRelation", relation: { id: "r_ref", kind: "distance", parts: [firstCorner(s, lines[0]!), edge.ref], value: 3 } } as never);
  assert.equal(s.message ?? null, null);
  assert.equal(scene(s).relations.find((r) => r.id === "r_ref")!.anchors?.[edge.ref]?.name, edge.stable, "the reference keeps the name");
  for (const tall of [14, 40]) {
    s = run(s, { type: "setStepParams", id: "s_100", params: { depth: tall } });
    assert.equal(s.outcome.lost, undefined, `${tall} tall: the reference is not lost`);
    const now = scene(s).parts[scene(s).relations.find((r) => r.id === "r_ref")!.parts[1]!] as Extract<Part, { kind: "line" }> | undefined;
    assert.ok(now, `${tall} tall: it names an edge the body has`);
    assert.equal(now!.stable, edge.stable, `${tall} tall: the same edge, by its name`);
    assert.ok(Math.abs(at(s, now!.a)[2] - tall) < 1e-6, `${tall} tall: where the edge is now`);
  }
});

// Pieces with the same faces beside them (a ring cut by two holes) are told by which hand each is on (`handsOf`): a turn or a hole moved along the ring leaves it, so nothing is guessed and nothing is said.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { createSession, scene, run, goToCursor, toggleInserting, type Session } from "../src/interaction/session.ts";
import { planeForDrawing } from "../src/interaction/tools.ts";
import { startOp } from "../src/interaction/operations.ts";
import { runOp } from "../src/interaction/runop.ts";
import { drawCircle, drawRectangle } from "../src/operation/build.ts";
import { nextId } from "../src/operation/scene.ts";
import { worldRef } from "../src/shared/ref.ts";
import { handsOf, sameSide } from "../src/shared/pieceside.mjs";

await kernel.init();

type V = [number, number, number];
const at = (a: number): V => [25 * Math.cos((a * Math.PI) / 180), 25 * Math.sin((a * Math.PI) / 180), 10];
const step = (s: Session, parts: unknown[], params: Record<string, unknown>): Session => run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "extrude", parts, params } } as never);
const flats = (s: Session) => Object.values(scene(s).parts).flatMap((p) => {
  if (p.kind !== "plane" || p.origin !== "body" || !p.mesh || p.curved || p.rounded) return [];
  const m = p.mesh;
  let x = 0, y = 0, area = 0, z = 0, up = true;
  for (let i = 0; i < m.length; i += 3) { x += m[i]!; y += m[i + 1]!; z = m[i + 2]!; up &&= Math.abs(m[i + 2]! - m[2]!) < 1e-6; }
  for (let i = 0; i + 8 < m.length; i += 9) {
    const a = [0, 1, 2].map((k) => m[i + 3 + k]! - m[i + k]!), b = [0, 1, 2].map((k) => m[i + 6 + k]! - m[i + k]!);
    area += Math.hypot(a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!) / 2;
  }
  const [u, v] = [p.u, p.v];
  return up && u[0] * v[1] - u[1] * v[0] > 0.99 && z > 9.9 ? [{ ref: p.ref, angle: (Math.atan2(y, x) * 180) / Math.PI, area }] : [];
});
function onTop(s: Session, centre: V, r: number, depth: number): { s: Session; circle: unknown } {
  const on = planeForDrawing(scene(s), flats(s)[0]!.ref as never), before = { ...s, sketchNow: null };
  const d = on.command ? run(before, on.command) : before;
  const c = drawCircle(scene(d), on.plane as never, centre, r);
  return { s: step(run(d, c.command), [c.circle], { depth: -depth, mode: "cut" }), circle: c.circle };
}
/** a ring (radius 20..30, 10 high) with a hole across it on each side, `depth` deep */
function ring(depth: number): { s: Session; move: (s: Session, a: number) => Session; one: (s: Session, a: number) => Session; size: (s: Session, r: number) => Session } {
  const c = drawCircle(scene(createSession(kernel)), worldRef("XY"), [0, 0, 0], 30);
  let s = step(run(createSession(kernel), c.command), [c.circle], { depth: 10 });
  s = onTop(s, [0, 0, 10], 20, 10).s;
  const one = onTop(s, at(0), 7, depth), two = onTop(one.s, at(180), 7, depth);
  const centre = (t: Session, circle: unknown) => (scene(t).parts as unknown as Record<string, { center: string }>)[circle as string]!.center;
  return {
    s: two.s,
    move: (t, a) => [one, two].reduce((u, h, i) => run(u, { type: "movePart", ref: centre(u, h.circle), to: at(a + 180 * i) } as never), t),
    one: (t, a) => run(t, { type: "movePart", ref: centre(t, one.circle), to: at(a) } as never),
    size: (t, r) => [one, two].reduce((u, h) => run(u, { type: "setRadius", ref: h.circle, radius: r } as never), t),
  };
}
const doubts = (s: Session) => Object.values(s.outcome.doubts ?? {});
const angle = (x: number, y: number) => Math.abs(((x - y + 540) % 360) - 180);
/** the angle of the top piece a hollow is open at: what is left of it is the rim, the smaller face */
const open = (s: Session) => [...flats(s)].sort((a, b) => a.area - b.area)[0]!.angle;

test("two look-alike pieces are told apart by their hands, which have no sign that splits a saved list", () => {
  const wall = (x: number, py: number) => ({ o: [x, 0, 0], axis: [0, 0, 1], p: [x, py, 0] });
  const hands = (py: number) => `@f ?${handsOf([0, 0, 1], [["s_007:a", wall(25, py)], ["s_009:b", wall(-25, py)]])}`;
  assert.equal(sameSide(hands(7), hands(7)), "same");
  assert.equal(sameSide(hands(7), hands(-7)), "other");
  assert.doesNotMatch(hands(7), /[;=|]/);
});

test("a hollow open at one of two look-alike pieces stays there however the holes are moved, and nothing is said", () => {
  const g = ring(4), pick = flats(g.s).find((f) => f.angle > 0)!;
  const o = startOp(scene(g.s), [pick.ref as never], "hollow" as never);
  assert.ok(o.ok);
  const s = runOp(g.s, { ...o.op, value: 1, typed: "1" })!.session;
  assert.deepEqual(doubts(s), []);
  for (const r of [9, 5.5]) { const t = g.size(s, r); assert.ok(angle(open(t), 90) < 15, `r ${r}: ${open(t)}`); assert.deepEqual(doubts(t), [], `r ${r}`); }
  for (const turn of [10, -20, 70, 150]) { const t = g.move(s, turn); assert.ok(angle(open(t), 90 + turn) < 15, `${turn}: ${open(t)}`); assert.deepEqual(doubts(t), [], `${turn}`); }
});

test("the name of one of two look-alike halves stays on it, both holes turned or one moved", () => {
  const g = ring(10);
  const mid = (b: { bbox?: { min: number[]; max: number[] } }) => (Math.atan2(b.bbox!.min[1]! + b.bbox!.max[1]!, b.bbox!.min[0]! + b.bbox!.max[0]!) * 180) / Math.PI;
  const halves = (s: Session) => Object.values(scene(s).parts).flatMap((p) => (p.kind === "body" && p.bbox ? [p as unknown as { id: string; bbox: { min: number[]; max: number[] } }] : []));
  const s = run(g.s, { type: "rename", id: halves(g.s).find((b) => mid(b) > 0)!.id, name: "Kept" } as never);
  const kept = (t: Session) => mid(halves(t).find((b) => scene(t).names?.[b.id] === "Kept")!);
  for (const turn of [20, -20, 70, 150]) { const t = g.move(s, turn); assert.ok(angle(kept(t), 90 + turn) < 15, `${turn}: ${kept(t)}`); assert.deepEqual(doubts(t), [], `${turn}`); }
});

test("one hole of the ring moved: the named half is the same one, and nothing is said", () => {
  const g = ring(10);
  const vol = (s: Session) => Object.values(scene(s).parts).flatMap((p) => (p.kind === "body" && p.bbox ? [p as unknown as { id: string; volume: number; bbox: { min: number[]; max: number[] } }] : []));
  const s = run(g.s, { type: "rename", id: vol(g.s).find((b) => b.bbox.min[1]! + b.bbox.max[1]! > 0)!.id, name: "Kept" } as never);
  for (const to of [60, 90, 120]) { // (the first hole, from 0 towards the second at 180: the named half, between them above, gets shorter)
    const t = g.one(s, to), [kept, other] = [true, false].map((named) => vol(t).find((b) => (scene(t).names?.[b.id] === "Kept") === named)!);
    assert.ok(kept!.volume < other!.volume, `${to}`);
    assert.deepEqual(doubts(t), [], `${to}`);
  }
});

test("a turn of the ring put before the hollow and edited: the hollow stays on its piece", () => {
  const g = ring(4);
  const body = Object.values(scene(g.s).parts).find((p) => p.kind === "body" && p.bbox)!;
  const id = nextId(scene(g.s), "s");
  const s = run(g.s, { type: "addStep", step: { id, type: "rotate", parts: [body.ref], params: { axis: 2, value: 0.001 } } } as never);
  const o = startOp(scene(s), [flats(s).find((f) => f.angle > 0)!.ref as never], "hollow" as never);
  assert.ok(o.ok);
  const h = runOp(s, { ...o.op, value: 1, typed: "1" })!.session;
  for (const v of [90, 150, 180, 200]) {
    const t = run(h, { type: "setStepParams", id, params: { value: v } } as never);
    assert.ok(angle(open(t), 90 + v) < 15, `${v}: ${open(t)}`);
    assert.deepEqual(doubts(t), [], `${v}`);
  }
});

/** The disc of radius 30 with a bore of radius 20 and two holes across the ring, the top half named. */
function named(boreLast: boolean): { s: Session; move: (i: number, a: number) => Session; shave: () => Session } {
  const c = drawCircle(scene(createSession(kernel)), worldRef("XY"), [0, 0, 0], 30);
  let s = step(run(createSession(kernel), c.command), [c.circle], { depth: 10 });
  const hole = (p: V, r: number): { id: string; circle: unknown } => {
    const k = drawCircle(scene(s), worldRef("XY"), p, r);
    s = run(s, k.command);
    const id = nextId(scene(s), "s");
    s = step(s, [k.circle], { depth: 30, mode: "cut" });
    return { id, circle: k.circle };
  };
  const ground = (a: number): V => [at(a)[0], at(a)[1], 0];
  if (!boreLast) hole([0, 0, 0], 20);
  const holes = [hole(ground(90), 7), hole(ground(270), 7)];
  if (boreLast) hole([0, 0, 0], 20);
  const left = bodies(s).find((b) => middle(b) < 0)!;
  s = run(s, { type: "rename", id: left.id, name: "Kept" } as never);
  const built = s;
  return {
    s,
    move: (i, a) => run(built, { type: "movePart", ref: (scene(built).parts as unknown as Record<string, { center: string }>)[holes[i]!.circle as string]!.center, to: ground(a) } as never),
    // (a cut put into the History before the holes that takes the whole top off: the face the pieces were seen along is gone)
    shave: () => {
      let t = toggleInserting(goToCursor(built, built.history.commands.findIndex((x) => x.type === "addStep" && x.step.id === holes[0]!.id)));
      const on = planeForDrawing(scene(t), flats(t)[0]!.ref as never);
      t = on.command ? run({ ...t, sketchNow: null }, on.command) : t;
      const r = drawRectangle(scene(t), on.plane as never, [-40, -40, 10], [40, 40, 10], [1, 0, 0], [0, 1, 0]);
      t = step(run(t, r.command), r.lines, { depth: -2, mode: "cut" });
      return goToCursor(toggleInserting(t), 1e9);
    },
  };
}
const bodies = (s: Session) => Object.values(scene(s).parts).flatMap((p) => (p.kind === "body" && p.bbox ? [p] : []));
const middle = (b: { bbox?: { min: readonly number[]; max: readonly number[] } }) => b.bbox!.min[0]! + b.bbox!.max[0]!;
const where = (s: Session): number => middle(bodies(s).find((b) => scene(s).names?.[b.id!] === "Kept")!);

test("a hole moved along the ring leaves the name on its half, whichever of the holes and the bore was cut first", () => {
  for (const boreLast of [true, false]) {
    const g = named(boreLast);
    for (const [i, a] of [[0, 150], [1, 210], [0, 30], [1, 330]] as const) assert.ok(where(g.move(i, a)) < 0, `${boreLast} hole ${i} to ${a}`);
  }
});

test("a cut that takes away the face two halves were seen along leaves the name on its half", () => {
  const t = named(false).shave();
  assert.ok(Math.max(...bodies(t).map((b) => b.bbox!.max[2]!)) < 8.1, "the top is off");
  assert.ok(where(t) < 0);
});

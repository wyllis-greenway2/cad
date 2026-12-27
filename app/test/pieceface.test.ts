// What refers to one piece of a face a cut divides (a split of the body, a hollow's open face, a sketch, a projection, a mate, a hole of the Fastener tool) stays on that piece when the cut is moved or the body
// resized (`dec_split_face_both_pieces`): the piece is told by what bounds it, not by which one has the face's name. Where it cannot be told, or the piece is gone, that is said.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { createSession, scene, run, type Session } from "../src/interaction/session.ts";
import { startOp } from "../src/interaction/operations.ts";
import { runOp } from "../src/interaction/runop.ts";
import { planeForDrawing } from "../src/interaction/tools.ts";
import { projectCommand } from "../src/interaction/project.ts";
import { mateCommand } from "../src/interaction/mate.ts";
import { cutReceiver, receiverStart } from "../src/interaction/addpart.ts";
import { mateStatus } from "../src/operation/mates.ts";
import { drawRectangle, drawCircle } from "../src/operation/build.ts";
import { nextId } from "../src/operation/scene.ts";
import { worldRef } from "../src/shared/ref.ts";

await kernel.init();

type V = [number, number, number];
type Rect = ReturnType<typeof drawRectangle>;

const step = (s: Session, parts: unknown[], params: Record<string, unknown>, type = "extrude"): Session => run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type, parts, params } } as never);
const onto = (s: Session, face: unknown): { s: Session; plane: never } => {
  const on = planeForDrawing(scene(s), face as never), at = { ...s, sketchNow: null };
  return { s: on.command ? run(at, on.command) : at, plane: on.plane as never };
};
function box(s: Session, x0: number, y0: number, x1: number, y1: number, h: number): { s: Session; rect: Rect } {
  const rect = drawRectangle(scene(s), worldRef("XY"), [x0, y0, 0], [x1, y1, 0], [1, 0, 0], [0, 1, 0]);
  return { s: step(run({ ...s, sketchNow: null }, rect.command), rect.lines, { depth: h }), rect };
}

/** A box 40 x 30 x 20 with a slot across it at x 10..14, `depth` deep: 20 cuts it in two bodies, 5 only its top face. */
function slotted(depth = 20): { s: Session; body: Rect; slot: Rect } {
  const made = box(createSession(kernel), 0, 0, 40, 30, 20);
  const on = onto(made.s, flats(made.s).find((f) => f.n[2] > 0.99)!.ref);
  const slot = drawRectangle(scene(on.s), on.plane, [10, -5, 20], [14, 35, 20], [1, 0, 0], [0, 1, 0]);
  return { s: step(run(on.s, slot.command), slot.lines, { depth: -depth, mode: "cut" }), body: made.rect, slot };
}

/** The flat faces of the model: which way each looks and the box round it. */
function flats(s: Session) {
  return Object.values(scene(s).parts).flatMap((p) => {
    if (p.kind !== "plane" || p.origin !== "body" || !p.mesh || p.curved || p.rounded) return [];
    const m = p.mesh, lo: V = [1e9, 1e9, 1e9], hi: V = [-1e9, -1e9, -1e9];
    for (let i = 0; i < m.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k]!, m[i + k]!); hi[k] = Math.max(hi[k]!, m[i + k]!); }
    const [u, v] = [p.u, p.v];
    const n: V = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    let area = 0;
    for (let i = 0; i + 8 < m.length; i += 9) {
      const a = [0, 1, 2].map((k) => m[i + 3 + k]! - m[i + k]!), b = [0, 1, 2].map((k) => m[i + 6 + k]! - m[i + k]!);
      area += Math.hypot(a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!) / 2;
    }
    return [{ ref: p.ref, area, n, lo: lo.map(Math.round) as V, hi: hi.map(Math.round) as V }];
  });
}
/** the two top faces the slot leaves, the left one first (`at` 0) */
const tops = (s: Session) => flats(s).filter((f) => f.n[2] > 0.99 && f.hi[2] >= 19).sort((a, b) => a.lo[0] - b.lo[0]);

function op(s: Session, ref: unknown, kind: string, value: number): Session {
  const o = startOp(scene(s), [ref as never], kind as never);
  assert.ok(o.ok);
  return runOp(s, kind === "pushpull" ? { ...o.op, value, typed: "", noEdit: true } : { ...o.op, value, typed: String(value) })!.session;
}
const move = (s: Session, rect: Rect, to: (at: V) => V): Session => run(s, { type: "batch", commands: rect.corners.map((ref) => ({ type: "movePart", ref, to: to((scene(s).parts[ref] as unknown as { at: V }).at) })) } as never);
/** the edits that hand the face's name to the other piece, and where the left (0) and right (1) pieces are after each */
const EDITS = [
  { name: "slot 26..30", edit: (g: { s: Session; slot: Rect }, s: Session) => move(s, g.slot, (a) => [a[0] < 12 ? 26 : 30, a[1], a[2]]), pieces: [[0, 26], [30, 40]] },
  { name: "slot 19..23", edit: (g: { s: Session; slot: Rect }, s: Session) => move(s, g.slot, (a) => [a[0] < 12 ? 19 : 23, a[1], a[2]]), pieces: [[0, 19], [23, 40]] },
  { name: "body -40..40", edit: (g: { s: Session; body: Rect }, s: Session) => move(s, g.body, (a) => [a[0] < 20 ? -40 : 40, a[1], a[2]]), pieces: [[-40, 10], [14, 40]] },
] as const;
const within = (x: readonly number[], p: readonly number[]) => x.every((v) => v >= p[0]! - 0.01 && v <= p[1]! + 0.01);
const each = (depths: number[], run1: (depth: number, at: 0 | 1) => void): void => { for (const depth of depths) for (const at of [0, 1] as const) run1(depth, at); };
const doubts = (s: Session) => Object.values(s.outcome.doubts ?? {});

test("a projection of a piece's face stays on that piece", () => {
  each([20, 5], (depth, at) => {
    const g = slotted(depth);
    let s: Session = { ...g.s, sketchNow: null };
    const made = projectCommand(s, scene(s), worldRef("XY"), [tops(s)[at]!.ref], { what: "picked", kind: "reference" } as never);
    assert.ok("command" in made && made.command);
    const had = new Set(Object.keys(scene(s).parts));
    s = run(s, made.command);
    const drawn = Object.entries(scene(s).parts).flatMap(([ref, p]) => (!had.has(ref) && p.kind === "corner" ? [ref] : []));
    const xs = (t: Session) => drawn.flatMap((ref) => { const p = (scene(t).parts as Record<string, { at?: V }>)[ref]; return p?.at ? [p.at[0]] : []; });
    for (const e of EDITS) {
      const t = e.edit(g, s);
      assert.ok(xs(t).length && within(xs(t), e.pieces[at]!), `${depth} ${at} ${e.name}: ${xs(t)}`);
    }
  });
});

test("a split made from a piece's face stays on that piece", () => {
  each([20, 5], (depth, at) => {
    const g = slotted(depth);
    let s = op(g.s, tops(g.s)[at]!.ref, "pushpull", 3);
    s = op(s, flats(s).find((f) => f.n[2] > 0.99 && f.hi[2] === 23)!.ref, "split", 5);
    // the heights of all the bodies: the two the slot leaves and the two the split makes, cut 5 under the face picked
    const heights = (t: Session) => Object.values(scene(t).parts).flatMap((p) => (p.kind === "body" && p.bbox ? [`${Math.round(p.bbox.min[2])}..${Math.round(p.bbox.max[2])}`] : [])).sort();
    const was = heights(s);
    for (const e of EDITS) assert.deepEqual(heights(e.edit(g, s)), was, `${depth} ${at} ${e.name}`);
  });
});

test("a hollow opened at a piece's face stays open there", () => {
  each([20, 5], (depth, at) => {
    const g = slotted(depth), s = op(g.s, tops(g.s)[at]!.ref, "hollow", 1);
    // an opened piece's top is only a rim; the other's stays whole
    const open = (t: Session) => tops(t).filter((f) => f.hi[2] === 20 && f.area < 0.6 * (f.hi[0] - f.lo[0]) * (f.hi[1] - f.lo[1])).map((f) => [f.lo[0], f.hi[0]]);
    for (const e of EDITS) {
      const t = e.edit(g, s);
      assert.deepEqual(Object.values(t.outcome.errors ?? {}), [], `${depth} ${at} ${e.name}`);
      assert.ok(open(t).length && open(t).every((x) => within(x, e.pieces[at]!)), `${depth} ${at} ${e.name}: ${JSON.stringify(open(t))}`);
    }
  });
});

test("a sketch on a piece stays on it, with a step made from it or without", () => {
  each([20, 5], (depth, at) => {
    for (const made of [true, false]) {
      const g = slotted(depth);
      let s = op(g.s, tops(g.s)[at]!.ref, "pushpull", 3);
      const on = onto(s, flats(s).find((f) => f.n[2] > 0.99 && f.hi[2] === 23)!.ref);
      const c = drawCircle(scene(on.s), on.plane, [at ? 37 : 1, 15, 23], 0.8);
      s = run(on.s, c.command);
      if (made) s = step(s, [c.circle], { depth: 3, mode: "add" });
      for (const e of EDITS) {
        const t = e.edit(g, s);
        const plane = scene(t).parts[on.plane] as unknown as { at: V };
        assert.equal(Math.round(plane.at[2]), 23, `${depth} ${at} ${made} ${e.name}`);
        assert.deepEqual(doubts(t), [], `${depth} ${at} ${made} ${e.name}`);
        if (made) assert.ok(flats(t).some((f) => f.hi[2] === 26), `${depth} ${at} ${e.name}: the boss is lost`);
      }
    }
  });
});

test("a new sketch on the other piece does not take the plane of the first one", () => {
  const g = slotted(), first = onto(g.s, tops(g.s)[0]!.ref);
  const s = EDITS[0].edit(g, run(first.s, drawCircle(scene(first.s), first.plane, [1, 15, 20], 0.8).command));
  assert.notEqual(onto(s, tops(s)[1]!.ref).plane, first.plane);
});

test("a mate on a piece stays on it, or is said lost when the piece is another body now", () => {
  each([20, 5], (depth, at) => {
    const g = slotted(depth);
    let s = op(g.s, tops(g.s)[at]!.ref, "pushpull", 3);
    s = box(s, 100, 0, 104, 4, 4).s;
    const bottom = flats(s).find((f) => f.n[2] < -0.99 && f.lo[0] === 100)!.ref, top = flats(s).find((f) => f.n[2] > 0.99 && f.hi[2] === 23)!.ref;
    const m = mateCommand(scene(s), "flush", bottom, top, 0, undefined, true, true);
    assert.ok("command" in m);
    s = run(s, m.command);
    const z = (t: Session) => Math.min(...flats(t).filter((f) => f.lo[0] >= 100).map((f) => f.lo[2]));
    assert.equal(z(s), 23);
    for (const e of EDITS) {
      const t = e.edit(g, s), state = mateStatus(scene(t))[0]!;
      assert.equal(z(t), 23, `${depth} ${at} ${e.name}: ${state.state}`);
      assert.ok(state.state === "ok" || (state.state === "lost" && state.why === "body" && !!t.message), `${depth} ${at} ${e.name}: ${state.state}`);
    }
  });
});

test("a fastener hole on a piece stays at that piece's height", () => {
  each([20], (depth, at) => {
    const g = slotted(depth);
    let s = op(g.s, tops(g.s)[at]!.ref, "pushpull", 3);
    const top = flats(s).find((f) => f.n[2] > 0.99 && f.hi[2] === 23)!.ref;
    const cut = cutReceiver({ ...s, click: { ...s.click, selection: [top] } }, { ...receiverStart(), size: "M3", depth: "5" });
    assert.ok(cut.ok);
    s = cut.value;
    const bottom = (t: Session) => Math.min(...Object.values(scene(t).parts).flatMap((p) => (p.kind === "plane" && p.curved ? [p.curved.lo] : [])));
    const was = bottom(s);
    // (the hole is 5 mm from the piece's middle: only the edits that leave that place on the piece)
    for (const e of EDITS.slice(1)) assert.equal(bottom(e.edit(g, s)), was, `${at} ${e.name}`);
  });
});

test("a piece that is gone is said, for a split and a hollow", () => {
  for (const kind of ["split", "hollow"] as const) {
    const g = slotted(), s = op(g.s, tops(g.s)[0]!.ref, kind, kind === "split" ? 5 : 1);
    const t = move(s, g.slot, (a) => [a[0] < 12 ? -5 : 8, a[1], a[2]]);
    assert.ok(Object.values(t.outcome.errors ?? {}).includes("the piece of the face this step was on is gone: choose the face again"), `${kind}: ${JSON.stringify(t.outcome.errors)}`);
  }
});

// What refers to an edge or a corner beside one piece of a face a cut divides (a round, a sketch held to it, a projection) stays on that piece when the cut is moved or the body resized
// (`dec_split_face_both_pieces`): the piece is told by what bounds it, not by which one has the face's name.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { edgeSidesSaid } from "../src/compiler/kernel/splitfaces.mjs";
import { createSession, scene, run, type Session } from "../src/interaction/session.ts";
import { startOp, opCommand } from "../src/interaction/operations.ts";
import { createState } from "../src/interaction/controller.ts";
import { startRepick } from "../src/interaction/repick.ts";
import { runOp } from "../src/interaction/runop.ts";
import { planeForDrawing } from "../src/interaction/tools.ts";
import { projectCommand } from "../src/interaction/project.ts";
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

const move = (s: Session, rect: Rect, to: (at: V) => V): Session => run(s, { type: "batch", commands: rect.corners.map((ref) => ({ type: "movePart", ref, to: to((scene(s).parts[ref] as unknown as { at: V }).at) })) } as never);
/** the edits that hand the face's name to the other piece, and where the left (0) and right (1) pieces are after each */
const EDITS = [
  { name: "slot 26..30", edit: (g: { s: Session; slot: Rect }, s: Session) => move(s, g.slot, (a) => [a[0] < 12 ? 26 : 30, a[1], a[2]]), pieces: [[0, 26], [30, 40]] },
  { name: "slot 19..23", edit: (g: { s: Session; slot: Rect }, s: Session) => move(s, g.slot, (a) => [a[0] < 12 ? 19 : 23, a[1], a[2]]), pieces: [[0, 19], [23, 40]] },
  { name: "body -40..40", edit: (g: { s: Session; body: Rect }, s: Session) => move(s, g.body, (a) => [a[0] < 20 ? -40 : 40, a[1], a[2]]), pieces: [[-40, 10], [14, 40]] },
] as const;
const within = (x: readonly number[], p: readonly number[]) => x.every((v) => v >= p[0]! - 0.01 && v <= p[1]! + 0.01);
const corner = (s: Session, ref: unknown): V => (scene(s).parts as unknown as Record<string, { at: V }>)[ref as string]!.at;
/** the straight edges of the model, each with its two ends */
const lines = (s: Session) => Object.values(scene(s).parts).flatMap((p) => (p.kind === "line" && p.origin === "body" && !p.circle && !p.mid ? [{ ref: p.ref, a: corner(s, p.a), b: corner(s, p.b) }] : []));
/** the edges along x of the top's front, left to right, with `z` the height */
const fronts = (s: Session, z = 20) => lines(s).filter((l) => [l.a, l.b].every((q) => Math.abs(q[1]) < 0.01 && Math.abs(q[2] - z) < 0.01)).sort((x, y) => x.a[0] + x.b[0] - y.a[0] - y.b[0]);
const xs = (l: { a: V; b: V }) => [l.a[0], l.b[0]];
const each = (run1: (depth: number, at: 0 | 1) => void): void => { for (const depth of [20, 5]) for (const at of [0, 1] as const) run1(depth, at); };
const doubts = (s: Session) => Object.values(s.outcome.doubts ?? {});
const round = (s: Session, edge: unknown, value: number): Session => {
  const o = startOp(scene(s), [edge as never], "edge" as never);
  assert.ok(o.ok);
  return runOp(s, { ...o.op, value, typed: String(Math.abs(value)) })!.session;
};

test("a fillet and a chamfer on a piece's edge stay on that piece", () => {
  each((depth, at) => {
    for (const value of [2, -2]) {
      const g = slotted(depth), s = round(g.s, fronts(g.s)[at]!.ref, value);
      assert.equal(fronts(s).length, 1, `${depth} ${at}: the edge is rounded`);
      for (const e of EDITS) {
        const t = e.edit(g, s), left = fronts(t);
        assert.deepEqual([Object.values(t.outcome.errors ?? {}), doubts(t)], [[], []], `${depth} ${at} ${value} ${e.name}`);
        // (the edge still sharp is the other piece's)
        assert.ok(left.length === 1 && within(xs(left[0]!), e.pieces[1 - at]!), `${depth} ${at} ${value} ${e.name}: ${JSON.stringify(left.map(xs))}`);
      }
    }
  });
});

test("a projection of a piece's edge stays on that piece", () => {
  each((depth, at) => {
    const g = slotted(depth);
    let s: Session = { ...g.s, sketchNow: null };
    const made = projectCommand(s, scene(s), worldRef("XY"), [fronts(s)[at]!.ref], { what: "picked", kind: "reference" } as never);
    assert.ok("command" in made && made.command);
    const had = new Set(Object.keys(scene(s).parts));
    s = run(s, made.command);
    const drawn = Object.entries(scene(s).parts).flatMap(([ref, p]) => (!had.has(ref) && p.kind === "corner" ? [ref] : []));
    for (const e of EDITS) {
      const t = e.edit(g, s), now = drawn.flatMap((ref) => { const p = (scene(t).parts as Record<string, { at?: V }>)[ref]; return p?.at ? [p.at[0]] : []; });
      assert.ok(now.length && within(now, e.pieces[at]!), `${depth} ${at} ${e.name}: ${now}`);
    }
  });
});

test("a sketch held to a piece's edge or corner stays on that piece", () => {
  each((depth, at) => {
    for (const what of ["line", "corner"] as const) {
      const g = slotted(depth), on = onto(g.s, flats(g.s).find((f) => f.n[1] < -0.99)!.ref);
      const d = drawCircle(scene(on.s), on.plane, [at ? 30 : 4, 0, 8], 1);
      let s = run(on.s, d.command);
      const edge = fronts(s)[at]!;
      // (the corner at the slot: the right end of the left piece, the left end of the right one)
      const part = scene(s).parts[edge.ref] as unknown as { a: string; b: string };
      const ref = what === "line" ? edge.ref : [part.a, part.b].sort((x, y) => (at ? 1 : -1) * (corner(s, x)[0] - corner(s, y)[0]))[0]!;
      const centre = Object.entries(scene(s).parts).find(([, p]) => p.kind === "corner" && p.origin === "drawn" && p.plane === on.plane)![0];
      s = run(s, { type: "addRelation", relation: { id: "r_900", kind: what === "line" ? "distance" : "horizontal", parts: [centre, ref], ...(what === "line" ? { value: 12, params: { side: 1 } } : {}) } } as never);
      for (const e of EDITS) {
        const t = e.edit(g, s), rel = scene(t).relations.find((r) => r.id === "r_900")!;
        const now = scene(t).parts[rel.parts[1]!] as unknown as { kind: string; a?: string; b?: string; at?: V };
        const at_ = now.kind === "line" ? [corner(t, now.a)[0], corner(t, now.b)[0]] : [now.at![0]];
        assert.ok(within(at_, e.pieces[at]!), `${depth} ${at} ${what} ${e.name}: ${at_}`);
        assert.ok(!Object.values(rel.anchors ?? {}).some((a) => a.guessed), `${depth} ${at} ${what} ${e.name}: marked`);
      }
    }
  });
});

test("a round on a piece that is gone is said", () => {
  const g = slotted(5), s = round(g.s, fronts(g.s)[0]!.ref, 2);
  const t = move(s, g.slot, (a) => [a[0] < 12 ? -5 : 8, a[1], a[2]]);
  assert.ok(Object.values(t.outcome.errors ?? {}).length || doubts(t).length || t.message, "nothing said");
  assert.equal(fronts(t).length, 1);
  assert.ok(within(xs(fronts(t)[0]!), [8, 40]));
});

test("picking a round's edges again starts with the piece's edge", () => {
  each((depth, at) => {
    const g = slotted(depth), s = round(g.s, fronts(g.s)[at]!.ref, 2), id = scene(s).steps.at(-1)!.id;
    for (const e of EDITS) {
      const picking = startRepick(createState(e.edit(g, s)), id);
      assert.ok(picking.repick, `${depth} ${at} ${e.name}`);
      const view = picking.repick.view, now = view.click.selection.map((ref) => fronts(view).find((l) => l.ref === ref));
      assert.ok(now.length === 1 && now[0] && within(xs(now[0]), e.pieces[at]!), `${depth} ${at} ${e.name}: ${view.click.selection.join(" ")}`);
    }
  });
});

test("a two-distance chamfer keeps its face on the piece picked", () => {
  each((depth, at) => {
    const g = slotted(depth), top = tops(g.s)[at]!.ref, edge = fronts(g.s)[at]!.ref;
    const o = startOp(scene(g.s), [edge as never], "edge" as never);
    assert.ok(o.ok && o.op.round);
    const dfaceIx = o.op.round.faces.findIndex((f) => f.ref === top);
    assert.ok(dfaceIx >= 0);
    const s = runOp(g.s, { ...o.op, value: -3, typed: "3", endTyped: "1", twoDist: true, dfaceIx } as never)!.session;
    // (3 along the top, 1 down the front: the sharp edge of the front face that is left stands at 19)
    const low = (t: Session) => fronts(t, 19);
    assert.equal(low(s).length, 1, `${depth} ${at}`);
    for (const e of EDITS) {
      const t = e.edit(g, s);
      assert.deepEqual([Object.values(t.outcome.errors ?? {}), doubts(t)], [[], []], `${depth} ${at} ${e.name}`);
      assert.ok(low(t).length === 1 && within(xs(low(t)[0]!), e.pieces[at]!), `${depth} ${at} ${e.name}: ${JSON.stringify(low(t).map(xs))}`);
    }
  });
});

test("a round on a rim of a round wall's piece stays there when the groove is moved along", async () => {
  const sketch = (id: string, radius: number, origin: number) => ({ id, type: "sketch", shape: "circle", radius, at: [0, 0], plane: "XY", origin });
  const post = [sketch("s", 10, 0), { id: "x", type: "extrude", profile: "s", distance: 60 }];
  const groove = (z: number) => [sketch("k", 12, z), sketch("h", 7, z), { id: "n", type: "extrude", profile: "k", holes: ["h"], distance: 5, mode: "cut", target: "x" }];
  const ev = (ops: unknown[]) => kernel.evaluate({ params: {}, names: true, ops } as never);
  type Edge = { name: string; a: number[]; b: number[]; mid: number[] };
  const a = ev([...post, ...groove(10)]) as unknown as { faceNames: never[]; edgeNames: Edge[] };
  const said = edgeSidesSaid(a.faceNames, a.edgeNames);
  const moved: Record<number, number> = { 0: 0, 10: 45, 15: 50, 60: 60 };
  for (const e of a.edgeNames) {
    const ref = { name: e.name, a: e.a, b: e.b, mid: e.mid, cuts: ["n"], ...(said(e.name) ? { beside: said(e.name) } : {}) };
    const r = ev([...post, ...groove(45), { id: "f", type: "edgeMod", target: "n", ref, value: 1, mode: "fillet" }]) as unknown as { ops: { error?: string; skipped?: string; doubt?: string }[]; faceNames: { name: string; c: number[] }[] };
    const last = r.ops.at(-1)!, made = r.faceNames.find((f) => f.name.startsWith("f:"));
    assert.deepEqual([last.error ?? null, last.skipped ?? null, last.doubt ?? null], [null, null, null], e.name);
    assert.ok(made && Math.abs(made.c[2]! - moved[Math.round(e.mid[2]!)]!) <= 1, `${e.name} at ${e.mid[2]}: ${made?.c}`);
  }
});

test("a rim on a grooved post is still found when the other groove is moved past it", () => {
  const ev = (ops: unknown[]) => kernel.evaluate({ params: {}, names: true, ops } as never) as unknown as { ops: { skipped?: string }[]; faceNames: { name: string; split?: unknown }[]; edgeNames: { name: string; pairs?: string[]; a: number[]; b: number[]; mid: number[] }[] };
  const circle = (id: string, radius: number, origin: number) => ({ id, type: "sketch", shape: "circle", radius, at: [0, 0], plane: "XY", origin });
  const groove = (id: string, z: number, prev: string) => [circle(`k${id}`, 12, z), circle(`h${id}`, 7, z), { id, type: "extrude", profile: `k${id}`, holes: [`h${id}`], distance: 3, mode: "cut", target: prev }];
  const post = (z: number) => [circle("s", 10, 0), { id: "x", type: "extrude", profile: "s", distance: 60 }, ...groove("n", z, "x"), ...groove("m", 35, "n")];
  const was = ev(post(10)), said = edgeSidesSaid(was.faceNames as never, was.edgeNames);
  const rims = was.edgeNames.filter((e) => Math.abs(e.mid[2]! - 35) < 0.01);
  assert.ok(rims.length);
  for (const e of rims) {
    const ref = { name: e.name, a: e.a, b: e.b, mid: e.mid, beside: said(e.name), cuts: [...new Set(e.name.replace(/#\d+$/, "").split("|").flatMap((n) => ((was.faceNames.find((f) => f.name === n)?.split ?? []) as string[][]).map((x) => x[1])))] };
    const r = ev([...post(48), { id: "f", type: "edgeMod", target: "m", ref: [ref], value: 1, mode: "fillet" }]);
    assert.equal(r.ops[r.ops.length - 1]!.skipped, undefined, e.name);
  }
});

// A size that changes along an edge (2 at one end, 6 at the other) on an edge a cut then breaks: each piece keeps the size it had at that place. It started over at 2 and went to 6 on each piece.
test("a fillet or chamfer whose size changes along the edge keeps each place's size when a cut breaks the edge", () => {
  for (const value of [2, -2]) for (const depth of [20, 5]) {
    const whole = box(createSession(kernel), 0, 0, 40, 30, 20);
    const o = startOp(scene(whole.s), [fronts(whole.s)[0]!.ref as never], "edge" as never);
    assert.ok(o.ok);
    const rounded = run(whole.s, opCommand(scene(whole.s), { ...o.op, value, typed: "2", variable: true, endTyped: "6" })!);
    const on = onto(rounded, flats(rounded).find((f) => f.n[2] > 0.99)!.ref);
    const slot = drawRectangle(scene(on.s), on.plane, [10, -5, 20], [14, 35, 20], [1, 0, 0], [0, 1, 0]);
    let s = step(run(on.s, slot.command), slot.lines, { depth: -depth, mode: "cut" });
    const id = scene(s).steps.find((x) => x.type === "edgeMod")!.id;
    for (const [size, end] of [[2, 6], [3, 9]] as const) {
      if (size === 3) s = run(s, { type: "setStepParams", id, params: { value: 3, end: 9 } } as never);
      // how far in from the front the round reaches on the top, at each end of each piece: [x, y]
      const reach = new Map<number, number>();
      for (const p of Object.values(scene(s).parts)) {
        if (p.kind !== "plane" || !p.mesh || !p.rounded) continue;
        for (let i = 0; i < p.mesh.length; i += 3) if (Math.abs(p.mesh[i + 2]! - 20) < 1e-6) { const x = Math.round(p.mesh[i]!); reach.set(x, Math.max(reach.get(x) ?? 0, p.mesh[i + 1]!)); }
      }
      const at = (x: number) => reach.get(x)!;
      const said = `${value} ${depth} ${size}: ${JSON.stringify([...reach])}`;
      assert.ok(Math.abs(at(0) - size) < 0.01 && Math.abs(at(40) - end) < 0.01, said);
      assert.ok(at(10) > size + 0.1 && at(10) < at(14) && at(14) < end - 0.1, said);
      assert.deepEqual([Object.values(s.outcome.errors ?? {}), doubts(s)], [[], []], said);
    }
  }
});

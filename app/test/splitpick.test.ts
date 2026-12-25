// A face divided again by a cut put earlier in the history (`dec_split_face_both_pieces`): the name may go to a piece that was never picked, so the piece is told by where the face, the edge or the drawn
// figure was, or the step is not made and Pick again chooses nothing for the person.
// Written to be run in a testing session; not run when written (`in_1773`).
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { piecesOf, pieceUnder } from "../src/compiler/kernel/splitfaces.mjs";
import { createSession, scene, run } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { createState, reduce } from "../src/interaction/controller.ts";
import { startRepick } from "../src/interaction/repick.ts";
import { worldRef } from "../src/shared/ref.ts";
import { drawRectangle } from "../src/operation/build.ts";

await kernel.init();

type V = [number, number, number];
type Face = { name: string; n: V; c: V; lo: V; hi: V; split?: [string, string][] };
type Edge = { name: string; a: V; b: V; mid: V };
type R = { ops: { id: string; error: string | null; doubt?: string; shift?: number[] }[]; volume: number; faceNames: Face[]; edgeNames: Edge[] };
const ev = (ops: unknown[]): R => kernel.evaluate({ params: {}, names: true, ops } as never) as unknown as R;
const of = (r: R, id: string) => r.ops.find((o) => o.id === id)!;
const DIVIDED = "a cut added earlier in the history divided this face again: choose the face again";

// a block x -30..30, y 0..10, z -20..0; slots 6 deep across its top
const rect = (id: string, x0: number, x1: number, origin = 0) => ({ id, type: "sketch", shape: "polygon", points: [[x0, 0], [x1, 0], [x1, 10], [x0, 10]], plane: "XY", origin });
const block = [rect("s_box", -30, 30, -20), { id: "x_box", type: "extrude", profile: "s_box", distance: 20 }];
const slot = (n: string, target: string, x0: number, x1: number) => [rect(`s_${n}`, x0, x1), { id: `x_${n}`, type: "extrude", profile: `s_${n}`, target, distance: -6, mode: "cut" }];
const first = [...block, ...slot("one", "x_box", -2, 2)];
/** the block with another slot put before the first one */
const both = (x0: number, x1: number) => [...block, ...slot("two", "x_box", x0, x1), ...slot("one", "x_two", -2, 2)];

const cutsOf = (r: R, ...names: string[]) => [...new Set(r.faceNames.filter((f) => names.includes(f.name)).flatMap((f) => (f.split ?? []).map((e) => e[1])))];
/** the right top piece (x 2..30) of the block with the first slot, as a step keeps it */
const rightTop = () => {
  const r = ev(first);
  const f = r.faceNames.find((m) => m.n[2] > 0.5 && Math.abs(m.c[2]) < 1e-6 && m.lo[0] > 1)!;
  return { name: f.name, n: f.n, d: 0, point: f.c, cuts: cutsOf(r, f.name) };
};
const pull = (target: string) => ({ id: "p", type: "faceExtend", target, ref: rightTop(), distance: 4 });

test("a pull is not moved to the far side: its point lies in the new slot, so the step is not made", () => {
  const r = ev([...both(14, 18), pull("x_one")]);
  assert.equal(of(r, "p").error, DIVIDED);
  assert.ok(Math.abs(r.volume - (12000 - 480)) < 1e-3, `nothing was pulled: ${r.volume}`);
});

test("a pull whose point still lies on one piece pulls that piece and says it is not sure", () => {
  const r = ev([...both(-20, -16), pull("x_one")]);
  assert.equal(of(r, "p").error, null);
  assert.ok(of(r, "p").doubt);
  assert.ok(Math.abs(r.volume - (12000 - 480 + 28 * 10 * 4)) < 1e-3, `the right piece was pulled: ${r.volume}`);
});

test("a fillet of the right piece's front edge rounds what is left of that edge, never the far side", () => {
  const before = ev(first);
  const e = before.edgeNames.find((x) => Math.abs(x.mid[1]) < 1e-6 && Math.abs(x.mid[2]) < 1e-6 && x.mid[0] > 2)!;
  const ref = { name: e.name, a: e.a, b: e.b, mid: e.mid, cuts: cutsOf(before, ...e.name.replace(/#\d+$/, "").split("|")) };
  const r = ev([...both(14, 18), { id: "f", type: "edgeMod", target: "x_one", ref: [ref], mode: "fillet", value: 2 }]);
  assert.equal(of(r, "f").error, null);
  assert.ok(of(r, "f").doubt);
  const want = 12000 - 480 - (4 - Math.PI) * (12 + 12); // (the pieces 2..14 and 18..30)
  assert.ok(Math.abs(r.volume - want) < 0.05, `${r.volume} against ${want}`);
});

/** a 5 by 4 cut 6 deep, drawn on the raised right top at x 22..27 */
const onTop = (body: string) => {
  const t = rightTop();
  return [
    { id: "s_on", type: "sketch", shape: "polygon", points: [[22, 3], [27, 3], [27, 7], [22, 7]], plane: "XY", origin: 0, frame: { origin: [0, 0, 4], xDir: [1, 0, 0], normal: [0, 0, 1] }, on: { body, name: t.name, plane: "d/p", step: "s", cuts: t.cuts } },
    { id: "x_on", type: "extrude", profile: "s_on", target: body, distance: -6, mode: "cut" },
  ];
};

test("a sketch on a divided face goes with the piece it was drawn over, not with the name", () => {
  // the pull as Pick again makes it: the piece x 18..30, with both cuts known
  const model = ev(both(14, 18));
  const b = model.faceNames.find((m) => m.n[2] > 0.5 && Math.abs(m.c[2]) < 1e-6 && m.lo[0] > 17)!;
  const again = { id: "p", type: "faceExtend", target: "x_one", ref: { name: b.name, n: b.n, d: 0, point: b.c, cuts: cutsOf(model, b.name) }, distance: 4 };
  const r = ev([...both(14, 18), again, ...onTop("p")]);
  assert.equal(of(r, "s_on").shift, undefined, "the sketch stays on the raised top, where it was drawn");
  assert.ok(of(r, "s_on").doubt);
  assert.equal(of(r, "x_on").error, null);
});

test("before the face is picked again, the sketch comes down onto the piece under it", () => {
  const r = ev([...both(14, 18), ...onTop("x_one")]);
  assert.deepEqual(of(r, "s_on").shift?.map((v) => Math.round(v * 1e6) / 1e6 + 0), [0, 0, -4]);
  assert.ok(of(r, "s_on").doubt);
});

const face = (name: string, x0: number, x1: number, z: number, split: [string, string][]) => ({ name, n: [0, 0, 1], c: [(x0 + x1) / 2, 5, z], lo: [x0, 0, z], hi: [x1, 10, z], split });
const order = new Map([["two", 0], ["one", 1]]);
const family = () => [face("T", -30, -2, 0, [["T", "two"], ["T", "one"]]), face("T1", 2, 14, 0, [["T", "two"], ["T", "one"]]), face("T2", 18, 30, 4, [["T", "two"]])];

test("piecesOf: not sure, it gives the named face, and apart from it all the faces cut from the same one", () => {
  const got = piecesOf(family(), "T", ["one"], order);
  assert.equal(got.unsure, true);
  assert.deepEqual(got.faces.map((f) => f.name), ["T"]);
  assert.deepEqual(got.kin.map((f) => f.name), ["T", "T1", "T2"]);
});

test("pieceUnder: the figure chooses its piece; over two heights it has none; over no piece it stays", () => {
  const got = piecesOf(family(), "T", ["one"], order);
  assert.equal(pieceUnder(got, [0, 0, 1], [[22, 3, 4], [27, 7, 4]], 1e-6)?.follow?.name, "T2");
  assert.equal(pieceUnder(got, [0, 0, 1], [[5, 5, 0], [25, 5, 0]], 1e-6)?.apart, true);
  assert.equal(pieceUnder(got, [0, 0, 1], [[16, 5, 0]], 1e-6)?.stay, true);
});

test("pieceUnder: level pieces in no doubt say nothing; a figure drawn to a piece's own rim is over it", () => {
  const level = [face("T", -30, -2, 0, [["T", "one"]]), face("T1", 2, 30, 0, [["T", "one"]])];
  assert.equal(pieceUnder(piecesOf(level, "T", [], order), [0, 0, 1], [[10, 5, 0]], 1e-6), null);
  const got = piecesOf(family(), "T", ["one"], order);
  assert.equal(pieceUnder(got, [0, 0, 1], [[18, 0, 4], [24, 0, 4], [30, 0, 4], [30, 10, 4], [18, 10, 4]], 1e-6)?.follow?.name, "T2");
});

test("pieceUnder: in no doubt, a face of the same cut that was never picked is not looked at", () => {
  const got = { unsure: false, faces: [face("T1", 2, 14, 0, []), face("T1b", 18, 30, 1, [])], kin: [face("T", -30, -2, 4, [])] };
  assert.equal(pieceUnder(got, [0, 0, 1], [[-10, 5, 0]], 1e-6), null);
});

/** the face of the body whose triangles reach from x above `from` on the top (z 0) */
const topFrom = (s: Session, from: number) => Object.values(scene(s).parts).find((p) => p.kind === "plane" && p.origin === "body" && !!p.mesh && p.mesh.every((v, i) => (i % 3 === 0 ? v > from : i % 3 === 2 ? Math.abs(v) < 1e-4 : true))) as unknown as { ref: string; stable: string; cuts: string[] };

test("in the app: a slot put earlier leaves the pull broken, and Pick again chooses nothing by itself", () => {
  const env = { w: 800, h: 600, now: 0 };
  const XY = worldRef("XY");
  const add = (s: Session, x0: number, x1: number, id: string, depth: number, mode?: "cut") => {
    const a = drawRectangle(scene(s), XY, [x0, 0, 0], [x1, 10, 0], [1, 0, 0], [0, 1, 0]);
    s = run(s, a.command);
    return run(s, { type: "addStep", step: { id, type: "extrude", parts: a.lines, params: { depth, ...(mode ? { mode } : {}) } } } as never);
  };
  let s = add(createSession(kernel), -30, 30, "s_100", -20);
  s = add(s, -2, 2, "s_101", -6, "cut");
  const top = topFrom(s, 1);
  s = run(s, { type: "addStep", step: { id: "s_102", type: "pushPull", parts: [top.ref], params: { depth: 4, nx: 0, ny: 0, nz: 1, fd: 0, px: 16, py: 5, pz: 0, fname: top.stable, fcuts: top.cuts.join(" "), extend: 1 } } } as never);
  assert.deepEqual(s.outcome.errors, {});
  let st = createState(s);
  st = reduce(st, { type: "stepGo", id: "s_100" }, env);
  st.session = add(st.session, 14, 18, "s_200", -6, "cut");
  st = reduce(st, { type: "stepGo", id: "s_102" }, env);
  assert.equal(st.session.outcome.errors.s_102, DIVIDED);
  const picking = startRepick(st, "s_102");
  assert.ok(picking.repick, "the step can be picked again");
  assert.deepEqual(picking.repick!.view.click.selection, []);
});

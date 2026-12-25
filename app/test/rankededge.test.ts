// A rank `#k` in an edge's name goes by place: cutting the line again, or taking a cut out, passes it to a sibling piece. The piece standing where the picked one stood is taken, and it is said (`dec_stable_reference_mechanism`).
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { rebindAnchors } from "../src/operation/anchors.ts";
import { keepChoice, asKept } from "../src/operation/keep.ts";

await kernel.init();
type Line = { name: string; a: number[]; b: number[]; mid: number[] };
type R = { ops: { error: string | null; doubt?: string }[]; edgeNames?: Line[] };
const ev = (ops: unknown[]) => kernel.evaluate({ params: {}, names: true, ops } as never) as unknown as R;
const sketch = (id: string, w: number, d: number, at: number[], origin = 0) => ({ id, type: "sketch", shape: "rect", w, d, at, plane: "XY", origin });
const block = [sketch("s", 30, 10, [15, 5]), { id: "x", type: "extrude", profile: "s", distance: 10 }];
const notch = (id: string, x: number, prev: string) => [sketch("k" + id, 2, 4, [x, 0], 7), { id, type: "extrude", profile: "k" + id, distance: 5, mode: "cut", target: prev }];
const top = (r: R) => r.edgeNames!.filter((e) => Math.abs(e.mid[1]!) < 1e-6 && Math.abs(e.mid[2]! - 10) < 1e-6).sort((p, q) => p.mid[0]! - q.mid[0]!);
const two = [...block, ...notch("n1", 9, "x"), ...notch("n2", 19, "n1")];
const picked = top(ev(two))[1]!; // (x 10..18)

/** The stretch of x the fillet of the picked edge came to, and what is said of it. */
function round(pre: unknown[], target: string, ranked: number | null = 3) {
  const r = ev([...pre, { id: "f", type: "edgeMod", target, ref: { name: picked.name, a: picked.a, b: picked.b, mid: picked.mid, ...(ranked ? { ranked } : {}) }, value: 1, mode: "fillet" }]);
  const last = r.ops[r.ops.length - 1]!;
  assert.equal(last.error, null);
  const made = r.edgeNames!.filter((e) => e.name.includes("f:") && Math.abs(e.b[0]! - e.a[0]!) > 0.5)[0]!;
  return { x: [made.a[0]!, made.b[0]!].sort((p, q) => p - q).map((v) => Math.round(v)), doubt: last.doubt };
}

test("a fillet on a ranked edge stays where it was picked when a cut is taken out or added", () => {
  assert.deepEqual(round(two, "n2"), { x: [10, 18], doubt: undefined });
  const off = round([...block, ...notch("n2", 19, "x")], "n2");
  assert.deepEqual(off.x, [0, 18]);
  assert.match(off.doubt ?? "", /edges are the ones you meant/);
  const added = round([...block, ...notch("n0", 4, "x"), ...notch("n1", 9, "n0"), ...notch("n2", 18, "n1")], "n2");
  assert.deepEqual(added.x, [10, 17]);
  assert.match(added.doubt ?? "", /edges are the ones you meant/);
});

test("with as many pieces as when it was picked, or no record of how many, the name is followed", () => {
  const big = (id: string, x: number, prev: string) => [{ ...notch(id, x, prev)[0]!, w: 6 }, notch(id, x, prev)[1]!];
  const tripled = [sketch("s", 90, 10, [45, 5]), block[1], ...big("n1", 27, "x"), ...big("n2", 57, "n1")];
  assert.deepEqual(round(tripled, "n2"), { x: [30, 54], doubt: undefined });
  assert.deepEqual(round([...block, ...notch("n1", 20, "x"), ...notch("n2", 28, "n1")], "n2"), { x: [21, 27], doubt: undefined });
  assert.deepEqual(round([...block, ...notch("n1", 2, "x"), ...notch("n2", 9, "n1")], "n2"), { x: [3, 8], doubt: undefined });
  assert.equal(round([...block, ...notch("n2", 19, "x")], "n2", null).doubt, undefined);
});

test("a sibling that only covers the old stretch, after the cuts were moved, does not take the fillet", () => {
  // picked with more cuts, since moved: the named piece [30, 41] is far off, [0, 28] covers where the picked one was but has neither of its ends
  const long = [sketch("s", 60, 10, [30, 5]), block[1], ...notch("n1", 29, "x"), ...notch("n2", 42, "n1")];
  const r = round(long, "n2", 4);
  assert.deepEqual(r.x, [30, 41]);
  assert.match(r.doubt ?? "", /edges are the ones you meant/);
});

test("a ranked edge that only grew, shrank or moved across is not asked about", () => {
  for (const [a, b] of [[9, 24], [7, 19], [11, 19]]) assert.equal(round([...block, ...notch("n1", a!, "x"), ...notch("n2", b!, "n1")], "n2").doubt, undefined, `${a} ${b}`);
  const wider = [sketch("s", 30, 14, [15, 7]), block[1], ...notch("n1", 9, "x"), ...notch("n2", 19, "n1")];
  assert.equal(round(wider, "n2").doubt, undefined);
});

test("a constraint on a ranked edge takes the piece where it was, keeps the ? until it is answered, and one with no such piece keeps its own, asking", () => {
  const corner = (ref: string, x: number) => ({ ref, origin: "body", kind: "corner", at: [x, 0, 10], of: "b/a" });
  const line = (ref: string, a: string, b: string, stable: string) => ({ ref, origin: "body", kind: "line", a, b, of: "b/a", stable });
  const scene = (xs: [number, number][]) => ({
    parts: Object.fromEntries([{ ref: "b/a", kind: "body", origin: "body", id: "one" }, ...xs.flatMap(([p, q], i) => [corner(`p${i}`, p), corner(`q${i}`, q), { ...line(`L${i}`, `p${i}`, `q${i}`, `A|B#${i}`), ranked: xs.length }])].map((p) => [p.ref, p])),
    steps: [], relations: [{ id: "r", kind: "distance", parts: ["gone"], anchors: { gone: { kind: "line", name: "A|B#1", ranked: 3, center: [14, 0, 10], radius: 4, normal: [1, 0, 0], t: 1, body: "one" } } }],
  }) as never;
  const of = (s: { relations: { parts: string[]; anchors?: Record<string, any> }[] }) => { const r = s.relations[0]!; return { to: r.parts[0], a: r.anchors![r.parts[0]!] }; };
  const first = rebindAnchors(scene([[0, 18], [20, 30]])).scene;
  assert.equal(of(first as never).to, "L0");
  assert.equal(of(first as never).a.guessed, 1);
  const again = rebindAnchors(first).scene;
  assert.equal(of(again as never).to, "L0");
  assert.equal(of(again as never).a.guessed, 1);
  const kept = keepChoice(again, { type: "keepChoice", marks: {}, anchors: [{ id: "r", ref: "L0" as never, was: asKept(of(again as never).a) }] } as never);
  assert.equal(of(rebindAnchors(kept).scene as never).a.guessed, undefined);
  const same = rebindAnchors(scene([[0, 8], [10, 17], [19, 30]])).scene;
  assert.equal(of(same as never).to, "L1");
  assert.equal(of(same as never).a.guessed, undefined);
  const far = rebindAnchors(rebindAnchors(scene([[0, 2], [23, 30]])).scene).scene;
  assert.equal(of(far as never).to, "L1");
  assert.equal(of(far as never).a.guessed, 1);
  // three pieces as described: the line was resized or its cuts moved, and the name is followed
  for (const xs of [[[0, 24], [30, 54], [60, 90]], [[0, 19], [21, 27], [29, 30]]] as [number, number][][]) {
    const o = of(rebindAnchors(scene(xs)).scene as never);
    assert.equal(o.to, "L1");
    assert.equal(o.a.guessed, undefined);
  }
});

test("a ranked edge whose own number is still on the relation's part is looked at too", () => {
  const corner = (ref: string, x: number) => ({ ref, origin: "body", kind: "corner", at: [x, 0, 10], of: "b/a" });
  const line = (i: number, p: number, q: number) => [corner(`p${i}`, p), corner(`q${i}`, q), { ref: `L${i}`, origin: "body", kind: "line", a: `p${i}`, b: `q${i}`, of: "b/a", stable: `A|B#${i}`, ranked: 2 }];
  const scene = { parts: Object.fromEntries([{ ref: "b/a", kind: "body", origin: "body", id: "one" }, ...line(0, 0, 18), ...line(1, 20, 30)].map((p) => [p.ref, p])), steps: [],
    relations: [{ id: "r", kind: "distance", parts: ["L1"], anchors: { L1: { kind: "line", name: "A|B#1", ranked: 3, center: [14, 0, 10], radius: 4, normal: [1, 0, 0], t: 1, body: "one" } } }] } as never;
  const r = (rebindAnchors(scene).scene as unknown as { relations: { parts: string[]; anchors: Record<string, { guessed?: number }> }[] }).relations[0]!;
  assert.deepEqual(r.parts, ["L0"]);
  assert.equal(r.anchors.L0!.guessed, 1);
});

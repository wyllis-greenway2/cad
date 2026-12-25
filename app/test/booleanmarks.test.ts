// The one boolean tool with mixed marks (`dec_boolean_cut`, `in_3348`, `in_3352`): two bodies that add, joined, and one or two that cut. A kept cutter stays a body under its own name, and face names stay on
// their own faces or are lost (`dec_stable_references`, `in_3229`). The step is checked on plain values, the bodies and names straight through the kernel.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { cutStep, keptBodies, reopenBooleanStep, resultBody } from "../src/interaction/cut.ts";
import type { CutState } from "../src/interaction/cut.ts";
import type { Ref } from "../src/shared/ref.ts";
import type { Scene, Step } from "../src/operation/scene.ts";

await kernel.init();
type Face = { name: string; also?: string[]; body?: string; n: number[]; c: number[] };
type R = { ops: { id: string; error: string | null }[]; bodies?: { id: string; volume: number }[]; faceNames?: Face[] };
const ev = (ops: unknown[]) => kernel.evaluate({ params: {}, names: true, ops } as never) as unknown as R;
const rect = (id: string, x: number, w: number, d: number, origin = 0) => ({ id: `s_${id}`, type: "sketch", shape: "rect", w, d, at: [x, 10], plane: "XY", origin });
const body = (id: string, distance: number, target?: string) => ({ id: `x_${id}`, type: "extrude", profile: `s_${id}`, distance, ...(target ? { mode: "new", target } : {}) });
/** two blocks 20 x 20 x 10 that overlap (x 0-20 and 15-35), and two pins 4 x 4: `c` in the first block, `d` in the second, from height `from`, `long` high */
const model = (from: number, long: number) => [
  rect("a", 10, 20, 20), body("a", 10),
  rect("b", 25, 20, 20), body("b", 10, "x_a"),
  rect("c", 4, 4, 4, from), body("c", long, "x_b"),
  rect("d", 32, 4, 4, from), body("d", long, "x_c"),
];
const through = model(-2, 14), blind = model(6, 10);
/** the marks: a cutter is listed first, so that the body the result is named after is the first that adds */
const marks = (more: object = {}) => ({ id: "c", type: "combine", target: "x_d", mode: "marks", bodies: ["x_c", "x_a", "x_b", "x_d"], minus: ["x_c", "x_d"], fuse: true, discard: false, split: false, ...more });
const answering = (r: R, name: string) => r.faceNames!.filter((f) => f.name === name || f.also?.includes(name));
const facesOfBody = (r: R, id: string) => r.faceNames!.filter((f) => f.body === id);
const near = (a: number[], b: number[]) => a.every((v, i) => Math.abs(v - b[i]!) < 1e-6);
const faceAt = (r: R, n: number[], c: number[]): Face => {
  const f = r.faceNames!.find((x) => near(x.n, n) && near(x.c, c));
  assert.ok(f, `a face at ${c} facing ${n}`);
  return f;
};
const volumes = (r: R) => Object.fromEntries(r.bodies!.map((b) => [b.id, Math.round(b.volume)]));
/** every face a kept cutter had is still a face of that body, under the same name and facing the same way */
const keepsItsNames = (before: R, after: R, id: string) => {
  const had = facesOfBody(before, id);
  assert.equal(had.length, 6);
  for (const f of had) {
    const now = answering(after, f.name);
    assert.deepEqual(now.map((x) => x.body), [id], `${f.name} is on the kept body ${id}, and on no other`);
    assert.ok(near(now[0]!.n, f.n) && near(now[0]!.c, f.c), `${f.name} is on its own face: ${now[0]!.c} facing ${now[0]!.n}`);
  }
};

const [A, B, C, D] = ["x_a", "x_b", "x_c", "x_d"].map((n) => `b/${n}/o`) as [Ref, Ref, Ref, Ref];

test("[in_3348] two that add, joined, and two that cut are one `marks` step that says which cut; its kept cutters are named, and it opens with the same marks", () => {
  const cut: CutState = { preset: "subtract", bodies: [A, C, B, D], minus: [C, D], fuse: true, discard: false, split: false, edit: "s_200" };
  const cmd = cutStep({} as Scene, cut) as unknown as { parts: Ref[]; params: Record<string, number | string> };
  assert.deepEqual(cmd.parts, [A, B, C, D], "the bodies that add come first");
  assert.deepEqual(cmd.params, { mode: "marks", minus: "x_c,x_d", fuse: 1, discard: 0, split: 0 });
  const step = { id: "s_200", type: "combine", parts: cmd.parts, params: cmd.params } as unknown as Step;
  assert.deepEqual(keptBodies(step), ["x_c", "x_d"]);
  assert.deepEqual(keptBodies({ parts: step.parts, params: { ...step.params, drop: "x_c" } }), ["x_d"], "one deleted since is not kept");
  assert.deepEqual(keptBodies({ parts: step.parts, params: { ...step.params, discard: 1 } }), []);
  assert.equal(resultBody(step), "x_a");
  const open = reopenBooleanStep({ parts: {} } as unknown as Scene, step)!;
  assert.deepEqual([open.minus, open.fuse, open.discard, open.split], [[C, D], true, false, false]);
});

test("[in_3348] two that add, fused, and two cutters kept: one joined body under the first adder's name, each cutter whole under its own name with its own faces' names", () => {
  const before = ev(through), after = ev([...through, marks()]);
  assert.equal(after.ops.find((o) => o.id === "c")!.error, null);
  assert.deepEqual(volumes(after), { x_a: 6680, x_c: 224, x_d: 224 });
  keepsItsNames(before, after, "x_c");
  keepsItsNames(before, after, "x_d");
  // the adders' own faces: an outer end stays on its face, now of the joined body; a face inside the other block is gone, and so is its name
  for (const [n, c] of [[[-1, 0, 0], [0, 10, 5]], [[1, 0, 0], [35, 10, 5]]] as const) {
    const name = faceAt(before, [...n], [...c]).name;
    const now = answering(after, name);
    assert.ok(now.length === 1 && now[0]!.body === "x_a" && near(now[0]!.c, [...c]), `${name} is still the outer end at ${c}`);
  }
  for (const [n, c] of [[[1, 0, 0], [20, 10, 5]], [[-1, 0, 0], [15, 10, 5]]] as const) {
    const name = faceAt(before, [...n], [...c]).name;
    assert.deepEqual(answering(after, name), [], `${name} is inside the joined body: lost, not passed on`);
  }
  // the two tops, made one or left in pieces: each name is still on the joined body's top
  for (const x of [10, 25]) {
    const now = answering(after, faceAt(before, [0, 0, 1], [x, 10, 10]).name);
    assert.ok(now.length === 1 && now[0]!.body === "x_a" && Math.abs(now[0]!.c[2]! - 10) < 1e-6 && near(now[0]!.n, [0, 0, 1]), `the top that was at x ${x}`);
  }
  // a wall of a hole is named for the face of the cutter it came from, turned over
  assert.equal(faceAt(after, [1, 0, 0], [2, 10, 5]).name, `c:back:${faceAt(before, [-1, 0, 0], [2, 10, 5]).name}`);
});

test("[in_3348] Delete negative on leaves the joined body alone and no face answers to a used-up cutter's name; a cutter deleted since (`drop`) is not brought back", () => {
  const before = ev(through);
  const gone = ev([...through, marks({ discard: true })]);
  assert.deepEqual(volumes(gone), { x_a: 6680 });
  for (const f of [...facesOfBody(before, "x_c"), ...facesOfBody(before, "x_d")]) assert.deepEqual(answering(gone, f.name), [], f.name);
  const split = ev([...through, marks({ discard: true, split: true })]);
  assert.deepEqual(volumes(split), { x_a: 6680 }, "cut at intersections first, the same body comes of it");
  assert.deepEqual(volumes(ev([...through, marks({ drop: ["x_c"] })])), { x_a: 6680, x_d: 224 });
});

test("[in_3229] a kept cutter that stops inside the body keeps the names of all its faces: the pocket's floor does not take its end's name (marks)", () => {
  const before = ev(blind), after = ev([...blind, marks()]);
  assert.equal(after.ops.find((o) => o.id === "c")!.error, null);
  assert.deepEqual(volumes(after), { x_a: 6872, x_c: 160, x_d: 160 });
  keepsItsNames(before, after, "x_c");
  keepsItsNames(before, after, "x_d");
});

test("[in_3229] a plain Subtract that keeps its cutter keeps the names of the cutter's faces too, its end inside the body included", () => {
  const base = [rect("a", 10, 20, 20), body("a", 10), rect("c", 4, 4, 4, 6), body("c", 10, "x_a")];
  const before = ev(base), after = ev([...base, { id: "c", type: "combine", target: "x_c", mode: "subtract", bodies: ["x_a", "x_c"], kept: ["x_c"] }]);
  assert.deepEqual(volumes(after), { x_a: 3936, x_c: 160 });
  keepsItsNames(before, after, "x_c");
});

// A file saved while the pocket's floor went by the kept cutter's end name (`x_c:2`): its step is done on the floor, by what the floor is called now, and says it is not sure.
test("[in_3482] a step saved with the pocket floor's old name acts on the floor and says so; never on the kept cutter", () => {
  const base = [rect("a", 10, 20, 20), body("a", 10), rect("c", 4, 4, 4, 6), body("c", 10, "x_a")];
  const cut = [...base, { id: "c", type: "combine", target: "x_c", mode: "subtract", bodies: ["x_a", "x_c"], kept: ["x_c"] }];
  const before = ev(cut) as R & { edgeNames: { name: string; a: number[]; b: number[]; mid: number[] }[] };
  assert.equal(faceAt(before, [0, 0, 1], [4, 10, 6]).name, "c:back:x_c:2");
  const ref = { n: [0, 0, 1], d: 6, point: [4, 10, 6], name: "x_c:2" };
  const said = (op: Record<string, unknown>) => {
    const r = ev([...cut, op]) as unknown as { ops: { id: string; error: string | null; skipped?: string; doubt?: string }[]; bodies: { id: string; volume: number }[] };
    const o = r.ops.at(-1)!;
    assert.equal(o.error, null);
    assert.equal(o.skipped, undefined);
    assert.match(o.doubt ?? "", /older name/);
    return Object.fromEntries(r.bodies.map((b) => [b.id, b.volume]));
  };
  for (const more of [{}, { ofBody: "x_a" }]) assert.deepEqual(Object.values(said({ id: "p", type: "faceExtrude", target: "c", ref, distance: 1, ...more })).map(Math.round), [3952, 160]);
  // a round on each of the four edges of the floor, by the name the edge had and by the name it has: the pocket is rounded and the kept cutter, which has an edge in the same place, is left alone
  const edges = before.edgeNames.filter((e) => e.name.split("|").includes("c:back:x_c:2"));
  assert.equal(edges.length, 4);
  for (const edge of edges) for (const more of [{}, { ofBody: "x_a" }]) {
    const fillet = (name: string) => ({ id: "f", type: "edgeMod", target: "c", ref: [{ a: edge.a, b: edge.b, mid: edge.mid, name }], mode: "fillet", value: 0.5, ...more });
    const old = said(fillet(edge.name.split("|").map((n) => (n === "c:back:x_c:2" ? "x_c:2" : n)).join("|")));
    const now = ev([...cut, fillet(edge.name)]);
    for (const v of [old, volumes(now)]) assert.ok(v.x_a! >= 3936 && Math.round(v.x_c!) === 160, `${edge.name}: ${JSON.stringify(v)}`);
  }
  // a sketch on the floor
  const q = ev([...cut, { id: "s_p", type: "sketch", shape: "rect", w: 1, d: 1, at: [4, 10], frame: { origin: [0, 0, 6], xDir: [1, 0, 0], normal: [0, 0, 1] }, on: { body: "c", name: "x_c:2", plane: "pl", step: "p" } }]) as unknown as { ops: { adrift?: string; doubt?: string }[] };
  assert.equal(q.ops.at(-1)!.adrift, undefined);
  assert.match(q.ops.at(-1)!.doubt ?? "", /older name/);
});

// The names saved while the cutter was kept, and by files from before `in_3482`, are still found: on the cutter's own face, and on the floor once the cutter is deleted or no longer kept.
test("[in_3482] names saved earlier are still found: the kept cutter's face by the name it had, and the floor when the cutter is no longer kept", () => {
  const base = [rect("a", 10, 20, 20), body("a", 10), rect("c", 4, 4, 4, 6), body("c", 10, "x_a")];
  const cut = (kept: boolean) => [...base, { id: "c", type: "combine", target: "x_c", mode: "subtract", bodies: ["x_a", "x_c"], kept: kept ? ["x_c"] : [] }];
  const push = (kept: boolean, n: number[], d: number, name: string) => {
    const r = ev([...cut(kept), { id: "p", type: "faceExtrude", target: "c", ref: { n, d, point: [4, 10, 6], name }, distance: 1 }]);
    assert.equal(r.ops.at(-1)!.error, null, name);
    return volumes(r);
  };
  assert.deepEqual(push(true, [0, 0, -1], -6, "c:of:x_c:2"), { x_a: 3936, x_c: 176 });
  assert.deepEqual(push(true, [0, 0, -1], -6, "x_c:2"), { x_a: 3936, x_c: 176 });
  assert.deepEqual(push(false, [0, 0, 1], 6, "c:back:x_c:2"), { x_a: 3952 });
  assert.deepEqual(push(false, [0, 0, 1], 6, "x_c:2"), { x_a: 3952 });
  // a turn keeps the floor's name off the cutter's face, though the kernel has one face for both
  const turned = ev([...cut(true), { id: "r", type: "transform", target: "c", mode: "rotate", axis: 2, value: 90, pivot: [0, 0, 0] }]);
  const names = turned.faceNames!.map((f) => f.name);
  assert.equal(new Set(names).size, names.length, `no name is on two faces: ${names.join(" ")}`);
  assert.deepEqual(answering(turned, "x_c:2").map((f) => f.body), ["x_c"]);
  assert.deepEqual(answering(turned, "c:back:x_c:2").map((f) => f.body), ["x_a"]);
});

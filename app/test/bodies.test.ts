// Independent bodies in the kernel (`dec_independent_bodies`, `in_270`): a compound of solids that stand alone is several bodies, each with a name that survives the history.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import type { KernelGraph } from "../src/compiler/kernel/adapter.ts";

await kernel.init();
const rect = (id: string, x: number, y: number, w: number, d: number) => ({ id: `s_${id}`, type: "sketch", plane: "XY", origin: 0, shape: "rect", w, d, at: [x, y] });
const add = (id: string, target: string | null, depth = 10) => ({ id: `x_${id}`, type: "extrude", profile: `s_${id}`, distance: depth, mode: "add", ...(target ? { target } : {}) });

const two = (): KernelGraph => ({ params: {}, ops: [rect("a", 5, 5, 10, 10), add("a", null), rect("b", 35, 5, 10, 10), add("b", "x_a")] } as unknown as KernelGraph);

test("two pieces that do not touch are two bodies, each with a name, a box and a volume; the faces and edges say which body they are in", () => {
  const r = kernel.evaluate(two());
  assert.equal(r.bodies?.length, 2);
  assert.deepEqual(r.bodies!.map((b) => b.id), ["x_a", "x_b"]);
  assert.ok(r.bodies!.every((b) => Math.abs(b.volume - 1000) < 1e-6));
  assert.ok(r.bodies![0]!.max[0] <= 10 + 1e-6 && r.bodies![1]!.min[0] >= 30 - 1e-6);
  const owners = new Set(r.faces!.map((f) => f.body));
  assert.deepEqual([...owners].sort(), [0, 1]);
  assert.deepEqual([...new Set(r.edges!.map((e) => e.body))].sort(), [0, 1]);
});

test("a piece that touches the body joins it (one body); a single body has one", () => {
  const g = { params: {}, ops: [rect("a", 5, 5, 10, 10), add("a", null), rect("b", 15, 5, 10, 10), add("b", "x_a")] } as unknown as KernelGraph;
  const r = kernel.evaluate(g);
  assert.equal(r.bodies?.length, 1);
  assert.equal(r.bodies![0]!.id, "x_a", "the older name");
});

test("moving one body moves only that one, and the names follow the bodies", () => {
  const g = two();
  g.ops.push({ id: "m", type: "transform", target: "x_b", mode: "move", axis: 1, value: 50, body: "x_b" } as never);
  const r = kernel.evaluate(g);
  assert.deepEqual(r.bodies!.map((b) => b.id), ["x_a", "x_b"]);
  assert.ok(Math.abs(r.bodies![0]!.min[1]) < 1e-6, "a stays");
  assert.ok(Math.abs(r.bodies![1]!.min[1] - 50) < 1e-6, "b moved");
  // moved onto a: it stays a body of its own (overlapping), and the names are kept
  g.ops.push({ id: "m2", type: "transform", target: "m", mode: "move", axis: 1, value: -50, body: "x_b" } as never);
  g.ops.push({ id: "m3", type: "transform", target: "m2", mode: "move", axis: 0, value: -25, body: "x_b" } as never);
  const r3 = kernel.evaluate(g);
  assert.equal(r3.bodies!.length, 2, "overlapping bodies stay two");
  assert.deepEqual(r3.bodies!.map((b) => b.id), ["x_a", "x_b"]);
});

test("a face pulled out of one body goes on through another without joining it (`in_270`)", () => {
  const g = two();
  const ref = { axis: 0, sign: 1, offset: 10, point: [10, 5, 5] };
  g.ops.push({ id: "p", type: "faceExtrude", target: "x_b", ref, distance: 5 } as never); // a's +x face pulled out 5 mm: no contact with b yet
  const r = kernel.evaluate(g);
  assert.equal(r.bodies!.length, 2);
  const g2 = two();
  g2.ops.push({ id: "p", type: "faceExtrude", target: "x_b", ref, distance: 25 } as never); // reaches b (x 30 to 40) and goes into it
  const r2 = kernel.evaluate(g2);
  assert.equal(r2.bodies!.length, 2, "still two bodies: it did not join b");
  assert.ok(Math.abs(r2.bodies![0]!.max[0] - 35) < 1e-6);
});

test("Add joins bodies that touch or overlap into the first; apart they cannot; Subtract takes the others away and uses them up", () => {
  const near = { params: {}, ops: [rect("a", 5, 5, 10, 10), add("a", null), rect("b", 35, 5, 10, 10), add("b", "x_a"), { id: "m", type: "transform", target: "x_b", mode: "move", axis: 0, value: -25, body: "x_b" }] } as unknown as KernelGraph; // b now overlaps a
  const joined = kernel.evaluate({ ...near, ops: [...near.ops, { id: "c", type: "combine", target: "m", mode: "add", bodies: ["x_a", "x_b"] }] } as never);
  assert.equal(joined.bodies!.length, 1);
  assert.equal(joined.bodies![0]!.id, "x_a");
  const apart = kernel.evaluate({ ...two(), ops: [...two().ops, { id: "c", type: "combine", target: "x_b", mode: "add", bodies: ["x_a", "x_b"] }] } as never);
  assert.match(apart.ops.find((o) => o.id === "c")!.error ?? "", /do not touch or overlap/);
  const cut = kernel.evaluate({ ...near, ops: [...near.ops, { id: "c", type: "combine", target: "m", mode: "subtract", bodies: ["x_a", "x_b"] }] } as never);
  assert.equal(cut.bodies!.length, 1);
  assert.ok(cut.volume! < 1000 - 1, `a with b taken out of it: ${cut.volume}`);
  const reversed = kernel.evaluate({ ...near, ops: [...near.ops, { id: "c", type: "combine", target: "m", mode: "subtract", bodies: ["x_b", "x_a"] }] } as never);
  assert.equal(reversed.bodies![0]!.id, "x_b", "the first stays, whichever it is");
});

test("Intersect keeps what the bodies share; keeping the tools leaves them as bodies of their own", () => {
  const near = { params: {}, ops: [rect("a", 5, 5, 10, 10), add("a", null), rect("b", 35, 5, 10, 10), add("b", "x_a"), { id: "m", type: "transform", target: "x_b", mode: "move", axis: 0, value: -25, body: "x_b" }] } as unknown as KernelGraph; // b overlaps a over 5 x 10 x 10
  const inter = kernel.evaluate({ ...near, ops: [...near.ops, { id: "c", type: "combine", target: "m", mode: "intersect", bodies: ["x_a", "x_b"] }] } as never);
  assert.equal(inter.bodies!.length, 1);
  assert.ok(Math.abs(inter.volume! - 500) < 1e-6, `${inter.volume}`);
  const keep = kernel.evaluate({ ...near, ops: [...near.ops, { id: "c", type: "combine", target: "m", mode: "subtract", bodies: ["x_a", "x_b"], keep: 1 }] } as never);
  assert.deepEqual(keep.bodies!.map((b) => b.id).sort(), ["x_a", "x_b"], "the tool is still a body");
  assert.ok(Math.abs(keep.bodies!.find((b) => b.id === "x_a")!.volume - 500) < 1e-6, "a lost the shared half");
  assert.ok(Math.abs(keep.bodies!.find((b) => b.id === "x_b")!.volume - 1000) < 1e-6, "b is whole");
  const none = kernel.evaluate({ ...two(), ops: [...two().ops, { id: "c", type: "combine", target: "x_b", mode: "intersect", bodies: ["x_a", "x_b"] }] } as never);
  assert.match(none.ops.find((o) => o.id === "c")!.error ?? "", /nothing in common/);
});

// Bodies in the same place (`in_2801`): a body is its solid, not whichever solid holds its point. A cube of 20 (`x_a`, 8000 mm3) and one of 10 (`x_b`, 1000 mm3) made apart, then one moved so that the two have the
// same middle: the boxes of both hold both markers, equally near. `slid("b")` moves the small one into the large, `slid("a")` the large one over the small (the moved body is then the last in the list of solids).
const apart = (): KernelGraph["ops"] => [rect("a", 10, 10, 20, 20), add("a", null, 20), rect("b", 50, 10, 10, 10), add("b", "x_a")] as never;
const slid = (which: "a" | "b"): KernelGraph => ({ params: {}, ops: [...apart(),
  { id: "m1", type: "transform", target: "x_b", mode: "move", axis: 0, value: which === "b" ? -40 : 40, body: `x_${which}` },
  { id: "m2", type: "transform", target: "m1", mode: "move", axis: 2, value: which === "b" ? 5 : -5, body: `x_${which}` }] } as unknown as KernelGraph);
const then = (g: KernelGraph, ...ops: object[]) => kernel.evaluate({ ...g, ops: [...g.ops, ...ops] } as never);
const named = (r: ReturnType<typeof kernel.evaluate>, id: string) => r.bodies!.find((b) => b.id === id)!;
const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;

for (const which of ["a", "b"] as const) {
  test(`two bodies with the same middle keep their names (the ${which === "a" ? "large one moved over the small" : "small one moved into the large"}), and a move that names one moves that one (\`in_2801\`)`, () => {
    const r = kernel.evaluate(slid(which));
    assert.deepEqual(r.bodies!.map((b) => b.id), ["x_a", "x_b"]);
    assert.ok(near(named(r, "x_a").volume, 8000) && near(named(r, "x_b").volume, 1000), "each name is still on its own body");
    assert.deepEqual(named(r, "x_a").min.map((v, i) => Math.round(v + named(r, "x_a").max[i]!)), named(r, "x_b").min.map((v, i) => Math.round(v + named(r, "x_b").max[i]!)), "the two have the same middle");
    const z0 = { a: named(r, "x_a").min[2]!, b: named(r, "x_b").min[2]! };
    const up = then(slid(which), { id: "m3", type: "transform", target: "m2", mode: "move", axis: 2, value: 30, body: "x_b" });
    assert.ok(near(named(up, "x_b").volume, 1000) && near(named(up, "x_b").min[2]!, z0.b + 30), "the small body, named, is the one that rose");
    assert.ok(near(named(up, "x_a").volume, 8000) && near(named(up, "x_a").min[2]!, z0.a), "the large body stayed, under its own name");
    const upA = then(slid(which), { id: "m3", type: "transform", target: "m2", mode: "move", axis: 2, value: 30, body: "x_a" });
    assert.ok(near(named(upA, "x_a").volume, 8000) && near(named(upA, "x_a").min[2]!, z0.a + 30), "the large body, named, is the one that rose");
    assert.ok(near(named(upA, "x_b").volume, 1000) && near(named(upA, "x_b").min[2]!, z0.b), "the small body stayed");
  });

  test(`two bodies with the same middle are told apart by every step that names one: a turn, a scale, a repeat, a subtraction (${which} moved; \`in_2801\`)`, () => {
    const g = slid(which);
    const turned = then(g, { id: "t", type: "transform", target: "m2", mode: "rotate", axis: 2, value: 90, body: "x_b" }, { id: "m3", type: "transform", target: "t", mode: "move", axis: 0, value: 100, body: "x_b" });
    assert.ok(near(named(turned, "x_b").volume, 1000) && named(turned, "x_b").min[0]! > 90 && near(named(turned, "x_a").volume, 8000) && named(turned, "x_a").max[0]! < 90, "turned in place, then moved: the small one went");
    const scaled = then(g, { id: "k", type: "transform", target: "m2", mode: "scale", axis: 0, value: 0.5, body: "x_a" });
    assert.ok(near(named(scaled, "x_a").volume, 1000) && near(named(scaled, "x_b").volume, 1000), "the large one, named, is the one made half the size");
    const again = then(g, { id: "k", type: "transform", target: "m2", mode: "scale", axis: 0, value: 0.5, body: "x_a" }, { id: "m3", type: "transform", target: "k", mode: "move", axis: 0, value: 100, body: "x_b" });
    assert.ok(named(again, "x_b").min[0]! > 90 && named(again, "x_a").max[0]! < 90, "two bodies now the same in every way, in the same place: the one named still goes, the other stays");
    const whole = then(g, { id: "w", type: "transform", target: "m2", mode: "move", axis: 1, value: 7 }, { id: "m3", type: "transform", target: "w", mode: "move", axis: 0, value: 100, body: "x_b" });
    assert.ok(near(named(whole, "x_b").volume, 1000) && named(whole, "x_b").min[0]! > 90 && near(named(whole, "x_a").volume, 8000), "all moved together, then one named: the names went with their bodies");
    const rep = then(g, { id: "p", type: "pattern", target: "m2", mode: "linear", nx: 2, ny: 1, nz: 1, dx: 100, dy: 0, dz: 0, body: "x_b" });
    assert.equal(rep.bodies!.length, 3);
    assert.ok(near(named(rep, "x_a").volume, 8000) && near(named(rep, "x_b").volume, 1000) && near(rep.bodies!.reduce((t, b) => t + b.volume, 0), 10000), "the small one was repeated, the large one kept its name");
    const cut = then(g, { id: "c", type: "combine", target: "m2", mode: "subtract", bodies: ["x_a", "x_b"] });
    assert.equal(cut.ops.find((o) => o.id === "c")!.error ?? null, null);
    assert.equal(cut.bodies!.length, 1);
    assert.ok(cut.bodies![0]!.id === "x_a" && near(cut.bodies![0]!.volume, 7000), "the large one less the small one, under the large one's name");
  });
}

test("bodies that share no place are named as they were: the solid a name had is found by itself or by its point, the same one (`in_2801`)", () => {
  const g = two();
  g.ops.push({ id: "m", type: "transform", target: "x_b", mode: "move", axis: 1, value: 50, body: "x_a" } as never, { id: "m2", type: "transform", target: "m", mode: "move", axis: 0, value: 3 } as never, { id: "m3", type: "transform", target: "m2", mode: "move", axis: 2, value: 4, body: "x_b" } as never);
  const r = kernel.evaluate(g);
  assert.deepEqual(r.bodies!.map((b) => b.id), ["x_a", "x_b"]);
  assert.deepEqual(named(r, "x_a").min.map((v) => Math.round(v)), [3, 50, 0]);
  assert.deepEqual(named(r, "x_b").min.map((v) => Math.round(v)), [33, 0, 4]);
});

// After review (`in_2801`): the place in the list does not say which of two bodies in the same place a changed solid is. A cut puts the bodies it did not meet first, and a subtraction from several bodies lays the
// results out in the order they were chosen in; the operation says which solid it made of which body, and the names follow that.
// (the pin and the hole stand at the bodies' middle, x 50 where the large cube was moved over the small and x 10 where the small was moved into the large, 20 high from z = 0: the large cube is z -5..15 when it
// was the one moved, 0..20 when not; the small one is 10 high inside either way)
const midX = (which: "a" | "b") => (which === "a" ? 50 : 10);
const inLarge = (which: "a" | "b") => (which === "a" ? 15 : 20);
const pin = (which: "a" | "b", target: string) => [rect("c", midX(which), 10, 4, 4), { id: "x_c", type: "extrude", profile: "s_c", distance: 20, mode: "new", target }];
for (const which of ["a", "b"] as const) for (const order of [["x_a", "x_b"], ["x_b", "x_a"]]) {
  test(`a pin subtracted from two bodies with the same middle at once (${which} moved, ${order.join(" then ")} chosen): each keeps its name, and a move that names one moves that one (\`in_2801\`)`, () => {
    const ops = [...pin(which, "m2"), { id: "c", type: "combine", target: "x_c", mode: "subtract", bodies: [...order, "x_c"], targets: 2 }];
    const r = then(slid(which), ...ops);
    assert.equal(r.ops.find((o) => o.id === "c")!.error ?? null, null);
    assert.deepEqual(r.bodies!.map((b) => b.id).sort(), ["x_a", "x_b"]);
    assert.ok(near(named(r, "x_a").volume, 8000 - 16 * inLarge(which)), "the large body, less the pin, under its own name");
    assert.ok(near(named(r, "x_b").volume, 1000 - 16 * 10), "the small body, less the pin, under its own name");
    const up = then(slid(which), ...ops, { id: "m3", type: "transform", target: "c", mode: "move", axis: 0, value: 100, body: "x_a" });
    assert.ok(near(named(up, "x_a").volume, 8000 - 16 * inLarge(which)) && named(up, "x_a").min[0]! > 90 && named(up, "x_b").max[0]! < 90, "the large one, named, is the one that went");
  });
}

for (const which of ["a", "b"] as const) {
  test(`a hole cut through two bodies with the same middle, a third body standing apart (${which} moved): each keeps its name, and a move that names one moves that one (\`in_2801\`)`, () => {
    const ops = [rect("x", 200, 10, 10, 10), { id: "x_x", type: "extrude", profile: "s_x", distance: 10, mode: "new", target: "m2" }, rect("h", midX(which), 10, 4, 4), { id: "x_h", type: "extrude", profile: "s_h", distance: 20, mode: "cut", target: "x_x" }];
    const r = then(slid(which), ...ops);
    assert.equal(r.ops.find((o) => o.id === "x_h")!.error ?? null, null);
    assert.deepEqual(r.bodies!.map((b) => b.id).sort(), ["x_a", "x_b", "x_x"]);
    assert.ok(near(named(r, "x_a").volume, 8000 - 16 * inLarge(which)) && near(named(r, "x_b").volume, 1000 - 16 * 10) && near(named(r, "x_x").volume, 1000), "each name is on its own body, with its hole");
    const up = then(slid(which), ...ops, { id: "m3", type: "transform", target: "x_h", mode: "move", axis: 2, value: 50, body: "x_a" });
    assert.ok(near(named(up, "x_a").volume, 8000 - 16 * inLarge(which)) && named(up, "x_a").min[2]! > 40 && named(up, "x_b").max[2]! < 40, "the large one, named, is the one that rose");
  });
}

test("where one solid is nearer a body's point than the rest the name goes to it, as in files saved before: a block cut short by a cutter that is kept (`keep: 1`) gives its name to the cutter (`in_2801`)", () => {
  // (the block is x 0..100, the cutter 45..110 across all of it: the block's old middle, x 50, is outside what is left of it, 0..45, and inside the cutter. The naming is not a good one, and `kept` by name mends it
  // for steps made now, `in_2705`; but later steps of such a file name the bodies as they were named then, so it stays)
  const g = { params: {}, ops: [rect("a", 50, 5, 100, 10), add("a", null), rect("b", 77.5, 5, 65, 10), { id: "x_b", type: "extrude", profile: "s_b", distance: 10, mode: "new", target: "x_a" },
    { id: "c", type: "combine", target: "x_b", mode: "subtract", bodies: ["x_a", "x_b"], keep: 1 }] } as unknown as KernelGraph;
  const r = kernel.evaluate(g);
  assert.deepEqual(r.bodies!.map((b) => [b.id, Math.round(b.volume)]).sort(), [["c", 4500], ["x_a", 6500]]);
});

test("several whole bodies selected show the move orb by themselves, and it moves all of them (`in_3112`)", async () => {
  const { boxAt } = await import("./pieceshelp.ts");
  const { createSession, run, scene } = await import("../src/interaction/session.ts");
  const { autoOp, opCommand } = await import("../src/interaction/operations.ts");
  let s = createSession(kernel);
  for (const x of [0, 20, 40]) s = boxAt(s, x, 0);
  const bodiesOf = (of: typeof s) => Object.values(scene(of).parts).flatMap((p) => (p.kind === "body" ? [p] : []));
  const two = bodiesOf(s).map((p) => p.ref).slice(0, 2);
  const op = autoOp(scene(s), two);
  assert.equal(op?.kind, "move");
  assert.deepEqual([...op!.parts].sort(), [...two].sort());
  const moved = run(s, opCommand(scene(s), { ...op!, axis: 1, value: 25 })!);
  assert.deepEqual(moved.outcome.errors, {});
  assert.deepEqual(bodiesOf(moved).map((b) => Math.round(b.bbox!.min[1])).sort((a, b) => a - b), [0, 25, 25], "the two chosen moved, the third stayed");
});

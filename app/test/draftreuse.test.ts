// The whole answer after a drag takes the rounds the rough answers built and only runs the checks they left out (`checkedDraft` in `interpreter.mjs`). It must be the very answer a build with no drag gives:
// each step's B-rep and names, errors, skips, notes, and what the page is given (mesh, faces, edges, section cut). Counted: the kernel's round builders made.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { compile as build } from "../src/compiler/compile.ts";
import { fromText } from "../src/operation/file.ts";
import { kernel } from "../src/compiler/kernel/index.ts";
import type { KernelGraph } from "../src/compiler/kernel/adapter.ts";
// @ts-ignore (plain JavaScript)
import { compile, clearKernelCaches, kernelStats } from "../src/compiler/kernel/occt/interpreter.mjs";
// @ts-ignore (plain JavaScript)
import { lineageSize } from "../src/compiler/kernel/occt/booleans.mjs";

await kernel.init();
const { getOC, makeBox, makeCylinder } = await import("replicad");

let rounds = 0;
const oc = getOC() as any;
for (const name of ["BRepFilletAPI_MakeFillet", "BRepFilletAPI_MakeChamfer"]) {
  const Orig = oc[name];
  oc[name] = function (...args: unknown[]) { rounds++; return new Orig(...args); };
}

type Op = Record<string, unknown>;
type P = [number, number, number];
const graph = (body: { serialize(): string }, ...ops: Op[]): KernelGraph => ({ params: {}, names: true, ops: [{ id: "i", type: "import", format: "brep", data: body.serialize() }, ...ops], sheets: [{ at: [1, 1, 1], n: [1, 0, 0] }] }) as unknown as KernelGraph;
const edge = (a: P, b: P) => ({ a, b, mid: a.map((v, i) => (v + b[i]!) / 2) });
const round = (id: string, target: string, value: number, ref: unknown, mode = "fillet"): Op => ({ id, type: "edgeMod", target, mode, value, ref });

const box = makeBox([0, 0, 0], [20, 20, 10]);
const post = makeCylinder(5, 8, [0, 0, 0], [0, 0, 1]).fuse(makeBox([-20, -20, -2], [20, 20, 0]));
/** A box with walls of 0.6 mm, open at the top. */
const cup = makeBox([0, 0, 0], [20, 20, 10]).cut(makeBox([0.6, 0.6, 0.6], [19.4, 19.4, 12]));

const rim = (r: number) => ({ a: [r, 0, 8], b: [r, 0, 8], mid: [-r, 0, 8] });
const radius = (r: number): Op => ({ id: "c", type: "cylRadius", target: "i", ref: { axis: 2, center: [0, 0, 0], radius: 5, lo: 0, hi: 8, convex: true }, radius: r });

const twoRounds = (v: number) => graph(box, round("f", "i", v, [edge([0, 0, 10], [20, 0, 10])]), round("g", "f", 1, [edge([0, 20, 10], [20, 20, 10])], "chamfer"));
const wallThenRound = (r: number) => graph(post, radius(r), round("f", "c", 1, [rim(r)]));
const thinWall = (v: number) => graph(cup, round("f", "i", v, [edge([0, 0, 0], [20, 0, 0])]));
const afterPull = (d: number) => graph(box, { id: "p", type: "faceExtrude", target: "i", ref: { n: [0, 0, 1], d: 10, point: [10, 10, 10] }, distance: d }, round("f", "p", 1, [edge([0, 0, 0], [20, 0, 0])]));

const evaluate = (g: KernelGraph, rough = false) => kernel.evaluate(g, rough ? { tolerance: 0.05, angular: 0.3, draft: true, lite: true } as never : undefined);
/** Everything a whole answer says, and each step's solid and names as the kernel writes them. The steps are kept, so reading them after the answer builds nothing. */
const said = (g: KernelGraph) => {
  const { totalMs: _t, perf: _p, ops, ...answer } = evaluate(g) as any;
  const steps = [...compile(g)].map(([id, r]: [string, any]) => [id, r.error ?? null, r.skipped ?? null, r.value?.note ?? null, r.value?.shape?.serialize() ?? null, JSON.stringify([r.value?.faceNames ?? null, r.value?.edgeNames ?? null])]);
  return { answer, ops: ops.map(({ ms: _m, cached: _c, checkMs: _k, markMs: _a, stages: _s, ...o }: any) => o), steps };
};
/** The rounds built, and the rough rounds taken, by the whole answer of `released` after a drag through `dragged`; and that it is the answer of a build with no drag. */
function release(before: KernelGraph, dragged: (KernelGraph | (() => void))[], released: KernelGraph, same = true) {
  clearKernelCaches();
  said(released);
  clearKernelCaches();
  const fresh = said(released);
  clearKernelCaches();
  evaluate(before);
  for (const g of dragged) if (typeof g === "function") g(); else evaluate(g, true);
  rounds = 0;
  const taken = kernelStats.draftsChecked ?? 0;
  const after = said(released);
  const made = { rounds, taken: (kernelStats.draftsChecked ?? 0) - taken };
  if (same) assert.deepEqual(after, fresh);
  return { ...made, fresh };
}

test("after a drag the whole answer builds no round again", () => {
  const r = release(graph(box), [twoRounds(2), twoRounds(3)], twoRounds(3));
  assert.equal(r.rounds, 0);
});

test("the answer after a drag is the answer with no drag: rounds, a chamfer, a round wall's radius, back to an earlier size", () => {
  assert.equal(release(graph(box), [twoRounds(2), twoRounds(3)], twoRounds(3)).taken, 2);
  assert.equal(release(graph(box), [twoRounds(2), twoRounds(3), twoRounds(2)], twoRounds(2)).taken, 2);
  for (const r of [6, 4]) {
    const got = release(graph(post), [wallThenRound(r)], wallThenRound(r));
    assert.deepEqual(got.fresh.ops.map((o: any) => [o.error, o.skipped ?? null]), [[null, null], [null, null], [null, null]]);
    assert.equal(got.taken, 2);
    assert.equal(got.rounds, 0);
  }
});

test("built again where the rough answer cannot serve: another size let go, a step before it that is built again", () => {
  assert.equal(release(graph(box), [twoRounds(2)], twoRounds(3)).taken, 0);
  // (a pull is built again after a drag, so the round made on it is too. Its B-rep after a drag is not written as with no drag, today and before this: not compared)
  assert.equal(release(graph(box), [afterPull(2)], afterPull(2), false).taken, 0);
});

// (walls of 0.6 mm: the kernel's round of 3 mm or more on a bottom edge is valid and of a believable size, and sticks out of the body: only the check for crossing itself, which a rough answer leaves out, says so)
test("a round the check left out of the rough answer refuses is built again, and said as with no drag", () => {
  for (const v of [3, 4]) {
    const rough = (clearKernelCaches(), evaluate(thinWall(v), true));
    assert.equal(rough.ops[1]!.note, undefined);
    const got = release(graph(cup), [thinWall(v)], thinWall(v));
    assert.match((got.fresh.ops[1] as any).note ?? "", /could not be made as a smooth round/);
    assert.equal(got.taken, 0);
    assert.ok(got.rounds > 0);
  }
});

/** A saved model's graph as the app asks for it, and the same with one step's number times `f`. */
function saved(file: string, step: string, key: "value" | "radius") {
  const real = kernel.evaluate;
  const graphs: KernelGraph[] = [];
  kernel.evaluate = (g, t) => { graphs.push(g); return real(g, t); };
  const read = fromText(readFileSync(new URL(`./fixtures/${file}.cad.json`, import.meta.url), "utf8"), (s) => build(s, kernel).scene);
  kernel.evaluate = real;
  assert.ok(read.ok);
  const g = graphs.at(-1)!;
  const at = g.ops.findIndex((o) => o.id === step);
  assert.ok(at >= 0);
  const num = (v: unknown) => (typeof v === "string" ? (g.params as Record<string, number>)[v.slice(1)]! : (v as number));
  const times = (f: number) => ({ ...g, ops: g.ops.map((o: any, i) => (i === at ? { ...o, [key]: num(o[key]) * f } : o)) }) as KernelGraph;
  return { g, at, times };
}

// (the later steps of a drag leave curves on the edges of the solid a round wall's new radius made: it was taken as it was, and its B-rep and BREP export were not a build's)
test("a rough solid that the later steps of the drag have left curves on is built again", async () => {
  const { g, times } = saved("two-pieces", "x_s_003", "radius");
  const brep = async () => { const r = await kernel.exportStep(g, undefined, undefined, "brep") as { ok: boolean; bytes: Uint8Array }; assert.ok(r.ok); return new TextDecoder().decode(r.bytes); };
  clearKernelCaches();
  evaluate(g);
  clearKernelCaches();
  const fresh = await brep();
  // (one step's B-rep as the kernel writes it differs from a build's after a drag here, with rounds built again too: the file exported is what is compared)
  assert.equal(release(times(0.9), [g], g, false).taken, 0);
  assert.equal(await brep(), fresh);
});

// (the names are read from the record of what each face came from, which holds the newest several thousand: a round not built again writes none, so one whose record is given up is built)
test("a rough round whose record of where its faces came from is given up is built again", () => {
  const fill = () => {
    const boxes = Array.from({ length: 100 }, (_, i) => makeBox([i * 3, 100, 0], [i * 3 + 2, 102, 2]));
    for (let n = 0; n < 60; n++) for (const b of boxes) b.clone().cut(makeBox([-1, 101, -1], [400, 103, 3]));
    assert.ok(lineageSize() >= 20000);
  };
  assert.equal(release(graph(box), [twoRounds(3)], twoRounds(3)).taken, 2);
  assert.equal(release(graph(box), [twoRounds(3), fill, twoRounds(3)], twoRounds(3)).taken, 0);
});

// (a saved model where the steps after a round, worked on the rough round during the drag, widen the tolerance of one of its faces from 1e-7 to 1.5e-7 mm)
test("a rough round that the later steps of the drag have changed is built again", () => {
  const { g, at, times: other } = saved("group-then-new-body-in_426", "x_s_034", "value");
  const solids = () => { evaluate(g); return [...compile(g)].map(([id, r]: [string, any]) => [id, r.value?.shape?.serialize() ?? null]); };
  clearKernelCaches();
  const fresh = solids();
  clearKernelCaches();
  evaluate({ ...g, ops: g.ops.slice(0, at) } as KernelGraph);
  for (const d of [other(1.07), g, other(0.95), g]) evaluate(d, true);
  assert.deepEqual(solids(), fresh);
});

// The types of named parameters (`dec_named_parameters`, `in_3488` answer 22): read from what follows a parameter, and an angle typed while inches are in use is not multiplied by 25.4.
import test from "node:test";
import assert from "node:assert/strict";
import { apply, type Command } from "../src/operation/commands.ts";
import { emptyScene, toJSON, fromJSON, type Scene } from "../src/operation/scene.ts";
import { kindsOf, paramType, pendingNames } from "../src/operation/paramtypes.ts";
import { units, paramEntry } from "../src/shared/units.ts";
import { openFit, fitList } from "../src/interaction/fits.ts";

const run = (s: Scene, ...cs: Command[]): Scene => cs.reduce((x, c) => { const r = apply(x, c); assert.ok(r.ok, r.ok ? "" : r.error); return r.value; }, s);
const inches = <T>(f: () => T): T => { const was = units.system; units.system = "in"; try { return f(); } finally { units.system = was; } };
const typed = (name: string, text: string): Command => inches(() => ({ type: "setParameter", name, ...paramEntry(text) }) as Command);
const withStep = (s: Scene, type: string, params: Record<string, number>): Scene => ({ ...s, steps: [...s.steps, { id: `s${s.steps.length}`, type, parts: [], params } as unknown as Scene["steps"][number]] });

test("a plain number typed in inches is kept as typed until it is used", () => {
  const s = run(emptyScene(), typed("a", "45"));
  assert.equal(s.parameters!.a, "45");
  assert.deepEqual(s.paramInches, ["a"]);
  assert.equal(paramType(s, "a"), null);
});

test("tied to an angle it stays 45, and stays an angle when let go", () => {
  let s = withStep(run(emptyScene(), typed("a", "45")), "revolve", { angle: 10 });
  s = run(s, { type: "linkParam", id: "s0", key: "angle", expr: "a" });
  assert.equal(s.steps[0]!.params.angle, 45);
  assert.equal(s.parameters!.a, "45");
  assert.equal(s.paramInches, undefined);
  s = run(s, { type: "linkParam", id: "s0", key: "angle", expr: null });
  assert.equal(paramType(s, "a"), "angle");
  assert.equal(inches(() => paramEntry("30", "angle")).expr, "30");
});

test("tied to a length it is inches; tied to a factor it stays", () => {
  let s = withStep(run(emptyScene(), typed("d", "2")), "extrude", { depth: 1 });
  s = run(s, { type: "linkParam", id: "s0", key: "depth", expr: "d" });
  assert.equal(s.parameters!.d, "50.8");
  assert.equal(s.steps[0]!.params.depth, 50.8);
  assert.equal(paramType(s, "d"), "length");
  let f = withStep(run(emptyScene(), typed("k", "2")), "scale", { value: 1 });
  f = run(f, { type: "linkParam", id: "s0", key: "value", expr: "k" });
  assert.equal(f.steps[0]!.params.value, 2);
  assert.equal(paramType(f, "k"), "number");
});

test("of a product only one name is the length, and names under a sine are angles", () => {
  let s = withStep(run(emptyScene(), typed("wall", "1"), typed("n", "3"), typed("t", "30")), "extrude", { depth: 1 });
  s = run(s, { type: "linkParam", id: "s0", key: "depth", expr: "wall * n + sin(t)" });
  assert.deepEqual([s.parameters!.wall, s.parameters!.n, s.parameters!.t], ["25.4", "3", "30"]);
  assert.deepEqual(kindsOf(s), { wall: "length", n: "number", t: "angle" });
});

test("a unit typed makes it a length at once; in millimetres nothing is marked", () => {
  const s = run(emptyScene(), typed("a", "10mm"));
  assert.equal(s.parameters!.a, "10");
  assert.equal(paramType(s, "a"), "length");
  assert.deepEqual(paramEntry("45"), { expr: "45" });
});

test("the clearance list holds what fits a clearance: no angle, no factor", () => {
  let s = run(emptyScene(), { type: "setParameter", name: "gap", expr: "0.2" }, { type: "setParameter", name: "tilt", expr: "30" }, { type: "setParameter", name: "half", expr: "0.5" }, { type: "setParameter", name: "wall", expr: "3" });
  s = withStep(withStep(s, "revolve", { angle: 1 }), "scale", { value: 1 });
  s = run(s, { type: "linkParam", id: "s0", key: "angle", expr: "tilt" }, { type: "linkParam", id: "s1", key: "value", expr: "half" });
  assert.deepEqual(fitList(s, openFit(s, [])).clearanceRows.map((r) => r.name), ["gap", "wall"]);
});

test("the records are saved and read back, and a file without them is as it was", () => {
  const s = run(emptyScene(), typed("a", "45"));
  assert.deepEqual(fromJSON(toJSON(s)).paramInches, ["a"]);
  const old = run(emptyScene(), { type: "setParameter", name: "a", expr: "4" });
  assert.equal("paramTypes" in toJSON(old) || "paramInches" in toJSON(old), false);
});

test("a product of a name with itself, or with a sine, is still a length", () => {
  for (const [expr, want] of [["sqrt(w*w + h*h)", 127], ["cos(t) * w", 76.2 * Math.cos(Math.PI / 6)]] as const) {
    let s = withStep(run(emptyScene(), typed("w", "3"), typed("h", "4"), typed("t", "30")), "extrude", { depth: 1 });
    s = run(s, { type: "linkParam", id: "s0", key: "depth", expr });
    assert.ok(Math.abs((s.steps[0]!.params.depth as number) - want) < 1e-6, expr);
  }
});

test("a depth of its own outweighs being a divisor elsewhere", () => {
  let s = withStep(withStep(run(emptyScene(), { type: "setParameter", name: "w", expr: "100" }, { type: "setParameter", name: "p", expr: "10" }), "extrude", { depth: 1 }), "extrude", { depth: 1 });
  s = run(s, { type: "linkParam", id: "s0", key: "depth", expr: "p" }, { type: "linkParam", id: "s1", key: "depth", expr: "w / p" });
  assert.equal(kindsOf(s).p, "length");
});

test("in inches a mixed number is inches, a sum waits, and a name with m in it is only a name", () => {
  inches(() => {
    assert.deepEqual(paramEntry("1 1/2"), { expr: "38.1", as: "length" });
    assert.deepEqual(paramEntry("360/8"), { expr: "45", as: "in" });
    assert.deepEqual(paramEntry("=45"), { expr: "45", as: "in" });
    assert.deepEqual(paramEntry("a2m"), { expr: "a2m" });
  });
});

test("what is made from a number still as typed is shown as typed too", () => {
  const s = run(emptyScene(), typed("a", "2"), typed("b", "a * 2"), typed("c", "b + 1"));
  assert.deepEqual([...pendingNames(s)].sort(), ["a", "b", "c"]);
});

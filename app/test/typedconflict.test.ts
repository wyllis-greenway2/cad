// A number typed on a dimension that something else already fixes follows the one rule (`inv_constraint_uniformity`, `in_1167`): it is refused, the constraints in the way flash and can be deleted.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { createSession, run, scene } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { drawSquaredRectangle } from "../src/operation/build.ts";
import { actionsFor } from "../src/interaction/actions.ts";
import type { Vec3 } from "../src/math/vec.ts";

await kernel.init();
const XY = "w/XY" as never;
type L = { ref: string; a: string; b: string };

function rectangle() {
  let s: Session = createSession(kernel);
  const r = drawSquaredRectangle(scene(s), XY, [0, 0, 0], [40, 20, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  const lines = Object.values(scene(s).parts).filter((p) => p.kind === "line" && p.origin === "drawn") as unknown as L[];
  const at = (id: string) => (scene(s).parts[id as never] as unknown as { at: Vec3 }).at;
  const side = (y: number) => lines.find((l) => at(l.a)[1] === y && at(l.b)[1] === y)!;
  const upright = lines.find((l) => at(l.a)[0] === 0 && at(l.b)[0] === 0)!;
  const corner = (x: number, y: number) => Object.values(scene(s).parts).find((p) => p.kind === "corner" && p.origin === "drawn" && at(p.ref)[0] === x && at(p.ref)[1] === y)!.ref;
  const length = (st: Session, l: L, n: number) => run(st, actionsFor(scene(st), [l.ref as never]).find((x) => x.id === "length")!.run(n));
  return { s, bottom: side(0), top: side(20), upright, corner, length };
}

test("a second length typed on a side that already has one edits that length: one dimension, the new value, nothing said (in_2586)", () => {
  const { s, bottom, length } = rectangle();
  const first = length(s, bottom, 40);
  assert.equal(first.message, null);
  const again = length(first, bottom, 50);
  assert.equal(again.message, null, "nothing is said");
  assert.equal(again.conflict, null, "it is not a refusal");
  const lengths = scene(again).relations.filter((x) => x.kind === "length");
  assert.equal(lengths.length, 1, "one length, not two");
  assert.equal((lengths[0] as unknown as { value: number }).value, 50, "the second number replaced the first");
  assert.equal(scene(again).relations.length, scene(first).relations.length, "nothing was added");
});

test("a length typed that contradicts a distance between two corners that is fixed is refused: the distance flashes, can be deleted, and the retry then goes on (in_2586: the conflict needs two different parts)", () => {
  const { s, bottom, upright, corner, length } = rectangle();
  const diagonal = actionsFor(scene(s), [corner(0, 0) as never, corner(40, 20) as never]).find((x) => x.id === "distance")!;
  let st = run(s, diagonal.run(50)); // (the diagonal fixed at 50: the other side is now 30 when the bottom is 40)
  assert.equal(st.message, null);
  st = length(st, bottom, 40);
  assert.equal(st.message, null);
  const before = scene(st).relations.length;
  const refused = length(st, upright, 20);
  assert.match(refused.message ?? "", /cannot be done without breaking other constraints: the Distance constraint \(it flashes\) holds what it would move/);
  assert.ok(refused.conflict && refused.conflict.culprits.length > 0 && refused.conflict.victims.length > 0 && refused.conflict.retry, "named, and a button can delete it and go on");
  assert.equal(scene(refused).relations.length, before, "nothing was added");
  let go = refused;
  for (const id of refused.conflict!.victims) go = run(go, { type: "removeRelation", id });
  go = run(go, refused.conflict!.retry!);
  assert.equal(go.message, null, "after deleting the victims the retry goes through");
  assert.ok(!go.conflict);
  assert.ok(!scene(go).relations.some((x) => x.kind === "distance"), "the distance is gone");
  assert.ok(scene(go).relations.some((x) => x.kind === "length" && (x as unknown as { value: number }).value === 20), "the typed length is made");
});

test("a distance typed between two corners whose two sides are fixed is refused the same way, naming the fewest that hold it (in_2586, in_2590)", () => {
  const { s, bottom, upright, corner, length } = rectangle();
  let st = length(s, bottom, 40);
  st = length(st, upright, 30);
  assert.equal(st.message, null);
  const diagonal = actionsFor(scene(st), [corner(0, 0) as never, corner(40, 20) as never]).find((x) => x.id === "distance")!;
  const big = run(st, diagonal.run(60)); // (40 by 30 makes the diagonal 50: 60 contradicts both)
  assert.match(big.message ?? "", /cannot be done without breaking other constraints: .* holds what it would move/);
  // (in_2590, constraints-02: only the fewest constraints that must go are named, not every one in the conflict: one length is enough to make 60)
  assert.equal(big.conflict!.victims.length, 1, "the one constraint that must go is named");
  assert.ok(big.conflict!.retry, "it flashes and can be deleted");
  let go = big;
  for (const id of big.conflict!.victims) go = run(go, { type: "removeRelation", id });
  go = run(go, big.conflict!.retry!);
  assert.equal(go.message, null, "after deleting it the retry goes through");
  assert.ok(scene(go).relations.some((x) => x.kind === "distance" && (x as unknown as { value: number }).value === 60), "the typed distance is made");
  assert.equal(scene(go).relations.filter((x) => x.kind === "length").length, 1, "the other length stayed");
});

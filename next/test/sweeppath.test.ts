// A sweep's path and where its shape stands (`engine/steps/sweeppath.ts`): pure, no kernel.
import { test } from "node:test";
import assert from "node:assert/strict";
import { boxMiddle, fromNearEnd, orderPath, samples, standOnPath, startTangent, type Leg } from "../src/engine/steps/sweeppath.ts";
import type { Line, Sketch } from "../src/engine/steps/steps.ts";
import type { RV3 } from "../src/geometry/vec.ts";

const line = (id: string, a: RV3, b: RV3, mid?: RV3): Line => ({ id, a, b, ...(mid ? { mid } : {}) }) as unknown as Line;
const near = (p: readonly number[], q: readonly number[]) => p.every((v, i) => Math.abs(v - q[i]!) < 1e-9);

test("[K100] a sweep's path is chained, its arcs followed, and its shape stood on the start", () => {
  // drawn in any order and either way round: chained from the end only one line has
  const r = orderPath([line("c", [20, 10, 0], [10, 10, 0]), line("a", [0, 0, 0], [10, 0, 0]), line("b", [10, 0, 0], [10, 10, 0])]);
  assert.ok("legs" in r);
  // (a path has two ends and either may be the start: `fromNearEnd` picks the one nearer the shape)
  const names = r.legs.map((l) => l.from).join("");
  assert.ok(names === "abc" || names === "cba", names);
  r.legs.slice(1).forEach((l, i) => assert.deepEqual(l.a, r.legs[i]!.b, "each leg starts where the one before ends: turned to run the way the path goes"));
  assert.ok("why" in orderPath([line("a", [0, 0, 0], [1, 0, 0]), line("b", [5, 5, 0], [6, 5, 0])]), "a line left apart");
  assert.ok("why" in orderPath([line("a", [0, 0, 0], [1, 0, 0]), line("b", [1, 0, 0], [2, 0, 0]), line("c", [1, 0, 0], [1, 1, 0])]), "three lines at one point");
  // an arc keeps its middle point, is sampled through it, and its tangent at the start runs toward it
  const arc: Leg = { a: [0, 0, 0], b: [2, 0, 0], mid: [1, 1, 0], from: "x" as never };
  const pts = samples(arc);
  assert.equal(pts.length, 25);
  assert.ok(near(pts[0]!, [0, 0, 0]) && near(pts[24]!, [2, 0, 0]) && near(pts[12]!, [1, 1, 0]), "through the middle point, the short way round or the long, whichever passes it");
  assert.ok(near(startTangent(arc), [0, 1, 0]));
  assert.ok(near(startTangent({ a: [0, 0, 0], b: [0, 0, 5], from: "y" as never }), [0, 0, 1]));
  // the path starts at the end nearer the shape's plane
  const legs: Leg[] = [{ a: [0, 0, 0], b: [0, 0, 10], from: "z" as never }];
  const turned = fromNearEnd(legs, { point: [0, 0, 10], normal: [0, 0, 1] });
  assert.deepEqual([turned[0]!.a, turned[0]!.b], [[0, 0, 10], [0, 0, 0]]);
  assert.deepEqual(fromNearEnd(legs, { point: [0, 0, 0], normal: [0, 0, 1] }), legs);
  // the shape stands square on the start, the middle of its box there, its lines and their names unchanged in size
  const sq = { kind: "sketch", normal: [0, 0, 1], lines: [line("p", [0, 0, 0], [10, 0, 0]), line("q", [10, 0, 0], [10, 6, 0]), line("r", [10, 6, 0], [0, 6, 0]), line("s", [0, 6, 0], [0, 0, 0])] } as unknown as Sketch;
  assert.ok(near(boxMiddle(sq), [5, 3, 0]));
  const on = standOnPath(sq, [1, 2, 3], [1, 0, 0]);
  assert.ok(near(on.normal, [1, 0, 0]), "its normal along the path");
  assert.ok(near(boxMiddle(on), [1, 2, 3]), "the middle of its box on the start");
  assert.deepEqual(on.lines.map((l) => l.id), ["p", "q", "r", "s"]);
  assert.ok(Math.abs(Math.hypot(...on.lines[0]!.a.map((v, i) => v - on.lines[0]!.b[i]!)) - 10) < 1e-9, "not changed in size");
  // already along the path, and exactly against it
  assert.ok(near(standOnPath(sq, [0, 0, 0], [0, 0, 1]).normal, [0, 0, 1]));
  assert.ok(near(standOnPath(sq, [0, 0, 0], [0, 0, -1]).normal, [0, 0, -1]));
});

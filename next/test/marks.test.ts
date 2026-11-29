// The marks of a sketch (`docs/rebuild/sketching_requirements.md`: K81, K83, K84): what a selected part is offered, what a hovered offer draws, and which numbers are refused in words. Pure; no page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { solveDefinition } from "../src/engine/sketch/definition.ts";
import type { System } from "../src/engine/sketch/solver.ts";
import type { SketchParams } from "../src/engine/sketch/sketchstep.ts";
import { addRect, constrain, emptySketch, keep, refOf, type Sol } from "../src/interaction/drawing.ts";
import { marksFor } from "../src/interaction/marks.ts";
import { nearOffers } from "../src/interaction/offers.ts";
import { settings } from "../src/settings.ts";

const sol = (p: SketchParams): Sol => {
  const s = solveDefinition(p);
  return { points: s.points, radii: s.radii };
};

test("[K81] a selected arc is not offered its own ends as 'on' it: they are on it by being its ends", () => {
  // two circles that cross (a circle of 20 about the origin, one of 15 about (25, 5)); the second trimmed to the arc between the crossings, whose ends A and B lie on the first
  const d = Math.hypot(25, 5),
    a = (400 - 225 + d * d) / (2 * d),
    h = Math.sqrt(400 - a * a),
    ux = 25 / d,
    uy = 5 / d;
  const S: System = {
    points: [
      { id: "P1", x: 0, y: 0 },
      { id: "P2", x: 25, y: 5 },
      { id: "A", x: a * ux - h * uy, y: a * uy + h * ux },
      { id: "B", x: a * ux + h * uy, y: a * uy - h * ux },
    ],
    lines: [],
    circles: [
      { id: "K1", c: "P1", r: 20 },
      { id: "K2", c: "P2", r: 15, ends: ["A", "B"] },
    ],
    constraints: [
      { id: "a", kind: "on", parts: ["A", "K1"] },
      { id: "b", kind: "on", parts: ["B", "K1"] },
    ],
  };
  const offers = nearOffers(S, ["K2"], 5, 1);
  assert.deepEqual(offers, [], `no offer of the arc's own ends: ${JSON.stringify(offers)}`);
});

test("[K83] an alignment offer shows its dashed line also when applying it would move things", () => {
  const S: System = {
    points: [
      { id: "P", x: 0, y: 0 },
      { id: "Q", x: 20, y: 1 },
    ],
    lines: [],
    circles: [],
    constraints: [],
  };
  const reach = settings.helpers.reachPx * 0.5;
  const marks = marksFor(S, ["P"], { now: 0, reach, preview: () => [{ from: [0, 0], to: [0, 1], of: "P" }] });
  const level = marks.find((m) => m.relation === "horizontal" && m.parts.includes("Q"));
  assert.ok(level, `a level offer of P with Q is there: ${marks.map((m) => m.id).join()}`);
  assert.ok(level.moves && level.moves.length > 0, "applying it would move something: it has its arrows");
  assert.ok(level.align, "and it still has the line that says which parts are aligned");
  // the line runs through both points
  const { a, b } = level.align;
  const cross = (b[0] - a[0]) * (0 - a[1]) - (b[1] - a[1]) * (0 - a[0]);
  assert.ok(Math.abs(cross) < 1e-6, "the dashed line passes through P");
});

test("[K84] a number that is too big is refused in words, a large one within the limit is kept", () => {
  let p = emptySketch();
  const s0 = sol(p),
    k = keep(addRect(p, s0, refOf(p, s0, [0, 0], 0.5), refOf(p, s0, [40, 25], 0.5))!);
  assert.ok(k.ok);
  p = k.params;
  const big = constrain(p, sol(p), ["L1"], "dimension", 100000);
  assert.ok(!big.ok, "100000 is refused");
  assert.match(big.why, /too big/);
  assert.match(big.why, new RegExp(String(settings.sketch.maxSizeMm)), "and says how big a number can be");
  const fine = constrain(p, sol(p), ["L1"], "dimension", 5000);
  assert.ok(fine.ok, "5000 is within the limit and is kept");
  const nothing = constrain(p, sol(p), ["L1"], "dimension", -3);
  assert.ok(!nothing.ok && /more than nothing/.test(nothing.why), "a size below nothing is refused in other words");
});

// A dev check (not a test, `in_1444`): the engine pieces the orb-driven operations make (slice 2 of `dec_operation_drivers`): `scale`, a linear and a circular `pattern`, and `mirror` with a plane, on a 40 x 30 x 20 box.
//   node --experimental-strip-types dev/orb-ops-check.ts
import { initKernel } from "../src/engine/kernel/kernel.ts";
import * as K from "../src/engine/kernel/kernel.ts";
import { Engine } from "../src/engine/engine.ts";
import type { Body } from "../src/engine/kernel/lineage.ts";
import { mint } from "../src/engine/kernel/id.ts";
import type { Step } from "../src/engine/steps/steps.ts";
import { check, failureCount, near } from "./lib.ts";

await initKernel();
const base: Step[] = [
  { id: "sk", kind: "sketchPolygon", params: { points: [[0, 0], [40, 0], [40, 30], [0, 30]] }, inputs: [] },
  { id: "A", kind: "extrude", params: { d: 20 }, inputs: ["sk"] },
];
const run = (extra: Step[]) => {
  const e = new Engine([...base, ...extra]);
  e.build();
  const r = e.result(extra[extra.length - 1]!.id);
  return { r, body: r.value as Body, vol: r.status.kind === "ok" ? K.volume((r.value as Body).solid) : NaN };
};
const box = 40 * 30 * 20;

const s2 = run([{ id: "k1", kind: "scale", params: { k: 2, pivot: [20, 15, 10] }, inputs: ["A"] }]);
check("scale by 2 is ok", s2.r.status.kind === "ok", JSON.stringify(s2.r.status));
check("... and is 8 times the volume", near(s2.vol, box * 8, 1e-6), String(s2.vol));
check("... the faces keep the ids they had (the top is `A.end`)", s2.body?.faces.some((f) => f.id.step === "A" && f.id.role === "end") === true);
const sh = run([{ id: "k1", kind: "scale", params: { k: 0.5, pivot: [0, 0, 0] }, inputs: ["A"] }]);
check("scale by a half is an eighth of the volume", near(sh.vol, box / 8, 1e-6), String(sh.vol));
const bad = run([{ id: "k1", kind: "scale", params: { k: 0, pivot: [0, 0, 0] }, inputs: ["A"] }]);
check("scale by nothing is refused in words", bad.r.status.kind !== "ok", JSON.stringify(bad.r.status));

const lin = run([{ id: "r1", kind: "pattern", params: { kind: "linear", by: [50, 0, 0], count: 3 }, inputs: ["A"] }]);
check("a linear pattern of 3 is ok with 3 bodies", lin.r.status.kind === "ok" && lin.body.bodies.length === 3, JSON.stringify(lin.r.status));
check("... of three times the volume", near(lin.vol, box * 3, 1e-6), String(lin.vol));
const cir = run([{ id: "r1", kind: "pattern", params: { kind: "circular", axis: { point: [100, 15, 0], dir: [0, 0, 1] }, deg: 360, count: 4 }, inputs: ["A"] }]);
check("a circular pattern of 4 is ok with 4 bodies", cir.r.status.kind === "ok" && cir.body.bodies.length === 4, JSON.stringify(cir.r.status));
const mir = run([{ id: "m1", kind: "mirror", params: { plane: { point: [40, 0, 0], normal: [1, 0, 0] } }, inputs: ["A"] }]);
check("a mirror in the plane x = 40 is ok with 2 bodies", mir.r.status.kind === "ok" && mir.body.bodies.length === 2, JSON.stringify(mir.r.status));
check("... of twice the volume", near(mir.vol, box * 2, 1e-6), String(mir.vol));
const copy = run([{ id: "r1", kind: "pattern", params: { kind: "linear", by: [0, 40, 0], count: 2 }, inputs: ["A"] }]);
check("a copy (a linear pattern of 2) makes 2 bodies", copy.r.status.kind === "ok" && copy.body.bodies.length === 2, JSON.stringify(copy.r.status));
// a stretch of the recipe (`interaction/stretch.ts`): X by 2, Y by 1, Z by 0.5 gives an 80 x 30 x 10 box of 2400 x 1, the faces still named
import { stretchRecipe } from "../src/interaction/stretch.ts";
const st = stretchRecipe(base, [2, 1, 0.5], [0, 0, 0]);
check("a stretch of the box recipe is made", "steps" in st);
if ("steps" in st) {
  const e = new Engine(st.steps);
  e.build();
  const r = e.result("A");
  check("... the stretched box is ok", r.status.kind === "ok", JSON.stringify(r.status));
  check("... and is 80 x 30 x 10 (volume 24000)", near(K.volume((r.value as Body).solid), 80 * 30 * 10, 1e-6), "");
  check("... the top is still `A.end`", (r.value as Body).faces.some((f) => f.id.step === "A" && f.id.role === "end"));
}
// a loft of a square and a triangle (`engine/steps/loftmatch.ts`): refused without `split`, a body with it, the faces named from the first sketch's lines
const sq = [[0, 0], [10, 0], [10, 10], [0, 10]], tr = [[0, 0], [8, 0], [4, 6]];
const loftRecipe = (extra: Record<string, unknown>): Step[] => [
  { id: "p1", kind: "sketchPolygon", params: { points: sq }, inputs: [] },
  { id: "p2", kind: "sketchPolygon", params: { points: tr, offset: 12 }, inputs: [] },
  { id: "L", kind: "loft", params: { ...extra }, inputs: ["p1", "p2"] },
];
const runLoft = (extra: Record<string, unknown>) => {
  const e = new Engine(loftRecipe(extra));
  e.build();
  return e.result("L");
};
const noSplit = runLoft({});
check("a loft of a square and a triangle is refused without split, in words", noSplit.status.kind !== "ok", JSON.stringify(noSplit.status));
const withSplit = runLoft({ split: true });
check("... and is a body with split", withSplit.status.kind === "ok", JSON.stringify(withSplit.status));
if (withSplit.status.kind === "ok") {
  const b = withSplit.value as Body;
  check("... the volume is above the triangle's prism and below the square's", K.volume(b.solid) > 24 * 12 && K.volume(b.solid) < 100 * 12, String(K.volume(b.solid)));
  check("... a side of the first sketch is named from its line (`side` of `p1.line.0`)", b.faces.some((f) => f.id.step === "L" && f.id.role === "side"));
}
const turned = runLoft({ split: true, shift: [0, 1], rev: [false, true] });
check("a loft with the second sketch started on and reversed is a body too", turned.status.kind === "ok", JSON.stringify(turned.status));
// a sweep along a path of a line and an arc (`engine/steps/sweeppath.ts`): a 4 x 4 square carried up 20 and then round a quarter turn of radius 20, the shape stood on the path or carried from where it is drawn
const sweepRecipe = (place: string | null, curved: boolean): Step[] => [
  { id: "pr", kind: "sketchPolygon", params: { points: [[-2, -2], [2, -2], [2, 2], [-2, 2]], plane: "XY" }, inputs: [] },
  {
    id: "pa",
    kind: "sketchPolygon",
    params: curved
      ? { plane: "XZ", points: [[0, 0], [0, 20], [20, 40]], mids: [null, [20 - 20 * Math.cos(Math.PI / 4), 20 + 20 * Math.sin(Math.PI / 4)]], open: true }
      : { plane: "XZ", points: [[0, 0], [0, 20]], open: true },
    inputs: [],
  },
  { id: "P", kind: "sweep", params: place ? { place } : {}, inputs: ["pr", "pa"] },
];
const runSweep = (place: string | null, curved: boolean) => {
  const e = new Engine(sweepRecipe(place, curved));
  e.build();
  return e.result("P");
};
for (const place of ["path", "sketch", null]) {
  const sw = runSweep(place, false);
  check(`a square swept 20 along a straight path (place ${place ?? "missing"}) is ok`, sw.status.kind === "ok", JSON.stringify(sw.status));
  if (sw.status.kind === "ok") check("... and is 4 x 4 x 20 (volume 320)", near(K.volume((sw.value as Body).solid), 320, 1e-6), String(K.volume((sw.value as Body).solid)));
}
const bend = runSweep("path", true);
check("a square swept up 20 and round a quarter turn of radius 20 (a line and an arc) is ok", bend.status.kind === "ok", JSON.stringify(bend.status));
if (bend.status.kind === "ok") {
  const want = 16 * (20 + (Math.PI * 20) / 2);
  check(`... and has the volume of its area times the length of the path (${want.toFixed(1)})`, near(K.volume((bend.value as Body).solid), want, 2e-3), String(K.volume((bend.value as Body).solid)));
}
void mint;
if (failureCount()) process.exit(1);

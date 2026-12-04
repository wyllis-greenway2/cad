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
void mint;
if (failureCount()) process.exit(1);

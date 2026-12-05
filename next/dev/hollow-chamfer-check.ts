// A dev check (not a test, `in_1444`; written for the first slice of `dec_operation_packaging`, not yet run): the engine's two new pieces, a hollow with several faces left open
// (`shell` with `faces`, and `closed` with none) and a chamfer of two distances (`round` with `size2` and `swap`), on a 40 x 30 x 20 box.
//   node --experimental-strip-types dev/hollow-chamfer-check.ts
import { initKernel } from "../src/engine/kernel/kernel.ts";
import * as K from "../src/engine/kernel/kernel.ts";
import { Engine } from "../src/engine/engine.ts";
import type { Body } from "../src/engine/kernel/lineage.ts";
import { edgeRef, mint } from "../src/engine/kernel/id.ts";
import type { Step } from "../src/engine/steps/steps.ts";
import { check, failureCount, near } from "./lib.ts";

await initKernel();
const base: Step[] = [
  { id: "sk", kind: "sketchPolygon", params: { points: [[0, 0], [40, 0], [40, 30], [0, 30]] }, inputs: [] },
  { id: "A", kind: "extrude", params: { d: 20 }, inputs: ["sk"] },
];
const top = mint("A", "end"),
  wall = mint("A", "side", mint("sk", "line", 1)); // (the wall at x = 40)
const run = (extra: Step[]) => {
  const e = new Engine([...base, ...extra]);
  e.build();
  const
    last = extra.length ? extra[extra.length - 1]!.id : "A",
    r = e.result(last);
  return { r, body: r.value as Body, vol: K.volume((r.value as Body).solid) };
};
const box = run([]).vol;

const one = run([{ id: "S", kind: "shell", params: { faces: [top], t: 2 }, inputs: ["A"] }]);
check("a hollow with one face in the list is ok", one.r.status.kind === "ok", JSON.stringify(one.r.status));
check("... and leaves a wall of 2 under the open top (volume 7152)", near(one.vol, 40 * 30 * 20 - 36 * 26 * 18, 1e-3), String(one.vol));
const older = run([{ id: "S", kind: "shell", params: { face: top, t: 2 }, inputs: ["A"] }]);
check("the older form (`face`) still makes the same body", near(older.vol, one.vol, 1e-9));
const two = run([{ id: "S", kind: "shell", params: { faces: [top, wall], t: 2 }, inputs: ["A"] }]);
check("a hollow with two faces open is ok", two.r.status.kind === "ok", JSON.stringify(two.r.status));
check("... and is open at the top and the +x wall (volume 6216)", near(two.vol, 40 * 30 * 20 - 38 * 26 * 18, 1e-3), String(two.vol));
const none = run([{ id: "S", kind: "shell", params: { faces: [], t: 2 }, inputs: ["A"] }]);
check("a hollow with no face open is refused in words", none.r.status.kind !== "ok", JSON.stringify(none.r.status));

const closed = run([{ id: "S", kind: "shell", params: { faces: [], closed: true, in: top, t: 2 }, inputs: ["A"] }]);
check("a closed hollow (no face open) is ok", closed.r.status.kind === "ok", JSON.stringify(closed.r.status));
check("... and is the box less a sealed cavity of 36 x 26 x 16 (volume 9024)", near(closed.vol, 40 * 30 * 20 - 36 * 26 * 16, 1e-3), String(closed.vol));
check("... of one body with the outer faces still named (the top is `A.end`)", closed.body.faces.some((f) => f.id.step === "A" && f.id.role === "end") && closed.body.faces.some((f) => f.id.step === "S" && f.id.role === "inner"));
const both = run([{ id: "S", kind: "shell", params: { faces: [top], closed: true, in: top, t: 2 }, inputs: ["A"] }]);
check("a closed hollow with a face named open is refused", both.r.status.kind !== "ok");
const thick = run([{ id: "S", kind: "shell", params: { faces: [], closed: true, in: top, t: 15 }, inputs: ["A"] }]);
check("a wall too thick for a closed hollow is refused in words", thick.r.status.kind !== "ok", JSON.stringify(thick.r.status));

const edge = edgeRef(top, wall);
const topReach = (b: Body): number => {
  let x = -Infinity;
  for (const f of b.faces) {
    const k = K.facts(f.h);
    if (k.type === "PLANE" && k.ne[2] > 0.99 && near(k.ce[2], 20, 1e-3) || (k.type === "PLANE" && k.ne[2] > 0.99 && k.hi[2] > 19.99)) x = Math.max(x, k.hi[0]);
  }
  return x;
};
const cham = (extra: Record<string, unknown>) =>
  run([{ id: "C", kind: "round", params: { edges: [edge], mode: "chamfer", size: 3, ...extra }, inputs: ["A"] }]);
const a = cham({ size2: 1 }), b = cham({ size2: 1, swap: true }), sym = cham({});
check("a chamfer of 3 and 1 is ok", a.r.status.kind === "ok", JSON.stringify(a.r.status));
check("... and takes a triangle of 3 x 1 off the edge's length of 30 (volume 45)", near(box - a.vol, 45, 1e-3), String(box - a.vol));
check("the same with the faces swapped takes the same volume", near(box - b.vol, 45, 1e-3), String(box - b.vol));
check("... but the 3 is on the other face (the top ends at 37 or at 39, the other way round)", near(Math.abs(topReach(a.body) - topReach(b.body)), 2, 1e-3), `${topReach(a.body)} ${topReach(b.body)}`);
check("a chamfer of one distance still takes 4.5 x 30 = 135 off (3 x 3 / 2 x 30)", near(box - sym.vol, 135, 1e-3), String(box - sym.vol));
const bad = cham({ size2: 0 });
check("a second distance of nothing is refused", bad.r.status.kind !== "ok");
const round = run([{ id: "R", kind: "round", params: { edges: [edge], mode: "fillet", size: 3, size2: 1 }, inputs: ["A"] }]);
check("a second distance on a round is refused", round.r.status.kind !== "ok");
process.exit(failureCount() ? 1 : 0);

// What the failures of trial.ts leave behind: the faces after each move.
//   node --experimental-strip-types prototypes/clearance-offset/look.ts
import * as K from "../../next/src/engine/kernel/kernel.ts";
import { Engine } from "../../next/src/engine/engine.ts";
import { type Body, fromClaims } from "../../next/src/engine/kernel/lineage.ts";
import { mint, show } from "../../next/src/engine/kernel/id.ts";
import { kinds } from "../../next/src/engine/steps/steps.ts";
void Engine;
await K.initKernel();
type V = [number, number, number];
const poly = (pts: V[], mids: (V | null)[] = pts.map(() => null)) => K.profileFace({ kind: "poly", pts, mids });
const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) =>
  K.prism(poly([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]]), [0, 0, z1 - z0]).solid;
const named = (s: K.Solid): Body => fromClaims(s, s.faces().map((face, i) => ({ id: mint("t", "f", i), face })), "t");
const dump = (label: string, b: Body) => {
  console.log(`${label}: volume ${K.volume(b.solid).toFixed(3)}, ${b.faces.length} faces`);
  for (const f of b.faces) { const q = K.facts(f.h); console.log(`   ${show(f.id).padEnd(14)} ${q.type.padEnd(9)} area ${q.area.toFixed(2)}  z ${q.lo[2].toFixed(2)}..${q.hi[2].toFixed(2)}`); }
};
const move = (b: Body, i: number, dist: number, kind: "moveFace" | "offsetFace") =>
  kinds[kind]!.run([b], { step: { id: "c", kind, params: { face: b.faces[i]!.id, dist }, inputs: ["t"] }, temp: <T>(x: T) => x, age: () => 0 } as never) as Body;

const rod = named(K.prism(K.profileFace({ kind: "circle", c: [0, 0, 0], r: 5, normal: [0, 0, 1] }), [0, 0, 30]).solid);
dump("rod", rod);
const top = rod.faces.findIndex((f) => { const q = K.facts(f.h); return q.type === "PLANE" && q.ce[2] > 29; });
dump("rod, top +0.2", move(rod, top, 0.2, "moveFace"));
const wall = rod.faces.findIndex((f) => K.facts(f.h).type === "CYLINDRE");
dump("rod, wall +0.2", move(rod, wall, 0.2, "offsetFace"));

const corners = K.prism(poly([[-5, -9, 2], [5, -9, 2], [7, -7, 2], [7, 7, 2], [5, 9, 2], [-5, 9, 2], [-7, 7, 2], [-7, -7, 2]],
  [null, [6.414214, -8.414214, 2], null, [6.414214, 8.414214, 2], null, [-6.414214, 8.414214, 2], null, [-6.414214, -8.414214, 2]]), [0, 0, 9]).solid;
const pocket = named(K.cut(box(-20, -15, 0, 20, 15, 10), corners).solid);
const floor = pocket.faces.findIndex((f) => { const q = K.facts(f.h); return q.type === "PLANE" && Math.abs(q.ce[2] - 2) < 1e-6; });
dump("rounded pocket", pocket);
for (const d of [0.2, -0.2]) {
  try { dump(`rounded pocket, floor ${d}`, move(pocket, floor, d, "moveFace")); } catch (e) { console.log(`floor ${d}: ${(e as Error).message}`); }
}

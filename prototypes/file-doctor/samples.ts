// Coarse STLs cut by the app's own kernel, with the true volume of each: node samples.ts <folder>
import { mkdirSync, writeFileSync } from "node:fs";
import { loadOC } from "../../app/src/compiler/kernel/occt/oc.mjs";
import * as R from "../../app/node_modules/replicad/dist/replicad.js";
import { stlBytes } from "../../app/src/compiler/stl.ts";

await loadOC();
const out = process.argv[2] ?? "samples";
mkdirSync(out, { recursive: true });
const box = (x: number, y: number, z: number) => R.drawRectangle(x, y).sketchOnPlane("XY").extrude(z) as any;
const shapes: Record<string, any> = {
  cylinder: R.makeCylinder(10, 20),
  "plate-with-hole": box(40, 30, 6).cut(R.makeCylinder(8, 6)),
  cone: R.drawCircle(10).sketchOnPlane("XY").loftWith(R.drawCircle(4).sketchOnPlane("XY", 15) as any),
  sphere: R.makeSphere(10),
  slot: R.drawRoundedRectangle(40, 16, 7.999).sketchOnPlane("XY").extrude(5),
  "filleted-block": box(30, 30, 10).fillet(4),
  "filleted-post": R.makeCylinder(10, 15).fillet(3),
};
for (const [name, s] of Object.entries(shapes)) {
  const m = s.mesh({ tolerance: 1.5, angularTolerance: 0.6 });
  writeFileSync(`${out}/${name}.stl`, stlBytes(m.vertices, m.triangles, name));
  console.log(`${name}: true volume ${R.measureVolume(s).toFixed(2)}`);
}

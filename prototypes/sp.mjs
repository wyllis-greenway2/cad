import { loadOC } from "/home/user/cad/app/src/compiler/kernel/occt/oc.mjs";
import { sectionOf } from "/home/user/cad/app/src/compiler/kernel/occt/sections.mjs";
import { edgesOf } from "/home/user/cad/app/src/compiler/kernel/occt/topo.mjs";
import { draw } from "replicad";
await loadOC();
for (const [name, mk] of [["bezier", () => draw([0, 0]).hLine(20).smoothSplineTo([25, 10], { endTangent: [0, 1] }).lineTo([0, 10]).close()], ["through", () => draw([0, 0]).hLine(20).splineThrough([[24, 4], [22, 9], [26, 14]]).lineTo([0, 14]).close()]]) {
  const body = mk().sketchOnPlane("XY").extrude(10);
  console.log(name, "types", [...new Set(edgesOf(body).map((e) => e.geomType))].join(","));
  const s = sectionOf(body, { at: [0, 0, 5], n: [0, 0, 1] }, []);
  const f = s[0];
  console.log(" edges", f.edges.length, "curves", JSON.stringify((f.curves ?? []).map((c) => [c.curve.kind, c.curve.degree, c.curve.poles?.length, c.curve.knots?.length, c.path.length])), "tagged", f.edges.filter((e) => e.curve !== undefined).length);
}

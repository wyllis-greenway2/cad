// The seam that tells the two rims apart is directed by the tool. Same hole, drilled from the other side. node rail-reverse.mjs
import * as E from "./engine-fixed.mjs";
import { cyl, edgeInfo } from "../../harness.mjs";
import { clickEdge } from "./click-fixed.mjs";
const doc = (at, h) => [{ id: "s1", op: "extrude", plane: "YZ", sketch: [{ id: "c", c: [0, 0], r: 8 }], at: 0, h: 40 }, cyl("s2", [20, 0], 3, at, h, "cut")];
const ref = clickEdge(E.build(doc(-9, 18)), (i) => i.c[2] > 1 && Math.abs(i.c[0] - 20) < 0.1);
const r = E.resolveEdge(E.build(doc(9, -18)), ref);
console.log("picked the z>0 rim; after drilling from the other side:", r.status, r.hits.map((h) => edgeInfo(h.es).c).join(" ; "), "| rails", ref.rails.join(" "));

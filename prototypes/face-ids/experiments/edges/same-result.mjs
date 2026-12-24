// Two documents, one result: no rule reading the result and the kernel's record can tell them apart. node same-result.mjs
import * as E from "./engine-fixed.mjs";
import { box } from "../../harness.mjs";
const doc = (a, aw, b, bw) => [box("s1", 0, 0, 40, 20, 0, 10), box("s2", a, -1, a + aw, 5, 7, 4, "cut"), box("s3", b, -1, b + bw, 4, 8, 3, "cut")]; // the second notch is shallower: inside the first it leaves no face at all
const sig = (m) => Object.entries(m.bodies).flatMap(([, body]) => E.logicalEdges(body).map((le) => le.ids.map((x) => [...x].sort().join("+")).sort().join("|") + " ends=" + [...le.ends].sort().join(","))).sort().join("\n");
const faces = (m) => Object.values(m.bodies).flatMap((b) => b.rec.map((r) => [...r.ids].sort().join("+"))).sort().join("\n");
const X = E.build(doc(8, 24, 24, 5)); // first notch 8..32 swallows the second: the edge "from notch A to notch B" is gone
const Y = E.build(doc(8, 24, 50, 5)); // second notch moved off the box instead: that edge now runs on to the end face, 32..40
console.log("edges identical:", sig(X) === sig(Y), " faces identical:", faces(X) === faces(Y), " consumed identical:", [...X.consumed].sort().join() === [...Y.consumed].sort().join());

// Attacks on experiment 1. Expectations are written by hand as coordinates; the judge looks only at raw result curves
// (length, centre of mass via harness.edgeInfo), never at ids. node attack-lone.mjs
import * as E from "./engine-fixed.mjs";
import { box, cyl, edgeInfo, at } from "../../harness.mjs";
import { clickEdge } from "./click-fixed.mjs";
E.options.oriented = true;
const groove = (cx, W = 40) => [box("s1", 0, 0, W, 20, 0, 10), cyl("s2", [cx, 10], 4, -1, 22, "cut", "s1", "XZ")];
const notched = (a, aw, b, bw) => [box("s1", 0, 0, 40, 20, 0, 10), box("s2", a, -1, a + aw, 5, 7, 4, "cut"), box("s3", b, -1, b + bw, 5, 7, 4, "cut")];
const cases = [
  // [label, base doc, click, new doc, expected edges as x of centre ([] = gone)]
  ["lone lip: groove moved from the x=0 end to the x=W end (picked right lip leaves the box)", groove(2), at(6, 10, 10), groove(38), []],
  ["lone lip: groove moved from x=0 end inward (a second, new lip appears)", groove(2), at(6, 10, 10), groove(20), [24]],
  ["lone lip, other side: groove moved from x=W end to x=0 end", groove(38), at(34, 10, 10), groove(2), []],
  ["lone lip: box made wider so a groove at the end becomes a groove in the middle", groove(38), at(34, 10, 10), groove(38, 60), [34]],
  ["split ref, mirror of the reported case: second notch widened left over the first", notched(8, 4, 24, 5), at(18, 0, 10), notched(8, 4, 2, 27), []],
  ["split ref: the two notches swap order", notched(8, 4, 24, 5), at(18, 0, 10), notched(24, 4, 8, 5), null],
];
const show = (h) => { const i = edgeInfo(h.es); return `len=${i.len} at(${i.c})`; };
let n = { right: 0, "SILENT WRONG": 0, ambiguous: 0, "false gone": 0, unjudged: 0 };
for (const [label, base, click, next, want] of cases) {
  const ref = clickEdge(E.build(base), click);
  const m = E.build(next);
  const r = E.resolveEdge(m, ref);
  const hits = r.status === "one" || r.status === "many" ? r.hits : [];
  const k = want === null ? "unjudged"
    : hits.length ? (hits.length === want.length && hits.every((h) => want.some((x) => Math.abs(edgeInfo(h.es).c[0] - x) < 0.01)) ? "right" : "SILENT WRONG")
    : r.status === "gone" ? (want.length ? "false gone" : "right") : "ambiguous";
  n[k]++;
  console.log(`[${k}] ${label}\n    split=${ref.split} status=${r.status} got: ${hits.map(show).join(" ; ") || "-"} | expected x: ${want === null ? "?" : want.join(",") || "gone"}`);
  if (/lone/.test(label) && hits.length) {
    const fil = E.build([...next, { id: "f", op: "fillet", body: "s1", r: 1, edges: [{ key: "r0", ref }] }]);
    console.log(`    a fillet step holding this reference: errors=${JSON.stringify(fil.errors)}`);
  }
}
console.log(JSON.stringify(n));

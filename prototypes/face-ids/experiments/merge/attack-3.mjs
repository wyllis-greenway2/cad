// Attack 3: does "shadow" break builds that "union" completes? Random fused boxes, then a hollow (in or out), top open. node attack-3.mjs
import * as E from "./engine.mjs";
E.options.oriented = true;
let a = 7;
const rnd = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const int = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));
const rect = (p, x0, y0, x1, y1) => [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]].map(([a, b, c, d], i) => ({ id: p + i, a: [a, b], b: [c, d] }));
const box = (id, x0, y0, x1, y1, z, h, mode) => ({ id, op: "extrude", sketch: rect(id + "l", x0, y0, x1, y1), at: z, h, ...(mode ? { mode, body: "s1" } : {}) });
for (const t of [1, -1]) {
  const tally = { judged: 0, unionOk: 0, shadowFailsWhereUnionOk: 0 }; let ex;
  for (let n = 0; n < 200; n++) {
    // boxes in a row, each overlapping or touching the previous one, all from z=0, sizes big enough for a wall of 1
    const d = [box("s1", 0, 0, int(8, 14), int(8, 14), 0, 8)]; let x = d[0].sketch[1].a[0];
    for (let i = 2; i <= int(2, 3); i++) { const x0 = x - (rnd() < 0.5 ? 0 : int(1, 3)), w = int(8, 14), y0 = rnd() < 0.5 ? 0 : int(1, 3); d.push(box("s" + i, x0, y0, x0 + w, y0 + int(8, 14), 0, rnd() < 0.6 ? 8 : int(10, 12), "fuse")); x = x0 + w; }
    E.options.rule = "union";
    const m = E.build(d); if (Object.keys(m.errors).length) continue;
    const bottom = E.allGroups(m).find((g) => g.g.ids.has("s1/start"));
    const doc = [...d, { id: "h", op: "shell", t, open: [E.pickFace(m, bottom.bid, bottom.g.faces[0])] }];
    const u = E.build(doc); tally.judged++; if (Object.keys(u.errors).length) continue; tally.unionOk++;
    E.options.rule = "shadow"; const s = E.build(doc);
    if (Object.keys(s.errors).length) { tally.shadowFailsWhereUnionOk++; ex ??= { err: s.errors, boxes: d.map((q) => [q.sketch[0].a, q.sketch[1].b, q.h]) }; }
  }
  console.log("hollow t=" + t, JSON.stringify(tally), ex ? "first: " + JSON.stringify(ex) : "");
}

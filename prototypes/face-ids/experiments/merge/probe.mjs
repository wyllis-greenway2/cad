// Known holes and cost. node probe.mjs
import * as E from "./engine.mjs";
import { judge } from "./oracle.mjs";
E.options.oriented = true;
const rect = (p, x0, y0, x1, y1) => [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]].map(([a, b, c, d], i) => ({ id: p + i, a: [a, b], b: [c, d] }));
const box = (id, x0, y0, x1, y1, z, h, mode) => ({ id, op: "extrude", sketch: rect(id + "l", x0, y0, x1, y1), at: z, h, ...(mode ? { mode, body: "s1" } : {}) });
const join = { id: "j", op: "combine", kind: "fuse", body: "s1", tools: ["s2"] };

console.log("--- hole: curved INNER wall of a hollow. Picked while the two radii differ, radius edited level, upper part cut");
{
  E.options.rule = "shadow";
  const cyl = (id, r, z, h, mode) => ({ id, op: "extrude", sketch: [{ id: id + "c", c: [0, 0], r }], at: z, h, ...(mode ? { mode, body: "s1" } : {}) });
  const open = (r) => { const m = E.build([cyl("s1", 5, 0, 10), cyl("s2", r, 10, 10, "fuse")]); const g = E.allGroups(m).find((x) => x.g.ids.has("s2/end")); return E.pickFace(m, g.bid, g.g.faces[0]); };
  const doc = (r, extra = []) => [cyl("s1", 5, 0, 10), cyl("s2", r, 10, 10, "fuse"), { id: "h", op: "shell", t: 1, open: [open(r)] }, ...extra];
  const pts = [30, 140, 220, 310].map((d) => [4 * Math.cos((d * Math.PI) / 180), 4 * Math.sin((d * Math.PI) / 180), 15]);
  const pickPts = pts.map((p) => [p[0] * 1.25, p[1] * 1.25, p[2]]); // inner radius is 5 while the boss radius is 6
  const r = (() => {
    const before = E.build(doc(6)); if (Object.keys(before.errors).length) return { v: "BUILD-ERR", why: JSON.stringify(before.errors) };
    const g = E.allGroups(before).find((x) => [...x.g.ids].join() === "h/in(s2/side(s2c))");
    if (!g) return { v: "no such face", why: E.allGroups(before).map((x) => [...x.g.ids].join("+")).join(" ") };
    const ref = E.pickFace(before, g.bid, g.g.faces[0]);
    const after = E.build(doc(5, [box("s3", -9, -9, 9, 9, 10, 12, "cut")]));
    const res = E.resolveFace(after, ref);
    return { errors: after.errors, ref: ref.ids, status: res.status, hit: res.hits.map((h) => [...h.g.ids].join("+")), expected: "gone" };
  })();
  console.log(JSON.stringify(r));
}
console.log("--- flat INNER face of a hollow (the pieces are offset): ceiling under B picked while B stands higher, B edited level, B end cut");
for (const rule of ["union", "shadow"]) {
  E.options.rule = rule;
  const base = (h) => [box("s1", 0, 0, 20, 10, 0, 10), box("s2", 20, 0, 40, 10, 0, h, "fuse")];
  const open = (h) => { const m = E.build(base(h)); const g = E.allGroups(m).find((x) => x.g.ids.has("s1/start")); return E.pickFace(m, g.bid, g.g.faces[0]); };
  const doc = (h, extra = []) => [...base(h), { id: "h", op: "shell", t: 2, open: [open(h)] }, ...extra];
  const before = E.build(doc(14));
  const g = E.allGroups(before).find((x) => [...x.g.ids].join() === "h/in(s2/end)");
  if (!g) { console.log(rule, "no such face", E.allGroups(before).map((x) => [...x.g.ids].join("+")).join(" "), before.errors); continue; }
  const ref = E.pickFace(before, g.bid, g.g.faces[0]);
  for (const [n, extra, want] of [["B end cut away", [box("s3", 19, -1, 41, 11, -1, 20, "cut")], "gone"], ["nothing cut", [], "one"]]) {
    const after = E.build(doc(10, extra)), r = E.resolveFace(after, ref);
    console.log(rule, n, "status", r.status, "expected", want, JSON.stringify(after.errors));
  }
}
console.log("--- cost: a row of N flush boxes fused one by one, then 5 pockets; best of 3, ms");
for (const n of [10, 30]) {
  const doc = [box("s1", 0, 0, 10, 10, 0, 10)];
  for (let i = 1; i < n; i++) doc.push(box("a" + i, 10 * i, 0, 10 * i + 10, 10, 0, 10, "fuse"));
  for (let i = 0; i < 5; i++) doc.push(box("c" + i, 10 * i + 2, 2, 10 * i + 8, 8, 5, 10, "cut"));
  for (const rule of ["union", "shadow", "nomerge"]) {
    E.options.rule = rule;
    let best = Infinity, m, c;
    for (let t = 0; t < 3; t++) { E.shadowStats.commons = 0; E.shadowStats.ms = 0; const t0 = performance.now(); m = E.build(doc); E.allGroups(m); const d = performance.now() - t0; if (d < best) { best = d; c = { ...E.shadowStats }; } }
    console.log(`n=${n} ${rule.padEnd(8)} ${best.toFixed(0)} ms, kernel faces ${m.bodies.s1.faces.length}, display faces ${E.allGroups(m).length}, commons ${c.commons} (${c.ms.toFixed(0)} ms), errors ${Object.keys(m.errors).length}`);
  }
}
console.log("--- kernel operations on never-merged shapes (body = two flush boxes)");
for (const rule of ["shadow", "nomerge"]) {
  E.options.rule = rule;
  const AB = [box("s1", 0, 0, 20, 10, 0, 10), box("s2", 20, 0, 40, 10, 0, 10, "fuse")];
  const m = E.build(AB);
  const edges = E.logicalEdges(m.bodies.s1).filter((e) => { const n = e.ids.map((s) => [...s].join("+")); return n.some((x) => x.includes("/end")) && n.some((x) => x.includes("side(s1l0)") || x.includes("side(s2l0)")); });
  const top = E.allGroups(m).find((x) => x.g.ids.has("s1/end"));
  console.log(rule, "front top edges a person can pick:", edges.length);
  const steps = { fillet: () => ({ id: "f", op: "fillet", body: "s1", r: 2, edges: [{ key: "r0", ref: E.pickEdge(m, "s1", edges[0]) }] }), "hollow (top open)": () => ({ id: "h", op: "shell", t: 2, open: [E.pickFace(m, top.bid, top.g.faces[0])] }), "push/pull top": () => ({ id: "p", op: "pushpull", ref: E.pickFace(m, top.bid, top.g.faces[0]), vec: [0, 0, 3], mode: "fuse" }) };
  for (const [n, f] of Object.entries(steps)) { const r = E.build([...AB, f()]); const oc = E.oc; const b = r.bodies.s1; const valid = new oc.BRepCheck_Analyzer(b.shape, true, false).IsValid(); console.log(`  ${n}: ${Object.keys(r.errors).length ? "FAILS " + Object.values(r.errors)[0] : "ok, valid=" + valid + ", faces " + b.faces.length}`); }
}

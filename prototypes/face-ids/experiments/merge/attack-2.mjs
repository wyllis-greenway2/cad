// Attack 2: (e) a pushed wall strip picked alone; (f) merged-then-unmerged with the pick made AFTER the merge;
// (g) curved merged faces built with arcs, rotated, downward. node attack-2.mjs
import * as E from "./engine.mjs";
import { judge } from "./oracle.mjs";
E.options.oriented = true;
const rect = (p, x0, y0, x1, y1) => [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]].map(([a, b, c, d], i) => ({ id: p + i, a: [a, b], b: [c, d] }));
const box = (id, x0, y0, x1, y1, z, h, mode) => ({ id, op: "extrude", sketch: rect(id + "l", x0, y0, x1, y1), at: z, h, ...(mode ? { mode, body: "s1" } : {}) });
const holds = (g, p) => g.g.faces.some((i) => { const v = new E.oc.BRepBuilderAPI_MakeVertex(new E.oc.gp_Pnt(...p)), d = new E.oc.BRepExtrema_DistShapeShape(); d.LoadS1(v.Vertex()); d.LoadS2(g.body.faces[i]); d.Perform(); return d.Value() < 1e-6; });
const at = (m, p) => E.allGroups(m).filter((g) => holds(g, p));
const show = (tag, before, pickPt, after, matPts, expected) => {
  const b = E.build(before), h = at(b, pickPt);
  if (h.length !== 1 || Object.keys(b.errors).length) return console.log(tag, "BUILD-ERR", h.length, JSON.stringify(b.errors));
  const ref = E.pickFace(b, h[0].bid, h[0].g.faces[0]), a = E.build(after), r = E.resolveFace(a, ref);
  const holders = matPts.map((p) => at(a, p).map((g) => [...g.g.ids].sort().join("+")));
  const covered = r.status === "one" ? matPts.filter((p) => r.hits.some((x) => holds(x, p))).length : null;
  console.log(tag, JSON.stringify({ errors: a.errors, ref: ref.ids, status: r.status, auto: r.auto, hit: r.hits.map((x) => [...x.g.ids].sort().join("+")), pickedMaterialSamples: matPts.length, coveredByAnswer: covered, facesHoldingMaterial: new Set(holders.flat()).size, expected }));
};
const pullFront = (base, y) => { const m = E.build(base), hit = at(m, [30, y, 5]); return { id: "p", op: "pushpull", ref: E.pickFace(m, hit[0].bid, hit[0].g.faces[0]), vec: [0, -4, 0], mode: "fuse" }; };
for (const rule of ["union", "shadow"]) {
  E.options.rule = rule; console.log("== rule", rule);
  const base = (yA, hA) => [box("s1", 0, yA, 20, 10, 0, hA), box("s2", 20, 0, 40, 10, 0, 10, "fuse")];
  const groove = box("g", -1, -1, 41, 0, 9, 3, "cut");
  const pull = pullFront(base(2, 8), 0);
  const before = [...base(2, 8), pull, groove];
  const cutB = box("c", 20, -9, 41, 11, -1, 13, "cut");
  show("e1 pick B's pulled strip, upstream A flush, all of B cut", before, [30, -2, 10], [...base(0, 10), pull, groove, cutB], [], "gone");
  show("e2 control without the cut                            ", before, [30, -2, 10], [...base(0, 10), pull, groove], [[30, -2, 10]], "resolve");
  // f: pick the MERGED top after the merge; upstream level edit unmerges it: material now on two faces
  const ab = (hB, y1B = 10) => [box("s1", 0, 0, 20, 10, 0, 10), box("s2", 20, 0, 40, y1B, 0, hB, "fuse")];
  const pts = [[5, 5], [15, 5], [25, 5], [35, 5]];
  for (const [n, hB, yB] of [["f1 B raised", 12, 10], ["f2 B lowered", 8, 10], ["f3 B raised, B deeper", 12, 16], ["f4 B lowered, B deeper", 8, 16]])
    show(n.padEnd(54), ab(10, yB), [5, 5, 10], ab(hB, yB), pts.map(([x, y]) => [x, y, x < 20 ? 10 : hB]), "ambiguous (two faces)");
  for (const [n, hB] of [["f5 pick merged, slot at seam unmerges (cut)", 0]])
    show(n.padEnd(54), ab(10), [5, 5, 10], [...ab(10), box("k", 18, -1, 20, 11, 8, 3, "cut")], [[5, 5, 10], [30, 5, 10]], "ambiguous");
  // g: curved merged face from arcs: two stacked D-shaped prisms
  const D = (p) => [{ id: p + "a", a: [0, -5], m: [5, 0], b: [0, 5] }, { id: p + "l", a: [0, 5], b: [0, -5] }];
  const d = (id, z, h, mode) => ({ id, op: "extrude", sketch: D(id), at: z, h, ...(mode ? { mode, body: "s1" } : {}) });
  const cyl = [30, -30, 60].map((g) => [5 * Math.cos((g * Math.PI) / 180), 5 * Math.sin((g * Math.PI) / 180)]);
  const up = cyl.map(([x, y]) => [x, y, 15]), low = cyl.map(([x, y]) => [x, y, 5]);
  const AB = [d("s1", 0, 10), d("s2", 10, 10, "fuse")];
  show("g1 arc wall: pick upper (pre-merge), upper cut         ", [d("s2", 10, 10)].map((s) => ({ ...s, id: "s2" })), up[0], [...AB, box("c", -9, -9, 9, 9, 10, 12, "cut")], [], "gone");
  show("g2 arc wall: pick upper (pre-merge), lower cut         ", [d("s2", 10, 10)], up[0], [...AB, box("c", -9, -9, 9, 9, -1, 11, "cut")], up, "resolve");
  const rot = { id: "r", op: "rotate", body: "s1", angle: 37, axis: [1, 2, 3], centre: [1, 1, 1] };
  const spin = (p) => { const t = new E.oc.gp_Trsf(); t.SetRotation(new E.oc.gp_Ax1(new E.oc.gp_Pnt(1, 1, 1), new E.oc.gp_Dir(1, 2, 3)), (37 * Math.PI) / 180); const q = new E.oc.gp_Pnt(...p); q.Transform(t); return [q.X(), q.Y(), q.Z()]; };
  const plate = [box("s1", 0, 0, 20, 10, 0, 10), box("s2", 20, 0, 40, 10, 0, 10, "fuse")];
  const cB = box("c", 20, -1, 41, 11, -1, 13, "cut");
  show("g3 cut B before an oblique rotate, pick B pre-merge    ", [box("s2", 20, 0, 40, 10, 0, 10)], [30, 5, 10], [...plate, cB, rot], [], "gone");
  show("g4 merge, oblique rotate, pick made on merged, no cut  ", [...plate, rot], spin([30, 5, 10]), [...plate, rot], [spin([30, 5, 10]), spin([5, 5, 10])], "resolve");
}

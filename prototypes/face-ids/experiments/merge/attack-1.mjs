// Attack 1: ids that come from NEIGHBOURS (push/pull walls) or footprints, not from material. node attack-1.mjs
import * as E from "./engine.mjs";
import { judge } from "./oracle.mjs";
E.options.oriented = true;
const rect = (p, x0, y0, x1, y1) => [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]].map(([a, b, c, d], i) => ({ id: p + i, a: [a, b], b: [c, d] }));
const box = (id, x0, y0, x1, y1, z, h, mode) => ({ id, op: "extrude", sketch: rect(id + "l", x0, y0, x1, y1), at: z, h, ...(mode ? { mode, body: "s1" } : {}) });
const join = { id: "j", op: "combine", kind: "fuse", body: "s1", tools: ["s2"] };
const all = (m) => E.allGroups(m).map((x) => [...x.g.ids].sort().join("+"));
const holds = (g, p) => g.g.faces.some((i) => { const v = new E.oc.BRepBuilderAPI_MakeVertex(new E.oc.gp_Pnt(...p)), d = new E.oc.BRepExtrema_DistShapeShape(); d.LoadS1(v.Vertex()); d.LoadS2(g.body.faces[i]); d.Perform(); return d.Value() < 1e-6; });
const at = (m, p) => E.allGroups(m).filter((g) => holds(g, p));
const pullFront = (base, y) => { const m = E.build(base); const hit = at(m, [30, y, 5]); return { id: "p", op: "pushpull", ref: E.pickFace(m, hit[0].bid, hit[0].g.faces[0]), vec: [0, -4, 0], mode: "fuse" }; };
const show = (tag, before, pickPt, after, deadPts, expect) => {
  const b = E.build(before), h = at(b, pickPt);
  if (h.length !== 1 || Object.keys(b.errors).length) return console.log(tag, "BUILD-ERR", h.length, JSON.stringify(b.errors));
  const ref = E.pickFace(b, h[0].bid, h[0].g.faces[0]), a = E.build(after), r = E.resolveFace(a, ref);
  const still = deadPts.filter((p) => at(a, p).length).length;
  console.log(tag, JSON.stringify({ errors: a.errors, ref: ref.ids, split: ref.split, status: r.status, auto: r.auto, hit: r.hits.map((x) => [...x.g.ids].sort().join("+")), pickedSamplesStillOnSurface: still, expected: expect }));
};
for (const rule of ["union", "shadow"]) {
  E.options.rule = rule;
  console.log("== rule", rule);
  // At the pick A is recessed (y=2) and lower (h=8), so B's top is its own face; B's front is pulled, B top picked.
  // Upstream edit: A becomes flush and level, so tops and pulled strips merge. Later all of B is cut away.
  const base = (yA, hA) => [box("s1", 0, yA, 20, 10, 0, hA), box("s2", 20, 0, 40, 10, 0, 10, "fuse")];
  const before = [...base(2, 8), pullFront(base(2, 8), 0)];
  const cutB = box("c", 20, -9, 41, 11, -1, 13, "cut");
  const dead = [[30, 5, 10], [30, -2, 10], [25, -3, 10], [35, 8, 10], [35, 2, 10]];
  show("1a pick B top, upstream flush, then all of B cut ", before, [30, 5, 10], [...base(0, 10), pullFront(base(2, 8), 0), cutB], dead, "gone");
  show("1b control: no cut                               ", before, [30, 5, 10], [...base(0, 10), pullFront(base(2, 8), 0)], [], "one (the merged top)");
}
console.log("== outward hollow: the outer skin is wider than the footprints the pieces were taken from");
for (const rule of ["union", "shadow"]) {
  E.options.rule = rule;
  const AB = [box("s1", 0, 0, 20, 10, 0, 10), box("s2", 20, 0, 40, 10, 0, 10, "fuse")];
  const m = E.build(AB), g = at(m, [30, 5, 10])[0];
  const open = [E.pickFace(m, g.bid, at(m, [30, 0, 5])[0].g.faces[0])];
  const hol = [...AB, { id: "h", op: "shell", t: -2, open }];
  for (const x of [39, 40, 41]) {
    const a = E.build([...hol, box("c", -9, -9, x, 19, -9, 30, "cut")]);
    console.log(rule, "keep x >", x, JSON.stringify(a.errors), "faces", Object.values(a.bodies)[0]?.faces.length);
  }
}
console.log("== outward hollow alone (no cut)");
for (const rule of ["union", "shadow"]) {
  E.options.rule = rule;
  const AB = [box("s1", 0, 0, 20, 10, 0, 10), box("s2", 20, 0, 40, 10, 0, 10, "fuse")];
  const m = E.build(AB), g = at(m, [30, 0, 5])[0];
  const a = E.build([...AB, { id: "h", op: "shell", t: -2, open: [E.pickFace(m, g.bid, g.g.faces[0])] }]);
  console.log(rule, "t=-2", JSON.stringify(a.errors), "faces", a.bodies.s1.faces.length);
}

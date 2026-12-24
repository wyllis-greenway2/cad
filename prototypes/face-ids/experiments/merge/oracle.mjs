// The judge. Exact voxel model of the documents (integer boxes), computed from the JSON alone, plus a kernel
// point-to-face distance to see which result face holds a sample point. The naming code uses neither.
import * as E from "./engine.mjs";
const { oc } = E;

// ---- voxel truth: a face cell is "axis,sign,plane,u,v"
export function stepBoxes(boxes, s) {
  if (s.o) return [...boxes, s.o]; // shell / pushpull / cylinder: the equivalent box is written on the step
  if (s.op === "extrude") { const xs = s.sketch.flatMap((e) => [e.a[0], e.b[0]]), ys = s.sketch.flatMap((e) => [e.a[1], e.b[1]]); return [...boxes, { b: [Math.min(...xs), Math.min(...ys), s.at, Math.max(...xs), Math.max(...ys), s.at + s.h], add: s.mode !== "cut" }]; }
  if (s.op === "translate") return boxes.map((x) => ({ ...x, b: x.b.map((v, i) => v + s.d[i % 3]) }));
  if (s.op === "mirror") return boxes.map((x) => { const k = s.n.findIndex((v) => v), b = [...x.b], at = s.at?.[k] ?? 0; b[k] = 2 * at - x.b[k + 3]; b[k + 3] = 2 * at - x.b[k]; return { ...x, b }; });
  if (s.op === "linear") { const src = boxes[s.srcBox ?? 0]; const c = []; for (let i = 1; i < s.n; i++) c.push({ add: true, b: src.b.map((v, j) => v + i * s.d[j % 3]) }); return [...boxes, ...c]; }
  return boxes; // combine, fillet: no change to the cells judged
}
export function boundary(boxes) {
  const solid = new Set();
  for (const { b, add } of boxes) for (let x = b[0]; x < b[3]; x++) for (let y = b[1]; y < b[4]; y++) for (let z = b[2]; z < b[5]; z++) add ? solid.add(`${x},${y},${z}`) : solid.delete(`${x},${y},${z}`);
  const out = new Set();
  for (const k of solid) {
    const v = k.split(",").map(Number);
    for (let ax = 0; ax < 3; ax++) for (const sg of [-1, 1]) {
      const n = [...v]; n[ax] += sg;
      if (!solid.has(n.join())) { const [u, w] = v.filter((_, i) => i !== ax); out.add([ax, sg, v[ax] + (sg > 0 ? 1 : 0), u, w].join()); }
    }
  }
  return out;
}
export const moveCell = (s, c) => {
  let [ax, sg, p, u, w] = c.split(",").map(Number);
  const other = [0, 1, 2].filter((i) => i !== ax);
  if (s.op === "translate") return [ax, sg, p + s.d[ax], u + s.d[other[0]], w + s.d[other[1]]].join();
  if (s.op === "mirror") { const k = s.n.findIndex((v) => v), at = s.at?.[k] ?? 0; if (k === ax) { p = 2 * at - p; sg = -sg; } else if (k === other[0]) u = 2 * at - u - 1; else w = 2 * at - w - 1; return [ax, sg, p, u, w].join(); }
  if (s.moveCells) return s.moveCells(c);
  return c;
};
export const centre = (c) => { const [ax, , p, u, w] = c.split(",").map(Number); const q = [u + 0.5, w + 0.5]; q.splice(ax, 0, p); return q; };

// ---- which faces hold a point
const onFace = (pt, f) => {
  const mk = new oc.BRepBuilderAPI_MakeVertex(new oc.gp_Pnt(...pt)), d = new oc.BRepExtrema_DistShapeShape();
  d.LoadS1(mk.Vertex()); d.LoadS2(f); d.Perform();
  const r = d.IsDone() && d.Value() < 1e-6; d.delete(); mk.delete(); return r;
};
export const groupsHolding = (model, pt) => E.allGroups(model).filter((x) => x.g.faces.some((i) => onFace(pt, x.body.faces[i])));
export const groupHolds = (hit, pt) => hit.g.faces.some((i) => onFace(pt, hit.body.faces[i]));

/**
 * pick at (pickDoc, cell or point), resolve after doc. Stages from `from` on are replayed on the picked samples.
 * c = {doc, k (steps present at the pick) | pickDoc, at: cell, map?: cells at the pick -> cells in `doc` after `from` steps, from?, points?, alive?}
 */
export function judge(c) {
  const pickDoc = c.pickDoc ?? c.doc.slice(0, c.k);
  const before = E.build(pickDoc);
  if (Object.keys(before.errors).length) return { v: "BUILD-ERR", why: JSON.stringify(before.errors) };
  const atPt = c.points ? c.points[0] : centre(c.at);
  const hit = groupsHolding(before, atPt);
  if (hit.length !== 1) return { v: "BUILD-ERR", why: `click hit ${hit.length}` };
  const ref = JSON.parse(JSON.stringify(E.pickFace(before, hit[0].bid, hit[0].g.faces[0])));

  const final = E.build(c.doc);
  if (Object.keys(final.errors).length) return { v: "BUILD-ERR", why: JSON.stringify(final.errors) };
  let alive;
  if (c.points) alive = c.points.filter(c.alive);
  else {
    let boxes = pickDoc.reduce(stepBoxes, []);
    let cells = [...boundary(boxes)].filter((x) => groupHolds(hit[0], centre(x)));
    let from = c.from ?? c.k;
    if (c.map) cells = c.map(cells);
    boxes = c.doc.slice(0, from).reduce(stepBoxes, []);
    let now = boundary(boxes); cells = cells.filter((x) => now.has(x));
    for (const s of c.doc.slice(from)) { boxes = stepBoxes(boxes, s); now = boundary(boxes); cells = cells.map((x) => moveCell(s, x)).filter((x) => now.has(x)); }
    alive = cells.map(centre);
  }
  const r = E.resolveFace(final, ref);
  // which logical faces of the result hold surviving material
  const holders = new Set();
  const all = E.allGroups(final);
  for (const pt of alive) { const i = all.findIndex((g) => groupHolds(g, pt)); if (i < 0) return { v: "ORACLE-ERR", why: "a surviving sample is on no face " + pt }; holders.add(i); }
  const covered = r.status === "one" || r.status === "many" ? alive.filter((p) => r.hits.some((h) => groupHolds(h, p))).length : 0;
  const why = `status=${r.status}${r.note ? " (" + r.note + ")" : ""} ids=${ref.ids.join("+")} alive=${alive.length} covered=${covered} in ${holders.size} face(s)`;
  let v;
  if (!alive.length) v = r.status === "gone" ? "ok-gone" : r.status === "one" ? "SILENT-WRONG" : "gone-said-ambiguous";
  else if (r.status === "gone") v = "FALSE-GONE";
  else if (r.status === "one") v = !covered ? "SILENT-WRONG" : covered < alive.length ? "SILENT-PARTIAL" : "ok-resolved";
  else v = holders.size > 1 ? "ok-split-ambiguous" : "FALSE-ambiguous";
  return { v, why };
}

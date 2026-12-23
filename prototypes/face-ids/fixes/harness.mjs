// The test side. THIS file may look at geometry: to stand in for the person's click, and as the oracle that says whether
// a resolved reference landed on the right face. None of it is used by the engine to identify anything.
import * as E from "./engine.mjs";
const { oc, subs, topo, logicalEdges } = E;

export function faceInfo(f) {
  const g = new oc.GProp_GProps(); oc.BRepGProp.SurfaceProperties(f, g, false, false);
  const c = g.CentreOfMass();
  return { a: g.Mass(), c: [c.X(), c.Y(), c.Z()] };
}
export function groupInfo(body, g) {
  let a = 0; const c = [0, 0, 0];
  for (const i of g.faces) { const x = faceInfo(body.faces[i]); a += x.a; for (let k = 0; k < 3; k++) c[k] += x.c[k] * x.a; }
  return { a: +a.toFixed(2), c: c.map((v) => +(v / a).toFixed(2)) };
}
export function edgeInfo(es) {
  let len = 0; const c = [0, 0, 0];
  for (const e of es) { const g = new oc.GProp_GProps(); oc.BRepGProp.LinearProperties(e, g, false, false); const p = g.CentreOfMass(); len += g.Mass(); c[0] += p.X() * g.Mass(); c[1] += p.Y() * g.Mass(); c[2] += p.Z() * g.Mass(); }
  return { len: +len.toFixed(2), c: c.map((v) => +(v / len).toFixed(2)) };
}
export const volume = (body) => { const g = new oc.GProp_GProps(); oc.BRepGProp.VolumeProperties(body.shape, g, false, false, false); return +g.Mass().toFixed(3); };
export const fmt = (ids) => "{" + [...ids].sort().join(" + ") + "}";
export const showGroup = (body, g) => { const i = groupInfo(body, g); return `${fmt(g.ids)} area=${i.a} at(${i.c})`; };
export const showEdge = (model, h) => { const i = edgeInfo(h.es); return `${fmt(h.ids[0])}|${fmt(h.ids[1])} len=${i.len} at(${i.c}) ends=${fmt(h.ends)}`; };

/** the click: the one face whose centre/area satisfy pred. Returns the stored reference (plain JSON, round-tripped). */
export function click(model, pred, bid) {
  const hits = E.allGroups(model).filter((x) => (!bid || x.bid === bid) && pred(groupInfo(x.body, x.g), x.g));
  if (!hits.length || (hits.length > 1 && !process.env.NOGLUE)) throw new Error("click hit " + hits.length + " faces");
  const ref = E.pickFace(model, hits[0].bid, hits[0].g.faces[0]);
  return JSON.parse(JSON.stringify(ref));
}
export function clickEdge(model, pred, bid) {
  const hits = [];
  for (const [b, body] of Object.entries(model.bodies)) if (!bid || b === bid) for (const le of logicalEdges(body)) if (pred(edgeInfo(le.es), le)) hits.push({ b, le });
  if (hits.length !== 1) throw new Error("click hit " + hits.length + " edges: " + hits.map((h) => JSON.stringify(edgeInfo(h.le.es))).join(" "));
  return JSON.parse(JSON.stringify(E.pickEdge(model, hits[0].b, hits[0].le)));
}
export const near = (p, q, tol = 0.01) => p.every((v, i) => q[i] === null || Math.abs(v - q[i]) <= tol);
export const at = (...q) => (i) => near(i.c, q);

// ---- verdicts
export const tally = [];
let current = "";
export function section(name) { current = name; console.log("\n=== " + name); }
/** verdict: PASS | FAIL | AMBIGUOUS (no scheme can know) | NOTE */
export function verdict(label, v, detail = "") {
  tally.push({ section: current, label, v });
  console.log(`  [${v}] ${label}${detail ? "\n        " + detail : ""}`);
}
export function describe(model, r) {
  if (!r.hits.length) return `${r.status}${r.note ? " (" + r.note + ")" : ""}`;
  return `${r.status}${r.auto ? " (chosen by neighbours)" : ""}: ` + r.hits.map((h) => (h.es ? showEdge(model, h) : showGroup(h.body, h.g))).join("  ;  ");
}
/** expect the ref to land on exactly one face satisfying oracle; otherwise say what it did */
export function expectFace(label, model, ref, oracle) {
  const r = E.resolveFace(model, ref);
  const ok = r.status === "one" && oracle(groupInfo(r.hits[0].body, r.hits[0].g), r.hits[0]);
  verdict(label, ok ? "PASS" : "FAIL", describe(model, r));
  return r;
}
export function expectStatus(label, model, ref, status, v = "PASS", resolver = E.resolveFace) {
  const r = resolver(model, ref);
  verdict(label, r.status === status ? v : "FAIL", describe(model, r));
  return r;
}
export function expectEdge(label, model, ref, oracle) {
  const r = E.resolveEdge(model, ref);
  const ok = r.status === "one" && oracle(edgeInfo(r.hits[0].es), r.hits[0]);
  verdict(label, ok ? "PASS" : "FAIL", describe(model, r));
  return r;
}
export function buildOk(doc) {
  const m = E.build(doc);
  if (Object.keys(m.errors).length) console.log("  build errors:", JSON.stringify(m.errors));
  return m;
}

// ---- document shorthands
export const rect = (p, x0, y0, x1, y1) => [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]].map(([a, b, c, d], i) => ({ id: p + i, a: [a, b], b: [c, d] }));
export const poly = (p, pts) => pts.map((q, i) => ({ id: p + i, a: q, b: pts[(i + 1) % pts.length] }));
export const circ = (id, c, r) => [{ id, c, r }];
/** a box as an extrude of a rectangle: l0 = y-min wall, l1 = x-max, l2 = y-max, l3 = x-min */
export const box = (id, x0, y0, x1, y1, z, h, mode, body = "s1", p = id + "l") => ({ id, op: "extrude", sketch: rect(p, x0, y0, x1, y1), at: z, h, ...(mode ? { mode, body } : {}) });
export const cyl = (id, c, r, z, h, mode, body = "s1", plane = "XY") => ({ id, op: "extrude", plane, sketch: circ(id + "c", c, r), at: z, h, ...(mode ? { mode, body } : {}) });

// Experiment 1: do edge ids made from kernel-carried face ids survive edits? node run.mjs [oriented|plain] [sweeps] [seed]
import * as E from "./engine-fixed.mjs";
import { box, cyl, at } from "../../harness.mjs";
import { clickEdge } from "./click-fixed.mjs";
import { truth, warpAxes, centroid, length } from "./oracle.mjs";
const mode = process.argv[2] ?? "oriented", N = +(process.argv[3] ?? 25), SEED = +(process.argv[4] ?? 1);
E.options.oriented = mode === "oriented";
let seed = SEED;
const rnd = (a, b) => { seed = (seed * 48271) % 2147483647; return +(a + ((b - a) * seed) / 2147483647).toFixed(2); };

// ------------------------------------------------ models: p -> {doc, axes: breakpoints per axis}
const A = {}; // fillet refs picked once on the base model, reused unchanged in every rebuild
const slotted = {
  name: "box+slot+hole+fillet",
  p: { W: 40, D: 30, H: 10, sx: 10, sw: 6, sd: 4, hx: 28, hy: 15, hr: 4, rf: 3 },
  pre: (p) => [box("s1", 0, 0, p.W, p.D, 0, p.H), box("s2", p.sx, -1, p.sx + p.sw, p.D + 1, p.H - p.sd, p.sd + 1, "cut"), cyl("s3", [p.hx, p.hy], p.hr, -1, p.H + 2, "cut")],
  doc(p) { A.f ??= [{ key: "r0", ref: clickEdge(E.build(this.pre(this.p)), at(0, 0, this.p.H / 2)) }]; return [...this.pre(p), { id: "s4", op: "fillet", body: "s1", r: p.rf, edges: A.f }]; },
  axes: (p) => [[0, p.rf, p.sx, p.sx + p.sw, p.hx - p.hr, p.hx, p.hx + p.hr, p.W], [0, p.rf, p.hy - p.hr, p.hy, p.hy + p.hr, p.D], [0, p.H - p.sd, p.H]],
  random: () => ({ W: rnd(36, 60), D: rnd(22, 45), H: rnd(7, 16), sx: rnd(5, 14), sw: rnd(2, 6), sd: rnd(1.5, 5), hx: rnd(27, 30), hy: rnd(10, 16), hr: rnd(1.5, 5), rf: rnd(0.5, 4) }),
  edits: (p) => [
    { label: "hole removed", drop: "s3" }, { label: "slot removed", drop: "s2" }, { label: "fillet removed", drop: "s4" },
    { label: "slot made blind (stops mid-way)", set: { s2: box("s2", p.sx, -1, p.sx + p.sw, 18, p.H - p.sd, p.sd + 1, "cut") } },
    { label: "slot moved to the x=0 end (one wall vanishes)", q: { sx: -1 }, map: slotToEnd },
    { label: "slot moved past the hole", q: { sx: 34, sw: 3 }, map: slotTo([0, 34, 37, 40]) }, 
    { label: "slot widened into the hole", q: { sw: 16 }, map: slotTo([0, 10, 26, 40]) },
    { label: "hole grown to cross the slot", q: { hr: 13 }, map: holeGrown },
    { label: "second slot added", add: box("s9", 34, -1, 36, p.D + 1, p.H - 3, 4, "cut") },
    { label: "slot crossing the first added", add: box("s9", -1, 4, p.W + 1, 7, p.H - 2, 3, "cut") },
  ],
};
const notch = (id, x, w, p) => box(id, x, -1, x + w, p.nd, p.H - p.nh, p.nh + 1, "cut");
const notched = {
  name: "notched edge (two faces share 3 edges)",
  p: { W: 40, D: 20, H: 10, a: 8, aw: 4, b: 24, bw: 5, nd: 5, nh: 3 },
  doc: (p) => [box("s1", 0, 0, p.W, p.D, 0, p.H), notch("s2", p.a, p.aw, p), notch("s3", p.b, p.bw, p)],
  axes: (p) => [[0, p.a, p.a + p.aw, p.b, p.b + p.bw, p.W], [0, p.nd, p.D], [0, p.H - p.nh, p.H]],
  random: () => ({ W: rnd(36, 60), D: rnd(12, 30), H: rnd(7, 16), a: rnd(3, 10), aw: rnd(1, 8), b: rnd(20, 26), bw: rnd(1, 8), nd: rnd(2, 8), nh: rnd(1, 5) }),
  edits: (p) => [
    { label: "first notch removed", drop: "s2" }, { label: "second notch removed", drop: "s3" },
    { label: "third notch between", add: notch("s9", 17, 3, p) }, { label: "third notch before", add: notch("s9", 2, 2, p) }, { label: "third notch after", add: notch("s9", 34, 2, p) },
    { label: "third notch splits first notch's floor region (deeper, overlapping)", add: box("s9", p.a + 1, -1, p.a + 2, p.nd + 3, 2, 20, "cut") },
    { label: "notches touch (first widened to second)", q: { aw: 16 }, map: notchTouch },
    { label: "first notch widened over second", q: { aw: 24 }, map: notchOver },
    { label: "first notch runs off x=0", q: { a: -1 }, map: notchOff },
    { label: "rotated 37", post: { id: "t", op: "rotate", body: "s1", angle: 37 }, map: ([x, y, z]) => { const c = Math.cos(37 * Math.PI / 180), s = Math.sin(37 * Math.PI / 180); return [x * c - y * s, x * s + y * c, z]; } },
    { label: "mirrored in place x", post: { id: "t", op: "mirror", body: "s1", n: [1, 0, 0] }, map: ([x, y, z]) => [-x, y, z] },
  ],
};
const groove = {
  name: "half-round groove (cylinder cutting a plane)",
  p: { W: 40, D: 20, H: 10, cx: 20, r: 4 },
  doc: (p) => [box("s1", 0, 0, p.W, p.D, 0, p.H), cyl("s2", [p.cx, p.H], p.r, -1, p.D + 2, "cut", "s1", "XZ")],
  axes: (p) => [[0, p.cx - p.r, p.cx, p.cx + p.r, p.W], [0, p.D], [0, p.H - p.r, p.H]],
  random: () => { const r = rnd(1, 6); return { W: rnd(30, 60), D: rnd(10, 40), H: rnd(8, 18), cx: rnd(8, 22), r }; },
  edits: (p) => [
    { label: "groove removed", drop: "s2" },
    { label: "groove stops short (blind)", set: { s2: cyl("s2", [p.cx, p.H], p.r, -1, 13, "cut", "s1", "XZ") } },
    { label: "second groove", add: cyl("s9", [33, p.H], 2, -1, p.D + 2, "cut", "s1", "XZ") },
    { label: "cross groove", add: cyl("s9", [10, p.H], 2, -1, p.W + 2, "cut", "s1", "YZ") },
    { label: "slot across the groove", add: box("s9", -1, 8, p.W + 1, 11, p.H - 2, 3, "cut") },
    { label: "groove breaks out of x=0", q: { cx: 2 }, map: grooveOut },
    { label: "rotated 90", post: { id: "t", op: "rotate", body: "s1", angle: 90 }, map: ([x, y, z]) => [-y, x, z] },
    { label: "mirrored in place x", post: { id: "t", op: "mirror", body: "s1", n: [1, 0, 0] }, map: ([x, y, z]) => [-x, y, z] },
  ],
};
const ringDoc = (p) => [box("s1", -p.W, -p.W, p.W, p.W, 0, p.H), { id: "s2", op: "extrude", at: p.H - p.d, h: p.d + 1, mode: "cut", body: "s1", sketch: [{ id: "out", c: [0, 0], r: p.R }], holes: [[{ id: "in", c: [0, 0], r: p.ri }]] }];
const ring = {
  name: "ring groove",
  p: { W: 20, H: 10, d: 3, R: 12, ri: 6 },
  doc: ringDoc,
  axes: (p) => [[-p.W, -p.R, -p.ri, 0, p.ri, p.R, p.W], [-p.W, -p.R, -p.ri, 0, p.ri, p.R, p.W], [0, p.H - p.d, p.H]],
  // circles only stay circles when R and ri scale alike, so the ratio is fixed
  random: () => { const R = rnd(6, 16); return { W: rnd(18, 30), H: rnd(6, 15), d: rnd(1, 4), R, ri: R / 2 }; },
  edits: (p) => [
    { label: "ring removed", drop: "s2" },
    { label: "hole through island", add: cyl("s9", [0, 0], 3, -1, p.H + 2, "cut") },
    { label: "slot across the ring", add: box("s9", -p.W - 1, -2, p.W + 1, 2, p.H - 2, 3, "cut") },
    { label: "notch in the ring one side", add: box("s9", 8, -2, p.W + 1, 2, p.H - 2, 3, "cut") },
  ],
};
const bar = {
  name: "cross-drilled round bar (two identical rims)",
  p: { L: 40, R: 8, x: 20, r: 3 },
  doc: (p) => [{ id: "s1", op: "extrude", plane: "YZ", sketch: [{ id: "c", c: [0, 0], r: p.R }], at: 0, h: p.L }, cyl("s2", [p.x, 0], p.r, -p.R - 1, 2 * p.R + 2, "cut")],
  // uniform scale only: the space curve is not an affine image under other changes
  axes: (p) => { const k = p.R / 8; return [[0, p.x - p.r, p.x, p.x + p.r, p.L], [-p.R, -p.r, 0, p.r, p.R], [-p.R, 0, p.R]]; },
  random: () => ({ L: rnd(30, 60), R: 8, x: rnd(10, 22), r: 3 }),
  edits: () => [{ label: "rotated 180 about x", post: { id: "t", op: "rotate", body: "s1", angle: 180, axis: [1, 0, 0] }, map: ([x, y, z]) => [x, -y, -z] }],
};

// ------------------------------------------------ maps for edits that change topology (base sizes written out)
const GONE = -100, eq = (a, b) => Math.abs(a - b) < 0.002, lin = (x, a, b) => warpAxes([a, [0, 1], [0, 1]], [b, [0, 1], [0, 1]])([x, 0, 0])[0];
const onHole = (x, y) => Math.abs(Math.hypot(x - 28, y - 15) - 4) < 0.01;
const slotTo = (to) => ([x, y, z]) => (onHole(x, y) || x <= 3.002 ? [x, y, z] : [lin(x, [0, 3, 10, 16, 40], [0, 3, ...to.slice(1)]), y, z]); // the fillet (x <= 3) stays
const slotToEnd = ([x, y, z]) => { // slot now -1..5: its x=10 wall is gone, and so is everything above the floor at x<=10
  if (onHole(x, y) || z < 5.998) return [x, y, z];
  if (x <= 10.002) return [GONE, y, z];
  return [lin(x, [10, 16, 40], [0, 5, 40]), y, z];
};
const holeGrown = ([x, y, z]) => (onHole(x, y) ? [28 + ((x - 28) * 13) / 4, 15 + ((y - 15) * 13) / 4, z] : [x, y, z]);
const notchTouch = ([x, y, z]) => { // first notch 8..24 touches the second 24..29
  if (y > 5.002 || z < 6.998) return [x, y, z];
  if ((z > 7.002 && x > 11.998 && x < 24.002) || (eq(z, 7) && (eq(x, 12) || eq(x, 24)))) return [GONE, y, z];
  return [x <= 12.002 ? lin(x, [0, 8, 12], [0, 8, 24]) : x, y, z];
};
const notchOver = ([x, y, z]) => { // first notch 8..32 swallows the second (24..29), whose floor and back wall merge into it
  if (y > 5.002 || z < 6.998) return [x, y, z];
  if (eq(x, 24) || eq(x, 29)) return [GONE, y, z]; // the second notch's two walls
  if (x > 24 && x < 29 && (eq(y, 5) || eq(z, 7))) return [x, y, z];
  if (x <= 12.002) return [lin(x, [0, 8, 12], [0, 8, 32]), y, z];
  if (x < 29) return [GONE, y, z];
  return [lin(x, [29, 40], [32, 40]), y, z];
};
const notchOff = ([x, y, z]) => { // first notch -1..3: its left wall is gone
  if (y > 5.002 || z < 6.998) return [x, y, z];
  if (x <= 8.002) return [GONE, y, z];
  return [lin(x, [8, 12, 24, 40], [0, 3, 24, 40]), y, z];
};
const grooveOut = ([x, y, z]) => { // groove centre 20 -> 2, r 4: one lip leaves the box
  if (Math.abs(Math.hypot(x - 20, z - 10) - 4) < 0.01) return [x - 18, y, z];
  if (z < 9.998) return [x, y, z];
  return x <= 16.002 ? [GONE, y, z] : [lin(x, [24, 40], [6, 40]), y, z];
};

// ------------------------------------------------ run
const logical = (m) => Object.entries(m.bodies).flatMap(([bid, body]) => E.logicalEdges(body).map((le) => ({ bid, body, ...le })));
const total = {};
const bump = (k, m, n = 1) => { total[m] ??= {}; total[m][k] = (total[m][k] ?? 0) + n; };
const fails = [];
const desc = (es) => `len=${length(es).toFixed(2)} at(${centroid(es).map((v) => v.toFixed(2))})`;
for (const M of [slotted, notched, groove, ring, bar]) {
  const base = E.build(M.doc(M.p));
  if (Object.keys(base.errors).length) throw new Error(M.name + " " + JSON.stringify(base.errors));
  const old = logical(base);
  const refs = old.map((c) => JSON.parse(JSON.stringify(E.pickEdge(base, c.bid, c))));
  console.log(`\n=== ${M.name}: ${old.length} edges on the base model`);
  const variants = [{ label: "no edit", q: {} }];
  for (let i = 0; i < N; i++) variants.push({ label: "sizes/positions #" + i, q: M.random(), sweep: true });
  variants.push(...M.edits(M.p));
  for (const v of variants) {
    const q = { ...M.p, ...(v.q ?? {}) };
    const kind = v.sweep || v.label === "no edit" ? "A sizes/positions" : "B structural edits";
    let doc = M.doc(q);
    if (v.drop) doc = doc.filter((s) => s.id !== v.drop);
    if (v.set) doc = doc.map((s) => v.set[s.id] ?? s);
    if (v.add) { const i = doc.findIndex((s) => s.op === "fillet"); doc = i < 0 ? [...doc, v.add] : [...doc.slice(0, i), v.add, ...doc.slice(i)]; }
    if (v.post) doc = [...doc, v.post];
    const m = E.build(doc);
    const errs = Object.entries(m.errors);
    if (errs.length) { console.log(`  ${v.label}: BUILD STOPPED ${JSON.stringify(m.errors)}`); bump("variants where a step stopped (not judged)", kind); if (errs.length) continue; }
    const now = logical(m);
    let map = v.map ?? (v.drop || v.set || v.add ? (p) => p : warpAxes(M.axes(M.p), M.axes(q)));
    const T = truth(old.map((c) => c.es), now.map((c) => c.es), map);
    const row = {};
    refs.forEach((ref, i) => {
      const r = E.resolveEdge(m, ref);
      const hits = r.status === "one" || r.status === "many" ? r.hits.map((h) => now.findIndex((c) => c.bid === h.bid && c.es[0].IsSame(h.es[0]))) : [];
      const t = T[i];
      let k;
      if (t.same !== null) k = hits.length === 1 && hits[0] === t.same ? "right" : hits.length ? "SILENT WRONG" : r.status === "gone" ? "false gone" : "ambiguous (edge exists)";
      else if (!t.over.length) k = hits.length ? "SILENT WRONG" : r.status === "gone" ? "right: gone" : "ambiguous (edge removed)";
      else k = !hits.length ? (r.status === "gone" ? "edge cut/extended: gone" : "edge cut/extended: ambiguous")
        : hits.some((h) => !t.over.includes(h)) ? "SILENT WRONG" : hits.length === t.over.length ? "edge cut/extended: all its pieces" : "edge cut/extended: only some of its pieces, silently";
      bump(k, kind); row[k] = (row[k] ?? 0) + 1;
      if (!/^right|all its pieces/.test(k)) fails.push({ model: M.name, v: v.label, q: v.sweep ? v.q : undefined, k, edge: `${ref.a}|${ref.b} ends=${ref.ends} split=${ref.split}`, was: desc(old[i].es), status: r.status, got: hits.map((h) => desc(now[h].es)).join(" ; "), truth: t.same !== null ? desc(now[t.same].es) : t.over.map((h) => desc(now[h].es)).join(" ; ") || "removed" });
    });
    if (!v.sweep || Object.keys(row).some((k) => !/^right/.test(k))) console.log(`  ${v.label}: ${Object.entries(row).map(([k, n]) => n + " " + k).join(", ")}`);
  }
}
console.log(`\n=== TOTAL (${mode}, ${N} sweeps per model, seed ${SEED})`);
console.log(JSON.stringify(total, null, 2));
console.log("\n=== cases not right (grouped)");
const g = new Map();
for (const f of fails) { const key = `${f.model} | ${/^sizes/.test(f.v) ? "sweep" : f.v} | ${f.k}`; (g.get(key) ?? g.set(key, []).get(key)).push(f); }
for (const [k, l] of g) { console.log(`${l.length} x ${k}`); for (const f of l.slice(0, /SILENT|sweep|no edit/.test(k) ? 3 : 1)) console.log("     " + JSON.stringify({ q: f.q, edge: f.edge, was: f.was, status: f.status, got: f.got, truth: f.truth })); }

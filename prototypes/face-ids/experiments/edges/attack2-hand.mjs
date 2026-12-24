// Attacks on the fix. Expectations are hand-written coordinates; the judge reads only result vertices/curves (no ids, faces,
// names or logicalEdges). node attack2-hand.mjs [fixed|base]
const which = process.argv[2] ?? "fixed";
const E = await import(which === "fixed" ? "./engine-fixed.mjs" : "../../engine.mjs");
import { box, cyl } from "../../harness.mjs";
E.options.oriented = true;
const { oc } = E;
export const ends = (e) => { const c = new oc.BRepAdaptor_Curve(e); return [c.FirstParameter(), c.LastParameter(), (c.FirstParameter() + c.LastParameter()) / 2].map((t) => { const p = c.Value(t); return [p.X(), p.Y(), p.Z()].map((v) => +v.toFixed(2) + 0); }); };
/** a hit set as sorted text: each kernel edge as its two end points and middle, orientation removed */
const seg = (e) => { const [a, b, m] = ends(e); return [[a, b].map(String).sort().join(" ~ "), "mid " + m].join(" "); };
const pickAt = (doc, mid) => {
  const model = E.build(doc), hits = [];
  for (const [bid, body] of Object.entries(model.bodies)) for (const le of E.logicalEdges(body)) if (le.es.some((e) => String(ends(e)[2]) === String(mid))) hits.push([bid, le]);
  if (hits.length !== 1) throw new Error("click " + mid + " hit " + hits.length);
  return JSON.parse(JSON.stringify(E.pickEdge(model, hits[0][0], hits[0][1])));
};
const xs = (es) => es.map((e) => { const [a, b] = ends(e); return [Math.min(a[0], b[0]), Math.max(a[0], b[0])]; }).sort((p, q) => p[0] - q[0]);
const n = {};
/** want: list of [lo,hi] in x for straight edges along x, or list of mid points for rims; [] = gone */
function run(label, base, mid, next, want, mode = "x") {
  const ref = pickAt(base, mid);
  const m = E.build(next(ref));
  const r = E.resolveEdge(m, ref);
  const hits = r.status === "one" || r.status === "many" ? r.hits.flatMap((h) => h.es) : [];
  const got = mode === "x" ? JSON.stringify(xs(hits)) : JSON.stringify(hits.map((e) => ends(e)[2].join()).sort());
  const exp = mode === "x" ? JSON.stringify(want) : JSON.stringify([...want].sort());
  let k;
  if (hits.length) {
    if (got === exp) k = "right";
    else if (want.length && mode === "x" && xs(hits).every((h) => want.some((w) => String(w) === String(h)))) k = "SILENT PARTIAL";
    else k = "SILENT WRONG";
  } else k = r.status === "gone" ? (want.length ? "false gone" : "right") : "ambiguous";
  if (Object.keys(m.errors).length) k = "(build stopped) " + k;
  n[k] = (n[k] ?? 0) + 1;
  console.log(`[${k}] ${label}\n    status=${r.status}${r.why ? " (" + r.why + ")" : ""} got ${got} want ${exp}${Object.keys(m.errors).length ? " " + JSON.stringify(m.errors) : ""}`);
}
const B = () => box("s1", 0, 0, 40, 20, 0, 10);
const notch = (id, x, w) => box(id, x, -1, x + w, 5, 7, 4, "cut");
const two = (aw = 4) => [B(), notch("s2", 8, aw), notch("s3", 24, 5)];
const cornerRef = () => pickAt(two(), [40, 0, 5]); // vertical front edge at x=40
const MID = [18, 0, 10];

// A. the lost end is made by a later step, while an existing feature already swallowed the edge
run("widen notch A over B (picked edge gone), and chamfer the far corner", two(), MID,
  () => [...two(24), { id: "c1", op: "chamfer", body: "s1", r: 2, edges: [{ key: "k", ref: cornerRef() }] }], []);
run("widen notch A over B (picked edge gone), and add an end notch", two(), MID, () => [...two(24), notch("s9", 34, 8)], []);
run("control: widen notch A over B only", two(), MID, () => two(24), []);

// B. released end + a new cut right through the body (both faces of the edge are severed)
const slab = (x) => box("s9", x, -1, x + 2, 21, -1, 12, "cut");
run("remove notch B and saw the part in two at x=30..32", two(), MID, () => [B(), notch("s2", 8, 4), slab(30)], [[12, 30], [32, 40]]);
run("control: saw only (notch B kept)", two(), MID, () => [...two(), slab(18)], [[12, 18], [20, 24]]);
run("remove the pattern copy bounding the edge and saw in two", [B(), notch("s2", 4, 4), { id: "s9", op: "linear", source: "s2", n: 3, d: [12, 0, 0], body: "s1", mode: "cut" }], [24, 0, 10],
  () => [B(), notch("s2", 4, 4), { id: "s9", op: "linear", source: "s2", n: 2, d: [12, 0, 0], body: "s1", mode: "cut" }, box("sa", 30, -1, 32, 21, -1, 12, "cut")], [[20, 30], [32, 40]]);

// C. a mirror step inserted earlier in the history (the box is symmetric, so the solid is identical)
const mirror = { id: "t", op: "mirror", body: "s1", n: [1, 0, 0], at: [20, 0, 0] };
const groove = [B(), cyl("s2", [20, 10], 4, -1, 22, "cut", "s1", "XZ")];
for (const x of [16, 24]) run(`mirror inserted before the groove, picked lip x=${x}`, groove, [x, 10, 10], () => [groove[0], mirror, groove[1]], [`${x},10,10`], "mid");
run("mirror inserted before the notches, picked middle top edge", two(), MID, () => [B(), mirror, ...two().slice(1)], [[12, 24]]);

// D. both ends changed by features added next to the picked edge (edge only shortened)
const plain = [B()], v = (x) => pickAt(plain, [x, 0, 5]);
for (const op of ["chamfer", "fillet"]) run(`${op} both front corners after picking the top front edge`, plain, [20, 0, 10],
  () => [B(), { id: "c1", op, body: "s1", r: 2, edges: [{ key: "a", ref: v(0) }, { key: "b", ref: v(40) }] }], [[2, 38]]);
run("notch each end after picking the top front edge", plain, [20, 0, 10], () => [B(), notch("s8", -2, 5), notch("s9", 37, 5)], [[3, 37]]);

// E. a second loop appears on a face pair that had one (drill without a seam rail: a loft)
const rod = { id: "s1", op: "extrude", plane: "YZ", sketch: [{ id: "c", c: [0, 0], r: 8 }], at: 0, h: 40 };
const drill = (lo, hi) => ({ id: "s2", op: "loft", mode: "cut", body: "s1", sections: [lo, hi].map((at) => ({ at, sketch: [{ id: "c", c: [20, 0], r: 3 }] })) });
const rimMids = (doc) => E.logicalEdges(E.build(doc).bodies.s1).filter((l) => l.es.some((e) => Math.abs(ends(e)[2][0] - 20) < 3.1)).flatMap((l) => l.es.map((e) => ends(e)[2]));
const top = rimMids([rod, drill(2, 12)]).filter((p) => p[2] > 4);
if (top.length) run("blind loft-drilled hole made through", [rod, drill(2, 12)], top[0], () => [rod, drill(-12, 12)], rimMids([rod, drill(-12, 12)]).filter((p) => p[2] > 0).map((p) => p.join()), "mid");
console.log(which, JSON.stringify(n));

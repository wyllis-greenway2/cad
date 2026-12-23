import * as H from "./harness.mjs";
import * as E from "./engine.mjs";
const { oc, subs, topo, logicalEdges } = E;
const { box, cyl, buildOk } = H;
E.options.oriented = true;
const S = oc.TopAbs_ShapeEnum;
const xyz = (p) => [p.X(), p.Y(), p.Z()].map((v) => Math.round(v * 1e3) / 1e3 + 0);
const meets = (a, b) => a.some((x) => b.has(x));
// ---- corners: the faces that meet at a vertex, plus their order round it
const vxyz = (v) => xyz(oc.BRep_Tool.Pnt(v));
function vertices(body) { const seen = new E.ShapeMap(), out = []; for (const f of body.faces) for (const v of subs(f, "VERTEX")) if (!seen.get(v)) { seen.set(v, 1); out.push(v); } return out; }
const groupsAt = (body, v) => [...new Set([...topo(body).vertFaces.get(v)].map((i) => topo(body).groupOf[i]))];
function uses(face) { // edges of a face as the boundary runs: from, to
  const ex = new oc.TopExp_Explorer(face, S.TopAbs_EDGE, S.TopAbs_SHAPE), out = [];
  for (; ex.More(); ex.Next()) { const e = ex.Current(), ev = new oc.TopExp_Explorer(e, S.TopAbs_VERTEX, S.TopAbs_SHAPE); let from, to;
    for (; ev.More(); ev.Next()) { const v = ev.Current(); if (v.Orientation() === oc.TopAbs_Orientation.TopAbs_FORWARD) from = oc.TopoDS.Vertex(v); else to = oc.TopoDS.Vertex(v); }
    out.push({ e: oc.TopoDS.Edge(e), from, to }); }
  return out;
}
function order(body, v) { // cyclic order of the face groups round v, from orientation only
  const t = topo(body), next = new Map();
  for (const i of t.vertFaces.get(v)) for (const u of uses(body.faces[i])) if (u.from?.IsSame(v)) for (const j of t.edgeFaces.get(u.e)) if (t.groupOf[j] !== t.groupOf[i]) next.set(t.groupOf[i], t.groupOf[j]);
  const start = [...next.keys()]; if (!start.length) return null;
  const w = [start[0]]; while (next.has(w.at(-1)) && !w.includes(next.get(w.at(-1)))) w.push(next.get(w.at(-1)));
  return w;
}
const fits = (body, v, faces) => { // one-to-one: each saved face set matches its own group at v
  const g = groupsAt(body, v).map((k) => topo(body).groups[k].ids);
  if (g.length !== faces.length) return null;
  const used = [];
  const go = (i) => i === faces.length || g.some((ids, k) => !used.includes(k) && meets(faces[i], ids) && (used.push(k), go(i + 1) || (used.pop(), false)));
  return go(0) ? used.map((k) => groupsAt(body, v)[k]) : null;
};
const sameCycle = (a, b) => a.length === b.length && a.some((_, s) => a.every((x, i) => x === b[(i + s) % b.length]));
const cycleOf = (body, v, hit) => { const o = order(body, v); return o ? o.map((k) => hit.indexOf(k)) : null; };
function pickCorner(m, bid, v) {
  const body = m.bodies[bid], gs = groupsAt(body, v);
  const faces = gs.map((k) => E.roots(m.born, topo(body).groups[k].ids));
  return { faces, cycle: cycleOf(body, v, gs), atPick: gs.map((k) => [...topo(body).groups[k].ids].sort()) };
}
function resolveCorner(m, ref) {
  let c = [];
  for (const [bid, body] of Object.entries(m.bodies)) for (const v of vertices(body)) { const hit = fits(body, v, ref.faces); if (hit) c.push({ bid, body, v, hit }); }
  let how = "faces";
  if (c.length > 1) { const x = c.filter((h) => { const o = cycleOf(h.body, h.v, h.hit); return o && ref.cycle && sameCycle(o, ref.cycle); }); if (x.length) { c = x; how = "faces+order"; } }
  const gained = c.length === 1 ? c[0].hit.flatMap((k, i) => [...topo(c[0].body).groups[k].ids].filter((x) => !ref.atPick[i].includes(x) && !x.startsWith(ref.atPick[i][0] + "@"))) : [];
  return { status: c.length === 1 ? "one" : c.length ? "many" : "gone", hits: c, how, gained };
}
// ---- what an anchor needs, derived AFTER identification
function support(e) { // the infinite line or full circle an edge lies on, from three points of the curve
  const c = new oc.BRepAdaptor_Curve(e), f = c.FirstParameter(), l = c.LastParameter();
  const [a, m, b] = [f, f + (l - f) * 0.31, f + (l - f) * 0.62].map((t) => { const q = c.Value(t); return [q.X(), q.Y(), q.Z()]; });
  const sub = (p, q) => p.map((x, i) => x - q[i]), dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2], cr = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  const r = (v) => v.map((x) => +x.toFixed(2) + 0);
  const u = sub(m, a), v = sub(b, a), n = cr(u, v), nn = dot(n, n);
  if (nn < 1e-8 * dot(u, u) * dot(v, v)) { let d = v.map((x) => x / Math.hypot(...v)); if (d.find((x) => Math.abs(x) > 1e-6) < 0) d = d.map((x) => -x); return JSON.stringify(["line", r(d), r(a.map((x, i) => x - dot(a, d) * d[i]))]); }
  const t1 = cr(n, u), t2 = cr(v, n), o = a.map((x, i) => x + (dot(v, v) * t1[i] + dot(u, u) * t2[i]) / (2 * nn));
  return JSON.stringify(["circle", r(o), +Math.hypot(...sub(a, o)).toFixed(2)]);
}
function resolveAnchorEdge(m, ref) {
  const r = E.resolveEdge(m, ref);
  if (!r.hits.length) return "gone";
  const sup = [...new Set(r.hits.flatMap((h) => h.es.map(support)))];
  return (r.status === "one" ? "one " : r.status + (sup.length === 1 ? ", all on one carrier: usable " : " ")) + sup.join(" ; ");
}
// ---- the app's scheme today: names are the coordinates
const ek = (es) => { const e = es[0], vs = subs(e, "VERTEX").map((v) => vxyz(v).join()).sort(); const c = new oc.BRepAdaptor_Curve(e), p = xyz(c.Value((c.FirstParameter() + c.LastParameter()) / 2)).join(); return "e@" + vs.join("~") + "~" + p; };
const coordEdges = (m) => new Set(Object.values(m.bodies).flatMap((b) => logicalEdges(b).map((l) => ek(l.es))));
const coordCorners = (m) => new Set(Object.values(m.bodies).flatMap((b) => vertices(b).map((v) => "v@" + vxyz(v).join())));

// ---- model
const base = (o = {}) => [
  box("s1", 0, 0, o.w ?? 40, o.d ?? 30, 0, o.h ?? 10),
  cyl("h", [10, 12], 4, -1, 40, "cut"),
  box("b", 25, 10, 35, 20, o.h ?? 10, 5, "fuse"),
];
const m0 = buildOk(base());
const edgeOf = (m, ...want) => { const body = m.bodies.s1, t = topo(body); const l = logicalEdges(body).filter((e) => { const [a, b] = e.ids.map((s) => [...s].join()); return (a === want[0] && b === want[1]) || (a === want[1] && b === want[0]); }); if (!l.length) throw new Error("no edge " + want); return l[0]; };
const vAt = (m, p) => vertices(m.bodies.s1).find((v) => vxyz(v).join() === p.join());
const front = "s1/side(s1l0)", top = "s1/end", right = "s1/side(s1l1)", rim = "h/side(hc)", bossTop = "b/end", bossFront = "b/side(bl0)";
const picks = {
  "edge front/top": edgeOf(m0, front, top),
  "edge boss front/top": edgeOf(m0, bossFront, bossTop),
  "hole rim (for centre)": edgeOf(m0, rim, top),
};
const eref = Object.fromEntries(Object.entries(picks).map(([k, l]) => [k, JSON.parse(JSON.stringify(E.pickEdge(m0, "s1", l)))]));
const cref = { "corner front/right/top": pickCorner(m0, "s1", vAt(m0, [40, 0, 10])) };
const coordE = Object.fromEntries(Object.entries(picks).map(([k, l]) => [k, ek(l.es)])), coordC = "v@40,0,10";

const variants = {
  "move body": [...base(), { id: "t", op: "translate", body: "s1", d: [13, -7, 4] }],
  "resize block": base({ w: 55, d: 36, h: 14 }),
  "rotate 37 deg": [...base(), { id: "r", op: "rotate", body: "s1", angle: 37, centre: [0, 0, 0], axis: [0, 0, 1] }],
  "rotate about X 90": [...base(), { id: "r", op: "rotate", body: "s1", angle: 90, centre: [0, 0, 0], axis: [1, 0, 0] }],
  "unrelated pocket": [...base(), box("p", 3, 22, 9, 28, 6, 8, "cut")],
  "all of the above": [...base({ w: 55, h: 14 }), box("p", 3, 22, 9, 28, 6, 12, "cut"), { id: "r", op: "rotate", body: "s1", angle: 90, centre: [0, 0, 0], axis: [1, 0, 0] }, { id: "t", op: "translate", body: "s1", d: [1, 2, 3] }],
  "notch splits front/top edge": [...base(), cyl("n", [20, 0], 5, -1, 40, "cut")],
  "front/right/top corner cut off": [...base(), box("k", 36, -1, 41, 4, 6, 9, "cut")],
};
for (const [name, doc] of Object.entries(variants)) {
  const m = buildOk(doc); console.log("\n=== " + name);
  for (const k in eref) console.log(`  ${k}: ids -> ${resolveAnchorEdge(m, eref[k])}   | coordinate name ${coordEdges(m).has(coordE[k]) ? "found" : "LOST"}`);
  for (const k in cref) { const r = resolveCorner(m, cref[k]); console.log(`  ${k}: ids -> ${r.status} ${r.hits.map((h) => vxyz(h.v).join()).join(" / ")}   | coordinate name ${coordCorners(m).has(coordC) ? "found" + (name === "resize block" ? " (other place)" : "") : "LOST"}`); }
}
console.log("\n=== two corners with the same three faces (notch in the front-top edge)");
const notch = (o = {}) => [...base(o), cyl("n", [o.x ?? 20, 0], 5, -1, 40, "cut")];
const mn = buildOk(notch());
for (const p of [[15, 0, 10], [25, 0, 10]]) {
  const ref = pickCorner(mn, "s1", vAt(mn, p));
  for (const [nm, doc] of [["same", notch()], ["moved+rotated", [...notch({ x: 27, h: 13 }), { id: "r", op: "rotate", body: "s1", angle: 180, centre: [0, 0, 0], axis: [0, 0, 1] }]]]) {
    const r = resolveCorner(buildOk(doc), ref); console.log(`  picked ${p} ${nm}: ${r.status} by ${r.how} -> ${r.hits.map((h) => vxyz(h.v)).join(" / ")}`); }
}
console.log("\n=== gone then back (suppress the boss, then restore)");
const noBoss = buildOk(base().slice(0, 2));
console.log("  without boss:", resolveAnchorEdge(noBoss, eref["edge boss front/top"]), "| restored:", resolveAnchorEdge(buildOk(base()), eref["edge boss front/top"]));
console.log("\n=== merged face then removed: does the anchor notice?");
const two = [box("s1", 0, 0, 20, 20, 0, 10), box("s2", 30, 0, 50, 20, 0, 10, "new", "s2")];
const m2 = buildOk(two);
const vb = vertices(m2.bodies.s2).find((v) => vxyz(v).join() === "50,0,10");
const rb = pickCorner(m2, "s2", vb);
const joined = [box("s1", 0, 0, 20, 20, 0, 10), box("s2", 20, 0, 40, 20, 0, 10, "fuse")];
for (const [nm, doc] of [["joined", joined], ["B footprint cut away", [...joined, box("s3", 20, -1, 41, 21, -1, 13, "cut")]]]) {
  const r = resolveCorner(buildOk(doc), rb); console.log(`  ${nm}: ${r.status} ${r.hits.map((h) => vxyz(h.v)).join(" / ")} gained ids: [${r.gained}]`); }
console.log("\n=== same, for an EDGE (B front/top)");
const le = logicalEdges(m2.bodies.s2).find((e) => { const s = e.ids.map((x) => [...x].join()).sort().join(); return s === "s2/end,s2/side(s2l0)"; });
const re = JSON.parse(JSON.stringify(E.pickEdge(m2, "s2", le)));
const after = buildOk([...joined, box("s3", 20, -1, 41, 21, -1, 13, "cut")]);
console.log("  B cut away:", resolveAnchorEdge(after, re));
{ const r = E.resolveEdge(after, re); if (r.hits[0]) console.log("  ids the two faces gained:", r.hits[0].ids.map((s) => [...s].filter((x) => !re.a.includes(x) && !re.b.includes(x)).join(" ")).join(" | ")); }
{ const m = buildOk([...base(), { id: "r", op: "rotate", body: "s1", angle: 37, centre: [0, 0, 0], axis: [0, 0, 1] }]); const r = E.resolveEdge(m, eref["hole rim (for centre)"]);
  console.log("\nrim check:", r.status, r.hits.flatMap((h) => h.es).map((e) => { const c = new oc.BRepAdaptor_Curve(e); return [c.FirstParameter(), (c.FirstParameter() + c.LastParameter()) / 2, c.LastParameter()].map((t) => { const q = c.Value(t); return xyz(q).join(); }); })); }

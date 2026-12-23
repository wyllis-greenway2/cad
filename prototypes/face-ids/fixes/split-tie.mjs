import * as E from "./engine.mjs";
const oc = E.oc; E.options.oriented = true;
const P = (p) => new oc.gp_Pnt(...p);
const cyl = (id, c, r, at, h, mode, body, plane) => ({ id, op: "extrude", plane: plane ?? "XY", sketch: [{ id: id + "c", c, r }], at, h, ...(mode ? { mode, body } : {}) });
const box = (id, x0, y0, x1, y1, z, h, mode, body) => ({ id, op: "extrude", sketch: [[[x0,y0],[x1,y0]],[[x1,y0],[x1,y1]],[[x1,y1],[x0,y1]],[[x0,y1],[x0,y0]]].map(([a,b],i)=>({id:`${id}l${i}`,a,b})), at: z, h, ...(mode ? { mode, body: body ?? "s1" } : {}) });
// ---- centroids (the only coordinates asked of the result; only ever expressed in the tool's own frame)
const centroid = (shapes, kind) => { let m = 0, s = [0,0,0]; for (const sh of shapes) { const g = new oc.GProp_GProps();
  if (kind === "face") oc.BRepGProp.SurfaceProperties(sh, g, false, false); else oc.BRepGProp.LinearProperties(sh, g, false, false);
  const c = g.CentreOfMass(), w = g.Mass(); m += w; s = [s[0]+w*c.X(), s[1]+w*c.Y(), s[2]+w*c.Z()]; } return s.map((v) => v/m); };
// ---- the tool's frame: its sketch origin and axes, carried by every later rigid step of the body
const MAP = { XY: (u,v,w)=>[u,v,w], XZ: (u,v,w)=>[u,w,v], YZ: (u,v,w)=>[w,u,v] };
const NOR = { XY: [0,0,1], XZ: [0,1,0], YZ: [1,0,0] };
function frame(doc, toolId) {
  const i = doc.findIndex((s) => s.id === toolId), s = doc[i], plane = s.plane ?? "XY", c = s.sketch[0].c ?? [0,0];
  let O = MAP[plane](c[0], c[1], s.at ?? 0), A = [MAP[plane](1,0,0), MAP[plane](0,1,0), NOR[plane]];
  for (const t of doc.slice(i+1)) {
    const tr = new oc.gp_Trsf();
    if (t.op === "translate") tr.SetTranslation(new oc.gp_Vec(...t.d));
    else if (t.op === "rotate") tr.SetRotation(new oc.gp_Ax1(P(t.centre ?? [0,0,0]), new oc.gp_Dir(...(t.axis ?? [0,0,1]))), t.angle*Math.PI/180);
    else if (t.op === "mirror") tr.SetMirror(new oc.gp_Ax2(P(t.at ?? [0,0,0]), new oc.gp_Dir(...t.n)));
    else continue;
    const ap = (p) => { const q = P(p); q.Transform(tr); return [q.X(), q.Y(), q.Z()]; };
    const o0 = ap([0,0,0]); O = ap(O); A = A.map((a) => ap(a).map((v,k) => v - o0[k]));
  }
  return { O, A, plane };
}
const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2], sub = (a,b) => a.map((v,k)=>v-b[k]);
const toolOf = (doc, ids) => [...doc].reverse().find((s) => s.mode === "cut" && ids.some((x) => x.startsWith(s.id + "/")))?.id;
/** which side: across the tool axis relative to the tool; along the axis relative to the face that was split or pierced */
const side = (f, c, host) => [dot(sub(c, f.O), f.A[0]), dot(sub(c, f.O), f.A[1]), dot(sub(c, host), f.A[2])];
const cos = (a,b) => dot(a,b) / (Math.hypot(...a) * Math.hypot(...b) || 1);
const faceC = (h) => centroid(h.g.faces.map((i) => h.body.faces[i]), "face");
const hostOfFace = (m, ids) => centroid(E.allGroups(m).filter((c) => ids.some((x) => c.g.ids.has(x))).flatMap((h) => h.g.faces.map((i) => h.body.faces[i])), "face");
const edgeC = (e) => centroid(e.es, "edge");
const hostOfEdge = (e) => { const t = E.topo(e.body); // the face the tool pierced: the neighbour of the edge that is not the tool's
  const g = t.groups[e.g.find((k) => ![...t.groups[k].ids].some((x) => x.startsWith(e.tool + "/")))]; return centroid(g.faces.map((i) => e.body.faces[i]), "face"); };
function describe(doc, m, kind, ref, hit) {
  const tool = toolOf(doc, kind === "face" ? ref.around : [...ref.a, ...ref.b]), f = frame(doc, tool);
  const d = kind === "face" ? side(f, faceC(hit), hostOfFace(m, ref.ids)) : side(f, edgeC(hit), hostOfEdge({ ...hit, tool }));
  return { ...ref, tool, plane: f.plane, side: d };
}
function resolve(doc, m, kind, ref) {
  const r = kind === "face" ? E.resolveFace(m, ref) : E.resolveEdge(m, ref);
  if (r.status === "gone") return r;
  const f = frame(doc, ref.tool);
  if (f.plane !== ref.plane) return { status: "ask", hits: r.hits, note: "tool sketch moved to another plane" };
  const fits = r.hits.filter((h) => cos(ref.side, kind === "face" ? side(f, faceC(h), hostOfFace(m, ref.ids)) : side(f, edgeC(h), hostOfEdge({ ...h, tool: ref.tool }))) > 0.7);
  return fits.length === 1 ? { status: "one", hits: fits } : { status: "ask", hits: fits };
}
// ---- judge (world coordinates, only for printing)
const where = (kind, r) => r.status !== "one" ? r.status : "[" + (kind === "face" ? faceC(r.hits[0]) : edgeC(r.hits[0])).map((v) => +v.toFixed(1) + 0).join(",") + "]";
const build = (doc) => { const m = E.build(doc); if (Object.keys(m.errors).length) throw new Error(JSON.stringify(m.errors)); return m; };
function run(name, kind, doc0, pickWhich, edits) {
  const m = build(doc0);
  const all = kind === "face" ? E.allGroups(m) : Object.entries(m.bodies).flatMap(([bid, body]) => E.logicalEdges(body).map((e) => ({ bid, body, ...e })));
  const c = (h) => kind === "face" ? faceC(h) : edgeC(h);
  const hit = all.find((h) => pickWhich(h, c(h)));
  const plain = kind === "face" ? E.pickFace(m, hit.bid, hit.g.faces[0]) : E.pickEdge(m, hit.bid, hit);
  const ref = JSON.parse(JSON.stringify(describe(doc0, m, kind, plain, hit)));
  console.log(`\n== ${name}: picked ${where(kind, { status: "one", hits: [hit] })} tool=${ref.tool} side=${ref.side.map((v)=>v.toFixed(1))}`);
  for (const [label, doc] of edits) {
    try { const m2 = build(doc);
      const old = kind === "face" ? E.resolveFace(m2, plain) : E.resolveEdge(m2, plain);
      console.log(`  ${label.padEnd(52)} ids only: ${where(kind, old).padEnd(18)} with tool side: ${where(kind, resolve(doc, m2, kind, ref))}`);
    } catch (e) { console.log(`  ${label}: build/resolve failed: ${E.say(e)}`); }
  }
}
// ---- washer drilled across: two top halves
const W = (o = {}) => [cyl("s1", [0,0], o.R ?? 20, 0, o.H ?? 6), cyl("s2", [0,0], 10, -1, (o.H ?? 6)+2, "cut", "s1"), cyl("s3", [o.y ?? 0, o.z ?? (o.H ?? 6)], o.r ?? 3, o.at ?? -30, o.len ?? 60, "cut", "s1", o.plane ?? "YZ")];
const T = (a, axis) => ({ id: "t", op: "rotate", body: "s1", angle: a, ...(axis ? { axis } : {}) });
const common = [["move", [...W(), { id: "t", op: "translate", body: "s1", d: [100, -50, 7] }]],
  ...[37, 90, 180, 270].map((a) => [`turn ${a} about Z`, [...W(), T(a)]]), ["turn 180 about X (upside down)", [...W(), T(180, [1,0,0])]],
  ["mirror x", [...W(), { id: "t", op: "mirror", body: "s1", n: [1,0,0] }]], ["mirror y", [...W(), { id: "t", op: "mirror", body: "s1", n: [0,1,0] }]],
  ["resize washer R30 H9", W({ R: 30, H: 9 })], ["drill radius 5", W({ r: 5 })], ["drill radius 1", W({ r: 1 })], ["drill moved sideways y=4", W({ y: 4 })], ["drill lower z=5", W({ z: 5 })],
  ["drill extruded the other way (at 30, len -60)", W({ at: 30, len: -60 })]];
run("washer top half", "face", W(), (h, c) => Math.abs(c[2]-6) < 0.01 && c[1] > 1, [...common,
  ["SURPRISE: drill moved past the centre y=-12", W({ y: -12 })],
  ["picked half cut away (box over y>2)", [...W(), box("s4", -25, 2, 25, 25, -1, 8, "cut")]],
  ["drill now along Y (sketch on XZ)", W({ plane: "XZ", y: 0 })]]);
// ---- cross-drilled round bar: two rims
const B = (o = {}) => [cyl("s1", [0,0], o.R ?? 10, 0, o.H ?? 30), cyl("s3", [o.y ?? 0, o.z ?? 15], o.r ?? 3, o.at ?? -30, o.len ?? 60, "cut", "s1", "YZ")];
const isRim = (h, c) => { const t = E.topo(h.body); return h.g.some((k) => [...t.groups[k].ids].some((x) => x.startsWith("s3/"))) && c[0] > 1; };
run("bar, +x rim", "edge", B(), isRim, [["no edit", B()], ["move", [...B(), { id: "t", op: "translate", body: "s1", d: [100,-50,7] }]],
  ...[37, 90, 180, 270].map((a) => [`turn ${a} about Z`, [...B(), T(a)]]), ["turn 180 about Y", [...B(), T(180, [0,1,0])]],
  ["mirror x", [...B(), { id: "t", op: "mirror", body: "s1", n: [1,0,0] }]], ["mirror y", [...B(), { id: "t", op: "mirror", body: "s1", n: [0,1,0] }]],
  ["resize bar R15 H50", B({ R: 15, H: 50 })], ["drill radius 6", B({ r: 6 })], ["drill moved y=5", B({ y: 5 })], ["drill moved z=22", B({ z: 22 })],
  ["drill extruded the other way", B({ at: 30, len: -60 })],
  ["drill made blind, only -x side (picked rim gone)", B({ at: -30, len: 30 })], ["drill made blind, only +x side", B({ at: 0, len: 30 })]]);
// ---- (A) whole top picked, slot inserted before a push/pull
const base = [box("s1", 0, 0, 40, 20, 0, 10)], slot = box("s2", 18, -1, 22, 21, 6, 6, "cut");
const m0 = build(base), top = E.allGroups(m0).find((h) => Math.abs(faceC(h)[2]-10) < 0.01), whole = E.pickFace(m0, "s1", top.g.faces[0]);
const m1 = build([...base, slot]), r1 = E.resolveFace(m1, whole);
console.log(`\n== (A) slot inserted: ref picked whole -> ${r1.status}, ${r1.hits.length} pieces`);
const vol = (s) => { const g = new oc.GProp_GProps(); oc.BRepGProp.VolumeProperties(s, g, false, false, false); return g.Mass(); };
let shape = m1.bodies.s1.shape; const before = vol(shape);
for (const h of r1.hits) for (const i of h.g.faces) { const pr = new oc.BRepPrimAPI_MakePrism(h.body.faces[i], new oc.gp_Vec(0,0,3), false, true); const fu = new oc.BRepAlgoAPI_Fuse(shape, pr.Shape()); fu.SimplifyResult(true,true,0.001); shape = fu.Shape(); }
console.log(`  pull ALL pieces by 3: volume ${before.toFixed(0)} -> ${vol(shape).toFixed(0)} (expected +${36*20*3})`);
const step = [...base, slot, box("s3", 30, -1, 41, 21, 8, 4, "cut")], r2 = E.resolveFace(build(step), whole);
console.log(`  plus a step-down cut: ${r2.status}, piece heights z=${r2.hits.map((h) => faceC(h)[2].toFixed(0))}`);

run("washer top half (surprises)", "face", W(), (h, c) => Math.abs(c[2]-6) < 0.01 && c[1] > 1, [
  ["drill moved y=+12 (strip now near the +y rim)", W({ y: 12 })], ["drill moved y=+17 (only nicks the rim)", W({ y: 17 })]]);
const half = E.allGroups(m1).find((h) => h.g.ids.has("s1/end") && faceC(h)[0] < 20);
const push = { id: "s9", op: "pushpull", ref: E.pickFace(m1, half.bid, half.g.faces[0]), vec: [0,0,-2], mode: "cut" };
const m3 = build([...base, slot, push]);
const cands = E.allGroups(m3).filter((h) => h.g.ids.has("s1/end")), r3 = E.resolveFace(m3, whole);
console.log(`\n(A) one half pushed down: whole ref -> ${r3.status} auto=${!!r3.auto}; pieces with the id at z=${cands.map((h) => faceC(h)[2].toFixed(0))}`);
const ring = [...base, cyl("s2", [20,10], 6, 8, 4, "cut", "s1")]; ring[1].holes = [[{ id: "i", c: [20,10], r: 4 }]];
const r4 = E.resolveFace(build(ring), whole);
console.log(`(A) ring groove: whole ref -> ${r4.status} auto=${!!r4.auto} (picks 1 of ${E.allGroups(build(ring)).filter((h)=>h.g.ids.has("s1/end")).length} pieces)`);

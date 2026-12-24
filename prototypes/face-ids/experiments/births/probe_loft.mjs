// What does the loft builder say each section edge became? (3 square sections, ruled) node probe_loft.mjs
const APP = "../../../../app/src/compiler/kernel/occt";
const { loadOC } = await import(APP + "/oc.mjs");
const oc = await loadOC();
const { subs } = await (async () => { const n = await import("./namer.mjs"); n.watch(oc); return n; })();
const sq = (a, z) => { const p = [[-a, -a], [a, -a], [a, a], [-a, a]].map(([x, y]) => new oc.gp_Pnt(x, y, z)); const w = new oc.BRepBuilderAPI_MakeWire(); for (let i = 0; i < 4; i++) w.Add(new oc.BRepBuilderAPI_MakeEdge(p[i], p[(i + 1) % 4]).Edge()); return w.Wire(); };
const wires = [sq(10, 0), sq(12, 25), sq(9, 50)];
const b = new oc.BRepOffsetAPI_ThruSections(true, true, 1e-6);
wires.forEach((w) => b.AddWire(w)); b.Build();
const faces = subs(b.Shape(), "FACE");
const list = (l) => { const c = new oc.NCollection_List_TopoDS_Shape(l); const o = []; while (!c.IsEmpty()) { o.push(c.First()); c.RemoveFirst(); } return o; };
const num = (s) => faces.findIndex((f) => f.IsSame(s));
wires.forEach((w, j) => subs(w, "EDGE").forEach((e, i) => console.log(`section ${j} edge ${i}: Generated -> faces`, list(b.Generated(e)).map(num), "GeneratedFace ->", num(b.GeneratedFace(e)))));
faces.forEach((f, k) => console.log(`face ${k} holds section edges`, wires.flatMap((w, j) => subs(w, "EDGE").map((e, i) => (subs(f, "EDGE").some((x) => x.IsSame(e)) ? `${j}.${i}` : null)).filter(Boolean))));

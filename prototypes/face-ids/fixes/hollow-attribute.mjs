const APP = "../../../app/src/compiler/kernel/occt";
const { loadOC } = await import(APP + "/oc.mjs");
export const oc = await loadOC();
const S = oc.TopAbs_ShapeEnum;
const CAST = { FACE: (s) => oc.TopoDS.Face(s), EDGE: (s) => oc.TopoDS.Edge(s), VERTEX: (s) => oc.TopoDS.Vertex(s) };
export function subs(shape, kind) {
  const ex = new oc.TopExp_Explorer(shape, S["TopAbs_" + kind], S.TopAbs_SHAPE), out = [];
  for (; ex.More(); ex.Next()) { const c = ex.Current(); if (!out.some((o) => o.IsSame(c))) out.push(CAST[kind](c)); }
  return out;
}
export const list = (l) => { const c = new oc.NCollection_List_TopoDS_Shape(l); const o = []; while (!c.IsEmpty()) { o.push(c.First()); c.RemoveFirst(); } return o; };
export const lst = (a) => { const l = new oc.NCollection_List_TopoDS_Shape(); a.forEach((s) => l.Append(s)); return l; };
export const compound = (a) => { const c = new oc.TopoDS_Compound(), b = new oc.TopoDS_Builder(); b.MakeCompound(c); a.forEach((s) => b.Add(c, s)); return c; };
const P = (p) => new oc.gp_Pnt(p[0], p[1], p[2]);
export const area = (s) => { const g = new oc.GProp_GProps(); oc.BRepGProp.SurfaceProperties(s, g, false, false); return g.Mass(); };
export const length = (s) => { const g = new oc.GProp_GProps(); oc.BRepGProp.LinearProperties(s, g, false, false); return g.Mass(); };
export const volume = (s) => { const g = new oc.GProp_GProps(); oc.BRepGProp.VolumeProperties(s, g, false, false, false); return g.Mass(); };
export function bbox(s) { const b = new oc.Bnd_Box(); oc.BRepBndLib.AddOptimal(s, b, false, false); const a = b.CornerMin(), z = b.CornerMax(); return [a.X(), a.Y(), a.Z(), z.X(), z.Y(), z.Z()].map((v) => Math.round(v * 100) / 100); }

/* solids with ids */
export function prim(name, shape) { return { shape, faces: subs(shape, "FACE").map((f, i) => ({ f, ids: [`${name}.${i}`] })) }; }
export const box = (name, p, q) => prim(name, new oc.BRepPrimAPI_MakeBox(P(p), P(q)).Shape());
export const cyl = (name, base, r, h) => prim(name, new oc.BRepPrimAPI_MakeCylinder(new oc.gp_Ax2(P(base), new oc.gp_Dir(0, 0, 1)), r, h).Shape());
export const extr = (name, pts, z, h) => { const w = new oc.BRepBuilderAPI_MakeWire(); pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; w.Add(new oc.BRepBuilderAPI_MakeEdge(P([...p, z]), P([...q, z])).Edge()); }); return prim(name, new oc.BRepPrimAPI_MakePrism(new oc.BRepBuilderAPI_MakeFace(w.Wire(), true).Face(), new oc.gp_Vec(0, 0, h), false, true).Shape()); };
export function carry(b, inputs) {
  const out = subs(b.Shape(), "FACE").map((f) => ({ f, ids: new Set() }));
  for (const t of inputs) for (const r of t.faces) { const m = list(b.Modified(r.f)); for (const g of m.length ? m : [r.f]) { const o = out.find((o) => o.f.IsSame(g)); if (o) r.ids.forEach((i) => o.ids.add(i)); } }
  return { shape: b.Shape(), faces: out.map((o) => ({ f: o.f, ids: [...o.ids].sort() })) };
}
export function bool(kind, a, t) { const b = kind === "cut" ? new oc.BRepAlgoAPI_Cut() : new oc.BRepAlgoAPI_Fuse(); b.SetArguments(lst([a.shape])); b.SetTools(lst([t.shape])); b.Build(); return carry(b, [a, t]); }
export const fuse = (...s) => s.reduce((a, t) => bool("fuse", a, t));

/* merged temporary copy: returns builder, faces each with their unmerged parts */
export function merge(U) {
  const b = new oc.BRepAlgoAPI_Fuse(); b.SetArguments(lst([U.shape])); b.SetTools(lst([compound([])])); b.Build(); b.SimplifyResult(true, true, 0.001);
  const faces = subs(b.Shape(), "FACE").map((f) => ({ f, parts: [] }));
  for (const r of U.faces) { const m = list(b.Modified(r.f)); for (const g of m.length ? m : [r.f]) faces.find((o) => o.f.IsSame(g))?.parts.push(r); }
  return { shape: b.Shape(), faces };
}
export const solidOf = (s) => { const ex = new oc.TopExp_Explorer(s, S.TopAbs_SOLID, S.TopAbs_SHAPE); return ex.More() ? oc.TopoDS.Solid(ex.Current()) : s; };
export function thick(M, openIdx, off) {
  const b = new oc.BRepOffsetAPI_MakeThickSolid();
  b.MakeThickSolidByJoin(M.shape, lst(openIdx.map((i) => M.faces[i].f)), off, 1e-3, oc.BRepOffset_Mode.BRepOffset_Skin, false, false, oc.GeomAbs_JoinType.GeomAbs_Intersection, false);
  if (!b.IsDone()) throw new Error("hollow not done");
  return b;
}

/* ---- dividers: original dividing edges carried along the surface normal ---- */
const V = { add: (a, b, k = 1) => a.map((x, i) => x + k * b[i]), dot: (a, b) => a.reduce((s, x, i) => s + x * b[i], 0), len: (a) => Math.hypot(...a) };
const xyz = (p) => [p.X(), p.Y(), p.Z()];
function normalAt(face, p) {
  const surf = oc.BRep_Tool.Surface(face);
  const pr = new oc.GeomAPI_ProjectPointOnSurf(P(p), surf);
  const [u, v] = lowerUV(pr);
  const gf = new oc.BRepGProp_Face(face, false), q = new oc.gp_Pnt(), n = new oc.gp_Vec();
  gf.Normal(u, v, q, n);
  const a = xyz(n); return a.map((x) => x / V.len(a));
}
function lowerUV(pr) { const r = pr.LowerDistanceParameters(0, 0); return [r.U, r.V]; }
const seg = (a, b) => new oc.BRepBuilderAPI_MakeEdge(P(a), P(b)).Edge();
const wire = (e) => new oc.BRepBuilderAPI_MakeWire(e).Wire();
const ruled = (e1, e2) => { const b = new oc.BRepOffsetAPI_ThruSections(false, true, 1e-7); b.CheckCompatibility(false); b.AddWire(wire(e1)); b.AddWire(wire(e2)); b.Build(); return subs(b.Shape(), "FACE")[0]; };
export function divider(edge, face, D, ext, ends = [true, true]) {
  const c = new oc.BRepAdaptor_Curve(edge), t0 = c.FirstParameter(), t1 = c.LastParameter(), type = c.GetType();
  if (type === oc.GeomAbs_CurveType.GeomAbs_Line) {
    let a = xyz(c.Value(t0)), b = xyz(c.Value(t1));
    const d = V.add(b, a, -1).map((x) => x / V.len(V.add(b, a, -1)));
    const n = normalAt(face, xyz(c.Value((t0 + t1) / 2)));
    a = V.add(a, d, ends[0] ? -ext : 0); b = V.add(b, d, ends[1] ? ext : 0);
    return ruled(seg(V.add(a, n, -D), V.add(b, n, -D)), seg(V.add(a, n, D), V.add(b, n, D)));
  }
  if (type === oc.GeomAbs_CurveType.GeomAbs_Circle) {
    const k = c.Circle(), O = xyz(k.Location()), ax = k.Position(), Z = xyz(ax.Direction()), X = xyz(ax.XDirection()), r = k.Radius();
    const tm = (t0 + t1) / 2, p = xyz(c.Value(tm)), n = normalAt(face, p);
    const rad = V.add(p, O, -1).map((x) => x / r), a = V.dot(n, rad), h = V.dot(n, Z); // normal in the meridian frame, same all round
    let from = t0, to = t1;
    const full = t1 - t0 >= 2 * Math.PI - 1e-7;
    if (!full) { const e = Math.min(ext / r, (2 * Math.PI - (t1 - t0)) / 2 - 1e-4); if (ends[0]) from -= e; if (ends[1]) to += e; }
    const arc = (s) => { const rr = r + s * D * a; if (rr <= 1e-6) return null; const ax2 = new oc.gp_Ax2(P(V.add(O, Z, s * D * h)), new oc.gp_Dir(...Z), new oc.gp_Dir(...X)); return new oc.BRepBuilderAPI_MakeEdge(new oc.gp_Circ(ax2, rr), from, to).Edge(); };
    const D0 = Math.abs(a) > 1e-9 ? Math.min(D, 0.99 * r / Math.abs(a)) : D; D = D0;
    return ruled(arc(-1), arc(1));
  }
  throw new Error("divider: curve type " + type?.value);
}

/* ---- attribution ---- */
const common = (a, b) => { const c = new oc.BRepAlgoAPI_Common(); c.SetArguments(lst([a])); c.SetTools(lst([b])); c.Build(); return c.Shape(); };
function footprint(face, d) {
  if (!d) return face;
  const m = new oc.BRepOffsetAPI_MakeOffsetShape(); m.PerformBySimple(face, d);
  return m.Shape();
}
const key = (ids) => ids.join("+");
function dividingEdges(parts) {
  const out = [];
  for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
    if (key(parts[i].ids) === key(parts[j].ids)) continue;
    const ej = subs(parts[j].f, "EDGE");
    for (const e of subs(parts[i].f, "EDGE")) if (ej.some((x) => x.IsSame(e)) && !out.some((x) => x.e.IsSame(e))) out.push({ e, face: parts[i].f });
  }
  return out;
}
/** end of a dividing edge at a CORNER of the merged face's outline: the cut goes on to the matching corner of G (the vertex G shares with the images of the two side faces there) */
function corner(G, p, d, face, ctx) {
  if (!ctx || new oc.BRepAdaptor_Surface(G, true).GetType() !== oc.GeomAbs_SurfaceType.GeomAbs_Plane) return null;
  const at = (v) => V.len(V.add(xyz(oc.BRep_Tool.Pnt(v)), p, -1)) < 1e-6;
  const F = ctx.M.faces[ctx.i].f, v = subs(F, "VERTEX").find(at);
  if (!v) return null;
  const sides = ctx.M.faces.filter((o, j) => j !== ctx.i && subs(o.f, "VERTEX").some((u) => u.IsSame(v)));
  if (sides.length < 2) return null;
  const images = sides.map((o) => [...list(ctx.b.Generated(o.f)), ...list(ctx.b.Modified(o.f)), o.f]);
  const hits = subs(G, "VERTEX").filter((u) => !at(u) && images.every((im) => im.some((g) => !g.IsSame(G) && g.ShapeType() === S.TopAbs_FACE && subs(g, "VERTEX").some((w) => w.IsSame(u)))));
  if (hits.length !== 1) return null;
  const n = normalAt(face, p);
  return { from: V.add(p, n, d), to: xyz(oc.BRep_Tool.Pnt(hits[0])) };
}
/** -> [{piece, ids, state:"ok"|"mixed"|"none", how}] */
function attribute(G, parts, d, t, ctx) {
  const sets = new Set(parts.map((p) => key(p.ids)));
  if (sets.size === 1) return [{ piece: G, ids: parts[0].ids, state: "ok", how: "single" }];
  const tools = [];
  for (const x of dividingEdges(parts)) {
    const c = new oc.BRepAdaptor_Curve(x.e), ext = [true, true];
    [c.FirstParameter(), c.LastParameter()].forEach((par, k) => {
      const v = corner(G, xyz(c.Value(par)), d, x.face, ctx);
      if (!v) return;
      ext[k] = false;
      const n = normalAt(x.face, xyz(c.Value(par)));
      if (V.len(V.add(v.to, v.from, -1)) > 1e-6) tools.push(ruled(seg(V.add(v.from, n, -(2 * t + 1)), V.add(v.to, n, -(2 * t + 1))), seg(V.add(v.from, n, 2 * t + 1), V.add(v.to, n, 2 * t + 1))));
    });
    tools.push(divider(x.e, x.face, 2 * t + 1, 4 * t + 1, ext));
  }
  let pieces = [G];
  if (tools.length) { const s = new oc.BRepAlgoAPI_Splitter(); s.SetArguments(lst([G])); s.SetTools(lst(tools)); s.Build(); pieces = subs(s.Shape(), "FACE"); }
  const feet = parts.map((p) => ({ ids: p.ids, f: footprint(p.f, d) }));
  return pieces.map((piece) => {
    let hit = feet.filter((x) => area(common(piece, x.f)) > 1e-5), how = "area";
    if (!hit.length) { hit = feet.filter((x) => length(common(compound(subs(piece, "EDGE")), compound(subs(x.f, "EDGE")))) > 1e-5); how = "edge"; }
    const k = [...new Set(hit.map((h) => key(h.ids)))];
    return { piece, ids: [...new Set(hit.flatMap((h) => h.ids))].sort(), state: k.length === 1 ? "ok" : k.length ? "mixed" : "none", how };
  });
}
/** open: predicate on merged face -> boolean; t>0, dir "in"|"out" */
export function hollow(U, t, dir, open = () => false) {
  const M = merge(U), openIdx = M.faces.map((x, i) => (open(x) ? i : -1)).filter((i) => i >= 0);
  const off = dir === "in" ? -t : t;
  const b = thick({ faces: M.faces, shape: solidOf(M.shape) }, openIdx, off), H = b.Shape();
  if (H.IsNull()) throw new Error("hollow returned a null shape");
  const medges = subs(M.shape, "EDGE");
  const res = [];
  for (const G of subs(H, "FACE")) {
    const src = [];
    M.faces.forEach((F, i) => {
      if (!openIdx.includes(i) && (G.IsSame(F.f) || list(b.Modified(F.f)).some((x) => x.IsSame(G)))) src.push({ i, d: 0, kind: "kept" });
      if (list(b.Generated(F.f)).some((x) => x.IsSame(G) && !x.IsSame(F.f))) src.push({ i, d: off, kind: "offset" });
    });
    if (!src.length) {
      // rim: lies in the surface of an opened face
      const gen = medges.filter((e) => list(b.Generated(e)).some((x) => x.IsSame(G)));
      const sameSurf = openIdx.filter((i) => { const x = common(G, M.faces[i].f); return area(x) > 1e-5 || length(common(compound(subs(G, "EDGE")), compound(subs(M.faces[i].f, "EDGE")))) > 1e-5; });
      const pool = sameSurf.length ? sameSurf : openIdx;
      const planar = pool.filter((i) => coplanar(G, M.faces[i].f));
      for (const i of planar.length ? planar : []) src.push({ i, d: 0, kind: "rim", gen: gen.length });
    }
    if (src.length !== 1) { res.push({ piece: G, ids: src.flatMap((s) => M.faces[s.i].parts.flatMap((p) => p.ids)), state: src.length ? "multi-source" : "unsourced" }); continue; }
    const s = src[0];
    for (const p of attribute(G, M.faces[s.i].parts, s.d, t, { M, b, i: s.i })) res.push({ ...p, kind: s.kind, mface: s.i });
  }
  return { res, H, M, openIdx };
}
function coplanar(a, b) {
  const pa = new oc.BRepAdaptor_Surface(a, true), pb = new oc.BRepAdaptor_Surface(b, true);
  const PL = oc.GeomAbs_SurfaceType.GeomAbs_Plane;
  if (pa.GetType() !== PL || pb.GetType() !== PL) return false;
  const x = pa.Plane(), y = pb.Plane(), n = xyz(x.Axis().Direction());
  return Math.abs(V.dot(n, xyz(y.Axis().Direction()))) > 1 - 1e-9 && Math.abs(V.dot(n, V.add(xyz(y.Location()), xyz(x.Location()), -1))) < 1e-7;
}
export const say = (e) => { if (e instanceof Error && !(e instanceof WebAssembly.Exception)) return e.message; try { return "kernel: " + oc.getExceptionMessage(e); } catch { return String(e); } };

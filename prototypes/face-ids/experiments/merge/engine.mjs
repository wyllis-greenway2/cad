// COPY of ../../engine.mjs with options.rule added (union | flag | shadow | nomerge). See README.md.
// Scratch proof-of-concept, not product code. A tiny history engine: a document (plain JSON steps) is built from nothing,
// every face gets ids at birth and they are carried by the kernel's own record. References are plain JSON.
// RULE OF THIS FILE: no geometry is ever asked of a result shape (no centre, normal, box, area, point-on-face, distance).
// Coordinates appear only to BUILD the inputs. Identification is ids + which faces touch which.
const APP = "../../../../app/src/compiler/kernel/occt";
const { loadOC } = await import(APP + "/oc.mjs");
export const oc = await loadOC();
const S = oc.TopAbs_ShapeEnum;
const HM = 2147483647;
const hash = (s) => oc.ReplicadShapeHasher.HashCode(s, HM); // lookup key inside one build only, never a name
const P = (p) => new oc.gp_Pnt(p[0], p[1], p[2]);

export const stats = { kernel: 0, carry: 0, adjacency: 0, resolve: 0, by: {} };
const timed = (bucket, f, op) => {
  const t = performance.now(), r = f(), d = performance.now() - t;
  stats[bucket] += d;
  if (op) { const o = (stats.by[op] ??= { kernel: 0, carry: 0, n: 0 }); o[bucket] += d; if (bucket === "kernel") o.n++; }
  return r;
};

export class Loud extends Error {}
// transparentBlends / exactFirst / oriented are the refinements on top of the design as written; each can be switched off
export const options = { transparentBlends: true, exactFirst: false, oriented: false, groupFaces: true, rule: "union", vote: true };

// ---------------------------------------------------------------- shape bookkeeping
export class ShapeMap {
  constructor() { this.m = new Map(); }
  _e(s) { return this.m.get(hash(s))?.find((e) => e.s.IsSame(s)); }
  get(s) { return this._e(s)?.v; }
  set(s, v) { const e = this._e(s); if (e) { e.v = v; return; } const h = hash(s); const l = this.m.get(h) ?? []; l.push({ s, v }); this.m.set(h, l); }
}
const CAST = { FACE: (s) => oc.TopoDS.Face(s), EDGE: (s) => oc.TopoDS.Edge(s), VERTEX: (s) => oc.TopoDS.Vertex(s) };
export function subs(shape, kind) {
  const ex = new oc.TopExp_Explorer(shape, S["TopAbs_" + kind], S.TopAbs_SHAPE);
  const seen = new ShapeMap(), out = [];
  for (; ex.More(); ex.Next()) { const c = ex.Current(); if (seen.get(c) === undefined) { seen.set(c, 1); out.push(CAST[kind](c)); } }
  return out;
}
const list = (l) => { const c = new oc.NCollection_List_TopoDS_Shape(l); const o = []; while (!c.IsEmpty()) { o.push(c.First()); c.RemoveFirst(); } return o; };
const lst = (a) => { const l = new oc.NCollection_List_TopoDS_Shape(); a.forEach((s) => l.Append(s)); return l; };
const madeFaces = (b, x) => list(b.Generated(x)).filter((g) => g.ShapeType() === S.TopAbs_FACE);

// ---------------------------------------------------------------- naming
/** A solid with, index-parallel to its faces, {ids:Set, thru:Set}. thru = ids "behind" a blend face (what it was made between). */
function named(shape, step, op, give) {
  return timed("carry", () => {
    const faces = subs(shape, "FACE");
    const map = new ShapeMap(); faces.forEach((f) => map.set(f, { ids: new Set(), thru: new Set() }));
    give((face, ids, thru = []) => {
      const r = map.get(face); if (!r) return false;
      for (const i of ids) r.ids.add(i);
      for (const i of thru) r.thru.add(i);
      return true;
    });
    const rec = faces.map((f) => map.get(f));
    const bare = rec.filter((r) => !r.ids.size).length;
    if (bare) throw new Loud(`${step}: ${bare} of ${faces.length} faces came out with no id (gap in the record)`);
    return { shape, faces, rec };
  }, op);
}

/** carry records through a builder by Modified on EVERY input (unchanged = the same face is still there) */
function carryModified(b, inputs, give, ctx, step) {
  for (const t of inputs) t.faces.forEach((f, i) => {
    const m = list(b.Modified(f));
    let ok = false;
    for (const g of m.length ? m : [f]) ok = give(g, t.rec[i].ids, t.rec[i].thru) || ok;
    if (!ok) for (const id of t.rec[i].ids) ctx.consumed.set(id, step);
  });
}

const born = (ctx, id, parents) => { ctx.born.set(id, parents); return id; };
/** the ids of a set that are not derived from another id of the same set (so derived names do not pile up) */
export function roots(born_, ids) {
  const all = [...ids];
  const has = (x, y, seen = new Set()) => (born_.get(x) ?? []).some((p) => p === y || (!seen.has(p) && (seen.add(p), has(p, y, seen))));
  const r = all.filter((x) => !all.some((y) => y !== x && has(x, y)));
  return r.sort();
}

// ---------------------------------------------------------------- profiles
const PLANES = { XY: (u, v, w) => [u, v, w], XZ: (u, v, w) => [u, w, v], YZ: (u, v, w) => [w, u, v] };
export const NORMAL = { XY: [0, 0, 1], XZ: [0, 1, 0], YZ: [1, 0, 0] };
function arcEdge(a, m, b) { return new oc.BRepBuilderAPI_MakeEdge(new oc.GC_MakeArcOfCircle(P(a), P(m), P(b)).Value()).Edge(); }
/** sketch: [{id, a:[u,v], b:[u,v], m?:[u,v], parent?} | {id, c:[u,v], r}] -> {wire, elements:[{ids, edge}]} */
function profile(sketch, plane, at, step) {
  const to = (p) => PLANES[plane](p[0], p[1], at);
  const w = new oc.BRepBuilderAPI_MakeWire(), elements = [];
  const add = (el, edge) => { w.Add(edge); elements.push({ el, edge: w.Edge() }); }; // the edge the wire actually holds is ASKED of the builder
  for (const el of sketch) {
    if (el.r !== undefined) {
      const at_ = (deg) => to([el.c[0] + el.r * Math.cos((deg * Math.PI) / 180), el.c[1] + el.r * Math.sin((deg * Math.PI) / 180)]);
      add(el, arcEdge(at_(0), at_(90), at_(180))); // circles stay two halves, one id on both
      add(el, arcEdge(at_(180), at_(270), at_(360)));
    } else add(el, el.m ? arcEdge(to(el.a), to(el.m), to(el.b)) : new oc.BRepBuilderAPI_MakeEdge(P(to(el.a)), P(to(el.b))).Edge());
  }
  return { wire: w.Wire(), elements };
}
const faceOf = (wire, holes = []) => { const m = new oc.BRepBuilderAPI_MakeFace(wire, true); for (const h of holes) m.Add(oc.TopoDS.Wire(h.Reversed())); return m.Face(); };
const elIds = (step, el) => [`${step}/side(${el.id})`, ...(el.parent ? [`${step}/side(${el.parent})`] : [])];

// ---------------------------------------------------------------- shadow pieces (rule "shadow")
// A face that holds material from several sources remembers one piece per source: rec.atoms = [{shape, ids}].
// The history record says which pieces can be on a result face; a kernel Common (same surface) says which part still is.
const key_ = (ids) => [...ids].sort().join("+");
const atomsOf = (t, i) => t.rec[i].atoms ?? [{ shape: t.faces[i], ids: t.rec[i].ids }];
const area = (sh) => { if (!subs(sh, "FACE").length) return 0; const g = new oc.GProp_GProps(); oc.BRepGProp.SurfaceProperties(sh, g, false, false); return Math.abs(g.Mass()); };
function common(x, y) {
  const b = new oc.BRepAlgoAPI_Common(); b.SetArguments(lst([x])); b.SetTools(lst([y])); b.Build();
  if (!b.IsDone()) throw new Loud("shadow: common failed");
  return b.Shape();
}
const moved = (sh, trsf) => new oc.BRepBuilderAPI_Transform(sh, trsf, true).Shape();
export const shadowStats = { commons: 0, ms: 0 };
/** pairs: [[resultFace, atoms]] ; sets ids/atoms of every result face that received pieces of 2+ different id sets */
function shadow(res, pairs) {
  if (options.rule !== "shadow") return res;
  const t0 = performance.now();
  const at = new ShapeMap(); res.faces.forEach((f, i) => at.set(f, i));
  const got = res.faces.map(() => []);
  for (const [face, atoms] of pairs) { const j = at.get(face); if (j !== undefined) got[j].push(...atoms); }
  got.forEach((atoms, j) => {
    if (new Set(atoms.map((a) => key_(a.ids))).size < 2) return;
    const kept = [];
    for (const a of atoms) { shadowStats.commons++; const c = common(a.shape, res.faces[j]); if (area(c) > 1e-7) kept.push({ shape: c, ids: a.ids }); }
    if (!kept.length) throw new Loud("shadow: no piece covers a result face");
    res.rec[j].ids = new Set(kept.flatMap((a) => [...a.ids]));
    res.rec[j].atoms = kept;
  });
  shadowStats.ms += performance.now() - t0;
  return res;
}
const modifiedPairs = (b, inputs) => inputs.flatMap((t) => t.faces.flatMap((f, i) => { const m = list(b.Modified(f)); return (m.length ? m : [f]).map((g) => [g, atomsOf(t, i)]); }));

// ---------------------------------------------------------------- operations
function extrudeSolid(ctx, s) {
  const plane = s.plane ?? "XY";
  const prof = profile(s.sketch, plane, s.at ?? 0, s.id);
  const holes = (s.holes ?? []).map((h) => profile(h, plane, s.at ?? 0, s.id));
  for (const h of holes) prof.elements.push(...h.elements);
  const n = NORMAL[plane];
  const b = timed("kernel", () => new oc.BRepPrimAPI_MakePrism(faceOf(prof.wire, holes.map((h) => h.wire)), new oc.gp_Vec(n[0] * s.h, n[1] * s.h, n[2] * s.h), false, true), "extrude");
  return named(b.Shape(), s.id, "extrude", (give) => {
    for (const { el, edge } of prof.elements) for (const g of list(b.Generated(edge))) give(g, elIds(s.id, el));
    subs(b.FirstShape(), "FACE").forEach((f) => give(f, [`${s.id}/start`]));
    subs(b.LastShape(), "FACE").forEach((f) => give(f, [`${s.id}/end`]));
  });
}

function loftSolid(ctx, s) {
  const profs = s.sections.map((sec) => profile(sec.sketch, "XY", sec.at, s.id));
  const b = timed("kernel", () => {
    const b = new oc.BRepOffsetAPI_ThruSections(true, s.ruled ?? true, 1e-6);
    profs.forEach((p) => b.AddWire(p.wire)); b.Build(); return b;
  }, "loft");
  return named(b.Shape(), s.id, "loft", (give) => {
    for (const p of profs) for (const { el, edge } of p.elements) for (const g of madeFaces(b, edge)) give(g, elIds(s.id, el));
    subs(b.FirstShape(), "FACE").forEach((f) => give(f, [`${s.id}/start`]));
    subs(b.LastShape(), "FACE").forEach((f) => give(f, [`${s.id}/end`]));
  });
}

/** profile in XY at z=0, swept along an arc path given as three 3D points */
function sweepSolid(ctx, s) {
  const prof = profile(s.sketch, "XY", 0, s.id);
  const b = timed("kernel", () => {
    const spine = new oc.BRepBuilderAPI_MakeWire(arcEdge(...s.path)).Wire();
    const b = new oc.BRepOffsetAPI_MakePipeShell(spine);
    b.SetMode(true); b.Add(prof.wire, false, false); b.Build(); b.MakeSolid(); return b;
  }, "sweep");
  return named(b.Shape(), s.id, "sweep", (give) => {
    for (const { el, edge } of prof.elements) for (const g of madeFaces(b, edge)) give(g, elIds(s.id, el));
    subs(b.FirstShape(), "FACE").forEach((f) => give(f, [`${s.id}/start`]));
    subs(b.LastShape(), "FACE").forEach((f) => give(f, [`${s.id}/end`]));
  });
}

function boolean(ctx, step, kind, a, tools) {
  const b = timed("kernel", () => {
    const b = kind === "cut" ? new oc.BRepAlgoAPI_Cut() : kind === "fuse" ? new oc.BRepAlgoAPI_Fuse() : new oc.BRepAlgoAPI_Common();
    b.SetArguments(lst([a.shape])); b.SetTools(lst(tools.map((t) => t.shape))); b.Build(); if (options.rule !== "nomerge") b.SimplifyResult(true, true, 0.001);
    return b;
  }, "boolean");
  return Object.assign(shadow(named(b.Shape(), step, "boolean", (give) => carryModified(b, [a, ...tools], give, ctx, step)), modifiedPairs(b, [a, ...tools])), { flip: a.flip });
}

/** unify on its own: the history object is not callable in this build, so a fuse with nothing, then SimplifyResult */
function unify(ctx, step, a) {
  const b = timed("kernel", () => {
    const b = new oc.BRepAlgoAPI_Fuse(); const c = new oc.TopoDS_Compound(); new oc.TopoDS_Builder().MakeCompound(c);
    b.SetArguments(lst([a.shape])); b.SetTools(lst([c])); b.Build(); if (options.rule !== "nomerge") b.SimplifyResult(true, true, 0.001); return b;
  }, "unify");
  return Object.assign(shadow(named(b.Shape(), step, "unify", (give) => carryModified(b, [a], give, ctx, step)), modifiedPairs(b, [a])), { flip: a.flip });
}

function transform(ctx, step, a, trsf) {
  const b = timed("kernel", () => new oc.BRepBuilderAPI_Transform(a.shape, trsf, true), "transform");
  const res = named(b.Shape(), step, "transform", (give) => a.faces.forEach((f, i) => give(b.ModifiedShape(f), a.rec[i].ids, a.rec[i].thru)));
  const at = new ShapeMap(); res.faces.forEach((f, i) => at.set(f, i));
  a.faces.forEach((f, i) => { if (a.rec[i].atoms) res.rec[at.get(b.ModifiedShape(f))].atoms = a.rec[i].atoms.map((x) => ({ shape: moved(x.shape, trsf), ids: x.ids })); });
  return Object.assign(res, { flip: a.flip });
}

/** push or pull: the moved face keeps its ids; each new wall is named for the neighbour across the edge it grew from */
function pushPull(ctx, s, body, group) {
  if (group.faces.length !== 1) throw new Loud(`${s.id}: push/pull of a wall in two halves is not prototyped`);
  const i = group.faces[0], F = body.faces[i];
  const g = topo(body);
  const b = timed("kernel", () => new oc.BRepPrimAPI_MakePrism(F, new oc.gp_Vec(...s.vec), false, true), "pushpull");
  const tool = named(b.Shape(), s.id, "pushpull", (give) => {
    for (const e of subs(F, "EDGE")) {
      const across = (g.edgeFaces.get(e) ?? []).filter((j) => j !== i).flatMap((j) => roots(ctx.born, body.rec[j].ids));
      const ids = across.map((x) => born(ctx, `${s.id}/side(${x})`, [x]));
      for (const w of list(b.Generated(e))) give(w, ids.length ? ids : [`${s.id}/side(seam)`]);
    }
    subs(b.FirstShape(), "FACE").forEach((f) => give(f, [`${s.id}/start`]));
    subs(b.LastShape(), "FACE").forEach((f) => give(f, body.rec[i].ids, body.rec[i].thru));
  });
  if (body.rec[i].atoms) { // the moved face takes its pieces along
    const t = new oc.gp_Trsf(); t.SetTranslation(new oc.gp_Vec(...s.vec));
    const at = new ShapeMap(); tool.faces.forEach((f, k) => at.set(f, k));
    for (const f of subs(b.LastShape(), "FACE")) tool.rec[at.get(f)].atoms = body.rec[i].atoms.map((a) => ({ shape: moved(a.shape, t), ids: a.ids }));
  }
  return boolean(ctx, s.id, s.mode, body, [tool]);
}

/** fillet or chamfer: the new faces are named by the keys saved in this step's own references */
function blend(ctx, s, body, picked /* [{key, edges:[kernel edges]}] */) {
  const g = topo(body);
  const keyOfEdge = new ShapeMap();
  const b = timed("kernel", () => {
    const b = s.op === "fillet" ? new oc.BRepFilletAPI_MakeFillet(body.shape, oc.ChFi3d_FilletShape.ChFi3d_Rational) : new oc.BRepFilletAPI_MakeChamfer(body.shape);
    for (const p of picked) for (const e of p.edges) { keyOfEdge.set(e, p.key); if (!b.Contour(e)) b.Add(s.r, e); }
    b.Build(); return b;
  }, "blend");
  const res_ = named(b.Shape(), s.id, "blend", (give) => {
    // which keys does each contour (tangent chain) hold
    const keys = new Map();
    for (const p of picked) for (const e of p.edges) { const c = b.Contour(e); (keys.get(c) ?? keys.set(c, new Set()).get(c)).add(p.key); }
    for (const { e, faces } of g.edges) {
      const c = b.Contour(e); if (!c) continue;
      const mine = keyOfEdge.get(e);
      const ids = (mine ? [mine] : [...keys.get(c)].sort()).map((k) => `${s.id}/blend(${k})`);
      const thru = faces.flatMap((i) => [...body.rec[i].ids]);
      for (const x of madeFaces(b, e)) give(x, ids, thru);
    }
    const seen = new ShapeMap();
    for (const f of body.faces) for (const v of subs(f, "VERTEX")) {
      if (seen.get(v)) continue; seen.set(v, 1);
      const made = madeFaces(b, v); if (!made.length) continue;
      const atV = body.faces.map((h, i) => (subs(h, "VERTEX").some((u) => u.IsSame(v)) ? i : -1)).filter((i) => i >= 0);
      const ks = new Set();
      for (const { e, faces } of g.edges) if (b.Contour(e) && subs(e, "VERTEX").some((u) => u.IsSame(v))) keys.get(b.Contour(e)).forEach((k) => ks.add(k));
      for (const x of made) give(x, [`${s.id}/corner(${[...ks].sort().join(",")})`], atV.flatMap((i) => [...body.rec[i].ids]));
    }
    carryModified(b, [body], give, ctx, s.id);
  });
  return Object.assign(shadow(res_, modifiedPairs(b, [body])), { flip: body.flip });
}

/** hollow: kept faces by Modified, inner faces by Generated(face), rims by Generated(edge). t<0 = wall outward */
function shell(ctx, s, body, openFaces) {
  const b = timed("kernel", () => {
    const b = new oc.BRepOffsetAPI_MakeThickSolid();
    b.MakeThickSolidByJoin(body.shape, lst(openFaces.map((i) => body.faces[i])), -s.t, 1e-3, oc.BRepOffset_Mode.BRepOffset_Skin, false, false, oc.GeomAbs_JoinType.GeomAbs_Intersection, false);
    if (!b.IsDone()) throw new Error("kernel: hollow not done");
    return b;
  }, "shell");
  const g = topo(body);
  const res_ = named(b.Shape(), s.id, "shell", (give) => {
    body.faces.forEach((f, i) => {
      const ids = roots(ctx.born, body.rec[i].ids).map((x) => born(ctx, `${s.id}/in(${x})`, [x]));
      for (const x of madeFaces(b, f)) if (!x.IsSame(f)) give(x, ids, [...body.rec[i].thru].map((t) => `${s.id}/in(${t})`));
    });
    carryModified(b, [body], give, ctx, s.id);
    for (const { e, faces } of g.edges) for (const x of madeFaces(b, e)) {
      const rs = [...new Set(faces.flatMap((i) => roots(ctx.born, body.rec[i].ids)))].sort();
      give(x, [born(ctx, `${s.id}/rim(${rs.join("&")})`, rs)]);
    }
  });
  const inner = body.faces.flatMap((f, i) => {
    if (!body.rec[i].atoms) return [];
    const sf = new oc.BRepAdaptor_Surface(f, true);
    if (sf.GetType() !== oc.GeomAbs_SurfaceType.GeomAbs_Plane) return [];
    const n = sf.Plane().Axis().Direction(), sg = (f.Orientation() === oc.TopAbs_Orientation.TopAbs_REVERSED ? -1 : 1) * (sf.Plane().Position().Direct() ? 1 : -1);
    const tr = new oc.gp_Trsf(); tr.SetTranslation(new oc.gp_Vec(-s.t * sg * n.X(), -s.t * sg * n.Y(), -s.t * sg * n.Z()));
    const atoms = body.rec[i].atoms.map((a) => ({ shape: moved(a.shape, tr), ids: new Set(roots(ctx.born, a.ids).map((x) => born(ctx, `${s.id}/in(${x})`, [x]))) }));
    return madeFaces(b, f).filter((x) => !x.IsSame(f)).map((x) => [x, atoms]);
  });
  return Object.assign(shadow(res_, [...modifiedPairs(b, [body]), ...inner]), { flip: body.flip });
}

// ---------------------------------------------------------------- adjacency, logical faces and logical edges
export function topo(body) {
  if (body.topo) return body.topo;
  return timed("adjacency", () => {
    const edgeFaces = new ShapeMap(), edges = [], vertFaces = new ShapeMap();
    body.faces.forEach((f, i) => {
      for (const e of subs(f, "EDGE")) { let l = edgeFaces.get(e); if (!l) { l = []; edgeFaces.set(e, l); edges.push({ e, faces: l }); } l.push(i); }
      for (const v of subs(f, "VERTEX")) { let l = vertFaces.get(v); if (!l) vertFaces.set(v, (l = new Set())); l.add(i); }
    });
    // logical face = kernel faces that touch and carry exactly the same ids (a round wall in two halves is one face)
    const key = body.rec.map((r) => [...r.ids].sort().join("+"));
    const parent = body.faces.map((_, i) => i);
    const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    for (const { faces } of edges) if (options.groupFaces && faces.length === 2 && (key[faces[0]] === key[faces[1]] || (options.rule === "nomerge" && sameSurface(body.faces[faces[0]], body.faces[faces[1]])))) parent[find(faces[0])] = find(faces[1]);
    const groupOf = [], groups = [], at = new Map();
    body.faces.forEach((_, i) => {
      const r = find(i);
      if (!at.has(r)) { at.set(r, groups.length); groups.push({ faces: [], ids: body.rec[i].ids, thru: new Set(), near: new Set() }); }
      const k = at.get(r); groupOf[i] = k; groups[k].faces.push(i);
      if (options.rule === "nomerge") groups[k].ids = new Set([...groups[k].ids, ...body.rec[i].ids]);
      for (const t of body.rec[i].thru) groups[k].thru.add(t);
    });
    for (const { faces } of edges) for (const i of faces) for (const j of faces) if (groupOf[i] !== groupOf[j]) groups[groupOf[i]].near.add(groupOf[j]);
    for (const gr of groups) {
      const around = new Set();
      for (const k of gr.near) { groups[k].ids.forEach((x) => around.add(x)); if (options.transparentBlends) groups[k].thru.forEach((x) => around.add(x)); }
      gr.ids.forEach((x) => around.delete(x));
      gr.around = around;
    }
    return (body.topo = { edges, edgeFaces, vertFaces, groups, groupOf });
  });
}

function sameSurface(a, b) {
  const x = new oc.BRepAdaptor_Surface(a, true), y = new oc.BRepAdaptor_Surface(b, true);
  if (x.GetType() !== y.GetType()) return false;
  if (x.GetType() === oc.GeomAbs_SurfaceType.GeomAbs_Plane) { const p = x.Plane(), q = y.Plane(); return p.Axis().Direction().IsParallel(q.Axis().Direction(), 1e-6) && p.Distance(q.Location()) < 1e-6; }
  if (x.GetType() === oc.GeomAbs_SurfaceType.GeomAbs_Cylinder) { const p = x.Cylinder(), q = y.Cylinder(); return Math.abs(p.Radius() - q.Radius()) < 1e-6 && p.Axis().IsCoaxial(q.Axis(), 1e-6, 1e-6); }
  return false;
}

/** logical edges: all kernel edges between one pair of logical faces that hang together at vertices no third face touches */
export function logicalEdges(body) {
  const t = topo(body);
  if (t.logical) return t.logical;
  return timed("adjacency", () => {
    const pairs = new Map();
    for (const { e, faces } of t.edges) {
      if (faces.length !== 2) continue;
      const g = faces.map((i) => t.groupOf[i]).sort((a, b) => a - b);
      if (g[0] === g[1]) continue;
      (pairs.get(g.join()) ?? pairs.set(g.join(), { g, es: [] }).get(g.join())).es.push(e);
    }
    const out = [];
    for (const { g, es } of pairs.values()) {
      const inner = (v) => [...t.vertFaces.get(v)].every((i) => g.includes(t.groupOf[i]));
      const chains = [];
      for (const e of es) {
        const vs = subs(e, "VERTEX");
        const c = { es: [e], vs: [...vs] };
        for (const j of chains.filter((c) => c.vs.some((u) => vs.some((v) => u.IsSame(v) && inner(v))))) { c.es.push(...j.es); c.vs.push(...j.vs); chains.splice(chains.indexOf(j), 1); }
        chains.push(c);
      }
      for (const c of chains) {
        const ends = new Set();
        for (const v of c.vs) for (const i of t.vertFaces.get(v)) if (!g.includes(t.groupOf[i])) { body.rec[i].ids.forEach((x) => ends.add(x)); if (options.transparentBlends) body.rec[i].thru.forEach((x) => ends.add(x)); }
        for (const k of g) t.groups[k].ids.forEach((x) => ends.delete(x));
        out.push({ es: c.es, g, ids: g.map((k) => t.groups[k].ids), ends });
      }
    }
    return (t.logical = out);
  });
}

// ---------------------------------------------------------------- orientation (topology, not position)
// Every face's boundary runs with the material on a fixed side, so "from which neighbour to which" is a fact of the
// B-rep. It tells apart the two lines where a cylinder cuts a plane, which have the same two faces and the same ends.
const FWD = () => oc.TopAbs_Orientation.TopAbs_FORWARD;
function orientedEdges(face) {
  const ex = new oc.TopExp_Explorer(face, S.TopAbs_EDGE, S.TopAbs_SHAPE), out = [];
  for (; ex.More(); ex.Next()) {
    const e = ex.Current(), ev = new oc.TopExp_Explorer(e, S.TopAbs_VERTEX, S.TopAbs_SHAPE);
    let from = null, to = null;
    for (; ev.More(); ev.Next()) { const v = ev.Current(); if (v.Orientation() === FWD()) from = oc.TopoDS.Vertex(v); else to = oc.TopoDS.Vertex(v); }
    out.push({ e: oc.TopoDS.Edge(e), from, to });
  }
  return out;
}
/** ids at the start and at the end of a logical edge, walking it as face group `ga` does */
function direction(body, t, le, ga) {
  const uses = [];
  for (const i of t.groups[ga].faces) for (const u of orientedEdges(body.faces[i])) if (le.es.some((e) => e.IsSame(u.e))) uses.push(u);
  const starts = uses.map((u) => u.from).filter((v) => v && !uses.some((w) => w.to?.IsSame(v)));
  const ends = uses.map((u) => u.to).filter((v) => v && !uses.some((w) => w.from?.IsSame(v)));
  const idsAt = (vs) => { const o = new Set(); for (const v of vs) for (const i of t.vertFaces.get(v)) if (!le.g.includes(t.groupOf[i])) body.rec[i].ids.forEach((x) => o.add(x)); return [...o].sort(); };
  const d = { from: idsAt(starts), to: idsAt(ends) };
  return body.flip ? { from: d.to, to: d.from } : d; // an in-place mirror reverses every walk; the step says it is a mirror
}
/** the order of a face's neighbours round its boundary, as a canonical cyclic word */
function cycle(body, t, g) {
  const self = t.groups.indexOf(g), words = [];
  const todo = g.faces.flatMap((i) => orientedEdges(body.faces[i])).filter((u) => (t.edgeFaces.get(u.e) ?? []).some((j) => t.groupOf[j] !== self));
  while (todo.length) {
    const loop = [todo.shift()];
    for (;;) { const last = loop[loop.length - 1]; const k = todo.findIndex((u) => last.to && u.from?.IsSame(last.to)); if (k < 0) break; loop.push(...todo.splice(k, 1)); }
    let w = loop.map((u) => (t.edgeFaces.get(u.e) ?? []).filter((j) => t.groupOf[j] !== self).map((j) => [...body.rec[j].ids].sort().join("+"))[0]);
    w = w.filter((x, i) => w.length === 1 || x !== w[(i + w.length - 1) % w.length]);
    if (body.flip) w.reverse();
    words.push(w.map((_, i) => [...w.slice(i), ...w.slice(0, i)].join(">")).sort()[0] ?? "");
  }
  return words.sort().join(" / ");
}

// ---------------------------------------------------------------- references (plain JSON, no coordinates)
const meets = (a, b) => a.some((x) => b.has(x));
const same = (a, set) => a.length === set.size && a.every((x) => set.has(x));
export const allGroups = (model) => Object.entries(model.bodies).flatMap(([bid, body]) => topo(body).groups.map((g, k) => ({ bid, body, g, k })));
const allLogicalEdges = (model) => Object.entries(model.bodies).flatMap(([bid, body]) => logicalEdges(body).map((e) => ({ bid, body, ...e })));

/** what a step stores when a person picks face index `i` of body `bid` */
export function pickFace(model, bid, i) {
  const t = topo(model.bodies[bid]), g = t.groups[t.groupOf[i]];
  const ids = roots(model.born, g.ids);
  const others = new Set();
  let split = false;
  for (const c of allGroups(model)) if (c.g !== g && meets(ids, c.g.ids)) { split = true; c.g.around.forEach((x) => others.add(x)); }
  return { kind: "face", had: [...g.ids], ids, around: [...g.around].sort(), only: split ? [...g.around].filter((x) => !others.has(x)).sort() : [], split, ...(options.oriented && split ? { cycle: cycle(model.bodies[bid], t, g) } : {}) };
}

/** -> {status:"one"|"gone"|"ambiguous", hits:[{bid,g}], auto?, note?}; "many" consumers ask for all hits */
export function resolveFace(model, ref) {
  const r = resolveFace_(model, ref);
  // rule "flag" (the report's proposal): ask when the found face holds an id that was not there at the pick
  if (options.rule === "flag" && r.status === "one" && [...r.hits[0].g.ids].some((x) => !ref.had.includes(x))) return { ...r, status: "ambiguous", note: "picked up ids" };
  return r;
}
function resolveFace_(model, ref) {
  const all = allGroups(model);
  return timed("resolve", () => {
    const cands = all.filter((c) => meets(ref.ids, c.g.ids));
    const out = (status, hits, extra = {}) => ({ status, hits, ...extra });
    if (!cands.length) return out("gone", [], { note: ref.ids.map((x) => (model.consumed.has(x) ? `${x} consumed by ${model.consumed.get(x)}` : `${x} never born`)).join(", ") });
    if (ref.split) {
      if (options.exactFirst) { const ex = cands.filter((c) => same(ref.around, c.g.around)); if (ex.length === 1) return out("one", ex); }
      const byCycle = (m) => { if (!ref.cycle) return null; const x = m.filter((c) => cycle(c.body, topo(c.body), c.g) === ref.cycle); return x.length === 1 ? x : null; };
      if (!ref.only.length) { const x = byCycle(cands); return x ? out("one", x) : out("ambiguous", cands); }
      const m = cands.filter((c) => meets(ref.only, c.g.around));
      if (m.length === 1) return out("one", m);
      if (!m.length) return out("gone", [], { note: "the picked piece is gone (no remaining piece touches its own neighbours)" });
      const x = byCycle(m); return x ? out("one", x) : out("ambiguous", m);
    }
    if (cands.length === 1) return out("one", cands);
    if (!options.vote) return out("ambiguous", cands); // tightening: never choose among several holders by neighbours
    const votes = new Set();
    for (const w of ref.around) { const who = cands.filter((c) => c.g.around.has(w)); if (who.length === 1) votes.add(who[0]); }
    return votes.size === 1 ? out("one", [...votes], { auto: true }) : out("ambiguous", cands);
  });
}

export function pickEdge(model, bid, le /* one entry of logicalEdges(body) */) {
  const a = roots(model.born, le.ids[0]), b = roots(model.born, le.ids[1]);
  const sameFaces = allLogicalEdges(model).filter((c) => edgeBetween(c, a, b));
  const others = new Set();
  let split = false;
  for (const c of sameFaces) if (!(c.bid === bid && c.es[0].IsSame(le.es[0]))) { split = true; c.ends.forEach((x) => others.add(x)); }
  const ref = { kind: "edge", a, b, ends: [...le.ends].sort(), only: split ? [...le.ends].filter((x) => !others.has(x)).sort() : [], split };
  if (options.oriented && split) {
    const body = model.bodies[bid], t = topo(body);
    const ga = meets(a, t.groups[le.g[0]].ids) && meets(b, t.groups[le.g[1]].ids) ? 0 : 1;
    Object.assign(ref, direction(body, t, le, le.g[ga]));
    ref.faceA = pickFace(model, bid, t.groups[le.g[ga]].faces[0]); // which PIECE of a split face the edge is on
    ref.faceB = pickFace(model, bid, t.groups[le.g[1 - ga]].faces[0]);
  }
  return ref;
}
/** is the candidate on the same PIECE of each split face as the pick was */
function samePieces(c, ref) {
  const g = topo(c.body).groups, on = (fr, x) => !fr?.split || !fr.only.length || meets(fr.only, x.around);
  return (meets(ref.a, c.ids[0]) && on(ref.faceA, g[c.g[0]]) && on(ref.faceB, g[c.g[1]])) || (meets(ref.a, c.ids[1]) && on(ref.faceA, g[c.g[1]]) && on(ref.faceB, g[c.g[0]]));
}
/** drop candidates that run the opposite way */
function narrow(cands, ref) {
  return cands.filter((c) => {
    const t = topo(c.body);
    const ways = [];
    if (meets(ref.a, c.ids[0]) && meets(ref.b, c.ids[1])) ways.push(0);
    if (meets(ref.b, c.ids[0]) && meets(ref.a, c.ids[1])) ways.push(1);
    return ways.some((k) => {
      if (!ref.from || ref.from.join() === ref.to.join()) return true;
      const d = direction(c.body, t, c, c.g[k]), has = (x, y) => x.some((v) => y.includes(v));
      return !(has(d.from, ref.to) && has(d.to, ref.from) && !has(d.from, ref.from) && !has(d.to, ref.to));
    });
  });
}
const edgeBetween = (c, a, b) => (meets(a, c.ids[0]) && meets(b, c.ids[1])) || (meets(b, c.ids[0]) && meets(a, c.ids[1]));

export function resolveEdge(model, ref) {
  const all = allLogicalEdges(model);
  return timed("resolve", () => {
    const cands = all.filter((c) => edgeBetween(c, ref.a, ref.b));
    const out = (status, hits, extra = {}) => ({ status, hits, ...extra });
    if (!cands.length) return out("gone", []);
    if (ref.split) {
      let near_ = ref.from ? narrow(cands, ref) : cands;
      // the face pieces are a preference: if none fits (the faces joined up again) only the edge's own distinctive ends may still decide
      if (ref.from) { const p = near_.filter((c) => samePieces(c, ref)); near_ = p.length ? p : ref.only.length ? near_ : []; }
      if (!near_.length) return out("gone", []);
      const exact = near_.filter((c) => same(ref.ends, c.ends));
      if (exact.length === 1) return out("one", exact);
      if (!ref.only.length) return ref.from && near_.length === 1 && ref.from.join() !== ref.to.join() ? out("one", near_) : out("ambiguous", near_);
      const m = near_.filter((c) => meets(ref.only, c.ends));
      return m.length === 1 ? out("one", m) : m.length ? out("ambiguous", m) : out("gone", []);
    }
    return cands.length === 1 ? out("one", cands) : out("many", cands);
  });
}

// ---------------------------------------------------------------- the document
const rot = (deg, axis = [0, 0, 1], at = [0, 0, 0]) => { const t = new oc.gp_Trsf(); t.SetRotation(new oc.gp_Ax1(P(at), new oc.gp_Dir(...axis)), (deg * Math.PI) / 180); return t; };
const move = (d) => { const t = new oc.gp_Trsf(); t.SetTranslation(new oc.gp_Vec(...d)); return t; };
export const say = (e) => { if (e instanceof Error && !(e instanceof WebAssembly.Exception)) return e.message; try { return "kernel: " + oc.getExceptionMessage(e); } catch { return "kernel exception " + e; } };

function run(ctx, s) {
  const B = ctx.bodies;
  const apply = (solid) => { // extrude/loft/sweep: a new body, or added to / cut from one
    ctx.tools[s.id] = solid;
    if (!s.mode || s.mode === "new") B[s.id] = solid; else B[s.body] = boolean(ctx, s.id, s.mode, B[s.body], [solid]);
  };
  const need = (ref) => {
    const r = resolveFace(ctx, ref);
    if (r.status !== "one") throw new Loud(`${s.id}: face ${ref.ids.join("+")} is ${r.status}${r.note ? " (" + r.note + ")" : ""}`);
    return r.hits[0];
  };
  switch (s.op) {
    case "extrude": return apply(extrudeSolid(ctx, s));
    case "loft": return apply(loftSolid(ctx, s));
    case "sweep": return apply(sweepSolid(ctx, s));
    case "combine": return void (B[s.body] = boolean(ctx, s.id, s.kind, B[s.body], s.tools.map((id) => { const t = B[id]; delete B[id]; return t; })));
    case "unify": return void (B[s.body] = unify(ctx, s.id, B[s.body]));
    case "rotate": return void (B[s.body] = transform(ctx, s.id, B[s.body], rot(s.angle, s.axis, s.centre)));
    case "translate": return void (B[s.body] = transform(ctx, s.id, B[s.body], move(s.d)));
    case "mirror": { // in place, about a plane through `at` with normal `n`
      const t = new oc.gp_Trsf(); t.SetMirror(new oc.gp_Ax2(P(s.at ?? [0, 0, 0]), new oc.gp_Dir(...s.n)));
      const was = B[s.body].flip; B[s.body] = transform(ctx, s.id, B[s.body], t); B[s.body].flip = !was; return;
    }
    case "linear": { // copies of an earlier extrude, keyed by grid place (i,j), never by a flat index
      const src = ctx.tools[s.source], copies = [];
      for (let i = 0; i < s.n; i++) for (let j = 0; j < (s.n2 ?? 1); j++) {
        if (!i && !j) continue;
        const c = transform(ctx, s.id, src, move([0, 1, 2].map((k) => i * s.d[k] + j * (s.d2?.[k] ?? 0))));
        const inst = (ids) => new Set([...ids].map((x) => `${s.id}@(${i},${j})[${x}]`));
        c.rec = c.rec.map((r) => ({ ids: inst(r.ids), thru: new Set(), ...(r.atoms ? { atoms: r.atoms.map((a) => ({ shape: a.shape, ids: inst(a.ids) })) } : {}) }));
        copies.push(c);
      }
      return void (B[s.body] = boolean(ctx, s.id, s.mode ?? "fuse", B[s.body], copies));
    }
    case "pushpull": { const h = need(s.ref); return void (B[h.bid] = pushPull(ctx, s, h.body, h.g)); }
    case "fillet": case "chamfer": {
      const picked = [];
      let bid = s.body;
      for (const { key, ref } of s.edges) {
        const r = resolveEdge(ctx, ref);
        if (r.status !== "one" && r.status !== "many") throw new Loud(`${s.id}: edge ${ref.a.join("+")} | ${ref.b.join("+")} is ${r.status}`);
        bid = r.hits[0].bid;
        picked.push({ key, edges: r.hits.flatMap((h) => h.es) });
      }
      return void (B[bid] = blend(ctx, s, B[bid], picked));
    }
    case "shell": {
      const open = s.open.map((ref) => { // openings act on many: a face picked whole and now in pieces opens all of them
        const r = resolveFace(ctx, ref);
        if (r.status === "one" || (r.status === "ambiguous" && !ref.split)) return r.hits;
        throw new Loud(`${s.id}: opening ${ref.ids.join("+")} is ${r.status}`);
      }).flat();
      const bid = open[0].bid;
      return void (B[bid] = shell(ctx, s, B[bid], open.flatMap((h) => h.g.faces)));
    }
    default: throw new Error("unknown op " + s.op);
  }
}

/** the whole document from nothing */
export function build(doc) {
  const ctx = { bodies: {}, tools: {}, born: new Map(), consumed: new Map(), errors: {} };
  for (const s of doc) try { run(ctx, s); } catch (e) { ctx.errors[s.id] = say(e); }
  return ctx;
}

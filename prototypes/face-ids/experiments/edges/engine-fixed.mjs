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
export const options = { oneEndForeign: false, transparentBlends: true, exactFirst: false, oriented: false, groupFaces: true };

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

function carryRails(b, inputs) {
  const out = [];
  for (const t of inputs) for (const r of t.rails ?? []) {
    const m = list(b.Modified(r.e));
    if (!m.length && b.IsDeleted(r.e)) continue;
    for (const g of m.length ? m : [r.e]) if (g.ShapeType() === S.TopAbs_EDGE) out.push({ id: r.id, e: oc.TopoDS.Edge(g) });
  }
  return out;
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

// ---------------------------------------------------------------- operations
function extrudeSolid(ctx, s) {
  const plane = s.plane ?? "XY";
  const prof = profile(s.sketch, plane, s.at ?? 0, s.id);
  const holes = (s.holes ?? []).map((h) => profile(h, plane, s.at ?? 0, s.id));
  for (const h of holes) prof.elements.push(...h.elements);
  const n = NORMAL[plane];
  const b = timed("kernel", () => new oc.BRepPrimAPI_MakePrism(faceOf(prof.wire, holes.map((h) => h.wire)), new oc.gp_Vec(n[0] * s.h, n[1] * s.h, n[2] * s.h), false, true), "extrude");
  const rails = [];
  prof.elements.forEach(({ el, edge }, k) => {
    const v = orientedEdges(oc.TopoDS.Face(faceOf(prof.wire, holes.map((h) => h.wire))), edge);
    for (const g of v) for (const x of list(b.Generated(g))) if (x.ShapeType() === S.TopAbs_EDGE) rails.push({ id: `${s.id}/rail(${el.id}.${k})`, e: oc.TopoDS.Edge(x) });
  });
  return Object.assign(named(b.Shape(), s.id, "extrude", (give) => {
    for (const { el, edge } of prof.elements) for (const g of list(b.Generated(edge))) give(g, elIds(s.id, el));
    subs(b.FirstShape(), "FACE").forEach((f) => give(f, [`${s.id}/start`]));
    subs(b.LastShape(), "FACE").forEach((f) => give(f, [`${s.id}/end`]));
  }), { rails });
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
    b.SetArguments(lst([a.shape])); b.SetTools(lst(tools.map((t) => t.shape))); b.Build(); b.SimplifyResult(true, true, 0.001);
    return b;
  }, "boolean");
  return Object.assign(named(b.Shape(), step, "boolean", (give) => carryModified(b, [a, ...tools], give, ctx, step)), { flip: a.flip, rails: carryRails(b, [a, ...tools]) });
}

/** unify on its own: the history object is not callable in this build, so a fuse with nothing, then SimplifyResult */
function unify(ctx, step, a) {
  const b = timed("kernel", () => {
    const b = new oc.BRepAlgoAPI_Fuse(); const c = new oc.TopoDS_Compound(); new oc.TopoDS_Builder().MakeCompound(c);
    b.SetArguments(lst([a.shape])); b.SetTools(lst([c])); b.Build(); b.SimplifyResult(true, true, 0.001); return b;
  }, "unify");
  return Object.assign(named(b.Shape(), step, "unify", (give) => carryModified(b, [a], give, ctx, step)), { flip: a.flip, rails: carryRails(b, [a]) });
}

function transform(ctx, step, a, trsf) {
  const b = timed("kernel", () => new oc.BRepBuilderAPI_Transform(a.shape, trsf, true), "transform");
  return Object.assign(named(b.Shape(), step, "transform", (give) => a.faces.forEach((f, i) => give(b.ModifiedShape(f), a.rec[i].ids, a.rec[i].thru))), { flip: a.flip, rails: (a.rails ?? []).map((r) => ({ id: r.id, e: oc.TopoDS.Edge(b.ModifiedShape(r.e)) })) });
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
  return Object.assign(named(b.Shape(), s.id, "blend", (give) => {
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
  }), { flip: body.flip, rails: carryRails(b, [body]) });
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
  return Object.assign(named(b.Shape(), s.id, "shell", (give) => {
    body.faces.forEach((f, i) => {
      const ids = roots(ctx.born, body.rec[i].ids).map((x) => born(ctx, `${s.id}/in(${x})`, [x]));
      for (const x of madeFaces(b, f)) if (!x.IsSame(f)) give(x, ids, [...body.rec[i].thru].map((t) => `${s.id}/in(${t})`));
    });
    carryModified(b, [body], give, ctx, s.id);
    for (const { e, faces } of g.edges) for (const x of madeFaces(b, e)) {
      const rs = [...new Set(faces.flatMap((i) => roots(ctx.born, body.rec[i].ids)))].sort();
      give(x, [born(ctx, `${s.id}/rim(${rs.join("&")})`, rs)]);
    }
  }), { flip: body.flip });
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
    for (const { faces } of edges) if (options.groupFaces && faces.length === 2 && key[faces[0]] === key[faces[1]]) parent[find(faces[0])] = find(faces[1]);
    const groupOf = [], groups = [], at = new Map();
    body.faces.forEach((_, i) => {
      const r = find(i);
      if (!at.has(r)) { at.set(r, groups.length); groups.push({ faces: [], ids: body.rec[i].ids, thru: new Set(), near: new Set() }); }
      const k = at.get(r); groupOf[i] = k; groups[k].faces.push(i);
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
function orientedEdges(face, only) {
  if (only) { const ev = new oc.TopExp_Explorer(only, S.TopAbs_VERTEX, S.TopAbs_SHAPE); for (; ev.More(); ev.Next()) if (ev.Current().Orientation() === FWD()) return [oc.TopoDS.Vertex(ev.Current())]; return []; }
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
  return { kind: "face", ids, around: [...g.around].sort(), only: split ? [...g.around].filter((x) => !others.has(x)).sort() : [], split, ...(options.oriented && split ? { cycle: cycle(model.bodies[bid], t, g) } : {}) };
}

/** -> {status:"one"|"gone"|"ambiguous", hits:[{bid,g}], auto?, note?}; "many" consumers ask for all hits */
export function resolveFace(model, ref) {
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
    const votes = new Set();
    for (const w of ref.around) { const who = cands.filter((c) => c.g.around.has(w)); if (who.length === 1) votes.add(who[0]); }
    return votes.size === 1 ? out("one", [...votes], { auto: true }) : out("ambiguous", cands);
  });
}

// ---- FIX: one rule for every edge reference. It stores, always: the two faces, the faces at the start and at the end
// walking face a, the face pieces, and which end of which tool seam ("rail") the edge sits on.
const stepOf = (id) => id.split("/")[0];
const edgeBetween = (c, a, b) => (meets(a, c.ids[0]) && meets(b, c.ids[1])) || (meets(b, c.ids[0]) && meets(a, c.ids[1]));
function railMarks(body, c) {
  const t = topo(body), vs = c.es.flatMap((e) => subs(e, "VERTEX")), out = new Set();
  for (const r of body.rails ?? []) {
    if (!(t.edgeFaces.get(r.e) ?? []).some((i) => c.g.includes(t.groupOf[i]))) continue;
    let from, to;
    const ev = new oc.TopExp_Explorer(r.e, S.TopAbs_VERTEX, S.TopAbs_SHAPE);
    for (; ev.More(); ev.Next()) { const v = ev.Current(); if (v.Orientation() === FWD()) from = oc.TopoDS.Vertex(v); else to = oc.TopoDS.Vertex(v); }
    if (r.e.Orientation() !== FWD()) [from, to] = [to, from]; // the curve's own direction = the tool's direction
    if (from && vs.some((v) => v.IsSame(from))) out.add(r.id + "<");
    if (to && vs.some((v) => v.IsSame(to))) out.add(r.id + ">");
  }
  return [...out].sort();
}
export function pickEdge(model, bid, le) {
  const a0 = roots(model.born, le.ids[0]), b0 = roots(model.born, le.ids[1]);
  const body = model.bodies[bid], t = topo(body);
  const ga = meets(a0, t.groups[le.g[0]].ids) ? 0 : 1; // face a is le.g[ga]
  const split = allLogicalEdges(model).filter((c) => edgeBetween(c, a0, b0)).length > 1;
  return {
    kind: "edge", a: ga ? b0 : a0, b: ga ? a0 : b0, ends: [...le.ends].sort(), split,
    ...direction(body, t, le, le.g[ga]), rails: railMarks(body, le),
    steps: [...new Set([...Object.values(model.bodies).flatMap((x) => x.rec.flatMap((r) => [...r.ids])), ...model.consumed.keys()].map(stepOf))].sort(), // steps that existed at the pick
    faceA: pickFace(model, bid, t.groups[le.g[ga]].faces[0]), faceB: pickFace(model, bid, t.groups[le.g[1 - ga]].faces[0]),
  };
}
/** boundary of a logical face as closed chains of edge uses, in the face's own walking order */
function loops(body, t, gi) {
  const g = t.groups[gi];
  const todo = g.faces.flatMap((i) => orientedEdges(body.faces[i])).filter((u) => (t.edgeFaces.get(u.e) ?? []).some((j) => t.groupOf[j] !== gi));
  const out = [];
  while (todo.length) {
    const loop = [todo.shift()];
    for (;;) { const last = loop[loop.length - 1]; const k = todo.findIndex((u) => last.to && u.from?.IsSame(last.to)); if (k < 0) break; loop.push(...todo.splice(k, 1)); }
    out.push(loop);
  }
  return out;
}
/** from piece `start`, go along one of its two faces, forward (dir 1) or backward (-1) along the edge's own direction,
 *  across gaps made only by OTHER steps than those of the two faces, collecting further pieces of the same pair. */
function walk(start, side, dir, sibs, stop, own) {
  const body = start.c.body, t = topo(body), gi = start.c.g[side === 0 ? start.k : 1 - start.k];
  const step = dir * (side === 0 ? 1 : -1) * (body.flip ? -1 : 1);
  const has = (x, e) => x.c.es.some((y) => y.IsSame(e));
  const found = [];
  for (const loop of loops(body, t, gi)) {
    const n = loop.length, at = (i) => loop[((i % n) + n) % n];
    let i = loop.findIndex((u) => has(start, u.e)); if (i < 0) continue;
    for (let m = 0; m < n && has(start, at(i).e); m++) i += step;
    let cur = start;
    for (let m = 0; m < n; m++, i += step) {
      const u = at(i);
      if (has(cur, u.e)) continue;
      if (has(start, u.e)) break;
      const p = sibs.find((x) => x.c.body === body && has(x, u.e));
      if (p) { found.push(p); cur = p; if (stop.includes(p)) return { found, hit: true }; continue; }
      const across = (t.edgeFaces.get(u.e) ?? []).filter((j) => t.groupOf[j] !== gi).flatMap((j) => [...body.rec[j].ids]);
      if (across.some((x) => own.has(stepOf(x)))) break;
    }
    break;
  }
  return { found, hit: false };
}
export function resolveEdge(model, ref) {
  const all = allLogicalEdges(model);
  return timed("resolve", () => {
    const out = (status, hits, extra = {}) => ({ status, hits, ...extra });
    const pair = all.filter((c) => edgeBetween(c, ref.a, ref.b));
    if (!pair.length) return out("gone", []);
    const present = new Set(Object.values(model.bodies).flatMap((b) => b.rec.flatMap((r) => [...r.ids])));
    // an end is released when the steps that made its faces are no longer there at all (not merely swallowed)
    const released = (ids) => ids.length > 0 && ids.every((x) => !present.has(x) && !model.consumed.has(x));
    const overlap = (stored, now) => (stored.length ? stored.some((x) => now.includes(x)) : !now.length);
    const own = new Set([...ref.a, ...ref.b].map(stepOf));
    // every way of laying the reference on a candidate (which of its faces is "a"), minus those on the other seam end
    const sibs = [];
    for (const c of pair) {
      const marks = railMarks(c.body, c);
      const against = ref.rails.some((m) => !marks.includes(m) && marks.includes(m.slice(0, -1) + (m.endsWith("<") ? ">" : "<")));
      if (against) continue;
      for (const k of [0, 1]) {
        if (!meets(ref.a, c.ids[k]) || !meets(ref.b, c.ids[1 - k])) continue;
        const d = direction(c.body, topo(c.body), c, c.g[k]);
        sibs.push({ c, k, d, marks, f: overlap(ref.from, d.from), t: overlap(ref.to, d.to) });
      }
    }
    if (!sibs.length) return out("gone", []);
    const g_ = (x) => topo(x.c.body).groups;
    const onPiece = (x) => [[ref.faceA, x.k], [ref.faceB, 1 - x.k]].every(([fr, k]) => !fr.split || !fr.only.length || meets(fr.only, g_(x)[x.c.g[k]].around));
    const prefer = (l) => { if (l.length < 2) return l; const rail = l.filter((x) => ref.rails.some((m) => x.marks.includes(m))); if (rail.length === 1) return rail; const p = l.filter(onPiece); return p.length === 1 ? p : l; };
    const uniq = (l) => [...new Set(l.map((x) => x.c))];
    const amb = (l, why) => out("ambiguous", uniq(l), { why });
    const closed = !ref.from.length && !ref.to.length;
    if (closed) { // a loop with no end faces
      const whole = prefer(sibs.filter((x) => x.f && x.t));
      if (uniq(whole).length === 1) return out("one", uniq(whole));
      if (whole.length) return amb(whole, "loop: several whole");
      return !ref.split && uniq(sibs).length ? out(uniq(sibs).length === 1 ? "one" : "many", uniq(sibs)) : amb(sibs, "loop: pieces of a split loop");
    }
    const fr = released(ref.from), tr = released(ref.to);
    const heads = sibs.filter((x) => x.f), tails = sibs.filter((x) => x.t);
    let full = sibs.filter((x) => (x.f || fr) && (x.t || tr));
    if (fr && tr && uniq(sibs).length > 1) return amb(sibs, "both ends released");
    full = prefer(full);
    if (uniq(full).length > 1) return amb(full, "several with both ends");
    if (full.length) {
      const x = full[0];
      // a released end has no face to stop at, so further pieces beyond it cannot be told from a neighbour edge
      for (const [rel, dir] of [[tr && !x.t, 1], [fr && !x.f, -1]]) if (rel) for (const side of [0, 1]) if (walk(x, side, dir, sibs, [], own).found.length) return amb(sibs, "pieces beyond a released end");
      return out("one", [x.c]);
    }
    const hs = prefer(heads), ts = prefer(tails);
    if (hs.length > 1 || ts.length > 1) return amb([...hs, ...ts], "several heads or tails");
    const head = hs[0], tail = ts[0];
    if (head && tail) { // split: every piece between the two, found by walking a face they share
      for (const side of [0, 1]) { const w = walk(head, side, 1, sibs, [tail], own); if (w.hit) return out("many", uniq([head, ...w.found])); }
      return amb([head, tail], "two pieces, walk fails");
    }
    const one = head ?? tail;
    if (one) { // shortened: only if the lost end is now made by another step, and no further piece is in reach
      const now = head ? one.d.to : one.d.from;
      // "new cut" = a step added after the pick. A feature that was already there and moved cannot be told from a swallowed one.
      const cut = now.length && now.every((x) => (options.oneEndForeign ? !own.has(stepOf(x)) : !ref.steps.includes(stepOf(x))));
      const more = [0, 1].some((side) => walk(one, side, head ? 1 : -1, sibs, [], own).found.length);
      return cut && !more ? out("one", [one.c], { why: "shortened: one end" }) : amb(sibs, !cut ? "one end, lost end not a new cut" : "one end, more pieces in reach");
    }
    const inner = sibs.filter((x) => x.d.from.length && x.d.to.length && [...x.d.from, ...x.d.to].every((v) => !own.has(stepOf(v)) && !ref.from.includes(v) && !ref.to.includes(v)));
    return inner.length ? amb(inner, "no end matches, middle piece?") : out("gone", [], { why: "no end matches" });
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
        c.rails = c.rails.map((r) => ({ ...r, id: `${s.id}@(${i},${j})[${r.id}]` }));
        c.rec = c.rec.map((r) => ({ ids: new Set([...r.ids].map((x) => `${s.id}@(${i},${j})[${x}]`)), thru: new Set() }));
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

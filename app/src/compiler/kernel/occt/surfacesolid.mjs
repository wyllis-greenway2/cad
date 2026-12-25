// An exact solid from the faces the file doctor recognised in a mesh (`dec_mesh_restore`): each face is made on its true surface, bounded by the lines and circles where it meets the next, and the faces are sewn.
// Throws when a boundary is neither a line nor a circle, or the result is not a valid solid near the mesh's volume: the caller says so, and the mesh stays as it was.
import { getOC, cast, measureVolume, measureArea, makeBSplineApproximation } from "replicad";
import { restore, volume } from "../../meshrestore/restore.ts";
import { mergedShells } from "../../meshrestore/merge.ts";
import { withCavity } from "./topo.mjs";

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(a[0], a[1], a[2]), unit = (a) => mul(a, 1 / (len(a) || 1));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

const MOST_FACES = 6000; // (as an import allows, `importfile.ts`)

/** The point of the surface nearest `p`. */
function onto(s, p) {
  const d = sub(p, s.o);
  if (s.type === "plane") return sub(p, mul(s.a, dot(d, s.a) / dot(s.a, s.a)));
  if (s.type === "sphere") return add(s.o, mul(unit(d), s.r));
  const h = dot(d, s.a), side = sub(d, mul(s.a, h));
  if (s.type === "cylinder") return add(add(s.o, mul(s.a, h)), mul(unit(side), s.r));
  if (s.type === "torus") { const spine = add(s.o, mul(unit(side), s.r)); return add(spine, mul(unit(sub(p, spine)), s.small)); }
  const along = Math.max(0, h * Math.cos(s.half) + len(side) * Math.sin(s.half)); // (a cone: along its slant from the apex)
  return add(s.o, add(mul(s.a, along * Math.cos(s.half)), mul(unit(side), along * Math.sin(s.half))));
}

/** The circle all the points lie on, about an axis one of the two surfaces gives; null when there is none. */
function circleOf(pts, one, two, tol) {
  const axes = [];
  for (const [s, t] of [[one, two], [two, one]]) {
    if (s.type === "cylinder" || s.type === "cone" || s.type === "torus") axes.push([s.o, s.a]);
    if (s.type === "sphere" && t.type === "plane") axes.push([s.o, t.a]);
    if (s.type === "sphere" && t.type !== "plane" && t.a) axes.push([s.o, t.a]);
  }
  for (const [o, a] of axes) {
    const at = pts.map((p) => { const d = sub(p, o), h = dot(d, a); return { h, r: len(sub(d, mul(a, h))) }; });
    const h = at.reduce((s, q) => s + q.h, 0) / at.length, r = at.reduce((s, q) => s + q.r, 0) / at.length;
    if (r > tol && at.every((q) => Math.abs(q.h - h) <= tol && Math.abs(q.r - r) <= tol)) return { c: add(o, mul(a, h)), a, r };
  }
  return null;
}

// A mesh keeps its corners to seven figures, so a fitted radius of 3 comes out as 3.00000007 and an axis through 0 passes it by as much. Faces that should run into each other then only nearly do, and the
// kernel cannot resize or move them. The numbers are rounded to 0.00001 mm, and an axis that is as good as square to the world is made so.
// Within 0.00003 of a whole thousandth it is that thousandth: two arcs of one circle fitted apart (radius 49 and 49.00001) made a part the kernel could not push or pull
const round = (x) => { const whole = Math.round(x * 1000) / 1000; return Math.abs(x - whole) < 3e-5 ? whole : Math.round(x * 1e5) / 1e5; };
const squared = (a) => { const k = a.findIndex((v) => Math.abs(v) > 1 - 1e-9); return k < 0 ? a : a.map((v, i) => (i === k ? Math.sign(v) : 0)); };
const tidy = (s) => ({ ...s, o: s.o.map(round), ...(s.a ? { a: squared(s.a) } : {}), ...(s.r !== undefined ? { r: round(s.r) } : {}), ...(s.small !== undefined ? { small: round(s.small) } : {}) });

// Where a round face or a circle closes on itself (its seam) is taken the same way for all that share an axis, whichever way each axis points, as a part drawn in the app has them. With each its own, every circle was cut
// into two arcs where two seams met it, and a push / pull of the part did nothing or made a sheet far wider than the part
const seamOf = (a) => { const k = a.reduce((m, v, i) => (Math.abs(v) > Math.abs(a[m]) + 1e-9 ? i : m), 0), c = a[k] < 0 ? mul(a, -1) : a; return unit(cross(c, Math.abs(c[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])); };

/** `vertices` x y z, `triangles` three numbers each, `faces`: { surface, triangles: numbers of the triangles } as `restore` gives them. */
function solidOfSurfaces(vertices, triangles, faces) {
  const oc = getOC();
  const P = [];
  for (let i = 0; i < vertices.length; i += 3) P.push([round(vertices[i]), round(vertices[i + 1]), round(vertices[i + 2])]);
  faces = faces.map((f) => ({ ...f, surface: tidy(f.surface) }));
  const size = Math.hypot(...[0, 1, 2].map((k) => P.reduce((m, p) => Math.max(m, p[k]), -Infinity) - P.reduce((m, p) => Math.min(m, p[k]), Infinity)));
  const tol = Math.max(0.005, size * 2e-4);
  const faceOf = [];
  faces.forEach((f, i) => { for (const t of f.triangles) faceOf[t] = i; });
  const corner = (t, k) => triangles[3 * t + k];
  const touching = P.map(() => new Set());
  faceOf.forEach((f, t) => { for (let k = 0; k < 3; k++) touching[corner(t, k)].add(f); });
  const owner = new Map(); // a directed edge -> its face
  faceOf.forEach((f, t) => { for (let k = 0; k < 3; k++) owner.set(`${corner(t, k)},${corner(t, (k + 1) % 3)}`, f); });
  // a round that runs smoothly into a flat wall is made to do so exactly: fitted a few ten-thousandths of a millimetre wide, the two only nearly met, and a push / pull of the wall did nothing and said nothing
  faceOf.forEach((i, t) => {
    const c = faces[i].surface;
    if (c.type !== "cylinder") return;
    for (let k = 0; k < 3; k++) {
      const j = owner.get(`${corner(t, (k + 1) % 3)},${corner(t, k)}`), w = j === undefined ? null : faces[j].surface;
      if (w?.type !== "plane" || Math.abs(dot(w.a, c.a)) > 1e-6) continue;
      const apart = round(Math.abs(dot(sub(c.o, w.o), w.a)));
      if (apart !== c.r && Math.abs(apart - c.r) < Math.max(0.0002, 5e-4 * c.r)) c.r = apart; // (rounding noise only: a small round made with a slight kink, 0.001 mm off, was forced smooth, and a chamfer beside it then never finished)
    }
  });
  // every corner is put on the surfaces that meet there, to the last figure: the edges are drawn through the corners, and from corners rounded off a circle came out 0.00001 mm from its round (radius 3.99999 for 4),
  // so a part pulled once had two rounds where there was one, and the next pull left faces that could not be drawn
  const on = P.map(() => new Set());
  faceOf.forEach((f, t) => { for (let k = 0; k < 3; k++) on[corner(t, k)].add(faces[f].surface); });
  on.forEach((surfaces, v) => {
    let q = P[v];
    for (let n = 0; n < (surfaces.size > 1 ? 40 : 1); n++) for (const c of surfaces) q = onto(c, q);
    // (and only where they do meet in one point: surfaces that miss each other by a little would drag the corner off, and faces of a tab washer came out wrong)
    if (len(sub(q, P[v])) < tol && [...surfaces].every((c) => len(sub(onto(c, q), q)) < 1e-8)) P[v] = q;
  });

  const pnt = (p) => new oc.gp_Pnt(p[0], p[1], p[2]), dir = (d) => new oc.gp_Dir(d[0], d[1], d[2]);
  const made = new Map(); // a chain of the boundary -> its edge, one for the two faces it parts
  function edgeOf(chain, i, j) {
    const closed = chain[0] === chain.at(-1);
    const forward = chain.join(), back = [...chain].reverse().join();
    const key = closed ? `o${[...new Set(chain)].sort((x, y) => x - y).join()}` : forward < back ? forward : back;
    let e = made.get(key);
    if (e) return e;
    const pts = chain.map((v) => P[v]);
    const circle = circleOf(pts, faces[i].surface, faces[j].surface, tol);
    const along = unit(sub(pts.at(-1), pts[0]));
    if (!circle && (closed || !pts.every((p) => len(cross(sub(p, pts[0]), along)) <= tol))) {
      e = curveEdge(pts, faces[i].surface, faces[j].surface);
    } else if (closed) {
      e = new oc.BRepBuilderAPI_MakeEdge(new oc.gp_Circ(new oc.gp_Ax2(pnt(circle.c), dir(circle.a), dir(seamOf(circle.a))), circle.r)).Edge();
    } else {
      const a = pts[0], b = pts.at(-1);
      if (circle) {
        const mid = pts.length > 2 ? pts[pts.length >> 1] : add(circle.c, mul(unit(sub(mul(add(a, b), 0.5), circle.c)), circle.r));
        // (an arc of the circle with the seam every round on this axis has, run from `a` through `mid` to `b`: made from the three points alone it was measured from `a`, and a pulled corner round did not join up)
        const way = dot(cross(sub(mid, a), sub(b, a)), circle.a) < 0 ? mul(circle.a, -1) : circle.a;
        const full = new oc.gp_Circ(new oc.gp_Ax2(pnt(circle.c), dir(way), dir(seamOf(way))), circle.r);
        // (only where both ends are on the circle to the last figures: an arc made this way ends on the circle, not at the corner, and the outline would not close)
        const on = (p) => { const d = sub(p, circle.c), h = dot(d, unit(circle.a)); return Math.hypot(h, len(sub(d, mul(unit(circle.a), h))) - circle.r) < 1e-8; };
        e = new oc.BRepBuilderAPI_MakeEdge((on(a) && on(b) ? new oc.GC_MakeArcOfCircle(full, pnt(a), pnt(b), true) : new oc.GC_MakeArcOfCircle(pnt(a), pnt(mid), pnt(b))).Value()).Edge();
      } else e = new oc.BRepBuilderAPI_MakeEdge(pnt(a), pnt(b)).Edge();
    }
    made.set(key, e);
    return e;
  }

  /** A boundary that is neither straight nor round (a flat cutting a cone or a cylinder at a slant, as the flats of a nut cut its bevel): a smooth curve through many points that lie on both surfaces. */
  function curveEdge(pts, one, two) {
    // (two surfaces fitted a hair apart, or only touching, have no curve in common: the line midway between them is taken while they are within the tolerance of each other)
    const both = (p) => { let q = p; for (let n = 0; n < 60; n++) q = onto(two, onto(one, q)); const other = onto(one, q); if (len(sub(other, q)) > tol || len(sub(q, p)) > 8 * tol + 0.3 * len(sub(pts[1], pts[0]))) throw new Error("a boundary between two faces could not be followed"); return mul(add(q, other), 0.5); }; // i18n:ok not shown
    const through = [pts[0]];
    for (let k = 1; k < pts.length; k++) {
      for (let n = 1; n < 6; n++) through.push(both(add(pts[k - 1], mul(sub(pts[k], pts[k - 1]), n / 6))));
      through.push(pts[k]);
    }
    return makeBSplineApproximation(through, { tolerance: 1e-6 }).wrapped;
  }

  /** The loops round a face, each a list of edges. */
  function loopsOf(i) {
    const next = new Map();
    for (const t of faces[i].triangles) for (let k = 0; k < 3; k++) {
      const a = corner(t, k), b = corner(t, (k + 1) % 3), other = owner.get(`${b},${a}`);
      if (other !== i) (next.get(a) ?? next.set(a, []).get(a)).push({ b, other });
    }
    const loops = [];
    const junction = (v) => touching[v].size > 2;
    while (next.size) {
      let start = [...next.keys()].find(junction) ?? next.keys().next().value;
      const ring = [];
      let v = start;
      do {
        const out = next.get(v);
        if (!out) throw new Error("the outline of a face does not close"); // i18n:ok not shown
        const step = out.pop();
        if (!out.length) next.delete(v);
        ring.push({ a: v, b: step.b, other: step.other });
        v = step.b;
      } while (v !== start);
      const edges = [];
      let chain = [ring[0].a];
      ring.forEach((s, n) => {
        chain.push(s.b);
        const then = ring[(n + 1) % ring.length];
        if (junction(s.b) || then.other !== s.other || n === ring.length - 1) { edges.push({ edge: edgeOf(chain, i, s.other), length: chain.reduce((sum, p, k) => (k ? sum + len(sub(P[p], P[chain[k - 1]])) : 0), 0) }); chain = [s.b]; }
      });
      loops.push(edges);
    }
    return loops.sort((x, y) => y.reduce((s, e) => s + e.length, 0) - x.reduce((s, e) => s + e.length, 0));
  }

  const wireOf = (edges) => { const w = new oc.BRepBuilderAPI_MakeWire(); for (const e of edges) w.Add(e.edge); return w.Wire(); };
  const solids = []; // (a face with no outline is a whole ball, a body by itself)
  /** The part of the turn the angles lie in: from the end of the widest gap between them, round to its start. */
  const span = (angles) => {
    const a = [...angles].sort((x, y) => x - y);
    let gap = a[0] + 2 * Math.PI - a.at(-1), from = 0;
    for (let n = 1; n < a.length; n++) if (a[n] - a[n - 1] > gap) { gap = a[n] - a[n - 1]; from = n; }
    return [a[from], a[from] + 2 * Math.PI - gap];
  };
  // a ring-shaped round is cut to its stretch of the two turns: two outlines on a ring do not say which side of the tube is meant
  const ringFace = (f) => {
    const s = f.surface, x = seamOf(s.a), y = cross(s.a, x);
    const corners = [...new Set(f.triangles.flatMap((t) => [0, 1, 2].map((k) => corner(t, k))))].map((v) => sub(P[v], s.o));
    const u = corners.map((d) => Math.atan2(dot(d, y), dot(d, x))), v = corners.map((d) => { const h = dot(d, s.a); return Math.atan2(h, len(sub(d, mul(s.a, h))) - s.r); });
    // (all the way round the axis when no outline of it is broken there: the corners alone leave a gap of one facet)
    const whole = loopsOf(faces.indexOf(f)).every((l) => l.length === 1);
    const [u0, u1] = whole ? [0, 2 * Math.PI] : span(u), [v0, v1] = span(v);
    const ring = new oc.BRepPrimAPI_MakeTorus(new oc.gp_Ax2(pnt(s.o), dir(s.a), dir(x)), s.r, s.small);
    const surface = oc.BRep_Tool.Surface(oc.TopoDS.Face(new oc.TopExp_Explorer(ring.Shape(), oc.TopAbs_ShapeEnum.TopAbs_FACE, oc.TopAbs_ShapeEnum.TopAbs_SHAPE).Current()));
    return new oc.BRepBuilderAPI_MakeFace(surface, u0, u1, v0, v1, 1e-6).Face();
  };
  // a ball's poles and seam are turned away from the face: an outline through a pole makes a face the kernel finds fault with
  const awayFrom = (s, f) => {
    const toward = unit(f.triangles.reduce((m, t) => add(m, sub(P[corner(t, 0)], s.o)), [0, 0, 0]));
    return new oc.gp_Ax3(pnt(s.o), dir(unit(cross(toward, Math.abs(toward[0]) < 0.6 ? [1, 0, 0] : [0, 1, 0]))), dir(mul(toward, -1)));
  };
  const surfaceOf = (s, f) => {
    const ax = () => new oc.gp_Ax3(pnt(s.o), dir(s.a), dir(seamOf(s.a)));
    if (s.type === "cylinder") return new oc.Geom_CylindricalSurface(ax(), s.r);
    if (s.type === "cone") return new oc.Geom_ConicalSurface(ax(), s.half, 0);
    if (s.type === "sphere") return new oc.Geom_SphericalSurface(awayFrom(s, f), s.r);
    throw new Error(`no face for a ${s.type}`); // i18n:ok not shown
  };

  // a cylinder or cone all the way round, between two circles square to its axis, is made from its two turns as a ring is, its seam a straight line
  const bandFace = (f) => {
    const s = f.surface, loops = loopsOf(faces.indexOf(f));
    if ((s.type !== "cylinder" && s.type !== "cone") || loops.length !== 2 || loops.some((l) => l.length !== 1)) return null;
    const corners = [...new Set(f.triangles.flatMap((t) => [0, 1, 2].map((k) => corner(t, k))))].map((v) => dot(sub(P[v], s.o), s.a));
    const along = [Math.min(...corners), Math.max(...corners)];
    if (corners.some((h) => h - along[0] > tol && along[1] - h > tol)) return null; // (corners between the two ends: the ends may not be level)
    const [v0, v1] = s.type === "cone" ? along.map((h) => h / Math.cos(s.half)) : along;
    return new oc.BRepBuilderAPI_MakeFace(surfaceOf(s, f), 0, 2 * Math.PI, v0, v1, 1e-6).Face();
  };

  const sew = new oc.BRepBuilderAPI_Sewing(tol, true, true, true, false);
  faces.forEach((f, i) => {
    const loops = loopsOf(i), s = f.surface;
    if (!loops.length && s.type === "sphere") { solids.push(cast(new oc.BRepPrimAPI_MakeSphere(pnt(s.o), s.r).Shape())); return; }
    // (the kernel's repair of a face crashes on some outlines: the face then stands as made, and the solid is checked as every one is)
    const mended = (face) => { try { const fix = new oc.ShapeFix_Face(face); fix.Perform(); fix.FixOrientation(); return fix.Face(); } catch { return face; } };
    // the face with its outlines walked as the mesh has them, or the other way: the wrong one is the rest of the surface (or has no area the right way), and the mesh's area says which
    const made = (turned) => {
      if (s.type === "torus") return mended(ringFace(f));
      const band = bandFace(f);
      if (band) return mended(band);
      const wire = (l) => (turned ? oc.TopoDS.Wire(wireOf(l).Reversed()) : wireOf(l));
      const mk = s.type === "plane" ? new oc.BRepBuilderAPI_MakeFace(new oc.gp_Pln(pnt(s.o), dir(s.a)), wire(loops[0]), true) : // (the plane is given: found from a curved outline it was not found, and no face was made)
        new oc.BRepBuilderAPI_MakeFace(surfaceOf(s, f), wire(loops[0]), true);
      for (const l of loops.slice(1)) mk.Add(wire(l));
      return mended(mk.Face());
    };
    const flat = f.triangles.reduce((sum, t) => sum + len(cross(sub(P[corner(t, 1)], P[corner(t, 0)]), sub(P[corner(t, 2)], P[corner(t, 0)]))) / 2, 0);
    const off = (face) => { const area = measureArea(cast(face)); return area > 0 ? Math.abs(Math.log(area / flat)) : Infinity; };
    let face = made(false);
    if (s.type !== "torus" && !bandFace(f) && off(face) > 0.2) { const other = made(true); if (off(other) < off(face)) face = other; }
    sew.Add(face);
  });
  if (solids.length && faces.length > 1) throw new Error("a ball beside other faces is not put together"); // i18n:ok not shown
  let solid = solids[0];
  if (!solid) { sew.Perform(); solid = cast(new oc.ShapeFix_Solid().SolidFromShell(oc.TopoDS.Shell(sew.SewedShape()))); }

  const valid = (x) => new oc.BRepCheck_Analyzer(x.wrapped, true).IsValid();
  if (!valid(solid)) throw new Error("the faces do not make a solid"); // i18n:ok not shown
  return solid;
}

/** The directions a part is squared to, when they are not the world's: its widest flat side, and the widest one square to that. Null for a part that is square to the world already. */
function frameOf(m) {
  const at = (v) => [m.vertices[3 * v], m.vertices[3 * v + 1], m.vertices[3 * v + 2]];
  const faces = [];
  for (let i = 0; i < m.triangles.length; i += 3) {
    const [a, b, c] = [at(m.triangles[i]), at(m.triangles[i + 1]), at(m.triangles[i + 2])], n = cross(sub(b, a), sub(c, a));
    if (len(n) > 0) faces.push({ n: unit(n), area: len(n) });
  }
  const ways = []; // triangles that face the same way, or the opposite one, together
  for (const f of faces.sort((a, b) => b.area - a.area)) {
    const w = ways.find((x) => Math.abs(dot(x.first, f.n)) > 1 - 2e-6);
    if (w) { w.area += f.area; w.sum = add(w.sum, mul(f.n, dot(w.first, f.n) < 0 ? -f.area : f.area)); }
    else if (ways.length < 500) ways.push({ first: f.n, area: f.area, sum: mul(f.n, f.area) });
  }
  ways.sort((a, b) => b.area - a.area);
  if (!ways.length) return null;
  // a side that is already square to the world is kept square, when it is of any size: a part spun only about the upright axis is turned about that and no other, and a square part with a wide slope is left as it is
  const along = (d) => d.some((v) => Math.abs(v) > 1 - 1e-9);
  const first = ways.find((w) => w.area > 0.25 * ways[0].area && along(unit(w.sum))) ?? ways[0];
  const z = unit(first.sum);
  const side = ways.find((w) => Math.abs(dot(unit(w.sum), z)) < 2e-3);
  const lean = side ? unit(side.sum) : unit(cross(z, Math.abs(z[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]));
  const x = unit(sub(lean, mul(z, dot(lean, z))));
  return along(z) && along(x) ? null : [x, cross(z, x), z];
}

/** The solid, built square to the world, put back the way the mesh lies. */
function turnedBack(solid, [x, y, z]) {
  const oc = getOC(), t = new oc.gp_Trsf();
  t.SetValues(x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0);
  return cast(new oc.BRepBuilderAPI_Transform(solid.wrapped, t, true).Shape());
}

/** What the drawn surface of a solid holds: the volume of its triangles. */
function drawnVolume(solid) {
  const [lo, hi] = solid.boundingBox.bounds, size = len(sub(hi, lo));
  const m = solid.mesh({ tolerance: size * 0.001, angularTolerance: 0.2 });
  const at = (k) => { const v = 3 * m.triangles[k]; return [m.vertices[v] - lo[0], m.vertices[v + 1] - lo[1], m.vertices[v + 2] - lo[2]]; };
  let six = 0;
  for (let k = 0; k + 2 < m.triangles.length; k += 3) six += dot(at(k), cross(at(k + 1), at(k + 2)));
  try { getOC().BRepTools.Clean(solid.wrapped, true); } catch { /* nothing to free */ }
  return Math.abs(six / 6);
}

/** The solids of an import step the file doctor was applied to: one for each shell. `off`: the curved surfaces the person kept flat, by their numbers. */
export function restoredSolids(data, off) {
  const m = mergedShells(data);
  // a part that lies at an angle is built squared up and then turned back: the fit and the faces come out exact only square to the world (1 part in 5 failed at an angle that restored when square)
  const frame = frameOf(m);
  if (frame) {
    const vertices = new Float64Array(m.vertices.length);
    for (let i = 0; i < vertices.length; i += 3) frame.forEach((d, k) => { vertices[i + k] = d[0] * m.vertices[i] + d[1] * m.vertices[i + 1] + d[2] * m.vertices[i + 2]; });
    // (the surfaces kept flat are numbered as the mesh was looked at where it lies, so with any of those the part is left where it is)
    if (!off.length) { try { return squareSolids({ ...m, vertices }, off).map((s) => turnedBack(s, frame)); } catch { /* as it lies */ } }
  }
  return squareSolids(m, off);
}

function squareSolids(m, off) {
  const r = restore(m, new Set(off), Infinity); // (nothing is cut finer: the faces are the true surfaces)
  try {
    const fine = restore(m, new Set(off), 0.003); // (what the volume must come to: the same surfaces, cut fine enough for a part a few mm across too)
    const built = m.body.map((_, n) => solidOfSurfaces(m.vertices, m.triangles, r.faces.filter((f) => m.shell[f.triangles[0]] === n)));
    const solids = built.flatMap((solid, n) => {
      if (m.cavity[n]) return [];
      const holes = built.filter((_, k) => m.cavity[k] && m.body[k] === m.body[n]);
      const hollow = holes.reduce(withCavity, solid);
      return [hollow];
    });
    const meant = Math.abs(volume(fine)), got = solids.reduce((sum, x) => sum + measureVolume(x), 0);
    if (!(Math.abs(got - meant) < 0.01 * meant)) throw new Error(`the solid's volume is ${got}, the mesh's ${meant}`); // i18n:ok not shown
    // (the volume above is the kernel's own reckoning: a face that stands for more of its surface than it should has the right one and is drawn wrong, so what is drawn is held to it too)
    const shown = solids.reduce((sum, x) => sum + drawnVolume(x), 0);
    if (!(Math.abs(shown - meant) < 0.03 * meant)) throw new Error(`the solid draws as ${shown}, the mesh holds ${meant}`); // i18n:ok not shown
    return solids;
  } catch (x) {
    console.warn("the file doctor:", x);
    throw new Error("this mesh cannot be made into a solid yet");
  }
}

/** When the faces make no solid: the mesh made smoother, a mesh still, one for each closed piece. Null when it has more triangles than a mesh body can be worked with (each is a face). */
export function smoothedShells(data, off) {
  const r = restore(mergedShells(data), new Set(off));
  if (r.triangles.length / 3 > MOST_FACES) return null;
  const up = new Map(), top = (v) => { while (up.has(v)) v = up.get(v); return v; };
  for (let i = 0; i < r.triangles.length; i += 3) for (const k of [1, 2]) { const a = top(r.triangles[i]), b = top(r.triangles[i + k]); if (a !== b) up.set(a, b); }
  const pieces = new Map();
  for (let i = 0; i < r.triangles.length; i += 3) {
    const key = top(r.triangles[i]);
    const piece = pieces.get(key) ?? pieces.set(key, { vertices: [], triangles: [], at: new Map() }).get(key);
    for (let k = 0; k < 3; k++) {
      const v = r.triangles[i + k];
      let n = piece.at.get(v);
      if (n === undefined) { piece.at.set(v, (n = piece.at.size)); piece.vertices.push(...r.vertices.slice(3 * v, 3 * v + 3)); }
      piece.triangles.push(n);
    }
  }
  // a cavity goes with the piece round it, the smallest whose box holds it (its triangles face inward, so its volume is below nothing)
  const all = [...pieces.values()].map(({ vertices, triangles }) => {
    const lo = [0, 1, 2].map((k) => vertices.reduce((m, v, i) => (i % 3 === k && v < m ? v : m), Infinity)), hi = [0, 1, 2].map((k) => vertices.reduce((m, v, i) => (i % 3 === k && v > m ? v : m), -Infinity));
    return { vertices, triangles, lo, hi, v: volume({ vertices, triangles }) };
  });
  const outer = all.filter((p) => p.v >= 0).sort((a, b) => a.v - b.v);
  for (const c of all.filter((p) => p.v < 0)) {
    const home = outer.find((p) => [0, 1, 2].every((k) => c.lo[k] > p.lo[k] && c.hi[k] < p.hi[k]));
    if (!home) continue;
    const at = home.vertices.length / 3;
    home.vertices.push(...c.vertices);
    home.triangles.push(...c.triangles.map((t) => t + at));
  }
  return outer.map(({ vertices, triangles }) => ({ vertices, triangles }));
}

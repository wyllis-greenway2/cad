// An exact solid from the faces the file doctor recognised in a mesh (`dec_mesh_restore`): each face is made on its true surface, bounded by the lines and circles where it meets the next, and the faces are sewn.
// Throws when a boundary is neither a line nor a circle, or the result is not a valid solid near the mesh's volume: the caller says so, and the mesh stays as it was.
import { getOC, cast, measureVolume, measureArea, makeBSplineApproximation } from "replicad";
import { restore, volume } from "../../meshrestore/restore.ts";
import { stray, strays } from "../../meshrestore/stray.ts";
import { agree, meeting } from "../../meshrestore/agree.ts";
import { mergedShells } from "../../meshrestore/merge.ts";
import { withCavity } from "./topo.mjs";

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(a[0], a[1], a[2]), unit = (a) => mul(a, 1 / (len(a) || 1));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

const MOST_FACES = 6000; // (as an import allows, `importfile.ts`)
const MOST_SOLVED = 80; // curved surfaces solved together at most: with more it took minutes and none of the parts tried came out a solid
const MANY_FACES = 600; // (above this many faces, one retry with a curve given up and no more)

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
function solidOfSurfaces(vertices, triangles, faces, together = false) {
  const oc = getOC();
  let P = [];
  for (let i = 0; i < vertices.length; i += 3) P.push([vertices[i], vertices[i + 1], vertices[i + 2]].map(together ? (x) => x : round));
  faces = faces.map((f) => ({ ...f, surface: together ? f.surface : tidy(f.surface) }));
  // (solved together, two corners a few ten-thousandths of a millimetre apart are one: the edge between them is too short to make a face with)
  if (together) {
    const rep = P.map((_, v) => v), find = (v) => (rep[v] === v ? v : (rep[v] = find(rep[v])));
    for (let t = 0; t < triangles.length; t += 3) for (let k = 0; k < 3; k++) { const a = triangles[t + k], b = triangles[t + ((k + 1) % 3)]; if (len(sub(P[a], P[b])) < 0.002) rep[find(a)] = find(b); }
    triangles = Array.from(triangles, find);
    faces = faces.map((f) => ({ ...f, triangles: f.triangles.filter((t) => new Set(triangles.slice(3 * t, 3 * t + 3)).size === 3) })).filter((f) => f.triangles.length);
  }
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
  if (together) {
    const meeting = P.map(() => new Set());
    faceOf.forEach((f, t) => { for (let k = 0; k < 3; k++) meeting[triangles[3 * t + k]].add(f); });
    const agreed = agree(P, faces.map((f) => f.surface), meeting, tol);
    P = agreed.vertices;
    faces = faces.map((f, i) => ({ ...f, surface: agreed.surfaces[i] }));
  } else faceOf.forEach((i, t) => {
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
  if (!together) on.forEach((surfaces, v) => {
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
    const circle = circleOf(pts, faces[i].surface, faces[j].surface, together ? 1e-7 : tol);
    const along = unit(sub(pts.at(-1), pts[0]));
    if (!circle && (closed || !pts.every((p) => len(cross(sub(p, pts[0]), along)) <= (together ? 1e-7 : tol)))) {
      try { e = curveEdge(pts, faces[i].surface, faces[j].surface); } catch (x) {
        // (solved together, the faces whose edge cannot be followed are noted with those that cannot be made, and a straight edge stands in until the next round)
        if (!together || closed) throw x;
        culprits.push([i, j]);
        e = new oc.BRepBuilderAPI_MakeEdge(pnt(pts[0]), pnt(pts.at(-1))).Edge();
      }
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
    const near = (q, p) => len(sub(onto(one, q), q)) <= tol && len(sub(onto(two, q), q)) <= tol && len(sub(q, p)) <= 8 * tol + 0.3 * len(sub(pts[1], pts[0]));
    const both = (p) => {
      if (together) { const q = meeting([one, two], p); if (near(q, p)) return q; } // (at once, where the two cross at a slant: taking one after the other crawls there)
      let q = p; for (let n = 0; n < 60; n++) q = onto(two, onto(one, q)); const other = onto(one, q); if (len(sub(other, q)) > tol || len(sub(q, p)) > 8 * tol + 0.3 * len(sub(pts[1], pts[0]))) throw new Error("a boundary between two faces could not be followed"); return mul(add(q, other), 0.5); }; // i18n:ok not shown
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
        if (junction(s.b) || then.other !== s.other || n === ring.length - 1) { edges.push({ beside: s.other, edge: edgeOf(chain, i, s.other), length: chain.reduce((sum, p, k) => (k ? sum + len(sub(P[p], P[chain[k - 1]])) : 0), 0) }); chain = [s.b]; }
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
    if ((s.type !== "cylinder" && s.type !== "cone") || loops.length !== 2 || loops.some((l) => l.length !== 1 && !(Math.abs(l.reduce((n, e) => n + e.length, 0) - 2 * Math.PI * (s.r ?? l.reduce((m, e) => m + e.length, 0) / (2 * Math.PI))) < 0.01 * l.reduce((n, e) => n + e.length, 0)))) return null;
    const corners = [...new Set(f.triangles.flatMap((t) => [0, 1, 2].map((k) => corner(t, k))))].map((v) => dot(sub(P[v], s.o), s.a));
    const along = [Math.min(...corners), Math.max(...corners)];
    if (corners.some((h) => h - along[0] > tol && along[1] - h > tol)) return null; // (corners between the two ends: the ends may not be level)
    const [v0, v1] = s.type === "cone" ? along.map((h) => h / Math.cos(s.half)) : along;
    return new oc.BRepBuilderAPI_MakeFace(surfaceOf(s, f), 0, 2 * Math.PI, v0, v1, 1e-6).Face();
  };

  const culprits = [];
  // whose curve is to be given up for a face that cannot be made: its own; of a flat face, those beside it, or if all of those are flat, those that reach one of its corners
  function blame(f, i, beside) {
    if (f.surface.type !== "plane") return culprits.push([i]);
    if (beside.some((k) => faces[k] && faces[k].surface.type !== "plane")) return culprits.push(beside);
    const corners = new Set(f.triangles.flatMap((t) => [0, 1, 2].map((k) => corner(t, k))));
    culprits.push(faces.flatMap((g, k) => (g.surface.type !== "plane" && g.triangles.some((t) => [0, 1, 2].some((c) => corners.has(corner(t, c)))) ? [k] : [])));
  }
  const sew = new oc.BRepBuilderAPI_Sewing(tol, true, true, true, false);
  const one = (f, i) => {
    const loops = loopsOf(i), s = f.surface;
    if (!loops.length && s.type === "sphere") { solids.push(cast(new oc.BRepPrimAPI_MakeSphere(pnt(s.o), s.r).Shape())); return; }
    // (the kernel's repair of a face crashes on some outlines: the face then stands as made, and the solid is checked as every one is)
    const mended = (face) => { if (together && new oc.BRepCheck_Analyzer(face, true).IsValid()) return face; try { const fix = new oc.ShapeFix_Face(face); fix.Perform(); fix.FixOrientation(); return fix.Face(); } catch { return face; } };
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
    // (solved together, each face is also drawn and held to the mesh: an outline that touches itself has the right area and is drawn short, and the solid's volume alone is too coarse to tell)
    const misdrawn = () => Math.abs(drawnArea(cast(face)) - flat) > 0.05 * flat + 0.01;
    if (together && (!new oc.BRepCheck_Analyzer(face, true).IsValid() || misdrawn())) blame(f, i, loops.flat().map((e) => e.beside));
    sew.Add(face);
  };
  faces.forEach((f, i) => { try { one(f, i); } catch (x) { if (!together) throw x; blame(f, i, []); } });
  if (culprits.length) throw Object.assign(new Error("some faces could not be made"), { culprits: [...new Set(culprits.flat())].map((k) => faces[k]).filter((f) => f && f.surface.type !== "plane") }); // i18n:ok not shown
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

/** Whether a solid keeps its volume and faces through a save to STEP and back. One whose outline touches itself (a hole grazing the edge of its face) passes the kernel's check and does not. */
function savesWell(solid) {
  const oc = getOC(), file = `doctor-${Math.random().toString(36).slice(2)}.step`;
  const writer = new oc.STEPControl_Writer(), reader = new oc.STEPControl_Reader(), progress = new oc.Message_ProgressRange();
  try {
    writer.Transfer(solid.wrapped, oc.STEPControl_StepModelType.STEPControl_AsIs, true, progress);
    writer.Write(file);
    reader.ReadFile(file);
    reader.TransferRoots(progress);
    const back = cast(reader.OneShape()), meant = measureVolume(solid);
    if (!(Math.abs(measureVolume(back) - meant) <= 0.002 * meant)) return false;
    // (and every face of it can be drawn: one that cannot leaves a hole on the screen and in an export, too small for the volume to tell)
    const [lo, hi] = back.boundingBox.bounds, size = len(sub(hi, lo));
    // (drawn coarsely and finely: a damaged one can show at one and vanish at the other)
    return back.faces.every((f) => { const area = measureArea(f); return area > -1e-6 && (area <= size * size * 1e-7 || [0.002, 0.001, 0.0005].every((t) => drawnArea(f, size * t) > 0)); });
  } catch { return false; } finally {
    try { oc.FS.unlink(`/${file}`); } catch { /* it was not written */ }
    writer.delete(); reader.delete(); progress.delete();
  }
}

/** The area of the triangles a face is drawn with. */
function drawnArea(face, tolerance) {
  const [lo, hi] = face.boundingBox.bounds;
  const m = face.mesh({ tolerance: tolerance ?? len(sub(hi, lo)) * 0.002, angularTolerance: 0.2 });
  const at = (k) => { const v = 3 * m.triangles[k]; return [m.vertices[v], m.vertices[v + 1], m.vertices[v + 2]]; };
  let twice = 0;
  for (let k = 0; k + 2 < m.triangles.length; k += 3) twice += len(cross(sub(at(k + 1), at(k)), sub(at(k + 2), at(k))));
  try { getOC().BRepTools.Clean(face.wrapped, true); } catch { /* nothing to free */ }
  return twice / 2;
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

/** The triangles the solids are drawn with, all together. */
function drawn(solids) {
  const vertices = [], triangles = [];
  for (const solid of solids) {
    const [lo, hi] = solid.boundingBox.bounds, at = vertices.length / 3;
    const m = solid.mesh({ tolerance: len(sub(hi, lo)) * 0.001, angularTolerance: 0.2 });
    for (const v of m.vertices) vertices.push(v);
    for (const t of m.triangles) triangles.push(t + at);
    try { getOC().BRepTools.Clean(solid.wrapped, true); } catch { /* nothing to free */ }
  }
  return { vertices, triangles };
}

/** The solids of an import step the file doctor was applied to: one for each shell. `off`: the curved surfaces the person kept flat, by their numbers. */
export function restoredSolids(data, off) {
  const m = mergedShells(data);
  // a part that lies at an angle is built squared up and then turned back: the fit and the faces come out exact only square to the world (1 part in 5 failed at an angle that restored when square)
  const frame = frameOf(m);
  let squared = null;
  if (frame) {
    const vertices = new Float64Array(m.vertices.length);
    for (let i = 0; i < vertices.length; i += 3) frame.forEach((d, k) => { vertices[i + k] = d[0] * m.vertices[i] + d[1] * m.vertices[i + 1] + d[2] * m.vertices[i + 2]; });
    // (the surfaces kept flat are numbered as the mesh was looked at where it lies, so with any of those the part is left where it is)
    if (!off.length) squared = (together) => squareSolids({ ...m, vertices }, off, together).map((s) => turnedBack(s, frame));
  }
  // every surface on its own first, both ways round; only a part that fails both has its surfaces solved together, and then once (`dec_doctor_agree`)
  if (squared) { try { return squared(false); } catch { /* as it lies */ } }
  try { return squareSolids(m, off, false); } catch { return squared ? squared(true) : squareSolids(m, off, true); }
}

/** A step's solids. `together`: where the faces make no solid from surfaces fitted one by one, the surfaces are solved together. */
function squareSolids(m, off, solve) {
  const r = restore(m, new Set(off), Infinity); // (nothing is cut finer: the faces are the true surfaces)
  try {
    // (a surface whose face cannot be made even then is kept as its facets, and the rest solved again)
    let together = false, gaveUp = false; // (solved together; and some curve the doctor showed was given up for it, which the step says)
    const solved = (n) => {
      let of = r, flat = off;
      for (let round = 0; ; round++) {
        // (a curve given up leaves a flat face for each of its triangles. On a part that large, the parts tried came out at the first retry or not at all, and each further one took most of a minute; counted, not timed, so a step comes out the same on any computer)
        if (round >= 2 && of.faces.length > MANY_FACES) throw new Error("too many faces to try again"); // i18n:ok not shown
        try { const solid = solidOfSurfaces(m.vertices, m.triangles, of.faces.filter((f) => m.shell[f.triangles[0]] === n), true); together = true; gaveUp ||= round > 0; return solid; } catch (x) {
          const more = [...new Set((x.culprits ?? []).map((f) => of.tags[f.triangles[0]]).filter((t) => t >= 0))];
          if (!more.length || round >= 3) throw x;
          flat = [...flat, ...more]; of = restore(m, new Set(flat), Infinity);
        }
      }
    };
    const built = m.body.map((_, n) => { try { return solidOfSurfaces(m.vertices, m.triangles, r.faces.filter((f) => m.shell[f.triangles[0]] === n)); } catch (first) { if (!solve || r.faces.filter((f) => m.shell[f.triangles[0]] === n && f.surface.type !== "plane").length > MOST_SOLVED) throw first; try { return solved(n); } catch (second) { console.warn("the file doctor, the surfaces solved together:", second); throw first; } } });
    const solids = built.flatMap((solid, n) => {
      if (m.cavity[n]) return [];
      const holes = built.filter((_, k) => m.cavity[k] && m.body[k] === m.body[n]);
      const hollow = holes.reduce(withCavity, solid);
      return [hollow];
    });
    const fine = restore(m, new Set(off), 0.003); // (worked out only once there is a solid: it is a second look at the whole mesh. What the volume must come to: the same surfaces, cut fine enough for a part a few mm across too)
    const meant = Math.abs(volume(fine)), got = solids.reduce((sum, x) => sum + measureVolume(x), 0);
    if (!(Math.abs(got - meant) < 0.01 * meant)) throw new Error(`the solid's volume is ${got}, the mesh's ${meant}`); // i18n:ok not shown
    // (the volume above is the kernel's own reckoning: a face that stands for more of its surface than it should has the right one and is drawn wrong, so what is drawn is held to it too)
    const shown = solids.reduce((sum, x) => sum + drawnVolume(x), 0);
    if (!(Math.abs(shown - meant) < (together ? 0.01 : 0.03) * meant)) // (solved together it is held closer: a hinge with one face drawn short was 2 % off and otherwise passed)
       throw new Error(`the solid draws as ${shown}, the mesh holds ${meant}`); // i18n:ok not shown
    // (and last, to the mesh that came in: everything above holds the solid to the surfaces the doctor recognised, and where it recognised wrongly they are wrong together)
    const apart = stray(m, drawn(solids));
    if (strays(apart)) throw new Error(`the solid stands ${(100 * apart.out).toFixed(1)} % of its size from the mesh, and ${(100 * apart.lost).toFixed(1)} % of it is lost`); // i18n:ok not shown
    if (!solids.every(savesWell)) throw new Error("the solid does not come through a save unchanged"); // i18n:ok not shown
    return Object.assign(solids, { keptFlat: gaveUp });
  } catch (x) {
    console.warn("the file doctor:", x);
    throw new Error("this mesh cannot be made into a solid yet");
  }
}

/** When the faces make no solid: the mesh made smoother, a mesh still, one for each closed piece. Null when it has more triangles than a mesh body can be worked with (each is a face). */
export function smoothedShells(data, off) {
  const r = restore(mergedShells(data), new Set(off));
  if (r.triangles.length / 3 > MOST_FACES) return null;
  if (strays(stray(mergedShells(data), r))) return null; // (a surface read wrongly would be in the smoothed mesh too)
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

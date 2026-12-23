// THE EXACT CUT FACE (`in_2240`): where a sheet that is cutting passes through a body, the face of the cut made by the kernel from the solid itself, so its edges lie on the true surfaces (a wall's cut is the
// wall's own line, not a chord of its meshing: `operation/cutface.ts` slices the triangles, which leaves an edge up to a few hundredths of a millimetre inside a round wall, and a sketch closed on it, turned about
// a line, then leaves a skin or fails as an invalid body). Plain data out, in the shape of `operation/cutface.ts`'s `CutFace` (its `loops` are not given: nothing reads them).
//
// The body is cut by the half-space each sheet leaves (a big cylinder on the sheet's plane), the faces of the result that lie in the sheet's plane and face out of it are the cut, and their edges are read as they
// are: a line, an arc (or a whole circle as two half arcs, as the mesh version makes them) and, for anything else (an ellipse where a plane cuts a cylinder aslant, a spline), short straight pieces whose ends are on the curve.
import { makeCylinder, measureArea, measureVolume } from "replicad";
import { facesOf, edgesOf } from "./topo.mjs";
import { box as boxOf } from "./bodies.mjs";
import { hyperbolaOfCone } from "./conic.mjs";
import { getOC } from "replicad";

const HAIR = 2e-5; // (the plane is taken a hair to the cut-away side, as `cutface.ts` does: a plane through a face of the body still cuts cleanly)
const MAX_FACES = 500; // (a body of more faces than this is left to the mesh: the boolean is the dearer for it)
const PATH = 48; // (the points a curve is drawn through)
const CHORDS = 32; // (the pieces of an edge that is neither a line nor a circle)
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const pt = (v) => [v.x, v.y, v.z];

const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** The cones among the faces of a solid: the apex, the unit axis and the half angle, as the kernel has them (its face's own placement included). */
function conesOf(shape) {
  const oc = getOC();
  const out = [];
  for (const f of facesOf(shape)) {
    if (f.geomType !== "CONE") continue;
    const cs = oc.BRep_Tool.Surface(f.wrapped);
    const ap = cs.Apex(), ax = cs.Axis().Direction();
    out.push({ apex: [ap.X(), ap.Y(), ap.Z()], axis: [ax.X(), ax.Y(), ax.Z()], semi: cs.SemiAngle() });
  }
  return out;
}

/** The half of space a sheet leaves, as a solid big enough to hold `body`: the cylinder on the plane, standing on the kept side. */
function keptHalf(sheet, lo, hi, shift) {
  const n = unit(sheet.n);
  const d = dot(n, sheet.at) + shift;
  const centre = [0, 1, 2].map((i) => (lo[i] + hi[i]) / 2);
  const diag = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  const k = dot(n, centre) - d;
  const base = centre.map((c, i) => c - n[i] * k);
  return makeCylinder(diag + 1, 2 * diag + 2, base, n.map((x) => -x));
}

/** The faces the sheet cuts out of `shape` (one solid), less what the `others` cut away: null when the kernel cannot say (the mesh's cut is used then). */
export function sectionOf(shape, sheet, others) {
  if (facesOf(shape).length > MAX_FACES) return null;
  const { min: lo, max: hi } = boxOf(shape);
  const n = unit(sheet.n);
  const d = dot(n, sheet.at);
  // a sheet that passes clear of the body's box cuts no face of it: no boolean is made to find that out (`dec_speed_audit_fixes`)
  const reach = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => dot(n, [i & 1 ? hi[0] : lo[0], i & 2 ? hi[1] : lo[1], i & 4 ? hi[2] : lo[2]]) - d);
  if (Math.min(...reach) > 2e-3 || Math.max(...reach) < -2e-3) return [];
  let work = shape;
  for (const o of others) { work = work.intersect(keptHalf(o, lo, hi, 0)); if (!(measureVolume(work) > 1e-9)) return []; }
  // (a plane that goes through the axis of a round part, or through a seam of the body, can make the boolean give an empty solid: the plane is then taken a little farther or to the other side, up to a thousandth of a millimetre, before the kernel is said not to know)
  let hair = HAIR, kept = work.intersect(keptHalf(sheet, lo, hi, hair)), keptVolume = measureVolume(kept);
  for (const h of [1e-4, -HAIR, 1e-3]) { if (keptVolume > 1e-9) break; hair = h; kept = work.intersect(keptHalf(sheet, lo, hi, hair)); keptVolume = measureVolume(kept); }
  if (!(keptVolume > 1e-9)) {
    // (nothing is left of the half: true when the plane misses the body, but a plane that goes through the middle of it, through its own axis of turning, can make the boolean return an empty solid: the kernel cannot say then, and the mesh is cut instead)
    const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => dot(n, [i & 1 ? hi[0] : lo[0], i & 2 ? hi[1] : lo[1], i & 4 ? hi[2] : lo[2]]));
    const across = Math.min(...corners) < d - 1e-3 && Math.max(...corners) > d + 1e-3;
    return across && measureVolume(work) > 1e-6 ? null : [];
  }
  const onto = (p) => { const k = dot(n, p) - d; return [p[0] - n[0] * k, p[1] - n[1] * k, p[2] - n[2] * k]; }; // (a point of the cut, on the sheet's plane)
  const faces = [];
  let cones = null; // (the cones of the kept solid, read when a hyperbola needs one)
  let area = 0;
  for (const f of facesOf(kept)) {
    if (f.geomType !== "PLANE") continue;
    const nrm = unit(pt(f.normalAt()));
    if (dot(nrm, n) < 1 - 1e-6 || Math.abs(dot(n, pt(f.center)) - (d + hair)) > 1e-5) continue;
    const edges = [], faceCurves = [];
    for (const e of edgesOf(f)) { // (the edges of the face, the outside and the holes alike)
      {
        const a = onto(pt(e.startPoint)), b = onto(pt(e.endPoint));
        const type = e.geomType;
        if (type === "LINE") { edges.push({ a, b }); continue; }
        if (type === "CIRCLE") {
          const ci = e._geomAdaptor().Circle();
          const c = ci.Location();
          const center = onto([c.X(), c.Y(), c.Z()]);
          const radius = ci.Radius();
          const whole = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-6;
          const at = (t) => onto(pt(e.pointAt(t)));
          if (whole) { // (a whole circle is two half arcs that know each other, as the mesh's are)
            const m = at(0.5);
            edges.push({ a, b: m, arc: { center, normal: n, radius, mid: at(0.25) }, half: true }, { a: m, b, arc: { center, normal: n, radius, mid: at(0.75) }, half: true });
          } else edges.push({ a, b, arc: { center, normal: n, radius, mid: at(0.5) } });
          continue;
        }
        // an edge that is no more than 2e-4 from its chord is a line: a plane through a cone's axis, taken a hair to one side (`HAIR`), cuts it in a hyperbola of radius 2e-5, which is the cone's two straight sides to that (model_62: four such, each as 32 chords)
        {
          const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L2 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2];
          if (L2 > 1e-12) {
            let dev = 0;
            for (let i = 1; i < 16; i++) {
              const q = onto(pt(e.pointAt(i / 16))), t = Math.max(0, Math.min(1, ((q[0] - a[0]) * ab[0] + (q[1] - a[1]) * ab[1] + (q[2] - a[2]) * ab[2]) / L2));
              dev = Math.max(dev, Math.hypot(q[0] - a[0] - ab[0] * t, q[1] - a[1] - ab[1] * t, q[2] - a[2] - ab[2] * t));
            }
            if (dev < 2e-4) { edges.push({ a, b }); continue; }
          }
        }
        // an ellipse or a hyperbola (a plane cutting a cylinder or a cone aslant): the exact curve is given as one edge, or as two halves that know each other when it is closed, as a circle's are (`dec_exact_curve_edges` step a); its chords are still made, for the figures, and say which curve they are of
        const whole = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-6;
        const conic = type === "ELLIPSE" ? "ellipse" : type === "HYPERBOLA" ? "hyperbola" : null; // (the two conics a plane makes of a cylinder or a cone; a hyperbola is one branch, never closed)
        const ranges = !conic ? [] : whole ? [[0, 0.5], [0.5, 1]] : [[0, 1]];
        let ell = null;
        const spline = type === "BSPLINE_CURVE" || type === "BEZIER_CURVE";
        if (spline && !whole) { // (a freeform edge: its poles, knots and degree as the kernel has them; its chords are still made, as for the conics)
          try { const ad = e._geomAdaptor(), g = type === "BEZIER_CURVE" ? ad.Bezier() : ad.BSpline(), c = g.get ? g.get() : g; const d = c.Degree(), n = c.NbPoles(); const arr = (a, k) => Array.from({ length: k }, (_, i) => a.Value ? a.Value(i + 1) : a.get(i + 1));
            const P = c.Poles(), poles = Array.from({ length: n }, (_, i) => { const p = P.Value ? P.Value(i + 1) : P.get(i + 1); return onto([p.X(), p.Y(), p.Z()]); });
            const rat = c.IsRational(), W = rat ? c.Weights() : null;
            let knots = [0, 1], mults = [d + 1, d + 1];
            if (type === "BSPLINE_CURVE") { const K = c.Knots(), M = c.Multiplicities(); knots = Array.from({ length: c.NbKnots() }, (_, i) => (K.Value ? K.Value(i + 1) : K.get(i + 1))); mults = Array.from({ length: c.NbKnots() }, (_, i) => (M.Value ? M.Value(i + 1) : M.get(i + 1))); }
            ell = { kind: "spline", degree: d, poles, ...(rat ? { weights: Array.from({ length: n }, (_, i) => (W.Value ? W.Value(i + 1) : W.get(i + 1))) } : {}), knots, mults, first: ad.FirstParameter(), last: ad.LastParameter() };
          } catch { ell = null; }
        }
        if (spline && !whole && ell) ranges.push([0, 1]);
        else if (conic === "ellipse") { const ad = e._geomAdaptor(), el = ad.Ellipse(), loc = el.Location(), xd = el.XAxis().Direction(), yd = el.YAxis().Direction(), nd = el.Axis().Direction(); ell = { kind: conic, centre: onto([loc.X(), loc.Y(), loc.Z()]), x: [xd.X(), xd.Y(), xd.Z()], y: [yd.X(), yd.Y(), yd.Z()], n: [nd.X(), nd.Y(), nd.Z()], major: el.MajorRadius(), minor: el.MinorRadius(), first: ad.FirstParameter(), last: ad.LastParameter() }; }
        else if (conic === "hyperbola") { // (the build does not bind `gp_Hypr`: the numbers come from the cone the edge lies on and the plane, `conic.mjs`; an edge on no cone stays as chords)
          const pts = Array.from({ length: 33 }, (_, i) => pt(e.pointAt(i / 32))); // (the curve's own points, not as they fall on the sheet's plane: they are on the cone)
          const m = pts[16];
          const cone = (cones ??= conesOf(kept)).find((c) => Math.abs(dot(sub3(m, c.apex), c.axis) - Math.hypot(...sub3(m, c.apex)) * Math.cos(c.semi)) < 1e-6 || Math.abs(dot(sub3(m, c.apex), c.axis) + Math.hypot(...sub3(m, c.apex)) * Math.cos(c.semi)) < 1e-6);
          const h = cone ? hyperbolaOfCone(cone, pts, n) : null;
          if (h && h.residual < 1e-6) ell = { kind: conic, centre: onto(h.centre), x: h.x, y: h.y, n: h.n, major: h.major, minor: h.minor, first: h.first, last: h.last }; else ranges.length = 0;
        }
        const first = faceCurves.length;
        for (const [t0, t1] of ranges) {
          const at = (t) => (t === 0 ? a : t === 1 ? (whole ? a : b) : onto(pt(e.pointAt(t))));
          const [pa, pb] = [at(t0), at(t1)];
          const np = PATH / ranges.length;
          const path = Array.from({ length: np + 1 }, (_, i) => (i === 0 ? pa : i === np ? pb : at(t0 + ((t1 - t0) * i) / np)));
          faceCurves.push({ a: pa, b: pb, mid: at((t0 + t1) / 2), path, curve: ell, ...(ranges.length === 2 ? { twin: first + (faceCurves.length === first ? 1 : 0) } : {}) });
          const k = faceCurves.length - 1, n2 = CHORDS / ranges.length;
          let prev = pa;
          for (let i = 1; i <= n2; i++) { const q = i === n2 ? pb : at(t0 + ((t1 - t0) * i) / n2); edges.push({ a: prev, b: q, curve: k }); prev = q; }
        }
        if (ranges.length) continue;
        let prev = a;
        for (let i = 1; i <= CHORDS; i++) { const q = i === CHORDS ? b : onto(pt(e.pointAt(i / CHORDS))); edges.push({ a: prev, b: q }); prev = q; }
      }
    }
    const m = f.mesh({ tolerance: 0.02, angularTolerance: 0.3 });
    const tris = [];
    for (const ix of m.triangles) { const p = onto([m.vertices[ix * 3], m.vertices[ix * 3 + 1], m.vertices[ix * 3 + 2]]); tris.push(p[0], p[1], p[2]); }
    if (!tris.length || !edges.length) continue;
    area += measureArea(f);
    faces.push({ n, d, loops: [], edges, mesh: tris, ...(faceCurves.length ? { curves: faceCurves } : {}) });
  }
  // (material on both sides of the plane: a plane that only touches the body, or lies in a face of it, cuts nothing new; the slab a hair thick that such a plane leaves is not a cut)
  if (!faces.length || keptVolume < area * 1e-3) return [];
  return faces;
}

const kept = new Map(); // (the cut of a body by the sheets, by the body's identity and the sheets: a body that a change did not touch is not cut again)
export function sectionsOf(lump, key, sheets) {
  const id = `${key}|${JSON.stringify(sheets)}`;
  const known = kept.get(id);
  if (known) { kept.delete(id); kept.set(id, known); return known; }
  let made;
  try { made = sheets.map((s, i) => sectionOf(lump, s, sheets.filter((_, j) => j !== i))); } catch { made = null; }
  if (made && made.some((m) => m === null)) made = made.map((m) => m ?? undefined);
  kept.set(id, made);
  while (kept.size > 100) kept.delete(kept.keys().next().value);
  return made;
}

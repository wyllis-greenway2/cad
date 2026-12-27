// The OCCT implementation of the kernel interface (see ../README.md): an operation graph in, a plain-data result out.
// Nothing outside src/kernel/occt/ may import OCCT or replicad (inv_kernel_boundary).
import { facePatches, patchesOf } from "./patches.mjs";
import { loadOC } from "./oc.mjs";
import { compile, finalSolid, volume, textHash } from "./interpreter.mjs";
import { viewOf } from "./drawingview.mjs";
import { makeCompound, getOC } from "replicad";
import { writeStepFile } from "./stepout.mjs";
import { writeIgesFile } from "./igesio.mjs";
import { facesOf, edgesOf } from "./topo.mjs";
import { lumpsOf, lumpsByName, solidKey, box as boxOf } from "./bodies.mjs";
import { cornerEdges } from "../../../shared/sharp.mjs";
import { sectionsOf } from "./sections.mjs";
import { projectionsOf } from "./projection.mjs";
import { pieceBeside } from "../splitfaces.mjs";

const described = new Map();
const lumpDescribed = new Map();
/** The most triangles the kept descriptions of bodies hold together (about 100 MB). */
const DESCRIBED_TRIANGLES = 1000000;
/** The angle (degrees) at which the surface turns a corner that is drawn as an edge: the page's `settings.extrude.edgeAngleDeg`, which the page checks against the answer's `sharpDeg` (it searches itself if they differ). */
const EDGE_ANGLE_DEG = 30;
const copyOf = (d) => ({
  vol: d.vol,
  bbox: d.bbox && { min: [...d.bbox.min], max: [...d.bbox.max] },
  faces: d.faces && structuredClone(d.faces),
  edges: d.edges && d.edges.map((e) => ({ ...e, pts: e.pts.slice() })),
  vertices: d.vertices && structuredClone(d.vertices),
  vertexBodies: d.vertexBodies ? [...d.vertexBodies] : null,
  bodies: d.bodies && structuredClone(d.bodies),
  mesh: d.mesh && { vertices: d.mesh.vertices.slice(), normals: d.mesh.normals.slice(), triangles: d.mesh.triangles.slice(), ...(d.mesh.sharp ? { sharp: d.mesh.sharp.slice(), sharpDeg: d.mesh.sharpDeg } : {}) },
});


/**
 * A cone's apex, axis and half angle, fitted to the points and normals of its face (`in_977`): every normal of a cone makes the same angle with its axis (n . s = c, solved for u = s / c by least squares) and every tangent plane
 * goes through the apex (n . apex = n . p, least squares); the axis points from the apex to the face. Null when the face is too flat to say (a cylinder, a plane).
 */
function coneFit(m, g, rnd) {
  const ids = new Set();
  for (let i = g.start; i < g.start + g.count; i++) ids.add(m.triangles[i]);
  const all = [...ids], step = Math.max(1, Math.floor(all.length / 600));
  const pts = [];
  for (let k = 0; k < all.length; k += step) { const ix = all[k] * 3; pts.push({ n: [m.normals[ix], m.normals[ix + 1], m.normals[ix + 2]], p: [m.vertices[ix], m.vertices[ix + 1], m.vertices[ix + 2]] }); }
  if (pts.length < 6) return undefined;
  const fit = (use) => {
    const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], b = [0, 0, 0], b2 = [0, 0, 0], mid = [0, 0, 0];
    for (const { n, p } of use) {
      const np = n[0] * p[0] + n[1] * p[1] + n[2] * p[2];
      for (let i = 0; i < 3; i++) { for (let j2 = 0; j2 < 3; j2++) A[i][j2] += n[i] * n[j2]; b[i] += n[i]; b2[i] += n[i] * np; mid[i] += p[i]; }
    }
    const solve = (rhs) => {
      const M = A.map((r, i) => [...r, rhs[i]]);
      for (let c = 0; c < 3; c++) {
        let piv = c; for (let r = c + 1; r < 3; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
        if (Math.abs(M[piv][c]) < 1e-9) return null;
        [M[c], M[piv]] = [M[piv], M[c]];
        for (let r = 0; r < 3; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k2 = c; k2 < 4; k2++) M[r][k2] -= f * M[c][k2]; }
      }
      return [M[0][3] / M[0][0], M[1][3] / M[1][1], M[2][3] / M[2][2]];
    };
    const u = solve(b), apex = solve(b2);
    return u && apex ? { u, apex, centre: mid.map((v) => v / use.length) } : null;
  };
  let f = fit(pts);
  if (!f) return undefined;
  // the points near the apex have normals that are not the cone's (they are averaged there): the fit is made again without them
  const far = Math.max(...pts.map(({ p }) => Math.hypot(p[0] - f.apex[0], p[1] - f.apex[1], p[2] - f.apex[2])));
  const away = pts.filter(({ p }) => Math.hypot(p[0] - f.apex[0], p[1] - f.apex[1], p[2] - f.apex[2]) > 0.12 * far);
  if (away.length >= 6) f = fit(away) ?? f;
  const lu = Math.hypot(...f.u), c = 1 / lu;
  if (!(c > 1e-3 && c < 0.9999)) return undefined;
  let axis = f.u.map((v) => v / lu);
  if ((f.centre[0] - f.apex[0]) * axis[0] + (f.centre[1] - f.apex[1]) * axis[1] + (f.centre[2] - f.apex[2]) * axis[2] < 0) axis = axis.map((v) => -v);
  return { apex: f.apex.map(rnd), axis: axis.map(rnd), semi: rnd(Math.asin(c)) };
}

export const KERNEL_NAME = "occt (replicad)";

/** Load the kernel (once). `options` is passed to the WASM loader (e.g. where to find the .wasm file). */
export const init = (options = {}) => loadOC(options);

/** The mesh, faces, edges and corners of one solid (a body), as plain data: the triangle ranges of its faces are into its own mesh, joined with the others' by `evaluate`. */
/** A box round a solid that is quick to find (not the exact one, which takes a tenth of a second for a loft): used to tell one body from another by what it looks like. */
function roughBox(shape) {
  const oc = getOC();
  const b = new oc.Bnd_Box();
  try { oc.BRepBndLib.Add(shape.wrapped, b, false); const [a, z] = [b.CornerMin(), b.CornerMax()]; const out = [a.X(), a.Y(), a.Z(), z.X(), z.Y(), z.Z()].map((v) => Math.round(v * 1e5)); a.delete(); z.delete(); return out; } finally { b.delete(); }
}

/** The faces made of an analytic surface (a plane, a cylinder, a sphere, a cone, a torus): their exact box is quick; that of a freeform face (a twisted wall, a loft) takes a millisecond each, so it is taken from the mesh (`dec_speed_rules`). */
const lumpFacts = new Map(); // (solid identity -> { volume, rough box, where the edges are, faces, edges })
/** More freeform faces than this in a body and its screen mesh is the coarser one. */
const HEAVY_FREEFORM = 300;
const ANALYTIC = new Set(["PLANE", "CYLINDRE", "SPHERE", "CONE", "TORUS"]);
/** The box of the triangles `g` (a face's range of the mesh) as the corners lo and hi. */
function meshBounds(m, g) {
  const [lo, hi] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  for (let k = g.start; k < g.start + g.count; k++) { const v = m.triangles[k] * 3; for (let a = 0; a < 3; a++) { const x = m.vertices[v + a]; if (x < lo[a]) lo[a] = x; if (x > hi[a]) hi[a] = x; } }
  return [lo, hi];
}
/**
 * The meshing leaves its triangles and polygons on the faces and edges of the shape, in the kernel's memory, for as long as the shape lives; the page has its own copy (typed arrays), and a solid that is kept (its own solid under its
 * key, the bodies of an answer) would carry them with it for ever (`in_848`: a 200 tooth wheel's 344 thousand triangles). They are taken off once the description is made; meshing again, if it is asked, makes them again.
 */
function freeTriangles(shape) {
  try { getOC().BRepTools.Clean(shape.wrapped, true); } catch { /* nothing to free */ }
}
/**
 * The edges of a shape as lines, a few points each, in the form of the library's `meshEdges` (segments, each two points; a group for each edge). Each is cut along its own curve. The library's own way cuts every
 * face of the body again, as finely as the edges are asked for, to read the lines off the triangles, and throws the triangles away: that was most of the time of describing a curved body (`dec_speed_audit_fixes`).
 */
function edgeLines(shape, { tolerance, angular }) {
  const oc = getOC();
  const lines = [], edgeGroups = [];
  for (const e of edgesOf(shape)) {
    if (oc.BRep_Tool.Degenerated(e.wrapped)) continue; // (the tip of a cone, the pole of a ball: an edge with no length)
    const curve = new oc.BRepAdaptor_Curve(e.wrapped);
    let cut = null;
    try {
      cut = new oc.GCPnts_TangentialDeflection(curve, angular, tolerance);
      const start = lines.length / 3;
      let before = null;
      for (let i = 1; i <= cut.NbPoints(); i++) {
        const p = cut.Value(i);
        const here = [p.X(), p.Y(), p.Z()];
        p.delete();
        if (before) lines.push(...before, ...here);
        before = here;
      }
      edgeGroups.push({ start, count: lines.length / 3 - start, edgeId: e.hashCode });
    } finally { cut?.delete(); curve.delete(); }
  }
  return { lines, edgeGroups };
}
const DENSE_SURFACE_TRIANGLES = 5000; // (a body with freeform faces meshed into more triangles than this has its edges cut at a coarser angle, `in_2835`)
function describeSolid(shape, tess0, lite, vol0) {
    // the finer the part, the finer the mesh: the deflection allowed is a small part of the part's own size (a 2 mm post must not be a 20-sided prism: `in_165`), never coarser than `tess.tolerance`
    const freeform = facesOf(shape).filter((f) => !ANALYTIC.has(f.geomType)).length;
    const free = freeform > 0;
    const heavy = freeform > HEAVY_FREEFORM; // (a worm wheel or a helical gear of many teeth: hundreds of freeform faces, each meshed finely for its tiny curve)
    const rb = roughBox(shape).map((v) => v / 1e5); // (a box that is quick to find: enough to size the mesh by; the exact one of a body with freeform faces is taken from the mesh)
    let [lo, hi] = free ? [[rb[0], rb[1], rb[2]], [rb[3], rb[4], rb[5]]] : shape.boundingBox.bounds;
    const diag = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
    // a draft (while a size is dragged, `in_216`): a rough mesh, quickly, only for a body with freeform faces (a spiral, a wheel); a body of planes, cylinders and the like is meshed as finely as when the pointer is let go, so a round face is never chunky during the drag and does not change its look on release (`dec_arrow_ghost` rule 7)
    const tess = tess0.draft && free ? { tolerance: Math.max(0.1, diag * 0.01), angular: 0.5 }
      : heavy ? { tolerance: Math.min(tess0.tolerance * 2, Math.max(0.002, diag * 0.004)), angular: 0.5 } // (what is drawn, not what is exported: a quarter of the triangles for a fifth of the time)
      : { tolerance: Math.min(tess0.tolerance, Math.max(0.002, diag * 0.002)), angular: Math.min(tess0.angular, 0.2) };
    const m = shape.mesh({ tolerance: tess.tolerance, angularTolerance: tess.angular });
    const mesh = { vertices: new Float32Array(m.vertices), normals: new Float32Array(m.normals), triangles: new Uint32Array(m.triangles) };
    mesh.sharp = Float32Array.from(cornerEdges(mesh.vertices, mesh.normals, mesh.triangles, EDGE_ANGLE_DEG)); // (once for each body, kept with its description: the page draws them and does not search the triangles, `dec_sharp_edges_once`)
    mesh.sharpDeg = EDGE_ANGLE_DEG;
    const vol = vol0 ?? volume(shape);
    if (free) { const all = meshBounds(m, { start: 0, count: m.triangles.length }); [lo, hi] = all; }
    const bbox = { min: [...lo], max: [...hi] };
    if (lite) { freeTriangles(shape); return { mesh, vol, bbox, faces: [], edges: [], vertices: [], lite: true }; }
    // flat faces at any angle, and full round faces: these can be hovered, selected and sketched on (start/count are index ranges into `triangles`)
    const ranges = new Map(m.faceGroups.map((g) => [g.faceId, g]));
    const faces = [];
    const round = new Map();
    const partOf = new Map(); // hash code of a round face -> where its axis is (a piece of a cylinder keeps it, so its wall can be pushed and pulled as the radius of the circle it comes from)
    const other = [];
    for (const f of facesOf(shape)) {
      const g = ranges.get(f.hashCode);
      if (g && f.geomType === "CYLINDRE") {
        // a round face (post or hole) along a world axis; a circle is often made of two halves, so the halves with the same axis, radius and height are gathered
        const uv = f.UVBounds;
        const cyl = f._geomAdaptor().Cylinder();
        const loc = cyl.Axis().Location();
        const dir = cyl.Axis().Direction();
        const d = [dir.X(), dir.Y(), dir.Z()];
        const axis = d.findIndex((v) => Math.abs(Math.abs(v) - 1) < 1e-6);
        if (axis >= 0) {
          const [lo, hi] = f.boundingBox.bounds;
          const center = [loc.X(), loc.Y(), loc.Z()].map((v) => Math.round(v * 1e4) / 1e4);
          const radius = Math.round(cyl.Radius() * 1e4) / 1e4;
          const key = JSON.stringify([axis, center.filter((_, i) => i !== axis), radius, Math.round(lo[axis] * 1e4), Math.round(hi[axis] * 1e4)]);
          const pt = f.pointOnSurface(0.25, 0.5);
          const nn = f.normalAt(pt);
          const rad = [pt.x - (axis === 0 ? pt.x : center[0]), pt.y - (axis === 1 ? pt.y : center[1]), pt.z - (axis === 2 ? pt.z : center[2])];
          const convex = nn.x * rad[0] + nn.y * rad[1] + nn.z * rad[2] > 0;
          const have = round.get(key) ?? { type: "cyl", convex, ranges: [], faces: [], turn: 0, axis, center, radius, exact: { center: [loc.X(), loc.Y(), loc.Z()], radius: cyl.Radius() }, lo: Math.round(lo[axis] * 1e4) / 1e4, hi: Math.round(hi[axis] * 1e4) / 1e4 };
          have.ranges.push({ start: g.start, count: g.count });
          have.faces.push(f);
          partOf.set(f.hashCode, { axis, center, convex });
          have.turn += uv.uMax - uv.uMin;
          round.set(key, have);
        }
        else {
          // a cylinder that is not along a world axis (a turned body): selectable, and it says where its axis is, so its wall can be pushed and pulled as the circle it comes from (`in_209`)
          const pt = f.pointOnSurface(0.25, 0.5);
          const nn = f.normalAt(pt);
          const o = [loc.X(), loc.Y(), loc.Z()];
          const along = (pt.x - o[0]) * d[0] + (pt.y - o[1]) * d[1] + (pt.z - o[2]) * d[2];
          const rad = [pt.x - o[0] - d[0] * along, pt.y - o[1] - d[1] * along, pt.z - o[2] - d[2] * along];
          const big = d.map(Math.abs).indexOf(Math.max(...d.map(Math.abs)));
          partOf.set(f.hashCode, { axis: big, center: o.map((v) => Math.round(v * 1e4) / 1e4), convex: nn.x * rad[0] + nn.y * rad[1] + nn.z * rad[2] > 0, dir: d.map((v) => Math.round(v * 1e6) / 1e6) });
          other.push(f);
        }
        continue;
      }
      if (g && f.geomType !== "PLANE") { other.push(f); continue; } // a cone, a sphere, a fillet: shown as a curved face you can select
      if (!g || f.geomType !== "PLANE") continue;
      const n = f.normalAt();
      const c = f.center;
      const nv = [n.x, n.y, n.z].map((v) => Math.round(v * 1e6) / 1e6);
      const d = Math.round((nv[0] * c.x + nv[1] * c.y + nv[2] * c.z) * 1e4) / 1e4;
      const axis = nv.findIndex((v) => Math.abs(v) > 0.9999);
      // every flat face, at any angle: its unit normal n and offset d (n . p = d); axis, sign and offset also when it faces along an axis
      const cap = facePatches(f); // (a flat face bounded by a circle can be caged)
      faces.push({ ...(cap ? { patches: cap } : {}), start: g.start, count: g.count, n: nv, d, dx: nv[0] * c.x + nv[1] * c.y + nv[2] * c.z, ...(axis >= 0 ? { axis, sign: Math.sign(nv[axis]), offset: Math.round([c.x, c.y, c.z][axis] * 1e4) / 1e4 } : {}) });
    }
    for (const c of round.values()) if (Math.abs(c.turn - 2 * Math.PI) >= 1e-6) other.push(...c.faces); // part of a round face (a fillet): selectable like any other curved face
    // which faces each edge lies between (`in_1948`): the kernel keeps a round surface as a sheet rolled up, and the line where the sheet's two sides meet (its seam) is an edge with the same face on both sides; it also cuts such a
    // surface into pieces (a round along a rim comes as two), with a smooth line between pieces of the one surface. Neither line is an edge of the part: they are not given as edges, and the pieces that touch are one face.
    const facesOfEdge = new Map();
    const faceByHash = new Map(); // (the kernel's own faces, to say what lies beside an edge: `in_2255`)
    for (const f of facesOf(shape)) faceByHash.set(f.hashCode, f);
    for (const f of facesOf(shape)) for (const e of edgesOf(f)) { const l = facesOfEdge.get(e.hashCode); if (l) { if (!l.includes(f.hashCode)) l.push(f.hashCode); } else facesOfEdge.set(e.hashCode, [f.hashCode]); }
    const group = new Map(); // (the hash of a face -> the hash of the first face of its surface)
    const top = (h) => { let g = h; while (group.has(g) && group.get(g) !== g) g = group.get(g); return g; };
    for (const c of round.values()) if (Math.abs(c.turn - 2 * Math.PI) < 1e-6) for (const f of c.faces) group.set(f.hashCode, c.faces[0].hashCode); // (the halves of a whole round wall are gathered already; pieces of a wall are joined below only where they touch)
    const surfaceKey = new Map();
    const r5 = (v) => Math.round(v * 1e5) / 1e5;
    const lineKey = (loc, dir) => { // (a line by its direction, one way round, and the point of it nearest the origin)
      let d = [dir.X(), dir.Y(), dir.Z()];
      const lead = d.find((v) => Math.abs(v) > 1e-9) ?? 1;
      if (lead < 0) d = d.map((v) => -v);
      const o = [loc.X(), loc.Y(), loc.Z()], t = o[0] * d[0] + o[1] * d[1] + o[2] * d[2];
      return [...d.map(r5), ...o.map((v, i) => r5(v - d[i] * t))];
    };
    // (the kernel's binding gives a cylinder's numbers but not a torus's or a cone's: those are read from points of the surface itself, which it gives for any place on the rolled-up sheet, inside the face or not)
    const pointsKey = (a, b) => { const d = { X: () => b[0] - a[0], Y: () => b[1] - a[1], Z: () => b[2] - a[2] }, l = Math.hypot(d.X(), d.Y(), d.Z()) || 1; return lineKey({ X: () => a[0], Y: () => a[1], Z: () => a[2] }, { X: () => d.X() / l, Y: () => d.Y() / l, Z: () => d.Z() / l }); };
    for (const f of other) {
      try {
        const ad = f._geomAdaptor();
        const at = (u, v) => { const q = ad.Value(u, v); const o = [q.X(), q.Y(), q.Z()]; q.delete?.(); return o; };
        const mid = (a, b) => a.map((x, i) => (x + b[i]) / 2), far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
        const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
        if (f.geomType === "CYLINDRE") { const c = ad.Cylinder(); surfaceKey.set(f.hashCode, JSON.stringify(["c", ...lineKey(c.Axis().Location(), c.Axis().Direction()), r5(c.Radius())])); }
        else if (f.geomType === "TORUS") { // (round a point u of its ring and v of its tube: the middle of two opposite places of the ring is its centre)
          const [p0, p1, p2, in0] = [at(0, 0), at(Math.PI, 0), at(Math.PI / 2, 0), at(0, Math.PI)];
          const c = mid(p0, p1), outer = far(p0, c), inner = far(in0, c);
          const n = cross(p0.map((x, i) => x - c[i]), p2.map((x, i) => x - c[i]));
          surfaceKey.set(f.hashCode, JSON.stringify(["t", ...pointsKey(c, c.map((x, i) => x + n[i])), ...c.map(r5), r5((outer + inner) / 2), r5((outer - inner) / 2)]));
        } else if (f.geomType === "SPHERE") { const [p0, p1] = [at(0, 0), at(Math.PI, 0)]; surfaceKey.set(f.hashCode, JSON.stringify(["s", ...mid(p0, p1).map(r5), r5(far(p0, p1) / 2)])); }
        else if (f.geomType === "CONE") { // (two rings of it, a unit apart along its side: the line through their middles is its axis, and how they differ its slope)
          const [a0, a1, b0, b1] = [at(0, 0), at(Math.PI, 0), at(0, 1), at(Math.PI, 1)];
          const [c0, c1] = [mid(a0, a1), mid(b0, b1)];
          const [ra, rb] = [far(a0, c0), far(b0, c1)], h = far(c0, c1);
          if (h > 1e-9 && Math.abs(rb - ra) > 1e-9) { const t = -ra / (rb - ra); surfaceKey.set(f.hashCode, JSON.stringify(["k", ...pointsKey(c0, c1), ...c0.map((x, i) => r5(x + (c1[i] - x) * t)), r5(Math.abs(rb - ra) / h)])); }
        }
      } catch { /* (a surface the binding cannot read: its pieces stay apart) */ }
    }
    for (const pair of facesOfEdge.values()) {
      if (pair.length !== 2) continue;
      const [ka, kb] = [surfaceKey.get(pair[0]), surfaceKey.get(pair[1])];
      if (ka === undefined || ka !== kb) continue;
      const [ga, gb] = [top(pair[0]), top(pair[1])];
      if (!group.has(ga)) group.set(ga, ga);
      if (ga !== gb) group.set(gb, ga);
    }
    const pieces = new Map(); // (the first face of a surface -> the faces of it that touch, in order)
    for (const f of other) { const g = top(f.hashCode); pieces.set(g, [...(pieces.get(g) ?? []), f]); }
    // full round faces; ones of the same radius on the same axis that touch end to end (a post pulled taller adds a face above the old one) are one wall
    const walls = [...round.values()].filter((c) => Math.abs(c.turn - 2 * Math.PI) < 1e-6).sort((x, y) => x.lo - y.lo);
    const merged = [];
    for (const c of walls) {
      const into = merged.find((m) => m.axis === c.axis && m.radius === c.radius && m.convex === c.convex && m.center.every((v, i) => i === c.axis || v === c.center[i]) && Math.abs(m.hi - c.lo) < 1e-3);
      if (into) { into.ranges.push(...c.ranges); into.faces.push(...c.faces); into.hi = c.hi; } else merged.push({ ...c, ranges: [...c.ranges], faces: [...c.faces] });
    }
    for (const c of merged) { const patches = patchesOf(c.faces); faces.push({ ...(patches ? { patches } : {}), type: "cyl", convex: c.convex, start: c.ranges[0].start, count: c.ranges[0].count, ranges: c.ranges, axis: c.axis, center: c.center, radius: c.radius, exact: c.exact, lo: c.lo, hi: c.hi }); }
    for (const [f, ...rest] of pieces.values()) {
      const g = ranges.get(f.hashCode);
      let [lo, hi] = g && !ANALYTIC.has(f.geomType) ? meshBounds(m, g) : f.boundingBox.bounds;
      const more = rest.map((x) => ranges.get(x.hashCode)).filter(Boolean);
      for (const x of rest) { const [l2, h2] = x.boundingBox.bounds; lo = [0, 1, 2].map((i) => Math.min(lo[i], l2[i])); hi = [0, 1, 2].map((i) => Math.max(hi[i], h2[i])); }
      const r4s = (v) => Math.round(v * 1e3) / 1e3;
      // a cylinder or a sphere also says how round it is (the radius is shown when it is selected)
      let radius;
      try {
        if (f.geomType === "CYLINDRE") radius = f._geomAdaptor().Cylinder().Radius();
        else if (f.geomType === "SPHERE") radius = f._geomAdaptor().Sphere().Radius();
      } catch { radius = undefined; }
      // a sphere says where its centre is, a cone where its apex is, which way its axis goes and how wide it opens (for a tangent mate, `in_977`)
      let centre, cone;
      try {
        const r6s = (v) => Math.round(v * 1e6) / 1e6;
        if (f.geomType === "SPHERE") { const c = f._geomAdaptor().Sphere().Location(); centre = [r6s(c.X()), r6s(c.Y()), r6s(c.Z())]; }
        else if (f.geomType === "CONE") cone = coneFit(m, g, r6s); // (the kernel's binding has no cone: it is fitted to the face's own triangles and normals)
      } catch { centre = undefined; cone = undefined; }
      const patches = patchesOf([f, ...rest]);
      faces.push({ ...(patches ? { patches } : {}), type: "surf", surface: String(f.geomType), start: g.start, count: g.count, ...(more.length ? { ranges: [{ start: g.start, count: g.count }, ...more.map((x) => ({ start: x.start, count: x.count }))] } : {}), lo: lo.map(r4s), hi: hi.map(r4s), ...(radius ? { radius: Math.round(radius * 1e4) / 1e4 } : {}), ...(centre ? { centre } : {}), ...(cone ? { cone } : {}), ...(partOf.has(f.hashCode) ? { axisOf: partOf.get(f.hashCode) } : {}) });
    }
    // edges as polylines, and their end points as vertices (for selecting lines and corners)
    // the edges are lines, a few points each, so they are cut much finer than the faces (the blue of a pick follows them, and a curved edge cut like its face showed long straight stretches, `in_2192`)
    // (a twisted bar is one freeform surface the kernel cuts into thousands of triangles; its edges cut at 0.05 radian took 16 s and a gigabyte for one turn, and minutes for ten, where 0.2 takes a tenth of a second for one: the denser the surface, the coarser the angle, the tolerance still keeps the line within a hundredth of a mm of the edge, `in_2835`)
    const dense = free && m.triangles.length / 3 > DENSE_SURFACE_TRIANGLES;
    const rounded = m.triangles.length / 3 > DENSE_SURFACE_TRIANGLES && facesOf(shape).some((f) => f.geomType === "TORUS"); // (rounded edges, many triangles: their lines at 0.05 radian took sixteen times as long as at 0.2; 0.12 is some fifty pieces to a circle)
    const edgeTess = tess0.draft ? tess : { tolerance: Math.min(tess.tolerance, Math.max(0.001, diag * 0.0005)), angular: Math.min(tess.angular, heavy ? 0.12 : dense ? 0.2 : rounded ? 0.12 : 0.05) };
    const em = edgeLines(shape, edgeTess);
    const byHash = new Map(edgesOf(shape).map((e) => [e.hashCode, e]));
    const r4 = (v) => Math.round(v * 1e4) / 1e4;
    const seen = new Map();
    const edges = [];
    for (const g of em.edgeGroups) {
      const e = byHash.get(g.edgeId);
      { const of = facesOfEdge.get(g.edgeId); if (of && new Set(of.map(top)).size < 2) continue; } // (a seam, or the line between two pieces of one surface: not an edge of the part, `in_1948`)
      const pts = Float32Array.from(em.lines.slice(g.start * 3, (g.start + g.count) * 3));
      const a = e.startPoint;
      const z = e.endPoint;
      const mid = e.pointAt(0.5);
      // an edge that is part of a circle (the rim of a post or a hole): its circle, so a whole rim can be picked, drawn and told from its halves
      let circle;
      if (e.geomType === "CIRCLE") {
        try {
          const ci = e._geomAdaptor().Circle();
          const [lc, ax] = [ci.Location(), ci.Axis().Direction()];
          // (the circle's own start, where the kernel's parameter is 0, and the point opposite it: where the halves of a rim meet, the seam. Read from the circle the edge lies on, so every piece of the original rim carries it, a piece the cut left too; an arc a cut made of its own has no such circle, `graph.ts` `atJoint`)
          const xd = ci.XAxis().Direction(), rad = ci.Radius();
          circle = { center: [r4(lc.X()), r4(lc.Y()), r4(lc.Z())], normal: [r4(ax.X()), r4(ax.Y()), r4(ax.Z())], radius: r4(rad), exact: { center: [lc.X(), lc.Y(), lc.Z()], radius: rad, seam: [[lc.X() + rad * xd.X(), lc.Y() + rad * xd.Y(), lc.Z() + rad * xd.Z()], [lc.X() - rad * xd.X(), lc.Y() - rad * xd.Y(), lc.Z() - rad * xd.Z()]] } }; // (the numbers as they are, beside the rounded ones that name the edge: what a sketch is held to, `dec_exact_rim_numbers`)
        } catch { circle = undefined; }
      }
      // what lies beside the edge, as the kernel has it (`in_2255`, `dec_edge_round_description`): one entry for each surface that meets there, with its direction at the edge's middle and whether it is flat. Two surfaces with the same
      // direction there run into each other smoothly (`smooth`): no corner to round or bevel. Read from the shape's own faces, not found again from where the triangles are.
      // (only for a straight edge, the one the answer is used for: a gear has thousands of curved edges and the normals of its faces at them took the kernel's memory, `in_2260`; a flat face's direction is the same everywhere, asked without a point, and what is made is freed)
      let sides;
      if (e.geomType === "LINE") try {
        const seenSurface = new Set();
        sides = [];
        for (const h of facesOfEdge.get(g.edgeId) ?? []) {
          const t = top(h);
          if (seenSurface.has(t)) continue;
          seenSurface.add(t);
          const f = faceByHash.get(h), plane = f.geomType === "PLANE", n = plane ? f.normalAt() : f.normalAt(mid), l = Math.hypot(n.x, n.y, n.z) || 1;
          // a round side says which surface it is (a cylinder: a point of its axis, the axis's direction and its radius, as the kernel has them), so the face part that is that surface is found by it and not by where its triangles are (`in_2270`)
          let cyl;
          if (f.geomType === "CYLINDRE") { const c = f._geomAdaptor().Cylinder(), lc = c.Axis().Location(), dr = c.Axis().Direction(); cyl = { o: [lc.X(), lc.Y(), lc.Z()], d: [dr.X(), dr.Y(), dr.Z()], r: c.Radius() }; }
          sides.push({ n: [n.x / l, n.y / l, n.z / l], plane, ...(cyl ? { cyl } : {}) });
          n.delete?.();
        }
      } catch { sides = undefined; }
      const smooth = sides && sides.length === 2 ? Math.abs(sides[0].n[0] * sides[1].n[0] + sides[0].n[1] * sides[1].n[1] + sides[0].n[2] * sides[1].n[2]) > 1 - 1e-6 : undefined;
      edges.push({ type: e.geomType, pts, a: [r4(a.x), r4(a.y), r4(a.z)], b: [r4(z.x), r4(z.y), r4(z.z)], ax: [a.x, a.y, a.z], bx: [z.x, z.y, z.z], mx: [mid.x, mid.y, mid.z], /* (the ends as they are: the names go by the rounded ones, a sketch snapped to a corner goes where the corner is, `in_2242`) */ mid: [r4(mid.x), r4(mid.y), r4(mid.z)], ...(circle ? { circle } : {}), ...(sides ? { sides } : {}), ...(smooth !== undefined ? { smooth } : {}) });
      for (const v of [a, z]) seen.set(`${r4(v.x)},${r4(v.y)},${r4(v.z)}`, [r4(v.x), r4(v.y), r4(v.z)]);
    }
    const vertices = [...seen.values()];
    freeTriangles(shape);
    return { mesh, vol, bbox, faces, edges, vertices };
}

/**
 * Compile an operation graph and describe its final body.
 * Returns { ops: [{ id, type, error, ms }], finalId, volume, bbox: {min, max}, mesh: { vertices, normals, triangles } | null,
 *           faces, edges, vertices, totalMs }. Everything is plain numbers and arrays: no kernel objects or ids escape.
 */
export function evaluate(graph, tess = { tolerance: 0.05, angular: 0.3 }) {
  const t0 = performance.now();
  // (`onlyIfFewer`: another order of the same model, wanted only if it has fewer troubles. The count only grows as the ops are made, so once it is reached the order cannot win and no more is made of it)
  const limit = graph.onlyIfFewer;
  const troubled = (id, error, skipped) => (!!error || !!skipped) && !id.includes(limit.aside);
  let troubles = 0;
  const results = compile(graph, !!tess.draft, limit ? (id, r) => troubled(id, r.error, r.skipped) && ++troubles >= limit.than : null);
  const tCompile = performance.now();
  let tMesh = tCompile;
  let tFaces = tCompile;
  let tBox = 0;
  const ops = graph.ops.filter((o) => results.has(o.id)).map((o) => {
    const r = results.get(o.id);
    return { id: o.id, type: o.type, error: r.error ?? null, ...(r.passed ? { passed: true } : {}), ms: r.ms, ...(r.cached ? { cached: true } : {}), ...(r.checkMs >= 1 ? { checkMs: Math.round(r.checkMs) } : {}), ...(r.markMs >= 1 ? { markMs: Math.round(r.markMs) } : {}), ...(r.stages ? { stages: r.stages } : {}), ...(r.culprits ? { culprits: r.culprits } : {}), ...(r.skipped ? { skipped: r.skipped } : {}), ...(r.value?.note ? { note: r.value.note } : {}), ...(r.value?.doubt ? { doubt: r.value.doubt } : {}), ...(r.value?.ranInto ? { ranInto: [...r.value.ranInto] } : {}), ...(r.value?.parted ? { parted: true } : {}), ...(r.value?.undivided ?? r.undivided ? { undivided: [...(r.value?.undivided ?? r.undivided)] } : {}), ...(r.value?.crossed ? { crossed: [...r.value.crossed] } : {}), ...(r.value?.shift ? { shift: [...r.value.shift] } : {}), ...(r.value?.adrift ? { adrift: r.value.adrift } : {}), ...(r.value?.used ? { used: r.value.used } : {}), ...(r.value?.pieces ? { pieces: r.value.pieces } : {}), ...(r.value?.cutInto ? { cutInto: r.value.cutInto } : {}), ...(r.value?.foot ? { foot: r.value.foot } : {}), ...(r.value?.through !== undefined ? { through: r.value.through } : {}), ...(r.value?.walls ? { walls: r.value.walls } : {}), ...(r.value?.reach ? { reach: r.value.reach } : {}), ...(r.value?.tf?.pivot ? { pivot: [...r.value.tf.pivot] } : {}) };
  });
  // the answer of an order that lost: what each op says, and nothing of the body (no section cuts, mesh, faces, edges or names, which were made only to be thrown away)
  const lost = () => (limit && ops.filter((o) => troubled(o.id, o.error, o.skipped)).length >= limit.than ? { ops, lost: true, finalId: null, volume: null, bbox: null, mesh: null, faces: null, edges: null, vertices: null, totalMs: performance.now() - t0 } : null);
  if (limit && results.size < graph.ops.length) return lost(); // (stopped part way: already settled)
  const fin = finalSolid(graph, results);
  let mesh = null;
  let vol = null;
  let bbox = null;
  let faces = null;
  let edges = null;
  let vertices = null;
  let bodies = null;
  // what the final body looks like (its mesh, faces, edges, corners) is kept for the last few bodies, by what the body was worked out from: a change that leaves the body as it is (a sketch beside it, a
  // constraint, undo and redo, the kernel's answer taken in again) takes the description from here instead of making it again, which is most of the time of a body of a few hundred faces (`in_252`).
  // What goes back out is a copy: the worker hands the mesh over to the page, which empties it here.
  // a body with nothing in it (a cut that takes all of the body away) has no box: the kernel throws when it is asked for one. That is an answer, not a failure of the kernel: the step that made it cannot be made (`in_254`)
  let box = null;
  if (fin) { try { box = lumpsOf(fin.shape).length ? true : null; } catch { box = null; } } // (the exact box of the whole takes as long as of its parts: it is the union of theirs, found as each is described)
  if (fin && !box) {
    const o = ops.find((x) => x.id === fin.id);
    if (o) o.error = "nothing would be left of the body (the cut takes all of it away)";
  }
  const out = lost(); // (asked here, after the last thing that can add a trouble)
  if (out) return out;
  let vertexBodies = null; // (for each corner, the place of its body in `bodies`, when there are several)
  let describeInfo = null; // (how many bodies were described again and how many were found as they were)
  const lite = !!tess.lite; // (a preview of a size being dragged: the mesh, volume and box, not the faces, edges and corners, `in_358`)
  const present = fin && box ? fin : null;
  const dkey = present?.key ? `${present.key}|${JSON.stringify(tess)}` : null;
  const known = dkey ? described.get(dkey) : undefined;
  if (known) {
    described.delete(dkey);
    described.set(dkey, known);
    ({ vol, bbox, faces, edges, vertices, mesh, bodies, vertexBodies } = copyOf(known));
    describeInfo = { bodies: bodies?.length ?? 0, reused: bodies?.length ?? 0 }; // (the whole answer was kept)
  } else if (present) {
    // each body (solid) is described on its own and the description kept by what it looks like (its volume, box and number of faces and edges): a body that a change did not touch is not meshed again, however many others are
    // (a block edited beside a loft of a thousand faces left the loft's mesh and faces to be made again at every size, `in_446`)
    const lumps = lumpsOf(fin.shape);
    const markers = fin.markers ?? [];
    const tKey = JSON.stringify([tess, lite]);
    let reused = 0, fpMs = 0, meshMs = 0;
    const parts = lumps.map((l) => {
      const tF = performance.now();
      // what a body looks like (its volume, box, number of faces and edges) is found once for the body, by its identity: a body that a change did not touch is not measured again, however many others are (`dec_per_body_checks`)
      const key = solidKey(l);
      let facts = lumpFacts.get(key);
      if (!facts) {
        // (where each of its edges begins and where it is halfway along, every one of them: sums over the edges were the same for two holes moved apart about the middle, and the body was drawn with the holes where
        // they had been, `dec_speed_audit_fixes`; a body turned half round or mirrored in its own middle has its edges elsewhere too, `in_1964`)
        const es = edgesOf(l);
        const each = es.map((e) => { const q = e.startPoint, m = e.pointAt(0.5); const text = [q.x, q.y, q.z, m.x, m.y, m.z].map((x) => Math.round(x * 1e3)).join(","); q.delete?.(); m.delete?.(); return text; });
        facts = { v: volume(l), box: roughBox(l), edges: textHash(each.sort().join(";")), nf: facesOf(l).length, ne: es.length }; lumpFacts.set(key, facts); while (lumpFacts.size > 200) lumpFacts.delete(lumpFacts.keys().next().value);
      }
      const v = facts.v;
      const fp = JSON.stringify([Math.round(v * 1e6), facts.box, facts.edges, facts.nf, facts.ne, tKey]);
      fpMs += performance.now() - tF;
      let d = lumpDescribed.get(fp);
      if (!d && tess.draft) { // (while a size is dragged a body already meshed finely keeps that mesh: a rough one would only be more work, and a body that did not change would flicker from fine to rough and back)
        const { draft: _d, ...fine } = tess;
        const fineFp = JSON.stringify([Math.round(v * 1e6), facts.box, facts.edges, facts.nf, facts.ne, JSON.stringify([fine, lite])]);
        d = lumpDescribed.get(fineFp);
        if (d) { lumpDescribed.delete(fineFp); lumpDescribed.set(fineFp, d); reused++; return d; }
      }
      const tD = performance.now();
      if (d) { lumpDescribed.delete(fp); reused++; } else { d = describeSolid(l, tess, lite, v); meshMs += performance.now() - tD; }
      lumpDescribed.set(fp, d);
      // the descriptions kept are the last ones used, within a weight (the triangles they hold) and not a count: a model of fifty plain parts was described again at every step with a count of 40 (a cliff at the forty-first body, `in_857`), while a few gears of a hundred thousand triangles stay within the memory
      let held = 0;
      for (const v of lumpDescribed.values()) held += (v.mesh?.triangles?.length ?? 0) / 3;
      while (lumpDescribed.size > 1 && (held > DESCRIBED_TRIANGLES || lumpDescribed.size > 2000)) { const [k0, v0] = lumpDescribed.entries().next().value; held -= (v0.mesh?.triangles?.length ?? 0) / 3; lumpDescribed.delete(k0); }
      return d;
    });
    describeInfo = { bodies: lumps.length, reused, fingerprintMs: Math.round(fpMs * 10) / 10, describedMs: Math.round(meshMs * 10) / 10 };
    tMesh = performance.now();
    // joined into one: the vertices and triangles one after the other (the triangle numbers of a body's faces and the vertex numbers of its triangles move on by what came before)
    const nV = parts.reduce((a, d) => a + d.mesh.vertices.length, 0);
    const nT = parts.reduce((a, d) => a + d.mesh.triangles.length, 0);
    mesh = { vertices: new Float32Array(nV), normals: new Float32Array(nV), triangles: new Uint32Array(nT), sharp: new Float32Array(parts.reduce((a, d) => a + d.mesh.sharp.length, 0)), sharpDeg: EDGE_ANGLE_DEG };
    let so = 0;
    faces = []; edges = []; vertices = []; 
    const seenV = new Map();
    const vertexBody = new Map(); // (the body each corner is a corner of, the first when two bodies share one place: so that a corner picked says which body it is in, `in_457`)
    let [vo, to] = [0, 0];
    const bodyOfLump = new Map(markers.map((m, bi) => [m.lump, bi]));
    parts.forEach((d, li) => {
      mesh.vertices.set(d.mesh.vertices, vo); mesh.normals.set(d.mesh.normals, vo);
      mesh.sharp.set(d.mesh.sharp, so); so += d.mesh.sharp.length;
      for (let k = 0; k < d.mesh.triangles.length; k++) mesh.triangles[to + k] = d.mesh.triangles[k] + vo / 3;
      const body = lumps.length > 1 && bodyOfLump.has(li) ? { body: bodyOfLump.get(li) } : {};
      for (const f of d.faces) faces.push({ ...structuredClone(f), start: f.start + to, ...(f.ranges ? { ranges: f.ranges.map((r) => ({ start: r.start + to, count: r.count })) } : {}), ...body });
      for (const e of d.edges) edges.push({ ...e, pts: e.pts.slice(), ...body });
      for (const v of d.vertices) { const k = v.join(","); if (!seenV.has(k)) seenV.set(k, v); if (!vertexBody.has(k) && body.body !== undefined) vertexBody.set(k, body.body); }
      vo += d.mesh.vertices.length; to += d.mesh.triangles.length;
    });
    vertices = [...seenV.values()].map((v) => [...v]);
    vertexBodies = lumps.length > 1 ? [...seenV.keys()].map((k) => vertexBody.get(k) ?? 0) : null;
    vol = parts.reduce((a, d) => a + d.vol, 0);
    bbox = { min: [0, 1, 2].map((i) => Math.min(...parts.map((d) => d.bbox.min[i]))), max: [0, 1, 2].map((i) => Math.max(...parts.map((d) => d.bbox.max[i]))) };
    bodies = markers.map((m) => { const d = parts[m.lump]; return { id: m.id, min: [...d.bbox.min], max: [...d.bbox.max], volume: lumps.length > 1 ? (lite ? NaN : d.vol) : vol }; });
    tFaces = performance.now();
    if (dkey) {
      described.set(dkey, copyOf({ vol, bbox, faces, edges, vertices, mesh, bodies, vertexBodies }));
      while (described.size > 6) described.delete(described.keys().next().value);
    }
  }
  // the cut faces of the sheets that are cutting, made from the solid itself (`in_2240`): one list for each body, one for each sheet; a body or sheet the kernel could not cut has none, and the page cuts its mesh instead
  let sections = null;
  if (present && graph.sheets?.length && !lite && !tess.draft) {
    try {
      const ls = lumpsOf(present.shape);
      const bodyOf = new Map((present.markers ?? []).map((m, bi) => [m.lump, bi]));
      sections = [];
      // (a sheet with a list of bodies cuts only those, `in_2816`: this body is given the sheets that cut it, in order, and `compiler/body.ts` takes the same ones; a sheet with no list cuts every body)
      ls.forEach((l, li) => { const bi = ls.length > 1 ? bodyOf.get(li) : 0; if (bi === undefined) return; const name = present.markers?.[bi]?.id; const mine = graph.sheets.filter((h) => !h.bodies?.length || name === undefined || h.bodies.includes(name)); sections[bi] = mine.length ? sectionsOf(l, solidKey(l), mine) ?? undefined : []; });
    } catch { sections = null; }
  }
  // what the projections of the model's sketches see of the body as it is now (`dec_feature_project_edges`): asked with the graph, answered with it.
  // Not for the rough answers made while a size is dragged (`lite`, `tess.draft`), as the cut faces above are not: an outline is the kernel's exact hidden-line removal and a fine meshing of every face, and the
  // body is another body at every frame of a drag, so nothing kept would be found. An answer without projections leaves the records, and so the reference lines, as they were (`withProjected`); the whole answer
  // asked for when the pointer is let go brings them up to date.
  let projections = null;
  if (graph.projections?.length && !lite && !tess.draft) {
    try { projections = present ? projectionsOf(present, graph.projections, new Map(graph.ops.map((o, i) => [o.id, i]))) : graph.projections.map((q) => ({ id: q.id, curves: [], approx: 0, error: "there is no body to project" })); }
    catch (e) { projections = graph.projections.map((q) => ({ id: q.id, curves: [], approx: 0, error: e instanceof Error ? e.message : String(e) })); }
  }
  // named faces as one op has them (`hostfacts.ts`): read from the names the faces were given there
  const probes = graph.probes?.map((q) => {
    const names = results.get(q.op)?.value?.faceNames;
    let m = names?.find((f) => f.name === q.name) ?? names?.find((f) => f.also?.includes(q.name)); // (a face may answer to the recorded name as another name only, as it does for a step that names it)
    // (the piece the hole is on, told by what bounds it: the name may be on another one. Not sure which: no fact, and the hole stays where it is, which is said if it is then off the face)
    const told = q.side && names ? pieceBeside(names, results.get(q.op).value.edgeNames ?? [], q.side, q.cuts ?? [], m, q.n) : null;
    if (told) m = told.gone || (told.unsure && !told.whole) ? undefined : told.pieces.includes(m) ? m : told.pieces[0];
    return m && m.kind !== "surf" ? { n: [...m.n], c: [...m.c], ...(m.kind === "cyl" ? { kind: m.kind, o: [...m.o], r: m.r } : {}) } : null;
  });
  return { ops, finalId: present?.id ?? null, ...(probes ? { probes } : {}), ...(projections ? { projections } : {}), ...(sections ? { sections, sectionSheets: graph.sheets } : {}), ...(present?.faceNames ? { faceNames: present.faceNames.map((m) => ({ name: m.name, ...(m.kind === "cyl" ? { kind: m.kind, o: [...m.o], r: m.r } : m.kind === "surf" ? { kind: m.kind, type: m.type, lo: [...m.lo], hi: [...m.hi] } : m.lo && [...m.lo, ...m.hi].every(Number.isFinite) ? { lo: [...m.lo], hi: [...m.hi] } : {}), ...(m.body !== undefined ? { body: m.body } : {}), ...(m.split ? { split: m.split.map((e) => [...e]) } : {}), ...(m.joins ? { joins: [...m.joins] } : {}), n: [...m.n], c: [...m.c], ...(m.also ? { also: [...m.also] } : {}) })), edgeNames: (present.edgeNames ?? []).map((m) => ({ name: m.name, a: [...m.a], b: [...m.b], mid: [...m.mid], ...(m.also ? { also: [...m.also] } : {}) })) } : {}), volume: vol, bbox, bodies, faces, edges, vertices, totalMs: performance.now() - t0, mesh, ...(describeInfo ? { describe: describeInfo } : {}), ...(vertexBodies ? { vertexBodies } : {}), perf: { ops: tCompile - t0, box: tBox, mesh: tMesh - tCompile - tBox, faces: tFaces - tMesh, edges: performance.now() - tFaces } };
}

/**
 * The final body of a graph as a mesh for a file (`dec_export_stl`): meshed at the quality asked for (not the screen's coarse one), as plain arrays.
 * Answers { ok: false, error } when there is nothing to export (no body, a step that failed, or a body with nothing in it).
 */
export function exportMesh(graph, quality) {
  const picked = exportShape(graph, quality.bodies, undefined, quality.last);
  if (!picked.ok) return picked;
  const { shape, box } = picked;
  const m = shape.mesh({ tolerance: quality.tolerance, angularTolerance: quality.angular });
  const vertices = new Float32Array(m.vertices);
  let bbox = { min: [...box[0]], max: [...box[1]] };
  if (facesOf(shape).length > 300 && vertices.length) { // (the box of the file's own vertices: exact to the mesh, and found in a moment)
    const [lo, hi] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
    for (let i = 0; i < vertices.length; i += 3) for (let k = 0; k < 3; k++) { const v = vertices[i + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
    bbox = { min: lo, max: hi };
  }
  return { ok: true, vertices, triangles: new Uint32Array(m.triangles), faces: m.faceGroups.map((g) => ({ start: g.start, count: g.count })), volume: volume(shape), bbox }; // (`faces`: index ranges, a face each, so a surface clearance can be put on its own)
}

/** The final body of a graph (or only the bodies named) as a STEP file (`dec_export_formats`): the exact solid, as bytes; in millimetres or, with `unit` "in", inches. `names` (a body's id to what the lists call it): the products are named so, a single body too; without it they carry the ids, and a single body "model" (`in_2689`, `f360-export-names`). */
export async function exportStep(graph, bodies, unit, schema, names) {
  const picked = exportShape(graph, bodies, names);
  if (!picked.ok) return picked;
  const { shape, box, named } = picked;
  try {
    // (the unit is a setting of the whole kernel that stays as it was left: it is set every time, millimetres too, or one export in inches would make all the next ones inches; the model is in millimetres either way)
    // (with several bodies, a product for each, named for the body, in one assembly; no colour: `stepout.mjs`)
    if (schema === "brep") return { ok: true, bytes: new TextEncoder().encode(getOC().BRepToolsWrapper.Write(shape.wrapped)), volume: volume(shape), bbox: { min: [...box[0]], max: [...box[1]] } };
    const one = picked.one ?? "model";
    if (schema === "iges" || schema === "iges-solids") return { ok: true, bytes: new Uint8Array(writeIgesFile(named ?? [{ shape, name: one }], { unit: unit === "in" ? "IN" : "MM", solids: schema === "iges-solids" })), volume: volume(shape), bbox: { min: [...box[0]], max: [...box[1]] } };
    const bytes = new Uint8Array(writeStepFile(named ?? [{ shape, name: one }], { unit: unit === "in" ? "INCH" : "MM", modelUnit: "MM", schema }));
    return { ok: true, bytes, volume: volume(shape), bbox: { min: [...box[0]], max: [...box[1]] } };
  } catch (e) {
    return { ok: false, error: `the kernel could not write the STEP file: ${e instanceof Error ? e.message : String(e)}` };
  }
}

/**
 * The views of a drawing (`dec_drawings`): for each request, the bodies it names (all of them when it names none) seen from its direction, as plain 2D pieces with the hidden lines found. One request that cannot be
 * made (a body that is gone) fails the whole answer with the reason; the page keeps what it had.
 */
export function exportViews(graph, requests) {
  const out = [];
  const shapes = new Map(); // (the bodies of a request, made once for all the views that show them)
  for (const r of requests) {
    const key = `${(r.bodies ?? []).join(",")}|${r.apart ? JSON.stringify(r.apart) : ""}`;
    if (!shapes.has(key)) shapes.set(key, r.apart ? apartShape(graph, r.bodies, r.apart) : exportShape(graph, r.bodies?.length ? r.bodies : undefined));
    const picked = shapes.get(key);
    if (!picked.ok) return picked;
    try {
      out.push({ id: r.id, ...viewOf(picked.shape, r.n, r.x) });
    } catch (e) {
      return { ok: false, error: `the kernel could not make a view: ${e instanceof Error ? e.message : String(e)}` };
    }
  }
  return { ok: true, views: out };
}

/** The bodies of a view drawn apart (an exploded drawing): each body's solids moved by its shift. The model is not changed: copies are moved. */
function apartShape(graph, only, apart) {
  const whole = exportShape(graph);
  if (!whole.ok) return whole;
  const fin = finalSolid(graph, compile(graph));
  const ids = only?.length ? only : (fin.markers ?? []).map((m) => m.id);
  const found = ids.length ? lumpsByName(whole.shape, fin.markers ?? [], ids) : null;
  if (!found) return only?.length ? { ok: false, error: "that body is not there any more" } : whole;
  const parts = found.picked.map((p, i) => (apart[ids[i]] ? p.clone().translate(apart[ids[i]]) : p));
  if (!only?.length) parts.push(...found.rest);
  return { ok: true, shape: parts.length === 1 ? parts[0] : makeCompound(parts) };
}

/** What an export is made of: the final solid of the graph, or the solids of the bodies named, and its box; or why there is nothing. */
function exportShape(graph, only, names, last = false) {
  const called = (id) => (names && typeof names[id] === "string" && names[id] ? names[id] : id);
  const results = compile(graph);
  const failed = graph.ops.map((o) => ({ id: o.id, error: results.get(o.id)?.error ?? null })).find((o) => o.error);
  const fin = finalSolid(graph, results);
  // (`last`, `ExportQuality`: only what the graph's last op made will do. A file is written from the last body that could be made; a pull's region is the answer of its own op and of the moves and turns
  // made on it, and the body that stood before a region the kernel refused is no region)
  if (last && (fin?.id !== graph.ops[graph.ops.length - 1]?.id || results.get(fin?.id)?.passed)) return { ok: false, error: results.get(graph.ops[graph.ops.length - 1]?.id)?.error ?? failed?.error ?? "the last step made nothing" };
  if (!fin) return { ok: false, error: failed ? failed.error : "nothing to export yet: make a body" };
  let box = null;
  try { const b = boxOf(fin.shape); box = [b.min, b.max]; } catch { box = null; } // (the exact box for a body of 300 faces or fewer; a quick one round a body of more: the exact box of a 100 tooth worm wheel took 6.7 s of an 11 s export, `in_899`)
  if (!box) return { ok: false, error: "nothing to export: nothing is left of the body" };
  let shape = fin.shape;
  let named = null;
  if (!only?.length && (fin.markers ?? []).length > 1) { // (all the bodies: each is a named product of the file)
    const all = lumpsByName(shape, fin.markers, fin.markers.map((m) => m.id));
    if (all) named = [...all.picked.map((p, i) => ({ shape: p, name: called(fin.markers[i].id) })), ...all.rest.map((p) => ({ shape: p, name: "body" }))];
  }
  if (only?.length) {
    // only some of the bodies: their solids, as one shape
    const found = lumpsByName(shape, fin.markers ?? [], only);
    if (!found) return { ok: false, error: "that body is not there any more" };
    shape = found.picked.length === 1 ? found.picked[0] : makeCompound(found.picked);
    named = found.picked.map((p, i) => ({ shape: p, name: called(only[i]) }));
    const b = boxOf(shape);
    box = [b.min, b.max];
  }
  const sole = !only?.length && (fin.markers ?? []).length === 1 ? fin.markers[0].id : null; // (one body, all of it: its name in the lists when there is one, `f360-export-names`)
  return { ok: true, shape, box, named, ...(sole && names?.[sole] ? { one: names[sole] } : {}) };
}

/** How many bytes the kernel's memory has grown to: it grows and never shrinks, so this is the most it has needed (the page restarts the thread when it is high and nothing is waiting, `in_848`). */
export function heapBytes() {
  try { return getOC().wasmMemory?.buffer.byteLength ?? 0; } catch { return 0; }
}

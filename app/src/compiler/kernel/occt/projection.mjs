// PROJECTION ONTO A SKETCH PLANE (`dec_feature_project_edges`, `in_2703`, `in_2704`): what a body, a face or an edge looks like seen square-on to a plane, as curves lying on that plane. Plain data out, in the
// world's own numbers, in the kinds a drawing can hold:
//   line    two ends                                   (a straight edge; any curve seen edge-on)
//   arc     two ends and a point between               (a circle seen square-on)
//   circle  a centre and a radius                      (a whole circle seen square-on)
//   exact   two ends, a point between, the numbers          (an ellipse: a circle or an ellipse seen aslant, exactly; a B-spline or Bezier: its poles brought onto the plane, which is exactly its projection)
//   points  points the curve goes through              (anything else, a hyperbola, a parabola, an offset curve: an approximation, and the answer says how many there are)
//
// Edges and faces are read edge by edge. A body is its outline: OpenCASCADE's hidden-line projection (`HLRBRep_Algo` through replicad's `makeProjectedEdges`) gives every edge and silhouette of the body in the
// plane, seen and hidden, and the pieces kept are those with the body's shadow on one side and nothing on the other (the shadow is the body's faces, meshed finely and laid on the plane). So a hole that goes
// right through is part of the outline, and an edge inside the shadow is not.
import { edgeByName, namedEdgeRefs } from "./facenames.mjs";
import { piecesOf, pieceBeside, withHalves } from "../splitfaces.mjs";
import { piecesWithin } from "../faceoutline.mjs";
import { pieceSides } from "./piecesides.mjs";
import { makeProjectedEdges, ProjectionCamera, makeVertex, measureDistanceBetween, getOC } from "replicad";
import { facesOf, edgesOf } from "./topo.mjs";
import { lumpsOf, lumpsByName, solidKey, box as boxOf } from "./bodies.mjs";

const SHORT = 1e-6; // (a piece shorter than this, mm, is a point: an edge seen end-on)
const FLAT = 1e-7; // (an ellipse this thin is a line; two radii this close are a circle)
const NEAR = 1e-3; // (an edge is found where it was to this, mm, as the kernel's own finders do)
const MAX_FACES = 2000; // (a body of more faces than this is not projected: said, not waited for)
const SAMPLES = 8; // (the places a piece of the outline is judged at)
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const dist = (a, b) => len(sub(a, b));
const xyz = (p) => [p.X(), p.Y(), p.Z()];
const TAU = Math.PI * 2;
const turn = (a) => ((a % TAU) + TAU) % TAU;
const item = (arr, i) => (arr.Value ? arr.Value(i) : arr.get(i));

/** The straight piece that holds every one of these points of one line, or null when they are one point. */
function spanOf(pts) {
  let far = pts[0], best = 0;
  for (const p of pts) { const d = dist(p, pts[0]); if (d > best) { best = d; far = p; } }
  if (best < SHORT) return null;
  const dir = unit(sub(far, pts[0]));
  let lo = 0, hi = 0;
  for (const p of pts) { const k = dot(sub(p, pts[0]), dir); if (k < lo) lo = k; if (k > hi) hi = k; }
  return { kind: "line", a: add(pts[0], mul(dir, lo)), b: add(pts[0], mul(dir, hi)) };
}
/** Whether these points all lie on one straight line (to `FLAT`). */
function straight(pts) {
  const s = spanOf(pts);
  if (!s) return true;
  const dir = unit(sub(s.b, s.a));
  return pts.every((p) => { const w = sub(p, s.a); return len(sub(w, mul(dir, dot(w, dir)))) < FLAT; });
}

/**
 * One edge as it falls on the plane: `at(t)` is the place on the plane of the edge's point at the share `t` of its own parameter (0 at its start, 1 at its end), and `emit(t0, t1)` is that part of it as curves.
 * `map` brings a point onto the plane and `turnOf` a direction (both affine: the projection along the plane's normal, or the placing of a curve already flat in the camera's own numbers).
 */
function reader(e, map, turnOf, counts) {
  const ad = e._geomAdaptor();
  const f = ad.FirstParameter(), l = ad.LastParameter();
  const at = (t) => map(xyz(ad.Value(f + (l - f) * t)));
  const type = e.geomType;
  const whole = (t0, t1) => t0 === 0 && t1 === 1 && dist(at(0), at(1)) < SHORT;
  if (type === "LINE") return { at, emit: (t0, t1) => { const [a, b] = [at(t0), at(t1)]; return dist(a, b) < SHORT ? [] : [{ kind: "line", a, b }]; } };
  if (type === "CIRCLE" || type === "ELLIPSE") {
    // a circle or an ellipse seen from anywhere is an ellipse: its centre C and two half axes A and B as they fall on the plane, turned to the ellipse's own longest and shortest
    let C, A, B;
    if (type === "CIRCLE") {
      const ci = ad.Circle(), k = unit(xyz(ci.Axis().Direction())), r = ci.Radius();
      const ex = unit(cross(k, Math.abs(k[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), ey = cross(k, ex);
      [C, A, B] = [map(xyz(ci.Location())), turnOf(mul(ex, r)), turnOf(mul(ey, r))];
    } else {
      const el = ad.Ellipse();
      [C, A, B] = [map(xyz(el.Location())), turnOf(mul(xyz(el.XAxis().Direction()), el.MajorRadius())), turnOf(mul(xyz(el.YAxis().Direction()), el.MinorRadius()))];
    }
    const t = 0.5 * Math.atan2(2 * dot(A, B), dot(A, A) - dot(B, B));
    const M = add(mul(A, Math.cos(t)), mul(B, Math.sin(t))), m = add(mul(A, -Math.sin(t)), mul(B, Math.cos(t)));
    const major = len(M), minor = len(m);
    if (major < SHORT) return { at, emit: () => [] };
    const x = unit(M);
    if (minor < FLAT) { // (seen edge-on: the straight piece it covers, which may reach past the chord between its ends)
      return { at, emit: (t0, t1) => {
        const pts = Array.from({ length: 97 }, (_, i) => at(t0 + ((t1 - t0) * i) / 96));
        let lo = Infinity, hi = -Infinity;
        for (const p of pts) { const k = dot(sub(p, C), x); lo = Math.min(lo, k); hi = Math.max(hi, k); }
        if (hi > major * (1 - 2e-3)) hi = major; // (the turn of the curve lies between two of the points)
        if (lo < -major * (1 - 2e-3)) lo = -major;
        return hi - lo < SHORT ? [] : [{ kind: "line", a: add(C, mul(x, lo)), b: add(C, mul(x, hi)) }];
      } };
    }
    const y = unit(m), round = Math.abs(major - minor) < FLAT * Math.max(1, major);
    const angle = (p) => { const w = sub(p, C); return Math.atan2(dot(w, y) / minor, dot(w, x) / major); };
    const curve = (first, last) => ({ kind: "ellipse", centre: C, x, y, n: cross(x, y), major, minor, first, last });
    return { at, emit: (t0, t1) => {
      if (whole(t0, t1)) {
        if (round) return [{ kind: "circle", centre: C, radius: major }];
        const [p, q] = [add(C, M), sub(C, M)]; // (a whole ellipse is two halves: a line of a drawing has two different ends)
        return [{ kind: "exact", a: p, m: add(C, m), b: q, curve: curve(0, Math.PI) }, { kind: "exact", a: q, m: sub(C, m), b: p, curve: curve(Math.PI, TAU) }];
      }
      const [a, mid, b] = [at(t0), at((t0 + t1) / 2), at(t1)];
      if (dist(a, b) < SHORT) return [];
      if (round) return [{ kind: "arc", a, m: mid, b }];
      const sa = angle(a), sweep = turn(angle(b) - sa), through = turn(angle(mid) - sa);
      return [{ kind: "exact", a, m: mid, b, curve: curve(sa, through < sweep ? sa + sweep : sa - (TAU - sweep)) }]; // (the way round that passes the middle)
    } };
  }
  if (type === "BSPLINE_CURVE" || type === "BEZIER_CURVE") {
    try {
      const g = type === "BEZIER_CURVE" ? ad.Bezier() : ad.BSpline(), c = g.get ? g.get() : g;
      const degree = c.Degree(), n = c.NbPoles(), P = c.Poles();
      const poles = Array.from({ length: n }, (_, i) => map(xyz(item(P, i + 1))));
      const W = c.IsRational() ? c.Weights() : null;
      const weights = W ? Array.from({ length: n }, (_, i) => item(W, i + 1)) : null;
      let knots = [0, 1], mults = [degree + 1, degree + 1];
      if (type === "BSPLINE_CURVE") { const K = c.Knots(), Mu = c.Multiplicities(); knots = Array.from({ length: c.NbKnots() }, (_, i) => item(K, i + 1)); mults = Array.from({ length: c.NbKnots() }, (_, i) => item(Mu, i + 1)); }
      const flat = straight(poles);
      const emit = (t0, t1) => {
        const [a, b] = [at(t0), at(t1)];
        if (flat) { const s = spanOf(Array.from({ length: 65 }, (_, i) => at(t0 + ((t1 - t0) * i) / 64))); return s ? [s] : []; } // (seen edge-on)
        if (dist(a, b) < SHORT) { if (t1 - t0 < 1e-6) return []; const h = (t0 + t1) / 2; return [...emit(t0, h), ...emit(h, t1)]; } // (a closed curve: two halves)
        return [{ kind: "exact", a, m: at((t0 + t1) / 2), b, curve: { kind: "spline", degree, poles, ...(weights ? { weights } : {}), knots, mults, first: f + (l - f) * t0, last: f + (l - f) * t1 } }];
      };
      return { at, emit };
    } catch { /* (its numbers cannot be read: it is drawn through points, below) */ }
  }
  // any other curve (a hyperbola, a parabola, an offset curve): points it goes through, which is an approximation and is counted as one
  const emit = (t0, t1) => {
    const pts = Array.from({ length: 17 }, (_, i) => at(t0 + ((t1 - t0) * i) / 16));
    if (straight(pts)) { const s = spanOf(pts); return s ? [s] : []; }
    if (dist(pts[0], pts[16]) < SHORT) { const h = (t0 + t1) / 2; return t1 - t0 < 1e-6 ? [] : [...emit(t0, h), ...emit(h, t1)]; }
    counts.approx++;
    return [{ kind: "points", pts }];
  };
  return { at, emit };
}

const r5 = (p) => p.map((x) => Math.round(x * 1e5)).join(",");
/** A curve's ends and a place between them, whichever way round it was read: two curves with the same are one. */
function keyOf(c) {
  if (c.kind === "circle") return `o|${r5(c.centre)}|${Math.round(c.radius * 1e5)}`;
  const mid = c.kind === "line" ? mul(add(c.a, c.b), 0.5) : c.kind === "points" ? c.pts[(c.pts.length - 1) >> 1] : c.m;
  const [a, b] = c.kind === "points" ? [c.pts[0], c.pts[c.pts.length - 1]] : [c.a, c.b];
  return `${c.kind}|${[r5(a), r5(b)].sort().join("|")}|${r5(mid)}`;
}
/** The curves once each, and the straight ones that lie along one line and touch or overlap as one piece (two edges of the body one behind the other are one line of the picture). */
function tidy(curves) {
  const seen = new Set(), out = [], lines = [];
  for (const c of curves) {
    if (c.kind === "line") { lines.push(c); continue; }
    const k = keyOf(c);
    if (!seen.has(k)) { seen.add(k); out.push(c); }
  }
  const groups = [];
  for (const c of lines) {
    const d = unit(sub(c.b, c.a));
    const g = groups.find((q) => Math.abs(Math.abs(dot(q.d, d)) - 1) < 1e-9 && len(sub(sub(c.a, q.o), mul(q.d, dot(sub(c.a, q.o), q.d)))) < 1e-6 && len(sub(sub(c.b, q.o), mul(q.d, dot(sub(c.b, q.o), q.d)))) < 1e-6);
    if (g) g.spans.push([dot(sub(c.a, g.o), g.d), dot(sub(c.b, g.o), g.d)].sort((p, q) => p - q));
    else groups.push({ o: c.a, d, spans: [[0, len(sub(c.b, c.a))]] });
  }
  for (const g of groups) {
    g.spans.sort((p, q) => p[0] - q[0]);
    let cur = null;
    for (const s of g.spans) {
      if (cur && s[0] <= cur[1] + 1e-6) cur[1] = Math.max(cur[1], s[1]);
      else { if (cur) out.push({ kind: "line", a: add(g.o, mul(g.d, cur[0])), b: add(g.o, mul(g.d, cur[1])) }); cur = [...s]; }
    }
    if (cur) out.push({ kind: "line", a: add(g.o, mul(g.d, cur[0])), b: add(g.o, mul(g.d, cur[1])) });
  }
  return out;
}

/** The shadow of a solid on the plane: its faces as triangles in the plane's two numbers, with a grid to find the ones near a point. */
function shadowOf(solid, frame, tolerance) {
  const tris = [];
  for (const f of facesOf(solid)) {
    let m;
    try { m = f.mesh({ tolerance, angularTolerance: 0.2 }); } catch { continue; }
    const p2 = (ix) => { const w = sub([m.vertices[ix * 3], m.vertices[ix * 3 + 1], m.vertices[ix * 3 + 2]], frame.at); return [dot(w, frame.u), dot(w, frame.v)]; };
    for (let i = 0; i + 2 < m.triangles.length; i += 3) {
      const [a, b, c] = [p2(m.triangles[i]), p2(m.triangles[i + 1]), p2(m.triangles[i + 2])];
      if (Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) > 1e-12) tris.push([a, b, c]);
    }
  }
  try { getOC().BRepTools.Clean(solid.wrapped, true); } catch { /* (the triangles stay on the solid: the next meshing replaces them) */ }
  if (!tris.length) return null;
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const t of tris) for (const p of t) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
  const N = 64, cw = Math.max(x1 - x0, 1e-9) / N, ch = Math.max(y1 - y0, 1e-9) / N;
  const cells = new Map();
  const ci = (x) => Math.max(0, Math.min(N - 1, Math.floor((x - x0) / cw))), cj = (y) => Math.max(0, Math.min(N - 1, Math.floor((y - y0) / ch)));
  for (const t of tris) {
    const [i0, i1] = [ci(Math.min(t[0][0], t[1][0], t[2][0])), ci(Math.max(t[0][0], t[1][0], t[2][0]))];
    const [j0, j1] = [cj(Math.min(t[0][1], t[1][1], t[2][1])), cj(Math.max(t[0][1], t[1][1], t[2][1]))];
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = i * N + j; let list = cells.get(k); if (!list) cells.set(k, (list = [])); list.push(t); }
  }
  const side = (p, a, b) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
  return (p) => {
    if (p[0] < x0 || p[0] > x1 || p[1] < y0 || p[1] > y1) return false;
    for (const [a, b, c] of cells.get(ci(p[0]) * N + cj(p[1])) ?? []) {
      const [s1, s2, s3] = [side(p, a, b), side(p, b, c), side(p, c, a)];
      if ((s1 >= 0 && s2 >= 0 && s3 >= 0) || (s1 <= 0 && s2 <= 0 && s3 <= 0)) return true;
    }
    return false;
  };
}

/** The outline of one solid seen along the plane's normal. */
function outlineOf(solid, frame, counts) {
  if (facesOf(solid).length > MAX_FACES) throw new Error(`the body has more than ${MAX_FACES} faces: its outline is not worked out (project its faces or edges instead)`);
  const { min, max } = boxOf(solid);
  const diag = dist(min, max);
  const tol = Math.max(0.002, Math.min(0.05, diag * 2e-4)), eps = 4 * tol; // (how finely the shadow is meshed, and how far to each side of a piece it is asked about: farther than the mesh is from the true surface)
  const inside = shadowOf(solid, frame, tol);
  if (!inside) throw new Error("the body could not be meshed to find its outline");
  const camera = new ProjectionCamera(frame.at, frame.n, frame.u); // (the plane's own frame: across is its u, up is its v, and the eye looks along its normal)
  const { visible, hidden } = makeProjectedEdges(solid, camera, true);
  const map = (p) => add(frame.at, add(mul(frame.u, p[0]), mul(frame.v, p[1]))); // (the projection's own two numbers, laid on the plane)
  const turnOf = (d) => add(mul(frame.u, d[0]), mul(frame.v, d[1]));
  const to2 = (p) => { const w = sub(p, frame.at); return [dot(w, frame.u), dot(w, frame.v)]; };
  const out = [];
  for (const e of [...visible, ...hidden]) try { // (a piece the kernel cannot be asked about is left out, not the whole outline)
    const r = reader(e, map, turnOf, counts);
    // whether the piece at `t` is outline: the shadow on one side of it and not on the other
    const edge = (t) => {
      const [p, q0, q1] = [to2(r.at(t)), to2(r.at(Math.max(0, t - 1e-3))), to2(r.at(Math.min(1, t + 1e-3)))];
      const d = [q1[0] - q0[0], q1[1] - q0[1]], L = Math.hypot(d[0], d[1]);
      if (L < 1e-12) return false;
      const nx = -d[1] / L, ny = d[0] / L;
      return inside([p[0] + nx * eps, p[1] + ny * eps]) !== inside([p[0] - nx * eps, p[1] - ny * eps]);
    };
    const ts = Array.from({ length: SAMPLES }, (_, i) => (i + 0.5) / SAMPLES);
    const on = ts.map(edge);
    if (on.every((v) => v)) { out.push(...r.emit(0, 1)); continue; }
    if (on.every((v) => !v)) continue;
    // partly outline: the places where it changes are found between the samples, and the parts that are outline are kept
    let from = on[0] ? 0 : null;
    for (let i = 1; i < SAMPLES; i++) {
      if (on[i] === on[i - 1]) continue;
      let [lo, hi] = [ts[i - 1], ts[i]];
      for (let k = 0; k < 14; k++) { const mid = (lo + hi) / 2; if (edge(mid) === on[i - 1]) lo = mid; else hi = mid; }
      const at = (lo + hi) / 2;
      if (on[i]) from = at; else { if (from !== null && at - from > 1e-6) out.push(...r.emit(from, at)); from = null; }
    }
    if (from !== null) out.push(...r.emit(from, 1));
  } catch { continue; }
  return tidy(out);
}

/** The face of the shape that a request names: by the name that lasts where the kernel has one, else where it was last seen. */
function faceOf(shape, present, q) {
  const named = q.name ? (present.faceNames ?? []).find((m) => m.name === q.name) ?? (present.faceNames ?? []).find((m) => m.also?.includes(q.name)) : null;
  if (q.name && present.faceNames?.length && !named) return null; // (a name the body has lost is lost: the face standing where it was last seen is another face, `in_3037`, item 22)
  const target = named ? named.c : q.point;
  const on = []; // (every flat face in the named face's plane)
  const flat = named ? (!named.kind ? unit(named.n) : null) : q.n ? unit(q.n) : null;
  let best = null, bestD = Infinity;
  const probe = makeVertex(target);
  for (const f of facesOf(shape)) {
    if (flat) {
      if (f.geomType !== "PLANE") continue;
      const nrm = unit(((v) => [v.x, v.y, v.z])(f.normalAt()));
      const c = ((v) => [v.x, v.y, v.z])(f.center);
      if (Math.abs(dot(nrm, flat)) < 1 - 1e-6 || Math.abs(dot(sub(c, target), flat)) > 1e-4) continue; // (in the face's own plane, whichever way its surface is said to face)
    }
    let d;
    try { d = measureDistanceBetween(probe, f); } catch { continue; }
    if (flat && named) on.push({ f, d });
    if (d < bestD) { bestD = d; best = f; }
  }
  if (flat && named && on.length > 1) return theNamed(present.faceNames, named, on);
  return best && (flat && named ? true : bestD < 0.05) ? best : null; // (a point of a curved face is a point of its mesh: near the surface, not on it)
}
/**
 * Of several faces in one plane, the one that has the name: by the name's own record of the face, else by its box; else the one the name's middle is plainly nearest. A ring's middle lies in its hole, where an
 * island stands, so the middle alone is not believed where the name has a box (`in_3487`). Null when it cannot be told: the face is then said to be lost.
 */
function theNamed(names, named, on) {
  const own = on.filter((x) => names.byHash?.get(x.f.hashCode) === named.name);
  if (own.length === 1) return own[0].f;
  const boxed = named.lo && named.hi && [...named.lo, ...named.hi].every(Number.isFinite);
  const off = (x) => { if (!boxed) return x.d; const [lo, hi] = x.f.boundingBox.bounds; return Math.max(...[0, 1, 2].flatMap((k) => [Math.abs(lo[k] - named.lo[k]), Math.abs(hi[k] - named.hi[k])])); };
  const [first, second] = on.map((x) => ({ f: x.f, v: off(x) })).sort((a, b) => a.v - b.v);
  return second.v - first.v > 1e-3 ? first.f : null;
}
/** The edge of the shape that a request names, likewise. */
function edgeOf(shape, present, q) {
  let named = null;
  const said = {};
  if (q.name) { try { named = edgeByName(present.edgeNames ?? [], q, said); } catch { return null; } } // (two edges carry the name and neither is where this one stood)
  if (q.name && present.edgeNames?.length && !named) return null; // (a name the body has lost is lost: the edge standing where it was last seen is another edge, `in_3037`, item 22)
  if (said.guess) return null; // (which edge it is would be a guess, and a projection has nowhere to say so but "lost", `in_3487`)
  const want = named ?? q;
  const all = edgesOf(shape).map((e) => { const ad = e._geomAdaptor(), f = ad.FirstParameter(), l = ad.LastParameter(); return { e, s: xyz(ad.Value(f)), t: xyz(ad.Value(l)), m: xyz(ad.Value((f + l) / 2)) }; });
  const same = all.find((x) => dist(x.m, want.mid) < NEAR && ((dist(x.s, want.a) < NEAR && dist(x.t, want.b) < NEAR) || (dist(x.s, want.b) < NEAR && dist(x.t, want.a) < NEAR)));
  if (same) return same.e;
  // half of a round edge is asked for by its own ends (the page shows a whole circle as two halves, begun where it pleases): the edge that its two ends and its middle all lie on
  const probes = [want.mid, want.a, want.b].map((p) => makeVertex(p));
  let near = null, nearD = NEAR;
  for (const x of all) {
    let d = 0;
    try { for (const p of probes) { d = Math.max(d, measureDistanceBetween(p, x.e)); if (d >= nearD) break; } } catch { continue; }
    if (d < nearD) { nearD = d; near = x.e; }
  }
  return near;
}

/** The request with every piece of a face (and the edges between the pieces of an edge's faces) that has been divided since it was picked (`dec_split_face_both_pieces`); a face or an edge that does not say what had divided it is as it was. Where which piece is meant cannot be told, the pieces inside the outline the face kept, or the edges within the stretch a newly picked line had, are taken and named in `guessed`; with neither it is left out and counted as lost (`gone`). */
function onPieces(present, q, order) {
  if (!q.faces?.some((f) => f.cuts) && !q.edges?.some((e) => e.cuts)) return q;
  const gone = [], guessed = [];
  const faces = q.faces?.flatMap((f) => {
    if (!f.cuts || !f.name) return [f];
    const { faces: got, unsure, kin } = piecesOf(present.faceNames, f.name, f.cuts, order);
    if (unsure) {
      const within = f.outline && f.n ? piecesWithin(f.outline, f.n, f.point, kin, (m) => pieceSides(present.shape, m, f.n)) : null;
      if (!within || within.partial || !within.inside.length) { gone.push("face"); return []; }
      guessed.push(...within.inside.map((m) => m.name));
      return within.inside.map((m) => ({ name: m.name, point: m.c, n: m.n }));
    }
    const holder = (present.faceNames ?? []).find((m) => m.name === f.name) ?? (present.faceNames ?? []).find((m) => m.also?.includes(f.name));
    const own = !!holder;
    // the piece that was picked, told by what bounds it (`f.side`): the name may be on another one now
    const told = f.side ? pieceBeside(present.faceNames, present.edgeNames ?? [], f.side, f.cuts, holder, f.n) : null;
    if (told?.gone) { gone.push("face"); return []; }
    if (told) {
      const pieces = withHalves(present.faceNames, told.pieces, f.cuts, order);
      if (told.unsure) guessed.push(...pieces.map((m) => m.name));
      return pieces.length === 1 && pieces[0] === holder ? [f] : pieces.map((m) => ({ name: m.name, point: m.c, ...(f.n ? { n: m.n } : {}) }));
    }
    // (pieces with the same faces beside them: the outline it had when picked is all there is, and only to say so)
    if (!f.side && f.outline && f.n && holder && got.length === 1 && kin.length > 1) {
      const within = piecesWithin(f.outline, f.n, f.point, kin, (m) => pieceSides(present.shape, m, f.n));
      if (within && within.inside.length && !within.inside.includes(holder)) guessed.push(holder.name);
    }
    return got.length === 0 || (got.length === 1 && own) ? [f] : got.map((m) => ({ name: m.name, point: m.c, ...(f.n ? { n: m.n } : {}) }));
  });
  const edges = q.edges?.flatMap((e) => {
    if (!e.cuts || !e.name) return [e];
    const said = {};
    try {
      const got = namedEdgeRefs(present.edgeNames, [e], present.faceNames, order, said);
      if (said.guess || (said.unsure && !e.stretch)) { gone.push("edge"); return []; }
      if (said.unsure || said.moved) guessed.push(...got.map((x) => x.name));
      return got;
    } catch { if (said.gone) { gone.push("edge"); return []; } return [e]; }
  });
  return { ...q, ...(faces ? { faces } : {}), ...(edges ? { edges } : {}), ...(gone.length ? { gone } : {}), ...(guessed.length ? { guessed: [...guessed].sort().join(" ") } : {}) };
}

const kept = new Map(); // (the last answers, by the solids and the request: the same question of the same body is not worked out again)

/**
 * What each request sees (`KernelGraph.projections`): `{ id, curves, approx }`, or `{ id, curves: [], error }` in plain words when what it names is not there or cannot be projected.
 * A request: `{ id, at, u, v, body?, faces?, edges? }`; the plane's frame is `at`, `u`, `v` (unit, square to each other), and it is seen along `u` crossed with `v`.
 */
export function projectionsOf(present, requests, order) {
  const lumps = lumpsOf(present.shape);
  let allKey = null;
  return requests.map((asked) => {
    const q = onPieces(present, asked, order);
    // (an outline is of one body: it is kept by that body alone, so a change to another body of the model does not have it worked out again; faces and edges are found in the whole model, and kept by all of it)
    const outline = q.body !== undefined || (!asked.faces?.length && !asked.edges?.length);
    let solid = null;
    if (outline) { try { solid = q.body && present.markers ? lumpsByName(present.shape, present.markers, [q.body])?.picked[0] ?? null : lumps.length === 1 ? lumps[0] : null; } catch { solid = null; } }
    const shapeKey = solid ? solidKey(solid) : (allKey ??= lumps.map(solidKey).join("/"));
    const key = `${shapeKey}#${JSON.stringify([q, q.faces?.map((f) => (present.faceNames ?? []).find((m) => m.name === f.name) ?? null), q.edges?.map((e) => (present.edgeNames ?? []).find((m) => m.name === e.name) ?? null)])}`;
    const hit = kept.get(key);
    if (hit) return hit;
    const u = unit(q.u), v = unit(q.v), n = unit(cross(u, v));
    const frame = { at: q.at, u, v, n };
    const counts = { approx: 0 };
    let answer;
    try {
      const curves = [];
      const lost = [...(q.gone ?? [])];
      if (outline) {
        if (!solid) throw new Error("the body it was projected from is not there any more");
        curves.push(...outlineOf(solid, frame, counts));
      } else {
        const onto = (p) => { const k = dot(sub(p, frame.at), n); return [p[0] - n[0] * k, p[1] - n[1] * k, p[2] - n[2] * k]; };
        const flatten = (d) => sub(d, mul(n, dot(d, n)));
        const read = (e) => { try { curves.push(...reader(e, onto, flatten, counts).emit(0, 1)); } catch { /* (an edge that cannot be read is left out) */ } };
        for (const f of q.faces ?? []) { const face = faceOf(present.shape, present, f); if (face) edgesOf(face).forEach(read); else lost.push("face"); }
        for (const e of q.edges ?? []) { const edge = edgeOf(present.shape, present, e); if (edge) read(edge); else lost.push("edge"); }
        if (lost.length && !curves.length) throw new Error(lost.length === 1 ? (lost[0] === "face" ? "the face it was projected from is not there any more" : "the edge it was projected from is not there any more") : "the faces and edges it was projected from are not there any more");
      }
      const out = tidy(curves);
      if (!out.length) throw new Error("nothing of it shows on this plane: it is seen end-on");
      answer = { id: q.id, curves: out, approx: counts.approx, ...(lost.length ? { lost: lost.length } : {}), ...(q.guessed ? { guessed: q.guessed } : {}) };
    } catch (e) {
      answer = { id: q.id, curves: [], approx: 0, error: e instanceof Error ? e.message : String(e) };
    }
    kept.set(key, answer);
    while (kept.size > 24) kept.delete(kept.keys().next().value);
    return answer;
  });
}

// A VIEW OF A BODY FOR A DRAWING (`dec_drawings`): the body seen straight on from a direction, its edges as 2D pieces in the view's own frame (x to the right, y up, millimetres, no scale),
// the ones that can be seen and the ones that are hidden behind the body. OpenCASCADE's exact hidden-line removal (`HLRBRep_Algo`, `HLRBRep_HLRToShape`) does the work; this file is the only place
// that knows it (`inv_kernel_boundary`). Plain data out: `{ visible, hidden }`, each a list of pieces `{ k: "line", a, b }`, `{ k: "arc", a, b, mid }`, `{ k: "circle", c, r }` or `{ k: "poly", pts }`.
import { getOC, downcast, Edge } from "replicad";

const POLY = 48; // (the points a curve that is neither a line nor a circle is drawn through)
const near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-6;
const r4 = (n) => Math.round(n * 1e6) / 1e6;
const xy = (v) => [r4(v.x), r4(v.y)];

/** The circle through three points (centre and radius), or null when they lie in a line. */
function circleThrough(a, b, c) {
  const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
  if (Math.abs(d) < 1e-9) return null;
  const [a2, b2, c2] = [a[0] * a[0] + a[1] * a[1], b[0] * b[0] + b[1] * b[1], c[0] * c[0] + c[1] * c[1]];
  const cx = (a2 * (b[1] - c[1]) + b2 * (c[1] - a[1]) + c2 * (a[1] - b[1])) / d;
  const cy = (a2 * (c[0] - b[0]) + b2 * (a[0] - c[0]) + c2 * (b[0] - a[0])) / d;
  return { c: [cx, cy], r: Math.hypot(a[0] - cx, a[1] - cy) };
}

/** One edge of a view as a piece; a zero-length one is nothing. */
function pieceOf(edge) {
  const [a, b] = [xy(edge.startPoint), xy(edge.endPoint)];
  const closed = near(a, b);
  const type = edge.geomType;
  if (type === "LINE") return closed ? null : { k: "line", a, b };
  if (type === "CIRCLE") {
    if (closed) {
      const c = circleThrough(xy(edge.pointAt(0)), xy(edge.pointAt(1 / 3)), xy(edge.pointAt(2 / 3)));
      return c ? { k: "circle", c: c.c.map(r4), r: r4(c.r) } : null;
    }
    return { k: "arc", a, b, mid: xy(edge.pointAt(0.5)) };
  }
  const pts = [];
  for (let i = 0; i <= POLY; i++) pts.push(xy(edge.pointAt(i / POLY)));
  // (a circle the algorithm gave as a spline or an ellipse that is really round, seen square on: an arc or a circle, so it has a radius to dimension)
  const round = circleThrough(pts[0], pts[POLY / 2], pts[POLY - 1]);
  if (round && round.r < 1e5 && pts.every((q) => Math.abs(Math.hypot(q[0] - round.c[0], q[1] - round.c[1]) - round.r) < 1e-3 * round.r + 1e-4)) {
    if (closed) return { k: "circle", c: round.c.map(r4), r: r4(round.r) };
    return { k: "arc", a, b, mid: pts[POLY / 2] };
  }
  return { k: "poly", pts };
}

/** A curve whose points lie in a line (a circle seen edge on) is a line from its first point to its last, or from end to end of its extent when it doubles back. */
function flatCurves(pieces) {
  return pieces.map((p) => {
    if (p.k !== "poly") return p;
    const [a, b] = [p.pts[0], p.pts[p.pts.length - 1]];
    const span = Math.max(...p.pts.map((q) => Math.hypot(q[0] - a[0], q[1] - a[1])));
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const dir = len > 1e-9 ? [(b[0] - a[0]) / len, (b[1] - a[1]) / len] : span > 1e-9 ? (() => { const f = p.pts.find((q) => Math.hypot(q[0] - a[0], q[1] - a[1]) > 1e-9); const d = Math.hypot(f[0] - a[0], f[1] - a[1]); return [(f[0] - a[0]) / d, (f[1] - a[1]) / d]; })() : null;
    if (!dir) return null;
    if (!p.pts.every((q) => Math.abs((q[0] - a[0]) * dir[1] - (q[1] - a[1]) * dir[0]) < 1e-5)) return p;
    const ts = p.pts.map((q) => (q[0] - a[0]) * dir[0] + (q[1] - a[1]) * dir[1]);
    const [lo, hi] = [Math.min(...ts), Math.max(...ts)];
    return { k: "line", a: [r4(a[0] + dir[0] * lo), r4(a[1] + dir[1] * lo)], b: [r4(a[0] + dir[0] * hi), r4(a[1] + dir[1] * hi)] };
  }).filter(Boolean);
}

/** Two arcs of one circle that meet end to end and close it are one circle. */
function joinedArcs(pieces) {
  const arcs = pieces.filter((p) => p.k === "arc");
  const used = new Set();
  const circles = [];
  for (const p of arcs) {
    if (used.has(p)) continue;
    const c = circleThrough(p.a, p.mid, p.b);
    if (!c) continue;
    const other = arcs.find((q) => q !== p && !used.has(q) && ((near(q.a, p.b) && near(q.b, p.a)) || (near(q.a, p.a) && near(q.b, p.b))) && (() => { const d = circleThrough(q.a, q.mid, q.b); return d && Math.abs(d.r - c.r) < 1e-4 && near(d.c, c.c); })());
    if (other) { used.add(p); used.add(other); circles.push({ k: "circle", c: c.c.map(r4), r: r4(c.r) }); }
  }
  return [...pieces.filter((p) => !used.has(p)), ...circles];
}

/**
 * Straight pieces that lie on one line and touch or overlap are one line: a round wall's seam (or any edge the kernel cut in two) leaves a stray point in the middle of a line, which is not a corner of the part.
 */
function joinedLines(pieces) {
  const lines = pieces.filter((p) => p.k === "line").map((p) => ({ ...p }));
  const rest = pieces.filter((p) => p.k !== "line");
  const EPS = 1e-4;
  let again = true;
  while (again) {
    again = false;
    outer: for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) {
      const A = lines[i], B = lines[j];
      const d = [A.b[0] - A.a[0], A.b[1] - A.a[1]], L = Math.hypot(d[0], d[1]);
      if (L < EPS) continue;
      const u = [d[0] / L, d[1] / L];
      const off = (q) => Math.abs((q[0] - A.a[0]) * u[1] - (q[1] - A.a[1]) * u[0]);
      if (off(B.a) > EPS || off(B.b) > EPS) continue;
      const t = (q) => (q[0] - A.a[0]) * u[0] + (q[1] - A.a[1]) * u[1];
      const ts = [[t(A.a), A.a], [t(A.b), A.b], [t(B.a), B.a], [t(B.b), B.b]].sort((x, y) => x[0] - y[0]);
      const [a0, a1, b0, b1] = [Math.min(t(A.a), t(A.b)), Math.max(t(A.a), t(A.b)), Math.min(t(B.a), t(B.b)), Math.max(t(B.a), t(B.b))];
      if (b0 > a1 + EPS || a0 > b1 + EPS) continue; // (a gap between them: two lines)
      lines[i] = { ...A, a: ts[0][1], b: ts[3][1] };
      lines.splice(j, 1);
      again = true;
      break outer;
    }
  }
  return [...rest, ...lines];
}
/** The pieces of the edges in a compound the algorithm made (null when it made none). */
function piecesOf(compound) {
  if (!compound || compound.IsNull()) return [];
  const oc = getOC();
  const out = [];
  // (every edge the explorer meets, none skipped as "the same" as another: the two halves of a circle the algorithm cut at its seam must both come)
  const explorer = new oc.TopExp_Explorer(compound, oc.TopAbs_ShapeEnum.TopAbs_EDGE, oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
  try {
    while (explorer.More()) {
      let edge = null;
      try { edge = new Edge(downcast(explorer.Current())); const p = pieceOf(edge); if (p) out.push(p); } catch { /* (an edge the kernel cannot read is left out) */ } finally { try { edge?.delete(); } catch { /* (already gone) */ } }
      explorer.Next();
    }
  } finally { explorer.delete(); }
  return joinedLines(joinedArcs(flatCurves(out)));
}

/**
 * `shape` seen from the direction `n` (a unit vector from the body toward the eye) with `x` (a unit vector perpendicular to it) running to the right of the view; the up of the view is `n` crossed with `x`.
 * Sharp edges and outlines (the lines a round wall shows at its sides) are both given; the smooth edges where faces meet tangent (the edge of a fillet, the seam of a round wall) are not.
 */
export function viewOf(shape, n, x) {
  const oc = getOC();
  const axes = new oc.gp_Ax2(new oc.gp_Pnt(0, 0, 0), new oc.gp_Dir(n[0], n[1], n[2]), new oc.gp_Dir(x[0], x[1], x[2]));
  const projector = new oc.HLRAlgo_Projector(axes);
  const algo = new oc.HLRBRep_Algo();
  try {
    // a round wall's seam (the edge a cylinder or a cone is closed along) has the same face on both sides and is not an edge of the part: with its regularity known it is a smooth edge and is not drawn (`in_2764`)
    try { oc.BRepLib.EncodeRegularity(shape.wrapped, 1e-5); } catch { /* (an older kernel build: the seam stays, as before) */ }
    algo.Add(shape.wrapped, 0);
    algo.Projector(projector);
    algo.Update();
    algo.Hide();
    const shapes = new oc.HLRBRep_HLRToShape(algo);
    const made = [];
    const take = (name) => { const c = shapes[name](); made.push(c); return piecesOf(c); }; // (the compounds are kept to be freed)
    try {
      return { visible: joinedLines([...take("VCompound"), ...take("OutLineVCompound")]), hidden: joinedLines([...take("HCompound"), ...take("OutLineHCompound")]) };
    } finally { for (const c of made) { try { c.delete(); } catch { /* (already gone) */ } } shapes.delete(); }
  } finally { algo.delete(); projector.delete(); axes.delete(); }
}

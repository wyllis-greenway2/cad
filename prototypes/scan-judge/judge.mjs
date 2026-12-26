// Snapping by evidence (throwaway, `q_photo_to_cad`). Two values are made one only when (1) each is measured well enough to matter and
// (2) their difference is no more than the measuring error explains. `k` is how many errors are allowed: the dial.
// Takes the measured shapes of `phototrace.mjs` and gives the changes its `build` lays over them.

const hyp = Math.hypot, RIGHT = Math.PI / 2;
const CORRELATED_PX = 4; // neighbouring edge points err together: this many pixels count as one reading
const FLOOR_PX = 0.35; // no edge is known better than this, however long it is
const FINE_PX = 4; // a value whose error is wider than this cannot show that it equals anything

function solve3(m, v) { // inverse of a 3x3 applied to v, and the inverse's diagonal
  const [a, b, c, d, e, f, g, h, i] = m, A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, det = a * A + b * B + c * C;
  if (Math.abs(det) < 1e-12) return null;
  const inv = [A, c * h - b * i, b * f - c * e, B, a * i - c * g, c * d - a * f, C, b * g - a * h, a * e - b * d].map((x) => x / det);
  return { x: [0, 1, 2].map((r) => inv[r * 3] * v[0] + inv[r * 3 + 1] * v[1] + inv[r * 3 + 2] * v[2]), diag: [inv[0], inv[4], inv[8]] };
}

/** A circle through points, with how well its centre and radius are known. */
function circle(pts, c0, r0, px) {
  let [cx, cy] = c0, r = r0, last = null;
  for (let pass = 0; pass < 6; pass++) {
    const m = new Array(9).fill(0), v = [0, 0, 0];
    let ss = 0;
    for (const p of pts) {
      const d = hyp(p[0] - cx, p[1] - cy) || 1e-9, e = d - r, j = [-(p[0] - cx) / d, -(p[1] - cy) / d, -1];
      ss += e * e;
      for (let a = 0; a < 3; a++) { v[a] -= j[a] * e; for (let b = 0; b < 3; b++) m[a * 3 + b] += j[a] * j[b]; }
    }
    const s = solve3(m, v);
    if (!s) break;
    cx += s.x[0]; cy += s.x[1]; r += s.x[2];
    last = { diag: s.diag, rms: Math.sqrt(ss / pts.length) };
  }
  if (!last) return null;
  // n points spaced closer than the error's reach tell no more than length / reach of them
  const length = pts.reduce((t, p, i) => (i ? t + hyp(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);
  const worth = Math.max(1, pts.length / Math.max(3, length / (CORRELATED_PX * px)));
  const err = (i) => hyp(Math.sqrt(last.diag[i] * worth) * last.rms, FLOOR_PX * px);
  return { c: [cx, cy], r, ex: err(0), ey: err(1), er: err(2), rms: last.rms };
}

/** Values that the evidence cannot tell apart, made into groups: every member within k errors of the group's weighted mean. */
function groups(items, value, error, k) {
  const sorted = [...items].sort((a, b) => value(a) - value(b)), out = [];
  const mean = (g) => g.reduce((t, i) => t + value(i) / error(i) ** 2, 0) / g.reduce((t, i) => t + 1 / error(i) ** 2, 0);
  let group = [];
  const close = () => { if (group.length > 1) out.push({ items: group, value: mean(group) }); };
  for (const item of sorted) {
    const next = [...group, item], m = mean(next);
    if (next.every((i) => Math.abs(value(i) - m) <= k * error(i))) group = next;
    else { close(); group = [item]; }
  }
  close();
  return out;
}

// `found`, if given, is filled with what was made one, for a page to list (`prototypes/scan-guided`).
export function judge(shapes, tol, k, found = []) {
  if (!k) return [];
  const px = tol / 2, ops = [];
  const fine = (e) => k * e <= FINE_PX * px * 1.5;
  const rounds = [], lines = [];
  shapes.forEach((f, l) => {
    const list = f.circle ? [f.circle] : f.prims, n = list.length;
    list.forEach((pr, i) => {
      const id = `${l}:${i}`;
      if (pr.k === "line") {
        const a = pr.pts[0], b = pr.pts[pr.pts.length - 1], length = hyp(b[0] - a[0], b[1] - a[1]);
        const readings = Math.max(2, length / (CORRELATED_PX * px));
        const spread = Math.sqrt(pr.mse);
        lines.push({ id, l, pr, length, turn: Math.atan2(pr.dir[1], pr.dir[0]), eturn: hyp((spread * Math.sqrt(12 / readings)) / (length || 1), (FLOOR_PX * px) / (length || 1)),
          off: hyp(spread / Math.sqrt(readings), FLOOR_PX * px) });
        return;
      }
      // A radius is a size of the part only for a whole hole or boss, or an arc that joins two straight sides.
      const whole = !!f.circle, joins = !whole && list[(i - 1 + n) % n].k === "line" && list[(i + 1) % n].k === "line";
      if (!whole && !joins) return;
      const fit = circle(pr.pts, pr.c, pr.r, px);
      if (fit && fit.rms <= tol) rounds.push({ id, l, i, n, whole, joins, sweep: Math.abs(pr.sweep), ...fit });
    });
  });

  // sides square to the drawing
  const square = new Set();
  for (const s of lines) {
    const off = Math.round(s.turn / RIGHT) * RIGHT - s.turn;
    if (Math.abs(off) <= k * s.eturn && k * s.eturn < 0.05) { square.add(s.id); ops.push({ type: "square", ids: [s.id] }); found.push({ kind: "square", ids: [s.id] }); }
  }
  // one radius
  for (const g of groups(rounds.filter((r) => fine(r.er)), (r) => r.r, (r) => r.er, k)) {
    const ids = g.items.map((r) => r.id), pairs = [];
    for (const r of g.items) if (r.joins) for (const [other, at] of [[(r.i - 1 + r.n) % r.n, 0], [(r.i + 1) % r.n, 1]]) {
      // smooth only where the trace already is: the line runs square to the radius at the join
      const f = shapes[r.l], pts = f.prims[r.i].pts, join = pts[at ? pts.length - 1 : 0], line = f.prims[other];
      const away = Math.abs((join[0] - r.c[0]) * line.dir[0] + (join[1] - r.c[1]) * line.dir[1]) / (hyp(join[0] - r.c[0], join[1] - r.c[1]) || 1);
      if (away < 0.35) pairs.push(at ? [r.id, `${r.l}:${other}`] : [`${r.l}:${other}`, r.id]);
    }
    ops.push({ type: "equal", ids });
    found.push({ kind: "radius", ids });
    if (pairs.length) ops.push({ type: "tangent", ids, pairs });
  }
  // rows, columns (so shared centres too), for whole and half rounds
  const centred = rounds.filter((r) => r.whole || r.sweep > 3);
  const to = {};
  for (const [axis, i, e] of [["x", 0, "ex"], ["y", 1, "ey"]]) {
    for (const g of groups(centred.filter((r) => fine(r[e])), (r) => r.c[i], (r) => r[e], k)) {
      found.push({ kind: axis === "x" ? "column" : "row", ids: g.items.map((r) => r.id) });
      for (const r of g.items) (to[r.id] ||= {})[axis] = g.value;
    }
  }
  // equal insets from the outer straight sides
  const insets = [];
  for (const [axis, i] of [["x", 0], ["y", 1]]) {
    const sides = lines.filter((s) => s.l === 0 && square.has(s.id) && Math.abs(s.pr.dir[i]) < 0.5);
    if (sides.length < 2) continue;
    const at = sides.map((s) => s.pr.at[i]), lo = Math.min(...at), hi = Math.max(...at);
    const errorAt = (v) => sides.find((s) => s.pr.at[i] === v).off;
    for (const r of centred) {
      if (!r.whole || r.l === 0 || r.c[i] <= lo || r.c[i] >= hi) continue;
      const near = r.c[i] - lo < hi - r.c[i] ? lo : hi, gap = Math.abs(r.c[i] - near);
      const error = hyp(i ? r.ey : r.ex, errorAt(near));
      if (gap < 0.3 * (hi - lo) && fine(error)) insets.push({ r, axis, near, gap, error, sign: Math.sign(r.c[i] - near) });
    }
  }
  for (const g of groups(insets, (q) => q.gap, (q) => q.error, k)) {
    found.push({ kind: "inset", ids: [...new Set(g.items.map((q) => q.r.id))], value: g.value, parts: g.items.map((q) => ({ id: q.r.id, axis: q.axis, near: q.near, sign: q.sign })) });
    for (const q of g.items) (to[q.r.id] ||= {})[q.axis] = q.near + q.sign * g.value;
  }
  if (Object.keys(to).length) ops.push({ type: "place", ids: Object.keys(to), to });
  return ops;
}

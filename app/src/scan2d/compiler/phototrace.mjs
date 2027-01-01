// Tracing a flat part in a photo into straight lines, arcs and circles (`dec_scan_part`). Pure: pixels in, shapes in
// millimetres out. Taken from `prototypes/photo-outline` (camera tilt and the picked-piece tools were left out).
// The edge found is never altered: what the cleanup changes is laid over a copy of it (`build`, `snap`).

const hyp = Math.hypot;

import { findLoops, resample } from "./phototrace-mask.mjs";
import { fitLine, fitCircle, segment, polygon } from "./phototrace-fit.mjs";
import { findTilt } from "./phototrace-tilt.mjs";


const rot = ([x, y], a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];

/** Where two neighbouring pieces meet, near the break found in the data. */
function join(a, b, near, tol) {
  let found = [];
  if (a.k === "line" && b.k === "line") {
    const d = a.dir[0] * b.dir[1] - a.dir[1] * b.dir[0];
    if (Math.abs(d) > 0.05) { const t = ((b.at[0] - a.at[0]) * b.dir[1] - (b.at[1] - a.at[1]) * b.dir[0]) / d; found = [[a.at[0] + t * a.dir[0], a.at[1] + t * a.dir[1]]]; }
  } else if (a.k !== b.k) {
    const l = a.k === "line" ? a : b, c = a.k === "line" ? b : a;
    const t = (c.c[0] - l.at[0]) * l.dir[0] + (c.c[1] - l.at[1]) * l.dir[1], foot = [l.at[0] + t * l.dir[0], l.at[1] + t * l.dir[1]];
    const h2 = c.r ** 2 - hyp(c.c[0] - foot[0], c.c[1] - foot[1]) ** 2, h = Math.sqrt(Math.max(0, h2));
    const touching = Math.abs(hyp(c.c[0] - foot[0], c.c[1] - foot[1]) - c.r) < tol; // a fillet: one point, not two that straddle it
    if (touching && c.set) return foot; // a join that was asked to be smooth, wherever it falls
    found = touching || h2 <= 0 ? [foot] : [[foot[0] + h * l.dir[0], foot[1] + h * l.dir[1]], [foot[0] - h * l.dir[0], foot[1] - h * l.dir[1]]];
  }
  const off = (v) => hyp(v[0] - near[0], v[1] - near[1]);
  found.sort((u, v) => off(u) - off(v));
  if (found.length && off(found[0]) <= 4 * tol) return found[0];
  const l = a.k === "line" ? a : b.k === "line" ? b : null; // stay on a line so it stays square
  if (!l) return near;
  const t = (near[0] - l.at[0]) * l.dir[0] + (near[1] - l.at[1]) * l.dir[1];
  return [l.at[0] + t * l.dir[0], l.at[1] + t * l.dir[1]];
}

const TURN = 2 * Math.PI;
const deep = (v) => Array.isArray(v) ? v.map(deep) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === "pts" || k === "doubt" ? x : deep(x)])) : v;
const normal = (dir) => [-dir[1], dir[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const offSquare = (dir) => { const t = Math.atan2(dir[1], dir[0]); return Math.round(t / (Math.PI / 2)) * (Math.PI / 2) - t; };
const isRound = (pr) => pr && pr.k !== "line";

/** Loops in millimetres to what was measured: lines, arcs and circles with their traced points, nothing made to agree. */
function measure(loops, tol) {
  const shapes = loops.map((loop) => {
    const p = resample(loop, tol * 0.6, 4000);
    const whole = fitCircle(p, 0, p.length - 1);
    if (whole && whole.max <= 2.5 * tol && Math.sqrt(whole.mse) <= tol && Math.abs(whole.sweep) > 5.8) return polygon(p, whole, tol) ?? { circle: { ...whole, k: "circle", sweep: TURN, pts: p } };
    return segment(p, tol);
  }).filter((f) => f.circle || f.prims.length > 1 || f.prims[0].k !== "line"); // (a sliver thinner than the tolerance: one line, no feature)
  return { shapes, angle: levelOf(shapes) };
}

/** The turn that lays the drawing level: the way most long sides agree on, square to it counting too. A mean of all of them would let one
 *  slanted side tip a level part. */
function levelOf(shapes) {
  const sides = shapes.flatMap((f) => f.circle ? [] : f.prims.filter((pr) => pr.k === "line").map((pr) => {
    const a = pr.pts[0], b = pr.pts[pr.pts.length - 1];
    return { t: Math.atan2(pr.dir[1], pr.dir[0]), len: hyp(b[0] - a[0], b[1] - a[1]) };
  }));
  const apart = (a, b) => Math.atan2(Math.sin(4 * (a - b)), Math.cos(4 * (a - b))) / 4, WINDOW = 0.026;
  let best = null, most = 0;
  for (const s of sides) {
    const held = sides.reduce((t, o) => t + (Math.abs(apart(o.t, s.t)) < WINDOW ? o.len ** 1.5 : 0), 0);
    if (held > most) { most = held; best = s; }
  }
  if (!best) return 0;
  let sn = 0, cs = 0;
  for (const o of sides) if (Math.abs(apart(o.t, best.t)) < WINDOW) { sn += o.len ** 2 * Math.sin(4 * o.t); cs += o.len ** 2 * Math.cos(4 * o.t); }
  return Math.atan2(sn, cs) / 4;
}

/** Each traced point of each piece told how much its place is in doubt, millimetres: that of the found edge point under it. */
function withDoubt(shapes, found, toPhoto, mmPerPx) {
  if (!found.doubt) return;
  const CELL = 4, cells = new Map(), key = (i, j) => i * 100003 + j;
  found.forEach((loop, l) => loop.forEach(([x, y], n) => { const at = key(Math.floor(x / CELL), Math.floor(y / CELL)); (cells.get(at) || cells.set(at, []).get(at)).push([x, y, found.doubt[l][n]]); }));
  const under = (p) => {
    const [x, y] = toPhoto(p), i = Math.floor(x / CELL), j = Math.floor(y / CELL);
    let best = Infinity, doubt = 0;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of cells.get(key(i + a, j + b)) || []) { const d = (q[0] - x) ** 2 + (q[1] - y) ** 2; if (d < best) { best = d; doubt = q[2]; } }
    return doubt * mmPerPx;
  };
  for (const f of shapes) for (const pr of f.circle ? [f.circle] : f.prims) pr.doubt = pr.pts.map(under);
}

/** Turn every point by -angle and scale by k. */
function place(shapes, angle, k) {
  const at = (v) => { const [x, y] = rot(v, -angle); return [x * k, y * k]; };
  const one = (pr) => {
    pr.pts = pr.pts.map(at);
    if (pr.k === "line") { pr.at = at(pr.at); pr.dir = rot(pr.dir, -angle); } else { pr.c = at(pr.c); pr.r *= k; }
  };
  for (const f of shapes) if (f.circle) one(f.circle); else { f.prims.forEach(one); f.breaks = f.breaks.map(at); }
}

const byId = (shapes) => new Map(shapes.flatMap((f, l) => (f.circle ? [f.circle] : f.prims).map((pr, k) => [`${l}:${k}`, pr])));

/** The centre of radius `r` touching two lines, on the given side of each; null when they are parallel. */
function between(a, sa, b, sb, r) {
  const na = normal(a.dir), nb = normal(b.dir), det = na[0] * nb[1] - na[1] * nb[0];
  if (Math.abs(det) < 0.2) return null;
  const u = dot(na, a.at) + sa * r, v = dot(nb, b.at) + sb * r;
  return [(u * nb[1] - v * na[1]) / det, (na[0] * v - nb[0] * u) / det];
}

/** Sides that are not square: at a half or a third of a right angle if they all but are, else parallel or square to each other. */
function aimLines(lines, tryIt, tol) {
  const size = (pr) => hyp(pr.pts[pr.pts.length - 1][0] - pr.pts[0][0], pr.pts[pr.pts.length - 1][1] - pr.pts[0][1]);
  const slant = lines.filter(([, pr]) => Math.abs(offSquare(pr.dir)) > 1e-9).map(([id, pr]) => ({ id, len: size(pr), angle: ((Math.atan2(pr.dir[1], pr.dir[0]) % Math.PI) + Math.PI) % Math.PI })).filter((o) => o.len >= 14 * tol).sort((a, b) => b.len - a.len);
  const apart = (a, b, period) => Math.abs(((a - b) % period + period * 1.5) % period - period / 2);
  const done = new Set();
  for (const step of [Math.PI / 4, Math.PI / 6]) for (const item of slant) {
    if (done.has(item.id)) continue;
    const to = Math.round(item.angle / step) * step;
    if (apart(item.angle, to, Math.PI) < 0.03 && tryIt({ type: "aim", ids: [item.id], angle: to, label: "a side at a round angle", trust: 1 }, "position")) done.add(item.id); // i18n:ok a change's own note, not shown in the app
  }
  for (const lead of slant) {
    if (done.has(lead.id)) continue;
    const group = slant.filter((o) => !done.has(o.id) && apart(o.angle, lead.angle, Math.PI / 2) < 0.035);
    if (group.length < 2) continue;
    // the mean turn from the longest, each side counting by the square of its length
    let sum = 0, weight = 0;
    for (const o of group) { const d = ((o.angle - lead.angle) % (Math.PI / 2) + Math.PI * 0.75) % (Math.PI / 2) - Math.PI / 4; sum += d * o.len ** 2; weight += o.len ** 2; }
    const base = lead.angle + sum / weight;
    for (const o of group) {
      const quarter = Math.round((o.angle - base) / (Math.PI / 2));
      if (tryIt({ type: "aim", ids: [o.id], trust: trusted(group.length) - 0.25, angle: base + quarter * Math.PI / 2, label: "sides parallel or square to each other" }, "position")) done.add(o.id); // i18n:ok a change's own note, not shown in the app
    }
  }
}

const ORDER = ["straight", "square", "aim", "collinear", "circle", "equal", "concentric", "place", "about", "wall", "tangent"];
/** How much a relation is believed by how many features show it: two prove it once, each more adds a little. */
const trusted = (witnesses) => Math.min(2, 1 + 0.25 * Math.max(0, witnesses - 2));
/** The changes the person asked for, laid over a copy of what was measured. */
function apply(shapes, ops) {
  const S = deep(shapes), at = byId(S), all = ops.flatMap((op) => op.parts || [op]); // one change may have parts: a corner is a size and two smooth joins
  for (const type of ORDER) all.forEach((op) => {
    if (op.type !== type) return;
    const picked = (op.ids || []).map((id) => at.get(id)).filter(Boolean), round = picked.filter(isRound);
    if (type === "straight") for (const pr of picked) {
      if (pr.k === "arc") Object.assign(pr, fitLine(pr.pts, 0, pr.pts.length - 1), { along: pr.pts });
      const a = pr.pts[0], b = pr.pts[pr.pts.length - 1];
      if (pr.along && (b[0] - a[0]) * pr.dir[0] + (b[1] - a[1]) * pr.dir[1] < 0) pr.dir = [-pr.dir[0], -pr.dir[1]];
    }
    if (type === "place") for (const [id, to] of Object.entries(op.to)) {
      const pr = at.get(id);
      if (pr && isRound(pr)) { pr.c = [to.x ?? pr.c[0], to.y ?? pr.c[1]]; pr.set = true; }
    }
    if (type === "square") for (const pr of picked) {
      if (pr.k !== "line") continue;
      const t = Math.atan2(pr.dir[1], pr.dir[0]) + offSquare(pr.dir);
      pr.dir = [Math.round(Math.cos(t)), Math.round(Math.sin(t))];
    }
    if (type === "aim") for (const pr of picked) {
      if (pr.k !== "line") continue;
      const u = [Math.cos(op.angle), Math.sin(op.angle)], way = dot(u, pr.dir) < 0 ? -1 : 1;
      pr.dir = [u[0] * way, u[1] * way];
    }
    if (type === "collinear" && picked.length > 1) {
      // one line: the offset across it the longer pieces say most
      const n = normal(picked[0].dir), weight = picked.map((pr) => pr.pts.length);
      const off = picked.reduce((t, pr, k) => t + dot(n, pr.at) * weight[k], 0) / weight.reduce((t, v) => t + v, 0);
      for (const pr of picked) { const move = off - dot(n, pr.at); pr.at = [pr.at[0] + n[0] * move, pr.at[1] + n[1] * move]; }
    }
    if (type === "circle" && round.length > 1) {
      const pts = round.flatMap((pr) => pr.pts), fit = fitCircle(pts, 0, pts.length - 1);
      if (fit) for (const pr of round) { pr.c = [...fit.c]; pr.r = fit.r; pr.set = true; }
    }
    if (type === "equal" && round.length) {
      const weight = round.map((pr) => Math.abs(pr.sweep)), r = round.reduce((t, pr, k) => t + pr.r * weight[k], 0) / weight.reduce((t, v) => t + v, 0);
      for (const pr of round) { pr.r = r; pr.set = true; }
      // a short straight cut picked along with round corners becomes a corner like them
      for (const id of op.ids) {
        const pr = at.get(id);
        if (!pr || pr.k !== "line") continue;
        const [l, k] = id.split(":").map(Number), list = S[l].prims, a = list[(k - 1 + list.length) % list.length], b = list[(k + 1) % list.length];
        if (a.k !== "line" || b.k !== "line") continue;
        const turn = Math.atan2(a.dir[0] * b.dir[1] - a.dir[1] * b.dir[0], dot(a.dir, b.dir));
        const c = between(a, Math.sign(turn), b, Math.sign(turn), r);
        if (c) Object.assign(pr, { k: "arc", c, r, sweep: turn, set: true });
      }
    }
    if (type === "concentric" && round.length > 1) {
      const c = [0, 1].map((i) => round.reduce((t, pr) => t + pr.c[i], 0) / round.length);
      for (const pr of round) { pr.c = [...c]; pr.set = true; }
    }
    if (type === "about") { // an edge curving round a hole takes the hole's centre; its radius is what its own points say about that centre
      const hole = at.get(op.hole);
      if (hole) for (const pr of round) { const got = around(pr, hole.c); pr.c = [...hole.c]; pr.r = got.r; pr.set = true; }
    }
    if (type === "wall") op.ids.forEach((id, i) => { // each edge about its own hole, all the same way out from it
      const pr = at.get(id), hole = at.get(op.holes[i]);
      if (pr && hole && isRound(pr)) { pr.c = [...hole.c]; pr.r = hole.r + op.wall; pr.set = true; }
    });
    if (type === "tangent") {
      const lines = new Map();
      for (const [ia, ib] of op.pairs) {
        const a = at.get(ia), b = at.get(ib);
        if (!a || !b) continue;
        if (a.k === "arc" && b.k === "line") (lines.get(a) || lines.set(a, []).get(a)).push(b);
        else if (b.k === "arc" && a.k === "line") (lines.get(b) || lines.set(b, []).get(b)).push(a);
        else if (a.k === "arc" && b.k === "arc") {
          const d = hyp(b.c[0] - a.c[0], b.c[1] - a.c[1]), sum = a.r + b.r, diff = Math.abs(a.r - b.r), want = Math.abs(d - sum) < Math.abs(d - diff) ? sum : diff;
          if (d > 1e-9) { b.c = [a.c[0] + (b.c[0] - a.c[0]) * want / d, a.c[1] + (b.c[1] - a.c[1]) * want / d]; a.set = b.set = true; }
        }
      }
      for (const [arc, ls] of lines) {
        const side = (l) => Math.sign(dot(normal(l.dir), [arc.c[0] - l.at[0], arc.c[1] - l.at[1]])) || 1;
        const c = ls.length > 1 && between(ls[0], side(ls[0]), ls[1], side(ls[1]), arc.r);
        if (c) arc.c = c;
        else { const l = ls[0], m = normal(l.dir), move = side(l) * arc.r - dot(m, [arc.c[0] - l.at[0], arc.c[1] - l.at[1]]); arc.c = [arc.c[0] + m[0] * move, arc.c[1] + m[1] * move]; }
        arc.set = true;
      }
    }
  });
  return S;
}

/** How an arc's own points (all but the few at its ends) lie about a centre: their mean distance, and the furthest any strays from it. */
function around(pr, c) {
  const end = pr.pts.length > 12 ? 3 : 0, d = pr.pts.slice(end, pr.pts.length - end).map((p) => hyp(p[0] - c[0], p[1] - c[1])), r = d.reduce((t, v) => t + v, 0) / d.length;
  return { r, max: Math.max(...d.map((v) => Math.abs(v - r))) };
}

/** Measured shapes plus the chosen changes, as closed lines, arcs and circles. Each piece says which measured ids it is. */
function build(shapes, ops, tol) {
  const pieces = [];
  apply(shapes, ops).forEach((f, l) => {
    if (f.circle) { pieces.push({ k: "circle", c: f.circle.c, r: f.circle.r, ids: [`${l}:0`] }); return; }
    const list = f.prims.map((pr, k) => ({ pr, ids: [`${l}:${k}`], from: f.breaks[k] }));
    const same = (a, b) => a.k === "arc" && b.k === "arc" && a.set && b.set && Math.abs(a.r - b.r) < 1e-9 && hyp(a.c[0] - b.c[0], a.c[1] - b.c[1]) < 1e-9;
    for (let k = 0; k < list.length && list.length > 1;) { // neighbours now on one circle are one arc
      const a = list[k], b = list[(k + 1) % list.length];
      if (same(a.pr, b.pr)) { a.pr.sweep += b.pr.sweep; a.ids.push(...b.ids); list.splice((k + 1) % list.length, 1); k = 0; } else k++;
    }
    if (list.length === 1) { pieces.push({ k: "circle", c: list[0].pr.c, r: list[0].pr.r, ids: list[0].ids }); return; }
    const n = list.length;
    // Where each piece starts and the one before it ends: one point, unless that point lies well off an arc's own circle (a line that
    // misses the circle at a rounded corner). The arc then keeps its circle and a short straight piece closes the gap: an end moved off
    // the circle would draw the arc again through it, and that is a different arc altogether.
    const onto = (pr, p) => { const d = hyp(p[0] - pr.c[0], p[1] - pr.c[1]); return d > 1e-9 ? [pr.c[0] + (p[0] - pr.c[0]) * pr.r / d, pr.c[1] + (p[1] - pr.c[1]) * pr.r / d] : p; };
    const off = (pr, p) => pr.k === "arc" ? Math.abs(hyp(p[0] - pr.c[0], p[1] - pr.c[1]) - pr.r) : 0;
    const starts = [], ends = [];
    list.forEach((e, k) => {
      const before = list[(k - 1 + n) % n].pr;
      let q = join(before, e.pr, e.from, tol);
      const arc = e.pr.set ? e.pr : before.set && before.k === "arc" ? before : null;
      if (arc && arc.k === "arc" && off(arc, q) <= tol) q = onto(arc, q);
      starts[k] = off(e.pr, q) > tol ? onto(e.pr, e.from) : q;
      ends[(k - 1 + n) % n] = off(before, q) > tol ? onto(before, e.from) : q;
    });
    list.forEach(({ pr, ids }, k) => {
      const p = starts[k], q = ends[k], chord = hyp(q[0] - p[0], q[1] - p[1]);
      const next = starts[(k + 1) % n], gap = hyp(next[0] - q[0], next[1] - q[1]) > 1e-9;
      const close = () => { if (gap) pieces.push({ k: "seg", p: q, q: next, ids: [...ids] }); };
      if (chord < 1e-6) { close(); return; }
      if (pr.k === "line") { pieces.push({ k: "seg", p, q, ids }); close(); return; }
      const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], u = [-(q[1] - p[1]) / chord, (q[0] - p[0]) / chord];
      let t = (pr.c[0] - m[0]) * u[0] + (pr.c[1] - m[1]) * u[1]; // the centre's place on the bisector: through both ends exactly
      if (pr.set && pr.r >= chord / 2) t = (Math.sign(t) || 1) * Math.sqrt(pr.r ** 2 - chord ** 2 / 4);
      const c = [m[0] + t * u[0], m[1] + t * u[1]];
      pieces.push({ k: "arc", c, r: hyp(p[0] - c[0], p[1] - c[1]), p, q, ccw: pr.sweep > 0, ids });
      close();
    });
  });
  return pieces;
}

/** Points along a piece. */
function sample(e, count = 64) {
  if (e.k === "seg") return Array.from({ length: count + 1 }, (_, i) => [e.p[0] + (e.q[0] - e.p[0]) * i / count, e.p[1] + (e.q[1] - e.p[1]) * i / count]);
  let a = 0, sweep = TURN;
  if (e.k === "arc") {
    a = Math.atan2(e.p[1] - e.c[1], e.p[0] - e.c[0]);
    sweep = Math.atan2(e.q[1] - e.c[1], e.q[0] - e.c[0]) - a;
    if (e.ccw && sweep <= 0) sweep += TURN;
    if (!e.ccw && sweep >= 0) sweep -= TURN;
  }
  return Array.from({ length: count + 1 }, (_, i) => [e.c[0] + e.r * Math.cos(a + sweep * i / count), e.c[1] + e.r * Math.sin(a + sweep * i / count)]);
}

// Distances to many polylines, without looking at what cannot matter. Each polyline is cut into short runs with a box round each: a run
// whose box is no nearer than the best so far is skipped.
const RUN = 16;
function runs(lines) {
  const out = [];
  for (const line of lines) for (let from = 1; from < line.length; from += RUN) {
    const to = Math.min(from + RUN, line.length), box = { line, from, to, x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    for (let i = from - 1; i < to; i++) { const [x, y] = line[i]; box.x0 = Math.min(box.x0, x); box.y0 = Math.min(box.y0, y); box.x1 = Math.max(box.x1, x); box.y1 = Math.max(box.y1, y); }
    out.push(box);
  }
  return out;
}
/**
 * How far `pt` is from the nearest of the runs. Once it is known to be no more than `enough` the look stops: the caller keeps a largest.
 * The look starts at the run that answered last and works outward: the next point asked about is most often beside the last.
 */
function nearest(pt, boxes, enough) {
  let best = Infinity, square = Infinity;
  const n = boxes.length, from = boxes.last < n ? boxes.last : 0;
  for (let step = 0; step < n; step++) {
    let at = from + (step & 1 ? (step + 1) >> 1 : -(step >> 1));
    at = at < 0 ? at + n : at >= n ? at - n : at;
    const box = boxes[at];
    const ox = Math.max(box.x0 - pt[0], 0, pt[0] - box.x1), oy = Math.max(box.y0 - pt[1], 0, pt[1] - box.y1);
    if (ox * ox + oy * oy >= square) continue;
    for (let i = box.from; i < box.to; i++) {
      const a = box.line[i - 1], dx = box.line[i][0] - a[0], dy = box.line[i][1] - a[1];
      const t = Math.max(0, Math.min(1, ((pt[0] - a[0]) * dx + (pt[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
      const x = pt[0] - a[0] - t * dx, y = pt[1] - a[1] - t * dy, d = x * x + y * y;
      if (d < square) { square = d; best = Math.sqrt(d); boxes.last = at; }
    }
    if (best <= enough) break;
  }
  return best;
}

/** The furthest either drawing strays from the other. */
function deviation(a, b) {
  let worst = 0;
  for (const [from, to] of [[a, b], [b, a]]) {
    const boxes = runs(to.map((e) => sample(e)));
    for (const e of from) for (const pt of sample(e, 32)) worst = Math.max(worst, nearest(pt, boxes, worst));
  }
  return worst;
}

/** Neighbouring ids in the same loop, both among `ids`. */
function joints(shapes, ids) {
  const want = new Set(ids);
  return shapes.flatMap((f, l) => f.circle ? [] : f.prims.map((_, k) => [`${l}:${k}`, `${l}:${(k + 1) % f.prims.length}`])).filter(([a, b]) => want.has(a) && want.has(b));
}

/** The traced loops of a photo, ready to be measured against: made once, they never change. */
const traced = new WeakMap();
function tracedLoops(shapes) {
  let known = traced.get(shapes);
  if (!known) {
    const loops = shapes.map((f) => { const pts = f.circle ? f.circle.pts : f.prims.flatMap((pr) => pr.pts); return [...pts, pts[0]]; });
    traced.set(shapes, (known = { loops, boxes: runs(loops) }));
  }
  return known;
}

/** Pieces as boxed runs of points, for finding the nearest. */
const boxed = (pieces) => runs(pieces.map((e) => sample(e)));

/** Each traced point of each loop, with its doubt and how far the uncleaned drawing already lies from it, found again by place. */
function edgePoints(shapes, plain, tol) {
  const { loops, boxes } = tracedLoops(shapes), cell = 2 * tol;
  const drawn = plain.map((e) => ({ l: Number(e.ids[0].split(":")[0]), line: sample(e) }));
  return shapes.map((f, l) => {
    const prims = f.circle ? [f.circle] : f.prims, pts = prims.flatMap((pr) => pr.pts), doubt = prims.flatMap((pr) => pr.doubt ?? pr.pts.map(() => 0));
    const near = runs(drawn.filter((d) => d.l === l).map((d) => d.line));
    const off = pts.map((p) => (near.length ? nearest(p, near, 0) : 0));
    const was = off.map((_, i) => Math.max(...[-3, -2, -1, 0, 1, 2, 3].map((d) => off[(i + d + off.length) % off.length])));
    const grid = new Map();
    pts.forEach((p, i) => { const key = `${Math.floor(p[0] / cell)},${Math.floor(p[1] / cell)}`; (grid.get(key) || grid.set(key, []).get(key)).push(i); });
    const line = loops[l], own = boxes.filter((b) => b.line === line);
    return {
      boxes: own,
      pts, doubt, was,
      /** the traced point nearest `p` within `reach` */
      at(p, reach) {
        const x = Math.floor(p[0] / cell), y = Math.floor(p[1] / cell), r = Math.ceil(reach / cell);
        let best = reach * reach * 1.0001, found = -1;
        for (let a = x - r; a <= x + r; a++) for (let b = y - r; b <= y + r; b++) for (const i of grid.get(`${a},${b}`) || []) { const d = (pts[i][0] - p[0]) ** 2 + (pts[i][1] - p[1]) ** 2; if (d <= best) { best = d; found = i; } }
        return found < 0 ? null : { doubt: doubt[found], was: was[found] };
      },
    };
  });
}

/** The relations designed parts hold to so surely that many features agreeing may overrule what the edge shows of one: a size, a centre,
 *  a wall. Rows, columns, insets and pitches never do: they happen by chance too. */
const STRONG = new Set(["equal", "corner", "circle", "wall"]);

/** How far from the traced edge a change may carry a line there (`dec_scan_cleanup_trust`): as far as the measured drawing already was,
 *  or a little way for the doubt about the edge and the simplicity asked for, all of it times how much the change is trusted. */
function roomAt(q, tol, slack, trust, strong) {
  const give = slack > 3 * tol ? 0.5 * slack : 0.25 * slack, doubt = (slack > tol * 1.01 ? 2 : 1) * Math.min(q.doubt, 0.5 * tol); // (however blurred, it is still an edge)
  // (where the measured drawing already strays, that is not a start for straying further)
  return Math.max(q.was, 0.5 * tol + trust * (give + doubt)) + (strong && trust >= 1.75 && slack > 1.5 * tol ? (trust - 1) * tol : 0);
}

/** How far a drawing strays from the traced edge, both ways. Past `limit` the answer is only that it is past. */
function offTrace(shapes, pieces, limit = Infinity, only = null) {
  let { loops, boxes } = tracedLoops(shapes);
  if (only) { loops = loops.filter((_, l) => only.has(String(l))); boxes = runs(loops); }
  const lines = pieces.map((e) => sample(e)), drawn = runs(lines);
  let worst = 0;
  for (const l of loops) for (let i = 0; i < l.length; i += 2) {
    worst = Math.max(worst, nearest(l[i], drawn, worst));
    if (worst > limit) return worst;
  }
  for (const d of lines) for (let i = 0; i < d.length; i += 3) {
    worst = Math.max(worst, nearest(d[i], boxes, worst));
    if (worst > limit) return worst;
  }
  return worst;
}

/**
 * The simplicity slider's work. `allow` is how far (mm) each layer may carry the drawing beyond where the measured one already sits from the
 * traced edge: { shape, size, position }. A change is kept only if the whole drawing, with it and those before it, stays within that.
 * `released` are measured ids the person has set free. Returns changes, each with its layer and how far it moved things.
 */
function snap(shapes, tol, allow, released = new Set()) {
  const plain = build(shapes, [], tol), base = offTrace(shapes, plain), kept = [];
  let drawn = plain;
  const free = (id) => !released.has(id);
  // Only the loops a change touches are measured again: the others are as they were.
  const touched = (op) => {
    const ids = [...(op.ids || []), ...(op.pairs || []).flat(), ...Object.keys(op.to || {}), ...(op.parts || []).flatMap((q) => [...(q.ids || []), ...(q.pairs || []).flat()])];
    return new Set(ids.map((id) => id.split(":")[0]));
  };
  const onLoops = (pieces, loops) => pieces.filter((e) => loops.has(e.ids[0].split(":")[0]));
  const seen = edgePoints(shapes, plain, tol);
  const shape = (e) => [e.k, e.p, e.q, e.c, e.r].join();
  const within = (next, op, slack) => {
    const loops = touched(op), limit = base + slack, trust = op.trust ?? 1;
    // Each piece a change moves keeps to the edge point by point: a crisp stretch gives almost nothing, a doubtful one more.
    const unmoved = new Set(drawn.map(shape));
    for (const e of next) {
      if (unmoved.has(shape(e))) continue;
      const own = seen[Number(e.ids[0].split(":")[0])], least = 0.5 * tol;
      for (const p of sample(e)) {
        const d = nearest(p, own.boxes, least);
        if (d <= least) continue;
        const q = own.at(p, d + tol);
        if (!q || d > roomAt(q, tol, slack, trust, STRONG.has(op.type))) return false;
      }
    }
    // And the other way: no stretch of edge is left further from every line than that (an arc pulled in can uncover its ends).
    for (const id of loops) {
      const own = seen[Number(id)], one = new Set([id]);
      const after = boxed(onLoops(next, one)), before = boxed(onLoops(drawn, one));
      for (let i = 0; i < own.pts.length; i += 2) {
        const p = own.pts[i], d = nearest(p, after, 0.5 * tol);
        if (d > 0.5 * tol && d > roomAt({ doubt: own.doubt[i], was: own.was[i] }, tol, slack, trust, STRONG.has(op.type)) && d > nearest(p, before, 0) + 0.05 * tol) return false;
      }
    }
    return offTrace(shapes, onLoops(next, loops), limit, loops) <= limit;
  };
  const tryIt = (op, layer) => {
    if (!(allow[layer] > 0)) return false;
    const next = build(shapes, [...kept, op], tol);
    if (!within(next, op, allow[layer])) return false;
    const loops = touched(op), moves = deviation(onLoops(drawn, loops), onLoops(next, loops));
    if (moves > 1e-6) { kept.push({ ...op, layer, moves }); drawn = next; }
    return true;
  };
  const now = () => byId(apply(shapes, kept));
  const entries = [...byId(shapes)].filter(([id]) => free(id));
  const where = (id) => id.split(":").map(Number);
  const beside = (id, step) => { const [l, k] = where(id), n = shapes[l].prims.length; return `${l}:${(k + step + n) % n}`; };
  const inward = (id, pr) => (pr.k === "circle" ? where(id)[0] > 0 : pr.sweep < 0);

  // Shape: flat arcs are straight lines; arcs that lie on one circle of their own size are that circle.
  for (const [id, pr] of entries) {
    if (pr.k !== "arc" || Math.abs(pr.sweep) > 1) continue;
    const fit = fitLine(pr.pts, 0, pr.pts.length - 1);
    // (a shallow curve is as likely meant as a straight side: only one that all but is straight)
    if (fit.max <= tol + 0.25 * allow.shape) tryIt({ type: "straight", ids: [id], trust: 0.5, label: "a flat arc is a straight line" }, "shape"); // i18n:ok a change's own note, not shown in the app
  }
  const circled = new Map();
  let arcs = [...now()].filter(([id, pr]) => free(id) && pr.k === "arc");
  for (const [id, pr] of arcs) {
    if (circled.has(id)) continue;
    let group = [id];
    for (const [other, o] of arcs) {
      if (other === id || circled.has(other) || o.sweep * pr.sweep < 0 || Math.abs(o.r - pr.r) > 0.25 * pr.r) continue;
      const ids = [...group, other], pts = ids.flatMap((g) => now().get(g).pts), fit = fitCircle(pts, 0, pts.length - 1);
      // about the size of each arc, or two small corners would lie on one huge circle
      if (!fit || ids.some((g) => Math.abs(fit.r - now().get(g).r) > 0.2 * now().get(g).r) || fit.max > tol + allow.shape) continue;
      group = ids;
    }
    if (group.length > 1 && tryIt({ type: "circle", ids: group, trust: trusted(group.length), label: `${group.length} arcs are one circle` }, "shape")) for (const g of group) circled.set(g, group); // i18n:ok a change's own note, not shown in the app
  }

  // Position, first part: sides square, since corners and insets are measured from them.
  for (const [id, pr] of [...now()]) {
    if (!free(id) || pr.k !== "line" || Math.abs(offSquare(pr.dir)) < 1e-9 || Math.abs(offSquare(pr.dir)) > (hyp(pr.pts[pr.pts.length - 1][0] - pr.pts[0][0], pr.pts[pr.pts.length - 1][1] - pr.pts[0][1]) < 14 * tol ? 0.05 : 0.09)) continue;
    tryIt({ type: "square", ids: [id], trust: hyp(pr.pts[pr.pts.length - 1][0] - pr.pts[0][0], pr.pts[pr.pts.length - 1][1] - pr.pts[0][1]) < 14 * tol ? 0.75 : 1, label: "a side is square" }, "position"); // i18n:ok a change's own note, not shown in the app
  }
  aimLines([...now()].filter(([id, pr]) => free(id) && pr.k === "line"), tryIt, tol);
  // sides on one line are one line
  const straight = [...now()].filter(([id, pr]) => free(id) && pr.k === "line"), taken = new Set();
  const loopOf = (id) => where(id)[0];
  for (const [id, pr] of straight) {
    if (taken.has(id)) continue;
    const n = normal(pr.dir);
    const same = straight.filter(([other, o]) => !taken.has(other) && loopOf(other) === loopOf(id) && Math.abs(dot(o.dir, n)) < 1e-6 && Math.abs(dot(n, o.at) - dot(n, pr.at)) <= tol + allow.position);
    if (same.length > 1 && tryIt({ type: "collinear", ids: same.map(([i]) => i), label: "sides on one line" }, "position")) for (const [i] of same) taken.add(i); // i18n:ok a change's own note, not shown in the app
  }

  // Size: corner rounds (and stubs cut across a corner) between two straight sides, then holes and bores.
  const state = now();
  const corners = entries.map(([id]) => [id, state.get(id)]).filter(([id, pr]) => {
    if (shapes[where(id)[0]].circle || circled.has(id)) return false;
    const a = state.get(beside(id, -1)), b = state.get(beside(id, 1));
    if (a.k !== "line" || b.k !== "line") return false;
    const turn = Math.abs(Math.atan2(a.dir[0] * b.dir[1] - a.dir[1] * b.dir[0], dot(a.dir, b.dir)));
    if (turn < 0.9 || turn > 2.2) return false;
    const len = (q) => hyp(q.pts[q.pts.length - 1][0] - q.pts[0][0], q.pts[q.pts.length - 1][1] - q.pts[0][1]);
    return pr.k === "arc" || len(pr) < 0.25 * Math.min(len(a), len(b));
  });
  const cornerIds = new Set(corners.map(([id]) => id));
  const cornerOp = (ids) => ({ type: "corner", ids, trust: trusted(ids.length), label: `${ids.length} corners share one radius`, parts: [{ type: "equal", ids }, { type: "tangent", pairs: ids.flatMap((id) => [[beside(id, -1), id], [id, beside(id, 1)]]) }] }); // i18n:ok a change's own note, not shown in the app
  for (const way of [false, true]) {
    // start from the best-supported corner (the longest arc), and let the others join it one at a time
    const side = corners.filter(([id, pr]) => pr.k === "arc" && inward(id, pr) === way).sort((a, b) => b[1].pts.length - a[1].pts.length);
    if (!side.length) continue;
    const lead = side[0], others = [...side.slice(1).sort((a, b) => Math.abs(a[1].r - lead[1].r) - Math.abs(b[1].r - lead[1].r)), ...corners.filter(([, pr]) => pr.k === "line")];
    let group = [lead[0]], best = null;
    for (const [id] of others) {
      const ids = [...group, id], op = cornerOp(ids), next = build(shapes, [...kept, op], tol);
      if (within(next, op, allow.size)) { group = ids; best = cornerOp(ids); }
    }
    if (best) tryIt(best, "size");
  }
  const rounds = entries.filter(([id, pr]) => isRound(pr) && !cornerIds.has(id));
  for (const way of [false, true]) {
    const side = rounds.filter(([id, pr]) => inward(id, pr) === way).map(([id]) => [id, state.get(id).r]).sort((a, b) => a[1] - b[1]);
    let group = [];
    const close = () => { if (new Set(group.map(([id]) => circled.get(id) || id)).size > 1) tryIt({ type: "equal", ids: group.map(([id]) => id), trust: trusted(group.length), label: `${group.length} radii equal (${group[0][1].toFixed(2)} to ${group[group.length - 1][1].toFixed(2)} mm)` }, "size"); }; // i18n:ok a change's own note, not shown in the app
    for (const item of side) {
      const ids = [...group, item].map(([id]) => id);
      const fits = !group.length || (item[1] - group[0][1] <= 0.15 * item[1] && within(build(shapes, [...kept, { type: "equal", ids }], tol), { ids, trust: trusted(ids.length) }, allow.size));
      if (!fits) { close(); group = []; }
      group.push(item);
    }
    close();
  }

  // Position: shared centres, rows and columns, then equal insets from the outer sides.
  const big = () => { // every whole or near-whole round, once, with all the ids it stands for
    const at = now(), seen = new Set(), out = [];
    for (const [id] of entries) {
      if (seen.has(id) || cornerIds.has(id)) continue;
      const ids = circled.get(id) || [id], pr = at.get(id);
      ids.forEach((i) => seen.add(i));
      if (isRound(pr) && ids.reduce((t, i) => t + Math.abs(at.get(i).sweep), 0) > 3) out.push({ ids, c: pr.c });
    }
    return out;
  };
  const runs = (items, value) => { // neighbours in value, each run no wider than what is allowed
    const sorted = [...items].sort((a, b) => value(a) - value(b)), out = [];
    for (const item of sorted) { const run = out[out.length - 1]; if (run && value(item) - value(run[0]) <= tol + allow.position) run.push(item); else out.push([item]); }
    return out.filter((run) => run.length > 1);
  };
  const mean = (run, value) => run.reduce((t, i) => t + value(i), 0) / run.length;
  const placeOp = (run, axis, targets, label) => ({ type: "place", ids: run.flatMap((i) => i.ids), label, to: Object.fromEntries(run.flatMap((item) => item.ids.map((id) => [id, { [axis]: targets(item) }]))) });
  for (const run of runs(big(), (i) => i.c[0])) for (const inner of runs(run, (i) => i.c[1])) {
    const ids = inner.flatMap((i) => i.ids);
    tryIt({ type: "concentric", ids, trust: 1.5, label: `${inner.length} share a centre` }, "position"); // i18n:ok a change's own note, not shown in the app
  }
  for (const [axis, i, word] of [["x", 0, "column"], ["y", 1, "row"]]) for (const run of runs(big(), (q) => q.c[i])) {
    const v = mean(run, (q) => q.c[i]);
    // (two that are nearly level prove little)
    tryIt({ ...placeOp(run, axis, () => v, `${run.length} centres in one ${word}`), trust: run.length < 3 ? 0.5 : 1 }, "position"); // i18n:ok a change's own note, not shown in the app
  }
  const sides = [...now()].filter(([id, pr]) => where(id)[0] === 0 && pr.k === "line" && Math.abs(offSquare(pr.dir)) < 1e-9);
  const length = (pr) => hyp(pr.pts[pr.pts.length - 1][0] - pr.pts[0][0], pr.pts[pr.pts.length - 1][1] - pr.pts[0][1]);
  const far = Math.max(...sides.map(([, pr]) => length(pr)), 0);
  const edge = (i) => sides.filter(([, pr]) => Math.abs(pr.dir[i]) < 0.5 && length(pr) > 0.3 * far).map(([, pr]) => pr.at[i]); // i = 0: upright sides, at an x
  const inset = [];
  for (const [axis, i] of [["x", 0], ["y", 1]]) {
    const at = edge(i);
    if (at.length < 2) continue;
    const lo = Math.min(...at), hi = Math.max(...at);
    for (const item of big()) {
      if (item.c[i] <= lo || item.c[i] >= hi) continue;
      const near = item.c[i] - lo < hi - item.c[i] ? lo : hi, gap = Math.abs(item.c[i] - near);
      if (gap < 0.3 * (hi - lo)) inset.push({ ...item, axis, gap, near, sign: Math.sign(item.c[i] - near) });
    }
  }
  for (const run of runs(inset, (q) => q.gap)) {
    const v = mean(run, (q) => q.gap), to = {};
    for (const q of run) for (const id of q.ids) to[id] = { ...to[id], [q.axis]: q.near + q.sign * v };
    tryIt({ type: "place", ids: run.flatMap((q) => q.ids), to, trust: run.length < 4 ? 0.4 : 0.75, label: `${run.length} insets from the sides are ${v.toFixed(2)} mm` }, "position"); // i18n:ok a change's own note, not shown in the app
  }

  // Bosses and scallops drawn with one wall: edges curving round holes, each as far out from its hole as the others. What several of
  // them agree on may bring in one the edge shows worse (worn, dented, shadowed).
  function sharedWall() {
    const round = [...now()].filter(([id, pr]) => pr.k === "circle" && where(id)[0] > 0);
    const found = [];
    for (const [id, pr] of now()) {
      if (!free(id) || pr.k !== "arc" || Math.abs(pr.sweep) < 0.5 || Math.abs(pr.sweep) > 5 || cornerIds.has(id)) continue;
      const mid = pr.pts[pr.pts.length >> 1];
      let best = null;
      for (const [hole, h] of round) {
        if (hyp(mid[0] - h.c[0], mid[1] - h.c[1]) > 3 * h.r || dot([pr.c[0] - mid[0], pr.c[1] - mid[1]], [h.c[0] - mid[0], h.c[1] - mid[1]]) <= 0) continue;
        const got = around(pr, h.c);
        if (got.r > 1.1 * h.r && got.r < 3 * h.r && got.max <= 2 * tol + allow.position && (!best || got.max < best.max)) best = { id, hole, wall: got.r - h.r, max: got.max, sweep: Math.abs(pr.sweep) };
      }
      if (best) found.push(best);
    }
    for (const group of runs(found, (f) => f.wall)) {
      const holes = new Set(group.map((f) => f.hole)).size;
      if (holes < 3) continue;
      const clean = group.filter((f) => f.max <= tol + allow.position), by = clean.length ? clean : group;
      const wall = by.reduce((t, f) => t + f.wall * f.sweep, 0) / by.reduce((t, f) => t + f.sweep, 0), trust = Math.min(3, 1 + 0.5 * (holes - 2));
      const op = (list) => ({ type: "wall", ids: list.map((f) => f.id), holes: list.map((f) => f.hole), wall, trust, label: `${holes} edges share a wall round their holes` }); // i18n:ok a change's own note, not shown in the app
      if (!tryIt(op(group), "position")) for (const f of group) tryIt(op([f]), "position"); // (one that cannot does not hold back the rest)
    }
  }
  // Three or more holes of one size in a row or a column, about evenly apart, are evenly apart.
  function spacing() {
    const items = big().map((i) => ({ ...i, r: now().get(i.ids[0]).r }));
    for (const [along, across, axis] of [[0, 1, "x"], [1, 0, "y"]]) {
      for (const line of runs(items, (i) => i.c[across])) {
        const sorted = line.filter((i) => Math.abs(i.c[across] - line[0].c[across]) < 1e-6).sort((a, b) => a.c[along] - b.c[along]);
        for (let from = 0; from + 2 < sorted.length;) {
          const first = sorted[from], gap = sorted[from + 1].c[along] - first.c[along];
          let to = from + 1;
          while (to + 1 < sorted.length && Math.abs(sorted[to + 1].r - first.r) < tol && Math.abs(sorted[to + 1].c[along] - sorted[to].c[along] - gap) <= tol + 0.5 * allow.position) to++;
          const row = sorted.slice(from, to + 1);
          from = to;
          if (row.length < 3 || Math.abs(row[1].r - first.r) >= tol) continue;
          const n = row.length, mi = (n - 1) / 2, mv = mean(row, (i) => i.c[along]);
          const pitch = row.reduce((t, item, i) => t + (i - mi) * (item.c[along] - mv), 0) / row.reduce((t, _, i) => t + (i - mi) ** 2, 0);
          tryIt({ ...placeOp(row, axis, (item) => mv + (row.indexOf(item) - mi) * pitch, `${n} holes evenly apart`), trust: 1 }, "position"); // i18n:ok a change's own note, not shown in the app
        }
      }
    }
  }
  // Three or more holes of one size as far from a bigger round as each other lie on one circle about it.
  function boltCircles() {
    const items = big().map((i) => ({ ...i, r: now().get(i.ids[0]).r })), taken = new Set();
    for (const hub of [...items].sort((a, b) => b.r - a.r)) {
      const far = (i) => hyp(i.c[0] - hub.c[0], i.c[1] - hub.c[1]);
      const small = items.filter((i) => i !== hub && !taken.has(i) && i.r < 0.7 * hub.r && far(i) > hub.r && far(i) < 2.5 * hub.r);
      for (const group of runs(small, far)) {
        if (group.length < 3 || far(group[group.length - 1]) - far(group[0]) > tol + 0.5 * allow.position || group.some((i) => Math.abs(i.r - group[0].r) >= tol)) continue;
        const d = mean(group, far), to = {};
        for (const i of group) for (const id of i.ids) to[id] = { x: hub.c[0] + (i.c[0] - hub.c[0]) * d / far(i), y: hub.c[1] + (i.c[1] - hub.c[1]) * d / far(i) };
        if (tryIt({ type: "place", ids: group.flatMap((i) => i.ids), to, trust: 1, label: `${group.length} holes on one circle` }, "position")) group.forEach((i) => taken.add(i)); // i18n:ok a change's own note, not shown in the app
      }
    }
  }

  // an edge that curves round a hole (a boss in the outline, a cutout's side beside a bolt hole) is centred on the hole
  const holes = [...now()].filter(([id, pr]) => pr.k === "circle" && where(id)[0] > 0);
  for (const [id, pr] of [...now()]) {
    if (!free(id) || pr.k !== "arc" || Math.abs(pr.sweep) < 0.5 || Math.abs(pr.sweep) > 5) continue;
    const mid = pr.pts[pr.pts.length >> 1];
    let best = null;
    for (const [hole, h] of holes) {
      // round the hole: a little bigger than it, curving the same way about it
      if (hyp(mid[0] - h.c[0], mid[1] - h.c[1]) > 3 * h.r || dot([pr.c[0] - mid[0], pr.c[1] - mid[1]], [h.c[0] - mid[0], h.c[1] - mid[1]]) <= 0) continue;
      const got = around(pr, h.c);
      if (got.r > 1.1 * h.r && got.r < 3 * h.r && got.max <= tol + allow.position && (!best || got.max < best.max)) best = { hole, max: got.max };
    }
    if (best) tryIt({ type: "about", ids: [id], hole: best.hole, trust: 1.5, label: "an edge is centred on a hole" }, "position"); // i18n:ok a change's own note, not shown in the app
  }

  sharedWall();
  spacing();
  boltCircles();

  // Position, last: lines and arcs that all but touch run smoothly into each other.
  const at = now();
  for (const [ia, ib] of joints(shapes, entries.map(([id]) => id))) {
    const a = at.get(ia), b = at.get(ib);
    if ((a.k === "arc") === (b.k === "arc") || cornerIds.has(ia) || cornerIds.has(ib)) continue;
    const arc = a.k === "arc" ? a : b, line = a.k === "arc" ? b : a, meet = a.pts[a.pts.length - 1];
    const radial = [meet[0] - arc.c[0], meet[1] - arc.c[1]];
    if (Math.abs(dot(radial, line.dir)) / (hyp(...radial) || 1) < 0.35) tryIt({ type: "tangent", ids: [ia, ib], pairs: [[ia, ib]], trust: 1.5, label: "a join is smooth" }, "position"); // i18n:ok a change's own note, not shown in the app
  }
  return kept;
}

/** The slider (0 as measured, 1 tidy, 2 designed, 3 idealized) as a distance, in units of the fitting tolerance. */
const reach = (level, tol) => tol * (level <= 1 ? level : level <= 2 ? 1 + 2 * (level - 1) : 3 + 5 * (level - 2));

/** The whole run: photo pixels in, measured shapes and millimetre pieces out, with the way back so they can be drawn on the photo. */
function run({ data, w, h, click = null, widthMm, thrFactor = 1, tolPx = 2, tilt = true, depth = null }) {
  const found = findLoops(data, w, h, { click, factor: thrFactor, depth });
  if (!found) return null;
  const view = tilt ? findTilt(found) : null;
  const loops = view ? found.map((l) => l.map(view.to)) : found;
  const xs = loops[0].map((p) => p[0]), ys = loops[0].map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const k0 = widthMm / (x1 - x0), toMm = (p) => [(p[0] - x0) * k0, (y1 - p[1]) * k0];
  const mm = loops.map((l) => l.map(toMm));
  const tol = tolPx * k0;
  const { shapes, angle } = measure(mm, tol);
  // The typed width is the part's width once level, not as it lay in the photo.
  const across = mm[0].map((v) => rot(v, -angle)[0]);
  const k = widthMm / (Math.max(...across) - Math.min(...across));
  place(shapes, angle, k);
  const toPhoto = (p) => {
    const [x, y] = rot(p, angle), at = [x / k / k0 + x0, y1 - y / k / k0];
    return view ? view.from(at) : at;
  };
  withDoubt(shapes, found, toPhoto, k0 * k);
  return { shapes, pieces: build(shapes, [], tol * k), loops: found, toPhoto, tilted: !!view, deeper: found.deeper, faint: found.ragged > 0.18, tol: tol * k };
}

export { run, build, snap, reach, sample, deviation };

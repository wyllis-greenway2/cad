// How far a drawing is from the true part: size error, false and missed snaps, lost, extra and open outlines.
import { points } from "./render.mjs";

const hyp = Math.hypot, RIGHT = Math.PI / 2;

function along(e) { // a drawn piece (the app's ScanPiece) as close-set points
  if (e.k === "circle") return points({ circle: e });
  if (e.k === "seg") return [...points({ prims: [e] }), e.q];
  let a0 = Math.atan2(e.p[1] - e.c[1], e.p[0] - e.c[0]), sweep = Math.atan2(e.q[1] - e.c[1], e.q[0] - e.c[0]) - a0;
  if (e.ccw && sweep <= 0) sweep += 2 * Math.PI;
  if (!e.ccw && sweep >= 0) sweep -= 2 * Math.PI;
  return [...points({ prims: [{ c: e.c, r: e.r, a0, sweep }] }), e.q];
}

function grid(cloud, cell = 2) { // nearest point of a cloud, fast enough
  const map = new Map(), key = (i, j) => i * 100003 + j;
  for (const p of cloud) { const k = key(Math.floor(p[0] / cell), Math.floor(p[1] / cell)); (map.get(k) || map.set(k, []).get(k)).push(p); }
  return (q) => {
    const i = Math.floor(q[0] / cell), j = Math.floor(q[1] / cell);
    let best = Infinity, at = null;
    for (let ring = 0; ring < 40 && (ring - 1) * cell < best; ring++)
      for (let x = i - ring; x <= i + ring; x++) for (let y = j - ring; y <= j + ring; y++) {
        if (Math.max(Math.abs(x - i), Math.abs(y - j)) !== ring) continue;
        for (const p of map.get(key(x, y)) || []) { const d = hyp(p[0] - q[0], p[1] - q[1]); if (d < best) { best = d; at = p; } }
      }
    return { d: at ? best : 40 * cell, at };
  };
}

const centre = (cloud) => [0, 1].map((i) => (Math.min(...cloud.map((p) => p[i])) + Math.max(...cloud.map((p) => p[i]))) / 2);

/** The turn and shift that lay the drawing on the truth (never a scale: a wrong size is an error). */
function align(drawn, truth) {
  const near = grid(truth), from = centre(drawn), to = centre(truth), some = drawn.filter((_, i) => i % 5 === 0);
  const move = (m) => ([x, y]) => [x * Math.cos(m.a) - y * Math.sin(m.a) + m.x, x * Math.sin(m.a) + y * Math.cos(m.a) + m.y];
  const start = (a) => { const [x, y] = move({ a, x: 0, y: 0 })(from); return { a, x: to[0] - x, y: to[1] - y }; };
  const off = (m) => some.reduce((s, p) => s + Math.min(near(move(m)(p)).d, 4), 0);
  let best = null;
  for (let deg = -48; deg <= 48; deg += 3) { const m = start((deg * Math.PI) / 180), e = off(m); if (!best || e < best.e) best = { ...m, e }; }
  for (let pass = 0; pass < 12; pass++) {
    const pairs = some.map((p) => { const q = move(best)(p), n = near(q); return n.d < 4 ? [p, n.at] : null; }).filter(Boolean);
    if (pairs.length < 8) break;
    const mean = (k, i) => pairs.reduce((s, p) => s + p[k][i], 0) / pairs.length;
    const a = [mean(0, 0), mean(0, 1)], b = [mean(1, 0), mean(1, 1)];
    let sin = 0, cos = 0;
    for (const [p, q] of pairs) { const u = p[0] - a[0], v = p[1] - a[1], s = q[0] - b[0], t = q[1] - b[1]; sin += u * t - v * s; cos += u * s + v * t; }
    const turn = Math.atan2(sin, cos), [x, y] = move({ a: turn, x: 0, y: 0 })(a);
    best = { a: turn, x: b[0] - x, y: b[1] - y };
  }
  return move(best);
}

/** The round things and straight sides of a set of loops, each loop a list of pieces. */
function features(loops) {
  const rounds = [], lines = [];
  loops.forEach((list, l) => {
    for (const e of list) {
      if (e.k === "seg") { const d = [e.q[0] - e.p[0], e.q[1] - e.p[1]], len = hyp(...d); if (len > 6) lines.push({ mid: [(e.p[0] + e.q[0]) / 2, (e.p[1] + e.q[1]) / 2], t: Math.atan2(d[1], d[0]), len }); continue; }
      const same = rounds.find((o) => o.l === l && hyp(o.c[0] - e.c[0], o.c[1] - e.c[1]) < 1e-6 && Math.abs(o.r - e.r) < 1e-6);
      if (!same) rounds.push({ l, c: e.c, r: e.r, whole: e.k === "circle" });
    }
  });
  return { rounds, lines };
}
const squareOff = (t) => Math.abs(t - Math.round(t / RIGHT) * RIGHT);

function match(truth, drawn, cost) { // nearest first, each used once
  const pairs = [], usedT = new Set(), usedD = new Set();
  const all = truth.flatMap((t, i) => drawn.map((d, j) => [cost(t, d), i, j])).filter((c) => c[0] < Infinity).sort((a, b) => a[0] - b[0]);
  for (const [, i, j] of all) if (!usedT.has(i) && !usedD.has(j)) { usedT.add(i); usedD.add(j); pairs.push([truth[i], drawn[j]]); }
  return pairs;
}

export function score(shape, pieces) {
  // the drawn pieces by the loop they came from
  const byLoop = new Map();
  for (const e of pieces) { const l = e.ids[0].split(":")[0]; (byLoop.get(l) || byLoop.set(l, []).get(l)).push(e); }
  const drawnLoops = [...byLoop.values()];
  const trueLoops = [shape.outline, ...shape.holes];
  const truthClouds = trueLoops.map((l) => points(l));
  const truth = truthClouds.flat();
  const raw = drawnLoops.map((l) => l.flatMap(along));
  const move = align(raw.flat(), truth);
  const clouds = raw.map((c) => c.map(move));
  const drawn = clouds.flat();

  const nearTruth = grid(truth), nearDrawn = grid(drawn);
  const gaps = [...drawn.map((p) => nearTruth(p).d), ...truth.map((p) => nearDrawn(p).d)];
  const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
  const worst = gaps.reduce((a, b) => Math.max(a, b), 0);

  // outlines: each true one needs a drawn one near it all the way round, and each drawn one must close
  const found = match(truthClouds, clouds, (t, d) => {
    const n = grid(d), far = t.reduce((s, p) => s + n(p).d, 0) / t.length;
    return far < 3 ? far : Infinity;
  }).length;
  let open = 0;
  for (const list of drawnLoops) {
    if (list.length === 1 && list[0].k === "circle") continue;
    if (list.some((e, i) => { const n = list[(i + 1) % list.length]; return hyp(e.q[0] - n.p[0], e.q[1] - n.p[1]) > 0.05; })) open++;
  }

  // snaps: a relation the drawing states exactly, against whether the part really has it
  const moved = (e) => (e.k === "seg" ? { ...e, p: move(e.p), q: move(e.q) } : { ...e, c: move(e.c), ...(e.p ? { p: move(e.p), q: move(e.q) } : {}) });
  const truePieces = trueLoops.map((loop) => loop.circle ? [{ k: "circle", ...loop.circle }]
    : loop.prims.map((e) => (e.p ? { k: "seg", ...e } : { k: "arc", ...e })));
  const T = features(shape.organic ? [] : truePieces);
  // exactness is read in the drawing's own axes; features are matched after the drawing is laid on the truth
  const own = features(drawnLoops), laid = features(drawnLoops.map((l) => l.map(moved)));
  own.rounds.forEach((r, i) => (laid.rounds[i] && (laid.rounds[i].own = r)));
  own.lines.forEach((r, i) => (laid.lines[i] && (laid.lines[i].own = r)));
  const rounds = match(T.rounds, laid.rounds.filter((r) => r.own), (t, d) => {
    const dc = hyp(t.c[0] - d.c[0], t.c[1] - d.c[1]), dr = Math.abs(t.r - d.r);
    return dc < Math.max(3, 0.35 * t.r) && dr < 0.4 * t.r ? dc + dr : Infinity;
  });
  const lines = match(T.lines, laid.lines.filter((r) => r.own), (t, d) => {
    const turn = Math.abs(Math.atan2(Math.sin(2 * (t.t - d.t)), Math.cos(2 * (t.t - d.t)))) / 2, far = hyp(t.mid[0] - d.mid[0], t.mid[1] - d.mid[1]);
    return turn < 0.18 && far < 8 ? far + 10 * turn : Infinity;
  });
  const EXACT = 1e-6; // the app's own test for writing a constraint (`interaction/scan.ts`)
  const snaps = { right: 0, missed: 0, false: 0, falseOrganic: 0 };
  const judge = (isTrue, isExact) => { if (isTrue) snaps[isExact ? "right" : "missed"]++; else if (isExact) snaps.false++; };
  const same = (a, b, tol) => Math.abs(a - b) < tol;
  for (let i = 0; i < rounds.length; i++) for (let j = i + 1; j < rounds.length; j++) {
    const [ta, a] = rounds[i], [tb, b] = rounds[j];
    judge(same(ta.r, tb.r, 1e-6), same(a.own.r, b.own.r, EXACT));
    const concentric = hyp(ta.c[0] - tb.c[0], ta.c[1] - tb.c[1]) < 1e-6;
    if (concentric || hyp(a.own.c[0] - b.own.c[0], a.own.c[1] - b.own.c[1]) < EXACT) judge(concentric, hyp(a.own.c[0] - b.own.c[0], a.own.c[1] - b.own.c[1]) < EXACT);
    if (shape.axes) for (const k of [0, 1]) judge(same(ta.c[k], tb.c[k], 1e-6), same(a.own.c[k], b.own.c[k], EXACT));
  }
  if (shape.axes) for (const [t, d] of lines) judge(squareOff(t.t) < 1e-6, squareOff(d.own.t) < EXACT);
  if (shape.box) { // equal insets from the outer sides, across opposite sides too
    const boxOf = (cloud) => [0, 1].map((k) => [Math.min(...cloud.map((p) => p[k])), Math.max(...cloud.map((p) => p[k]))]);
    const tbox = boxOf(truth), dbox = boxOf(raw.flat());
    const inset = (c, box, k) => Math.min(c[k] - box[k][0], box[k][1] - c[k]);
    const holes = rounds.filter(([t]) => t.whole && t.l > 0);
    for (let i = 0; i < holes.length; i++) for (let j = i; j < holes.length; j++) for (const a of [0, 1]) for (const b of [0, 1]) {
      if (i === j && a >= b) continue;
      const [ta, da] = holes[i], [tb, db] = holes[j];
      const x = inset(ta.c, tbox, a), y = inset(tb.c, tbox, b);
      if (x > 25 || y > 25) continue;
      // the straight-across pairs are already counted as one row or column
      if (a === b && same(ta.c[a], tb.c[a], 1e-6)) continue;
      judge(same(x, y, 1e-6), same(inset(da.own.c, dbox, a), inset(db.own.c, dbox, b), 1e-3));
    }
  }
  if (shape.organic && !shape.repeats) { // nothing on it repeats, so any radius stated equal is invented
    for (let i = 0; i < own.rounds.length; i++) for (let j = i + 1; j < own.rounds.length; j++) if (same(own.rounds[i].r, own.rounds[j].r, EXACT)) snaps.falseOrganic++;
  }
  return { mean, worst, loops: trueLoops.length, lost: trueLoops.length - found, extra: Math.max(0, drawnLoops.length - found), open, snaps };
}

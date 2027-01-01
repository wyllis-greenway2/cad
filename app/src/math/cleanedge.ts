// The Clean edge brush (`dec_sculpt`): one drag along a ragged edge. Along the drag, short stretch by short stretch, the surface on each side is told apart by the way it faces (not by where the hand went) and fitted
// as its own gently curved sheet; the edge is where the two cross, drawn as one smooth line; the points by it are put on their sheet, or on the edge itself, fully at the edge and fading to nothing into the walls,
// so no mark is left where the brush stops. A drag may go round a curve. Pure numbers.
import type { Vec } from "./fitsurface.ts";

const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec, b: Vec, k = 1): Vec => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
const dot = (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const length = (a: Vec): number => Math.hypot(a[0], a[1], a[2]);
const unit = (a: Vec): Vec => { const l = length(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** A point the drag may move: where it is, the way the surface faces there, and the points (by their place in the list) it shares a triangle side with. */
export interface EdgePoint { at: Vec; facing: Vec; next: number[] }
/** For each point, where it goes (already faded and at its strength); null for one that is left. Or why nothing can be done. */
export type EdgeMoves = { to: (Vec | null)[] } | { why: "short" | "nosides" };

/** Weighted least squares; null when there is no one answer. Terms from `held` on are held back a little. */
function least(rows: number[][], target: number[], w: number[], held: number): number[] | null {
  const n = rows[0]!.length, m = Array.from({ length: n }, () => Array<number>(n + 1).fill(0));
  rows.forEach((t, i) => { for (let j = 0; j < n; j++) { for (let k = 0; k < n; k++) m[j]![k]! += w[i]! * t[j]! * t[k]!; m[j]![n]! += w[i]! * t[j]! * target[i]!; } });
  for (let j = held; j < n; j++) m[j]![j]! += m[0]![0]! * 0.02;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let i = c + 1; i < n; i++) if (Math.abs(m[i]![c]!) > Math.abs(m[p]![c]!)) p = i;
    if (Math.abs(m[p]![c]!) < 1e-12) return null;
    [m[c], m[p]] = [m[p]!, m[c]!];
    for (let i = 0; i < n; i++) {
      if (i === c) continue;
      const k = m[i]![c]! / m[c]![c]!;
      for (let j = c; j <= n; j++) m[i]![j]! -= k * m[c]![j]!;
    }
  }
  return m.map((row, i) => row[n]! / row[i]!);
}

/** The dragged line with points `step` apart and its shake taken out. */
function steady(path: readonly Vec[], step: number): Vec[] {
  const out: Vec[] = [path[0]!];
  for (let i = 1; i < path.length; i++) {
    const a = out[out.length - 1]!, d = sub(path[i]!, a), far = length(d);
    for (let k = 1; k * step <= far; k++) out.push(add(a, d, (k * step) / far));
  }
  let line = out;
  for (let round = 0; round < 10; round++) {
    const was = line;
    line = was.map((p, i): Vec => (i === 0 || i === was.length - 1 ? p : [0, 1, 2].map((k) => 0.25 * was[i - 1]![k]! + 0.5 * p[k]! + 0.25 * was[i + 1]![k]!) as Vec));
  }
  return line;
}

/** A gently curved sheet: a height of the second degree over a plane. */
interface Sheet { o: Vec; e: Vec; f: Vec; n: Vec; c: number[]; size: number }
/** How far `p` stands above the sheet (the way it faces), and the way straight out of the sheet there. */
function over(s: Sheet, p: Vec): { h: number; way: Vec } {
  const d = sub(p, s.o), x = dot(d, s.e) / s.size, y = dot(d, s.f) / s.size, [a, b, c, xx = 0, xy = 0, yy = 0] = s.c;
  const height = a! + b! * x + c! * y + xx * x * x + xy * x * y + yy * y * y;
  const gx = (b! + 2 * xx * x + xy * y) / s.size, gy = (c! + xy * x + 2 * yy * y) / s.size, l = Math.hypot(1, gx, gy);
  return { h: (dot(d, s.n) - height) / l, way: unit(add(add(s.n, s.e, -gx), s.f, -gy)) };
}
/** The sheet through the points of one side; those near `edge` (the ragged ones) count for less. */
function sheetOf(points: readonly EdgePoint[], ids: readonly number[], weights: readonly number[], size: number): Sheet | null {
  if (ids.length < 6) return null;
  let o: Vec = [0, 0, 0], n: Vec = [0, 0, 0], sum = 0;
  ids.forEach((i, k) => { const w = weights[k]!; o = add(o, points[i]!.at, w); n = add(n, points[i]!.facing, w); sum += w; });
  if (!(sum > 0)) return null;
  o = [o[0] / sum, o[1] / sum, o[2] / sum]; n = unit(n);
  const e = unit(cross(n, Math.abs(n[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0])), f = cross(n, e);
  const rows = ids.map((i) => { const d = sub(points[i]!.at, o), x = dot(d, e) / size, y = dot(d, f) / size; return ids.length < 14 ? [1, x, y] : [1, x, y, x * x, x * y, y * y]; });
  const heights = ids.map((i) => dot(sub(points[i]!.at, o), n));
  let w = [...weights], c: number[] | null = null;
  for (let round = 0; round < 4; round++) {
    c = least(rows, heights, w, 3);
    if (!c) return null;
    const got = c, miss = rows.map((r, k) => Math.abs(heights[k]! - r.reduce((a, v, j) => a + v * got[j]!, 0)));
    const typical = [...miss].sort((a, b) => a - b)[miss.length >> 1]! * 2.5 + 0.05;
    w = miss.map((m, k) => weights[k]! * (m < typical ? 1 : (typical / m) ** 2));
  }
  return { o, e, f, n, c: c!, size };
}

/** One stretch of the edge: a point of it, which way it runs, its two sheets and the way along each away from the edge. */
interface Station { q: Vec; t: Vec; a: Sheet; b: Sheet; intoA: Vec; intoB: Vec }

/** The point by `from` that lies on both sheets, across the way the edge runs. */
function meeting(a: Sheet, b: Sheet, from: Vec, t: Vec, reach: number): Vec | null {
  let q = from;
  for (let step = 0; step < 12; step++) {
    const A = over(a, q), B = over(b, q), c = dot(A.way, B.way), det = 1 - c * c;
    if (det < 0.08) return null; // (the sides run nearly as one: there is no edge to find)
    const ka = (A.h - c * B.h) / det, kb = (B.h - c * A.h) / det;
    q = add(add(q, A.way, -ka), B.way, -kb);
    q = add(q, t, -dot(sub(q, from), t));
    if (Math.abs(A.h) + Math.abs(B.h) < 1e-3) break;
  }
  return length(sub(q, from)) < reach ? q : null;
}

function stationAt(points: readonly EdgePoint[], near: readonly number[], p: Vec, t: Vec, radius: number): Station | null {
  if (near.length < 16) return null;
  let up: Vec = [0, 0, 0];
  for (const i of near) up = add(up, points[i]!.facing);
  const across = unit(cross(t, unit(add(up, t, -dot(up, t)))));
  // two ways the surface faces: begun from the two sides of the drag, then each point goes with the nearer
  let na: Vec = [0, 0, 0], nb: Vec = [0, 0, 0];
  for (const i of near) { const x = dot(sub(points[i]!.at, p), across); if (x < 0) na = add(na, points[i]!.facing, -x); else nb = add(nb, points[i]!.facing, x); }
  na = unit(na); nb = unit(nb);
  let mine: number[] = [], theirs: number[] = [];
  for (let round = 0; round < 8; round++) {
    mine = []; theirs = [];
    let a: Vec = [0, 0, 0], b: Vec = [0, 0, 0];
    for (const i of near) {
      const f = points[i]!.facing, da = dot(f, na), db = dot(f, nb);
      // (a facing that is neither, a sliver of the ragged edge or a far side, teaches nothing)
      if (da >= db) { mine.push(i); if (da > 0.5) a = add(a, f, da ** 4); } else { theirs.push(i); if (db > 0.5) b = add(b, f, db ** 4); }
    }
    if (!length(a) || !length(b)) return null;
    na = unit(a); nb = unit(b);
  }
  if (dot(na, nb) > Math.cos((22 * Math.PI) / 180)) return null;
  let q = p, sheets: [Sheet, Sheet] | null = null;
  for (let pass = 0; pass < 3; pass++) {
    const side = (ids: readonly number[], facing: Vec): Sheet | null => {
      const weights = ids.map((i) => {
        const d = sub(points[i]!.at, q), far = length(add(d, t, -dot(d, t)));
        return Math.min(1, Math.max(0.02, (far - radius * 0.15) / (radius * 0.25))) * Math.max(0.05, dot(points[i]!.facing, facing)) ** 4;
      });
      return sheetOf(points, ids, weights, radius);
    };
    const a = side(mine, na), b = side(theirs, nb);
    if (!a || !b) return null;
    const found = meeting(a, b, q, t, radius * 0.7);
    if (!found) return null;
    q = found; sheets = [a, b];
  }
  const [a, b] = sheets!;
  const into = (s: Sheet, ids: readonly number[]): Vec => {
    const way = unit(cross(over(s, q).way, t));
    let sum = 0;
    for (const i of ids) sum += Math.max(-1, Math.min(1, dot(sub(points[i]!.at, q), way)));
    return sum >= 0 ? way : [-way[0], -way[1], -way[2]];
  };
  return { q, t, a, b, intoA: into(a, mine), intoB: into(b, theirs) };
}

/** Each point of the edge put on a curve of the second degree fitted to those within `half` of it. */
function evened(line: readonly Vec[], half: number): Vec[] {
  return line.map((_, i) => {
    const h = Math.min(half, Math.max(i, line.length - 1 - i));
    const from = Math.max(0, i - h), to = Math.min(line.length - 1, i + h), rows: number[][] = [], w: number[] = [];
    for (let j = from; j <= to; j++) { const u = (j - i) / (h + 1); rows.push(to - from < 3 ? [1, u] : [1, u, u * u]); w.push((1 - u * u) ** 2); }
    return [0, 1, 2].map((k) => least(rows, rows.map((_, j) => line[from + j]![k]!), w, 3)?.[0] ?? line[i]![k]!) as Vec;
  });
}

/** The edge drawn clean: a corner the drag went round stays a corner, each run between corners is evened by itself and carried straight on to meet the next. `k`: points to look each way. */
function drawn(line: readonly Vec[], half: number, k: number): Vec[] {
  const turn = line.map((p, i) => (i < k || i + k >= line.length ? 0 : Math.acos(Math.max(-1, Math.min(1, dot(unit(sub(p, line[i - k]!)), unit(sub(line[i + k]!, p))))))));
  const corners: number[] = [];
  turn.forEach((a, i) => { if (a > (50 * Math.PI) / 180 && turn.slice(Math.max(0, i - k), i + k + 1).every((b, j) => b < a || (b === a && j >= Math.min(i, k)))) corners.push(i); });
  const ends = [0, ...corners, line.length - 1], out = line.slice();
  const runs = ends.slice(1).map((to, n) => {
    const from = ends[n]!, a = n ? from + k : from, b = n < corners.length ? to - k : to;
    return { from, to, a, b, even: b - a >= 3 ? evened(line.slice(a, b + 1), half) : line.slice(a, b + 1) };
  });
  for (const r of runs) r.even.forEach((p, i) => { out[r.a + i] = p; });
  corners.forEach((c, n) => {
    const before = runs[n]!, after = runs[n + 1]!;
    if (before.even.length < 4 || after.even.length < 4) return;
    // (where the two runs, carried straight on, pass closest)
    const p = before.even[before.even.length - 1]!, u = unit(sub(p, before.even[before.even.length - 4]!)), q = after.even[0]!, v = unit(sub(after.even[3]!, q));
    const w = sub(p, q), uv = dot(u, v), det = 1 - uv * uv;
    if (det < 0.1) return;
    const su = (uv * dot(v, w) - dot(u, w)) / det, sv = (dot(v, w) - uv * dot(u, w)) / det;
    const at: Vec = [(p[0] + su * u[0] + q[0] + sv * v[0]) / 2, (p[1] + su * u[1] + q[1] + sv * v[1]) / 2, (p[2] + su * u[2] + q[2] + sv * v[2]) / 2];
    if (length(sub(at, line[c]!)) > 2 * length(sub(line[c + k]!, line[c]!))) return;
    for (let i = before.b + 1; i < after.a; i++) {
      const [x, y, t] = i <= c ? [p, at, (i - before.b) / (c - before.b)] : [at, q, (i - c) / (after.a - c)];
      out[i] = add(x, sub(y, x), t);
    }
  });
  return out;
}

const smooth = (d: number, full: number): number => { const t = Math.min(1, Math.max(0, (1 - d) / (1 - full))); return t * t * (3 - 2 * t); };

/** The moves of a drag along `path` over `points`, `radius` to each side (mm); `round`: how round the edge is left, mm (0 crisp); `strength` 0 to 1. */
export function edgeMoves(points: readonly EdgePoint[], path: readonly Vec[], radius: number, round: number, strength: number): EdgeMoves {
  const step = radius / 4, line = steady(path, step);
  if (line.length < 4) return { why: "short" };
  const last = line.length - 1;
  const stations: Station[] = [];
  for (let i = 0; i <= last; i++) {
    const t = unit(sub(line[Math.min(last, i + 3)]!, line[Math.max(0, i - 3)]!)), p = line[i]!;
    // (a slab of the surface across the edge at this place)
    const near: number[] = [];
    points.forEach((v, k) => { const d = sub(v.at, p), s = dot(d, t); if (Math.abs(s) < radius * 0.6 && length(add(d, t, -s)) < radius) near.push(k); });
    const found = stationAt(points, near, p, t, radius);
    if (found) stations.push(found);
  }
  if (stations.length < 4 || stations.length < 0.4 * line.length) return { why: "nosides" };
  const edge = drawn(stations.map((s) => s.q), Math.max(4, Math.round((1.5 * radius) / step)), Math.round(radius / step));
  let typical = 0, sides = 0;
  for (const v of points) for (const j of v.next) { typical += length(sub(points[j]!.at, v.at)); sides++; }
  typical /= sides || 1;

  const found = points.map((v) => {
    let far = Infinity, at = 0, part = 0;
    for (let i = 0; i + 1 < edge.length; i++) {
      const d = sub(edge[i + 1]!, edge[i]!), f = Math.max(0, Math.min(1, dot(sub(v.at, edge[i]!), d) / (dot(d, d) || 1))), r = length(sub(v.at, add(edge[i]!, d, f)));
      if (r < far) { far = r; at = i; part = f; }
    }
    if (far >= radius) return null;
    const st = stations[part < 0.5 ? at : at + 1]!, q = add(edge[at]!, sub(edge[at + 1]!, edge[at]!), part), d = sub(v.at, q);
    // which sheet: the one whose way out of the edge this point lies along
    const onA = dot(d, st.intoA) - dot(d, st.intoB) >= 0, sheet = onA ? st.a : st.b, into = onA ? st.intoA : st.intoB;
    // (not the far side of a thin wall: it faces neither way and stands well off both sheets; a sliver of the ragged edge faces any way, but lies by them)
    if (Math.max(dot(v.facing, st.a.n), dot(v.facing, st.b.n)) < 0.2 && Math.abs(over(sheet, v.at).h) > radius * 0.25) return null;
    const along = part + at;
    return { far, q, st, onA, sheet, into, depth: dot(d, into), along };
  });
  // a row of points is brought onto the edge itself: of each triangle side that crosses it, the nearer end
  const onEdge = new Set<number>();
  if (round <= 0.05) points.forEach((v, k) => {
    const mine = found[k];
    if (!mine) return;
    for (const j of v.next) { const theirs = found[j]; if (theirs && theirs.onA !== mine.onA && Math.abs(mine.depth) <= Math.abs(theirs.depth)) onEdge.add(k); }
  });
  const ends = edge.length - 1, share = Math.min(1, 2.5 * strength);
  return {
    to: points.map((v, k): Vec | null => {
      const m = found[k];
      if (!m) return null;
      const { q, st, sheet, into } = m;
      let to: Vec;
      if (onEdge.has(k)) to = q;
      else {
        const o = over(sheet, v.at);
        to = add(v.at, o.way, -o.h);
        // (nothing is left beyond the edge, or crowded against it)
        const depth = dot(sub(to, q), into), least = 0.45 * typical;
        if (depth < least) to = add(to, into, least - depth);
        if (round > 0.05) {
          // the two ways out of the edge at an angle; the round of radius `round` that touches both
          const c = Math.max(-0.99, Math.min(0.99, dot(st.intoA, st.intoB))), angle = Math.acos(c), reach = round / Math.tan(angle / 2);
          if (dot(sub(to, q), into) < reach) {
            const centre = add(q, unit(add(st.intoA, st.intoB)), round / Math.sin(angle / 2));
            to = add(centre, unit(sub(to, centre)), round);
          }
        }
      }
      // fully by the edge, fading into the walls and at the two ends of the drag
      const w = share * smooth(m.far / radius, 0.35) * smooth(Math.abs((2 * m.along) / ends - 1), 0.85);
      // (a tooth standing far out is brought as far as a brush this wide reaches)
      const d = sub(to, v.at), most = radius * 0.7;
      return w > 0 ? add(v.at, d, w * Math.min(1, most / (length(d) || 1))) : null;
    }),
  };
}

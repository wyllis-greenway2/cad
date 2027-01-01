// The borders of the flat faces drawn clean (`dec_scan_fresh_link`). Where a face ends, a noisy scan ends it raggedly: each border is taken as a curve of its own, and made a circle where it all but is one, straight
// between its corners where it all but is straight, and evenly curving otherwise; the corners beside it follow. Pure: it moves the points it is given.
import type { FlatFace, Net } from "./fair.ts";

type P2 = [number, number];

/** The closed lines round the triangles of one face, as corner numbers in order. */
function loopsOf(m: Net, ids: readonly number[]): number[][] {
  const on = new Set(ids), edges = new Set<number>(), { T, n } = m;
  for (let t = 0; t < T.length; t += 3) {
    if (!on.has(T[t]!) || !on.has(T[t + 1]!) || !on.has(T[t + 2]!)) continue;
    for (let k = 0; k < 3; k++) edges.add(T[t + k]! * n + T[t + ((k + 1) % 3)]!);
  }
  const next = new Map<number, number[]>();
  for (const e of edges) {
    const a = Math.floor(e / n), b = e % n;
    if (edges.has(b * n + a)) continue;
    const list = next.get(a);
    if (list) list.push(b); else next.set(a, [b]);
  }
  const loops: number[][] = [];
  for (const [first, list] of next) {
    while (list.length) {
      const loop = [first];
      for (let v = list.pop()!; v !== first; ) { loop.push(v); const on2 = next.get(v)?.pop(); if (on2 === undefined) { loop.length = 0; break; } v = on2; }
      if (loop.length >= 8) loops.push(loop);
    }
  }
  return loops;
}

/** The closed line as points `step` apart along it. */
function evenly(line: readonly P2[], step: number): P2[] {
  const lengths = line.map((p, i) => Math.hypot(line[(i + 1) % line.length]![0] - p[0], line[(i + 1) % line.length]![1] - p[1]));
  const whole = lengths.reduce((a, b) => a + b, 0), count = Math.max(12, Math.round(whole / step)), out: P2[] = [];
  for (let k = 0, i = 0, before = 0; k < count; k++) {
    const s = (k * whole) / count;
    while (before + lengths[i]! < s && i < line.length - 1) before += lengths[i++]!;
    const a = line[i]!, b = line[(i + 1) % line.length]!, f = lengths[i]! > 0 ? (s - before) / lengths[i]! : 0;
    out.push([a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1])]);
  }
  return out;
}

/** The circle the line all but is: nine in ten of its points within `tol` of it, or up to `loose` within 1.8 mm or a fifteenth of its radius, going once round. */
function circleOf(line: readonly P2[], tol: number, loose: number): { c: P2; r: number } | null {
  const w = new Float64Array(line.length).fill(1), mx = line.reduce((a, p) => a + p[0], 0) / line.length, my = line.reduce((a, p) => a + p[1], 0) / line.length;
  let c: P2 = [mx, my], r = 0;
  for (let round = 0; round < 12; round++) {
    let sum = 0, to = 0;
    for (let i = 0; i < line.length; i++) { to += w[i]! * Math.hypot(line[i]![0] - c[0], line[i]![1] - c[1]); sum += w[i]!; }
    r = to / sum;
    let x = 0, y = 0;
    for (let i = 0; i < line.length; i++) {
      const dx = line[i]![0] - c[0], dy = line[i]![1] - c[1], far = Math.hypot(dx, dy) || 1;
      x += w[i]! * (line[i]![0] - (r * dx) / far); y += w[i]! * (line[i]![1] - (r * dy) / far);
      w[i] = 1 / (1 + ((far - r) / tol) ** 2);
    }
    c = [x / sum, y / sum];
  }
  const allowed = Math.max(tol, Math.min(loose, Math.max(1.8, 0.065 * r)));
  const off = line.map((p) => Math.abs(Math.hypot(p[0] - c[0], p[1] - c[1]) - r)).sort((a, b) => a - b);
  if (off[Math.floor(0.9 * (off.length - 1))]! > allowed || off[off.length - 1]! > 2.5 * allowed) return null;
  let turned = 0;
  for (let i = 0; i < line.length; i++) {
    const a = line[i]!, b = line[(i + 1) % line.length]!;
    turned += Math.atan2((a[0] - c[0]) * (b[1] - c[1]) - (a[1] - c[1]) * (b[0] - c[0]), (a[0] - c[0]) * (b[0] - c[0]) + (a[1] - c[1]) * (b[1] - c[1]));
  }
  return Math.abs(Math.abs(turned) - 2 * Math.PI) < 0.5 ? { c, r } : null;
}

/** Where the line turns a corner: more than `least` between the ways it goes `arm` points before and after, and nearly as much half as far (a small circle turns as fast but evenly: half as much), the sharpest of a run. */
function cornersOf(line: readonly P2[], arm: number, least = Math.PI / 4): number[] {
  const n = line.length, turnAt = (i: number, far: number): number => {
    const p = line[i]!, a = line[(i - far + n) % n]!, b = line[(i + far) % n]!, ux = p[0] - a[0], uy = p[1] - a[1], vx = b[0] - p[0], vy = b[1] - p[1];
    return Math.abs(Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy));
  };
  const half = Math.max(2, Math.round(arm / 2)), turn = line.map((_, i) => { const whole = turnAt(i, arm); return turnAt(i, half) > 0.7 * whole ? whole : 0; });
  const out: number[] = [];
  for (const i of turn.map((_, i) => i).sort((a, b) => turn[b]! - turn[a]!)) {
    if (turn[i]! < least) break;
    if (out.every((j) => Math.min(Math.abs(i - j), n - Math.abs(i - j)) > 2 * arm)) out.push(i);
  }
  return out.sort((a, b) => a - b);
}

/** The straight line that fits a run of points, by its middle and its way; and how far the furthest is from it. */
function straight(run: readonly P2[]): { o: P2; d: P2; off: number } {
  const o: P2 = [run.reduce((a, p) => a + p[0], 0) / run.length, run.reduce((a, p) => a + p[1], 0) / run.length];
  let xx = 0, xy = 0, yy = 0;
  for (const p of run) { const x = p[0] - o[0], y = p[1] - o[1]; xx += x * x; xy += x * y; yy += y * y; }
  const a = 0.5 * Math.atan2(2 * xy, xx - yy), d: P2 = [Math.cos(a), Math.sin(a)];
  return { o, d, off: Math.max(...run.map((p) => Math.abs((p[0] - o[0]) * d[1] - (p[1] - o[1]) * d[0]))) };
}

/** Each point of a run put on a curve of the second degree fitted to those within `half` of it: noise goes, and what curves keeps its curve. */
function evened(run: readonly P2[], half: number, closed: boolean): P2[] {
  const n = run.length;
  return run.map((p, i) => {
    if (!closed && (i === 0 || i === n - 1)) return p;
    const h = closed ? Math.min(half, Math.floor((n - 1) / 2)) : half;
    let s0 = 0, s1 = 0, s2 = 0, s3 = 0, s4 = 0, x0 = 0, x1 = 0, x2 = 0, y0 = 0, y1 = 0, y2 = 0;
    for (let k = -h; k <= h; k++) {
      const j = closed ? (i + k + n) % n : i + k;
      if (j < 0 || j >= n) continue;
      const u = k / (h + 1), w = (1 - u * u) ** 2, q = run[j]!;
      s0 += w; s1 += w * u; s2 += w * u * u; s3 += w * u ** 3; s4 += w * u ** 4;
      x0 += w * q[0]; x1 += w * u * q[0]; x2 += w * u * u * q[0]; y0 += w * q[1]; y1 += w * u * q[1]; y2 += w * u * u * q[1];
    }
    const a = s2 * s4 - s3 * s3, b = s2 * s3 - s1 * s4, c = s1 * s3 - s2 * s2, det = s0 * a + s1 * b + s2 * c;
    return Math.abs(det) < 1e-12 ? p : [(a * x0 + b * x1 + c * x2) / det, (a * y0 + b * y1 + c * y2) / det];
  });
}

/** The clean line for a ragged closed one. */
function clean(line: readonly P2[], step: number, width: number, tol: number, within: number): P2[] {
  const even = evenly(line, step), soft = evened(even, 3, true), arm = Math.max(3, Math.round(6 / step)), corners = cornersOf(soft, arm);
  // (further off a line may still be meant as a circle, unless it has the corners of a shape: five or more, or a square one)
  const round = circleOf(even, tol, corners.length >= 5 || cornersOf(soft, arm, 1.22).length ? tol : within);
  if (round) return even.map((p) => { const dx = p[0] - round.c[0], dy = p[1] - round.c[1], far = Math.hypot(dx, dy) || 1; return [round.c[0] + (round.r * dx) / far, round.c[1] + (round.r * dy) / far]; });
  const half = Math.max(3, Math.round(width / 2 / step));
  if (!corners.length) return evened(even, half, true);
  const n = even.length, runs = corners.map((from, k) => {
    const to = corners[(k + 1) % corners.length]!, count = ((to - from + n - 1) % n) + 2;
    return Array.from({ length: count }, (_, i) => even[(from + i) % n]!);
  });
  // (the ends of a run are left out of its fit: a corner is where two runs' lines meet, not where the ragged line turned)
  const lines = runs.map((run) => {
    const trim = Math.min(Math.floor(run.length / 5), Math.round(3 / step)), found = straight(run.slice(trim, run.length - trim));
    // (a long run may wander further and still be meant straight)
    return found.off <= Math.max(1.5 * tol, Math.min(within, 0.04 * run.length * step)) ? found : null;
  });
  const ends = runs.map((run, k) => {
    const a = lines[(k - 1 + runs.length) % runs.length], b = lines[k];
    const at = run[0]!;
    const onto = (l: { o: P2; d: P2 }): P2 => { const t = (at[0] - l.o[0]) * l.d[0] + (at[1] - l.o[1]) * l.d[1]; return [l.o[0] + t * l.d[0], l.o[1] + t * l.d[1]]; };
    if (a && b) {
      const cross = a.d[0] * b.d[1] - a.d[1] * b.d[0];
      if (Math.abs(cross) > 0.2) {
        const t = ((b.o[0] - a.o[0]) * b.d[1] - (b.o[1] - a.o[1]) * b.d[0]) / cross, meet: P2 = [a.o[0] + t * a.d[0], a.o[1] + t * a.d[1]];
        if (Math.hypot(meet[0] - at[0], meet[1] - at[1]) < 3 * tol) return meet;
      }
    }
    return a ? onto(a) : b ? onto(b) : at;
  });
  return runs.flatMap((run, k) => {
    const from = ends[k]!, to = ends[(k + 1) % runs.length]!;
    if (lines[k]) return run.slice(0, -1).map((_, i): P2 => [from[0] + ((to[0] - from[0]) * i) / (run.length - 1), from[1] + ((to[1] - from[1]) * i) / (run.length - 1)]);
    return evened([from, ...run.slice(1, -1), to], half, false).slice(0, -1);
  });
}

function nearestOn(line: readonly P2[], p: P2): P2 {
  let best: P2 = p, far = Infinity;
  for (let i = 0; i < line.length; i++) {
    const a = line[i]!, b = line[(i + 1) % line.length]!, dx = b[0] - a[0], dy = b[1] - a[1], f = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    const q: P2 = [a[0] + f * dx, a[1] + f * dy], d = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2;
    if (d < far) { far = d; best = q; }
  }
  return best;
}

/** The borders of `flats` in `X` made clean, and what is within a few corners of them carried along; `onto` puts the faces' points back on their planes. */
export function cleanBorders(m: Net, X: Float64Array, flats: readonly FlatFace[], width: number, within: number, onto: () => void): void {
  const { n, start, to } = m, move = new Float64Array(3 * n), held = new Uint8Array(n);
  for (const { ids, plane: { n: f, o } } of flats) {
    const side = Math.abs(f[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0];
    let e = [f[1] * side[2]! - f[2] * side[1]!, f[2] * side[0]! - f[0] * side[2]!, f[0] * side[1]! - f[1] * side[0]!];
    const l = Math.hypot(e[0]!, e[1]!, e[2]!);
    e = e.map((v) => v / l);
    const g = [f[1] * e[2]! - f[2] * e[1]!, f[2] * e[0]! - f[0] * e[2]!, f[0] * e[1]! - f[1] * e[0]!];
    const flat = (v: number): P2 => {
      const d = [X[3 * v]! - o[0], X[3 * v + 1]! - o[1], X[3 * v + 2]! - o[2]];
      return [d[0]! * e[0]! + d[1]! * e[1]! + d[2]! * e[2]!, d[0]! * g[0]! + d[1]! * g[1]! + d[2]! * g[2]!];
    };
    for (const loop of loopsOf(m, ids)) {
      const line = loop.map(flat), drawn = clean(line, 1.5, width, Math.min(within, 1.2), within);
      // (the corners are spaced out evenly along the clean line: bunched ones leave a saw's teeth in the shading under it)
      let on = line.map((p) => nearestOn(drawn, p));
      for (let it = 0; it < 12; it++) on = on.map((q, i) => { const a = on[(i + on.length - 1) % on.length]!, b = on[(i + 1) % on.length]!; return nearestOn(drawn, [(a[0] + 2 * q[0] + b[0]) / 4, (a[1] + 2 * q[1] + b[1]) / 4]); });
      loop.forEach((v, i) => {
        const p = line[i]!, q = on[i]!, off = nearestOn(drawn, p);
        if (Math.hypot(off[0] - p[0], off[1] - p[1]) > within) return;
        for (let k = 0; k < 3; k++) move[3 * v + k] = (q[0] - p[0]) * e[k]! + (q[1] - p[1]) * g[k]!;
        held[v] = 1;
      });
    }
  }
  follow(m, X, move, held, within, onto);
}

/**
 * What is near the moved borders follows: wholly beside them, less and less further off, coming to nothing so gradually that no line is left on the wall where it stops (a fade over a few triangle rows left one).
 */
function follow(m: Net, X: Float64Array, move: Float64Array, held: Uint8Array, within: number, onto: () => void): void {
  const { n, start, to } = m, moved: number[] = [];
  for (let v = 0; v < n; v++) if (held[v]) moved.push(v);
  if (!moved.length) return;
  const far = moved.map((v) => Math.hypot(move[3 * v]!, move[3 * v + 1]!, move[3 * v + 2]!)).sort((a, b) => a - b);
  // (the further the borders went, the wider the ground over which the walls come to meet them)
  const reach = Math.max(8, Math.min(Math.max(12, 5 * within), 8 * far[Math.floor(0.9 * (far.length - 1))]!));
  const cell = (x: number, y: number, z: number): string => `${Math.floor(x / reach)},${Math.floor(y / reach)},${Math.floor(z / reach)}`;
  const grid = new Map<string, number[]>();
  for (const v of moved) { const k = cell(X[3 * v]!, X[3 * v + 1]!, X[3 * v + 2]!), list = grid.get(k); if (list) list.push(v); else grid.set(k, [v]); }
  const gap = (a: number, b: number): number => Math.hypot(X[3 * a]! - X[3 * b]!, X[3 * a + 1]! - X[3 * b + 1]!, X[3 * a + 2]! - X[3 * b + 2]!);
  // (reached along the surface, so that a border is not felt through a wall)
  const source = new Int32Array(n).fill(-1), queue = [...moved], near: number[] = [], share = new Float64Array(n);
  for (const v of moved) source[v] = v;
  for (let at = 0; at < queue.length; at++) {
    const v = queue[at]!;
    for (let e = start[v]!; e < start[v + 1]!; e++) {
      const u = to[e]!;
      if (source[u]! >= 0 || gap(u, source[v]!) >= reach) continue;
      source[u] = source[v]!; queue.push(u); near.push(u);
    }
  }
  for (const v of near) {
    const x = X[3 * v]!, y = X[3 * v + 1]!, z = X[3 * v + 2]!, round: number[] = [];
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) for (const u of grid.get(cell(x + i * reach, y + j * reach, z + k * reach)) ?? []) round.push(u);
    let least = gap(v, source[v]!);
    for (const u of round) least = Math.min(least, gap(v, u));
    // (the nearest part of the border counts; further off, a longer stretch of it, so that its teeth are not copied down the wall)
    const spread = Math.max(1.5, 0.8 * least), sum = [0, 0, 0];
    let weight = 0;
    for (const u of round) {
      const d = gap(v, u);
      if (d > least + 2.5 * spread) continue;
      const w = Math.exp(-(d * d - least * least) / (spread * spread));
      weight += w;
      for (let k = 0; k < 3; k++) sum[k]! += w * move[3 * u + k]!;
    }
    const t = Math.max(0, 1 - least / reach), fade = t * t * t * (t * (6 * t - 15) + 10);
    share[v] = fade;
    for (let k = 0; k < 3; k++) move[3 * v + k] = weight > 0 ? (fade * sum[k]!) / weight : 0;
  }
  for (let i = 0; i < 3 * n; i++) X[i]! += move[i]!;
  onto();
  // (and the teeth right under a border evened out, in and out by turns so that a curved wall does not shrink; the border itself is left where it was drawn)
  const close = near.filter((v) => share[v]! > 0.6), next = new Float64Array(3 * close.length);
  for (let it = 0; it < 40; it++) {
    const by = it < 8 ? 0.6 : it % 2 ? -0.53 : 0.5;
    close.forEach((v, i) => {
      const count = start[v + 1]! - start[v]!, w = by * Math.min(1, (share[v]! - 0.6) / 0.3);
      for (let k = 0; k < 3; k++) {
        let sum = 0;
        for (let e = start[v]!; e < start[v + 1]!; e++) sum += X[3 * to[e]! + k]!;
        next[3 * i + k] = X[3 * v + k]! + w * (sum / count - X[3 * v + k]!);
      }
    });
    close.forEach((v, i) => { for (let k = 0; k < 3; k++) X[3 * v + k] = next[3 * i + k]!; });
    onto();
  }
}

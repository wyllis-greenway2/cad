// Mesh to CAD (`dec_mesh_to_cad`): everything flat that the turned and the pulled rebuilds need. A mesh cut by a plane into closed lines, the half outline of a turned part taken from all of its
// surface, and the core: a noisy closed line of points made the simplest exact outline (straight sides, arcs, a full circle, a free curve only where nothing else fits) that stays near it.
// Pure numbers in, plain data out.
import { isRing, type V2, type V3, type Frame, type Side, type Loop, type Outline, type Region } from "./types.ts";
import { fitCircle2, fitLine2, settle, sigma0 } from "./kit.ts";
import { samples, type Prepared } from "./prepare.ts";

const TAU = 2 * Math.PI;

// ---------- cutting a mesh with a plane ----------
type Chain = { at: number[]; closed: boolean };
/** Pieces that each join two points (`a[s]` and `b[s]`), strung into chains of point numbers. A point is taken to lie on two pieces at most. */
function chains(a: number[], b: number[], np: number): Chain[] {
  const ns = a.length, l0 = new Int32Array(np).fill(-1), l1 = new Int32Array(np).fill(-1), used = new Uint8Array(ns), out: Chain[] = [];
  const hang = (p: number, s: number): void => { if (l0[p]! < 0) l0[p] = s; else if (l1[p]! < 0) l1[p] = s; };
  for (let s = 0; s < ns; s++) { hang(a[s]!, s); hang(b[s]!, s); }
  for (let s0 = 0; s0 < ns; s0++) {
    if (used[s0]) continue;
    used[s0] = 1;
    const start = a[s0]!;
    const walk = (seg: number, into: number[]): boolean => { // (true when it came back to where it started)
      let cur = start, s = seg;
      for (;;) {
        cur = a[s]! === cur ? b[s]! : a[s]!;
        if (cur === start) return true;
        into.push(cur);
        const nx = l0[cur]! === s ? l1[cur]! : l0[cur]!;
        if (nx < 0 || used[nx]) return false;
        used[nx] = 1; s = nx;
      }
    };
    const fwd: number[] = [start];
    if (walk(s0, fwd)) { out.push({ at: fwd, closed: true }); continue; }
    const other = l0[start]! === s0 ? l1[start]! : l0[start]!, back: number[] = [];
    if (other >= 0 && !used[other]) { used[other] = 1; walk(other, back); }
    out.push({ at: back.reverse().concat(fwd), closed: false });
  }
  return out;
}

/** The mesh cut by the plane through `o` square to `n`: closed lines in the plane's own x y (`x`, `y` unit directions in it), turning either way. A corner exactly on the plane counts as just above it,
 * so every triangle is crossed cleanly or not at all. A line left open (a hole in the mesh) is closed straight when the gap is under `mend` of its length, else dropped. */
function cutLoops(m: Prepared, o: V3, x: V3, y: V3, n: V3, mend: number): V2[][] {
  const { P, T, nv, nt } = m, h = new Float64Array(nv);
  for (let v = 0; v < nv; v++) h[v] = (P[3 * v]! - o[0]) * n[0] + (P[3 * v + 1]! - o[1]) * n[1] + (P[3 * v + 2]! - o[2]) * n[2];
  const at = new Map<number, number>(), px: number[] = [], py: number[] = [], sa: number[] = [], sb: number[] = [];
  const point = (a: number, b: number): number => { // (the crossing of one side is worked out once, from its lower numbered corner, so both triangles at it get the very same point)
    if (a > b) { const t = a; a = b; b = t; }
    const key = a * nv + b;
    let k = at.get(key);
    if (k === undefined) {
      const t = h[a]! / (h[a]! - h[b]!), X = P[3 * a]! + t * (P[3 * b]! - P[3 * a]!) - o[0], Y = P[3 * a + 1]! + t * (P[3 * b + 1]! - P[3 * a + 1]!) - o[1], Z = P[3 * a + 2]! + t * (P[3 * b + 2]! - P[3 * a + 2]!) - o[2];
      k = px.length; px.push(X * x[0] + Y * x[1] + Z * x[2]); py.push(X * y[0] + Y * y[1] + Z * y[2]); at.set(key, k);
    }
    return k;
  };
  for (let t = 0; t < nt; t++) {
    const a = T[3 * t]!, b = T[3 * t + 1]!, c = T[3 * t + 2]!, ua = h[a]! >= 0, ub = h[b]! >= 0, uc = h[c]! >= 0;
    if (ua === ub && ub === uc) continue;
    if (ub === uc) { sa.push(point(a, b)); sb.push(point(a, c)); } else if (ua === uc) { sa.push(point(b, a)); sb.push(point(b, c)); } else { sa.push(point(c, a)); sb.push(point(c, b)); }
  }
  const out: V2[][] = [], tiny = (m.size * 1e-9) ** 2;
  if (m.open > 0) {
    // (a mesh whose faces were meshed one by one has corners in the middle of a neighbour's side: the two faces cross the plane at the same place on sides of their own, and the line would end
    // there. Crossings in one place, to a ten-millionth of the part's size, are made one.)
    const cell = Math.max(m.size * 1e-7, 1e-300), grid = new Map<string, number[]>(), to = new Int32Array(px.length);
    for (let k = 0; k < px.length; k++) {
      const i = Math.floor(px[k]! / cell), j = Math.floor(py[k]! / cell);
      let same = -1;
      for (let di = -1; di <= 1 && same < 0; di++) for (let dj = -1; dj <= 1 && same < 0; dj++) for (const q of grid.get(`${i + di},${j + dj}`) ?? []) if (Math.abs(px[q]! - px[k]!) <= cell && Math.abs(py[q]! - py[k]!) <= cell) { same = q; break; }
      to[k] = same < 0 ? k : same;
      if (same < 0) { const key = `${i},${j}`, g = grid.get(key); if (g) g.push(k); else grid.set(key, [k]); }
    }
    let kept = 0;
    for (let e = 0; e < sa.length; e++) { const a = to[sa[e]!]!, b = to[sb[e]!]!; if (a !== b) { sa[kept] = a; sb[kept] = b; kept++; } }
    sa.length = sb.length = kept;
  }
  for (const ch of chains(sa, sb, px.length)) {
    const loop: V2[] = [];
    let length = 0;
    for (const k of ch.at) {
      const last = loop[loop.length - 1], qx = px[k]!, qy = py[k]!;
      if (last) { const d = (last[0] - qx) ** 2 + (last[1] - qy) ** 2; if (d <= tiny) continue; length += Math.sqrt(d); }
      loop.push([qx, qy]);
    }
    while (loop.length > 1 && (loop[0]![0] - loop[loop.length - 1]![0]) ** 2 + (loop[0]![1] - loop[loop.length - 1]![1]) ** 2 <= tiny) loop.pop();
    if (loop.length < 3) continue;
    if (!ch.closed && Math.hypot(loop[0]![0] - loop[loop.length - 1]![0], loop[0]![1] - loop[loop.length - 1]![1]) > mend * length) continue;
    out.push(loop);
  }
  return out;
}

/** The area a closed line of points goes round, plus when counterclockwise. */
function areaOf(p: V2[]): number {
  let s = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += p[j]![0] * p[i]![1] - p[i]![0] * p[j]![1];
  return s / 2;
}
function holds(p: V2[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const a = p[i]!, b = p[j]!;
    if (a[1] > y !== b[1] > y && x < a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0])) inside = !inside;
  }
  return inside;
}

/** Closed lines sorted into areas: each outer line (counterclockwise) with the holes right inside it (clockwise). An island in a hole is an area of its own. */
export function nest(loops: V2[][]): { outer: V2[]; holes: V2[][] }[] {
  const n = loops.length, area = loops.map(areaOf), order = loops.map((_, i) => i).sort((i, j) => Math.abs(area[j]!) - Math.abs(area[i]!) || i - j);
  const depth = new Int32Array(n), parent = new Int32Array(n).fill(-1);
  for (let r = 0; r < n; r++) {
    const i = order[r]!, p = loops[i]![0];
    if (!p) continue;
    for (let q = r - 1; q >= 0; q--) { const j = order[q]!; if (holds(loops[j]!, p[0], p[1])) { parent[i] = j; depth[i] = depth[j]! + 1; break; } } // (the smallest line round it comes first)
  }
  const out: { outer: V2[]; holes: V2[][] }[] = [], slot = new Int32Array(n).fill(-1);
  const turned = (l: V2[], a: number, ccw: boolean): V2[] => (a > 0 === ccw ? l : [...l].reverse());
  for (const i of order) if (depth[i]! % 2 === 0 && loops[i]!.length > 2) { slot[i] = out.length; out.push({ outer: turned(loops[i]!, area[i]!, true), holes: [] }); }
  for (const i of order) if (depth[i]! % 2 === 1 && loops[i]!.length > 2) out[slot[parent[i]!]!]!.holes.push(turned(loops[i]!, area[i]!, false));
  return out;
}

/** The mesh cut by the plane z = `z` of the frame: closed lines in the frame's x y, outer ones counterclockwise and holes clockwise. */
export function sliceAt(m: Prepared, frame: Frame, z: number): V2[][] {
  const o: V3 = [frame.o[0] + z * frame.z[0], frame.o[1] + z * frame.z[1], frame.o[2] + z * frame.z[2]], out: V2[][] = [];
  for (const g of nest(cutLoops(m, o, frame.x, frame.y, frame.z, 0.25))) { out.push(g.outer); for (const hole of g.holes) out.push(hole); }
  return out;
}

// ---------- the half outline of a turned part ----------
export interface ProfileOpts { /** planes through the axis the part is cut with (24: 48 half cuts) */ cuts?: number; /** the size of a square of the grid the cuts are laid over, mm (the part's size / 320) */ cell?: number }

/** For a part that is (nearly) turned about the frame's z: its half outline as [distance from the axis, height], counterclockwise, closed along the axis where the part reaches it (a closed line clear
 * of the axis when it has a bore right through). The part is cut with many half planes through the axis; each cut is written on one grid as its distance in or out (capped, so a lump counts little),
 * and the outline is where the mean of them all changes sign: noise averages out, and cavities come out as they are. `spread`: how far the surface stands from the turned surface, a robust root mean square.
 * Null when the cuts are empty. Only the largest piece is given. */
export function profileAbout(m: Prepared, frame: Frame, opts: ProfileOpts = {}): { loop: V2[]; spread: number } | null {
  const { P, nv } = m, { o, x: fx, y: fy, z: fz } = frame;
  let rmax = 0, h0 = Infinity, h1 = -Infinity;
  for (let v = 0; v < nv; v++) {
    const dx = P[3 * v]! - o[0], dy = P[3 * v + 1]! - o[1], dz = P[3 * v + 2]! - o[2], h = dx * fz[0] + dy * fz[1] + dz * fz[2], r = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - h * h));
    if (r > rmax) rmax = r;
    if (h < h0) h0 = h;
    if (h > h1) h1 = h;
  }
  if (!(rmax > 0) || !(h1 > h0)) return null;
  const cuts = Math.max(2, Math.round(opts.cuts ?? 24)), cell = opts.cell && opts.cell > 0 ? opts.cell : Math.max(rmax, h1 - h0) / 320;
  const band = Math.max(3 * cell, Math.min(2 * m.noise, 8 * cell)), pad = Math.ceil(band / cell) + 2;
  const half = Math.ceil(rmax / cell) + pad, nu = 2 * half + 1, nh = Math.ceil((h1 - h0) / cell) + 2 * pad + 1, hLow = h0 - pad * cell; // (a column of the grid lies exactly on the axis)
  const acc = new Float32Array(nu * nh), near = new Float32Array(nu * nh), inside = new Uint8Array(nu * nh), rows: number[][] = Array.from({ length: nh }, () => []);
  let any = false;
  for (let c = 0; c < cuts; c++) {
    const th = ((c + 0.5) * Math.PI) / cuts, cs = Math.cos(th), sn = Math.sin(th);
    const u: V3 = [cs * fx[0] + sn * fy[0], cs * fx[1] + sn * fy[1], cs * fx[2] + sn * fy[2]], n: V3 = [cs * fy[0] - sn * fx[0], cs * fy[1] - sn * fx[1], cs * fy[2] - sn * fx[2]];
    const loops = cutLoops(m, o, u, fz, n, 0.25);
    if (!loops.length) continue;
    any = true;
    near.fill(band); inside.fill(0);
    for (const row of rows) row.length = 0;
    for (const loop of loops) for (let k = 0, j = loop.length - 1; k < loop.length; j = k++) {
      const ax = (loop[j]![0] + half * cell) / cell, ay = (loop[j]![1] - hLow) / cell, bx = (loop[k]![0] + half * cell) / cell, by = (loop[k]![1] - hLow) / cell, reach = band / cell; // (in squares of the grid)
      // how far each grid point close by lies from this piece
      const i0 = Math.max(0, Math.ceil(Math.min(ax, bx) - reach)), i1 = Math.min(nu - 1, Math.floor(Math.max(ax, bx) + reach)), j0 = Math.max(0, Math.ceil(Math.min(ay, by) - reach)), j1 = Math.min(nh - 1, Math.floor(Math.max(ay, by) + reach));
      const ex = bx - ax, ey = by - ay, ee = ex * ex + ey * ey || 1;
      for (let gj = j0; gj <= j1; gj++) for (let gi = i0; gi <= i1; gi++) {
        let t = ((gi - ax) * ex + (gj - ay) * ey) / ee;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const d = Math.hypot(gi - ax - t * ex, gj - ay - t * ey) * cell, at = gj * nu + gi;
        if (d < near[at]!) near[at] = d;
      }
      // where it crosses each row of the grid: between the first and second crossing of a row is inside, and so on
      if (ay !== by) { const lo = Math.min(ay, by), hi = Math.max(ay, by); for (let gj = Math.max(0, Math.ceil(lo)); gj < hi && gj < nh; gj++) rows[gj]!.push(ax + ((gj - ay) / (by - ay)) * (bx - ax)); }
    }
    for (let gj = 0; gj < nh; gj++) {
      const row = rows[gj]!;
      if (row.length < 2) continue;
      row.sort((p, q) => p - q);
      for (let k = 0; k + 1 < row.length; k += 2) for (let gi = Math.max(0, Math.ceil(row[k]!)); gi <= row[k + 1]! && gi < nu; gi++) inside[gj * nu + gi] = 1;
    }
    for (let gj = 0; gj < nh; gj++) for (let gi = 0; gi < nu; gi++) { // (each plane is two half cuts: the grid and its mirror image about the axis)
      const at = gj * nu + gi, back = gj * nu + (nu - 1 - gi);
      acc[at]! += (inside[at] ? -near[at]! : near[at]!) + (inside[back] ? -near[back]! : near[back]!);
    }
  }
  if (!any) return null;

  // where the mean changes sign, on the side of the axis that counts (marching squares; a point on every grid line crossed)
  const px: number[] = [], py: number[] = [], sa: number[] = [], sb: number[] = [], seen = new Int32Array(2 * nu * nh).fill(-1);
  const point = (gi: number, gj: number, up: number): number => { // (on the grid line from (gi, gj) one step along u, or one step up)
    const key = 2 * (gj * nu + gi) + up;
    let k = seen[key]!;
    if (k < 0) {
      const v0 = acc[gj * nu + gi]!, v1 = up ? acc[(gj + 1) * nu + gi]! : acc[gj * nu + gi + 1]!, t = v0 / (v0 - v1);
      k = seen[key] = px.length; px.push((gi - half + (up ? 0 : t)) * cell); py.push(hLow + (gj + (up ? t : 0)) * cell);
    }
    return k;
  };
  for (let gj = 0; gj + 1 < nh; gj++) for (let gi = half; gi + 1 < nu; gi++) {
    const v0 = acc[gj * nu + gi]!, v1 = acc[gj * nu + gi + 1]!, v2 = acc[(gj + 1) * nu + gi + 1]!, v3 = acc[(gj + 1) * nu + gi]!, s0 = v0 < 0, s1 = v1 < 0, s2 = v2 < 0, s3 = v3 < 0;
    if (s0 === s1 && s1 === s2 && s2 === s3) continue;
    const c0 = s0 !== s1, c1 = s1 !== s2, c2 = s3 !== s2, c3 = s0 !== s3;
    if (c0 && c1 && c2 && c3) { // (a saddle: the middle says which two corners hang together)
      const e0 = point(gi, gj, 0), e1 = point(gi + 1, gj, 1), e2 = point(gi, gj + 1, 0), e3 = point(gi, gj, 1);
      if (v0 + v1 + v2 + v3 < 0 === s0) { sa.push(e0, e2); sb.push(e1, e3); } else { sa.push(e3, e1); sb.push(e0, e2); }
      continue;
    }
    const e: number[] = [];
    if (c0) e.push(point(gi, gj, 0));
    if (c1) e.push(point(gi + 1, gj, 1));
    if (c2) e.push(point(gi, gj + 1, 0));
    if (c3) e.push(point(gi, gj, 1));
    sa.push(e[0]!); sb.push(e[1]!);
  }
  let best: V2[] | null = null, bestArea = 0;
  const edge: number[] = [];
  for (const ch of chains(sa, sb, px.length)) { // (a line left open ends on the axis at both ends: closing it straight is the stretch along the axis)
    const loop: V2[] = ch.at.map((k): V2 => [Math.max(0, px[k]!), py[k]!]);
    for (let k = 0; k + 1 < loop.length; k++) edge.push(loop[k]![0], loop[k]![1], loop[k + 1]![0], loop[k + 1]![1]);
    if (ch.closed && loop.length > 1) edge.push(loop[loop.length - 1]![0], loop[loop.length - 1]![1], loop[0]![0], loop[0]![1]);
    if (loop.length < 3) continue;
    const a = areaOf(loop);
    if (Math.abs(a) > bestArea) { bestArea = Math.abs(a); best = a < 0 ? loop.reverse() : loop; }
  }
  if (!best) return null;

  // how far the surface stands from the outline turned
  const sm = samples(m, 4000, 7), count = sm.points.length / 3, miss = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const dx = sm.points[3 * i]! - o[0], dy = sm.points[3 * i + 1]! - o[1], dz = sm.points[3 * i + 2]! - o[2], h = dx * fz[0] + dy * fz[1] + dz * fz[2], r = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - h * h));
    let d = Infinity;
    for (let k = 0; k < edge.length; k += 4) {
      const ax = edge[k]!, ay = edge[k + 1]!, ex = edge[k + 2]! - ax, ey = edge[k + 3]! - ay, ee = ex * ex + ey * ey;
      let t = ee > 0 ? ((r - ax) * ex + (h - ay) * ey) / ee : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = r - ax - t * ex, qy = h - ay - t * ey, q = qx * qx + qy * qy;
      if (q < d) d = q;
    }
    miss[i] = Math.sqrt(d);
  }
  return { loop: best, spread: sigma0(miss) };
}

// ---------- how rough a line of points is ----------
/** The roughness of a line of points, mm: the spread of the noise on each point, as far as it can be told from how each stands off its two neighbours (less what a steady bend gives). About 0 for
 * points taken from an exact outline; corners count for nothing. */
export function outlineNoise(points: V2[], closed = true): number {
  const n = points.length;
  if (n < 7) return 0;
  let length = 0;
  for (let i = 0; i + 1 < n || (closed && i < n); i++) length += Math.hypot(points[(i + 1) % n]![0] - points[i]![0], points[(i + 1) % n]![1] - points[i]![1]);
  const off = new Float64Array(n), ok = new Uint8Array(n);
  for (let k = 1; ; k *= 2) { // (neighbours k apart: where the noise is as large as the way from point to point, the next points say nothing of where the line runs)
    ok.fill(0);
    for (let i = 0; i < n; i++) {
      if (!closed && (i < k || i >= n - k)) continue;
      const a = points[(i + n - k) % n]!, p = points[i]!, b = points[(i + k) % n]!, ex = b[0] - a[0], ey = b[1] - a[1], ee = ex * ex + ey * ey;
      if (!(ee > 0)) continue;
      const t = ((p[0] - a[0]) * ex + (p[1] - a[1]) * ey) / ee;
      off[i] = ((p[0] - a[0]) * ey - (p[1] - a[1]) * ex) / Math.sqrt(ee) / Math.sqrt(1 + t * t + (1 - t) * (1 - t)); // (noise s on all three gives this a spread of s)
      ok[i] = 1;
    }
    const bend: number[] = [];
    for (let i = 0; i < n; i++) {
      const a = (i + n - k) % n, b = (i + k) % n;
      if (ok[i] && ok[a] && ok[b] && (closed || (i >= k && i < n - k))) bend.push(off[i]! - (off[a]! + off[b]!) / 2); // (a steady bend gives every point the same miss: its difference is left out)
    }
    const noise = bend.length > 3 ? sigma0(bend) / 1.708 : 0; // (the difference of three such misses, which share points, spreads 1.708 times as wide as one)
    if (noise <= (0.15 * k * length) / n || 16 * k >= n) return noise;
  }
}

// ---------- the core: a noisy line of points made an exact outline ----------
export interface OutlineOpts {
  /** how far the outline may stand from the line of points, mm */ within: number;
  /** a line and an arc (or two arcs) that meet closer than this to smoothly are made to, degrees */ angle: number;
  /** what is smaller than this is noise, mm; a corner rounded over less than about three of these is made sharp again */ detail: number;
  /** false: the points are a line with two ends, not a closed one */ closed?: boolean;
  /** false: no free curves: what is neither straight nor round is made of lines and arcs */ curves?: boolean;
}

/** What the steps below share. The points are set evenly along the line given; of a closed line three turns lie one after another, so a side may run across where the numbering starts. */
interface Work {
  x: Float64Array; y: Float64Array; /** points in one turn (closed) or in all */ n: number; closed: boolean; /** from point to point: along the true line (noise makes the line of points longer than it is), and along the line of points as it came */ step: number; rawStep: number; size: number;
  /** the middle of the points: the running sums are taken about it */ cx: number; cy: number;
  /** a side fits when the mean of its misses over `w` points stays under `tol` and no point misses by more than `raw` */ tol: number; raw: number; w: number;
  /** the noise left in such a mean */ quiet: number; noise: number; detail: number; reach: number; angle: number;
  /** running sums of x, y, and their products up to the third power */ sums: Float64Array;
  res: Float64Array; sse: number; miss: number; top: number;
  /** the points as they came, and how far along the line each lies */ ox: Float64Array; oy: Float64Array; os: Float64Array; total: number;
  /** of the last outline made: the corners made sharp again, and the end of an open line */ sharpAt: V2[]; ex: number; ey: number;
}
/** One side while it is worked on. Kind 0 a line: a point (a, b) of it and its direction (c, d). Kind 1 an arc: its centre (a, b), its radius c, and d = 1 when it runs counterclockwise, -1 clockwise.
 * Kind 2 a free curve. `i0` to `i1`: its points. Of the join at its start: the corner point, the turn there (radians), whether a rounded corner was made sharp there, whether the two meet smoothly. */
interface Part { kind: 0 | 1 | 2; i0: number; i1: number; a: number; b: number; c: number; d: number; vx: number; vy: number; turn: number; sharp: boolean; tan: boolean; t0: number; t1: number }

function clean(points: V2[], closed: boolean): V2[] {
  const out: V2[] = [];
  let lo = Infinity, hi = -Infinity;
  for (const p of points) { lo = Math.min(lo, p[0], p[1]); hi = Math.max(hi, p[0], p[1]); }
  const tiny = ((hi - lo) * 1e-9) ** 2;
  for (const p of points) { const last = out[out.length - 1]; if (!(Number.isFinite(p[0]) && Number.isFinite(p[1]))) continue; if (!last || (last[0] - p[0]) ** 2 + (last[1] - p[1]) ** 2 > tiny) out.push([p[0], p[1]]); }
  while (closed && out.length > 1 && (out[0]![0] - out[out.length - 1]![0]) ** 2 + (out[0]![1] - out[out.length - 1]![1]) ** 2 <= tiny) out.pop();
  return out;
}

function work(pts: V2[], opts: OutlineOpts, closed: boolean): Work {
  const m = pts.length, ox = new Float64Array(m), oy = new Float64Array(m), os = new Float64Array(m);
  let total = 0, lo0 = Infinity, lo1 = Infinity, hi0 = -Infinity, hi1 = -Infinity;
  for (let i = 0; i < m; i++) {
    const p = pts[i]!;
    ox[i] = p[0]; oy[i] = p[1]; os[i] = total;
    if (i + 1 < m || closed) { const q = pts[(i + 1) % m]!; total += Math.hypot(q[0] - p[0], q[1] - p[1]); }
    lo0 = Math.min(lo0, p[0]); hi0 = Math.max(hi0, p[0]); lo1 = Math.min(lo1, p[1]); hi1 = Math.max(hi1, p[1]);
  }
  const size = Math.hypot(hi0 - lo0, hi1 - lo1), detail = Math.max(opts.detail, size * 1e-4), count = (length: number): number => Math.min(1600, Math.max(48, Math.round(length / (detail / 4))));
  // the points, evenly along the line: all of them lie on it, so what was exact stays exact
  let n = count(total), x = new Float64Array(0), y = x, rawStep = 0, calmed = total;
  for (let round = 0; round < 2; round++) {
    const all = closed ? 3 * n : n;
    x = new Float64Array(all); y = new Float64Array(all); rawStep = total / (closed ? n : n - 1);
    for (let i = 0, k = 0; i < n; i++) {
      const s = Math.min(i * rawStep, total);
      while (k + 1 < m && os[k + 1]! <= s) k++;
      const end = k + 1 < m ? os[k + 1]! : total, q = k + 1 < m ? k + 1 : closed ? 0 : k, t = end > os[k]! ? (s - os[k]!) / (end - os[k]!) : 0;
      x[i] = ox[k]! + t * (ox[q]! - ox[k]!); y[i] = oy[k]! + t * (oy[q]! - oy[k]!);
    }
    if (round) break;
    // noise makes the line of points zigzag, so longer than the outline: its true length is about that of the line through the means of five points in a row
    calmed = 0;
    let px = 0, py = 0;
    for (let i = 0; i <= n; i++) {
      let sx = 0, sy = 0;
      for (let d = -2; d <= 2; d++) { const k = closed ? (i + d + n) % n : Math.max(0, Math.min(n - 1, i + d)); sx += x[k]! / 5; sy += y[k]! / 5; }
      if (i > 0 && (closed || i < n)) calmed += Math.hypot(sx - px, sy - py);
      px = sx; py = sy;
    }
    if (!(calmed > 0)) calmed = total;
    if (count(calmed) === n) break;
    n = count(calmed);
  }
  const all = closed ? 3 * n : n, step = calmed / (closed ? n : n - 1);
  if (closed) for (let i = 0; i < n; i++) { x[n + i] = x[2 * n + i] = x[i]!; y[n + i] = y[2 * n + i] = y[i]!; }
  let cx = 0, cy = 0;
  for (let i = 0; i < n; i++) { cx += x[i]! / n; cy += y[i]! / n; }
  const sums = new Float64Array(9 * (all + 1));
  for (let i = 0; i < all; i++) {
    const u = x[i]! - cx, v = y[i]! - cy, a = 9 * i, b = a + 9;
    sums[b] = sums[a]! + u; sums[b + 1] = sums[a + 1]! + v; sums[b + 2] = sums[a + 2]! + u * u; sums[b + 3] = sums[a + 3]! + u * v; sums[b + 4] = sums[a + 4]! + v * v;
    sums[b + 5] = sums[a + 5]! + u * u * u; sums[b + 6] = sums[a + 6]! + u * u * v; sums[b + 7] = sums[a + 7]! + u * v * v; sums[b + 8] = sums[a + 8]! + v * v * v;
  }
  const w = 2 * Math.floor(Math.max(detail, 5 * step) / (2 * step)) + 1, noise = outlineNoise(pts, closed);
  const quiet = noise / Math.sqrt(Math.max(1, w * Math.min(1, m / n))), floor = size * 1e-7; // (points that came sparser than they are set now do not average down)
  const tol = Math.max(opts.within, 3.5 * quiet, floor);
  return { x, y, n, closed, step, rawStep, size, tol, raw: tol + 3.5 * noise, w, quiet, noise, detail, reach: 3 * detail, angle: (Math.max(0, opts.angle) * Math.PI) / 180, sums, res: new Float64Array(all + 1), sse: 0, miss: 0, top: 0, ox, oy, os, total, sharpAt: [], ex: 0, ey: 0, cx, cy };
}

/** n, the middle (x, y), and the sums of the second and third powers about the middle, of points i to j. */
const MO = new Float64Array(10);
function moments(W: Work, i: number, j: number): void {
  const s = W.sums, a = 9 * i, b = 9 * (j + 1), n = j - i + 1, c = W;
  const sx = s[b]! - s[a]!, sy = s[b + 1]! - s[a + 1]!, sxx = s[b + 2]! - s[a + 2]!, sxy = s[b + 3]! - s[a + 3]!, syy = s[b + 4]! - s[a + 4]!, mx = sx / n, my = sy / n;
  MO[0] = n; MO[1] = mx + c.cx; MO[2] = my + c.cy;
  MO[3] = sxx - n * mx * mx; MO[4] = sxy - n * mx * my; MO[5] = syy - n * my * my;
  MO[6] = s[b + 5]! - s[a + 5]! - 3 * mx * sxx + 2 * n * mx * mx * mx;
  MO[7] = s[b + 6]! - s[a + 6]! - 2 * mx * sxy - my * sxx + 2 * n * mx * mx * my;
  MO[8] = s[b + 7]! - s[a + 7]! - 2 * my * sxy - mx * syy + 2 * n * mx * my * my;
  MO[9] = s[b + 8]! - s[a + 8]! - 3 * my * syy + 2 * n * my * my * my;
}

/** Whether points i to j lie on the line (kind 0: through (a, b) along (c, d)) or the circle (kind 1: about (a, b), radius c) as a side must: no point further off than `raw`, and the mean miss over
 * any `w` points in a row under `tol`. Leaves the sum of squares in `W.sse` and the largest such mean in `W.top`. With `hard` off it only measures. */
function dev(W: Work, i: number, j: number, kind: number, a: number, b: number, c: number, d: number, hard = true): boolean {
  const { x, y, res, w } = W, raw = W.raw, lim = W.tol * w;
  let sse = 0, run = 0, cnt = 0, top = 0;
  for (let k = i; k <= j; k++) {
    const ex = x[k]! - a, ey = y[k]! - b, e = kind ? Math.sqrt(ex * ex + ey * ey) - c : ex * d - ey * c, ae = e < 0 ? -e : e;
    if (hard && ae > raw) { W.miss = ae; return false; }
    sse += e * e; res[cnt] = e; run += e; cnt++;
    if (cnt > w) run -= res[cnt - 1 - w]!;
    if (cnt >= w) { const ar = run < 0 ? -run : run; if (ar > top) top = ar; if (hard && ar > lim) { W.miss = (raw * ar) / lim; return false; } }
  }
  if (cnt < w) top = (Math.abs(run) * w) / (cnt || 1);
  W.sse = sse; W.top = top / w;
  return true;
}

/** The best line through points i to j, left in FIT (a point, a direction); the sum of squares, or -1 when it does not fit as a side must. */
const FIT = new Float64Array(4);
function lineTry(W: Work, i: number, j: number): number {
  moments(W, i, j);
  const th = 0.5 * Math.atan2(2 * MO[4]!, MO[3]! - MO[5]!), c = Math.cos(th), s = Math.sin(th);
  FIT[0] = MO[1]!; FIT[1] = MO[2]!; FIT[2] = c; FIT[3] = s;
  if (j - i < 2) { W.sse = 0; W.top = 0; return 0; }
  if (MO[3]! * s * s - 2 * MO[4]! * s * c + MO[5]! * c * c > MO[0]! * W.raw * W.raw) { W.miss = 4 * W.raw; return -1; }
  return dev(W, i, j, 0, FIT[0]!, FIT[1]!, c, s) ? W.sse : -1;
}
/** One step of the true least squares circle through points i to j, from the one in FIT. */
function polish(W: Work, i: number, j: number): void {
  const { x, y } = W;
  let aa = 0, ab = 0, ac = 0, bb = 0, bc = 0, cc = 0, ea = 0, eb = 0, ec = 0;
  for (let k = i; k <= j; k++) {
    const ex = x[k]! - FIT[0]!, ey = y[k]! - FIT[1]!, l = Math.sqrt(ex * ex + ey * ey) || 1e-300, ja = -ex / l, jb = -ey / l, e = l - FIT[2]!;
    aa += ja * ja; ab += ja * jb; ac -= ja; bb += jb * jb; bc -= jb; cc += 1; ea += ja * e; eb += jb * e; ec -= e;
  }
  const det = aa * (bb * cc - bc * bc) - ab * (ab * cc - bc * ac) + ac * (ab * bc - bb * ac);
  if (!(Math.abs(det) > 1e-14 * cc * cc * cc)) return;
  FIT[0]! -= (ea * (bb * cc - bc * bc) - ab * (eb * cc - bc * ec) + ac * (eb * bc - bb * ec)) / det;
  FIT[1]! -= (aa * (eb * cc - ec * bc) - ea * (ab * cc - bc * ac) + ac * (ab * ec - eb * ac)) / det;
  FIT[2]! -= (aa * (bb * ec - bc * eb) - ab * (ab * ec - eb * ac) + ea * (ab * bc - bb * ac)) / det;
}
/** The same for a circle (centre, radius): a quick fit from the running sums, made true by a step or two when it nearly fits. It must not go all the way round. */
function arcTry(W: Work, i: number, j: number): number {
  moments(W, i, j);
  const uu = MO[3]!, uv = MO[4]!, vv = MO[5]!, det = uu * vv - uv * uv;
  if (!(det > 1e-12 * (uu + vv) * (uu + vv))) return -1;
  const bx = 0.5 * (MO[6]! + MO[8]!), by = 0.5 * (MO[9]! + MO[7]!), uc = (bx * vv - by * uv) / det, vc = (by * uu - bx * uv) / det, r = Math.sqrt(uc * uc + vc * vc + (uu + vv) / MO[0]!);
  if (!(r < 1e3 * W.size)) return -1;
  FIT[0] = MO[1]! + uc; FIT[1] = MO[2]! + vc; FIT[2] = r;
  if (!dev(W, i, j, 1, FIT[0]!, FIT[1]!, r, 0)) {
    if (W.miss > 3 * W.raw) return -1;
    polish(W, i, j); polish(W, i, j);
    if (!(FIT[2]! > 0) || !dev(W, i, j, 1, FIT[0]!, FIT[1]!, FIT[2]!, 0)) return -1;
  }
  const sse = W.sse;
  if ((j - i) * W.step > Math.PI * FIT[2]! && Math.abs(sweepOf(W, i, j, FIT[0]!, FIT[1]!)) > TAU - 0.35) return -1;
  return sse;
}
/** The angle points i to j turn about (cx, cy), plus counterclockwise. */
function sweepOf(W: Work, i: number, j: number, cx: number, cy: number): number {
  const { x, y } = W;
  let s = 0, px = x[i]! - cx, py = y[i]! - cy;
  for (let k = i + 1; k <= j; k++) { const qx = x[k]! - cx, qy = y[k]! - cy; s += Math.atan2(px * qy - py * qx, px * qx + py * qy); px = qx; py = qy; }
  return s;
}

const LINE = 1, ARC = 1.3;
/** Where the sides change between points `from` and `to`, and the kind of each side (0 line, 1 arc): of all the ways to cut the line up, the one with the fewest sides that all fit, and among those
 * the closest (every way is weighed, not the first that comes: the best way up to each point is built on the best ways up to the points before it). */
function choose(W: Work, cand: number[]): { at: number[]; kind: number[] } {
  const M = cand.length - 1, pos = (a: number): number => cand[a]!;
  // a side more must be worth it: it must take away a miss of half `tol` over `w` points, and more than noise alone hands to the best placed of all the cuts that could be made
  const best = new Float64Array(M + 1).fill(Infinity), back = new Int32Array(M + 1), kind = new Uint8Array(M + 1), scale = 1 / Math.max((W.w * W.tol * W.tol) / 4, 3 * Math.log(W.n) * W.noise * W.noise);
  best[0] = 0;
  for (let a = 0; a < M; a++) {
    const i = pos(a), base = best[a]!;
    let deadL = 0, deadA = 0;
    for (let b = a + 1; b <= M; b++) {
      const j = pos(b);
      let cost = Infinity, k = 0;
      // (the two points a side starts and ends at are the corners' own: a corner falls between two points, and the one nearest it lies on neither side for sure)
      if (deadL < 4) { const sse = j - i < 4 ? 0 : lineTry(W, i + 1, j - 1); if (sse >= 0) { cost = LINE + sse * scale; deadL = 0; } else deadL++; }
      if (j - i >= 6 && deadA < 4) { const sse = arcTry(W, i + 1, j - 1); if (sse >= 0) { deadA = 0; const c = ARC + sse * scale; if (c < cost) { cost = c; k = 1; } } else deadA++; }
      if (cost === Infinity && b === a + 1) cost = LINE + 4; // (there is always a way on)
      if (base + cost < best[b]!) { best[b] = base + cost; back[b] = a; kind[b] = k; }
      if (deadL >= 4 && deadA >= 4) break; // (a side that has stopped fitting does not start to again when made longer)
    }
  }
  const at: number[] = [cand[M]!], kinds: number[] = [];
  for (let b = M; b > 0; b = back[b]!) { at.push(pos(back[b]!)); kinds.push(kind[b]!); }
  return { at: at.reverse(), kind: kinds.reverse() };
}

/** The points i to j one after another (x y x y): those that came when there are a few but enough of them (an arc through the corners of a coarse many-sided circle is the true one), else those set evenly. */
function gather(W: Work, i: number, j: number, own: boolean): number[] {
  const out: number[] = [];
  if (own) {
    const s0 = W.closed ? (((i % W.n) + W.n) % W.n) * W.rawStep : i * W.rawStep, span = (j - i) * W.rawStep;
    for (let k = 0; k < W.os.length; k++) { let s = W.os[k]! - s0; if (W.closed && s < 0) s += W.total; if (s >= 0 && s <= span) out.push(W.ox[k]!, W.oy[k]!); }
    if (out.length >= 16 && out.length <= 2 * (j - i + 1)) return out;
    out.length = 0;
  }
  for (let k = i; k <= j; k++) out.push(W.x[k]!, W.y[k]!);
  return out;
}

/** The side fitted again to its own points, `t0` and `t1` of them left out at its ends (those a rounded corner spoils). */
function refit(W: Work, p: Part, t0: number, t1: number): void {
  if (p.kind === 2) return;
  let i = p.i0 + t0, j = p.i1 - t1;
  const need = p.kind === 1 ? 5 : 2;
  while (j - i + 1 < need && (i > p.i0 || j < p.i1)) { if (i > p.i0) i--; if (j < p.i1) j++; }
  p.t0 = i - p.i0; p.t1 = p.i1 - j;
  if (p.kind === 1) {
    const f = j - i >= 2 ? fitCircle2(gather(W, i, j, true)) : null;
    if (f && f.r < 1e3 * W.size) { p.a = f.c[0]; p.b = f.c[1]; p.c = f.r; p.d = sweepOf(W, p.i0, p.i1, p.a, p.b) >= 0 ? 1 : -1; return; }
    p.kind = 0; // (too few points, or as good as straight)
  }
  moments(W, i, j);
  const th = 0.5 * Math.atan2(2 * MO[4]!, MO[3]! - MO[5]!), c = Math.cos(th), s = Math.sin(th), along = (W.x[p.i1]! - W.x[p.i0]!) * c + (W.y[p.i1]! - W.y[p.i0]!) * s >= 0 ? 1 : -1;
  p.a = MO[1]!; p.b = MO[2]!; p.c = c * along; p.d = s * along;
}

function tangentAt(p: Part, x: number, y: number): V2 {
  if (p.kind !== 1) return [p.c, p.d];
  const ex = x - p.a, ey = y - p.b, l = Math.hypot(ex, ey) || 1;
  return [(-ey / l) * p.d, (ex / l) * p.d];
}
function footOn(p: Part, x: number, y: number): V2 {
  if (p.kind === 0) { const t = (x - p.a) * p.c + (y - p.b) * p.d; return [p.a + t * p.c, p.b + t * p.d]; }
  if (p.kind === 2) return [x, y];
  const ex = x - p.a, ey = y - p.b, l = Math.hypot(ex, ey);
  return l > 0 ? [p.a + (ex / l) * p.c, p.b + (ey / l) * p.c] : [p.a + p.c, p.b];
}
/** Where two sides (lines or circles, run on as far as needed) cross, the crossing nearest (nx, ny); where they just miss each other by less than `slack`, the point between them there; else null. */
function crossing(A: Part, B: Part, nx: number, ny: number, slack: number): V2 | null {
  if (A.kind === 0 && B.kind === 0) {
    const den = A.c * B.d - A.d * B.c;
    if (Math.abs(den) < 0.02) return null; // (as good as parallel: the crossing is anywhere)
    const t = ((B.a - A.a) * B.d - (B.b - A.b) * B.c) / den;
    return [A.a + t * A.c, A.b + t * A.d];
  }
  const near = (p: V2, q: V2): V2 => ((p[0] - nx) ** 2 + (p[1] - ny) ** 2 <= (q[0] - nx) ** 2 + (q[1] - ny) ** 2 ? p : q);
  if (A.kind === 0 || B.kind === 0) {
    const L = A.kind === 0 ? A : B, C = A.kind === 0 ? B : A, f = footOn(L, C.a, C.b), h = Math.hypot(f[0] - C.a, f[1] - C.b);
    if (h > C.c + slack) return null;
    if (h >= C.c) { const k = (C.c + h) / (2 * h); return [C.a + (f[0] - C.a) * k, C.b + (f[1] - C.b) * k]; }
    const s = Math.sqrt(C.c * C.c - h * h);
    return near([f[0] + s * L.c, f[1] + s * L.d], [f[0] - s * L.c, f[1] - s * L.d]);
  }
  const dx = B.a - A.a, dy = B.b - A.b, D = Math.hypot(dx, dy);
  if (!(D > 1e-12)) return null;
  const ux = dx / D, uy = dy / D;
  if (D > A.c + B.c + slack || D < Math.abs(A.c - B.c) - slack) return null;
  if (D >= A.c + B.c) { const k = A.c + (D - A.c - B.c) / 2; return [A.a + ux * k, A.b + uy * k]; }
  if (D <= Math.abs(A.c - B.c)) { const k = (A.c + B.c + D) / 2; return A.c > B.c ? [A.a + ux * k, A.b + uy * k] : [B.a - ux * k, B.b - uy * k]; }
  const a = (D * D + A.c * A.c - B.c * B.c) / (2 * D), hh = Math.sqrt(Math.max(0, A.c * A.c - a * a));
  return near([A.a + a * ux - hh * uy, A.b + a * uy + hh * ux], [A.a + a * ux + hh * uy, A.b + a * uy - hh * ux]);
}
/** Whether two sides (not both lines) pass each other within `slack` without really crossing: a line that just touches a circle, two circles that just touch. */
function grazing(A: Part, B: Part, slack: number): boolean {
  if (A.kind === 0 && B.kind === 0) return false;
  if (A.kind === 0 || B.kind === 0) { const L = A.kind === 0 ? A : B, C = A.kind === 0 ? B : A, f = footOn(L, C.a, C.b); return Math.abs(Math.hypot(f[0] - C.a, f[1] - C.b) - C.c) <= slack; }
  const D = Math.hypot(B.a - A.a, B.b - A.b);
  return Math.min(Math.abs(D - A.c - B.c), Math.abs(D - Math.abs(A.c - B.c))) <= slack;
}
/** The one point two sides that meet smoothly share. */
function touch(A: Part, B: Part): V2 | null {
  if (A.kind === 0 && B.kind === 0) return null;
  if (A.kind === 0) return footOn(A, B.a, B.b);
  if (B.kind === 0) return footOn(B, A.a, A.b);
  const dx = B.a - A.a, dy = B.b - A.b, D = Math.hypot(dx, dy);
  if (!(D > 1e-12)) return null;
  const inside = D < Math.max(A.c, B.c), k = inside && B.c > A.c ? -A.c : A.c; // (one inside the other: they touch on the far side of the smaller one's centre)
  return [A.a + (dx / D) * k, A.b + (dy / D) * k];
}
/** The mean of the points about point i: the line of points with most of its noise gone. */
function calm(W: Work, i: number): V2 {
  const h = (W.w - 1) >> 1, lo = W.closed ? i - h : Math.max(0, i - h), hi = W.closed ? i + h : Math.min(W.n - 1, i + h);
  if (!W.closed && (i <= 0 || i >= W.n - 1)) return [W.x[i]!, W.y[i]!];
  let sx = 0, sy = 0;
  for (let k = lo; k <= hi; k++) { sx += W.x[k]!; sy += W.y[k]!; }
  return [sx / (hi - lo + 1), sy / (hi - lo + 1)];
}

/** The corner point of every join: where the two sides cross (or touch, when they were made to meet smoothly), and the turn there. With `move`, the points each side owns are dealt again at the corner. */
function join(W: Work, parts: Part[], move: boolean): void {
  const S = parts.length, { x, y, n, closed } = W, far = 1.6 * W.reach + 2 * W.tol, span = Math.ceil(far / W.step);
  for (let k = 0; k < S; k++) {
    const B = parts[k]!;
    if (k === 0 && !closed) { const f = footOn(B, x[B.i0]!, y[B.i0]!); B.vx = f[0]; B.vy = f[1]; B.turn = 0; continue; }
    const A = parts[(k + S - 1) % S]!, nx = x[B.i0]!, ny = y[B.i0]!;
    let v: V2 | null;
    if (A.kind === 2 || B.kind === 2) { const c = calm(W, B.i0); v = A.kind === 2 ? footOn(B, c[0], c[1]) : footOn(A, c[0], c[1]); B.tan = false; }
    else {
      v = B.tan ? touch(A, B) : crossing(A, B, nx, ny, 2 * W.tol);
      if (v && Math.hypot(v[0] - nx, v[1] - ny) > far) v = null;
      if (!v) { const f = footOn(A, nx, ny), g = footOn(B, nx, ny); v = [(f[0] + g[0]) / 2, (f[1] + g[1]) / 2]; }
    }
    B.vx = v[0]; B.vy = v[1];
    const ta = tangentAt(A, v[0], v[1]), tb = tangentAt(B, v[0], v[1]);
    B.turn = A.kind === 2 || B.kind === 2 ? 0 : Math.acos(Math.max(-1, Math.min(1, ta[0] * tb[0] + ta[1] * tb[1])));
    if (move && A.kind !== 2 && B.kind !== 2) {
      const ref = (A.kind === 1 || B.kind === 1) && B.turn < 0.6 && grazing(A, B, 2 * W.tol) ? touch(A, B) ?? v : v; // (where two sides meet nearly smoothly their crossing is anywhere: where they come closest is what holds)
      const most = Math.ceil(0.5 * Math.min(A.i1 - A.i0, B.i1 - B.i0));
      const off = k === 0 ? n : 0, lo = Math.max(A.i0 - off + Math.max(2, Math.ceil(0.4 * (A.i1 - A.i0))), B.i0 - Math.min(span, most)), hi = Math.min(B.i1 - Math.max(2, Math.ceil(0.4 * (B.i1 - B.i0))), B.i0 + Math.min(span, most)); // (a side keeps a good part of its points)
      let at = -1, d = Infinity;
      for (let i = lo; i <= hi; i++) { const q = (x[i]! - ref[0]) ** 2 + (y[i]! - ref[1]) ** 2; if (q < d) { d = q; at = i; } }
      if (at >= 0) { B.i0 = at; A.i1 = at + off; }
    }
  }
  if (!closed) { const last = parts[S - 1]!, f = footOn(last, x[last.i1]!, y[last.i1]!); W.ex = f[0]; W.ey = f[1]; }
  else if (parts[0]!.i0 < n / 2) for (const p of parts) { p.i0 += n; p.i1 += n; }
  else if (parts[0]!.i0 >= 1.5 * n) for (const p of parts) { p.i0 -= n; p.i1 -= n; }
}

/** Every side fitted again, the points near a corner left out: a scanner rounds corners, and the rounded points would tilt the sides. */
function refitAll(W: Work, parts: Part[]): void {
  const S = parts.length;
  for (let k = 0; k < S; k++) {
    const p = parts[k]!, next = W.closed || k + 1 < S ? parts[(k + 1) % S]! : null, cnt = p.i1 - p.i0 + 1;
    const cut = (turn: number, sharp: boolean): number => (turn <= 0.05 ? 0 : turn <= 0.6 && !sharp ? Math.min(Math.round((1.5 * W.detail * Math.tan(turn / 2)) / W.step) + 1, Math.floor(0.3 * cnt)) : Math.min(Math.round((sharp ? W.reach : Math.min(W.reach, (1.2 * W.tol) / Math.tan(turn / 4))) / W.step), Math.floor(0.3 * cnt))); // (a rounding that hid under `tol` at this turn reaches this far)
    refit(W, p, !W.closed && k === 0 ? 0 : cut(p.turn, p.sharp), next && (W.closed || k + 1 < S) ? cut(next.turn, next.sharp) : 0);
  }
}

/** The first side of a closed outline put last. */
function rot(W: Work, parts: Part[]): void {
  const p = parts.shift()!;
  p.i0 += W.n; p.i1 += W.n; parts.push(p);
  if (parts[0]!.i0 >= 1.5 * W.n) for (const q of parts) { q.i0 -= W.n; q.i1 -= W.n; }
}
/** `what(a, m)` tried on every side a with the m sides after it and the one after those; true when it changed anything. */
function sweepParts(W: Work, parts: Part[], least: number, most: number, what: (a: number, m: number) => boolean): boolean {
  let changed = false;
  for (let m = least; m <= most; m++) {
    if (W.closed) { for (let quiet = 0; quiet < parts.length && parts.length >= m + 2; ) { if (what(0, m)) { changed = true; quiet = 0; } else { rot(W, parts); quiet++; } } }
    else for (let a = 0; a + m + 1 < parts.length; ) { if (what(a, m)) changed = true; else a++; }
  }
  return changed;
}
const left = (W: Work, parts: Part[], gone: number, arc: boolean): boolean => { const s = parts.length - gone; return W.closed ? s >= 3 || (s === 2 && arc) : s >= 1; };

/** A rounded corner made sharp again: one to three short sides between two sides whose run-on lines cross close by are taken out, when the rounding they stand for reaches no further than `reach`
 * from the crossing and its radius is no more than about two `detail` (both told from how deep the corner is cut and the turn there: depth / tan(turn / 4) is how far along the sides a round of
 * that depth starts, depth / (1 / cos(turn / 2) - 1) its radius). */
function sharpen(W: Work, parts: Part[]): boolean {
  return sweepParts(W, parts, 1, 3, (a, m) => {
    const A = parts[a]!, B = parts[a + m + 1]!, r0 = parts[a + 1]!.i0, r1 = parts[a + m]!.i1;
    if (A.kind === 2 || B.kind === 2 || (r1 - r0) * W.step > 4 * W.reach) return false;
    for (let k = a + 1; k <= a + m; k++) if (parts[k]!.kind === 2) return false;
    if (!left(W, parts, m, A.kind === 1 || B.kind === 1 || parts.length - m > 2)) return false;
    const mid = (r0 + r1) >> 1, X = crossing(A, B, W.x[mid]!, W.y[mid]!, 0);
    if (!X || Math.hypot(X[0] - W.x[r0]!, X[1] - W.y[r0]!) > 2.5 * W.reach || Math.hypot(X[0] - W.x[r1]!, X[1] - W.y[r1]!) > 2.5 * W.reach) return false;
    const ta = tangentAt(A, X[0], X[1]), tb = tangentAt(B, X[0], X[1]), turn = Math.acos(Math.max(-1, Math.min(1, ta[0] * tb[0] + ta[1] * tb[1])));
    if (turn < 0.26 || turn > 3.0) return false;
    const pad = Math.ceil(W.reach / W.step);
    let depth = Infinity, at = mid;
    for (let i = Math.max(A.i0, r0 - pad); i <= Math.min(B.i1, r1 + pad); i++) { const c = calm(W, i), d = Math.hypot(c[0] - X[0], c[1] - X[1]); if (d < depth) { depth = d; at = i; } } // (from the calmed points: the nearest of noisy ones is too near)
    if (depth / Math.tan(turn / 4) > 1.1 * W.reach + W.tol || depth / (1 / Math.cos(turn / 2) - 1) > 2.2 * W.detail) return false; // (and a round of more than about two `detail` is meant: a fillet)
    for (let i = r0; i <= r1; i++) { // (what is taken out must lie along the two sides run on, or in the rounding at their crossing)
      const qx = W.x[i]!, qy = W.y[i]!;
      if ((qx - X[0]) ** 2 + (qy - X[1]) ** 2 <= (1.3 * W.reach) ** 2) continue;
      const f = footOn(A, qx, qy), g = footOn(B, qx, qy);
      if (Math.min(Math.hypot(f[0] - qx, f[1] - qy), Math.hypot(g[0] - qx, g[1] - qy)) > W.raw) return false;
    }
    if (m === 1 && parts[a + 1]!.kind === 0) { // a flat where a round of that size would show: a chamfer or a land that is meant, not a rounding
      const q = parts[a + 1]!, c = Math.hypot(W.x[r1]! - W.x[r0]!, W.y[r1]! - W.y[r0]!), rr = depth / (1 / Math.cos(turn / 2) - 1), sag = c < 2 * rr ? rr - Math.sqrt(rr * rr - (c * c) / 4) : rr;
      const in0 = r1 - r0 >= 7 ? 2 : 1; // (the points right at its ends may be the corners' own)
      dev(W, r0 + in0, r1 - in0, 0, q.a, q.b, q.c, q.d, false);
      if (c >= 1.5 * W.detail && r1 - r0 > 3 && 0.3 * sag > 3 * W.noise + 0.1 * W.tol && Math.sqrt(W.sse / (r1 - r0 + 1 - 2 * in0)) < 0.1 * sag) return false;
    }
    at = Math.max(A.i0 + 1, Math.min(B.i1 - 1, at));
    parts.splice(a + 1, m);
    A.i1 = B.i0 = at; B.sharp = true; B.tan = false; B.turn = turn; B.vx = X[0]; B.vy = X[1];
    return true;
  });
}

/** Two sides that are one: next to each other, or with a lump smaller than `detail` between them, when one line (or one arc) fits the points of both. */
function merge(W: Work, parts: Part[]): boolean {
  return sweepParts(W, parts, 0, 3, (a, m) => {
    const A = parts[a]!, B = parts[a + m + 1]!;
    if (A.kind === 2 || A.kind !== B.kind || !left(W, parts, m + 1, A.kind === 1)) return false;
    if (m > 0) { if ((B.i0 - A.i1) * W.step > 3 * W.detail) return false; for (let k = a + 1; k <= a + m; k++) if (parts[k]!.kind === 2) return false; }
    const pts = gather(W, A.i0 + A.t0, A.i1 - A.t1, false).concat(gather(W, B.i0 + B.t0, B.i1 - B.t1, false));
    let k1: number, a1: number, b1: number, c1: number, d1: number;
    if (A.kind === 0) {
      if (A.c * B.c + A.d * B.d < 0.9) return false;
      const f = fitLine2(pts);
      if (!f) return false;
      const along = f.d[0] * A.c + f.d[1] * A.d >= 0 ? 1 : -1;
      k1 = 0; a1 = f.o[0]; b1 = f.o[1]; c1 = f.d[0] * along; d1 = f.d[1] * along;
    } else {
      if (A.d !== B.d) return false;
      const f = fitCircle2(pts);
      if (!f || (B.i1 - A.i0) * W.step > 0.9 * TAU * f.r) return false;
      k1 = 1; a1 = f.c[0]; b1 = f.c[1]; c1 = f.r; d1 = A.d;
    }
    if (!dev(W, A.i0 + A.t0, A.i1 - A.t1, k1, a1, b1, c1, d1) || !dev(W, B.i0 + B.t0, B.i1 - B.t1, k1, a1, b1, c1, d1)) return false;
    for (let i = A.i1; i <= B.i0; i++) { const ex = W.x[i]! - a1, ey = W.y[i]! - b1; if (Math.abs(k1 ? Math.hypot(ex, ey) - c1 : ex * d1 - ey * c1) > (m ? W.detail + W.raw : W.raw)) return false; }
    A.i1 = B.i1; A.a = a1; A.b = b1; A.c = c1; A.d = d1; A.t1 = B.t1;
    parts.splice(a + 1, m + 1);
    return true;
  });
}

/** Free curves: sides in a row that run smoothly into each other, each an arc, a short line or one that only just fits, become one curve when there are five or more of them (a bend that keeps
 * changing) or when half of them only just fit (a line or an arc stretched as far as it would go over something that is neither). */
function curves(W: Work, parts: Part[]): void {
  // (only just fitting: its points miss it by more than the noise alone makes them; the mean square of the misses is the noise's plus that of what the side gets wrong)
  const strained = (p: Part): boolean => { const i = p.i0 + p.t0, j = p.i1 - p.t1; dev(W, i, j, p.kind, p.a, p.b, p.c, p.d, false); return W.sse / (j - i + 1) - W.noise * W.noise > Math.max((0.35 * W.tol) ** 2, 0.6 * W.noise * W.noise); };
  const kindOf = parts.map((p) => (p.kind === 2 ? 0 : strained(p) ? 2 : p.kind === 1 || (p.i1 - p.i0) * W.step < 3 * W.detail ? 1 : 0)), smooth = parts.map((p) => p.turn < 0.3 && !p.sharp);
  const free = (count: number, hard: number): boolean => count >= 5 || (count >= 2 && 2 * hard >= count);
  let S = parts.length;
  if (W.closed) {
    let lead = 0;
    while (lead < S && kindOf[0]! > 0 && smooth[0]!) { rot(W, parts); kindOf.push(kindOf.shift()!); smooth.push(smooth.shift()!); lead++; } // (start at a side no curve runs into from behind)
    if (lead === S) { // (all of it: one closed curve)
      if (free(S, kindOf.filter((k) => k === 2).length)) { const p = parts[0]!; parts.length = 0; parts.push({ ...p, kind: 2, i1: p.i0 + W.n, sharp: false, tan: false, turn: 0 }); }
      return;
    }
  }
  for (let a = 0; a < S; ) {
    let b = a;
    if (kindOf[a]! > 0) while (b + 1 < S && kindOf[b + 1]! > 0 && smooth[b + 1]!) b++;
    let hard = 0;
    for (let k = a; k <= b; k++) if (kindOf[k] === 2) hard++;
    const count = b - a + 1;
    if (free(count, hard)) {
      const p = parts[a]!;
      p.kind = 2; p.i1 = parts[b]!.i1; p.tan = false;
      parts.splice(a + 1, b - a); kindOf.splice(a + 1, b - a); smooth.splice(a + 1, b - a); kindOf[a] = 0;
      if (a + 1 < parts.length) parts[a + 1]!.tan = false;
      S = parts.length;
    }
    a = Math.min(b, a) + 1;
  }
}

/** Joins made exactly smooth. A line and an arc, or two arcs, that meet nearly smoothly (within the angle asked, and what the noise leaves unsure) are made to: the arc is fitted again to its points
 * with that as a rule. Lines stay; of two arcs the shorter gives way. Two lines an arc joins that are nearly parallel (a slot) are made parallel first. A join that cannot be had without leaving the
 * points stays a corner. */
function tangents(W: Work, parts: Part[]): void {
  const S = parts.length, closed = W.closed, before = (k: number): number => (closed ? (k + S - 1) % S : k - 1), after = (k: number): number => (closed ? (k + 1) % S : k + 1 < S ? k + 1 : -1);
  // how far off the heading of a side's end may be for the noise: a line's by what its ends may be off, an arc's far more, as its bend is poorly told from few points
  const unsure = (p: Part): number => { const cnt = p.i1 - p.i0 + 1, l = Math.max(W.step, (cnt - 1) * W.step), q = W.quiet * Math.sqrt(W.w / cnt); return p.kind === 1 ? (27 * q) / l : (7 * q) / l; };
  for (let k = 0; k < S; k++) {
    const B = parts[k]!, ka = before(k), A = ka >= 0 ? parts[ka]! : null;
    B.tan = !!A && A !== B && !B.sharp && A.kind !== 2 && B.kind !== 2 && (A.kind === 1 || B.kind === 1) && B.turn < W.angle + Math.min(0.26, unsure(A) + unsure(B));
  }
  const fits = (p: Part): boolean => { const i = Math.min(p.i0 + Math.max(1, p.t0), p.i1 - 1), j = Math.max(p.i1 - Math.max(1, p.t1), i); return dev(W, i, j, p.kind, p.a, p.b, p.c, p.d); };
  const done = new Set<number>();
  // a short line across a corner, where a round that touches both its neighbours fits the points as well: a fillet that was taken for a chamfer
  for (let k = 0; k < S; k++) {
    const p = parts[k]!, ka = before(k), kb = after(k);
    if (p.kind !== 0 || ka < 0 || kb < 0 || ka === kb) continue;
    const A = parts[ka]!, B = parts[kb]!;
    if (A.kind === 2 || B.kind === 2 || p.sharp || B.sharp || p.turn < 0.09 || p.turn > 1.2 || B.turn < 0.09 || B.turn > 1.2) continue;
    const tA = tangentAt(A, p.vx, p.vy), tB = tangentAt(B, B.vx, B.vy), s1 = tA[0] * p.d - tA[1] * p.c, s2 = p.c * tB[1] - p.d * tB[0], chord = Math.hypot(B.vx - p.vx, B.vy - p.vy);
    if (s1 > 0 !== s2 > 0 || !(chord > 0)) continue; // (it must turn the same way at both ends)
    const sense = s1 > 0 ? 1 : -1, phi = p.turn + B.turn, r0 = chord / (2 * Math.sin(phi / 2)), back = sense * r0 * Math.cos(phi / 2);
    const trial: Part = { ...p, kind: 1, a: (p.vx + B.vx) / 2 - p.d * back, b: (p.vy + B.vy) / 2 + p.c * back, c: r0, d: sense };
    dev(W, p.i0, p.i1, 0, p.a, p.b, p.c, p.d, false);
    const asLine = W.sse;
    if (!touching(W, trial, [A, B])) continue;
    dev(W, p.i0, p.i1, 1, trial.a, trial.b, trial.c, 0, false);
    const ta = touch(A, trial), tb = touch(trial, B);
    if (!(W.sse < asLine) || p.i1 - p.i0 >= Math.min(A.i1 - A.i0, B.i1 - B.i0) || !ta || !tb || (tb[0] - ta[0]) * p.c + (tb[1] - ta[1]) * p.d <= 0 || Math.hypot(ta[0] - p.vx, ta[1] - p.vy) > W.reach + chord || Math.hypot(tb[0] - B.vx, tb[1] - B.vy) > W.reach + chord) continue;
    p.kind = 1; p.a = trial.a; p.b = trial.b; p.c = trial.c; p.d = sense; p.tan = true; B.tan = true; done.add(k);
  }
  // slots: the two lines made parallel
  for (let k = 0; k < S; k++) {
    const p = parts[k]!, ka = before(k), kb = after(k);
    if (p.kind !== 1 || ka < 0 || kb < 0 || ka === kb || !p.tan || !parts[kb]!.tan) continue;
    const A = parts[ka]!, B = parts[kb]!;
    if (A.kind !== 0 || B.kind !== 0 || A.c * B.c + A.d * B.d > 0) continue;
    const sin = Math.abs(A.c * B.d - A.d * B.c);
    if (sin > Math.sin(W.angle + Math.min(0.26, unsure(A) + unsure(B))) || sin === 0) continue;
    const ux = A.c - B.c, uy = A.d - B.d, l = Math.hypot(ux, uy), old = [A.c, A.d, B.c, B.d];
    A.c = ux / l; A.d = uy / l; B.c = -A.c; B.d = -A.d; // (each turns about the middle of its own points, where it loses least)
    if (!fits(A) || !fits(B)) { A.c = old[0]!; A.d = old[1]!; B.c = old[2]!; B.d = old[3]!; }
  }
  // the arcs, the longest first: each is made to touch the lines beside it and the arcs already done
  const order = parts.map((_, k) => k).filter((k) => parts[k]!.kind === 1).sort((p, q) => parts[q]!.i1 - parts[q]!.i0 - (parts[p]!.i1 - parts[p]!.i0) || p - q);
  for (const k of order) {
    if (done.has(k)) continue;
    const p = parts[k]!, ka = before(k), kb = after(k), cons: Part[] = [], joins: Part[] = [];
    if (p.tan && ka >= 0 && (parts[ka]!.kind === 0 || done.has(ka))) { cons.push(parts[ka]!); joins.push(p); }
    if (kb >= 0 && kb !== ka && parts[kb]!.tan && (parts[kb]!.kind === 0 || done.has(kb))) { cons.push(parts[kb]!); joins.push(parts[kb]!); }
    done.add(k);
    if (!cons.length) continue;
    const old = [p.a, p.b, p.c];
    if (!touching(W, p, cons) || !fits(p)) { p.a = old[0]!; p.b = old[1]!; p.c = old[2]!; for (const j of joins) j.tan = false; }
  }
}
/** The arc fitted again to its points so that it touches one or two sides beside it exactly. With two, only its radius is free: its centre is then where the two rules put it. */
function touching(W: Work, p: Part, cons: Part[]): boolean {
  const pts = gather(W, Math.min(p.i0 + Math.max(1, p.t0), p.i1 - 1), Math.max(p.i1 - Math.max(1, p.t1), p.i0 + 1), true), np = pts.length / 2, c0x = p.a, c0y = p.b, r0 = p.c;
  // each rule: a line (the centre lies the radius to one side of it) or a circle (the centre lies its radius more or less from that one's centre)
  const rules = cons.map((q) => {
    if (q.kind === 0) return { q, side: (c0x - q.a) * -q.d + (c0y - q.b) * q.c >= 0 ? 1 : -1, mode: 0 };
    const D = Math.hypot(c0x - q.a, c0y - q.b);
    return { q, side: 0, mode: Math.abs(D - (q.c + r0)) < Math.abs(D - Math.abs(q.c - r0)) ? 1 : q.c > r0 ? 2 : 3 }; // (1 outside each other, 2 inside the other, 3 the other inside)
  });
  const gap = (mode: number, R: number, r: number): number => (mode === 1 ? R + r : mode === 2 ? R - r : r - R);
  const cost = (cx: number, cy: number, r: number): Float64Array => { const e = new Float64Array(np); for (let i = 0; i < np; i++) e[i] = Math.hypot(pts[2 * i]! - cx, pts[2 * i + 1]! - cy) - r; return e; };
  const bad = new Float64Array(np).fill(1e3 * W.size);
  let centre: (k: number[]) => V2 | null, start: number[];
  if (rules.length === 1) {
    const u = rules[0]!, q = u.q;
    if (u.mode === 0) { centre = (k) => [q.a + k[1]! * q.c - u.side * k[0]! * q.d, q.b + k[1]! * q.d + u.side * k[0]! * q.c]; start = [r0, (c0x - q.a) * q.c + (c0y - q.b) * q.d]; }
    else { centre = (k) => { const g = gap(u.mode, q.c, k[0]!); return g > 0 ? [q.a + g * Math.cos(k[1]!), q.b + g * Math.sin(k[1]!)] : null; }; start = [r0, Math.atan2(c0y - q.b, c0x - q.a)]; }
  } else {
    const u = rules[0]!, v = rules[1]!, A = u.q, B = v.q;
    if (u.mode === 0 && v.mode === 0) {
      const den = A.c * B.d - A.d * B.c; // (the two lines' left sides are (-d, c))
      if (Math.abs(den) < 1e-9) { // (parallel: the radius is half the way between them, the centre slides along the middle)
        const mx = (A.a + B.a) / 2, my = (A.b + B.b) / 2, r = Math.abs((B.a - A.a) * -A.d + (B.b - A.b) * A.c) / 2;
        const k = settle((t) => cost(mx + t[0]! * A.c, my + t[0]! * A.d, r), [(c0x - mx) * A.c + (c0y - my) * A.d]).k;
        p.a = mx + k[0]! * A.c; p.b = my + k[0]! * A.d; p.c = r;
        return r > 0 && Number.isFinite(p.a + p.b);
      }
      if (Math.abs(den) < 0.02) return false;
      centre = (k) => { // (the centre is the radius to its side of both)
        const ea = -A.d * A.a + A.c * A.b + u.side * k[0]!, eb = -B.d * B.a + B.c * B.b + v.side * k[0]!;
        return [(ea * B.c - eb * A.c) / den, (ea * B.d - eb * A.d) / den];
      };
    } else if (u.mode === 0 || v.mode === 0) {
      const L = u.mode === 0 ? u : v, C = u.mode === 0 ? v : u, l = L.q, c = C.q;
      centre = (k) => {
        const g = gap(C.mode, c.c, k[0]!), bx = l.a - L.side * k[0]! * l.d - c.a, by = l.b + L.side * k[0]! * l.c - c.b, bd = bx * l.c + by * l.d, disc = bd * bd - (bx * bx + by * by) + g * g;
        if (g <= 0 || disc < 0) return null;
        const s = Math.sqrt(disc), p1: V2 = [bx + c.a + (-bd + s) * l.c, by + c.b + (-bd + s) * l.d], p2: V2 = [bx + c.a + (-bd - s) * l.c, by + c.b + (-bd - s) * l.d];
        return (p1[0] - c0x) ** 2 + (p1[1] - c0y) ** 2 <= (p2[0] - c0x) ** 2 + (p2[1] - c0y) ** 2 ? p1 : p2;
      };
    } else {
      centre = (k) => {
        const g1 = gap(u.mode, A.c, k[0]!), g2 = gap(v.mode, B.c, k[0]!);
        if (g1 <= 0 || g2 <= 0) return null;
        return crossing({ ...A, kind: 1, c: g1 }, { ...B, kind: 1, c: g2 }, c0x, c0y, 0);
      };
    }
    start = [r0];
  }
  const k = settle((t) => { const c = t[0]! > 0 ? centre(t) : null; return c ? cost(c[0], c[1], t[0]!) : bad; }, start).k, c = k[0]! > 0 ? centre(k) : null;
  if (!c || !Number.isFinite(c[0] + c[1] + k[0]!)) return false;
  p.a = c[0]; p.b = c[1]; p.c = k[0]!;
  return true;
}

// ---------- outlines as data ----------
/** A smooth curve through the points given, as a line of points (`per` to each stretch between two of them): each stretch leaves a point heading the way from the one before it to the one after
 * (Catmull and Rom). This is what a `curve` side is taken to be here; a closed one comes back to its first point, which is not given twice. */
export function spline(p: V2[], closed: boolean, per = 8): V2[] {
  const m = p.length, out: V2[] = [], spans = closed ? m : m - 1;
  if (m < 2) return p.map((q): V2 => [q[0], q[1]]);
  const at = (i: number): V2 => (closed ? p[((i % m) + m) % m]! : i < 0 ? [2 * p[0]![0] - p[1]![0], 2 * p[0]![1] - p[1]![1]] : i >= m ? [2 * p[m - 1]![0] - p[m - 2]![0], 2 * p[m - 1]![1] - p[m - 2]![1]] : p[i]!);
  for (let s = 0; s < spans; s++) {
    const a = at(s - 1), b = at(s), c = at(s + 1), d = at(s + 2);
    for (let q = 0; q < per; q++) {
      const t = q / per, t2 = t * t, t3 = t2 * t;
      out.push([0.5 * (2 * b[0] + (c[0] - a[0]) * t + (2 * a[0] - 5 * b[0] + 4 * c[0] - d[0]) * t2 + (3 * b[0] - a[0] - 3 * c[0] + d[0]) * t3), 0.5 * (2 * b[1] + (c[1] - a[1]) * t + (2 * a[1] - 5 * b[1] + 4 * c[1] - d[1]) * t2 + (3 * b[1] - a[1] - 3 * c[1] + d[1]) * t3)]);
    }
  }
  if (!closed) out.push([p[m - 1]![0], p[m - 1]![1]]);
  return out;
}

/** The circle an arc side lies on, from its two ends and its bulge: the centre, the radius, the angle it starts at and the angle it turns through (plus counterclockwise). */
export function arcOf(from: V2, to: V2, bulge: number): { c: V2; r: number; a0: number; sweep: number } {
  const ex = to[0] - from[0], ey = to[1] - from[1], chord = Math.hypot(ex, ey), s = Math.abs(bulge) * chord, r = (chord * chord / 4 + s * s) / (2 * s), side = bulge > 0 ? 1 : -1;
  const c: V2 = [(from[0] + to[0]) / 2 + (-ey / chord) * side * (s - r), (from[1] + to[1]) / 2 + (ex / chord) * side * (s - r)]; // (the arc's top lies `s` to the left of the way when the bulge is plus; the centre a radius back from it)
  return { c, r, a0: Math.atan2(from[1] - c[1], from[0] - c[0]), sweep: -4 * Math.atan(2 * bulge) };
}

/** The outline as a line of points no further than `chord` from it (the first point is not given twice). */
export function flatten(o: Outline, chord = 0.02): V2[] {
  const out: V2[] = [], arc = (c: V2, r: number, a0: number, sweep: number, whole: boolean): void => {
    const n = Math.max(whole ? 8 : 1, Math.ceil(Math.abs(sweep) / (2 * Math.acos(Math.max(0.5, Math.min(1 - 1e-9, 1 - chord / r))))));
    for (let k = 1; k <= (whole ? n : n); k++) out.push([c[0] + r * Math.cos(a0 + (sweep * k) / n), c[1] + r * Math.sin(a0 + (sweep * k) / n)]);
  };
  if (isRing(o)) { arc(o.c, o.r, 0, TAU, true); return out; }
  let from = o.start;
  out.push([from[0], from[1]]);
  for (const s of o.sides) {
    if (s.kind === "arc" && s.bulge !== 0 && (s.to[0] !== from[0] || s.to[1] !== from[1])) { const a = arcOf(from, s.to, s.bulge); arc(a.c, a.r, a.a0, a.sweep, false); out[out.length - 1] = [s.to[0], s.to[1]]; }
    else if (s.kind === "curve") { const shut = s.to[0] === from[0] && s.to[1] === from[1], pl = spline(shut ? [from, ...s.through] : [from, ...s.through, s.to], shut); for (let k = 1; k < pl.length; k++) out.push(pl[k]!); if (shut) out.push([s.to[0], s.to[1]]); }
    else out.push([s.to[0], s.to[1]]);
    from = s.to;
  }
  const last = out[out.length - 1]!;
  if (out.length > 1 && last[0] === o.start[0] && last[1] === o.start[1]) out.pop();
  return out;
}

/** The outline as pieces a distance is quick to take from, six numbers each: 0, ax, ay, bx, by, 0 a straight piece; 1, cx, cy, r, the angle it starts at, the angle it turns through. */
const made = new WeakMap<object, Float64Array>();
function pieces(o: Loop): Float64Array {
  let f = made.get(o);
  if (f) return f;
  const out: number[] = [];
  let from = o.start;
  for (const s of o.sides) {
    if (s.kind === "arc" && s.bulge !== 0 && (s.to[0] !== from[0] || s.to[1] !== from[1])) { const a = arcOf(from, s.to, s.bulge); out.push(1, a.c[0], a.c[1], a.r, a.a0, a.sweep); }
    else if (s.kind === "curve") { const shut = s.to[0] === from[0] && s.to[1] === from[1], pl = spline(shut ? [from, ...s.through] : [from, ...s.through, s.to], shut); if (shut) pl.push(s.to); for (let k = 0; k + 1 < pl.length; k++) out.push(0, pl[k]![0], pl[k]![1], pl[k + 1]![0], pl[k + 1]![1], 0); }
    else out.push(0, from[0], from[1], s.to[0], s.to[1], 0);
    from = s.to;
  }
  f = Float64Array.from(out);
  made.set(o, f);
  return f;
}
/** How far the point lies from the outline (from its line, not from the area in it). */
export function distToOutline(o: Outline, p: V2): number {
  if (isRing(o)) return Math.abs(Math.hypot(p[0] - o.c[0], p[1] - o.c[1]) - o.r);
  const f = pieces(o);
  let best = Infinity;
  for (let k = 0; k < f.length; k += 6) {
    let d: number;
    if (f[k] === 0) {
      const ax = f[k + 1]!, ay = f[k + 2]!, ex = f[k + 3]! - ax, ey = f[k + 4]! - ay, ee = ex * ex + ey * ey;
      let t = ee > 0 ? ((p[0] - ax) * ex + (p[1] - ay) * ey) / ee : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      d = Math.hypot(p[0] - ax - t * ex, p[1] - ay - t * ey);
    } else {
      const cx = f[k + 1]!, cy = f[k + 2]!, r = f[k + 3]!, a0 = f[k + 4]!, sw = f[k + 5]!, dx = p[0] - cx, dy = p[1] - cy;
      let rel = (Math.atan2(dy, dx) - a0) * (sw < 0 ? -1 : 1);
      rel -= TAU * Math.floor(rel / TAU);
      if (rel <= Math.abs(sw)) d = Math.abs(Math.hypot(dx, dy) - r);
      else d = Math.min(Math.hypot(p[0] - cx - r * Math.cos(a0), p[1] - cy - r * Math.sin(a0)), Math.hypot(p[0] - cx - r * Math.cos(a0 + sw), p[1] - cy - r * Math.sin(a0 + sw)));
    }
    if (d < best) best = d;
  }
  return best;
}

/** The points a curve side goes through: as few of the calmed points, evenly along it, as keep the curve within half of `tol` of them all. */
function thread(W: Work, i0: number, i1: number, from: V2, to: V2, shut: boolean): V2[] {
  const calmed: V2[] = [];
  for (let i = i0 + 1; i < i1; i++) calmed.push(calm(W, i));
  let pick: V2[] = [];
  for (const m of [1, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48]) {
    if (m < (shut ? 3 : 1) || m > calmed.length) continue;
    pick = [];
    for (let t = 1; t <= m; t++) pick.push(calmed[Math.min(calmed.length - 1, Math.round((t * (i1 - i0)) / (m + 1)) - 1)]!);
    const line = spline(shut ? [from, ...pick] : [from, ...pick, to], shut);
    if (shut) line.push(from);
    let worst = 0;
    for (const q of calmed) {
      let d = Infinity;
      for (let k = 0; k + 1 < line.length; k++) {
        const a = line[k]!, b = line[k + 1]!, ex = b[0] - a[0], ey = b[1] - a[1], ee = ex * ex + ey * ey;
        let t = ee > 0 ? ((q[0] - a[0]) * ex + (q[1] - a[1]) * ey) / ee : 0;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const e = (q[0] - a[0] - t * ex) ** 2 + (q[1] - a[1] - t * ey) ** 2;
        if (e < d) d = e;
      }
      if (d > worst) worst = d;
    }
    if (Math.sqrt(worst) <= 0.5 * W.tol) break;
  }
  return pick;
}

/** The sides written out: each from the corner where the one before ended. Null when they do not make an outline (a corner on the wrong side of the one before it, too few sides). */
function emit(W: Work, parts: Part[]): Loop | null {
  const S = parts.length, tiny = W.size * 1e-7, sides: Side[] = [], first = parts[0]!;
  W.sharpAt = [];
  if (S === 1 && first.kind === 2 && W.closed) { const c = calm(W, first.i0); return { start: c, sides: [{ kind: "curve", to: c, through: thread(W, first.i0, first.i1, c, c, true) }] }; }
  const start: V2 = [first.vx, first.vy];
  let from = start;
  for (let k = 0; k < S; k++) {
    const p = parts[k]!, to: V2 = k + 1 < S ? [parts[k + 1]!.vx, parts[k + 1]!.vy] : W.closed ? start : [W.ex, W.ey];
    if (p.sharp) W.sharpAt.push([p.vx, p.vy]);
    if (Math.hypot(to[0] - from[0], to[1] - from[1]) < tiny) { if (k + 1 === S && W.closed && sides.length) sides[sides.length - 1]!.to = start; continue; } // (nothing left of it)
    if (p.kind === 0) sides.push({ kind: "line", to });
    else if (p.kind === 2) sides.push({ kind: "curve", to, through: thread(W, p.i0, p.i1, from, to, false) });
    else {
      let sw = (Math.atan2(to[1] - p.b, to[0] - p.a) - Math.atan2(from[1] - p.b, from[0] - p.a)) * p.d;
      sw -= TAU * Math.floor(sw / TAU);
      if (sw > ((p.i1 - p.i0) * W.step) / p.c * 1.5 + 0.8 || sw > TAU - 0.02) return null; // (its ends have changed places: it would go the long way round)
      if (sw < 1e-9) sides.push({ kind: "line", to }); else sides.push({ kind: "arc", to, bulge: (-p.d * Math.tan(sw / 4)) / 2 });
    }
    from = to;
  }
  if (W.closed && (sides.length < 2 || (sides.length === 2 && sides.every((s) => s.kind === "line")))) return null;
  if (!sides.length) return null;
  return { start, sides };
}

/** Whether the outline is one: it does not cross itself, it goes round about the area the points do, and it stays near them (but at corners made sharp). */
function sound(W: Work, o: Loop): boolean {
  const pl = flatten(o, Math.max(W.tol / 2, W.size / 2000)), m = pl.length, segs = W.closed ? m : m - 1;
  if (m < 3 && W.closed) return false;
  for (let i = 0; i < segs; i++) {
    const a = pl[i]!, b = pl[(i + 1) % m]!;
    for (let j = i + 2; j < segs; j++) {
      if (W.closed && i === 0 && j === segs - 1) continue;
      const c = pl[j]!, d = pl[(j + 1) % m]!;
      const d1 = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), d2 = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]);
      if (d1 > 0 === d2 > 0 || d1 === 0 || d2 === 0) continue;
      const d3 = (d[0] - c[0]) * (a[1] - c[1]) - (d[1] - c[1]) * (a[0] - c[0]), d4 = (d[0] - c[0]) * (b[1] - c[1]) - (d[1] - c[1]) * (b[0] - c[0]);
      if (d3 > 0 !== d4 > 0 && d3 !== 0 && d4 !== 0) return false;
    }
  }
  const from = W.closed ? W.n : 0, lim = Math.max(2 * W.raw, W.detail + W.raw), zone = (1.3 * W.reach) ** 2;
  if (W.closed) {
    const own: V2[] = [];
    for (let i = 0; i < W.n; i++) own.push([W.x[i]!, W.y[i]!]);
    const a = areaOf(pl), b = areaOf(own);
    if (!(a > 0.6 * b && a < 1.6 * b)) return false;
  }
  for (let i = from; i < from + W.n; i++) {
    const q: V2 = [W.x[i]!, W.y[i]!];
    if (distToOutline(o, q) <= lim) continue;
    if (!W.sharpAt.some((v) => (v[0] - q[0]) ** 2 + (v[1] - q[1]) ** 2 <= zone)) return false;
  }
  return true;
}

/** The points without those that lie within `tol` of the straight way between the ones kept (Douglas and Peucker's way; of a closed line the two points furthest apart are kept first). */
function straightened(p: V2[], closed: boolean, tol: number): V2[] {
  const n = p.length;
  if (n < 4) return p;
  const keep = new Uint8Array(n), stack: [number, number][] = [];
  let a = 0, b = n - 1;
  if (closed) {
    let far = 0;
    for (let i = 1; i < n; i++) { const d = (p[i]![0] - p[0]![0]) ** 2 + (p[i]![1] - p[0]![1]) ** 2; if (d > far) { far = d; b = i; } }
    far = 0;
    for (let i = 0; i < n; i++) { const d = (p[i]![0] - p[b]![0]) ** 2 + (p[i]![1] - p[b]![1]) ** 2; if (d > far) { far = d; a = i; } }
    if (a > b) { const t = a; a = b; b = t; }
    if (a === b) return p;
    stack.push([a, b], [b, a + n]);
  } else stack.push([0, n - 1]);
  keep[a] = keep[b] = 1;
  while (stack.length) {
    const [i, j] = stack.pop()!, u = p[i % n]!, v = p[j % n]!, dx = v[0] - u[0], dy = v[1] - u[1], l = Math.hypot(dx, dy);
    let worst = tol, at = -1;
    for (let k = i + 1; k < j; k++) {
      const q = p[k % n]!, t = l > 0 ? Math.max(0, Math.min(1, ((q[0] - u[0]) * dx + (q[1] - u[1]) * dy) / (l * l))) : 0, d = Math.hypot(q[0] - u[0] - t * dx, q[1] - u[1] - t * dy);
      if (d > worst) { worst = d; at = k; }
    }
    if (at >= 0) { keep[at % n] = 1; stack.push([i, at], [at, j]); }
  }
  return p.filter((_, i) => keep[i]);
}

const fresh = (kind: 0 | 1, i0: number, i1: number): Part => ({ kind, i0, i1, a: 0, b: 0, c: 1, d: 0, vx: 0, vy: 0, turn: 0, sharp: false, tan: false, t0: 0, t1: 0 });

/** The sides as first cut up. Of a closed line the cutting starts at the sharpest corner found by a first go, so no side is cut in two by where the numbering happens to start. */
function draft(W: Work): Part[] {
  const { n, x, y } = W, lo = W.closed ? n : 0, hi = W.closed ? 2 * n : n - 1, stride = Math.max(1, Math.ceil((hi - lo) / 400)), h = W.w;
  const grid = (from: number, to: number, by: number): number[] => { const c: number[] = []; for (let i = from; i < to; i += by) c.push(i); c.push(to); return c; };
  /** Every point close to a cut already found, between `from` and `to`: a first go on every few points only is made exact this way. */
  const close = (cuts: number[], from: number, to: number): number[] => {
    const on = new Uint8Array(to - from + 1);
    on[0] = on[to - from] = 1;
    for (const c of cuts) for (let i = c - 2 * stride; i <= c + 2 * stride; i++) { let k = i; if (W.closed) { while (k < from) k += n; while (k > to) k -= n; } if (k >= from && k <= to) on[k - from] = 1; }
    const c: number[] = [];
    for (let i = from; i <= to; i++) if (on[i - from]) c.push(i);
    return c;
  };
  let cut = choose(W, grid(lo, hi, stride));
  if (!W.closed) { if (stride > 1) cut = choose(W, close(cut.at, lo, hi)); }
  else for (let pass = 0; pass < (stride > 1 ? 2 : 1); pass++) {
    const inner = cut.at.slice(1, -1);
    if (!inner.length) break;
    let at = inner[0]!, sharpest = -1;
    for (const i of inner) {
      const ax = x[i]! - x[i - h]!, ay = y[i]! - y[i - h]!, bx = x[i + h]! - x[i]!, by = y[i + h]! - y[i]!, turn = Math.abs(Math.atan2(ax * by - ay * bx, ax * bx + ay * by));
      if (turn > sharpest) { sharpest = turn; at = i; }
    }
    if (at >= 1.5 * n) at -= n;
    cut = choose(W, stride > 1 ? close(cut.at, at, at + n) : grid(at, at + n, 1));
  }
  const parts: Part[] = [];
  for (let k = 0; k + 1 < cut.at.length; k++) { const p = fresh(cut.kind[k] ? 1 : 0, cut.at[k]!, cut.at[k + 1]!); refit(W, p, 0, 0); parts.push(p); }
  return parts;
}

/** The outline built from the sides as first cut up. `mode`: 1 rounded corners made sharp and sides that are one joined, 2 joins made smooth, 4 free curves; 8 nothing of it: the sides as cut up,
 * from calmed point to calmed point, an arc through the calmed point in its middle. */
function build(W: Work, parts: Part[], mode: number): Loop | null {
  if (mode & 8) {
    for (const p of parts) {
      const v = calm(W, p.i0), q = calm(W, (p.i0 + p.i1) >> 1), e = calm(W, p.i1);
      p.vx = v[0]; p.vy = v[1]; p.sharp = false;
      const f = p.kind === 1 ? fitCircle2([v[0], v[1], q[0], q[1], e[0], e[1]]) : null;
      if (f && f.r < 1e3 * W.size) { p.a = f.c[0]; p.b = f.c[1]; p.c = f.r; } else p.kind = 0;
    }
    if (!W.closed) { const last = parts[parts.length - 1]!, e = calm(W, last.i1); W.ex = e[0]; W.ey = e[1]; }
    return emit(W, parts);
  }
  join(W, parts, false);
  if (mode & 1) for (let round = 0; round < 4; round++) {
    const b = merge(W, parts), a = sharpen(W, parts); // (joined first: a land cut in two by where the numbering starts must not pass for a rounding)
    if (!a && !b) break;
    refitAll(W, parts); join(W, parts, false);
  }
  for (let round = 0; round < 3; round++) { refitAll(W, parts); join(W, parts, round < 2); }
  if (mode & 4) { const before = parts.length; curves(W, parts); if (parts.length !== before) join(W, parts, false); }
  if (mode & 2) { tangents(W, parts); join(W, parts, false); }
  return emit(W, parts);
}

/** A noisy line of points (closed unless said) made the simplest exact outline that stays within `within` of it: a full circle when it is one; else straight sides and arcs, as few as fit, with the
 * corners a scanner rounded made sharp again where two sides run on to a crossing close by, lines and arcs that meet nearly smoothly made to, and free curves only where neither fits. Counterclockwise
 * whichever way the points ran. `rms` and `worst`: how far the points given stand from the outline (those at a corner made sharp left out: they were rounded); `free`: the share of its length that
 * is free curve. When the points are rougher than `within` allows for, what the roughness needs is used instead. */
export function fitOutline(points: V2[], opts: OutlineOpts): { outline: Outline; rms: number; worst: number; free: number } {
  const closed = opts.closed !== false, pts = clean(points, closed);
  if (closed && areaOf(pts) < 0) pts.reverse();
  if (pts.length < (closed ? 3 : 2)) { const start: V2 = pts[0] ?? [0, 0]; return { outline: { start, sides: pts.slice(1).map((to): Side => ({ kind: "line", to })) }, rms: 0, worst: 0, free: 0 }; }
  const W = work(pts, opts, closed);
  let outline: Outline | null = null;
  if (closed) { // a full circle?
    const f = fitCircle2(gather(W, W.n, 2 * W.n - 1, true));
    if (f && dev(W, W.n, 2 * W.n - 1, 1, f.c[0], f.c[1], f.r, 0) && Math.abs(sweepOf(W, W.n, 2 * W.n, f.c[0], f.c[1])) > TAU - 0.5) outline = { c: f.c, r: f.r };
  }
  if (!outline) {
    const first = draft(W), want = opts.curves === false ? 3 : 7;
    for (const mode of [want, want & 5, 1, 0, 8]) {
      const o = build(W, first.map((p) => ({ ...p })), mode);
      if (o && sound(W, o)) { outline = o; break; }
    }
    if (!outline) { // (nothing held: the points themselves, thinned)
      const stride = Math.max(1, Math.round(W.detail / W.step));
      let at: V2[] = [];
      // (points that came sparser than they would be set here, a coarse exact mesh's own corners, are taken as they came: set evenly along the line they would miss every corner)
      if (pts.length <= W.n / stride) at = pts.map((p): V2 => [p[0], p[1]]);
      else { for (let i = 0; i < W.n; i += stride) at.push([W.x[i]!, W.y[i]!]); if (!closed) at.push([W.x[W.n - 1]!, W.y[W.n - 1]!]); }
      // (and those that lie on the straight way between their neighbours say nothing: a long thin bar came back with 800 sides, and everything after took minutes)
      const lean = straightened(at, closed, Math.max(W.size * 1e-9, Math.min(W.tol / 8, W.detail / 8)));
      if (lean.length >= (closed ? 3 : 2)) at = lean;
      W.sharpAt = [];
      outline = { start: at[0]!, sides: at.slice(1).map((to): Side => ({ kind: "line", to })).concat(closed ? [{ kind: "line", to: at[0]! }] : []) };
    }
  }
  // how far the points given stand off it
  const zone = (1.3 * W.reach) ** 2, sharp = isRing(outline) ? [] : W.sharpAt;
  let sum = 0, count = 0, worst = 0;
  for (const p of pts) {
    if (sharp.some((v) => (v[0] - p[0]) ** 2 + (v[1] - p[1]) ** 2 <= zone)) continue;
    const d = distToOutline(outline, p);
    sum += d * d; count++;
    if (d > worst) worst = d;
  }
  let free = 0;
  if (!isRing(outline)) {
    let all = 0, from = outline.start;
    for (const s of outline.sides) {
      const one: Loop = { start: from, sides: [s] }, pl = s.kind === "curve" && s.to === from ? [...flatten(one, W.tol / 4), s.to] : flatten(one, W.tol / 4);
      let l = 0;
      for (let k = 0; k + 1 < pl.length; k++) l += Math.hypot(pl[k + 1]![0] - pl[k]![0], pl[k + 1]![1] - pl[k]![1]);
      all += l;
      if (s.kind === "curve") free += l;
      from = s.to;
    }
    free = all > 0 ? free / all : 0;
  }
  return { outline, rms: count ? Math.sqrt(sum / count) : 0, worst, free };
}

/** Closed lines (as `sliceAt` gives them) made areas with exact outlines: sorted into outer lines and their holes, each fitted. Every outline, a hole's too, comes out counterclockwise. */
export function regionsOf(loops: V2[][], opts: OutlineOpts): Region[] {
  const speck = opts.detail * opts.detail; // (an area smaller than a square of `detail`: a fold in a rough mesh, not a part of it)
  return nest(loops.filter((l) => Math.abs(areaOf(l)) > speck)).map((g) => ({ outer: fitOutline(g.outer, { ...opts, closed: true }).outline, holes: g.holes.map((hole) => fitOutline(hole, { ...opts, closed: true }).outline) }));
}

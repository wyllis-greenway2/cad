// The tool of a pending pull or push (`dec_tool_preview`, `in_2444`): the volume the operation adds to the body or takes out of it, as a closed mesh, worked out from the face as it stood before the step and the dragged value.
// Nothing here looks at the drawn body: the view draws the body as it was before the step and this tool beside it (a pull) or subtracted from it on the graphics card (a push, a pocket, a cut).
// Pure: the face's triangles (flat xyz, world), its normal and the value in; a flat triangle soup (outward facing, flat xyz) and the outline lines out.
import type { Vec3 } from "../math/vec.ts";

export interface ToolShape {
  /** `add`: the tool is material put on the body; `cut`: material taken out of it */
  kind: "add" | "cut";
  /** closed, outward facing triangles, flat xyz */
  positions: Float32Array;
  /** the outline of the tool (flat xyz pairs) */
  lines: Float32Array;
  /** the surface the handle moves (the new face, the new wall) and its outline: the only part drawn in blue when something is in front of it */
  moving: Float32Array;
  movingLines: Float32Array;
  /** the tool is clipped there: only what lies at most `d` along `n` is drawn, and the cut is capped (the region of a pull at a value, `dec_tool_region`); the positions are the whole region */
  clip?: { n: Vec3; d: number };
}

/** What a frame hands the view (`dec_tool_preview`): the tool, how to draw it, and the body as it was (the one the tool is added to or taken from) */
export interface ToolFrame extends ToolShape {
  /** `boolean`: the body is drawn as it was before the step and the tool is added to it or taken from it; `xray`: the body is the kernel's last answer and the tool is only shown, in blue, where it is behind something */
  mode: "boolean" | "xray";
  /** the body as it was (closed meshes), null when there was none: a first extrusion */
  base: { vertices: Float32Array; triangles: Uint32Array } | null;
  /** the old body's outline lines that lie where the tool stands on it (the old face's outline), which are not edges of the result (a pull stands on them, a push takes them away): a line is left out when both its ends satisfy this; `dropKey` tells one from another */
  drop: ((x: number, y: number, z: number) => boolean) | null;
  dropKey: string;
  /** the moving surface is drawn through whatever is in front of it, and only where it faces the eye (the lit face of a pull drawn from the kernel's answers, `in_2554`) */
  through?: true;
  /** the body's own dark lines are faded out while this is drawn (the arrow of a pull is being dragged, `in_2559`) */
  noLines?: true;
}

/** the points on the plane of a face and over its footprint (a hair out) */
export function prismDrop(b: PrismBase): (x: number, y: number, z: number) => boolean {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < b.pts.length; i++) { const a = i % 3; lo[a] = Math.min(lo[a]!, b.pts[i]!); hi[a] = Math.max(hi[a]!, b.pts[i]!); }
  const h0 = b.pts[0]! * b.n[0] + b.pts[1]! * b.n[1] + b.pts[2]! * b.n[2], t = 2e-3;
  return (x, y, z) => Math.abs(x * b.n[0] + y * b.n[1] + z * b.n[2] - h0) < t && x >= lo[0]! - t && x <= hi[0]! + t && y >= lo[1]! - t && y <= hi[1]! + t && z >= lo[2]! - t && z <= hi[2]! + t;
}

/** the points of a set of places (the face and the slopes a pull carries) */
export function keysDrop(keys: ReadonlySet<string>): (x: number, y: number, z: number) => boolean {
  return (x, y, z) => keys.has(`${Math.round(x * KEY)},${Math.round(y * KEY)},${Math.round(z * KEY)}`);
}

/** the points on the circle a round wall stood at, at either end */
export function tubeDrop(c: { axis: 0 | 1 | 2; centre: Vec3; radius: number; lo: number; hi: number }): (x: number, y: number, z: number) => boolean {
  const [u, v] = [0, 1, 2].filter((i) => i !== c.axis) as [number, number];
  const t = 2e-3 + c.radius * 1e-4;
  return (x, y, z) => { const p = [x, y, z]; return Math.abs(Math.hypot(p[u]! - c.centre[u]!, p[v]! - c.centre[v]!) - c.radius) < t && (Math.abs(p[c.axis]! - c.lo) < t || Math.abs(p[c.axis]! - c.hi) < t); };
}

const KEY = 1e3;
const keyOf = (x: number, y: number, z: number): string => `${Math.round(x * KEY)},${Math.round(y * KEY)},${Math.round(z * KEY)}`;

/** a face worked out once for the triangles it has: its points, its oriented triangles and the outline with the way out at each of its points */
export interface PrismBase {
  n: Vec3;
  pts: number[]; // flat xyz of the distinct points
  tris: number[]; // point indices, counter-clockwise about n
  edges: [number, number][]; // outline, directed with the face on the left
  out: Vec3[]; // for each point on the outline: the in-plane direction away from the face's material (the miter of its two outline edges), unit; zero elsewhere
  miter: number[]; // for each point: how much longer than the offset the miter is (1 for a straight run)
  corner: boolean[]; // an outline point where the outline turns by more than 25 degrees: its vertical edge is drawn
}

export function prismBase(face: readonly number[], n: Vec3): PrismBase | null {
  if (face.length < 9) return null;
  const at = new Map<string, number>();
  const pts: number[] = [];
  const id = (x: number, y: number, z: number): number => {
    const k = keyOf(x, y, z);
    let i = at.get(k);
    if (i === undefined) { i = pts.length / 3; at.set(k, i); pts.push(x, y, z); }
    return i;
  };
  const tris: number[] = [];
  for (let k = 0; k + 8 < face.length; k += 9) {
    let [a, b, c] = [id(face[k]!, face[k + 1]!, face[k + 2]!), id(face[k + 3]!, face[k + 4]!, face[k + 5]!), id(face[k + 6]!, face[k + 7]!, face[k + 8]!)];
    if (a === b || b === c || a === c) continue;
    const e1: Vec3 = [pts[3 * b]! - pts[3 * a]!, pts[3 * b + 1]! - pts[3 * a + 1]!, pts[3 * b + 2]! - pts[3 * a + 2]!], e2: Vec3 = [pts[3 * c]! - pts[3 * a]!, pts[3 * c + 1]! - pts[3 * a + 1]!, pts[3 * c + 2]! - pts[3 * a + 2]!];
    const cr: Vec3 = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const d = cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2];
    if (Math.abs(d) < 1e-12) continue;
    if (d < 0) [b, c] = [c, b];
    tris.push(a, b, c);
  }
  if (!tris.length) return null;
  const directed = new Set<number>();
  const N = pts.length / 3;
  for (let k = 0; k < tris.length; k += 3) for (let j = 0; j < 3; j++) directed.add(tris[k + j]! * N + tris[k + (j + 1) % 3]!);
  const edges: [number, number][] = [];
  for (let k = 0; k < tris.length; k += 3) for (let j = 0; j < 3; j++) { const [a, b] = [tris[k + j]!, tris[k + (j + 1) % 3]!]; if (!directed.has(b * N + a)) edges.push([a, b]); }
  const sum: Vec3[] = Array.from({ length: N }, () => [0, 0, 0] as Vec3);
  const first: (Vec3 | null)[] = new Array(N).fill(null);
  const turn = new Array<number>(N).fill(1);
  for (const [a, b] of edges) {
    const d: Vec3 = [pts[3 * b]! - pts[3 * a]!, pts[3 * b + 1]! - pts[3 * a + 1]!, pts[3 * b + 2]! - pts[3 * a + 2]!];
    const r: Vec3 = [d[1] * n[2] - d[2] * n[1], d[2] * n[0] - d[0] * n[2], d[0] * n[1] - d[1] * n[0]];
    const len = Math.hypot(...r) || 1;
    const u: Vec3 = [r[0] / len, r[1] / len, r[2] / len];
    for (const p of [a, b]) {
      sum[p] = [sum[p]![0] + u[0], sum[p]![1] + u[1], sum[p]![2] + u[2]];
      if (first[p]) turn[p] = Math.min(turn[p]!, first[p]![0] * u[0] + first[p]![1] * u[1] + first[p]![2] * u[2]);
      else first[p] = u;
    }
  }
  const out: Vec3[] = [], miter: number[] = [], corner: boolean[] = [];
  for (let p = 0; p < N; p++) {
    const s = sum[p]!, len = Math.hypot(...s);
    if (len < 1e-9 || !first[p]) { out.push([0, 0, 0]); miter.push(1); corner.push(false); continue; }
    const m: Vec3 = [s[0] / len, s[1] / len, s[2] / len];
    out.push(m);
    miter.push(1 / Math.max(0.25, m[0] * first[p]![0] + m[1] * first[p]![1] + m[2] * first[p]![2]));
    corner.push(turn[p]! < Math.cos((25 * Math.PI) / 180));
  }
  return { n, pts, tris, edges, out, miter, corner };
}

/**
 * The tool of a flat face moved by `value` along its normal. A pull (value > 0) is material from the face's plane to the new face; a push (value < 0) is the volume the face sweeps into the body, made `eps` bigger than the face's own
 * footprint, a hair out of the face's plane and a hair past the far end, so that its faces never lie on the body's: a boolean of faces that lie on each other is slow on a processor and breaks the stencil's count on the graphics card.
 * `lean`: where a point of the face's outline goes for each unit of height along the normal, when the wall beside it leans (null for all straight along the normal).
 * `slide`: where a point of the outline is at a height, on the surfaces beside it (`neighbours.ts`: the face's moved plane meets them); null for a point with none, which uses `lean`. A wall that is curved is made of `slices` strips.
 */
export function prismTool(b: PrismBase, value: number, eps: number, lean: ((p: number) => Vec3 | null) | null, epsTop = eps, slide: ((p: number, h: number) => Vec3 | null) | null = null, slices = 1): ToolShape {
  const n = b.n;
  const cut = value < 0;
  const hi = cut ? epsTop : value, lo = cut ? value - eps : 0;
  const grow = cut ? eps : 0;
  const N = b.pts.length / 3;
  const at = (p: number, h: number): Vec3 => {
    const o = b.out[p]!, k = grow * b.miter[p]!, d = lean ? lean(p) : null;
    const sl = slide ? slide(p, h) : null;
    if (sl) return [sl[0] + o[0] * k, sl[1] + o[1] * k, sl[2] + o[2] * k];
    const x = b.pts[3 * p]! + o[0] * k, y = b.pts[3 * p + 1]! + o[1] * k, z = b.pts[3 * p + 2]! + o[2] * k;
    return d ? [x + d[0] * h, y + d[1] * h, z + d[2] * h] : [x + n[0] * h, y + n[1] * h, z + n[2] * h];
  };
  const pos: number[] = [];
  const tri = (a: Vec3, c: Vec3, d: Vec3): void => { pos.push(a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2]); };
  const mv: number[] = [], mvl: number[] = [];
  const S = Math.max(1, slices);
  const rows: Vec3[][] = [];
  for (let i = 0; i <= S; i++) { const h = lo + ((hi - lo) * i) / S, row: Vec3[] = []; for (let p = 0; p < N; p++) row.push(at(p, h)); rows.push(row); }
  const top = rows[S]!, bot = rows[0]!;
  for (let k = 0; k < b.tris.length; k += 3) {
    const [a, c, d] = [b.tris[k]!, b.tris[k + 1]!, b.tris[k + 2]!];
    tri(top[a]!, top[c]!, top[d]!); // faces along n
    if (!cut) mv.push(...top[a]!, ...top[c]!, ...top[d]!);
    if (cut) { tri(bot[a]!, bot[d]!, bot[c]!); mv.push(...bot[a]!, ...bot[d]!, ...bot[c]!); } // (a pull has no floor: it stands on the body, and the floor would lie on the body's face)
  }
  for (const [a, c] of b.edges) for (let i = 0; i < S; i++) { const [r0, r1] = [rows[i]!, rows[i + 1]!]; tri(r0[a]!, r0[c]!, r1[c]!); tri(r0[a]!, r1[c]!, r1[a]!); }
  const lines: number[] = [];
  const seg = (p: Vec3, q: Vec3): void => { lines.push(p[0], p[1], p[2], q[0], q[1], q[2]); };
  for (const [a, c] of b.edges) { seg(top[a]!, top[c]!); if (cut) seg(bot[a]!, bot[c]!); const [q, r] = cut ? [bot[a]!, bot[c]!] : [top[a]!, top[c]!]; mvl.push(...q, ...r); }
  const done = new Set<number>();
  for (const [a, c] of b.edges) for (const p of [a, c]) if (b.corner[p] && !done.has(p)) { done.add(p); for (let i = 0; i < S; i++) seg(i === 0 && !cut ? at(p, 0) : rows[i]![p]!, rows[i + 1]![p]!); }
  return { kind: cut ? "cut" : "add", positions: Float32Array.from(pos), lines: Float32Array.from(lines), moving: Float32Array.from(mv), movingLines: Float32Array.from(mvl) };
}

/**
 * The tool of a round wall (a post's side, a hole's): the ring between the wall as it was and as it is, along `axis` from `lo` to `hi`. What is added or taken depends on which way the wall faces: a post that grows adds, a hole that
 * grows takes; made `eps` bigger on the side of air and past both ends when it takes.
 */
export function tubeTool(c: { axis: 0 | 1 | 2; centre: Vec3; radius: number; lo: number; hi: number; convex: boolean }, value: number, eps: number): ToolShape | null {
  const r2 = Math.max(0.01, c.radius + (c.convex ? value : -value));
  if (Math.abs(r2 - c.radius) < 1e-6) return null;
  const grows = r2 > c.radius;
  const kind: "add" | "cut" = c.convex === grows ? "add" : "cut";
  let [r0, r1] = grows ? [c.radius, r2] : [r2, c.radius];
  let [lo, hi] = [c.lo, c.hi];
  const SEG = 128;
  if (kind === "cut") {
    const sag = (c.radius + Math.abs(value)) * (1 - Math.cos(Math.PI / SEG));
    const e = eps + sag;
    if (c.convex) r1 += e; else r0 = Math.max(0.001, r0 - e); // (the air is outside a post, inside a hole)
    lo -= eps; hi += eps;
  }
  const [u, v] = [0, 1, 2].filter((i) => i !== c.axis) as [number, number, number];
  const pt = (t: number, r: number, h: number): Vec3 => { const p = [0, 0, 0]; p[u] = c.centre[u]! + Math.cos(t) * r; p[v] = c.centre[v]! + Math.sin(t) * r; p[c.axis] = h; return p as unknown as Vec3; };
  const pos: number[] = [];
  const tri = (a: Vec3, b: Vec3, d: Vec3): void => { pos.push(a[0], a[1], a[2], b[0], b[1], b[2], d[0], d[1], d[2]); };
  // (the order of the axes decides which way is counter-clockwise: `up` is +1 when (u, v, axis) is a right-handed set)
  const up = c.axis === 2 ? 1 : c.axis === 0 ? 1 : -1; // (axis 0: u=1, v=2; axis 1: u=0, v=2; axis 2: u=0, v=1)
  const lines: number[] = [], mv: number[] = [], mvl: number[] = [];
  const seg = (p: Vec3, q: Vec3): void => { lines.push(p[0], p[1], p[2], q[0], q[1], q[2]); };
  for (let k = 0; k < SEG; k++) {
    const [t0, t1] = [(k / SEG) * Math.PI * 2, ((k + 1) / SEG) * Math.PI * 2];
    const quad = (a: Vec3, b: Vec3, d: Vec3, e: Vec3, flip: boolean): void => { if (flip) { tri(a, d, b); tri(b, d, e); } else { tri(a, b, d); tri(b, e, d); } };
    // outer wall (faces out), inner wall (faces in), top and bottom rings
    quad(pt(t0, r1, lo), pt(t1, r1, lo), pt(t0, r1, hi), pt(t1, r1, hi), up < 0);
    quad(pt(t0, r0, lo), pt(t1, r0, lo), pt(t0, r0, hi), pt(t1, r0, hi), up > 0);
    quad(pt(t0, r0, hi), pt(t1, r0, hi), pt(t0, r1, hi), pt(t1, r1, hi), up > 0);
    quad(pt(t0, r0, lo), pt(t1, r0, lo), pt(t0, r1, lo), pt(t1, r1, lo), up < 0);
    const rn = grows ? r1 : r0; // (the wall that is where the handle puts it)
    mv.push(...pt(t0, rn, lo), ...pt(t1, rn, lo), ...pt(t0, rn, hi), ...pt(t1, rn, lo), ...pt(t1, rn, hi), ...pt(t0, rn, hi));
    mvl.push(...pt(t0, rn, lo), ...pt(t1, rn, lo), ...pt(t0, rn, hi), ...pt(t1, rn, hi));
    if (kind === "add" || k % 2 === 0) { seg(pt(t0, r1, hi), pt(t1, r1, hi)); seg(pt(t0, r0, hi), pt(t1, r0, hi)); }
    if (kind === "cut") { seg(pt(t0, r0, lo), pt(t1, r0, lo)); seg(pt(t0, r1, lo), pt(t1, r1, lo)); }
  }
  return { kind, positions: Float32Array.from(pos), lines: Float32Array.from(lines), moving: Float32Array.from(mv), movingLines: Float32Array.from(mvl) };
}

/**
 * The tool of a round wall with what its size change carries: the profile of the wall and its chamfers or rounds, (radius, height) from the lowest to the highest, moved outward by `delta`, as the region between the profile and its moved
 * copy turned round the axis. Made bigger by `eps` on every side when it takes (the old profile lies on the body's surface, the ends in its faces).
 */
export function revolveTool(profile: readonly [number, number][], c: { axis: 0 | 1 | 2; centre: Vec3 }, delta: number, kind: "add" | "cut", eps: number): ToolShape | null {
  const m = profile.length;
  if (m < 2 || Math.abs(delta) < 1e-6) return null;
  let L: [number, number][] = [...profile.map((p): [number, number] => [p[0], p[1]]), ...[...profile].reverse().map((p): [number, number] => [Math.max(0.001, p[0] + delta), p[1]])];
  let moved = L.map((_, i) => i >= m); // (the points of the moved profile)
  let area = 0;
  for (let i = 0; i < L.length; i++) { const [a, b] = [L[i]!, L[(i + 1) % L.length]!]; area += a[0] * b[1] - b[0] * a[1]; }
  if (area < 0) { L = L.reverse(); moved = moved.reverse(); }
  const SEG = 128;
  const rmax = Math.max(...L.map((p) => p[0]));
  const grow = kind === "cut" ? eps + rmax * (1 - Math.cos(Math.PI / SEG)) : 0;
  const N = L.length;
  const nrm = (a: [number, number], b: [number, number]): [number, number] => { const dr = b[0] - a[0], dh = b[1] - a[1], len = Math.hypot(dr, dh) || 1; return [dh / len, -dr / len]; };
  const P: [number, number][] = L.map((p, i) => {
    if (!grow) return p;
    const n1 = nrm(L[(i + N - 1) % N]!, p), n2 = nrm(p, L[(i + 1) % N]!);
    const sx = n1[0] + n2[0], sy = n1[1] + n2[1], len = Math.hypot(sx, sy);
    if (len < 1e-9) return p;
    const mx = sx / len, my = sy / len, k = grow / Math.max(0.25, mx * n1[0] + my * n1[1]);
    return [Math.max(0.001, p[0] + mx * k), p[1] + my * k];
  });
  const [u, v] = [0, 1, 2].filter((i) => i !== c.axis) as [number, number];
  const pt = (t: number, r: number, h: number): Vec3 => { const p = [0, 0, 0]; p[u] = c.centre[u]! + Math.cos(t) * r; p[v] = c.centre[v]! + Math.sin(t) * r; p[c.axis] = h; return p as unknown as Vec3; };
  const pos: number[] = [];
  const lines: number[] = [], mv: number[] = [], mvl: number[] = [];
  let into = pos;
  const tri = (a: Vec3, b: Vec3, d: Vec3, out: Vec3): void => {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const cr = [e1[1]! * e2[2]! - e1[2]! * e2[1]!, e1[2]! * e2[0]! - e1[0]! * e2[2]!, e1[0]! * e2[1]! - e1[1]! * e2[0]!];
    const o = cr[0]! * out[0] + cr[1]! * out[1] + cr[2]! * out[2] >= 0 ? [...a, ...b, ...d] : [...a, ...d, ...b];
    pos.push(...o);
    if (into === mv) mv.push(...o);
  };
  for (let i = 0; i < N; i++) {
    const [a, b] = [P[i]!, P[(i + 1) % N]!];
    const [nr, nh] = nrm(L[i]!, L[(i + 1) % N]!);
    into = moved[i] && moved[(i + 1) % N] ? mv : pos;
    for (let k = 0; k < SEG; k++) {
      const [t0, t1] = [(k / SEG) * Math.PI * 2, ((k + 1) / SEG) * Math.PI * 2];
      const tm = (t0 + t1) / 2;
      const out: Vec3 = [0, 0, 0] as unknown as Vec3;
      (out as unknown as number[])[u] = Math.cos(tm) * nr; (out as unknown as number[])[v] = Math.sin(tm) * nr; (out as unknown as number[])[c.axis] = nh;
      tri(pt(t0, a[0], a[1]), pt(t1, a[0], a[1]), pt(t0, b[0], b[1]), out);
      tri(pt(t1, a[0], a[1]), pt(t1, b[0], b[1]), pt(t0, b[0], b[1]), out);
      if (into === mv) mvl.push(...pt(t0, a[0], a[1]), ...pt(t1, a[0], a[1]), ...pt(t0, b[0], b[1]), ...pt(t1, b[0], b[1]));
    }
  }
  // the circles where the new profile turns (its ends, and where it bends): the edges of the body that will be
  const Q = profile.map((p): [number, number] => [Math.max(0.001, p[0] + delta), p[1]]);
  Q.forEach((q, i) => {
    let corner = i === 0 || i === Q.length - 1;
    if (!corner) { const a = Q[i - 1]!, b = Q[i + 1]!, d1 = [q[0] - a[0], q[1] - a[1]], d2 = [b[0] - q[0], b[1] - q[1]]; corner = (d1[0]! * d2[0]! + d1[1]! * d2[1]!) / ((Math.hypot(...d1) * Math.hypot(...d2)) || 1) < Math.cos((20 * Math.PI) / 180); }
    if (!corner) return;
    for (let k = 0; k < SEG; k++) lines.push(...pt((k / SEG) * Math.PI * 2, q[0], q[1]), ...pt(((k + 1) / SEG) * Math.PI * 2, q[0], q[1]));
  });
  return { kind, positions: Float32Array.from(pos), lines: Float32Array.from(lines), moving: Float32Array.from(mv), movingLines: Float32Array.from(mvl) };
}

/** What is kept of a region's mesh for the frames that follow: its triangles facing outward, and its sharp edges (found once for a mesh). */
const regionMemo = new WeakMap<object, { soup: Float32Array; edges: Float32Array }>();
function regionParts(m: { vertices: Float32Array; triangles: Uint32Array }): { soup: Float32Array; edges: Float32Array } {
  const hit = regionMemo.get(m);
  if (hit) return hit;
  const [v, t] = [m.vertices, m.triangles];
  const nt = Math.floor(t.length / 3);
  let vol = 0;
  for (let i = 0; i < nt; i++) {
    const [a, b, c] = [t[3 * i]! * 3, t[3 * i + 1]! * 3, t[3 * i + 2]! * 3];
    vol += v[a]! * (v[b + 1]! * v[c + 2]! - v[b + 2]! * v[c + 1]!) + v[a + 1]! * (v[b + 2]! * v[c]! - v[b]! * v[c + 2]!) + v[a + 2]! * (v[b]! * v[c + 1]! - v[b + 1]! * v[c]!);
  }
  const flip = vol < 0; // (outward facing: the sum of the signed volumes of the pieces from the origin is positive)
  const soup = new Float32Array(nt * 9);
  const normals: Vec3[] = [];
  for (let i = 0; i < nt; i++) {
    const ids = flip ? [t[3 * i]!, t[3 * i + 2]!, t[3 * i + 1]!] : [t[3 * i]!, t[3 * i + 1]!, t[3 * i + 2]!];
    ids.forEach((q, k) => { soup[9 * i + 3 * k] = v[3 * q]!; soup[9 * i + 3 * k + 1] = v[3 * q + 1]!; soup[9 * i + 3 * k + 2] = v[3 * q + 2]!; });
    const [ux, uy, uz, wx, wy, wz] = [soup[9 * i + 3]! - soup[9 * i]!, soup[9 * i + 4]! - soup[9 * i + 1]!, soup[9 * i + 5]! - soup[9 * i + 2]!, soup[9 * i + 6]! - soup[9 * i]!, soup[9 * i + 7]! - soup[9 * i + 1]!, soup[9 * i + 8]! - soup[9 * i + 2]!];
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, l = Math.hypot(nx, ny, nz) || 1;
    normals.push([nx / l, ny / l, nz / l]);
  }
  const at = (i: number) => `${Math.round(soup[i]! * KEY)},${Math.round(soup[i + 1]! * KEY)},${Math.round(soup[i + 2]! * KEY)}`;
  const sides = new Map<string, { a: number; b: number; ns: Vec3[] }>();
  for (let i = 0; i < nt; i++) for (const [x, y] of [[0, 3], [3, 6], [6, 0]] as const) {
    const [ka, kb] = [at(9 * i + x), at(9 * i + y)];
    if (ka === kb) continue;
    const k = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
    const e = sides.get(k) ?? { a: 9 * i + x, b: 9 * i + y, ns: [] };
    e.ns.push(normals[i]!);
    sides.set(k, e);
  }
  const out: number[] = [];
  for (const e of sides.values()) {
    const sharp = e.ns.length !== 2 || e.ns[0]![0] * e.ns[1]![0] + e.ns[0]![1] * e.ns[1]![1] + e.ns[0]![2] * e.ns[1]![2] < 0.866; // (an edge one triangle has, or a corner of more than 30 degrees; the seams of a round wall's strips are not lines)
    if (sharp) out.push(soup[e.a]!, soup[e.a + 1]!, soup[e.a + 2]!, soup[e.b]!, soup[e.b + 1]!, soup[e.b + 2]!);
  }
  const r = { soup, edges: new Float32Array(out) };
  regionMemo.set(m, r);
  return r;
}

/**
 * The tool of a pull from the kernel's region of it at a far reach (`dec_tool_region`): the region as it is, to be clipped at `value` along the face's normal from a point `c` of the face. The outline of the cut is found here (the section
 * of the region's triangles by the plane); the cap itself is drawn by the view.
 */
export function regionTool(m: { vertices: Float32Array; triangles: Uint32Array }, n: Vec3, c: Vec3, value: number): ToolShape {
  const { soup, edges } = regionParts(m);
  const d = n[0] * c[0] + n[1] * c[1] + n[2] * c[2] + value;
  const sec: number[] = [];
  const s = (i: number) => n[0] * soup[i]! + n[1] * soup[i + 1]! + n[2] * soup[i + 2]! - d;
  for (let i = 0; i + 8 < soup.length; i += 9) {
    const ds = [s(i), s(i + 3), s(i + 6)];
    const up = ds.map((x) => x > 0);
    if (up[0] === up[1] && up[1] === up[2]) continue;
    const pts: number[] = [];
    for (const [a, b] of [[0, 1], [1, 2], [2, 0]] as const) {
      if (up[a] === up[b]) continue;
      const k = ds[a]! / (ds[a]! - ds[b]!);
      for (let q = 0; q < 3; q++) pts.push(soup[i + 3 * a + q]! + (soup[i + 3 * b + q]! - soup[i + 3 * a + q]!) * k);
    }
    if (pts.length === 6) sec.push(...pts);
  }
  return { kind: "add", positions: soup, lines: edges, moving: new Float32Array(0), movingLines: new Float32Array(sec), clip: { n, d } };
}

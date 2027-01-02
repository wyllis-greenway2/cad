// Mesh to CAD, piece by piece (`dec_mesh_to_cad`): a mesh that no one builder explains is taken apart. Read now: a turned body, and the pieces standing off it that join it at two places (a handle,
// a loop, a bridge), each a section swept along a path of lines and arcs in one plane. A piece of any other kind makes this builder give nothing.
import type { Frame, Knobs, Mesh, Recipe, Side, Sweep, V2, V3 } from "./types.ts";
import { turnAxis } from "./global.ts";
import { fitOutline, profileAbout, sliceAt } from "./outline.ts";
import { prepared, nearestOn, type Prepared } from "./prepare.ts";
import { perfect } from "./perfect.ts";
import { turnedOf } from "./revolve.ts";
import { sweepRings } from "./tessellate.ts";

const add = (a: V3, b: V3, k = 1): V3 => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** The turned body as most of its half cuts have it, and the connected groups of triangles standing off it, the largest first. */
function split(m: Prepared): { frame: Frame; profile: V2[]; tol: number; pieces: number[][] } | null {
  const ax = turnAxis(m, { share: 0 });
  if (!ax) return null;
  const prof = profileAbout(m, ax.frame);
  if (!prof) return null;
  const { o, z } = ax.frame, { P, T: I, nt } = m, loop: [number, number][] = prof.loop;
  const rh = (x: number, y: number, w: number): V2 => { const dx = x - o[0], dy = y - o[1], dz = w - o[2], h = dx * z[0] + dy * z[1] + dz * z[2]; return [Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - h * h)), h]; };
  const dist = (p: V2) => { let d = Infinity; for (let i = 0; i < loop.length; i++) { const a = loop[i]!, b = loop[(i + 1) % loop.length]!; if (a[0] < 1e-9 && b[0] < 1e-9) continue; const ux = b[0] - a[0], uy = b[1] - a[1], l = ux * ux + uy * uy, t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * ux + (p[1] - a[1]) * uy) / l)) : 0; d = Math.min(d, Math.hypot(p[0] - a[0] - t * ux, p[1] - a[1] - t * uy)); } return d; };
  const tol = 0.008 * m.size, off = new Uint8Array(nt);
  const d = new Float64Array(m.nv);
  for (let v = 0; v < m.nv; v++) d[v] = dist(rh(P[3 * v]!, P[3 * v + 1]!, P[3 * v + 2]!));
  for (let t = 0; t < nt; t++) off[t] = (d[I[3 * t]!]! + d[I[3 * t + 1]!]! + d[I[3 * t + 2]!]!) / 3 > tol ? 1 : 0;
  // connected groups of the triangles that stand off
  const seen = new Uint8Array(nt), pieces: number[][] = [];
  for (let s = 0; s < nt; s++) {
    if (!off[s] || seen[s]) continue;
    const group = [s]; seen[s] = 1;
    for (let i = 0; i < group.length; i++) for (let k = 0; k < 3; k++) { const u = m.adj[3 * group[i]! + k]!; if (u >= 0 && off[u] && !seen[u]) { seen[u] = 1; group.push(u); } }
    pieces.push(group);
  }
  return { frame: ax.frame, profile: loop, tol, pieces: pieces.sort((a, b) => b.length - a.length) };
}

/** A piece standing off the body: how many places it joins at, and with two, the middles of its rings from one to the other. */
function tube(m: Prepared, group: number[], steps = 24): { rings: number; stations: V3[] } {
  const { P, T } = m, mine = new Uint8Array(m.nt);
  for (const t of group) mine[t] = 1;
  // the open edges of the piece (where it was cut from the body), chained into rings
  const edges: [number, number][] = [];
  for (const t of group) for (let e = 0; e < 3; e++) { const u = m.adj[3 * t + e]!; if (u >= 0 && !mine[u]) edges.push([T[3 * t + e]!, T[3 * t + ((e + 1) % 3)]!]); }
  const at = new Map<number, number[]>();
  for (const [a, b] of edges) { (at.get(a) ?? at.set(a, []).get(a)!).push(b); (at.get(b) ?? at.set(b, []).get(b)!).push(a); }
  const done = new Set<number>(), rings: number[][] = [];
  for (const s of at.keys()) if (!done.has(s)) { const ring = [s]; done.add(s); for (let i = 0; i < ring.length; i++) for (const n of at.get(ring[i]!)!) if (!done.has(n)) { done.add(n); ring.push(n); } rings.push(ring); }
  rings.sort((a, b) => b.length - a.length);
  const nb = new Map<number, Set<number>>();
  for (const t of group) for (let e = 0; e < 3; e++) { const a = T[3 * t + e]!, b = T[3 * t + ((e + 1) % 3)]!; (nb.get(a) ?? nb.set(a, new Set()).get(a)!).add(b); (nb.get(b) ?? nb.set(b, new Set()).get(b)!).add(a); }
  const len = (a: number, b: number) => Math.hypot(P[3 * a]! - P[3 * b]!, P[3 * a + 1]! - P[3 * b + 1]!, P[3 * a + 2]! - P[3 * b + 2]!);
  const from = (ring: number[]) => { // distance over the surface from a ring (Dijkstra with a binary heap)
    const d = new Map<number, number>(), heap: [number, number][] = [];
    const push = (k: number, v: number) => { heap.push([k, v]); for (let i = heap.length - 1; i > 0;) { const p = (i - 1) >> 1; if (heap[p]![0] <= heap[i]![0]) break; [heap[p], heap[i]] = [heap[i]!, heap[p]!]; i = p; } };
    const pop = () => { const top = heap[0]!, last = heap.pop()!; if (heap.length) { heap[0] = last; for (let i = 0;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1]![0] < heap[c]![0]) c++; if (heap[i]![0] <= heap[c]![0]) break; [heap[i], heap[c]] = [heap[c]!, heap[i]!]; i = c; } } return top; };
    for (const v of ring) { d.set(v, 0); push(0, v); }
    while (heap.length) { const [k, v] = pop(); if (k > d.get(v)!) continue; for (const n of nb.get(v) ?? []) { const g = k + len(v, n); if (g < (d.get(n) ?? Infinity)) { d.set(n, g); push(g, n); } } }
    return d;
  };
  if (rings.length < 2 || rings[1]!.length < 5) return { rings: rings.filter((r) => r.length >= 5).length, stations: [] };
  const a = from(rings[0]!), b = from(rings[1]!), s = new Map<number, number>();
  for (const v of nb.keys()) { const x = a.get(v), y = b.get(v); if (x !== undefined && y !== undefined && x + y > 0) s.set(v, x / (x + y)); }
  // the level lines of s: each is a ring round the piece; its middle is a point of the path
  const stations: V3[] = [];
  for (let k = 0; k <= steps; k++) {
    const level = 0.08 + (0.84 * k) / steps, c: V3 = [0, 0, 0]; // (the ends are left out: a piece flares where it grows out of the body)
    let total = 0;
    for (const t of group) {
      const cut: number[][] = [];
      for (let e = 0; e < 3; e++) { const i = T[3 * t + e]!, j = T[3 * t + ((e + 1) % 3)]!, u = s.get(i)! - level, v = s.get(j)! - level; if (u < 0 !== v < 0) { const f = u / (u - v); cut.push([0, 1, 2].map((q) => P[3 * i + q]! + f * (P[3 * j + q]! - P[3 * i + q]!))); } }
      if (cut.length === 2) { const l = Math.hypot(...cut[0]!.map((x, q) => x - cut[1]![q]!)); total += l; for (let q = 0; q < 3; q++) c[q]! += (l * (cut[0]![q]! + cut[1]![q]!)) / 2; }
    }
    if (total > 0) stations.push([c[0] / total, c[1] / total, c[2] / total]);
  }
  return { rings: rings.filter((r) => r.length >= 5).length, stations };
}

/** The outline turned into triangles, to be read and made perfect as a mesh with nothing standing off it. */
function spun(frame: Frame, loop: V2[]): Mesh {
  const n = 72, step = Math.max(1, Math.ceil(loop.length / 400)), pts = loop.filter((_, i) => i % step === 0), v: number[] = [], t: number[] = [];
  for (const [r, h] of pts) for (let k = 0; k < n; k++) { const a = (2 * Math.PI * k) / n; v.push(...add(add(add(frame.o, frame.x, r * Math.cos(a)), frame.y, r * Math.sin(a)), frame.z, h)); }
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    if (pts[i]![0] < 1e-9 && pts[j]![0] < 1e-9) continue;
    for (let k = 0; k < n; k++) { const l = (k + 1) % n; t.push(i * n + k, i * n + l, j * n + l, i * n + k, j * n + l, j * n + k); }
  }
  return { vertices: v, triangles: t };
}

const inside = (loop: V2[], p: V2): boolean => { let on = false; for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) { const a = loop[i]!, b = loop[j]!; if (a[1] > p[1] !== b[1] > p[1] && p[0] < a[0] + ((p[1] - a[1]) / (b[1] - a[1])) * (b[0] - a[0])) on = !on; } return on; };

/** The arc that leaves `a` the way `t` and comes to `b`, and the way it arrives (a line when it hardly turns). */
function arcTo(a: V2, t: V2, b: V2): { side: Side; out: V2 } {
  const cx = b[0] - a[0], cy = b[1] - a[1], chord = Math.hypot(cx, cy) || 1, turn = Math.atan2(t[0] * cy - t[1] * cx, t[0] * cx + t[1] * cy); // (half the angle the arc turns through)
  const c = Math.cos(turn), s = Math.sin(turn), out: V2 = [(c * cx - s * cy) / chord, (s * cx + c * cy) / chord];
  return { out, side: Math.abs(turn) < 1e-3 ? { kind: "line", to: b } : { kind: "arc", to: b, bulge: -Math.tan(turn / 2) / 2 } };
}

/** How far a point stands from the arc (or line) from `a` to `side.to`. */
function offSide(a: V2, side: Side, p: V2): number {
  const b = side.to, cx = b[0] - a[0], cy = b[1] - a[1], chord = Math.hypot(cx, cy) || 1, along = Math.max(0, Math.min(1, ((p[0] - a[0]) * cx + (p[1] - a[1]) * cy) / (chord * chord)));
  if (side.kind !== "arc") return Math.hypot(p[0] - a[0] - along * cx, p[1] - a[1] - along * cy);
  const h = side.bulge * chord, R = (chord * chord) / (8 * h) + h / 2, ox = (a[0] + b[0]) / 2 - (cy / chord) * (h - R), oy = (a[1] + b[1]) / 2 + (cx / chord) * (h - R);
  return Math.abs(Math.hypot(p[0] - ox, p[1] - oy) - Math.abs(R));
}

/** Arcs and lines along the points with no corner anywhere: a pair of arcs from one point to another that leaves and arrives the way the points run there, split further only where that stands off them. */
function smoothPath(raw: V2[], tol: number): { sides: Side[]; startT: V2; endT: V2 } {
  const p = raw.map((q, i): V2 => (i && i < raw.length - 1 ? [(raw[i - 1]![0] + 2 * q[0] + raw[i + 1]![0]) / 4, (raw[i - 1]![1] + 2 * q[1] + raw[i + 1]![1]) / 4] : q));
  const n = p.length, way = (i: number): V2 => { const a = p[Math.max(0, i - 2)]!, b = p[Math.min(n - 1, i + 2)]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  const sides: Side[] = [];
  const span = (i: number, j: number): void => {
    const a = p[i]!, b = p[j]!, t1 = way(i), t2 = way(j), vx = b[0] - a[0], vy = b[1] - a[1], vt = vx * (t1[0] + t2[0]) + vy * (t1[1] + t2[1]), k = 2 * (1 - (t1[0] * t2[0] + t1[1] * t2[1])), vv = vx * vx + vy * vy;
    const d = k > 1e-9 ? (-vt + Math.sqrt(vt * vt + k * vv)) / k : vv / (4 * (vx * t2[0] + vy * t2[1]) || 1);
    const joint: V2 = [(a[0] + b[0] + d * (t1[0] - t2[0])) / 2, (a[1] + b[1] + d * (t1[1] - t2[1])) / 2], one = arcTo(a, t1, joint), two = arcTo(joint, one.out, b);
    let off = 0;
    for (let q = i + 1; q < j; q++) off = Math.max(off, Math.min(offSide(a, one.side, p[q]!), offSide(joint, two.side, p[q]!)));
    if (off > tol && j - i > 4) { const m = (i + j) >> 1; span(i, m); span(m, j); return; }
    sides.push(one.side, two.side);
  };
  span(0, n - 1);
  return { sides, startT: way(0), endT: way(n - 1) };
}

/** A piece joined at two places as a section swept along a path; null when it is not that. */
function sweptOf(m: Prepared, group: number[], body: { frame: Frame; profile: V2[] }, k: Knobs): Sweep | null {
  const got = tube(m, group);
  if (got.rings !== 2 || got.stations.length < 12) return null;
  const pts = got.stations, mid = pts.reduce((a, p) => add(a, p, 1 / pts.length), [0, 0, 0] as V3);
  // the plane of the path: the direction the points vary least along
  const cov = [0, 1, 2].map((i) => [0, 1, 2].map((j) => pts.reduce((a, p) => a + (p[i]! - mid[i]!) * (p[j]! - mid[j]!), 0))), tr = cov[0]![0]! + cov[1]![1]! + cov[2]![2]!;
  let n: V3 = unit([0.3, 0.5, 0.8]);
  for (let it = 0; it < 500; it++) n = unit([0, 1, 2].map((i) => tr * n[i]! - (cov[i]![0]! * n[0] + cov[i]![1]! * n[1] + cov[i]![2]! * n[2])) as V3);
  const tol = 0.005 * m.size;
  if (pts.some((p) => Math.abs(dot(sub(p, mid), n)) > 3 * tol)) return null; // (a path that leaves its plane is not drawn yet)
  const px = unit(sub(sub(pts[pts.length - 1]!, pts[0]!), add([0, 0, 0], n, dot(sub(pts[pts.length - 1]!, pts[0]!), n)))), py = cross(n, px);
  const flat: V2[] = pts.map((p) => [dot(sub(p, mid), px), dot(sub(p, mid), py)]);
  const path = smoothPath(flat, tol), startT = path.startT;
  if (!path.sides.length) return null;
  // both ends carried straight on into the body, so the two join
  const into = (from: V2, t: V2): V2 | null => {
    for (let d = 0.5; d < 0.25 * m.size; d += 0.5) {
      const q: V2 = [from[0] + d * t[0], from[1] + d * t[1]], x = sub(add(add(mid, px, q[0]), py, q[1]), body.frame.o), h = dot(x, body.frame.z);
      if (inside(body.profile, [Math.sqrt(Math.max(0, dot(x, x) - h * h)), h])) return [q[0] + 0.012 * m.size * t[0], q[1] + 0.012 * m.size * t[1]];
    }
    return null;
  };
  const head = into(flat[0]!, [-startT[0], -startT[1]]), tail = into(flat[flat.length - 1]!, path.endT);
  if (!head || !tail) return null;
  const sides: Side[] = [{ kind: "line", to: flat[0]! }, ...path.sides, { kind: "line", to: tail }];
  // the section: the mesh cut square to the path half way along, drawn again at the path's start
  const h = Math.floor(pts.length / 2), along = unit(sub(pts[h + 1]!, pts[h - 1]!)), z = unit(add(along, n, -dot(along, n))), at = add(mid, add(add([0, 0, 0], px, flat[h]![0]), py, flat[h]![1]));
  const cut = sliceAt(m, { o: at, x: n, y: cross(z, n), z }, 0).map((l) => ({ l, d: Math.hypot(l.reduce((a, p) => a + p[0], 0) / l.length, l.reduce((a, p) => a + p[1], 0) / l.length) })).sort((a, b) => a.d - b.d)[0];
  if (!cut || cut.d > 0.05 * m.size || cut.l.length < 8) return null;
  const outline = fitOutline(cut.l, { within: Math.max(k.within, tol / 2), angle: k.angle, detail: k.detail }).outline;
  const z0 = unit(add(add([0, 0, 0], px, startT[0]), py, startT[1]));
  return { section: { frame: { o: add(add(mid, px, head[0]), py, head[1]), x: n, y: cross(z0, n), z: z0 }, outline }, path: { frame: { o: mid, x: px, y: py, z: n }, start: head, sides } };
}

/** The blend at a swept piece's joins, read from the mesh: where the sharp sweep meets the body, the scan stands off that corner by about 0.4 of the blend's radius (two faces square to each other). */
function blendOf(m: Prepared, sweep: Sweep, body: { frame: Frame; profile: V2[] }): Sweep["fillet"] {
  const { points, n, stations } = sweepRings(sweep, 0.05), near = nearestOn(m), f = body.frame;
  const inBody = (p: V3): boolean => { const d = sub(p, f.o), h = dot(d, f.z); return inside(body.profile, [Math.sqrt(Math.max(0, dot(d, d) - h * h)), h]); };
  const ends: V3[][] = [[], []], off: number[] = [];
  for (let k = 0; k < n; k++) for (const [end, from, step] of [[0, 0, 1], [1, stations - 1, -1]] as const) {
    for (let i = from; i + step >= 0 && i + step < stations; i += step) {
      let a = points[i * n + k]!, b = points[(i + step) * n + k]!;
      if (!inBody(a) || inBody(b)) continue;
      for (let r = 0; r < 20; r++) { const c = add(a, sub(b, a), 0.5); if (inBody(c)) a = c; else b = c; }
      ends[end]!.push(a); off.push(near(a[0], a[1], a[2]).d);
      break;
    }
  }
  if (ends.some((e) => e.length < n / 2)) return undefined;
  const radius = Math.round(2 * (off.sort((a, b) => a - b)[off.length >> 1]! / 0.414)) / 2;
  if (!(radius >= 0.5)) return undefined;
  return { radius, joins: ends.map((e) => { const at = e.reduce((a, p) => add(a, p, 1 / e.length), [0, 0, 0] as V3); return { at, reach: 1.15 * Math.max(...e.map((p) => Math.hypot(...sub(p, at)))) }; }) };
}

/** The mesh as a turned body with swept pieces; null when it is not that. */
export function piecesOf(m: Prepared, k: Knobs): Recipe | null {
  const parts = split(m);
  if (!parts) return null;
  const pieces = parts.pieces.filter((g) => g.length >= 0.005 * m.nt);
  if (!pieces.length || pieces.length > 4) return null;
  // (most of the surface must be the body's: otherwise there is no body, only a mesh that happens to have an axis)
  if (pieces.reduce((a, g) => a + g.reduce((s, t) => s + m.ta[t]!, 0), 0) > 0.4 * m.area) return null;
  const sweeps: Sweep[] = [];
  for (const g of pieces) { const s = sweptOf(m, g, parts, k); if (!s) return null; sweeps.push({ ...s, fillet: blendOf(m, s, parts) }); }
  const clean = prepared(spun(parts.frame, parts.profile)), body = turnedOf(clean, k);
  if (!body) return null;
  const made = perfect(body.recipe, clean, k).recipe;
  return made.kind === "revolve" ? { ...made, sweeps } : null;
}

// Mesh to CAD, piece by piece (`dec_mesh_to_cad`): a mesh that no one builder explains is taken apart. Read now: a turned body, and the pieces standing off it that join it at two places (a handle,
// a loop, a bridge), each a section swept along a path of lines and arcs in one plane. A piece of any other kind makes this builder give nothing.
import type { Frame, Knobs, Mesh, Recipe, Side, Sweep, Turn, V2, V3 } from "./types.ts";
import { turnAxis } from "./global.ts";
import { fitOutline, profileAbout, sliceAt } from "./outline.ts";
import { prepared, nearestOn, type Prepared } from "./prepare.ts";
import { perfect } from "./perfect.ts";
import { turnedOf } from "./revolve.ts";
import { prismFit } from "./prism.ts";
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
function tube(m: Prepared, group: number[], steps = 24): { rings: number; ring: V3[]; stations: V3[] } {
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
  if (rings.length < 2 || rings[1]!.length < 5) return { rings: rings.filter((r) => r.length >= 5).length, ring: (rings[0] ?? []).map((v): V3 => [P[3 * v]!, P[3 * v + 1]!, P[3 * v + 2]!]), stations: [] };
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
  return { rings: rings.filter((r) => r.length >= 5).length, ring: [], stations };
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

/** Whether a point lies in the body. */
type Inside = (p: V3) => boolean;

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
function sweptOf(m: Prepared, got: { rings: number; stations: V3[] }, inBody: Inside, k: Knobs): Sweep | null {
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
    for (let d = Math.max(0.5, 0.004 * m.size); d < 0.25 * m.size; d += Math.max(0.5, 0.004 * m.size)) {
      const q: V2 = [from[0] + d * t[0], from[1] + d * t[1]];
      if (inBody(add(add(mid, px, q[0]), py, q[1]))) return [q[0] + 0.012 * m.size * t[0], q[1] + 0.012 * m.size * t[1]];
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

/** The blend at a piece's joins, read from the mesh: where the piece's sharp surface (rings of points along it) meets the body, the scan stands off that corner by about 0.4 of the blend's radius
 * (two faces square to each other). `ends`: 2 for a piece that joins at both, 1 for one whose first ring is the buried one. */
function blendOf(m: Prepared, { points, n, stations }: { points: V3[]; n: number; stations: number }, ends: 1 | 2, inBody: Inside): Sweep["fillet"] {
  const near = nearestOn(m);
  const met: V3[][] = [[], []], off: number[] = [];
  for (let k = 0; k < n; k++) for (const [end, from, step] of ([[0, 0, 1], [1, stations - 1, -1]] as const).slice(0, ends)) {
    for (let i = from; i + step >= 0 && i + step < stations; i += step) {
      let a = points[i * n + k]!, b = points[(i + step) * n + k]!;
      if (!inBody(a) || inBody(b)) continue;
      for (let r = 0; r < 20; r++) { const c = add(a, sub(b, a), 0.5); if (inBody(c)) a = c; else b = c; }
      met[end]!.push(a); off.push(near(a[0], a[1], a[2]).d);
      break;
    }
  }
  const joins = met.slice(0, ends);
  if (joins.some((e) => e.length < n / 2)) return undefined;
  const radius = Math.round(2 * (off.sort((a, b) => a - b)[off.length >> 1]! / 0.414)) / 2;
  if (!(radius >= 0.5)) return undefined;
  return { radius, joins: joins.map((e) => { const at = e.reduce((a, p) => add(a, p, 1 / e.length), [0, 0, 0] as V3); return { at, reach: 1.15 * Math.max(...e.map((p) => Math.hypot(...sub(p, at)))) }; }) };
}

/** The points of a line of [radius, height] that are needed to stay within `tol` of it. */
function thinned(p: V2[], tol: number): V2[] {
  if (p.length < 3) return p;
  const a = p[0]!, b = p[p.length - 1]!, ux = b[0] - a[0], uy = b[1] - a[1], l = Math.hypot(ux, uy) || 1;
  let far = 0, at = 0;
  for (let i = 1; i < p.length - 1; i++) { const d = Math.abs((p[i]![0] - a[0]) * uy - (p[i]![1] - a[1]) * ux) / l; if (d > far) { far = d; at = i; } }
  return far <= tol ? [a, b] : [...thinned(p.slice(0, at + 1), tol), ...thinned(p.slice(at), tol).slice(1)];
}

/** A piece that joins the body at one place and runs straight out from it: round (even tapering) as a turn about its own axis, of one section all along as a straight sweep; null when it is neither. */
function endOf(m: Prepared, group: number[], ring: V3[], inBody: Inside): { turn: Turn } | { sweep: Sweep } | null {
  if (ring.length < 5) return null;
  const { P, T, tn, ta } = m, foot = ring.reduce((a, p) => add(a, p, 1 / ring.length), [0, 0, 0] as V3);
  const corners = [...new Set(group.flatMap((t) => [T[3 * t]!, T[3 * t + 1]!, T[3 * t + 2]!]))].map((v): V3 => [P[3 * v]!, P[3 * v + 1]!, P[3 * v + 2]!]);
  const byFar = corners.map((p) => ({ p, d: Math.hypot(...sub(p, foot)) })).sort((a, b) => b.d - a.d).slice(0, Math.ceil(corners.length / 20));
  let d = unit(sub(byFar.reduce((a, q) => add(a, q.p, 1 / byFar.length), [0, 0, 0] as V3), foot));
  // the axis's direction: every normal of a round or straight side makes the same angle with it (its caps, facing along it, are left out)
  for (let round = 0; round < 3; round++) {
    const side = group.filter((t) => Math.abs(tn[3 * t]! * d[0] + tn[3 * t + 1]! * d[1] + tn[3 * t + 2]! * d[2]) < 0.6), all = side.reduce((a, t) => a + ta[t]!, 0);
    if (side.length < 20) return null;
    const mean = [0, 1, 2].map((i) => side.reduce((a, t) => a + ta[t]! * tn[3 * t + i]!, 0) / all);
    const cov = [0, 1, 2].map((i) => [0, 1, 2].map((j) => side.reduce((a, t) => a + ta[t]! * (tn[3 * t + i]! - mean[i]!) * (tn[3 * t + j]! - mean[j]!), 0)));
    const tr = cov[0]![0]! + cov[1]![1]! + cov[2]![2]!;
    for (let it = 0; it < 200; it++) d = unit([0, 1, 2].map((i) => tr * d[i]! - (cov[i]![0]! * d[0] + cov[i]![1]! * d[1] + cov[i]![2]! * d[2])) as V3);
  }
  const along = (p: V3): number => dot(sub(p, foot), d), from = Math.max(...ring.map(along)), tip = Math.max(...corners.map(along)), length = tip - from;
  if (!(length > 0.03 * m.size)) return null;
  const x = unit(cross(d, Math.abs(d[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])), y = cross(d, x), frame = { o: foot, x, y, z: d };
  const cuts: { h: number; c: V2; r: number; uneven: number; loop: V2[] }[] = [];
  for (const share of [0.05, 0.15, 0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.85, 0.92, 0.97]) {
    const h = from + share * length;
    const got = sliceAt(m, frame, h).map((l) => {
      // (the middle and the area of the loop as a flat figure: its points need not be evenly spaced)
      let area = 0, cx = 0, cy = 0;
      for (let i = 0, j = l.length - 1; i < l.length; j = i++) { const w = l[j]![0] * l[i]![1] - l[i]![0] * l[j]![1]; area += w / 2; cx += (w * (l[i]![0] + l[j]![0])) / 6; cy += (w * (l[i]![1] + l[j]![1])) / 6; }
      return { l, area, c: [cx / (area || 1), cy / (area || 1)] as V2 };
    }).filter((l) => l.area > 0).sort((a, b) => Math.hypot(...a.c) - Math.hypot(...b.c))[0];
    if (!got || Math.hypot(...got.c) > 0.08 * m.size) continue;
    const radii = got.l.map((p) => Math.hypot(p[0] - got.c[0], p[1] - got.c[1])), mean = radii.reduce((a, r) => a + r, 0) / radii.length;
    cuts.push({ h, c: got.c, r: Math.sqrt(got.area / Math.PI), uneven: Math.sqrt(radii.reduce((a, r) => a + (r - mean) ** 2, 0) / radii.length) / mean, loop: got.l });
  }
  if (cuts.length < 6) return null;
  const core = cuts.slice(1, -2), c: V2 = [core.reduce((a, q) => a + q.c[0], 0) / core.length, core.reduce((a, q) => a + q.c[1], 0) / core.length];
  if (core.some((q) => Math.hypot(q.c[0] - c[0], q.c[1] - c[1]) > 0.02 * m.size)) return null; // (a piece that bends)
  const axis = add(add(foot, x, c[0]), y, c[1]), widest = Math.max(...cuts.map((q) => q.r));
  // the foot carried back until the whole end is inside the body
  let start: number | null = null;
  for (let h = from, step = Math.max(0.5, 0.004 * m.size); h > from - 0.35 * m.size; h -= step) if (Array.from({ length: 24 }, (_, i) => add(add(add(axis, d, h), x, cuts[0]!.r * Math.cos((i * Math.PI) / 12)), y, cuts[0]!.r * Math.sin((i * Math.PI) / 12))).every(inBody)) { start = h - step; break; }
  if (start === null) return null;
  if (core.every((q) => q.uneven < 0.06)) {
    const side = thinned([...cuts.map((q): V2 => [q.r, q.h]), [cuts[cuts.length - 1]!.r, tip]], 0.004 * m.size);
    const pts: V2[] = [[cuts[0]!.r, start], ...side, [0, tip], [0, start]];
    const profile = { start: [0, start] as V2, sides: pts.map((to): Side => ({ kind: "line", to })) };
    const placed = { o: axis, x, y, z: d }, n = 48, points: V3[] = [];
    const rows: V2[] = [[cuts[0]!.r, start], ...side];
    for (const [r, h] of rows) for (let k = 0; k < n; k++) { const a = (2 * Math.PI * k) / n; points.push(add(add(add(axis, d, h), x, r * Math.cos(a)), y, r * Math.sin(a))); }
    return { turn: { frame: placed, profile, fillet: blendOf(m, { points, n, stations: rows.length }, 1, inBody) } };
  }
  const mid = core[core.length >> 1]!;
  if (core.some((q) => Math.abs(q.r - mid.r) > 0.08 * widest)) return null;
  const outline = fitOutline(mid.loop.map((p): V2 => [p[0] - mid.c[0], p[1] - mid.c[1]]), { within: 0.003 * m.size, angle: 3, detail: 0.01 * m.size }).outline;
  // (the section's frame: the path's plane normal is x here, as a swept piece has it)
  const sweep: Sweep = { section: { frame: { o: add(axis, d, start), x, y, z: d }, outline }, path: { frame: { o: axis, x: d, y: cross(x, d), z: x }, start: [start, 0], sides: [{ kind: "line", to: [tip, 0] }] } };
  const rings = sweepRings(sweep, Math.max(0.1, 1e-3 * m.size));
  return { sweep: { ...sweep, fillet: blendOf(m, rings, 1, inBody) } };
}

/** The most of the surface a piece that cannot be read may be, and the part still be offered. */
const SMALL = 0.06;

/** Each piece read by itself, against the body it stands on; null for one that cannot be. */
function readPiece(m: Prepared, group: number[], inBody: Inside, k: Knobs): { turn: Turn } | { sweep: Sweep } | null {
  const got = tube(m, group);
  if (got.rings === 1) return endOf(m, group, got.ring, inBody);
  const s = sweptOf(m, got, inBody, k);
  return s && { sweep: { ...s, fillet: blendOf(m, sweepRings(s, Math.max(0.05, 4e-4 * m.size)), 2, inBody) } };
}

const areaOfGroup = (m: Prepared, g: number[]): number => g.reduce((s, t) => s + m.ta[t]!, 0);

/** A turned body with the pieces standing off it; null when it is not that. */
function onTurned(m: Prepared, k: Knobs): Recipe | null {
  const parts = split(m);
  if (!parts) return null;
  const pieces = parts.pieces.filter((g) => g.length >= 0.005 * m.nt);
  if (!pieces.length || pieces.length > 8) return null;
  // (most of the surface must be the body's: otherwise there is no body, only a mesh that happens to have an axis)
  if (pieces.reduce((a, g) => a + areaOfGroup(m, g), 0) > 0.4 * m.area) return null;
  // (an outline that comes up to the axis has no hole there: a corner left a hair off it would make a needle of a hole right through)
  const reaches = parts.profile.some((p) => p[0] < 1e-9), near = (p: V2): V2 => (reaches && p[0] < 0.006 * m.size ? [0, p[1]] : p);
  parts.profile = parts.profile.map(near);
  const f = parts.frame;
  const inBody: Inside = (p) => { const d = sub(p, f.o), h = dot(d, f.z); return inside(parts.profile, [Math.sqrt(Math.max(0, dot(d, d) - h * h)), h]); };
  const sweeps: Sweep[] = [], turns: Turn[] = [];
  for (const g of pieces) {
    const got = readPiece(m, g, inBody, k);
    // (a small patch that is no piece that can be read, a blemish of a scan, is left to the body; whether the part is then near enough is the measuring's to say)
    if (!got) { if (areaOfGroup(m, g) > SMALL * m.area) return null; continue; }
    if ("turn" in got) turns.push(got.turn); else sweeps.push(got.sweep);
  }
  const clean = prepared(spun(parts.frame, parts.profile)), body = turnedOf(clean, k);
  if (!body) return null;
  const made = perfect(body.recipe, clean, k).recipe;
  if (made.kind !== "revolve") return null;
  const profile = { start: near(made.profile.start), sides: made.profile.sides.map((x) => ({ ...x, to: near(x.to) })) };
  return { ...made, profile, ...(sweeps.length ? { sweeps } : {}), ...(turns.length ? { turns } : {}) };
}

/** The large flat faces: the direction each faces and how far along it lies, the largest first. */
function flatFaces(m: Prepared, tol: number): { n: V3; d: number; area: number }[] {
  const { tn, ta, tc, nt } = m, normal = (t: number): V3 => [tn[3 * t]!, tn[3 * t + 1]!, tn[3 * t + 2]!], middle = (t: number): V3 => [tc[3 * t]!, tc[3 * t + 1]!, tc[3 * t + 2]!];
  const bins = new Map<string, { sum: V3; area: number }>();
  for (let t = 0; t < nt; t++) { const n = normal(t), key = n.map((v) => Math.round(v * 5)).join(), b = bins.get(key) ?? { sum: [0, 0, 0] as V3, area: 0 }; b.sum = add(b.sum, n, ta[t]!); b.area += ta[t]!; bins.set(key, b); }
  const faces: { n: V3; d: number; area: number }[] = [];
  for (const b of [...bins.values()].sort((a, b) => b.area - a.area).slice(0, 40)) {
    let n = unit(b.sum);
    if (faces.some((f) => dot(f.n, n) > 0.94)) continue;
    let near: number[] = [];
    for (let round = 0; round < 2; round++) { near = []; let sum: V3 = [0, 0, 0]; for (let t = 0; t < nt; t++) if (dot(normal(t), n) > 0.97) { near.push(t); sum = add(sum, normal(t), ta[t]!); } if (!near.length) break; n = unit(sum); }
    const at = new Map<number, { area: number; sum: number }>();
    for (const t of near) { const d = dot(middle(t), n), key = Math.round(d / tol), s = at.get(key) ?? { area: 0, sum: 0 }; s.area += ta[t]!; s.sum += d * ta[t]!; at.set(key, s); }
    for (const [key] of at) {
      const three = [at.get(key - 1), at.get(key), at.get(key + 1)], area = three.reduce((a, s) => a + (s?.area ?? 0), 0);
      if (area < 0.05 * m.area || (at.get(key)!.area < (three[0]?.area ?? 0)) || (at.get(key)!.area <= (three[2]?.area ?? -1))) continue;
      faces.push({ n, d: three.reduce((a, s) => a + (s?.sum ?? 0), 0) / area, area });
    }
  }
  return faces.sort((a, b) => b.area - a.area);
}

/** The mesh with the pieces cut off and each place they stood closed flat on its face. */
function without(m: Prepared, cut: { group: number[]; n: V3; d: number }[]): Mesh {
  const { P, T, adj, nt } = m, v = Array.from(P), gone = new Uint8Array(nt), t: number[] = [];
  for (const c of cut) for (const x of c.group) gone[x] = 1;
  for (let x = 0; x < nt; x++) if (!gone[x]) t.push(T[3 * x]!, T[3 * x + 1]!, T[3 * x + 2]!);
  for (const { group, n, d } of cut) {
    const edges: [number, number][] = [];
    for (const x of group) for (let e = 0; e < 3; e++) { const u = adj[3 * x + e]!; if (u >= 0 && !gone[u]) edges.push([T[3 * x + e]!, T[3 * x + ((e + 1) % 3)]!]); }
    const root = new Map<number, number>(), find = (a: number): number => { while ((root.get(a) ?? a) !== a) a = root.get(a)!; return a; };
    for (const [a, b] of edges) root.set(find(a), find(b));
    const rings = new Map<number, [number, number][]>();
    for (const e of edges) { const r = find(e[0]); (rings.get(r) ?? rings.set(r, []).get(r)!).push(e); }
    for (const ring of rings.values()) {
      const mid: V3 = [0, 0, 0];
      for (const [a] of ring) {
        const off = P[3 * a]! * n[0] + P[3 * a + 1]! * n[1] + P[3 * a + 2]! * n[2] - d;
        for (let q = 0; q < 3; q++) { v[3 * a + q] = P[3 * a + q]! - off * n[q]!; mid[q]! += v[3 * a + q]! / ring.length; }
      }
      const c = v.length / 3;
      v.push(...mid);
      for (const [a, b] of ring) t.push(a, b, c);
    }
  }
  return { vertices: v, triangles: t };
}

/** A body of any kind with pieces standing proud of its large flat faces (bosses, pulls, ribs' ends): they are cut off, the faces closed, and what is left is read by the pulled builder. */
function onFlat(m: Prepared, k: Knobs): Recipe | null {
  const tol = Math.max(0.006 * m.size, 3 * m.noise), used = new Uint8Array(m.nt), cut: { group: number[]; n: V3; d: number }[] = [];
  for (const face of flatFaces(m, tol)) {
    const { P, T, adj, nt } = m, over = (v: number): number => P[3 * v]! * face.n[0] + P[3 * v + 1]! * face.n[1] + P[3 * v + 2]! * face.n[2] - face.d;
    const proud = new Uint8Array(nt), seen = new Uint8Array(nt);
    for (let t = 0; t < nt; t++) proud[t] = !used[t] && (over(T[3 * t]!) + over(T[3 * t + 1]!) + over(T[3 * t + 2]!)) / 3 > tol ? 1 : 0;
    for (let s = 0; s < nt; s++) {
      if (!proud[s] || seen[s]) continue;
      const group = [s]; seen[s] = 1;
      let low = true; // (all round its foot it comes down to the face)
      for (let i = 0; i < group.length; i++) for (let e = 0; e < 3; e++) {
        const t = group[i]!, u = adj[3 * t + e]!;
        if (u >= 0 && proud[u]) { if (!seen[u]) { seen[u] = 1; group.push(u); } }
        else if (u < 0 || over(T[3 * t + e]!) > 3 * tol) low = false;
      }
      if (!low || group.length < 0.005 * nt || areaOfGroup(m, group) > 0.35 * m.area) continue;
      for (const t of group) used[t] = 1;
      cut.push({ group, n: face.n, d: face.d });
    }
  }
  if (!cut.length || cut.length > 8) return null;
  const sweeps: Sweep[] = [], turns: Turn[] = [], read: typeof cut = [];
  for (const c of cut) {
    const inBody: Inside = (p) => dot(p, c.n) < c.d, got = readPiece(m, c.group, inBody, k);
    if (!got) continue; // (left on the body, for its builder to make what it can of it)
    const flat = <X extends { fillet?: Sweep["fillet"] }>(x: X): X => (x.fillet ? { ...x, fillet: { ...x.fillet, joins: x.fillet.joins.map((j) => ({ ...j, n: c.n })) } } : x);
    if ("turn" in got) turns.push(flat(got.turn)); else sweeps.push(flat(got.sweep));
    read.push(c);
  }
  if (!read.length) return null;
  const rest = prepared(without(m, read));
  // (a pulled body only: a turned one is `onTurned`'s, whose test of what is inside is the body itself, not the plane of a face, which a narrow flat strip on a round side would pass for)
  const pulled = prismFit(rest, k);
  if (!pulled) return null;
  const made = perfect(pulled.recipe, rest, k).recipe;
  return made.kind === "prism" ? { ...made, ...(sweeps.length ? { sweeps } : {}), ...(turns.length ? { turns } : {}) } : null;
}

/** The mesh taken apart in the ways known: each gives a recipe of a body with pieces, or nothing. */
export function piecesOf(m: Prepared, k: Knobs): Recipe[] {
  return [onTurned, onFlat].flatMap((way) => { try { return way(m, k) ?? []; } catch { return []; } });
}

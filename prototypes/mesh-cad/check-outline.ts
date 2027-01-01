// A self-check of app/src/meshcad/compiler/outline.ts on outlines and meshes made here, whose truth is known. Run: node prototypes/mesh-cad/check-outline.ts
// It prints what was measured; nothing here is a gate.
import { isRing, type V2, type V3, type Loop, type Outline, type Side, type Mesh, type Frame } from "../../app/src/meshcad/compiler/types.ts";
import { rng, bell, fromFrame, unit, cross } from "../../app/src/meshcad/compiler/kit.ts";
import { prepared, type Prepared } from "../../app/src/meshcad/compiler/prepare.ts";
import { fitOutline, distToOutline, flatten, arcOf, outlineNoise, sliceAt, nest, regionsOf, profileAbout } from "../../app/src/meshcad/compiler/outline.ts";

const TAU = 2 * Math.PI;
const f = (x: number, d = 3): string => (Number.isFinite(x) ? x.toFixed(d) : "  -  ");
const clock = (): number => Number(process.hrtime.bigint()) / 1e6;

// ---------- true outlines ----------
const line = (to: V2): Side => ({ kind: "line", to });
/** An arc side from `from` to `to` about `c`, counterclockwise or not. */
function arc(from: V2, to: V2, c: V2, ccw: boolean): Side {
  let sw = (Math.atan2(to[1] - c[1], to[0] - c[0]) - Math.atan2(from[1] - c[1], from[0] - c[0])) * (ccw ? 1 : -1);
  sw -= TAU * Math.floor(sw / TAU);
  return { kind: "arc", to, bulge: (ccw ? -1 : 1) * Math.tan(sw / 4) / 2 };
}
const poly = (p: V2[]): Loop => ({ start: p[0]!, sides: [...p.slice(1), p[0]!].map(line) });
function roundedRect(w: number, h: number, r: number): Loop {
  const a = w / 2, b = h / 2, p: V2[] = [[a - r, -b], [a, -b + r], [a, b - r], [a - r, b], [-a + r, b], [-a, b - r], [-a, -b + r], [-a + r, -b]];
  const c: V2[] = [[a - r, -b + r], [a - r, b - r], [-a + r, b - r], [-a + r, -b + r]];
  return { start: p[7]!, sides: [line(p[0]!), arc(p[0]!, p[1]!, c[0]!, true), line(p[2]!), arc(p[2]!, p[3]!, c[1]!, true), line(p[4]!), arc(p[4]!, p[5]!, c[2]!, true), line(p[6]!), arc(p[6]!, p[7]!, c[3]!, true)] };
}
function slot(l: number, r: number): Loop {
  const a = l / 2 - r, p: V2[] = [[-a, -r], [a, -r], [a, r], [-a, r]];
  return { start: p[0]!, sides: [line(p[1]!), arc(p[1]!, p[2]!, [a, 0], true), line(p[3]!), arc(p[3]!, p[0]!, [-a, 0], true)] };
}
function dShape(r: number, x: number): Loop {
  const y = Math.sqrt(r * r - x * x), a: V2 = [x, y], b: V2 = [x, -y];
  return { start: a, sides: [arc(a, b, [0, 0], true), line(a)] };
}
function key(): Loop {
  const R = 10, fr = 3, hw = 4, cx = Math.sqrt((R + fr) ** 2 - (hw + fr) ** 2), k = R / (R + fr), up: V2 = [cx * k, (hw + fr) * k], dn: V2 = [up[0], -up[1]];
  return { start: up, sides: [arc(up, dn, [0, 0], true), arc(dn, [cx, -hw], [cx, -hw - fr], false), line([35, -hw]), line([35, hw]), line([cx, hw]), arc([cx, hw], up, [cx, hw + fr], false)] };
}
function gear(teeth: number, ro: number, ri: number): Loop {
  const p: V2[] = [], pitch = TAU / teeth;
  for (let t = 0; t < teeth; t++) for (const [r, a] of [[ri, 0.05], [ro, 0.3], [ro, 0.55], [ri, 0.8]] as const) p.push([r * Math.cos((t + a) * pitch), r * Math.sin((t + a) * pitch)]);
  return poly(p);
}
function ellipse(a: number, b: number): Loop {
  const p: V2[] = [];
  for (let k = 0; k < 720; k++) p.push([a * Math.cos((k * TAU) / 720), b * Math.sin((k * TAU) / 720)]);
  return poly(p);
}

interface Case { name: string; truth: Outline; sides: number; kinds: string; free?: boolean }
const cases: Case[] = [
  { name: "rectangle 40x25", truth: poly([[-20, -12.5], [20, -12.5], [20, 12.5], [-20, 12.5]]), sides: 4, kinds: "4L" },
  { name: "rounded rect r5", truth: roundedRect(40, 25, 5), sides: 8, kinds: "4L4A" },
  { name: "slot 40x12", truth: slot(40, 6), sides: 4, kinds: "2L2A" },
  { name: "hexagon R15", truth: poly([0, 1, 2, 3, 4, 5].map((k): V2 => [15 * Math.cos(k * TAU / 6 + 0.2), 15 * Math.sin(k * TAU / 6 + 0.2)])), sides: 6, kinds: "6L" },
  { name: "D shape r12", truth: dShape(12, 8), sides: 2, kinds: "1L1A" },
  { name: "L shape", truth: poly([[0, 0], [30, 0], [30, 12], [12, 12], [12, 35], [0, 35]]), sides: 6, kinds: "6L" },
  { name: "key (tangent arcs)", truth: key(), sides: 6, kinds: "3L3A" },
  { name: "circle r12", truth: { c: [3, -2], r: 12 }, sides: 1, kinds: "ring" },
  { name: "ellipse 20x12", truth: ellipse(20, 12), sides: 1, kinds: "curve", free: true },
  { name: "gear 8 teeth", truth: gear(8, 25, 18), sides: 32, kinds: "32L" },
  { name: "gear 12 fine teeth", truth: gear(12, 20, 16), sides: 48, kinds: "48L" },
];

// ---------- a scan of an outline: corners rounded, points every 0.3 mm, noise ----------
/** The outline as dense points, side by side; corners that turn more than 20 degrees are rounded with radius `r` (less where a side is too short for it). */
function scanOf(o: Outline, r: number, noise: number, seed: number): V2[] {
  const random = rng(seed), gauss = bell(random);
  let dense: V2[];
  if (isRing(o) || r <= 0) dense = flatten(o, 1e-4);
  else {
    const sidesPts: V2[][] = [];
    let from = o.start;
    for (const s of o.sides) { sidesPts.push(flatten({ start: from, sides: [s] }, 1e-4)); from = s.to; }
    const S = sidesPts.length, lens = sidesPts.map((p) => { let l = 0; for (let k = 0; k + 1 < p.length; k++) l += Math.hypot(p[k + 1]![0] - p[k]![0], p[k + 1]![1] - p[k]![1]); return l; });
    const cutA = new Array<number>(S).fill(0), cutB = new Array<number>(S).fill(0), rad = new Array<number>(S).fill(0); // (how much each side loses at its start and end; the radius at its start corner)
    for (let k = 0; k < S; k++) {
      const A = sidesPts[(k + S - 1) % S]!, B = sidesPts[k]!, a0 = A[A.length - 2]!, v = B[0]!, b1 = B[1]!;
      const turn = Math.abs(Math.atan2((v[0] - a0[0]) * (b1[1] - v[1]) - (v[1] - a0[1]) * (b1[0] - v[0]), (v[0] - a0[0]) * (b1[0] - v[0]) + (v[1] - a0[1]) * (b1[1] - v[1])));
      if (turn < 0.35) continue;
      const T = Math.min(r * Math.tan(turn / 2), 0.45 * lens[(k + S - 1) % S]!, 0.45 * lens[k]!);
      cutB[(k + S - 1) % S] = T; cutA[k] = T; rad[k] = T / Math.tan(turn / 2);
    }
    const along = (p: V2[], s: number): { q: V2; k: number } => { let l = 0; for (let k = 0; k + 1 < p.length; k++) { const d = Math.hypot(p[k + 1]![0] - p[k]![0], p[k + 1]![1] - p[k]![1]); if (l + d >= s) { const t = d > 0 ? (s - l) / d : 0; return { q: [p[k]![0] + t * (p[k + 1]![0] - p[k]![0]), p[k]![1] + t * (p[k + 1]![1] - p[k]![1])], k }; } l += d; } return { q: p[p.length - 1]!, k: p.length - 2 }; };
    dense = [];
    for (let k = 0; k < S; k++) {
      const A = sidesPts[(k + S - 1) % S]!, B = sidesPts[k]!;
      if (cutA[k]! > 0) { // the round at the start corner of side k
        const pa = along(A, lens[(k + S - 1) % S]! - cutB[(k + S - 1) % S]!), pb = along(B, cutA[k]!), da = unit([A[pa.k + 1]![0] - A[pa.k]![0], A[pa.k + 1]![1] - A[pa.k]![1], 0]);
        const ex = pb.q[0] - pa.q[0], ey = pb.q[1] - pa.q[1], side = da[0] * ey - da[1] * ex > 0 ? 1 : -1, nx = -da[1] * side, ny = da[0] * side, rho = (ex * ex + ey * ey) / (2 * (ex * nx + ey * ny));
        const c: V2 = [pa.q[0] + nx * rho, pa.q[1] + ny * rho], a0 = Math.atan2(pa.q[1] - c[1], pa.q[0] - c[0]);
        let sw = (Math.atan2(pb.q[1] - c[1], pb.q[0] - c[0]) - a0) * side;
        sw -= TAU * Math.floor(sw / TAU);
        for (let q = 0; q <= 24; q++) dense.push([c[0] + rho * Math.cos(a0 + (side * sw * q) / 24), c[1] + rho * Math.sin(a0 + (side * sw * q) / 24)]);
      }
      const s0 = cutA[k]!, s1 = lens[k]! - cutB[k]!;
      let l = 0;
      for (let q = 0; q < B.length; q++) { if (q > 0) l += Math.hypot(B[q]![0] - B[q - 1]![0], B[q]![1] - B[q - 1]![1]); if ((cutA[k]! > 0 ? l > s0 + 1e-9 : true) && l < s1 - 1e-9) dense.push(B[q]!); }
    }
  }
  // points every 0.3 mm from somewhere along it, then the noise
  let total = 0;
  for (let k = 0; k < dense.length; k++) { const a = dense[k]!, b = dense[(k + 1) % dense.length]!; total += Math.hypot(b[0] - a[0], b[1] - a[1]); }
  const n = Math.round(total / 0.3), out: V2[] = [], off = random() * total;
  let k = 0, at = 0;
  for (let i = 0; i < n; i++) {
    const s = (off + (i * total) / n) % total;
    if (i > 0 && s < (off + ((i - 1) * total) / n) % total) { k = 0; at = 0; }
    for (;;) { const a = dense[k]!, b = dense[(k + 1) % dense.length]!, d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (at + d >= s || k === dense.length - 1) { const t = d > 0 ? Math.min(1, (s - at) / d) : 0; out.push([a[0] + t * (b[0] - a[0]) + noise * gauss(), a[1] + t * (b[1] - a[1]) + noise * gauss()]); break; } at += d; k++; }
  }
  return out;
}

const kindsOf = (o: Outline): string => { if (isRing(o)) return "ring"; const n = { line: 0, arc: 0, curve: 0 }; for (const s of o.sides) n[s.kind]++; return (n.line ? n.line + "L" : "") + (n.arc ? n.arc + "A" : "") + (n.curve ? n.curve + "C" : ""); };
const between = (a: Outline, b: Outline): number => { let w = 0; for (const p of flatten(a, 0.002)) w = Math.max(w, distToOutline(b, p)); return w; };
/** The corners of an outline that turn more than 20 degrees; its arcs as (middle point, radius). */
function marks(o: Outline): { corners: V2[]; arcs: { mid: V2; r: number }[] } {
  const corners: V2[] = [], arcs: { mid: V2; r: number }[] = [];
  if (isRing(o)) return { corners, arcs };
  const S = o.sides.length, ends: V2[] = [o.start, ...o.sides.map((s) => s.to)], dirs: { a: V2; b: V2 }[] = [];
  for (let k = 0; k < S; k++) {
    const s = o.sides[k]!, from = ends[k]!, pl = flatten({ start: from, sides: [s] }, 1e-4);
    dirs.push({ a: [pl[1]![0] - pl[0]![0], pl[1]![1] - pl[0]![1]], b: [pl[pl.length - 1]![0] - pl[pl.length - 2]![0], pl[pl.length - 1]![1] - pl[pl.length - 2]![1]] });
    if (s.kind === "arc") { const g = arcOf(from, s.to, s.bulge); arcs.push({ mid: [g.c[0] + g.r * Math.cos(g.a0 + g.sweep / 2), g.c[1] + g.r * Math.sin(g.a0 + g.sweep / 2)], r: g.r }); }
  }
  for (let k = 0; k < S; k++) { const p = dirs[(k + S - 1) % S]!.b, q = dirs[k]!.a; if (Math.abs(Math.atan2(p[0] * q[1] - p[1] * q[0], p[0] * q[0] + p[1] * q[1])) > 0.35) corners.push(ends[k]!); }
  return { corners, arcs };
}

/** Sides without length, and places where the outline crosses itself. */
function faults(o: Outline): number {
  if (isRing(o)) return o.r > 0 ? 0 : 1;
  let bad = 0, from = o.start;
  for (const s of o.sides) { if (Math.hypot(s.to[0] - from[0], s.to[1] - from[1]) < 1e-6 && !(s.kind === "curve" && o.sides.length === 1)) bad++; from = s.to; }
  const last = o.sides[o.sides.length - 1]!.to;
  if (last[0] !== o.start[0] || last[1] !== o.start[1]) bad++;
  const pl = flatten(o, 0.02), m = pl.length;
  for (let i = 0; i < m; i++) for (let j = i + 2; j < m; j++) {
    if (i === 0 && j === m - 1) continue;
    const a = pl[i]!, b = pl[(i + 1) % m]!, c = pl[j]!, d = pl[(j + 1) % m]!, side = (p: V2, q: V2, r: V2): number => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) bad++;
  }
  return bad;
}
let faulty = 0;
console.log("== fitOutline: points every 0.3 mm; within = max(0.05, 2.5 noise), angle 3, detail 1 ==");
console.log("shape               noise round | sides(true) kinds      | maxdist  corner(max mean)  radius err  | noise est  rms    worst  free  ms");
let good = 0, all = 0;
for (const c of cases) for (const round of [0, 1.5]) for (const noise of [0, 0.1, 0.3]) {
  const pts = scanOf(c.truth, round, noise, 11 + all), t0 = clock();
  const r = fitOutline(pts, { within: Math.max(0.05, 2.5 * noise), angle: 3, detail: 1 }), ms = clock() - t0, o = r.outline;
  const tm = marks(c.truth), fm = marks(o), maxd = Math.max(between(o, c.truth), between(c.truth, o));
  let cmax = 0, cmean = 0;
  for (const v of tm.corners) { let d = Infinity; for (const q of fm.corners) d = Math.min(d, Math.hypot(q[0] - v[0], q[1] - v[1])); if (!isRing(o)) for (const q of [o.start, ...o.sides.map((s) => s.to)]) d = Math.min(d, Math.hypot(q[0] - v[0], q[1] - v[1])); cmax = Math.max(cmax, d); cmean += d / tm.corners.length; }
  let rerr = 0, missing = 0;
  for (const a of tm.arcs) { let best = Infinity, br = NaN; for (const q of fm.arcs) { const d = Math.hypot(q.mid[0] - a.mid[0], q.mid[1] - a.mid[1]); if (d < best) { best = d; br = q.r; } } if (best > a.r) missing++; else rerr = Math.max(rerr, Math.abs(br - a.r)); }
  if (isRing(c.truth)) rerr = isRing(o) ? Math.max(Math.abs(o.r - c.truth.r), Math.hypot(o.c[0] - c.truth.c[0], o.c[1] - c.truth.c[1])) : NaN;
  const n = isRing(o) ? 1 : o.sides.length, ok = c.free ? r.free > 0.5 : n === c.sides && kindsOf(o) === c.kinds;
  all++; if (ok) good++;
  if (faults(o)) faulty++;
  console.log(`${c.name.padEnd(19)} ${f(noise, 1)}   ${f(round, 1)}  | ${String(n).padStart(3)} (${String(c.sides).padStart(2)}) ${ok ? "ok " : "NO "} ${kindsOf(o).padEnd(10)} | ${f(maxd).padStart(7)}  ${tm.corners.length ? f(cmax) + " " + f(cmean) : "  -     -  "}      ${tm.arcs.length || isRing(c.truth) ? f(rerr) + (missing ? ` (${missing} lost)` : "") : "  -  "}     | ${f(outlineNoise(pts))}    ${f(r.rms)}  ${f(r.worst)}  ${f(r.free, 2)}  ${f(ms, 0)}`);
}
console.log(`structure right (sides and kinds as the truth): ${good} of ${all}`);
console.log(`outlines with a side without length, not closed, or crossing themselves: ${faulty} of ${all}`);

// ---------- meshes ----------
const frame: Frame = (() => { const z = unit([0.3, -0.5, 0.8]), x = unit(cross([0, 1, 0], z)); return { o: [12, -7, 30], x, y: cross(z, x), z }; })();
/** A mesh from rings of points: ring k joined to ring k + 1, each ring closed. Points are given in the frame and put in the world. */
function skin(rings: V3[][], out: { v: number[]; t: number[] }): void {
  const base = out.v.length / 3, n = rings[0]!.length;
  for (const ring of rings) for (const p of ring) out.v.push(...fromFrame(frame, p));
  for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < n; i++) { const a = base + k * n + i, b = base + k * n + ((i + 1) % n), c = a + n, d = b + n; out.t.push(a, b, c, b, d, c); }
}
/** The mesh with its corners moved by noise (after welding, so seams stay shut). */
function rough(mesh: Mesh, noise: number, seed: number): Prepared {
  const m = prepared(mesh);
  if (!noise) return m;
  const g = bell(rng(seed)), v = Array.from(m.P, (x) => x + noise * g());
  return prepared({ vertices: v, triangles: Array.from(m.T) });
}
/** A block 40 x 30 x 20 with a hole of radius 6 right through along z at (5, 2). */
function blockWithHole(): Mesh {
  const out = { v: [] as number[], t: [] as number[] }, n = 240, c: V2 = [5, 2], rect = flatten(poly([[-20, -15], [20, -15], [20, 15], [-20, 15]]), 1);
  const outer: V2[] = [], inner: V2[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i * TAU) / n, dx = Math.cos(a), dy = Math.sin(a);
    let t = Infinity;
    for (let k = 0; k < rect.length; k++) { const p = rect[k]!, q = rect[(k + 1) % rect.length]!, ex = q[0] - p[0], ey = q[1] - p[1], den = dx * ey - dy * ex; if (Math.abs(den) < 1e-12) continue; const s = ((p[0] - c[0]) * ey - (p[1] - c[1]) * ex) / den, u = ((p[0] - c[0]) * dy - (p[1] - c[1]) * dx) / den; if (s > 0 && u >= -1e-9 && u <= 1 + 1e-9) t = Math.min(t, s); }
    outer.push([c[0] + t * dx, c[1] + t * dy]); inner.push([c[0] + 6 * dx, c[1] + 6 * dy]);
  }
  const rings: V3[][] = [], zs = 20, rs = 14;
  for (let k = 0; k <= zs; k++) rings.push(inner.map((p): V3 => [p[0], p[1], 20 - (20 * k) / zs])); // down the hole
  for (let k = 1; k <= rs; k++) rings.push(inner.map((p, i): V3 => [p[0] + (outer[i]![0] - p[0]) * k / rs, p[1] + (outer[i]![1] - p[1]) * k / rs, 0])); // the bottom
  for (let k = 1; k <= zs; k++) rings.push(outer.map((p): V3 => [p[0], p[1], (20 * k) / zs])); // up the outside
  for (let k = 1; k <= rs; k++) rings.push(inner.map((p, i): V3 => [outer[i]![0] + (p[0] - outer[i]![0]) * k / rs, outer[i]![1] + (p[1] - outer[i]![1]) * k / rs, 20])); // the top
  skin(rings, out);
  return { vertices: out.v, triangles: out.t };
}
/** A half outline [r, h] turned about z, `seg` steps round. */
function turned(profile: V2[], seg: number, grain: number): Mesh {
  const out = { v: [] as number[], t: [] as number[] }, dense: V2[] = [];
  for (let k = 0; k < profile.length; k++) { const a = profile[k]!, b = profile[(k + 1) % profile.length]!, n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / grain)); if (a[0] === 0 && b[0] === 0) continue; for (let q = 0; q < n; q++) dense.push([a[0] + ((b[0] - a[0]) * q) / n, a[1] + ((b[1] - a[1]) * q) / n]); if (b[0] === 0) dense.push(b); }
  const rings: V3[][] = [];
  const shut = profile.every((p) => p[0] > 0);
  for (let i = 0; i <= seg; i++) { const a = (i * TAU) / seg; rings.push((shut ? [...dense, dense[0]!] : dense).map((p): V3 => [p[0] * Math.cos(a), p[0] * Math.sin(a), p[1]])); }
  // (rings here run along the outline; the skin joins ring to ring round the axis, so its "closed ring" joins the outline's last point to its first)
  const base = out.v.length / 3, n = rings[0]!.length;
  for (const ring of rings) for (const p of ring) out.v.push(...fromFrame(frame, p));
  for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i + 1 < n; i++) { const a = base + k * n + i, b = a + 1, c = a + n, d = c + 1; out.t.push(a, c, b, b, c, d); }
  return { vertices: out.v, triangles: out.t };
}

console.log("\n== odds ==");
{
  const o32 = fitOutline(flatten({ c: [0, 0], r: 10 }, 10).length ? Array.from({ length: 32 }, (_, k): V2 => [10 * Math.cos(k * TAU / 32), 10 * Math.sin(k * TAU / 32)]) : [], { within: 0.05, angle: 3, detail: 1 }).outline;
  console.log(`a circle r10 as 32 exact corners (chord height 0.048): ${kindsOf(o32)}${isRing(o32) ? ` r ${f(o32.r, 4)}` : ""}`);
  const o4 = fitOutline([[0, 0], [30, 0], [30, 20], [0, 20]], { within: 0.05, angle: 3, detail: 1 }).outline;
  console.log(`a rectangle as its 4 corners: ${kindsOf(o4)}, corners ${isRing(o4) ? "" : [o4.start, ...o4.sides.slice(0, -1).map((s) => s.to)].map((p) => `(${f(p[0], 4)}, ${f(p[1], 4)})`).join(" ")}`);
  const cw = fitOutline(scanOf(cases[1]!.truth, 0, 0.1, 5).reverse(), { within: 0.25, angle: 3, detail: 1 }).outline;
  console.log(`a clockwise line of points comes out counterclockwise: ${isRing(cw) ? "ring" : kindsOf(cw) + ", area sign " + Math.sign(flatten(cw, 0.1).reduce((s, p, i, a) => s + a[(i + a.length - 1) % a.length]![0] * p[1] - p[0] * a[(i + a.length - 1) % a.length]![1], 0))}`);
  // an open line: half of the slot (a line, half a turn, a line)
  const open: V2[] = [], g = bell(rng(9));
  for (let x = -14; x < 14; x += 0.3) open.push([x + 0.1 * g(), -6 + 0.1 * g()]);
  for (let a = -Math.PI / 2; a < Math.PI / 2; a += 0.05) open.push([14 + 6 * Math.cos(a) + 0.1 * g(), 6 * Math.sin(a) + 0.1 * g()]);
  for (let x = 14; x > -14; x -= 0.3) open.push([x + 0.1 * g(), 6 + 0.1 * g()]);
  const ro = fitOutline(open, { within: 0.25, angle: 3, detail: 1, closed: false }), oo = ro.outline;
  console.log(`an open line (line, half turn r6, line; noise 0.1): ${kindsOf(oo)}, rms ${f(ro.rms)}, ends ${isRing(oo) ? "" : `(${f(oo.start[0], 2)}, ${f(oo.start[1], 2)}) to (${f(oo.sides[oo.sides.length - 1]!.to[0], 2)}, ${f(oo.sides[oo.sides.length - 1]!.to[1], 2)})`}, radius ${isRing(oo) ? "" : marks(oo).arcs.map((a) => f(a.r)).join(" ")}`);
  const noCurves = fitOutline(scanOf(cases[8]!.truth, 0, 0, 5), { within: 0.05, angle: 3, detail: 1, curves: false });
  console.log(`the ellipse with curves off: ${kindsOf(noCurves.outline)}, worst ${f(noCurves.worst)}`);
  // a long noisy outline: 6000 points
  const big = scanOf(roundedRect(400, 250, 30), 0, 0.3, 5), t0 = clock(), rb = fitOutline(big, { within: 0.75, angle: 3, detail: 1 });
  console.log(`a rounded rectangle 400 x 250 r30, ${big.length} points, noise 0.3: ${kindsOf(rb.outline)}, ${f(clock() - t0, 0)} ms, radius errors ${marks(rb.outline).arcs.map((a) => f(a.r - 30)).join(" ")}`);
}
console.log("\n== sliceAt + regionsOf: block 40x30x20 with a hole r6 right through at (5, 2), tilted in space ==");
{
  const mesh = blockWithHole(), truthOuter = poly([[-20, -15], [20, -15], [20, 15], [-20, 15]]), truthHole: Outline = { c: [5, 2], r: 6 };
  for (const noise of [0, 0.1, 0.3]) {
    const m = rough(mesh, noise, 5), t0 = clock(), loops = sliceAt(m, frame, 9.3), t1 = clock();
    const areas = loops.map((l) => { let s = 0; for (let i = 0, j = l.length - 1; i < l.length; j = i++) s += l[j]![0] * l[i]![1] - l[i]![0] * l[j]![1]; return s / 2; });
    const regions = regionsOf(loops, { within: Math.max(0.05, 2.5 * noise), angle: 3, detail: 1 }), t2 = clock(), g = regions[0];
    const exact = sliceAt(m, frame, 10); // (a plane through a ring of corners when there is no noise)
    console.log(`noise ${f(noise, 1)}: tris ${m.nt}, mesh noise ${f(m.noise)}; loops ${loops.length} (areas ${areas.map((a) => f(a, 1)).join(", ")}; true 1200.0, -113.1), at z = 10 exactly: ${exact.length} loops; slice ${f(t1 - t0, 1)} ms, fit ${f(t2 - t1, 0)} ms`);
    if (g) console.log(`   regions ${regions.length}: outer ${kindsOf(g.outer)} maxdist ${f(Math.max(between(g.outer, truthOuter), between(truthOuter, g.outer)))}; holes ${g.holes.length}: ${g.holes.map((h) => kindsOf(h) + (isRing(h) ? ` r err ${f(h.r - 6)} centre err ${f(Math.hypot(h.c[0] - 5, h.c[1] - 2))}` : ` maxdist ${f(between(h, truthHole))}`)).join("; ")}`);
  }
  console.log(`   nest of 3 loops one in another: ${nest([flatten({ c: [0, 0], r: 10 }, 0.1), flatten({ c: [1, 0], r: 5 }, 0.1).reverse(), flatten({ c: [1, 1], r: 2 }, 0.1)]).map((g) => `outer + ${g.holes.length} holes`).join(" | ")}`);
}

console.log("\n== profileAbout: turned parts, tilted in space ==");
{
  const parts: { name: string; profile: V2[]; sides: number }[] = [
    { name: "stepped shaft with bore", profile: [[4, 0], [15, 0], [15, 10], [10, 10], [10, 30], [4, 30]], sides: 6 },
    { name: "cup", profile: [[0, 0], [20, 0], [20, 30], [17, 30], [17, 4], [0, 4]], sides: 6 },
    { name: "cup, 50k triangles", profile: [[0, 0], [20, 0], [20, 30], [17, 30], [17, 4], [0, 4]], sides: 6 },
  ];
  for (const part of parts) for (const noise of [0, 0.1, 0.3]) {
    const big = part.name.includes("50k"), m = rough(turned(part.profile, big ? 210 : 120, big ? 0.85 : 1), noise, 3), truth = poly(part.profile), t0 = clock(), r = profileAbout(m, frame), t1 = clock();
    if (!r) { console.log(`${part.name} noise ${f(noise, 1)}: null`); continue; }
    const asLoop = poly(r.loop), fit = fitOutline(r.loop, { within: Math.max(0.05, 1.5 * noise), angle: 3, detail: 1 }), t2 = clock();
    let onAxis = 0;
    for (const p of r.loop) if (p[0] === 0) onAxis++;
    console.log(`${part.name.padEnd(24)} noise ${f(noise, 1)}: tris ${m.nt}; loop ${r.loop.length} pts (${onAxis} on the axis), maxdist to truth ${f(Math.max(between(asLoop, truth), between(truth, asLoop)))}, rms ${f(Math.sqrt(r.loop.reduce((s, p) => s + distToOutline(truth, p) ** 2, 0) / r.loop.length))}, spread ${f(r.spread)}, ${f(t1 - t0, 0)} ms | fitted: ${kindsOf(fit.outline)} (true ${part.sides}L) maxdist ${f(Math.max(between(fit.outline, truth), between(truth, fit.outline)))}, ${f(t2 - t1, 0)} ms`);
  }
  // a part that is not turned: the block
  const r = profileAbout(prepared(blockWithHole()), frame);
  console.log(`the block (not turned): spread ${r ? f(r.spread) : "null"}`);
}

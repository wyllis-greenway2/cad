// A self-check of app/src/meshcad/compiler/kit.ts and prepare.ts on meshes made here, whose truth is known. Run: node prototypes/mesh-cad/check-kit.ts
// It prints what was measured; nothing here is a gate.
import type { Mesh, V3, Shape } from "../../app/src/meshcad/compiler/types.ts";
import * as K from "../../app/src/meshcad/compiler/kit.ts";
import { prepared, nearestOn, samples, fitOf, smoothedNormals, type Prepared } from "../../app/src/meshcad/compiler/prepare.ts";

const deg = 180 / Math.PI, TAU = 2 * Math.PI;
const f = (x: number, d = 4): string => (Number.isFinite(x) ? x.toFixed(d) : String(x));
const clock = (): number => Number(process.hrtime.bigint()) / 1e6;

// ---------- meshes with known truth ----------
/** A sheet of nu by nv squares over (u, v) in 0..1, each cut in two. Sheets are joined by welding. */
function sheet(out: { v: number[]; t: number[] }, nu: number, nv: number, at: (u: number, v: number) => V3, flip = false): void {
  const base = out.v.length / 3;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) out.v.push(...at(i / nu, j / nv));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    if (flip) out.t.push(a, c, b, b, c, d); else out.t.push(a, b, c, b, d, c);
  }
}
const done = (o: { v: number[]; t: number[] }): Mesh => ({ vertices: o.v, triangles: o.t });
function box(sx: number, sy: number, sz: number, n: number): Mesh {
  const o = { v: [] as number[], t: [] as number[] };
  sheet(o, n, n, (u, v) => [u * sx, v * sy, 0], true); sheet(o, n, n, (u, v) => [u * sx, v * sy, sz]);
  sheet(o, n, n, (u, v) => [u * sx, 0, v * sz]); sheet(o, n, n, (u, v) => [u * sx, sy, v * sz], true);
  sheet(o, n, n, (u, v) => [0, u * sy, v * sz], true); sheet(o, n, n, (u, v) => [sx, u * sy, v * sz]);
  return done(o);
}
function cylinder(r: number, h: number, seg: number, rings: number, capRings: number, arc = TAU): Mesh {
  const o = { v: [] as number[], t: [] as number[] };
  sheet(o, seg, rings, (u, v) => [r * Math.cos(u * arc), r * Math.sin(u * arc), v * h]);
  if (capRings > 0) {
    sheet(o, seg, capRings, (u, v) => [v * r * Math.cos(u * arc), v * r * Math.sin(u * arc), h], true);
    sheet(o, seg, capRings, (u, v) => [v * r * Math.cos(u * arc), v * r * Math.sin(u * arc), 0]);
  }
  return done(o);
}
function sphere(r: number, seg: number, rings: number, arcU = TAU, v0 = 0, v1 = 1): Mesh {
  const o = { v: [] as number[], t: [] as number[] };
  sheet(o, seg, rings, (u, v) => { const th = (v0 + (v1 - v0) * v) * Math.PI, ph = u * arcU; return [r * Math.sin(th) * Math.cos(ph), r * Math.sin(th) * Math.sin(ph), -r * Math.cos(th)]; });
  return done(o);
}
/** A cone's side from radius r0 at z 0 to r1 at z h. */
function cone(r0: number, r1: number, h: number, seg: number, rings: number, arc = TAU, caps = false): Mesh {
  const o = { v: [] as number[], t: [] as number[] };
  sheet(o, seg, rings, (u, v) => { const r = r0 + (r1 - r0) * v; return [r * Math.cos(u * arc), r * Math.sin(u * arc), v * h]; });
  if (caps) {
    const k = Math.max(1, Math.round(rings / 2));
    sheet(o, seg, k, (u, v) => [v * r1 * Math.cos(u * arc), v * r1 * Math.sin(u * arc), h], true);
    sheet(o, seg, k, (u, v) => [v * r0 * Math.cos(u * arc), v * r0 * Math.sin(u * arc), 0]);
  }
  return done(o);
}
function torus(R: number, r: number, nu: number, nv: number, arcU = TAU, arcV = TAU): Mesh {
  const o = { v: [] as number[], t: [] as number[] };
  sheet(o, nu, nv, (u, v) => { const ph = u * arcU, th = v * arcV, w = R + r * Math.cos(th); return [w * Math.cos(ph), w * Math.sin(ph), r * Math.sin(th)]; });
  return done(o);
}
/** The mesh turned and moved (so that no test is helped by the world's axes), its corners then shaken by noise of spread s. */
function placed(mesh: Mesh, s: number, seed: number, move = true): { m: Prepared; at: (p: V3) => V3; dir: (p: V3) => V3 } {
  const fr = move ? K.frameFrom([0.3, -0.5, 0.8], [12, -7, 31]) : { o: [0, 0, 0] as V3, x: [1, 0, 0] as V3, y: [0, 1, 0] as V3, z: [0, 0, 1] as V3 }, base = prepared(mesh), g = K.bell(K.rng(seed)), v: number[] = [];
  const at = (p: V3): V3 => K.fromFrame(fr, p), dir = (p: V3): V3 => K.sub(K.fromFrame(fr, p), fr.o);
  for (let i = 0; i < base.nv; i++) { const q = at([base.P[3 * i]!, base.P[3 * i + 1]!, base.P[3 * i + 2]!]); v.push(q[0] + s * g(), q[1] + s * g(), q[2] + s * g()); }
  return { m: prepared({ vertices: v, triangles: base.T }), at, dir };
}
const angle = (a: V3, b: V3): number => Math.acos(Math.min(1, Math.abs(K.dot(K.unit(a), K.unit(b))))) * deg;
/** How far point p stands from the line through o along a. */
const offLine = (p: V3, o: V3, a: V3): number => { const d = K.sub(p, o); return K.len(K.sub(d, K.mul(a, K.dot(d, a)))); };
const NOISES = [0, 0.1, 0.3];

// ---------- 1. small sums ----------
console.log("== kit: small sums");
{
  const m = [[4, 1, 2, 0.5], [1, 3, 0, 1], [2, 0, 5, 2], [0.5, 1, 2, 6]], e = K.eigen(m);
  let worst = 0;
  for (const k of e) for (let i = 0; i < 4; i++) worst = Math.max(worst, Math.abs(m[i]!.reduce((s, v, j) => s + v * k.vec[j]!, 0) - k.val * k.vec[i]!));
  console.log(`eigen 4x4: worst |M v - l v| ${worst.toExponential(2)}, values ${e.map((k) => f(k.val, 3)).join(" ")}`);
  console.log(`linsolve singular -> ${K.linsolve([[1, 2], [2, 4]], [1, 2])}; solve line y=2x+1 -> ${K.solve([[0, 1], [1, 1], [2, 1], [3, 1]], [1, 3, 5, 7])?.map((x) => f(x, 6))}`);
  let calls = 0;
  const r = K.settle((k) => { calls++; return [10 * (k[1]! - k[0]! * k[0]!), 1 - k[0]!]; }, [-1.2, 1], { rounds: 200 });
  console.log(`settle on Rosenbrock from (-1.2, 1): (${f(r.k[0]!, 6)}, ${f(r.k[1]!, 6)}) cost ${r.cost.toExponential(2)} in ${calls} calls`);
  const g = K.bell(K.rng(7)), xs = Array.from({ length: 20000 }, () => 3 + 2 * g());
  console.log(`bell(rng): median ${f(K.median(xs), 3)} (3), sigma ${f(K.sigma(xs), 3)} (2), q0.9 ${f(K.quantile(xs, 0.9), 3)} (5.563); with 10% wild values sigma ${f(K.sigma(xs.map((x, i) => (i % 10 ? x : 500))), 3)}`);
  const fr = K.frameFrom([1, 2, 3], [4, 5, 6]), p: V3 = [0.3, -2, 9];
  console.log(`frame: round trip error ${K.dist(K.fromFrame(fr, K.toFrame(fr, p)), p).toExponential(1)}, right-handed ${f(K.dot(K.cross(fr.x, fr.y), fr.z), 6)}`);
  const shapes: Shape[] = [{ type: "plane", o: [1, 2, 3], a: K.unit([1, 1, 0]) }, { type: "sphere", o: [1, 2, 3], r: 5 }, { type: "cylinder", o: [1, 2, 3], a: K.unit([0, 1, 1]), r: 4 },
    { type: "cone", o: [1, 2, 3], a: K.unit([1, 0, 1]), half: 0.4 }, { type: "torus", o: [1, 2, 3], a: K.unit([1, 2, 2]), r: 9, small: 2 }];
  const rnd = K.rng(3);
  for (const s of shapes) {
    let onErr = 0, distErr = 0, normErr = 0;
    for (let i = 0; i < 2000; i++) {
      const q: V3 = [1 + 30 * (rnd() - 0.5), 2 + 30 * (rnd() - 0.5), 3 + 30 * (rnd() - 0.5)], on = K.projectTo(s, q), d = K.signedTo(s, q);
      onErr = Math.max(onErr, K.distTo(s, on)); distErr = Math.max(distErr, Math.abs(K.dist(q, on) - Math.abs(d)));
      if (Math.abs(d) > 1e-6 && K.dist(q, on) > 1e-6 && !(s.type === "cone" && K.dist(on, s.o) < 1e-9)) normErr = Math.max(normErr, K.len(K.sub(K.mul(K.sub(q, on), 1 / d), K.normalAt(s, q))));
    }
    console.log(`${s.type.padEnd(8)} projectTo lands on it within ${onErr.toExponential(1)}; |p - projectTo| = distTo within ${distErr.toExponential(1)}; normalAt = (p - foot)/signed within ${normErr.toExponential(1)}`);
  }
}

// ---------- 2. fits ----------
console.log("\n== kit: fits (points = corners of a meshed patch about 1 mm fine, normals = their area-weighted corner normals; part turned and moved; errors against truth)");
function pointsOf(m: Prepared): { p: Float64Array; n: Float64Array } { return { p: m.P, n: m.vn }; }
function row(name: string, s: number, ms: number, cells: string): void { console.log(`${name.padEnd(34)} noise ${f(s, 1)}  ${cells}  (${f(ms, 1)} ms)`); }
for (const s of NOISES) {
  const { m, at, dir } = placed(done((() => { const o = { v: [] as number[], t: [] as number[] }; sheet(o, 20, 20, (u, v) => [u * 20, v * 20, 0]); return o; })()), s, 11), t0 = clock(), got = K.fitPlane(m.P);
  row("plane 20 x 20", s, clock() - t0, got ? `n ${m.nv} tilt ${f(angle(got.shape.a!, dir([0, 0, 1])), 3)} deg, off ${f(Math.abs(K.signedTo(got.shape, at([10, 10, 0]))), 4)}, rms ${f(got.rms)}` : "NULL");
}
for (const [name, mesh] of [["sphere r10 whole", sphere(10, 48, 24)], ["sphere r10 cap 90 x 54 deg", sphere(10, 16, 10, Math.PI / 2, 0.3, 0.6)], ["sphere r10 small patch 30 x 30 deg", sphere(10, 8, 8, Math.PI / 6, 0.42, 0.58)]] as [string, Mesh][]) for (const s of NOISES) {
  const { m, at } = placed(mesh, s, 12), t0 = clock(), got = K.fitSphere(m.P);
  row(name, s, clock() - t0, got ? `n ${m.nv} centre off ${f(K.dist(got.shape.o, at([0, 0, 0])))}, r err ${f(got.shape.r! - 10)}, rms ${f(got.rms)}` : "NULL");
}
for (const [name, mesh] of [["cylinder r8 h20 whole", cylinder(8, 20, 48, 20, 0)], ["cylinder r8 h20 arc 180", cylinder(8, 20, 24, 20, 0, Math.PI)], ["cylinder r8 h20 arc 90", cylinder(8, 20, 12, 20, 0, Math.PI / 2)], ["cylinder r8 h20 arc 45", cylinder(8, 20, 6, 20, 0, Math.PI / 4)],
  ["cylinder r2 h6 arc 90 (a round)", cylinder(2, 6, 6, 12, 0, Math.PI / 2)]] as [string, Mesh][]) for (const s of NOISES) {
  const r = name.includes("r2") ? 2 : 8, { m, at, dir } = placed(mesh, s, 13), { p, n } = pointsOf(m), t0 = clock(), got = K.fitCylinder(p, n), ms = clock() - t0, bare = K.fitCylinder(p, null);
  row(name, s, ms, got ? `n ${m.nv} axis ${f(angle(got.shape.a!, dir([0, 0, 1])), 3)} deg, axis off ${f(offLine(at([0, 0, 10]), got.shape.o, got.shape.a!))}, r err ${f(got.shape.r! - r)}, rms ${f(got.rms)}; no normals: ${bare ? `axis ${f(angle(bare.shape.a!, dir([0, 0, 1])), 3)} deg r err ${f(bare.shape.r! - r)}` : "NULL"}` : "NULL");
}
for (const [name, mesh] of [["cone 6>12 h12 (half 26.57) whole", cone(6, 12, 12, 48, 14)], ["cone 6>12 h12 arc 90", cone(6, 12, 12, 14, 14, Math.PI / 2)], ["cone 9>10 h20 (half 2.86) whole", cone(9, 10, 20, 48, 20)]] as [string, Mesh][]) for (const s of NOISES) {
  const slim = name.includes("9>10"), half = slim ? Math.atan(1 / 20) : Math.atan(0.5), apex: V3 = slim ? [0, 0, -180] : [0, 0, -12], { m, at, dir } = placed(mesh, s, 14), { p, n } = pointsOf(m), t0 = clock(), got = K.fitCone(p, n);
  row(name, s, clock() - t0, got ? `n ${m.nv} axis ${f(angle(got.shape.a!, dir([0, 0, 1])), 3)} deg (sign ${K.dot(got.shape.a!, dir([0, 0, 1])) > 0 ? "ok" : "WRONG"}), half err ${f((got.shape.half! - half) * deg, 3)} deg, apex off ${f(K.dist(got.shape.o, at(apex)), 3)}, rms ${f(got.rms)}` : "NULL");
}
for (const [name, mesh] of [["torus R15 r4 whole", torus(15, 4, 72, 24)], ["torus R15 r4 sweep 90, tube whole", torus(15, 4, 20, 24, Math.PI / 2)], ["torus R15 r4 sweep 360, tube 90", torus(15, 4, 72, 6, TAU, Math.PI / 2)], ["torus R15 r4 sweep 90, tube 90", torus(15, 4, 22, 6, Math.PI / 2, Math.PI / 2)]] as [string, Mesh][]) for (const s of NOISES) {
  const { m, at, dir } = placed(mesh, s, 15), { p, n } = pointsOf(m), t0 = clock(), got = K.fitTorus(p, n);
  row(name, s, clock() - t0, got ? `n ${m.nv} axis ${f(angle(got.shape.a!, dir([0, 0, 1])), 3)} deg, centre off ${f(K.dist(got.shape.o, at([0, 0, 0])), 3)}, R err ${f(got.shape.r! - 15, 3)}, r err ${f(got.shape.small! - 4, 3)}, rms ${f(got.rms)}` : "NULL");
}
{
  // what a later step would feed on a rough mesh: the triangles' middles and their smoothed normals
  console.log("the hard ones again at noise 0.3, points = triangle middles, normals = smoothedNormals(m, 5, 0.6):");
  for (const [name, mesh] of [["torus R15 r4 sweep 90, tube whole", torus(15, 4, 20, 24, Math.PI / 2)], ["torus R15 r4 sweep 90, tube 90", torus(15, 4, 22, 6, Math.PI / 2, Math.PI / 2)], ["torus R15 r4 sweep 180, tube 90", torus(15, 4, 44, 6, Math.PI, Math.PI / 2)]] as [string, Mesh][]) {
    const { m, at, dir } = placed(mesh, 0.3, 15), got = K.fitTorus(m.tc, smoothedNormals(m, 5, 0.6)), ax = K.fitAxis(m.tc, smoothedNormals(m, 5, 0.6));
    console.log(`  ${name}: ${got ? `axis ${f(angle(got.shape.a!, dir([0, 0, 1])), 3)} deg, centre off ${f(K.dist(got.shape.o, at([0, 0, 0])), 3)}, R err ${f(got.shape.r! - 15, 3)}, r err ${f(got.shape.small! - 4, 3)}, rms ${f(got.rms)}` : "NULL"}; fitAxis alone ${ax ? f(angle(ax.a, dir([0, 0, 1])), 2) : "NULL"} deg`);
  }
  { const { m, at, dir } = placed(cone(6, 12, 12, 14, 14, Math.PI / 2), 0.3, 14), got = K.fitCone(m.tc, smoothedNormals(m, 5, 0.6));
    console.log(`  cone 6>12 arc 90: ${got ? `axis ${f(angle(got.shape.a!, dir([0, 0, 1])), 3)} deg, half err ${f((got.shape.half! - Math.atan(0.5)) * deg, 3)} deg, apex off ${f(K.dist(got.shape.o, at([0, 0, -12])), 3)}, rms ${f(got.rms)}` : "NULL"}`); }
}
{
  // lumps and strays: one point in ten pushed out by 1 to 3 mm
  const { m, at, dir } = placed(cylinder(8, 20, 48, 20, 0), 0.1, 16), p = Float64Array.from(m.P), rnd = K.rng(5);
  for (let i = 0; i < m.nv; i += 10) { const k = 1 + 2 * rnd(); for (let c = 0; c < 3; c++) p[3 * i + c]! += k * m.vn[3 * i + c]!; }
  for (const huber of [0, 1.5]) {
    const got = K.fitCylinder(p, m.vn, null, { huber })!;
    console.log(`cylinder r8, noise 0.1, one point in ten lifted 1 to 3 mm, huber ${huber}: axis ${f(angle(got.shape.a!, dir([0, 0, 1])), 3)} deg, axis off ${f(offLine(at([0, 0, 10]), got.shape.o, got.shape.a!))}, r err ${f(got.shape.r! - 8)}`);
  }
  const pl = placed(done((() => { const o = { v: [] as number[], t: [] as number[] }; sheet(o, 20, 20, (u, v) => [u * 20, v * 20, 0]); return o; })()), 0.1, 17), q = Float64Array.from(pl.m.P);
  for (let i = 0; i < pl.m.nv; i += 10) { const k = 1 + 2 * rnd(), nrm = pl.dir([0, 0, 1]); for (let c = 0; c < 3; c++) q[3 * i + c]! += k * nrm[c]!; }
  for (const huber of [0, 1.5]) { const got = K.fitPlane(q, null, { huber })!; console.log(`plane, the same strays, huber ${huber}: tilt ${f(angle(got.shape.a!, pl.dir([0, 0, 1])), 3)} deg, off ${f(Math.abs(K.signedTo(got.shape, pl.at([10, 10, 0]))), 4)}`); }
}
{
  const axisRows: string[] = [];
  for (const [name, mesh] of [["cylinder arc 90", cylinder(8, 20, 12, 20, 0, Math.PI / 2)], ["cone whole", cone(6, 12, 12, 48, 14)], ["torus sweep 90", torus(15, 4, 20, 24, Math.PI / 2)], ["lathe profile r = 6 + 2 sin(z/3)", (() => { const o = { v: [] as number[], t: [] as number[] }; sheet(o, 48, 30, (u, v) => { const z = v * 30, r = 6 + 2 * Math.sin(z / 3); return [r * Math.cos(u * TAU), r * Math.sin(u * TAU), z]; }); return done(o); })()]] as [string, Mesh][])
    for (const s of NOISES) { const { m, at, dir } = placed(mesh, s, 18), got = K.fitAxis(m.P, m.vn); axisRows.push(`${name} @${s}: ${got ? `${f(angle(got.a, dir([0, 0, 1])), 2)} deg, off ${f(offLine(got.o, at([0, 0, 0]), dir([0, 0, 1])), 3)}` : "NULL"}`); }
  console.log("fitAxis (axis angle, distance of its point from the true axis):\n  " + axisRows.join("\n  "));
}
{
  const g = K.bell(K.rng(21)), out: string[] = [];
  for (const s of NOISES) {
    const line: number[] = [], w = 0.7;
    for (let i = 0; i < 60; i++) { const t = i * 0.5; line.push(3 + t * Math.cos(w) + s * g(), -2 + t * Math.sin(w) + s * g()); }
    const l = K.fitLine2(line)!;
    out.push(`line 30 mm @${s}: angle err ${f(Math.abs(Math.atan2(l.d[1], l.d[0]) - w) * deg, 3)} deg, rms ${f(l.rms)}`);
    for (const arc of [360, 90, 30]) {
      const c: number[] = [], n = Math.max(12, Math.round((arc / 360) * TAU * 10));
      for (let i = 0; i < n; i++) { const t = 0.4 + ((i / (n - 1)) * arc) / deg; c.push(5 + 10 * Math.cos(t) + s * g(), 7 + 10 * Math.sin(t) + s * g()); }
      const k = K.fitCircle2(c)!;
      out.push(`circle r10 arc ${arc} (${n} points) @${s}: centre off ${f(Math.hypot(k.c[0] - 5, k.c[1] - 7), 3)}, r err ${f(k.r - 10, 3)}, rms ${f(k.rms)}`);
    }
  }
  console.log("flat fits:\n  " + out.join("\n  "));
}

// ---------- 3. prepared ----------
console.log("\n== prepare: welding and counts");
{
  // as an STL has it: every triangle its own three corners
  const b = prepared(box(10, 20, 30, 4)), soupV: number[] = [], soupT: number[] = [];
  for (let i = 0; i < 3 * b.nt; i++) { const v = b.T[i]!; soupV.push(b.P[3 * v]! + (i % 2 ? 1e-9 : -1e-9), b.P[3 * v + 1]!, b.P[3 * v + 2]!); soupT.push(i); }
  soupT.push(0, 0, 1, 0, 1, 2); // (one triangle without area, one twice: the second makes three crowded sides)
  const s = prepared({ vertices: soupV, triangles: soupT });
  console.log(`box 10x20x30, 4 squares a side: corners ${b.nv} (98), triangles ${b.nt} (192), open ${b.open}, crowded ${b.crowded}, pieces ${b.comps}, area ${f(b.area, 3)} (2200), volume ${f(b.volume, 3)} (6000), size ${f(b.size, 3)} (${f(Math.hypot(10, 20, 30), 3)})`);
  console.log(`the same as a soup of ${soupV.length / 3} corners shaken by 1e-9, plus one flat and one doubled triangle: corners ${s.nv}, triangles ${s.nt}, open ${s.open}, crowded ${s.crowded}, pieces ${s.comps}, volume ${f(s.volume, 3)}`);
  const cyl = prepared(cylinder(10, 30, 64, 30, 10));
  console.log(`cylinder r10 h30 capped: volume ${f(cyl.volume, 2)} (${f(Math.PI * 3000 * Math.sin(TAU / 64) / (TAU / 64), 2)} for 64 sides), open ${cyl.open}`);
  const two = prepared({ vertices: [...box(5, 5, 5, 2).vertices as number[], ...(box(5, 5, 5, 2).vertices as number[]).map((x) => x + 20)], triangles: [...box(5, 5, 5, 2).triangles as number[], ...(box(5, 5, 5, 2).triangles as number[]).map((x) => x + (box(5, 5, 5, 2).vertices.length / 3))] });
  const sheetOnly = prepared(cylinder(5, 10, 24, 4, 0));
  let adjOk = true;
  for (let t = 0; t < b.nt; t++) for (let e = 0; e < 3; e++) { const o = b.adj[3 * t + e]!; if (o < 0 || ![0, 1, 2].some((k) => b.adj[3 * o + k] === t)) adjOk = false; }
  let vvOk = true, vtOk = true;
  for (let v = 0; v < b.nv; v++) { for (let i = b.vvAt[v]!; i < b.vvAt[v + 1]!; i++) { const u = b.vv[i]!; let back = false; for (let j = b.vvAt[u]!; j < b.vvAt[u + 1]!; j++) if (b.vv[j] === v) back = true; if (!back) vvOk = false; } for (let i = b.vtAt[v]!; i < b.vtAt[v + 1]!; i++) { const t = b.vt[i]!; if (b.T[3 * t] !== v && b.T[3 * t + 1] !== v && b.T[3 * t + 2] !== v) vtOk = false; } }
  console.log(`two boxes: pieces ${two.comps} (2); open tube: open sides ${sheetOnly.open} (48); adjacency mutual ${adjOk}; neighbours mutual ${vvOk}; corner lists right ${vtOk}; neighbour entries ${b.vv.length} = 2 x sides ${(3 * b.nt) / 2}`);
}

console.log("\n== prepare: the noise estimate (read / truth; the number in brackets is triangles)");
{
  const cases: [string, () => Mesh, boolean][] = [
    ["box 12 triangles", () => box(20, 30, 40, 1), false], ["box 8 squares a side", () => box(20, 30, 40, 8), false], ["box 1 mm squares", () => box(40, 40, 40, 40), true],
    ["cylinder 16 sides, fan caps", () => cylinder(10, 30, 16, 1, 1), false], ["cylinder 32 sides, fan caps", () => cylinder(10, 30, 32, 1, 1), false], ["cylinder 64 sides, 4 rings", () => cylinder(10, 30, 64, 4, 2), false],
    ["cylinder 1 mm mesh", () => cylinder(10, 30, 64, 30, 10), true], ["cylinder 0.5 mm mesh", () => cylinder(10, 30, 126, 60, 20), true],
    ["sphere 16 x 8", () => sphere(10, 16, 8), false], ["sphere 32 x 16", () => sphere(10, 32, 16), false], ["sphere 64 x 32", () => sphere(10, 64, 32), true], ["sphere r20 160 x 80", () => sphere(20, 160, 80), true],
    ["cone 32 sides capped", () => cone(5, 12, 20, 32, 1, TAU, true), false], ["cone 1 mm mesh capped", () => cone(5, 12, 20, 64, 20, TAU, true), true],
    ["torus 24 x 12", () => torus(15, 4, 24, 12), false], ["torus 48 x 16", () => torus(15, 4, 48, 16), false], ["torus 96 x 24", () => torus(15, 4, 96, 24), true],
  ];
  for (const [name, make, fine] of cases) {
    const out: string[] = [];
    let nt = 0;
    for (const s of fine ? [0, 0.05, 0.1, 0.3, 0.6] : [0, 0.05, 0.3]) { const { m } = placed(make(), s, 31); nt = m.nt; out.push(`${f(m.noise, 3)}/${s}`); }
    console.log(`${name.padEnd(30)} (${String(nt).padStart(6)})  ${out.join("   ")}`);
  }
}

// ---------- 4. nearest, samples, fit, normals ----------
console.log("\n== prepare: nearestOn against trying every triangle");
function brute(m: Prepared, q: V3): number {
  let best = Infinity;
  const P = (i: number): V3 => [m.P[3 * i]!, m.P[3 * i + 1]!, m.P[3 * i + 2]!];
  for (let t = 0; t < m.nt; t++) {
    const a = P(m.T[3 * t]!), b = P(m.T[3 * t + 1]!), c = P(m.T[3 * t + 2]!), n: V3 = [m.tn[3 * t]!, m.tn[3 * t + 1]!, m.tn[3 * t + 2]!];
    // inside the prism over the triangle the plane is nearest, else one of the three sides
    const foot = K.sub(q, K.mul(n, K.dot(K.sub(q, a), n)));
    if ([[a, b], [b, c], [c, a]].every(([u, v]) => K.dot(K.cross(K.sub(v!, u!), K.sub(foot, u!)), n) >= 0)) { best = Math.min(best, K.dist(q, foot)); continue; }
    for (const [u, v] of [[a, b], [b, c], [c, a]]) { const e = K.sub(v!, u!), k = Math.min(1, Math.max(0, K.dot(K.sub(q, u!), e) / K.dot(e, e))); best = Math.min(best, K.dist(q, K.add(u!, K.mul(e, k)))); }
  }
  return best;
}
{
  for (const [name, m] of [["torus 60 x 20, noise 0.2", placed(torus(15, 4, 60, 20), 0.2, 41).m], ["box 12 triangles", placed(box(20, 30, 40, 1), 0, 42).m], ["flat sheet", prepared(done((() => { const o = { v: [] as number[], t: [] as number[] }; sheet(o, 30, 30, (u, v) => [u * 30, v * 30, 0]); return o; })()))]] as [string, Prepared][]) {
    const near = nearestOn(m), rnd = K.rng(9), c: V3 = [(m.box.min[0] + m.box.max[0]) / 2, (m.box.min[1] + m.box.max[1]) / 2, (m.box.min[2] + m.box.max[2]) / 2];
    const out: string[] = [];
    for (const [label, reach] of [["inside the box", 0.5], ["up to 3 sizes away", 3], ["up to 100 sizes away", 100]] as [string, number][]) {
      let worst = 0, onTri = 0;
      const t0 = clock(), count = 400;
      for (let i = 0; i < count; i++) {
        const q: V3 = [c[0] + reach * m.size * (2 * rnd() - 1), c[1] + reach * m.size * (2 * rnd() - 1), c[2] + reach * m.size * (2 * rnd() - 1)], got = near(q[0], q[1], q[2]);
        worst = Math.max(worst, Math.abs(got.d - brute(m, q)) / m.size); onTri = Math.max(onTri, Math.abs(K.dist(got.q, q) - got.d));
      }
      out.push(`${label}: worst difference ${worst.toExponential(1)} of the size, |q - p| = d within ${onTri.toExponential(1)} (${f((clock() - t0) / count, 3)} ms each, brute included)`);
    }
    console.log(`${name} (${m.nt} triangles):\n  ${out.join("\n  ")}`);
  }
}

console.log("\n== prepare: samples and fitOf");
{
  const m = prepared(box(10, 20, 30, 3)), s = samples(m, 6000, 1), per = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < 6000; i++) { const x = s.points[3 * i]!, y = s.points[3 * i + 1]!, z = s.points[3 * i + 2]!; per[Math.abs(z) < 1e-9 ? 0 : Math.abs(z - 30) < 1e-9 ? 1 : Math.abs(y) < 1e-9 ? 2 : Math.abs(y - 20) < 1e-9 ? 3 : Math.abs(x) < 1e-9 ? 4 : 5]!++; }
  const again = samples(m, 6000, 1);
  console.log(`6000 samples on box 10x20x30 by face (z0 z1 y0 y1 x0 x1): ${per.join(" ")} ; by area they should be ${[200, 200, 300, 300, 600, 600].map((a) => Math.round((a / 2200) * 6000)).join(" ")}; the same again ${s.points.every((v, i) => v === again.points[i])}`);
  const a = prepared(sphere(10, 64, 32)), b = prepared(sphere(10.2, 48, 24)), same = fitOf(a, a, 0.05), off = fitOf(a, b, 0.25), tight = fitOf(a, b, 0.15);
  console.log(`fitOf sphere r10 to itself: mean ${f(same.mean, 5)} p95 ${f(same.p95, 5)} worst ${f(same.worst, 5)} share ${f(same.share, 3)}`);
  console.log(`fitOf sphere r10 to sphere r10.2 (truth 0.2, less the chords of both): mean ${f(off.mean)} p95 ${f(off.p95)} worst ${f(off.worst)} share within 0.25 ${f(off.share, 3)}, within 0.15 ${f(tight.share, 3)}`);
  const half = prepared(sphere(10, 64, 16, TAU, 0, 0.5)), part = fitOf(a, half, 0.1);
  console.log(`fitOf sphere to its lower half: share ${f(part.share, 3)} (0.5), worst ${f(part.worst, 3)} (14.142)`);
}

console.log("\n== prepare: smoothedNormals (mean angle of triangle normals off the true surface's, degrees: raw, then after 2, 5 and 10 rounds)");
{
  for (const [name, mesh, truth] of [
    ["box 40 mm, 1 mm squares", box(40, 40, 40, 40), (p: V3): V3 => { const d = [Math.min(p[0], 40 - p[0]), Math.min(p[1], 40 - p[1]), Math.min(p[2], 40 - p[2])], k = d.indexOf(Math.min(...d)); const n: V3 = [0, 0, 0]; n[k] = p[k]! < 20 ? -1 : 1; return n; }],
    ["cylinder r10 h30, 1 mm mesh", cylinder(10, 30, 64, 30, 10), (p: V3): V3 => { const r = Math.hypot(p[0], p[1]); return 10 - r < Math.min(p[2], 30 - p[2]) ? [p[0] / r, p[1] / r, 0] : [0, 0, p[2] < 15 ? -1 : 1]; }],
  ] as [string, Mesh, (p: V3) => V3][]) for (const s of [0.1, 0.3]) for (const sharp of [0.35, 0.6]) {
    const clean = prepared(mesh), { m } = placed(mesh, s, 51, false), out: string[] = [];
    for (const rounds of [0, 2, 5, 10]) {
      const n = smoothedNormals(m, rounds, sharp);
      let sum = 0, edge = 0, edgeCount = 0;
      for (let t = 0; t < m.nt; t++) {
        const want = truth([clean.tc[3 * t]!, clean.tc[3 * t + 1]!, clean.tc[3 * t + 2]!]), a = Math.acos(Math.min(1, Math.max(-1, n[3 * t]! * want[0] + n[3 * t + 1]! * want[1] + n[3 * t + 2]! * want[2]))) * deg;
        sum += a;
        // triangles at a sharp edge (a neighbour faces more than 60 degrees away on the clean mesh)
        if ([0, 1, 2].some((e) => { const o = clean.adj[3 * t + e]!; return o >= 0 && clean.tn[3 * t]! * clean.tn[3 * o]! + clean.tn[3 * t + 1]! * clean.tn[3 * o + 1]! + clean.tn[3 * t + 2]! * clean.tn[3 * o + 2]! < 0.5; })) { edge += a; edgeCount++; }
      }
      out.push(`${f(sum / m.nt, 2)} (at edges ${f(edge / Math.max(1, edgeCount), 2)})`);
    }
    console.log(`${name}, noise ${s}, sharp ${sharp}: ${out.join("  ")}`);
  }
}

// ---------- 5. time ----------
console.log("\n== time on a big mesh");
{
  const raw = torus(40, 12, 250, 100), { m: base } = placed(raw, 0.3, 61), soup = { vertices: Array.from(base.P), triangles: Array.from(base.T) };
  let t0 = clock();
  const m = prepared(soup);
  console.log(`prepared, ${m.nt} triangles, ${m.nv} corners: ${f(clock() - t0, 0)} ms (noise read ${f(m.noise, 3)} / 0.3)`);
  const stl: number[] = [], stlT: number[] = [];
  for (let i = 0; i < 3 * m.nt; i++) { const v = m.T[i]!; stl.push(m.P[3 * v]!, m.P[3 * v + 1]!, m.P[3 * v + 2]!); stlT.push(i); }
  t0 = clock();
  const ms = prepared({ vertices: stl, triangles: stlT });
  console.log(`prepared from an STL-like soup of ${stl.length / 3} corners: ${f(clock() - t0, 0)} ms -> ${ms.nv} corners, open ${ms.open}`);
  t0 = clock();
  const near = nearestOn(m);
  console.log(`nearestOn grid: ${f(clock() - t0, 0)} ms`);
  const s = samples(m, 20000, 3);
  t0 = clock();
  let sum = 0;
  for (let i = 0; i < 20000; i++) sum += near(s.points[3 * i]! + 0.5, s.points[3 * i + 1]! - 0.5, s.points[3 * i + 2]! + 0.5).d;
  console.log(`20000 questions near the surface: ${f(clock() - t0, 0)} ms (mean d ${f(sum / 20000, 3)})`);
  const rnd = K.rng(4);
  t0 = clock();
  for (let i = 0; i < 2000; i++) near(300 * (rnd() - 0.5), 300 * (rnd() - 0.5), 300 * (rnd() - 0.5));
  console.log(`2000 questions anywhere in a 300 mm cube (the mesh is 104 mm): ${f(clock() - t0, 0)} ms`);
  t0 = clock(); samples(m, 100000, 1); console.log(`100000 samples: ${f(clock() - t0, 0)} ms`);
  const model = prepared(torus(40, 12, 120, 48));
  t0 = clock(); const fit = fitOf(m, placed(torus(40, 12, 120, 48), 0, 61).m, 0.9); console.log(`fitOf against a clean torus of ${model.nt} triangles: ${f(clock() - t0, 0)} ms -> mean ${f(fit.mean, 3)} p95 ${f(fit.p95, 3)} worst ${f(fit.worst, 3)} share ${f(fit.share, 3)}`);
  t0 = clock(); smoothedNormals(m, 5, 0.5); console.log(`smoothedNormals, 5 rounds: ${f(clock() - t0, 0)} ms`);
  t0 = clock(); const tor = K.fitTorus(m.P, m.vn); console.log(`fitTorus on all ${m.nv} corners: ${f(clock() - t0, 0)} ms -> R err ${f((tor?.shape.r ?? NaN) - 40, 3)}, r err ${f((tor?.shape.small ?? NaN) - 12, 3)}, rms ${f(tor?.rms ?? NaN, 3)}`);
  t0 = clock(); const pl = K.fitPlane(m.P); console.log(`fitPlane on all corners: ${f(clock() - t0, 0)} ms (rms ${f(pl?.rms ?? NaN, 2)})`);
}

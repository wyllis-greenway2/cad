// A self-check of app/src/meshcad/compiler/global.ts on meshes made here, whose truth is known. Run: node prototypes/mesh-cad/check-global.ts   (about 40 s)
// One part: ... check-global.ts mug. Other noise and another seed: ... check-global.ts all 0.6,1 5
// It prints what was measured against the truth; nothing here is a gate. Every part is turned and moved first, so that no answer is helped by the world's axes.
import type { Mesh, V3, Frame } from "../../app/src/meshcad/compiler/types.ts";
import * as K from "../../app/src/meshcad/compiler/kit.ts";
import { prepared, type Prepared } from "../../app/src/meshcad/compiler/prepare.ts";
import { mainFrame, turnAxis, pullAxis, mirrors, turnsOf } from "../../app/src/meshcad/compiler/global.ts";

const deg = 180 / Math.PI, TAU = 2 * Math.PI;
const f = (x: number, d = 2): string => (Number.isFinite(x) ? x.toFixed(d) : String(x));
const clock = (): number => Number(process.hrtime.bigint()) / 1e6;

// ---------- meshes with known truth ----------
type Soup = { v: number[]; t: number[] };
function sheet(out: Soup, nu: number, nv: number, at: (u: number, v: number) => V3, flip = false): void {
  const base = out.v.length / 3;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) out.v.push(...at(i / nu, j / nv));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    if (flip) out.t.push(a, c, b, b, c, d); else out.t.push(a, b, c, b, d, c);
  }
}
/** A solid of small cells: cell (i, j, k) is there when `full` says so, and its corners lie where `at` puts them. Every outer wall of a cell becomes two triangles, so the mesh is closed and even.
 * With `wrap` the j direction runs round (cell nj is cell 0): i the radius, j the angle, k the height make turned parts with steps, bores and slots. */
function cells(ni: number, nj: number, nk: number, full: (i: number, j: number, k: number) => boolean, at: (i: number, j: number, k: number) => V3, wrap = false): Mesh {
  const o: Soup = { v: [], t: [] }, ids = new Map<number, number>(), sj = wrap ? nj : nj + 1;
  const id = (i: number, j: number, k: number): number => {
    if (wrap) j = ((j % nj) + nj) % nj;
    const key = (i * sj + j) * (nk + 1) + k;
    let got = ids.get(key);
    if (got === undefined) { got = o.v.length / 3; o.v.push(...at(i, j, k)); ids.set(key, got); }
    return got;
  };
  const has = (i: number, j: number, k: number): boolean => { if (wrap) j = ((j % nj) + nj) % nj; return i >= 0 && j >= 0 && k >= 0 && i < ni && j < nj && k < nk && full(i, j, k); };
  const quad = (a: number, b: number, c: number, d: number): void => { o.t.push(a, b, c, a, c, d); };
  for (let i = 0; i < ni; i++) for (let j = 0; j < nj; j++) for (let k = 0; k < nk; k++) {
    if (!full(i, j, k)) continue;
    if (!has(i + 1, j, k)) quad(id(i + 1, j, k), id(i + 1, j + 1, k), id(i + 1, j + 1, k + 1), id(i + 1, j, k + 1));
    if (!has(i - 1, j, k)) quad(id(i, j, k), id(i, j, k + 1), id(i, j + 1, k + 1), id(i, j + 1, k));
    if (!has(i, j + 1, k)) quad(id(i, j + 1, k), id(i, j + 1, k + 1), id(i + 1, j + 1, k + 1), id(i + 1, j + 1, k));
    if (!has(i, j - 1, k)) quad(id(i, j, k), id(i + 1, j, k), id(i + 1, j, k + 1), id(i, j, k + 1));
    if (!has(i, j, k + 1)) quad(id(i, j, k + 1), id(i + 1, j, k + 1), id(i + 1, j + 1, k + 1), id(i, j + 1, k + 1));
    if (!has(i, j, k - 1)) quad(id(i, j, k), id(i, j + 1, k), id(i + 1, j + 1, k), id(i + 1, j, k));
  }
  return { vertices: o.v, triangles: o.t };
}
const xyz = (i: number, j: number, k: number): V3 => [i, j, k];
const round = (seg: number, dr = 1, dz = 1) => (i: number, j: number, k: number): V3 => [i * dr * Math.cos((j / seg) * TAU), i * dr * Math.sin((j / seg) * TAU), k * dz];
/** An outline of [radius, height] points turned a full turn about z. */
function revolve(o: Soup, profile: [number, number][], seg: number, step = 1): void {
  const pts: [number, number][] = [];
  for (let i = 0; i + 1 < profile.length; i++) { const a = profile[i]!, b = profile[i + 1]!, n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let k = 0; k < n; k++) pts.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]); }
  pts.push(profile[profile.length - 1]!);
  sheet(o, seg, pts.length - 1, (u, v) => { const q = pts[Math.round(v * (pts.length - 1))]!; return [q[0] * Math.cos(u * TAU), q[0] * Math.sin(u * TAU), q[1]]; });
}
/** A lumpy ball: radius 20 with bumps and dents of a few mm. `even`: the same on both sides of the plane y = 0. */
function blob(even: boolean, seg = 112, rings = 56): Mesh {
  const o: Soup = { v: [], t: [] }, bumps: [V3, number, number][] = [[[0.8, 0.5, 0.3], 0.22, 0.5], [[-0.3, 0.7, -0.6], -0.16, 0.6], [[0.1, 0.4, 0.9], 0.14, 0.4], [[-0.8, 0.3, 0.5], 0.18, 0.45], [[0.5, 0.6, -0.6], -0.12, 0.5], [[-0.2, 0.9, 0.1], 0.1, 0.35]];
  if (!even) bumps.push([[0.3, -0.8, 0.5], 0.2, 0.5], [[-0.6, -0.5, -0.6], 0.15, 0.55], [[0.7, -0.4, -0.5], -0.14, 0.4]);
  sheet(o, seg, rings, (u, v) => {
    const th = v * Math.PI, ph = u * TAU, d: V3 = [Math.sin(th) * Math.cos(ph), Math.sin(th) * Math.sin(ph), -Math.cos(th)], e: V3 = even ? [d[0], Math.abs(d[1]), d[2]] : d;
    let r = 1;
    for (const [at, high, wide] of bumps) { const c = K.dot(e, K.unit(at)); r += high * Math.exp(-(1 - c) / (wide * wide)); }
    return K.mul(d, 20 * r);
  });
  return { vertices: o.v, triangles: o.t };
}

interface Plane { o: V3; n: V3 }
interface Truth {
  /** the three main directions, when the part has them; z first when one is clearly the one */
  axes?: V3[]; z?: V3;
  turned?: { o: V3; a: V3 } | null;
  pulled?: { d: V3; levels: number[] } | null;
  /** its mirror planes; `fan`: every plane through this line is one too */
  planes: Plane[]; fan?: { o: V3; a: V3 };
  /** how many times it repeats round this axis */
  repeat: { o: V3; a: V3; n: number };
}
const diag = (o: V3, list: V3[]): Plane[] => list.map((n) => ({ o, n: K.unit(n) }));
const X: V3 = [1, 0, 0], Y: V3 = [0, 1, 0], Z: V3 = [0, 0, 1], O: V3 = [0, 0, 0];
const parts: { name: string; mesh: () => Mesh; truth: Truth }[] = [
  { name: "block 40x30x20", mesh: () => cells(40, 30, 20, () => true, xyz),
    truth: { axes: [X, Y, Z], z: Z, turned: null, pulled: { d: Z, levels: [0, 20] }, planes: [{ o: [20, 15, 10], n: X }, { o: [20, 15, 10], n: Y }, { o: [20, 15, 10], n: Z }], repeat: { o: [20, 15, 10], a: Z, n: 2 } } },
  { name: "stepped block", mesh: () => cells(40, 30, 24, (i, j, k) => k < 8 || (k < 16 && i >= 4 && i < 30 && j >= 3 && j < 23) || (i >= 8 && i < 20 && j >= 6 && j < 16), xyz),
    truth: { axes: [X, Y, Z], z: Z, turned: null, pulled: { d: Z, levels: [0, 8, 16, 24] }, planes: [], repeat: { o: [20, 15, 0], a: Z, n: 1 } } },
  { name: "L bracket", mesh: () => cells(40, 30, 25, (i, j) => j < 8 || i < 8, xyz),
    truth: { axes: [X, Y, Z], turned: null, pulled: { d: Z, levels: [0, 25] }, planes: [{ o: [0, 0, 12.5], n: Z }], repeat: { o: [20, 15, 0], a: Z, n: 1 } } },
  { name: "cylinder r12 h30", mesh: () => cells(12, 96, 30, () => true, round(96), true),
    truth: { z: Z, turned: { o: O, a: Z }, pulled: { d: Z, levels: [0, 30] }, planes: [{ o: [0, 0, 15], n: Z }], fan: { o: O, a: Z }, repeat: { o: O, a: Z, n: 36 } } },
  { name: "stepped shaft", mesh: () => cells(15, 96, 50, (i, _j, k) => k < 10 || (k < 35 && i < 9) || i < 5, round(96), true),
    truth: { z: Z, turned: { o: O, a: Z }, pulled: { d: Z, levels: [0, 10, 35, 50] }, planes: [], fan: { o: O, a: Z }, repeat: { o: O, a: Z, n: 36 } } },
  { name: "vase", mesh: () => { const o: Soup = { v: [], t: [] }, p: [number, number][] = [[0, 0]]; for (let z = 0; z <= 50; z += 0.5) p.push([12 + 5 * Math.sin(z / 8) + 0.06 * z, z]); p.push([0, 50]); revolve(o, p, 112); return { vertices: o.v, triangles: o.t }; },
    truth: { z: Z, turned: { o: O, a: Z }, pulled: null, planes: [], fan: { o: O, a: Z }, repeat: { o: O, a: Z, n: 36 } } },
  { name: "mug with handle", mesh: () => {
      const o: Soup = { v: [], t: [] };
      revolve(o, [[0, 0], [20, 0], [20, 45], [17, 45], [17, 4], [0, 4]], 120);
      sheet(o, 36, 18, (u, v) => { const ph = (u - 0.5) * Math.PI, th = v * TAU, w = 11 + 3 * Math.cos(th); return [19 + w * Math.cos(ph), 3 * Math.sin(th), 22 + w * Math.sin(ph)]; });
      return { vertices: o.v, triangles: o.t };
    },
    truth: { z: Z, turned: { o: O, a: Z }, pulled: { d: Z, levels: [0, 4, 45] }, planes: [{ o: O, n: Y }], repeat: { o: O, a: Z, n: 1 } } },
  { name: "flange, 6 slots", mesh: () => cells(30, 180, 20, (i, j, k) => i >= 5 && (i < 12 || (k < 6 && !(i >= 19 && i < 25 && j % 30 >= 12 && j % 30 < 18))), round(180), true),
    truth: { z: Z, turned: { o: O, a: Z }, pulled: { d: Z, levels: [0, 6, 20] }, planes: [0, 1, 2, 3, 4, 5].map((k) => ({ o: O, n: [Math.cos((k * 30 * Math.PI) / 180), Math.sin((k * 30 * Math.PI) / 180), 0] as V3 })), repeat: { o: O, a: Z, n: 6 } } },
  { name: "blob, one mirror", mesh: () => blob(true), truth: { turned: null, pulled: null, planes: [{ o: O, n: Y }], repeat: { o: O, a: Z, n: 1 } } },
  { name: "blob, no mirror", mesh: () => blob(false), truth: { turned: null, pulled: null, planes: [], repeat: { o: O, a: Z, n: 1 } } },
  { name: "cube 25", mesh: () => cells(25, 25, 25, () => true, xyz), truth: { axes: [X, Y, Z], turned: null, pulled: { d: Z, levels: [0, 25] }, planes: diag([12.5, 12.5, 12.5], [X, Y, Z, [1, 1, 0], [1, -1, 0], [1, 0, 1], [1, 0, -1], [0, 1, 1], [0, 1, -1]]), repeat: { o: [12.5, 12.5, 12.5], a: Z, n: 4 } } },
  { name: "square plate 40x40x4", mesh: () => cells(40, 40, 4, () => true, xyz), truth: { axes: [X, Y, Z], z: Z, turned: null, pulled: { d: Z, levels: [0, 4] }, planes: diag([20, 20, 2], [X, Y, Z, [1, 1, 0], [1, -1, 0]]), repeat: { o: [20, 20, 2], a: Z, n: 4 } } },
  { name: "ball r15", mesh: () => { const o: Soup = { v: [], t: [] }; sheet(o, 96, 48, (u, v) => [15 * Math.sin(v * Math.PI) * Math.cos(u * TAU), 15 * Math.sin(v * Math.PI) * Math.sin(u * TAU), -15 * Math.cos(v * Math.PI)]); return { vertices: o.v, triangles: o.t }; },
    truth: { turned: { o: O, a: Z }, pulled: null, planes: [], repeat: { o: O, a: Z, n: 36 } } },
  { name: "gear, 12 teeth", mesh: () => cells(20, 120, 8, (i, j) => i >= 4 && (i < 16 || j % 10 < 5), round(120), true),
    truth: { z: Z, turned: null, pulled: { d: Z, levels: [0, 8] }, planes: [{ o: [0, 0, 4], n: Z }, ...Array.from({ length: 12 }, (_, k) => ({ o: O, n: [Math.sin(((7.5 + 15 * k) * Math.PI) / 180), -Math.cos(((7.5 + 15 * k) * Math.PI) / 180), 0] as V3 }))], repeat: { o: O, a: Z, n: 12 } } },
  { name: "vase, 73k triangles", mesh: () => { const o: Soup = { v: [], t: [] }, p: [number, number][] = [[0, 0]]; for (let z = 0; z <= 50; z += 0.25) p.push([12 + 5 * Math.sin(z / 8) + 0.06 * z, z]); p.push([0, 50]); revolve(o, p, 150, 0.6); return { vertices: o.v, triangles: o.t }; },
    truth: { z: Z, turned: { o: O, a: Z }, pulled: null, planes: [], fan: { o: O, a: Z }, repeat: { o: O, a: Z, n: 36 } } },
];

// ---------- measuring ----------
const pose = K.frameFrom([0.3, -0.5, 0.8], [12, -7, 31]);
const at = (p: V3): V3 => K.fromFrame(pose, p), dir = (p: V3): V3 => K.sub(K.fromFrame(pose, p), pose.o);
function placed(mesh: Mesh, s: number, seed: number): Prepared {
  const base = prepared(mesh), g = K.bell(K.rng(seed)), v: number[] = [];
  for (let i = 0; i < base.nv; i++) { const q = at([base.P[3 * i]!, base.P[3 * i + 1]!, base.P[3 * i + 2]!]); v.push(q[0] + s * g(), q[1] + s * g(), q[2] + s * g()); }
  return prepared({ vertices: v, triangles: base.T });
}
const angle = (a: V3, b: V3): number => Math.acos(Math.min(1, Math.abs(K.dot(K.unit(a), K.unit(b))))) * deg;
const offLine = (p: V3, o: V3, a: V3): number => { const d = K.sub(p, o); return K.len(K.sub(d, K.mul(a, K.dot(d, a)))); };
const only = process.argv[2] === "all" ? "" : process.argv[2], NOISES = process.argv[3] ? process.argv[3].split(",").map(Number) : [0, 0.1, 0.3], SEED = Number(process.argv[4] ?? 11);
const tally = { wrong: [] as string[] };
const flag = (bad: boolean, what: string): string => { if (bad) tally.wrong.push(what); return bad ? "  <-- WRONG" : ""; };

for (const part of parts) {
  if (only && !part.name.includes(only)) continue;
  const mesh = part.mesh(), T = part.truth;
  for (const noise of NOISES) {
    const t0 = clock(), m = placed(mesh, noise, SEED), t1 = clock(), tag = `${part.name} @${noise}`;
    console.log(`\n== ${tag}: ${m.nt} triangles, size ${f(m.size, 1)}, noise read ${f(m.noise, 3)}, open ${m.open} (prepared ${f(t1 - t0, 0)} ms)`);

    // main frame
    let t = clock();
    const fr: Frame = mainFrame(m), tMain = clock() - t;
    const sq = Math.max(Math.abs(K.dot(fr.x, fr.y)), Math.abs(K.dot(fr.x, fr.z)), Math.abs(K.dot(fr.y, fr.z)), Math.abs(K.dot(K.cross(fr.x, fr.y), fr.z) - 1));
    let line = `mainFrame  ${f(tMain, 0)} ms; off square ${sq.toExponential(1)}`;
    if (T.axes) { const worst = Math.max(...[fr.x, fr.y, fr.z].map((a) => Math.min(...T.axes!.map((b) => angle(a, dir(b)))))); line += `; worst axis off ${f(worst, 3)} deg${flag(worst > 3, `${tag} mainFrame axes`)}`; }
    if (T.z) { const e = angle(fr.z, dir(T.z)); line += `; z off ${f(e, 3)} deg${flag(e > 3, `${tag} mainFrame z`)}`; }
    console.log(line);

    // turned
    t = clock();
    const tu = turnAxis(m), tTurn = clock() - t;
    if (!tu) console.log(`turnAxis   ${f(tTurn, 0)} ms; null (best share ${f(turnAxis(m, { share: 0 })?.share ?? 0, 3)}, the bar is 0.8)${flag(!!T.turned, `${tag} turnAxis missed`)}`);
    else if (T.turned) {
      const isBall = part.name.startsWith("ball"), ea = isBall ? 0 : angle(tu.frame.z, dir(T.turned.a)), ep = isBall ? offLine(at(T.turned.o), tu.frame.o, tu.frame.z) : Math.max(offLine(at(T.turned.o), tu.frame.o, tu.frame.z), offLine(at(K.add(T.turned.o, K.mul(T.turned.a, 40))), tu.frame.o, tu.frame.z));
      console.log(`turnAxis   ${f(tTurn, 0)} ms; axis off ${isBall ? "(any)" : f(ea, 3) + " deg"}, ${f(ep, 3)} mm (worst over 40 mm of it); spread ${f(tu.spread, 3)} (${noise ? f(tu.spread / noise) + " x noise" : "noise 0"}); share ${f(tu.share, 3)}${flag(ea > 1 || ep > 0.5, `${tag} turnAxis off`)}`);
    } else console.log(`turnAxis   ${f(tTurn, 0)} ms; FOUND where none is: share ${f(tu.share, 3)}, spread ${f(tu.spread, 3)}${flag(true, `${tag} turnAxis false (share ${f(tu.share)})`)}`);

    // pulled
    t = clock();
    const pu = pullAxis(m), tPull = clock() - t;
    if (!pu) console.log(`pullAxis   ${f(tPull, 0)} ms; null (best share ${f(pullAxis(m, { share: 0 })?.share ?? 0, 3)}, the bar is 0.7)${flag(!!T.pulled, `${tag} pullAxis missed`)}`);
    else if (T.pulled) {
      const e = part.name.startsWith("cube") ? Math.min(...T.axes!.map((b) => angle(pu.frame.z, dir(b)))) : angle(pu.frame.z, dir(T.pulled.d)), up = K.dot(pu.frame.z, dir(T.pulled.d)) > 0, got = (up ? pu.levels : pu.levels.map((h) => -h).reverse()), rel = got.map((h) => h - got[0]!);
      const same = rel.length === T.pulled.levels.length, worst = same ? Math.max(...rel.map((h, i) => Math.abs(h - (T.pulled!.levels[i]! - T.pulled!.levels[0]!)))) : NaN;
      console.log(`pullAxis   ${f(tPull, 0)} ms; direction off ${f(e, 3)} deg; share ${f(pu.share, 3)}; levels ${rel.map((h) => f(h)).join(" ")} (truth ${T.pulled.levels.join(" ")}; worst off ${f(worst, 3)})${flag(e > 3 || !same || worst > 0.5, `${tag} pullAxis ${e > 3 ? "direction" : "levels"}`)}`);
    } else console.log(`pullAxis   ${f(tPull, 0)} ms; FOUND where none is: share ${f(pu.share, 3)}, levels ${pu.levels.length}${flag(true, `${tag} pullAxis false (share ${f(pu.share)})`)}`);

    // mirrors
    t = clock();
    const mi = mirrors(m), tMirror = clock() - t, shown: string[] = [];
    let falseOnes = 0;
    for (const p of mi) {
      let bestA = Infinity, bestO = Infinity;
      for (const q of T.planes) { const a = angle(p.n, dir(q.n)), o = Math.abs(K.dot(p.n, K.sub(at(q.o), p.o))); if (a < bestA) { bestA = a; bestO = o; } }
      if (T.fan) { const a = 90 - angle(p.n, dir(T.fan.a)), o = Math.abs(K.dot(p.n, K.sub(at(T.fan.o), p.o))); if (a < bestA) { bestA = a; bestO = o; } }
      if (part.name.startsWith("ball")) { bestA = 0; bestO = Math.abs(K.dot(p.n, K.sub(at(O), p.o))); }
      const bad = !(bestA < 2 && bestO < 0.5);
      if (bad) falseOnes++;
      shown.push(`[${f(bestA, 2)} deg, ${f(bestO, 3)} mm, share ${f(p.share, 3)}, spread ${f(p.spread, 3)}${bad ? " FALSE" : ""}]`);
    }
    const expects = T.planes.length + (T.fan || part.name.startsWith("ball") ? 3 : 0) > 0;
    console.log(`mirrors    ${f(tMirror, 0)} ms; ${mi.length} found (truth ${T.fan || part.name.startsWith("ball") ? "no end" : T.planes.length}) ${shown.join(" ")}${flag(falseOnes > 0, `${tag} mirrors false`)}${flag(expects && mi.length < Math.min(3, T.planes.length || 3) && !(T.fan && mi.length > 0), `${tag} mirrors missed (${mi.length})`)}`);

    // repeats, about the true axis and (when one was found) about the found one
    t = clock();
    const trueAxis = K.frameFrom(dir(T.repeat.a), at(T.repeat.o)), n1 = turnsOf(m, trueAxis), tTurns = clock() - t, n2 = tu ? turnsOf(m, tu.frame) : -1;
    console.log(`turnsOf    ${f(tTurns, 0)} ms; ${n1} about the true axis (truth ${T.repeat.n})${n2 >= 0 ? `, ${n2} about the found one` : ""}${flag(n1 !== T.repeat.n || (n2 >= 0 && !!T.turned && n2 !== T.repeat.n), `${tag} turnsOf ${n1}/${n2} not ${T.repeat.n}`)}`);
  }
}
console.log(`\n== ${tally.wrong.length} wrong`);
for (const w of tally.wrong) console.log(`  ${w}`);

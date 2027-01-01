// A self-check of app/src/meshcad/compiler/perfect.ts. Run: node prototypes/mesh-cad/check-perfect.ts [name] [-v]   (all of it: about a minute and a half; one part by name: seconds; -v lists every snap)
// True recipes (from corpus.ts and made here) are spoiled a little (frame tilted, corners, radii, holes and levels moved; seeded), the spoiled one is made triangles ("the mesh", or the true part
// with scan grain), perfect() is run on the spoiled recipe, and the result is laid against the TRUTH: how many numbers came back exact, how far off they were before and after, which snaps fired.
// Then the parts that are irregular on purpose (they must be left alone), the knobs, `off`, the drift guard and the time on a 50k mesh. It prints what was measured; nothing here is a gate.
import { isRing, DEFAULT_KNOBS, type Recipe, type Loop, type Side, type Outline, type Region, type Ring, type Frame, type Knobs, type Snap, type SnapKind, type V2, type V3, type Mesh } from "../../app/src/meshcad/compiler/types.ts";
import { rng, toFrame, fromFrame, unit, cross, add, mul, sub, dot } from "../../app/src/meshcad/compiler/kit.ts";
import { prepared, fitOf, type Prepared } from "../../app/src/meshcad/compiler/prepare.ts";
import { tessellate, volumeOfMesh } from "../../app/src/meshcad/compiler/tessellate.ts";
import { arcOf } from "../../app/src/meshcad/compiler/outline.ts";
import { resolved } from "../../app/src/meshcad/compiler/knobs.ts";
import { perfect } from "../../app/src/meshcad/compiler/perfect.ts";
import { CORPUS } from "./corpus.ts";
import { noisy } from "./noise.ts";

const TAU = 2 * Math.PI, args = process.argv.slice(2), only = args.find((a) => !a.startsWith("-")), loud = args.includes("-v");
const f = (x: number, d = 3): string => (Number.isFinite(x) ? x.toFixed(d) : "  -  ");
const pad = (s: string, n: number): string => (s.length >= n ? s : s + " ".repeat(n - s.length));
const clock = (): number => Number(process.hrtime.bigint()) / 1e6;
const STRAIGHT: Frame = { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };

// ---------- drawing ----------
const ln = (x: number, y: number): Side => ({ kind: "line", to: [x, y] });
const poly = (p: V2[]): Loop => ({ start: p[0]!, sides: [...p.slice(1), p[0]!].map((q) => ln(q[0], q[1])) });
const rect = (w: number, h: number, cx = 0, cy = 0): Loop => poly([[cx - w / 2, cy - h / 2], [cx + w / 2, cy - h / 2], [cx + w / 2, cy + h / 2], [cx - w / 2, cy + h / 2]]);
const ring = (x: number, y: number, r: number): Ring => ({ c: [x, y], r });
const region = (outer: Outline, ...holes: Outline[]): Region => ({ outer, holes });
const plate = (z1: number, ...regions: Region[]): Recipe => ({ kind: "prism", frame: STRAIGHT, slabs: [{ z0: 0, z1, regions }] });
const truthOf = (name: string): Recipe => { const r = structuredClone(CORPUS.find((p) => p.name === name)!.truth!) as Recipe; if (r.kind !== "surfaces") r.frame = STRAIGHT; return r; };

// ---------- spoiling ----------
interface Spoil { tilt: number; shift: number; corner: number; radius: number; hole: number; level: number; seed: number; apart?: boolean }
const MILD: Spoil = { tilt: 0.15, shift: 0.05, corner: 0.08, radius: 0.08, hole: 0.08, level: 0.05, seed: 1 };
function spoiled(r: Recipe, s: Spoil): Recipe {
  const random = rng(s.seed), sym = (): number => 2 * random() - 1, disc = (a: number): V2 => { const t = TAU * random(), k = a * Math.sqrt(random()); return [k * Math.cos(t), k * Math.sin(t)]; };
  const frame = (fr: Frame): Frame => {
    const ax = unit([sym(), sym(), sym()]), a = (s.tilt * Math.PI) / 180, rot = (v: V3): V3 => add(add(mul(v, Math.cos(a)), mul(cross(ax, v), Math.sin(a))), mul(ax, dot(ax, v) * (1 - Math.cos(a))));
    return { o: add(fr.o, [s.shift * sym(), s.shift * sym(), s.shift * sym()]), x: rot(fr.x), y: rot(fr.y), z: rot(fr.z) };
  };
  const outline = (o: Outline, axis: boolean): Outline => {
    if (isRing(o)) { const d = disc(s.hole); return { c: [o.c[0] + d[0], o.c[1] + d[1]], r: o.r + s.radius * sym() }; }
    const pts: V2[] = [o.start, ...o.sides.slice(0, -1).map((q) => q.to)], moved = pts.map((p): V2 => { const d = disc(s.corner); return axis && Math.abs(p[0]) < 1e-9 ? [0, p[1] + d[1]] : [p[0] + d[0], p[1] + d[1]]; });
    const sides = o.sides.map((q, i): Side => {
      const from = moved[i]!, to = moved[(i + 1) % moved.length]!;
      if (q.kind === "line") return { kind: "line", to };
      if (q.kind === "curve") return { kind: "curve", to, through: q.through.map((t): V2 => { const d = disc(s.corner / 2); return [t[0] + d[0], t[1] + d[1]]; }) };
      const was = Math.hypot(q.to[0] - pts[i]![0], q.to[1] - pts[i]![1]), chord = Math.hypot(to[0] - from[0], to[1] - from[1]); // (the top of the arc is moved in or out: a radius spoiled by about that much)
      return { kind: "arc", to, bulge: (q.bulge * was + s.radius * sym()) / chord };
    });
    return { start: moved[0]!, sides };
  };
  if (r.kind === "revolve") return { kind: "revolve", frame: frame(r.frame), profile: outline(r.profile, true) as Loop };
  const lv = new Map<number, number>(), level = (z: number): number => { if (!lv.has(z)) lv.set(z, z + s.level * sym()); return s.apart ? z + s.level * sym() : lv.get(z)!; }; // (a level two slabs share stays shared unless `apart`: else the spoiled part has a gap or a fold inside it)
  if (r.kind === "prism") return { kind: "prism", frame: frame(r.frame), slabs: r.slabs.map((sl) => ({ z0: level(sl.z0), z1: level(sl.z1), regions: sl.regions.map((g) => ({ outer: outline(g.outer, false), holes: g.holes.map((h) => outline(h, false)) })) })) };
  if (r.kind === "loft") return { kind: "loft", frame: frame(r.frame), sections: r.sections.map((q) => ({ z: q.z + s.level * sym(), points: q.points.map((p): V2 => { const d = disc(s.corner); return [p[0] + d[0], p[1] + d[1]]; }) })) };
  return r;
}

// ---------- the numbers of a recipe, said in the TRUE frame (so that a recipe said from another origin or turned another way reads the same) ----------
interface Numbers { corners: V3[]; centres: V3[]; radii: number[]; dirs: V3[]; levels: number[] }
function numbers(r: Recipe, truth: Frame): Numbers {
  const out: Numbers = { corners: [], centres: [], radii: [], dirs: [], levels: [] };
  if (r.kind === "surfaces") return out;
  const fr = r.frame, turnedPart = r.kind === "revolve";
  const at = (p: V2, z: number): V3 => { const q = toFrame(truth, fromFrame(fr, turnedPart ? [p[0], 0, p[1]] : [p[0], p[1], z])); return turnedPart ? [Math.hypot(q[0], q[1]), 0, q[2]] : q; };
  const outline = (o: Outline, z: number): void => {
    if (isRing(o)) { out.centres.push(at(o.c, z)); out.radii.push(o.r); return; }
    let from = o.start;
    for (const s of o.sides) {
      out.corners.push(at(from, z));
      if (s.kind === "line" && Math.hypot(s.to[0] - from[0], s.to[1] - from[1]) > 1e-9) out.dirs.push(unit(sub(at(s.to, z), at(from, z))));
      if (s.kind === "arc" && Math.abs(s.bulge) > 1e-9) { const a = arcOf(from, s.to, s.bulge); out.centres.push(at(a.c, z)); out.radii.push(a.r); }
      from = s.to;
    }
  };
  if (r.kind === "revolve") outline(r.profile, 0);
  else if (r.kind === "prism") for (const s of r.slabs) { out.levels.push(at([0, 0], s.z0)[2], at([0, 0], s.z1)[2]); for (const g of s.regions) { outline(g.outer, s.z0); for (const h of g.holes) outline(h, s.z0); } }
  else for (const s of r.sections) { out.levels.push(at([0, 0], s.z)[2]); for (const p of s.points) out.corners.push(at(p, s.z)); }
  return out;
}
interface Score { worst: number; exact: number; count: number; worse: number }
/** Against the truth: the largest error, how many are exact (1e-6), and how many `now` has further off than `before` had them. */
function score(now: (V3 | number)[], truth: (V3 | number)[], before: (V3 | number)[] | null, asAngle = false): Score {
  const err = (a: V3 | number, b: V3 | number): number => (typeof a === "number" ? Math.abs(a - (b as number)) : asAngle ? (Math.acos(Math.min(1, Math.abs(dot(a, b as V3)))) * 180) / Math.PI : Math.hypot(a[0] - (b as V3)[0], a[1] - (b as V3)[1], a[2] - (b as V3)[2]));
  const s: Score = { worst: 0, exact: 0, count: truth.length, worse: 0 };
  if (now.length !== truth.length) return { worst: NaN, exact: 0, count: truth.length, worse: truth.length };
  for (let i = 0; i < truth.length; i++) { const e = err(now[i]!, truth[i]!); s.worst = Math.max(s.worst, e); if (e < (asAngle ? 1e-5 : 1e-6)) s.exact++; if (before && e > err(before[i]!, truth[i]!) + 1e-6) s.worse++; }
  return s;
}

// ---------- one case ----------
interface Case { name: string; truth: Recipe; spoil?: Partial<Spoil>; knobs?: Partial<Knobs>; expect?: Partial<Record<SnapKind, number>>; grain?: number; /** the mesh is always the TRUE part (a spoiled recipe whose slabs' outlines cross has flats inside it that no scan would have) */ clean?: boolean }
interface Result { name: string; snaps: Snap[]; out: Recipe; ms: number; sound: boolean; p95: [number, number, number]; tallies: Record<string, [Score, Score]> }
const knobsFor = (m: Prepared, over: Partial<Knobs> = {}): Knobs => ({ ...resolved(m, { ...DEFAULT_KNOBS, ...over }) });
function sound(r: Recipe, truth: Recipe): boolean {
  if (r.kind === "surfaces") return true;
  const shut = (o: Outline): boolean => isRing(o) ? o.r > 0 : o.sides.length > 0 && Math.hypot(o.sides[o.sides.length - 1]!.to[0] - o.start[0], o.sides[o.sides.length - 1]!.to[1] - o.start[1]) < 1e-12 && o.sides.every((s) => Number.isFinite(s.to[0] + s.to[1]) && (s.kind !== "arc" || Number.isFinite(s.bulge)));
  if (r.kind === "revolve" && !shut(r.profile)) return false;
  if (r.kind === "prism" && !r.slabs.every((s) => s.regions.every((g) => shut(g.outer) && g.holes.every(shut)))) return false;
  const p = prepared(tessellate(r, 0.05)), v = Math.abs(volumeOfMesh(tessellate(truth, 0.05)));
  return p.open === 0 && Math.abs(p.volume - v) < 0.03 * v;
}
function runCase(c: Case, say = true): Result {
  const sp = { ...MILD, ...c.spoil }, raw = spoiled(c.truth, sp), fr = (c.truth as { frame: Frame }).frame;
  const mesh: Mesh = c.grain ? noisy(tessellate(c.truth, 0.05), { grain: c.grain, seed: sp.seed }) : tessellate(c.clean ? c.truth : raw, 0.05), m = prepared(mesh), k = knobsFor(m, { within: 0.2, angle: 3, size: 0.5, ...c.knobs });
  const t0 = clock(), got = perfect(raw, m, k), ms = clock() - t0;
  const T = numbers(c.truth, fr), B = numbers(raw, fr), A = numbers(got.recipe, fr), tallies: Result["tallies"] = {};
  for (const key of ["corners", "centres", "radii", "dirs", "levels"] as const) tallies[key] = [score(B[key], T[key], null, key === "dirs"), score(A[key], T[key], B[key], key === "dirs")];
  const fit = (r: Recipe): number => fitOf(m, prepared(tessellate(r, 0.05)), k.within).p95, p95: [number, number, number] = [fit(raw), fit(got.recipe), 0];
  p95[2] = Math.max(p95[0] + 0.5 * k.within, k.within);
  const res: Result = { name: c.name, snaps: got.snaps, out: got.recipe, ms, sound: sound(got.recipe, c.truth), p95, tallies };
  if (say) {
    const on = got.snaps.filter((s) => s.on).length, far = got.snaps.filter((s) => s.off === "far").length, cell = (key: string): string => { const [b, a] = tallies[key]!; return a.count ? f(b.worst, key === "dirs" ? 2 : 3) + ">" + f(a.worst, key === "dirs" ? 2 : 3) + " " + a.exact + "/" + a.count + (a.worse ? " w" + a.worse : "") : "-"; };
    console.log(pad(c.name + (c.grain ? " ~" + c.grain : c.clean ? " (true)" : ""), 22) + pad(on + "+" + far + "far", 10) + pad(cell("corners"), 24) + pad(cell("radii"), 22) + pad(cell("centres"), 24) + pad(cell("dirs"), 20) + pad(cell("levels"), 20) + pad(f(p95[0]) + ">" + f(p95[1]) + " (" + f(p95[2], 2) + ")", 22) + (res.sound ? "ok " : "BAD ") + f(ms, 0) + "ms");
    if (loud) for (const s of got.snaps) console.log("      " + pad(s.id, 44) + pad(s.on ? "on" : s.off ?? "", 8) + f(s.moved) + "  [" + s.what.join(", ") + "]");
  }
  return res;
}

// ---------- the cases ----------
const rowPlate = plate(6, region(rect(110, 30), ...[-40, -20, 0, 20, 40].map((x) => ring(x, 0, 3))));
const cone: Recipe = { kind: "loft", frame: STRAIGHT, sections: Array.from({ length: 6 }, (_, i) => ({ z: 12 * i, points: Array.from({ length: 24 }, (_, j): V2 => [(20 - 2 * i) * Math.cos((TAU * j) / 24), (20 - 2 * i) * Math.sin((TAU * j) / 24)]) })) };
const oval: Recipe = { kind: "loft", frame: STRAIGHT, sections: Array.from({ length: 5 }, (_, i) => ({ z: 15 * i, points: Array.from({ length: 32 }, (_, j): V2 => [(30 - 3 * i) * Math.cos((TAU * j) / 32), (18 - 2 * i) * Math.sin((TAU * j) / 32)]) })) };
const CASES: Case[] = [
  { name: "block", truth: truthOf("block"), expect: { parallel: 2, square: 2, "round-number": 3, upright: 1 } },
  { name: "l-bracket", truth: truthOf("l-bracket"), expect: { parallel: 3, square: 3, "round-number": 5, upright: 1 } },
  { name: "plate-4-holes", truth: truthOf("plate-4-holes"), expect: { parallel: 2, square: 2, mirror: 2, "round-number": 6 } },
  { name: "slot-plate", truth: truthOf("slot-plate"), expect: { tangent: 12, mirror: 2, parallel: 4, square: 2, "round-number": 5 } },
  { name: "hex-nut", truth: truthOf("hex-nut"), expect: { "round-number": 6, mirror: 2 } },
  { name: "stepped-block", truth: truthOf("stepped-block"), expect: { parallel: 6, square: 6, mirror: 2, "round-number": 9 } },
  { name: "bolt-circle", truth: truthOf("bolt-circle"), expect: { "repeat-round": 1, mirror: 2, "round-number": 5 } },
  { name: "key", truth: truthOf("key"), expect: { tangent: 4, mirror: 1 } },
  { name: "boss-plate", truth: truthOf("boss-plate"), expect: { mirror: 2, "round-number": 6 } },
  { name: "t-profile", truth: truthOf("t-profile"), expect: { parallel: 4, square: 4, mirror: 1, "round-number": 5 } },
  { name: "link", truth: truthOf("link"), expect: { tangent: 4, mirror: 2, coaxial: 1, parallel: 2 } },
  { name: "pocket-plate", clean: true, truth: truthOf("pocket-plate"), expect: { tangent: 8, mirror: 2, level: 2, parallel: 6, square: 6 } },
  { name: "row-plate", truth: rowPlate, expect: { "repeat-row": 1, "same-size": 1 } },
  { name: "gear", truth: truthOf("gear"), spoil: { corner: 0.03 }, expect: {} },
  { name: "free-outline", truth: truthOf("free-outline"), expect: {} },
  { name: "cylinder", truth: truthOf("cylinder"), expect: { parallel: 1, square: 2, "round-number": 2, upright: 1 } },
  { name: "stepped-shaft", truth: truthOf("stepped-shaft"), expect: { parallel: 3, square: 4, "round-number": 6 } },
  { name: "knob", truth: truthOf("knob"), expect: { parallel: 2, square: 1 } },
  { name: "round-pin", truth: truthOf("round-pin"), expect: { tangent: 2, mirror: 1, parallel: 1 } },
  { name: "spool", truth: truthOf("spool"), expect: { mirror: 1, parallel: 3, square: 4 } },
  { name: "sphere", truth: truthOf("sphere"), expect: {} },
  { name: "o-ring", truth: truthOf("o-ring"), expect: {} },
  { name: "bottle", truth: truthOf("bottle"), expect: { parallel: 2 } },
  { name: "loft-cone", truth: cone, expect: { round: 6, "round-number": 6 } },
  { name: "loft-oval", truth: oval, expect: { mirror: 2, round: 5 } },
  { name: "pebble", truth: truthOf("pebble"), expect: { mirror: 2 } },
  { name: "twisted-handle", truth: truthOf("twisted-handle"), expect: {} },
];

const head = pad("part", 22) + pad("snaps", 10) + pad("corners mm  exact", 24) + pad("radii mm  exact", 22) + pad("centres mm  exact", 24) + pad("dirs deg  exact", 20) + pad("levels mm  exact", 20) + pad("p95 raw>perf (limit)", 22) + "sound time";
const missed: string[] = [], totals = new Map<SnapKind, [number, number]>(), sums = { exact: 0, count: 0, worse: 0, bad: 0, over: 0, runs: 0, twice: 0 };
function table(title: string, over: Partial<Case>): void {
  console.log("\n== " + title + "\n" + head);
  for (const c of CASES) {
    if (only && c.name !== only) continue;
    const r = runCase({ ...c, ...over, spoil: { ...c.spoil, ...over.spoil }, knobs: { ...c.knobs, ...over.knobs } });
    for (const [kind, want] of Object.entries(c.expect ?? {}) as [SnapKind, number][]) { const t = totals.get(kind) ?? [0, 0], got = r.snaps.filter((s) => s.on && s.kind === kind).length; t[0] += Math.min(want, got); t[1] += want; totals.set(kind, t); if (got < want) missed.push(c.name + " " + kind + " " + got + "/" + want); }
    for (const [, a] of Object.values(r.tallies)) { sums.exact += a.exact; sums.count += a.count; sums.worse += a.worse; }
    sums.runs++; if (new Set(r.snaps.map((s) => s.id)).size !== r.snaps.length) sums.twice++; if (!r.sound) sums.bad++; if (r.p95[1] > r.p95[2] + 1e-9) sums.over++;
  }
}
// (cells read: worst error before > after, how many came back exact of how many, w = how many ended further from the truth than they started)
table("spoiled mildly (tilt 0.15 deg, corners 0.08, radii 0.08, holes 0.08, levels 0.05); the mesh is the spoiled recipe; within 0.2, angle 3, size 0.5", {});
table("spoiled more (tilt 0.3 deg, corners 0.2, radii 0.1, holes 0.1, levels 0.1), seed 2; within 0.4, angle 3, size 0.5", { spoil: { tilt: 0.3, corner: 0.2, radius: 0.1, hole: 0.1, level: 0.1, seed: 2 }, knobs: { within: 0.4 } });
table("the mesh is the TRUE part with grain 0.1 (a scan); recipe spoiled mildly, shared levels spoiled apart, seed 3; within 0.25", { grain: 0.1, spoil: { seed: 3, apart: true }, knobs: { within: 0.25 } });
console.log("\n== per snap kind, over the tables above: found of expected (the least each part should show)");
for (const [kind, [got, want]] of [...totals].sort()) console.log("  " + pad(kind, 14) + got + " / " + want + (got < want ? "   missed " + (want - got) : ""));
console.log("  short of the least: " + (missed.join("; ") || "none"));
console.log("  numbers exact " + sums.exact + " / " + sums.count + ", ended further from the truth " + sums.worse + "; unsound results " + sums.bad + " / " + sums.runs + "; over the drift limit " + sums.over + "; runs with an id told twice " + sums.twice);

// ---------- irregular on purpose: must be left alone ----------
if (!only) {
  console.log("\n== irregular on purpose (the mesh is the recipe itself, nothing spoiled): what must NOT be snapped");
  const exactly = (r: Recipe, k: Partial<Knobs>): { recipe: Recipe; snaps: Snap[] } => { const m = prepared(tessellate(r, 0.05)); return perfect(r, m, knobsFor(m, { within: 0.2, angle: 3, size: 0.5, ...k })); };
  const tell = (name: string, ok: boolean, note: string, snaps: Snap[]): void => { console.log("  " + pad(name, 46) + (ok ? "left alone " : "WRONGLY SNAPPED ") + note + "   snaps on: " + (snaps.filter((s) => s.on).map((s) => s.id).join(" ") || "none")); };
  const corner = (r: Recipe): number => { const l = (r as { slabs: { regions: Region[] }[] }).slabs[0]!.regions[0]!.outer as Loop, a = l.start, b = l.sides[0]!.to, c = l.sides[1]!.to; return (Math.acos(dot(unit([b[0] - a[0], b[1] - a[1], 0]), unit([b[0] - c[0], b[1] - c[1], 0]))) * 180) / Math.PI; };
  { // an 88 degree corner, angle knob 1
    const lean = 40 * Math.tan((2 * Math.PI) / 180), r = plate(10, region(poly([[0, 0], [60, 0], [60 + lean, 40], [0, 40]]))), g = exactly(r, { angle: 1 });
    tell("88 degree corner (92 inside), angle 1", Math.abs(corner(g.recipe) - corner(r)) < 1e-6, "corner " + f(corner(g.recipe), 3) + " deg", g.snaps);
    const g3 = exactly(r, { angle: 3, within: 1 });
    console.log("      (the same with angle 3, within 1: corner " + f(corner(g3.recipe), 3) + " deg)");
  }
  { // a 10.3 mm hole, step 0.5, within 0.05
    const r = plate(8, region(rect(60, 40), ring(0, 0, 5.15))), g = exactly(r, { within: 0.05 }), d = 2 * ((g.recipe as { slabs: { regions: Region[] }[] }).slabs[0]!.regions[0]!.holes[0] as Ring).r;
    tell("10.3 mm hole, step 0.5, within 0.05", Math.abs(d - 10.3) < 1e-9, "diameter " + f(d, 4), g.snaps);
    const g2 = exactly(r, { within: 0.2 });
    console.log("      (the same with within 0.2: diameter " + f(2 * ((g2.recipe as { slabs: { regions: Region[] }[] }).slabs[0]!.regions[0]!.holes[0] as Ring).r, 4) + ")");
  }
  { // six holes, one 3 degrees out of place
    const holes = Array.from({ length: 6 }, (_, i) => { const a = (TAU * i) / 6 + (i === 2 ? (3 * Math.PI) / 180 : 0); return ring(28 * Math.cos(a), 28 * Math.sin(a), 4); }), r = plate(8, region(ring(0, 0, 40), ...holes)), g = exactly(r, {});
    const h = (g.recipe as { slabs: { regions: Region[] }[] }).slabs[0]!.regions[0]!, c0 = (h.outer as Ring).c, h2 = h.holes[2] as Ring, h0 = h.holes[0] as Ring;
    const a = ((Math.atan2(h2.c[1] - c0[1], h2.c[0] - c0[0]) - Math.atan2(h0.c[1] - c0[1], h0.c[0] - c0[0])) * 180) / Math.PI;
    tell("6 holes, one 3 degrees off", Math.abs(a - 123) < 0.05 && !g.snaps.some((s) => s.kind === "repeat-round" && s.on), "third hole at " + f(a, 3) + " deg from the first", g.snaps);
  }
  { // an outline 1 mm off symmetric
    const r = plate(8, region(poly([[-30, -20], [30, -20], [30, 20], [1, 20], [1, 12], [-9, 12], [-9, 20], [-30, 20]]))), g = exactly(r, {});
    const l = (g.recipe as { slabs: { regions: Region[] }[]; frame: Frame }), pts = [(l.slabs[0]!.regions[0]!.outer as Loop).start, ...(l.slabs[0]!.regions[0]!.outer as Loop).sides.map((s) => s.to)].map((p) => fromFrame(l.frame, [p[0], p[1], 0]));
    const xs = [...new Set(pts.map((p) => Math.round(p[0] * 1e6) / 1e6))].sort((u, v) => u - v);
    tell("notch 1 mm off the middle", !g.snaps.some((s) => s.kind === "mirror" && s.on && s.id.endsWith(":x")) && Math.abs(xs[1]! + 9) < 0.01 && Math.abs(xs[2]! - 1) < 0.01, "notch from x " + f(xs[1]!, 3) + " to " + f(xs[2]!, 3), g.snaps);
  }

  // ---------- the knobs ----------
  console.log("\n== the knobs: plate-4-holes and slot-plate spoiled more (seed 2), the mesh is the spoiled recipe; snaps on / far");
  for (const name of ["plate-4-holes", "slot-plate", "stepped-shaft"]) {
    const c = CASES.find((q) => q.name === name)!;
    console.log("  " + pad(name, 16) + pad("", 12) + [1, 3, 6].map((a) => pad("angle " + a, 12)).join(""));
    for (const within of [0.05, 0.2, 0.5]) console.log("  " + pad("", 16) + pad("within " + within, 12) + [1, 3, 6].map((angle) => { const r = runCase({ ...c, spoil: { tilt: 0.3, corner: 0.2, radius: 0.1, hole: 0.1, level: 0.1, seed: 2 }, knobs: { within, angle } }, false); return pad(r.snaps.filter((s) => s.on).length + " / " + r.snaps.filter((s) => s.off === "far").length + (r.sound ? "" : " BAD"), 12); }).join(""));
  }
  {
    const c = CASES.find((q) => q.name === "plate-4-holes")!, a = runCase(c, false), pick = a.snaps.filter((s) => s.on).map((s) => s.id), again = runCase(c, false);
    console.log("\n== off: plate-4-holes, each snap that was on turned off in turn (" + pick.length + " of them); the same run twice gives the same ids: " + (JSON.stringify(a.snaps) === JSON.stringify(again.snaps)));
    let honoured = 0, kept = 0;
    for (const id of pick) { const r = runCase({ ...c, knobs: { off: [id] } }, false), s = r.snaps.find((q) => q.id === id); if (s && !s.on && s.off === "person") honoured++; else if (!s) kept++; else console.log("    NOT honoured: " + id); }
    console.log("  told as off by the person and not made: " + honoured + "; no longer listed (nothing left to snap without an earlier one): " + kept);
  }

  // ---------- the drift guard ----------
  console.log("\n== the drift guard: the mesh is the TRUE block 50 x 30 x 20; the recipe handed in is the block grown by `grow` on every side, so that the round numbers near it lie AWAY from the mesh");
  for (const [grow, within] of [[0.14, 0.2], [0.1, 0.2], [0.3, 0.4], [0.05, 0.2]] as const) {
    const truth = truthOf("block"), m = prepared(tessellate(truth, 0.05)), k = knobsFor(m, { within, angle: 3, size: 0.5 }), raw = plate(20, region(rect(50 + 2 * grow, 30 + 2 * grow)));
    const got = perfect(raw, m, k), fit = (r: Recipe): number => fitOf(m, prepared(tessellate(r, 0.05)), within).p95, a = fit(raw), b = fit(got.recipe), limit = Math.max(a + 0.5 * within, within), box = numbers(got.recipe, STRAIGHT).corners;
    console.log("  grown " + grow + ", within " + within + ": p95 raw " + f(a) + " perfected " + f(b) + " limit " + f(limit) + (b <= limit + 1e-9 ? " holds" : " OVER") + "; width " + f(Math.max(...box.map((p) => p[0])) - Math.min(...box.map((p) => p[0])), 3) + "; on " + got.snaps.filter((s) => s.on).length + "; far: " + (got.snaps.filter((s) => s.off === "far").map((s) => s.id + " " + f(s.moved, 2)).join(", ") || "none"));
  }
  console.log("   the recipe is the TRUE plate-4-holes, the mesh is the plate really tilted (what the frame snap would undo is in the data)");
  for (const [tilt, within] of [[0.3, 0.3], [1, 0.3], [1, 1.2]] as const) {
    const truth = truthOf("plate-4-holes"), real = spoiled(truth, { ...MILD, tilt, shift: 0, corner: 0, radius: 0, hole: 0, level: 0, seed: 5 }), m = prepared(tessellate(real, 0.05)), k = knobsFor(m, { within, angle: 3, size: 0.5 });
    const got = perfect(real, m, k), fit = (r: Recipe): number => fitOf(m, prepared(tessellate(r, 0.05)), within).p95, a = fit(real), b = fit(got.recipe), limit = Math.max(a + 0.5 * within, within);
    console.log("  tilt " + tilt + ", within " + within + ": p95 raw " + f(a) + " perfected " + f(b) + " limit " + f(limit) + (b <= limit + 1e-9 ? " holds" : " OVER") + "; on " + got.snaps.filter((s) => s.on).map((s) => s.id).join(" ") + "; far: " + (got.snaps.filter((s) => s.off === "far").map((s) => s.id + " " + f(s.moved, 2)).join(", ") || "none"));
  }

  // ---------- many seeds; the knobs at their ends ----------
  {
    let runs = 0, thrown = 0, bad = 0, over = 0, twice = 0, exact = 0, count = 0, worse = 0, slowest = 0;
    for (let seed = 11; seed <= 14; seed++) for (const c of CASES) {
      runs++;
      try {
        const r = runCase({ ...c, spoil: { ...c.spoil, seed, tilt: 0.1 + 0.05 * (seed % 4), corner: 0.04 + 0.03 * (seed % 3) }, grain: seed % 2 ? 0.1 : undefined, knobs: { ...c.knobs, within: seed % 2 ? 0.3 : 0.2 } }, false);
        if (!r.sound) bad++; if (r.p95[1] > r.p95[2] + 1e-9) over++; if (new Set(r.snaps.map((q) => q.id)).size !== r.snaps.length) twice++; slowest = Math.max(slowest, r.ms);
        for (const [, a] of Object.values(r.tallies)) { exact += a.exact; count += a.count; worse += a.worse; }
      } catch (e) { thrown++; console.log("    THROWN " + c.name + " seed " + seed + ": " + (e as Error).message); }
    }
    console.log("\n== four more seeds of every part (odd seeds against the true part with grain 0.1): runs " + runs + ", thrown " + thrown + ", unsound " + bad + ", over the drift limit " + over + ", an id told twice " + twice + "; numbers exact " + exact + " / " + count + ", ended further from the truth " + worse + "; slowest " + f(slowest, 0) + " ms");
    const c = CASES.find((q) => q.name === "bolt-circle")!, kinds = (k: Partial<Knobs>): string => { const r = runCase({ ...c, knobs: k }, false), n = new Map<string, number>(); for (const q of r.snaps) if (q.on) n.set(q.kind, (n.get(q.kind) ?? 0) + 1); return [...n].map(([a, b]) => a + " " + b).join(", ") || "none"; };
    console.log("== the knobs at their ends, bolt-circle spoiled mildly: what is on");
    for (const [name, k] of [["as set (within 0.2, angle 3, size 0.5)", {}], ["within 0", { within: 0 }], ["angle 0", { angle: 0 }], ["size 0", { size: 0 }], ["mirror 0", { mirror: 0 }], ["repeat 0", { repeat: 0 }], ["mirror 0, repeat 0", { mirror: 0, repeat: 0 }]] as const) console.log("  " + pad(name, 40) + kinds(k));
  }

  // ---------- cuts, and recipes handed back as they came ----------
  {
    const a = (0.3 * Math.PI) / 180;
    const tilted: Frame = { o: [10.03, 0.02, 10], x: [0, 1, 0], y: unit([Math.sin(a), 0, Math.cos(a)]), z: unit([Math.cos(a), 0, -Math.sin(a)]) };
    const r: Recipe = { ...(plate(20, region(rect(50, 30))) as Recipe & { kind: "prism" }), cuts: [{ frame: tilted, regions: [region(ring(0.04, -0.03, 3.04))], z0: -40, z1: 40 }] };
    const m = prepared(tessellate(r, 0.05)), got = perfect(r, m, knobsFor(m, { within: 0.2, angle: 3, size: 0.5 })), cut = (got.recipe as { cuts: { frame: Frame; regions: Region[] }[] }).cuts[0]!, hole = cut.regions[0]!.outer as Ring, at = fromFrame(cut.frame, [hole.c[0], hole.c[1], 0]);
    console.log("\n== a cut: a hole across the block, its axis 0.3 degrees off the block's x, radius 3.04, a little off the round place");
    console.log("  axis " + cut.frame.z.map((v) => f(v, 4)).join(" ") + "; diameter " + f(2 * hole.r, 4) + "; its axis passes y " + f(at[1], 4) + " z " + f(at[2], 4) + "; snaps: " + got.snaps.filter((s) => s.id.includes("cut0")).map((s) => s.id + (s.on ? "" : "(" + s.off + ")")).join(" "));
    const surf: Recipe = { kind: "surfaces", vertices: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1], triangles: [0, 2, 1, 0, 1, 3, 1, 2, 3, 0, 3, 2], shapes: [], label: [-1, -1, -1, -1] }, back = perfect(surf, m, knobsFor(m));
    console.log("  a `surfaces` recipe comes back the very same object: " + (back.recipe === surf) + ", snaps " + back.snaps.length);
  }

  // ---------- time ----------
  console.log("\n== time on scan-sized meshes (true part with grain 0.1, refined to scan grain)");
  for (const name of ["plate-4-holes", "bolt-circle", "gear", "stepped-shaft", "pebble"]) {
    const c = CASES.find((q) => q.name === name)!, mesh = noisy(tessellate(c.truth, 0.05), { grain: 0.1, seed: 4, edge: name === "pebble" ? undefined : 1.1 }), m = prepared(mesh), raw = spoiled(c.truth, { ...MILD, seed: 4 }), k = knobsFor(m, {});
    const t0 = clock(), got = perfect(raw, m, k), ms = clock() - t0;
    console.log("  " + pad(name, 16) + m.nt + " triangles, knobs by default (within " + f(k.within, 2) + ", size " + k.size + "): " + f(ms, 0) + " ms, snaps on " + got.snaps.filter((s) => s.on).length + ", far " + got.snaps.filter((s) => s.off === "far").length);
  }
}

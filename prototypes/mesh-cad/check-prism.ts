// A self-check of app/src/meshcad/compiler/prism.ts on the corpus (prototype: never imported by app code).
//   node prototypes/mesh-cad/check-prism.ts [name|family|all] [--noise=exact,fine,scan] [-v] [--convert] [--seed=5 --voxel=1.5 --lumps=0.3 --grain=0.1] [--scale=3] [--dense=200000] [--stl=file.stl [--truth=file.stl]]
// With no name: the `prism` family, and the parts that must be refused (a ball, a vase and the like). For each part and each noise of bench.ts the mesh is converted with prismFit, made triangles again
// and measured against the part's TRUE surface (fine()): mean / p95 / worst, the gain over the mesh given, the steps and sides against the truth's recipe, how far the holes' radii and the pull
// direction are off, and the time. It prints what was measured; the last lines say which aims were missed.
// -v: the recipe's outlines, drawn in the TRUTH's frame (so that the numbers can be set beside corpus.ts). --convert: convert() is asked too, and its first plan measured the same way (`final`).
// --seed, --voxel, --lumps, --grain: another scan of the same part. --scale: the part that many times as large (tolerances must follow). --dense: the exact mesh cut to about that many triangles.
// --stl: a mesh from a file in place of the corpus (the scanner's own: scratchpad/video/<part>/work/model.stl); with --truth it is measured against that mesh as it lies.
// Scans are kept in prototypes/mesh-cad/out/cache (making one takes seconds).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import type { Mesh, Recipe, Outline, V2, V3, Frame, Knobs, Answer } from "../../app/src/meshcad/compiler/types.ts";
import { DEFAULT_KNOBS, isRing } from "../../app/src/meshcad/compiler/types.ts";
import { prepared, fitOf, type Prepared } from "../../app/src/meshcad/compiler/prepare.ts";
import { resolved } from "../../app/src/meshcad/compiler/knobs.ts";
import { tessellate } from "../../app/src/meshcad/compiler/tessellate.ts";
import { arcOf } from "../../app/src/meshcad/compiler/outline.ts";
import { prismFit } from "../../app/src/meshcad/compiler/prism.ts";
import { CORPUS, type Part } from "./corpus.ts";
import { noisy, scanLike, refined } from "./noise.ts";
import { readStl } from "./stl.ts";

const args = process.argv.slice(2), flag = (name: string): string | null => { const a = args.find((x) => x === `--${name}` || x.startsWith(`--${name}=`)); return a === undefined ? null : a.includes("=") ? a.slice(a.indexOf("=") + 1) : ""; };
const num = (name: string, or: number): number => { const v = flag(name); return v ? Number(v) : or; };
const filter = args.find((a) => !a.startsWith("-")) ?? "", verbose = args.includes("-v"), kinds = (flag("noise") || "exact,fine,scan").split(",");
const seed = num("seed", 5), voxel = num("voxel", 1.5), lumps = num("lumps", 0.3), grain = num("grain", 0.1), scale = num("scale", 1), dense = num("dense", 0), withConvert = flag("convert") !== null;
const REFUSE = ["sphere", "vase", "goblet", "cone-frustum", "o-ring", "pebble", "rock", "banana", "figure"];
const clock = (): number => Number(process.hrtime.bigint()) / 1e9;
const f = (x: number, d = 3): string => (Number.isFinite(x) ? x.toFixed(d) : String(x));
const pad = (s: string | number, n: number): string => String(s).padEnd(n), padl = (s: string | number, n: number): string => String(s).padStart(n);
const CACHE = new URL("./out/cache/", import.meta.url).pathname;

const scaled = (m: Mesh, s: number): Mesh => (s === 1 ? m : { vertices: Float64Array.from(m.vertices as ArrayLike<number>, (v) => v * s), triangles: m.triangles });
function kept(key: string, make: () => Mesh): Mesh {
  const file = `${CACHE}${key}.bin`;
  if (existsSync(file)) { const b = readFileSync(file), nv = b.readUInt32LE(0), nt = b.readUInt32LE(4), raw = b.buffer.slice(b.byteOffset + 8, b.byteOffset + 8 + 24 * nv + 12 * nt); return { vertices: new Float64Array(raw, 0, 3 * nv), triangles: new Uint32Array(raw, 24 * nv, 3 * nt) }; }
  const m = make(), V = Float64Array.from(m.vertices as ArrayLike<number>), T = Uint32Array.from(m.triangles as ArrayLike<number>), head = Buffer.alloc(8);
  head.writeUInt32LE(V.length / 3, 0); head.writeUInt32LE(T.length / 3, 4);
  mkdirSync(CACHE, { recursive: true });
  writeFileSync(file, Buffer.concat([head, Buffer.from(V.buffer), Buffer.from(T.buffer)]));
  return { vertices: V, triangles: T };
}
/** The mesh a part comes as, under one kind of noise (as bench.ts has it, but for the options above). The scale goes on before the scanner does: a large part scanned, not a scan made large. */
function input(part: Part, kind: string): Mesh {
  if (kind === "fine") return noisy(scaled(part.mesh(), scale), { grain: 0.05, lumps: 0, seed: 3 });
  if (kind === "scan") return kept(`${part.name}-s${seed}-v${voxel}-l${lumps}-g${grain}-x${scale}`, () => scanLike(scaled(part.fine(), scale), { voxel, lumps, grain, seed }));
  const m = scaled(part.mesh(), scale);
  if (dense > 0) { const p = prepared(m); return refined(m, Math.sqrt((4 * p.area) / (dense * Math.sqrt(3)))); }
  return m;
}

interface Count { slabs: number; rings: number; lines: number; arcs: number; curves: number }
type Prism = Extract<Recipe, { kind: "prism" }>;
function countOf(r: Prism): Count {
  const c: Count = { slabs: r.slabs.length, rings: 0, lines: 0, arcs: 0, curves: 0 };
  const one = (o: Outline): void => { if (isRing(o)) c.rings++; else for (const s of o.sides) { if (s.kind === "line") c.lines++; else if (s.kind === "arc") c.arcs++; else c.curves++; } };
  for (const s of r.slabs) for (const g of s.regions) { one(g.outer); g.holes.forEach(one); }
  return c;
}
const show = (c: Count): string => `${c.slabs}s ${c.rings}R ${c.lines}L ${c.arcs}A${c.curves ? ` ${c.curves}C` : ""}`;
const world = (fr: Frame, x: number, y: number, z: number): V3 => [fr.o[0] + fr.x[0] * x + fr.y[0] * y + fr.z[0] * z, fr.o[1] + fr.x[1] * x + fr.y[1] * y + fr.z[1] * z, fr.o[2] + fr.x[2] * x + fr.y[2] * y + fr.z[2] * z];
const local = (fr: Frame, p: V3): V3 => { const d: V3 = [p[0] - fr.o[0], p[1] - fr.o[1], p[2] - fr.o[2]]; return [d[0] * fr.x[0] + d[1] * fr.x[1] + d[2] * fr.x[2], d[0] * fr.y[0] + d[1] * fr.y[1] + d[2] * fr.y[2], d[0] * fr.z[0] + d[1] * fr.z[1] + d[2] * fr.z[2]]; };
/** The full circles of a recipe, in the world: the middle of each (at half its slab's height), its radius, and whether it is a hole. */
function ringsOf(r: Prism): { c: V3; r: number; hole: boolean }[] {
  const out: { c: V3; r: number; hole: boolean }[] = [];
  for (const s of r.slabs) for (const g of s.regions) { if (isRing(g.outer)) out.push({ c: world(r.frame, g.outer.c[0], g.outer.c[1], (s.z0 + s.z1) / 2), r: g.outer.r, hole: false }); for (const h of g.holes) if (isRing(h)) out.push({ c: world(r.frame, h.c[0], h.c[1], (s.z0 + s.z1) / 2), r: h.r, hole: true }); }
  return out;
}
/** Of the truth's full circles: how many were found as full circles (the same axis within 1 mm), and the worst radius error of those. */
function ringsFound(truth: Prism, got: Prism): { want: number; found: number; worst: number; bigLost: number } {
  const have = ringsOf(got), z = truth.frame.z;
  let found = 0, worst = 0, bigLost = 0;
  const want = ringsOf(truth);
  for (const t of want) {
    let best = Infinity, dr = 0;
    for (const h of have) { const d: V3 = [h.c[0] - t.c[0] * scale, h.c[1] - t.c[1] * scale, h.c[2] - t.c[2] * scale], along = d[0] * z[0] + d[1] * z[1] + d[2] * z[2], off = Math.sqrt(Math.max(0, d[0] * d[0] + d[1] * d[1] + d[2] * d[2] - along * along)) + Math.abs(h.r - t.r * scale); if (off < best) { best = off; dr = Math.abs(h.r - t.r * scale); } }
    if (best < scale) { found++; worst = Math.max(worst, dr); } else if (t.hole && t.r > 3) bigLost++;
  }
  return { want: want.length, found, worst, bigLost };
}
/** The recipe's outlines, side by side; with `into` (the truth's frame) the points are given in it, unscaled, so that they read as corpus.ts has them. */
function describe(r: Prism, into: Frame | null): string {
  const at = (p: V2, z: number): string => { if (!into) return `${f(p[0], 2)},${f(p[1], 2)}`; const w = world(r.frame, p[0], p[1], z), l = local(into, [w[0] / scale, w[1] / scale, w[2] / scale]); return `${f(l[0], 2)},${f(l[1], 2)}`; };
  const one = (o: Outline, z: number): string => {
    if (isRing(o)) return `ring(${at(o.c, z)} r${f(o.r / scale, 3)})`;
    let from = o.start;
    const parts = o.sides.map((s) => { const a = from; from = s.to; return s.kind === "line" ? `L ${at(s.to, z)}` : s.kind === "arc" ? `A ${at(s.to, z)} r${f(arcOf(a, s.to, s.bulge).r / scale, 2)} b${f(s.bulge, 3)}` : `C(${s.through.length}) ${at(s.to, z)}`; });
    return `loop[${at(o.start, z)} | ${parts.join(" | ")}]`;
  };
  return r.slabs.map((s) => { const z0 = into ? local(into, world(r.frame, 0, 0, s.z0).map((v) => v / scale) as V3)[2] : s.z0, z1 = into ? local(into, world(r.frame, 0, 0, s.z1).map((v) => v / scale) as V3)[2] : s.z1; return `    z ${f(z0, 3)}..${f(z1, 3)}:\n${s.regions.map((g) => `      ${one(g.outer, s.z0)}${g.holes.map((h) => `\n        - ${one(h, s.z0)}`).join("")}`).join("\n")}`; }).join("\n");
}

const convert = withConvert ? ((await import("../../app/src/meshcad/compiler/convert.ts")) as { convert: (mesh: Mesh, knobs: Knobs) => Answer }).convert : null;
const missed: string[] = [], gains: Record<string, number[]> = {}, finals: Record<string, number[]> = {};
const HEAD = `${pad("part", 16)}${pad("noise", 6)}${padl("tri", 7)} ${pad("answer", 8)}${padl("input", 7)}${padl("mean", 8)}${padl("p95", 8)}${padl("worst", 8)}${padl("gain", 7)}${padl("share", 7)}  ${pad("truth", 15)}${pad("got", 19)}${pad("rings", 7)}${padl("dr", 7)}${padl("dir°", 7)}${padl("s", 6)}${withConvert ? `   final: level kind ${pad("got", 19)} mean gain snaps s` : ""}`;

/** One mesh asked and measured; `part` null for a mesh from a file. */
function run(name: string, kind: string, mesh: Mesh, truth: Prepared | null, part: Part | null, wanted: boolean): void {
  const given = prepared(mesh), k = resolved(given, { ...DEFAULT_KNOBS, off: [] }), inputMean = truth ? fitOf(given, truth, 0.1).mean : NaN, t0 = clock(), got = prismFit(given, k), seconds = clock() - t0;
  const head = `${pad(name, 16)}${pad(kind, 6)}${padl(given.nt, 7)} `, want = part?.truth?.kind === "prism" ? part.truth : null;
  let line: string, r: Prism | null = null;
  if (!got || got.recipe.kind !== "prism") {
    line = `${head}${pad("null", 8)}${padl(f(inputMean), 7)}${pad("", 38)}  ${pad(want ? show(countOf(want)) : "-", 15)}${pad("", 40)}${padl(f(seconds, 2), 6)}`;
    if (wanted) missed.push(`${name} ${kind}: refused`);
  } else {
    r = got.recipe;
    const fit = truth ? fitOf(prepared(tessellate(r)), truth, 0.1) : got.fit, gain = inputMean / Math.max(fit.mean, 1e-9), c = countOf(r);
    line = `${head}${pad("prism", 8)}${padl(f(inputMean), 7)}${padl(f(fit.mean, 4), 8)}${padl(f(fit.p95), 8)}${padl(f(fit.worst), 8)}${padl(gain > 999 ? ">999" : f(gain, 1), 7)}${padl(f(got.fit.share, 2), 7)}  `;
    if (want) {
      const tc = countOf(want), rf = ringsFound(want, r), tz = want.frame.z, dir = (Math.acos(Math.min(1, Math.abs(tz[0] * r.frame.z[0] + tz[1] * r.frame.z[1] + tz[2] * r.frame.z[2]))) * 180) / Math.PI;
      const sameStructure = tc.slabs === c.slabs && tc.rings === c.rings && tc.lines === c.lines && tc.arcs === c.arcs && tc.curves === c.curves;
      line += `${pad(show(tc), 15)}${pad(show(c) + (sameStructure ? "" : " !"), 19)}${pad(`${rf.found}/${rf.want}`, 7)}${padl(rf.want ? f(rf.worst, 4) : "-", 7)}${padl(f(dir, 3), 7)}`;
      (gains[kind] ??= []).push(gain);
      if (kind === "exact" && (fit.mean > 0.005 * scale || !sameStructure || rf.worst > 0.01 * scale)) missed.push(`${name} exact: mean ${f(fit.mean, 4)}${sameStructure ? "" : ", structure"}${rf.worst > 0.01 * scale ? `, radius ${f(rf.worst, 4)}` : ""}`);
      if (kind === "fine" && fit.mean > 0.03) missed.push(`${name} fine: mean ${f(fit.mean, 4)}`);
      if (kind === "scan" && (gain < 2 || rf.bigLost || !sameStructure)) missed.push(`${name} scan: gain ${f(gain, 1)}${sameStructure ? "" : `, structure ${show(c)} for ${show(tc)}`}${rf.bigLost ? `, ${rf.bigLost} holes over 6 mm not full circles` : ""}`);
    } else {
      line += `${pad("-", 15)}${pad(show(c), 19)}${pad("", 21)}`;
      if (part && REFUSE.includes(part.name)) missed.push(`${name} ${kind}: not refused (share ${f(got.fit.share, 2)})`);
    }
    line += padl(f(seconds, 2), 6);
  }
  let final: Prism | null = null;
  if (convert) {
    const t1 = clock(), plan = convert(mesh, { ...DEFAULT_KNOBS, off: [] }).plans[0]!, s = clock() - t1, rec = plan.recipe;
    const fit = truth ? fitOf(rec ? prepared(tessellate(rec)) : given, truth, 0.1) : plan.fit, gain = inputMean / Math.max(fit.mean, 1e-9);
    if (rec?.kind === "prism") final = rec;
    if (wanted) (finals[kind] ??= []).push(gain);
    line += `   ${plan.level} ${pad(rec ? rec.kind : "mesh", 8)} ${pad(final ? show(countOf(final)) : "", 19)}${padl(f(fit.mean, 4), 8)}${padl(gain > 999 ? ">999" : f(gain, 1), 7)}${padl(plan.snaps.filter((x) => x.on).length, 4)}${padl(f(s, 2), 6)}`;
  }
  console.log(line);
  if (verbose) {
    if (want) console.log(`  truth:\n${describe({ ...want, frame: { ...want.frame, o: want.frame.o.map((v) => v * scale) as V3 }, slabs: want.slabs.map((s) => ({ z0: s.z0 * scale, z1: s.z1 * scale, regions: tessellateScaled(s.regions) })) }, want.frame)}`);
    if (r) console.log(`  prismFit:\n${describe(r, want ? want.frame : null)}`);
    if (final) console.log(`  final:\n${describe(final, want ? want.frame : null)}`);
  }
}
/** Regions that many times (`scale`) as large. */
function tessellateScaled(regions: Prism["slabs"][number]["regions"]): Prism["slabs"][number]["regions"] {
  const p = (q: V2): V2 => [q[0] * scale, q[1] * scale];
  const one = (o: Outline): Outline => (isRing(o) ? { c: p(o.c), r: o.r * scale } : { start: p(o.start), sides: o.sides.map((s) => (s.kind === "curve" ? { kind: s.kind, to: p(s.to), through: s.through.map(p) } : s.kind === "arc" ? { kind: s.kind, to: p(s.to), bulge: s.bulge } : { kind: s.kind, to: p(s.to) })) });
  return regions.map((g) => ({ outer: one(g.outer), holes: g.holes.map(one) }));
}

console.log(HEAD);
const stl = flag("stl");
if (stl) {
  const truthFile = flag("truth");
  run(stl.split("/").slice(-3, -2)[0] ?? "stl", "file", readStl(stl), truthFile ? prepared(readStl(truthFile)) : null, null, false);
} else for (const part of CORPUS) {
  const wanted = part.family === "prism", listed = filter ? filter === "all" || filter.split(",").some((x) => part.name === x || part.family === x) : wanted || REFUSE.includes(part.name);
  if (!listed) continue;
  let truth: Prepared | null = null;
  for (const kind of kinds) {
    truth ??= prepared(scaled(part.fine(), scale));
    run(part.name, kind, input(part, kind), truth, part, wanted);
  }
}
const middle = (v: number[]): string => { const s = [...v].sort((a, b) => a - b); return s.length ? f(s[s.length >> 1]!, 1) : "-"; };
for (const kind of kinds) if (gains[kind]) console.log(`${kind}: middle gain of prismFit ${middle(gains[kind]!)}${finals[kind] ? `, of convert's first plan ${middle(finals[kind]!)}` : ""} (${gains[kind]!.length} parts)`);
console.log(missed.length ? `\naims missed (${missed.length}):\n${missed.map((m) => `  ${m}`).join("\n")}` : "\nall aims met");

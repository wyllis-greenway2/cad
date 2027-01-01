// A self-check of app/src/meshcad/compiler/revolve.ts on the corpus (prototype: never imported by app code). It prints what was measured; nothing here is a gate.
//   node prototypes/mesh-cad/check-revolve.ts [nameFilter] [--noise=exact,fine,scan] [--refuse] [--sides] [--seed=5 --lumps=0.3 --grain=0.1 --voxel=1.5: the scan's]
//     [--scale=3: the mesh as given made that many times larger (the same file in other units); mean, p95, worst and mm are then told divided by it, so a row reads as its unscaled one should]
//     [--dense=200000: the mesh as given cut finer (the same surface) until it has that many triangles]
//     [--real=DIR: instead of the corpus, every DIR/<part>/work/model.stl (a scanner's mesh; DIR/<part>/truth.stl, when there, is what it was a scan of): the answer, and how far it stands
//      from the mesh and from the truth. Those meshes are swollen and 1 to 5 mm off: a sensible outline, or a refusal where under nine tenths is turned, is all that is asked.]
// The turned parts of the corpus (and a cup, a tube and a thin-walled bowl made here: hollow parts; and a shaft with small rounds) under the three noises of bench.ts, then the parts that must be refused
// (--refuse: only those; every prism, mixed and free part, and two thin square plates made here, which `turnAxis` alone takes for nearly turned).
// Columns: tri; share (of the surface that is turned, as revolve.ts takes it), spread (how far the surface stands off the raw turned outline; in the refusal list both are turnAxis's own); in: the input mesh to the true surface (mean); mean / p95 / worst: the result to the true surface; gain: in / mean;
// sides got against the truth's (L line, A arc, C curve; = when the same; a ! after them: the outline is not closed, not counterclockwise or left of the axis); axis: degrees and mm (the furthest of the truth's axis, over the part's height, from the one found); ms.
import type { Mesh, Loop, Frame, V2, V3, Recipe } from "../../app/src/meshcad/compiler/types.ts";
import { DEFAULT_KNOBS } from "../../app/src/meshcad/compiler/types.ts";
import { prepared, fitOf, type Prepared } from "../../app/src/meshcad/compiler/prepare.ts";
import { resolved } from "../../app/src/meshcad/compiler/knobs.ts";
import { tessellate, areaOf } from "../../app/src/meshcad/compiler/tessellate.ts";
import { turnedOf, revolveOf } from "../../app/src/meshcad/compiler/revolve.ts";
import { turnAxis } from "../../app/src/meshcad/compiler/global.ts";
import { arcOf } from "../../app/src/meshcad/compiler/outline.ts";
import { CORPUS, type Part } from "./corpus.ts";
import { noisy, scanLike, refined } from "./noise.ts";
import { readStl } from "./stl.ts";
import { existsSync, readdirSync } from "node:fs";

const args = process.argv.slice(2), flag = (name: string): string | null => { const a = args.find((x) => x === `--${name}` || x.startsWith(`--${name}=`)); return a === undefined ? null : a.includes("=") ? a.slice(a.indexOf("=") + 1) : ""; };
const filter = args.find((a) => !a.startsWith("--")) ?? "", kinds = (flag("noise") || "exact,fine,scan").split(",");
const num = (name: string, or: number): number => { const v = flag(name); return v ? Number(v) : or; };
const clock = (): number => Number(process.hrtime.bigint()) / 1e6;
const f = (x: number, d = 3): string => (Number.isFinite(x) ? x.toFixed(d) : "-");
const pad = (s: string | number, n: number): string => String(s).padEnd(n), padl = (s: string | number, n: number): string => String(s).padStart(n);

/** The mesh a part comes as, under one kind of noise (as bench.ts `input`). */
function input(part: Part, kind: string): Mesh {
  let mesh = kind === "fine" ? noisy(part.mesh(), { grain: 0.05, lumps: 0, seed: 3 }) : kind === "scan" ? scanLike(part.fine(), { voxel: num("voxel", 1.5), lumps: num("lumps", 0.3), grain: num("grain", 0.1), seed: num("seed", 5) }) : part.mesh();
  const dense = num("dense", 0), from = mesh;
  for (let e = 2; dense > 0 && mesh.triangles.length / 3 < dense && e > 0.02; e *= 0.8) mesh = refined(from, e);
  return larger(mesh);
}
const SCALE = num("scale", 1);
const larger = (m: Mesh): Mesh => (SCALE === 1 ? m : { vertices: Float64Array.from(m.vertices as ArrayLike<number>, (x) => x * SCALE), triangles: m.triangles });
// ---------- parts made here ----------
const TILTED: Frame = (() => { const z: V3 = [0.36, -0.48, 0.8], x: V3 = [0.8, 0.6, 0]; return { o: [12, -7, 30], x, y: [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]], z }; })();
const poly = (p: V2[]): Loop => ({ start: p[0]!, sides: [...p.slice(1), p[0]!].map((to) => ({ kind: "line" as const, to })) });
function made(name: string, family: Part["family"], truth: Recipe): Part {
  let coarse: Mesh | undefined, fine: Mesh | undefined;
  return { name, family, truth, levelExpected: 1, mesh: () => (coarse ??= tessellate(truth, 0.1)), fine: () => (fine ??= tessellate(truth, 0.004)) };
}
const plate = (side: number, thick: number): Recipe => ({ kind: "prism", frame: TILTED, slabs: [{ z0: 0, z1: thick, regions: [{ outer: poly([[-side / 2, -side / 2], [side / 2, -side / 2], [side / 2, side / 2], [-side / 2, side / 2]]), holes: [] }] }] });
const PARTS: Part[] = [...CORPUS,
  made("cup", "revolve", { kind: "revolve", frame: TILTED, profile: poly([[0, 0], [20, 0], [20, 40], [17, 40], [17, 3], [0, 3]]) }),
  made("tube", "revolve", { kind: "revolve", frame: TILTED, profile: poly([[12, 0], [15, 0], [15, 60], [12, 60]]) }),
  made("bowl", "revolve", { kind: "revolve", frame: TILTED, profile: { start: [0, -30], sides: [{ kind: "arc", to: [30, 0], bulge: -Math.tan(Math.PI / 8) / 2 }, { kind: "line", to: [27, 0] }, { kind: "arc", to: [0, -27], bulge: Math.tan(Math.PI / 8) / 2 }, { kind: "line", to: [0, -30] }] } }),
  // (a shaft with a fillet of 1.5 at its shoulder and its end rounded by 1: small rounds that are meant must stay on an exact mesh)
  made("filleted-shaft", "revolve", { kind: "revolve", frame: TILTED, profile: { start: [0, 0], sides: [{ kind: "line", to: [14, 0] }, { kind: "line", to: [14, 20] }, { kind: "line", to: [9.5, 20] }, { kind: "arc", to: [8, 21.5], bulge: Math.tan(Math.PI / 8) / 2 }, { kind: "line", to: [8, 49] }, { kind: "arc", to: [7, 50], bulge: -Math.tan(Math.PI / 8) / 2 }, { kind: "line", to: [0, 50] }, { kind: "line", to: [0, 0] }] } }),
  // (a shaft with a fillet of 5 and a chamfer of 3: rounds large enough to be kept on a scan, beside corners the scan rounded)
  made("big-fillet", "revolve", { kind: "revolve", frame: TILTED, profile: { start: [0, 0], sides: [{ kind: "line", to: [20, 0] }, { kind: "line", to: [20, 15] }, { kind: "line", to: [15, 15] }, { kind: "arc", to: [10, 20], bulge: Math.tan(Math.PI / 8) / 2 }, { kind: "line", to: [10, 50] }, { kind: "line", to: [7, 53] }, { kind: "line", to: [0, 53] }, { kind: "line", to: [0, 0] }] } }),
  made("square-plate-4", "prism", plate(40, 4)), made("square-plate-2", "prism", plate(60, 2))];

const kindsOf = (l: Loop): string => { const n = { line: 0, arc: 0, curve: 0 }; for (const s of l.sides) n[s.kind]++; return `${n.line ? n.line + "L" : ""}${n.arc ? n.arc + "A" : ""}${n.curve ? n.curve + "C" : ""}`; };
function sidesText(l: Loop): string {
  let from = l.start;
  const out: string[] = [`(${f(from[0], 2)},${f(from[1], 2)})`];
  for (const s of l.sides) { out.push(`${s.kind === "line" ? "L" : s.kind === "arc" ? `A[r${f(arcOf(from, s.to, s.bulge).r, 2)}]` : `C[${s.through.length}]`}(${f(s.to[0], 2)},${f(s.to[1], 2)})`); from = s.to; }
  return out.join(" ");
}
/** Whether the outline is one a turned part can have: closed, counterclockwise, nowhere left of the axis. */
function sound(l: Loop): boolean {
  const last = l.sides[l.sides.length - 1];
  if (!last || last.to[0] !== l.start[0] || last.to[1] !== l.start[1] || !(areaOf(l) > 0)) return false;
  return l.start[0] >= 0 && l.sides.every((s) => s.to[0] >= 0 && (s.kind !== "curve" || s.through.every((q) => q[0] >= 0)));
}
/** How far the true axis stands from the one found: the angle between them, degrees, and the furthest of the true axis's points over the part's height from the found one, mm. */
function axisError(truth: Frame, got: Frame, h0: number, h1: number): { deg: number; mm: number } {
  const c = Math.abs(truth.z[0] * got.z[0] + truth.z[1] * got.z[1] + truth.z[2] * got.z[2]);
  let mm = 0;
  for (const h of [h0, h1]) {
    const p: V3 = [truth.o[0] + h * truth.z[0] - got.o[0], truth.o[1] + h * truth.z[1] - got.o[1], truth.o[2] + h * truth.z[2] - got.o[2]], t = p[0] * got.z[0] + p[1] * got.z[1] + p[2] * got.z[2];
    mm = Math.max(mm, Math.sqrt(Math.max(0, p[0] * p[0] + p[1] * p[1] + p[2] * p[2] - t * t)));
  }
  return { deg: (Math.acos(Math.min(1, c)) * 180) / Math.PI, mm };
}

interface Row { noise: string; mean: number; gain: number; same: boolean; ms: number; got: boolean }
const rows: Row[] = [], REAL = flag("real");
if (REAL === null && flag("refuse") === null) {
  console.log(`${pad("part", 16)}${pad("noise", 6)}${padl("tri", 7)}${padl("share", 7)}${padl("spread", 8)}${padl("in", 8)}${padl("mean", 8)}${padl("p95", 8)}${padl("worst", 8)}${padl("gain", 7)}  ${pad("sides (truth)", 22)}${padl("deg", 7)}${padl("mm", 7)}${padl("ms", 6)}`);
  for (const part of PARTS) {
    if (part.family !== "revolve" || (filter && !part.name.includes(filter) && part.family !== filter) || !part.truth || part.truth.kind !== "revolve") continue;
    const truth = prepared(larger(part.fine())), want = kindsOf(part.truth.profile), S = SCALE;
    let h0 = Infinity, h1 = -Infinity;
    { let from = part.truth.profile.start; for (const s of part.truth.profile.sides) { h0 = Math.min(h0, from[1], s.to[1]); h1 = Math.max(h1, from[1], s.to[1]); from = s.to; } }
    for (const kind of kinds) {
      const mesh = input(part, kind), given = prepared(mesh), knobs = resolved(given, { ...DEFAULT_KNOBS, off: [] }), inMean = fitOf(given, truth, 0.1 * S).mean / S;
      const t0 = clock(), got = turnedOf(given, knobs), ms = clock() - t0;
      if (!got) { const t = turnAxis(given, { share: 0 }); console.log(`${pad(part.name, 16)}${pad(kind, 6)}${padl(given.nt, 7)}${padl(f(t?.share ?? NaN), 7)}${padl(f(t?.spread ?? NaN), 8)}${padl(f(inMean), 8)}  REFUSED${padl(f(ms, 0), 50)}`); rows.push({ noise: kind, mean: NaN, gain: NaN, same: false, ms, got: false }); continue; }
      const raw = fitOf(prepared(tessellate(got.recipe)), truth, 0.1 * S), fit = { mean: raw.mean / S, p95: raw.p95 / S, worst: raw.worst / S }, have = kindsOf(got.recipe.profile), ball = part.name === "sphere";
      const o = part.truth.frame.o, far = axisError({ ...part.truth.frame, o: [o[0] * S, o[1] * S, o[2] * S] }, got.recipe.frame, h0 * S, h1 * S), err = { deg: far.deg, mm: far.mm / S };
      rows.push({ noise: kind, mean: fit.mean, gain: inMean / Math.max(fit.mean, 1e-9), same: have === want, ms, got: true });
      console.log(`${pad(part.name, 16)}${pad(kind, 6)}${padl(given.nt, 7)}${padl(f(got.share), 7)}${padl(f(got.rough), 8)}${padl(f(inMean), 8)}${padl(f(fit.mean, 4), 8)}${padl(f(fit.p95), 8)}${padl(f(fit.worst), 8)}${padl(inMean / fit.mean > 999 ? ">999" : f(inMean / fit.mean, 1), 7)}  ${pad((have === want ? `= ${want}` : `${have} (${want})`) + (sound(got.recipe.profile) ? "" : " !"), 22)}${padl(ball ? "any" : f(err.deg, 3), 7)}${padl(ball ? "any" : f(err.mm), 7)}${padl(f(ms, 0), 6)}`);
      if (flag("sides") !== null) console.log(`      knobs ${f(knobs.within)}/${f(knobs.detail)} used ${f(got.within)}/${f(got.detail)} noise ${f(given.noise)} rms ${f(got.rms)} worst ${f(got.worst)} free ${f(got.free, 2)}\n      ${sidesText(got.recipe.profile)}`);
    }
  }
  console.log(`\n${pad("noise", 6)}${padl("cases", 6)}${padl("found", 6)}${padl("sides=", 7)}${padl("mean", 8)}${padl("worst mean", 11)}${padl("gain mid", 9)}${padl("gain least", 11)}${padl("ms mean", 8)}${padl("ms most", 8)}`);
  for (const kind of kinds) {
    const all = rows.filter((r) => r.noise === kind), set = all.filter((r) => r.got), gains = set.map((r) => r.gain).sort((a, b) => a - b);
    if (all.length) console.log(`${pad(kind, 6)}${padl(all.length, 6)}${padl(set.length, 6)}${padl(set.filter((r) => r.same).length, 7)}${padl(f(set.reduce((s, r) => s + r.mean, 0) / set.length, 4), 8)}${padl(f(Math.max(...set.map((r) => r.mean)), 4), 11)}${padl(f(gains[gains.length >> 1] ?? NaN, 1), 9)}${padl(f(gains[0] ?? NaN, 1), 11)}${padl(f(all.reduce((s, r) => s + r.ms, 0) / all.length, 0), 8)}${padl(f(Math.max(...all.map((r) => r.ms)), 0), 8)}`);
  }
}

// ---------- what must be refused (and what comes back for turned bodies with something added) ----------
if (REAL === null && (!filter || flag("refuse") !== null)) {
  console.log(`\n${pad("not turned", 20)}${pad("noise", 6)}${padl("tri", 7)}${padl("share", 7)}${padl("spread", 8)}  answer${padl("ms", 24)}`);
  for (const part of PARTS) {
    if (part.family === "revolve" || part.family === "loft" || (filter && !part.name.includes(filter) && part.family !== filter)) continue;
    for (const kind of kinds) {
      if (kind === "fine" && part.family !== "prism") continue; // (the formula parts are fine meshes already)
      const given: Prepared = prepared(input(part, kind)), knobs = resolved(given, { ...DEFAULT_KNOBS, off: [] });
      const t0 = clock(), got = revolveOf(given, knobs), ms = clock() - t0, t = turnAxis(given, { share: 0 });
      console.log(`${pad(part.name, 20)}${pad(kind, 6)}${padl(given.nt, 7)}${padl(f(t?.share ?? NaN), 7)}${padl(f(t?.spread ?? NaN), 8)}  ${pad(got && got.kind === "revolve" ? `TURNED ${kindsOf(got.profile)}` : "refused", 22)}${padl(f(ms, 0), 8)}`);
    }
  }
}

// ---------- a scanner's own meshes (--real=DIR) ----------
if (REAL) {
  console.log(`${pad("scanned", 12)}${padl("tri", 7)}${padl("size", 6)}${padl("in", 8)}  answer (to the mesh: mean p95; to the truth: mean p95 worst)${padl("ms", 12)}`);
  for (const name of readdirSync(REAL).sort()) {
    const file = `${REAL}/${name}/work/model.stl`, true0 = `${REAL}/${name}/truth.stl`;
    if (!existsSync(file) || (filter && !name.includes(filter))) continue;
    try {
      const given = prepared(larger(readStl(file))), truth = existsSync(true0) ? prepared(larger(readStl(true0))) : null, knobs = resolved(given, { ...DEFAULT_KNOBS, off: [] });
      const inMean = truth ? fitOf(given, truth, 0.1 * SCALE).mean / SCALE : NaN, t0 = clock(), got = turnedOf(given, knobs), ms = clock() - t0;
      if (!got) { console.log(`${pad(name, 12)}${padl(given.nt, 7)}${padl(f(given.size, 0), 6)}${padl(f(inMean), 8)}  refused${padl(f(ms, 0), 60)}`); continue; }
      const out = prepared(tessellate(got.recipe)), a = fitOf(out, given, 0.1 * SCALE), b = truth ? fitOf(out, truth, 0.1 * SCALE) : null;
      console.log(`${pad(name, 12)}${padl(given.nt, 7)}${padl(f(given.size, 0), 6)}${padl(f(inMean), 8)}  TURNED ${pad(kindsOf(got.recipe.profile) + (sound(got.recipe.profile) ? "" : " !"), 10)} share ${f(got.share)} mesh ${f(a.mean / SCALE)} ${f(a.p95 / SCALE)} truth ${b ? `${f(b.mean / SCALE)} ${f(b.p95 / SCALE)} ${f(b.worst / SCALE)}` : "-"}${padl(f(ms, 0), 8)}`);
      if (flag("sides") !== null) console.log(`      used ${f(got.within)}/${f(got.detail)} rms ${f(got.rms)} worst ${f(got.worst)}\n      ${sidesText(got.recipe.profile)}`);
    } catch (e) { console.log(`${pad(name, 12)} FAILED ${String(e)}`); }
  }
}

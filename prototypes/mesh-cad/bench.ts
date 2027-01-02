// The Mesh to CAD test bed's scoreboard (prototype: never imported by app code).
//   node prototypes/mesh-cad/bench.ts [nameFilter] [--noise=exact,fine,scan] [--json=out.json] [--self] [--check] [--plans]
// For each part of the corpus and each kind of noise it asks app/src/meshcad/compiler/convert.ts for a plan, makes the best plan's recipe triangles again and measures how far they stand from the
// TRUE surface. --self: no converter; the truth's own recipe is scored in its place (what a perfect converter would reach), beside the raw mesh. --check: the test bed's own checks (closed meshes,
// volumes against formulas, what the scan re-mesher does to a block, timings). --plans: under each row every plan of the answer (level, kind, its fit to the GIVEN mesh, snaps on, notes).
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type { Mesh, Recipe, Knobs, Answer, Loop } from "../../app/src/meshcad/compiler/types.ts";
import { DEFAULT_KNOBS } from "../../app/src/meshcad/compiler/types.ts";
import { prepared, nearestOn, fitOf, type Prepared } from "../../app/src/meshcad/compiler/prepare.ts";
import { tessellate, volumeOf, volumeOfMesh, areaOf, outlinePoints } from "../../app/src/meshcad/compiler/tessellate.ts";
import { CORPUS, type Part } from "./corpus.ts";
import { noisy, scanLike } from "./noise.ts";

const args = process.argv.slice(2), flag = (name: string): string | null => { const a = args.find((x) => x === `--${name}` || x.startsWith(`--${name}=`)); return a === undefined ? null : a.includes("=") ? a.slice(a.indexOf("=") + 1) : ""; };
const filter = args.find((a) => !a.startsWith("--")) ?? "", kinds = (flag("noise") || "exact,fine,scan").split(",").filter((k) => ["exact", "fine", "scan"].includes(k)), json = flag("json");
const clock = (): number => Number(process.hrtime.bigint()) / 1e9;
const f = (x: number, d = 3): string => (Number.isFinite(x) ? x.toFixed(d) : String(x));
const pad = (s: string | number, n: number): string => String(s).padEnd(n);
const padl = (s: string | number, n: number): string => String(s).padStart(n);

/** The mesh a part comes as, under one kind of noise. */
function input(part: Part, kind: string): Mesh {
  if (kind === "fine") return noisy(part.mesh(), { grain: 0.05, lumps: 0, seed: 3 });
  if (kind === "scan") return scanLike(part.fine(), { voxel: 1.5, lumps: 0.3, grain: 0.1, seed: 5 });
  return part.mesh();
}

// ---------- the test bed's own checks ----------
function check(): void {
  let bad = 0;
  const say = (ok: boolean, text: string): void => { if (!ok) bad++; console.log(`${ok ? "ok  " : "FAIL"} ${text}`); };
  console.log("-- every corpus mesh is closed and faces outward");
  let t0 = clock();
  for (const part of CORPUS) {
    try {
      const a = clock(), m = prepared(part.mesh()), b = clock(), fine = prepared(part.fine()), c = clock();
      const apart = fitOf(m, fine, 0.1, 2000);
      say(m.open === 0 && m.crowded === 0 && m.volume > 0 && fine.open === 0 && fine.crowded === 0 && fine.volume > 0 && m.comps === 1,
        `${pad(part.name, 20)} ${pad(part.family, 8)} ${padl(m.nt, 7)} tri (open ${m.open}, crowded ${m.crowded}, pieces ${m.comps}, ${f(b - a, 2)} s)  fine ${padl(fine.nt, 7)} tri (open ${fine.open}, crowded ${fine.crowded}, ${f(c - b, 2)} s)  vol ${f(m.volume, 0)} / ${f(fine.volume, 0)}  size ${f(m.size, 0)}  mesh to fine mean ${f(apart.mean, 4)} worst ${f(apart.worst, 3)}`);
    } catch (e) { say(false, `${part.name}: ${(e as Error).message}`); }
  }
  console.log(`   (${f(clock() - t0, 1)} s for all)`);

  console.log("-- volumes against formulas (tessellate at the default sag, and volumeOf)");
  const PI = Math.PI, known: Record<string, number> = {
    cylinder: PI * 225 * 40, washer: PI * (400 - 64) * 3, sphere: (4 / 3) * PI * 25 ** 3, "o-ring": 2 * PI * PI * 30 * 25, "cone-frustum": (PI * 40 * (625 + 300 + 144)) / 3,
    "round-pin": PI * 64 * 40 + (4 / 3) * PI * 512, "sphere-on-stem": PI * 25 * 30 + (4 / 3) * PI * 15 ** 3 - (PI * (15 - Math.sqrt(200)) ** 2 * (45 - (15 - Math.sqrt(200)))) / 3,
    block: 50 * 30 * 20, "plate-4-holes": (80 * 50 - 4 * PI * 16) * 6, "slot-plate": (90 * 40 - (4 - PI) * 64 - (30 * 10 + PI * 25)) * 5, "hex-nut": ((3 * Math.sqrt(3)) / 2 * 225 - PI * 64) * 12,
    "stepped-block": 36000 + 16000 + 4000, "bolt-circle": (PI * 1600 - PI * 100 - 6 * PI * 16) * 8, "boss-plate": (3500 - PI * 36) * 8 + PI * (225 - 36) * 20, "pocket-plate": 4800 * 4 + (4800 - (1500 - (4 - PI) * 25)) * 8,
    link: (46 * 24 + PI * 144 - 2 * PI * 25) * 6, "l-bracket": (60 * 8 + 8 * 32) * 30,
  };
  for (const part of CORPUS) {
    const want = known[part.name];
    if (want === undefined || !part.truth) continue;
    const got = prepared(tessellate(part.truth)).volume, said = volumeOf(part.truth);
    say(Math.abs(got / want - 1) < 1e-3 && Math.abs(said / want - 1) < 1e-6, `${pad(part.name, 16)} formula ${f(want, 2)}  tessellate ${f(got, 2)} (${f((got / want - 1) * 100, 4)} %)  volumeOf ${f(said, 3)} (${((said / want - 1) * 100).toExponential(1)} %)`);
  }

  console.log("-- outlines");
  const half: Loop = { start: [-1, 0], sides: [{ kind: "arc", to: [1, 0], bulge: 0.5 }, { kind: "line", to: [-1, 0] }] }; // (an arc to the left of the way from start to end: here above the line, walked clockwise)
  const hp = outlinePoints(half, 1e-4), top = Math.max(...hp.map((p) => p[1]));
  say(Math.abs(top - 1) < 1e-3 && Math.abs(areaOf(half) + PI / 2) < 1e-9, `half circle, bulge +0.5: top at y ${f(top, 4)} (want 1), area ${f(areaOf(half), 6)} (want ${f(-PI / 2, 6)}: it is walked clockwise)`);
  const wave: Loop = { start: [0, 0], sides: [{ kind: "line", to: [40, 0] }, { kind: "curve", to: [0, 0], through: [[45, 20], [20, 30], [-5, 20]] }] };
  for (const chord of [0.2, 0.02]) {
    const coarse = outlinePoints(wave, chord), fine = outlinePoints(wave, 1e-5);
    let worst = 0;
    for (let i = 0; i < coarse.length; i++) { // (the middle of each straight piece, against the fine row)
      const a = coarse[i]!, b = coarse[(i + 1) % coarse.length]!, mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      let d = Infinity;
      for (let k = 0; k < fine.length; k++) {
        const p = fine[k]!, q = fine[(k + 1) % fine.length]!, ux = q[0] - p[0], uy = q[1] - p[1], t = Math.max(0, Math.min(1, ((mx - p[0]) * ux + (my - p[1]) * uy) / (ux * ux + uy * uy || 1)));
        d = Math.min(d, Math.hypot(p[0] + t * ux - mx, p[1] + t * uy - my));
      }
      worst = Math.max(worst, d);
    }
    say(worst <= chord * 1.05 && [[45, 20], [20, 30], [-5, 20]].every((t) => coarse.some((q) => Math.hypot(q[0] - t[0]!, q[1] - t[1]!) < 1e-9)), `curve side at sag ${chord}: ${coarse.length} points, worst sag ${f(worst, 4)}, goes through its points`);
  }

  console.log("-- a prism whose step is flush with the slab under it (outlines touch: each slab closed on its own)");
  const flush: Recipe = { kind: "prism", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, slabs: [
    { z0: 0, z1: 10, regions: [{ outer: { start: [0, 0], sides: [{ kind: "line", to: [40, 0] }, { kind: "line", to: [40, 30] }, { kind: "line", to: [0, 30] }, { kind: "line", to: [0, 0] }] }, holes: [] }] },
    { z0: 10, z1: 20, regions: [{ outer: { start: [0, 0], sides: [{ kind: "line", to: [20, 0] }, { kind: "line", to: [20, 30] }, { kind: "line", to: [0, 30] }, { kind: "line", to: [0, 0] }] }, holes: [] }] }] };
  const fm = prepared(tessellate(flush));
  console.log(`     pieces ${fm.comps}, open ${fm.open}, volume ${f(fm.volume, 1)} (want 18000), area ${f(fm.area, 0)} (one skin would have 4600; the flats left inside add 1200)`);

  console.log("-- the scan re-mesher on a 50 mm block (voxel 1.5)");
  const cube: Recipe = { kind: "prism", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, slabs: [{ z0: 0, z1: 50, regions: [{ outer: { start: [0, 0], sides: [{ kind: "line", to: [50, 0] }, { kind: "line", to: [50, 50] }, { kind: "line", to: [0, 50] }, { kind: "line", to: [0, 0] }] }, holes: [] }] }] };
  const truth = prepared(tessellate(cube));
  for (const o of [{ lumps: 0, grain: 0 }, { lumps: 0.3, grain: 0.1 }, { lumps: 0.6, grain: 0.3 }]) {
    t0 = clock();
    const scan = prepared(scanLike(tessellate(cube), { voxel: 1.5, seed: 5, ...o })), secs = clock() - t0, fit = fitOf(scan, truth, 0.5), near = nearestOn(scan);
    // how far the skin stays from the true edges (their middles) and corners, and from the middles of the faces
    const e = [0, 25, 50], edges: number[] = [], corners: number[] = [], faces: number[] = [];
    for (const x of e) for (const y of e) for (const z of e) { const mids = +(x === 25) + +(y === 25) + +(z === 25), d = near(x, y, z).d; if (mids === 0) corners.push(d); else if (mids === 1) edges.push(d); else if (mids === 2) faces.push(d); }
    const mean = (v: number[]): number => v.reduce((s, x) => s + x, 0) / v.length;
    say(scan.open === 0 && scan.volume > 0 && scan.nt >= 20000 && scan.nt <= 60000, `lumps ${o.lumps} grain ${o.grain}: ${scan.nt} tri, open ${scan.open}, pieces ${scan.comps}, volume ${f(scan.volume, 0)} (125000), noise read ${f(scan.noise)}, to truth mean ${f(fit.mean)} p95 ${f(fit.p95)} worst ${f(fit.worst)}; off the faces' middles ${f(mean(faces))}, the edges ${f(mean(edges))}, the corners ${f(mean(corners))}; ${f(secs, 2)} s`);
  }
  console.log(bad ? `${bad} checks failed` : "all checks passed");
}

// ---------- the scoreboard ----------
interface Row { part: string; family: string; noise: string; triangles: number; levelExpected: number; levelGot: number | null; kind: string; inputMean: number; mean: number; p95: number; worst: number; gain: number; seconds: number; /** what was made perfect in the first plan: snaps that are on */ snaps: number; /** every plan of the answer, in its order */ plans: string[]; error?: string }

async function main(): Promise<void> {
  if (flag("check") !== null) { check(); return; }
  let self = flag("self") !== null, convert: ((mesh: Mesh, knobs: Knobs) => Answer) | null = null;
  if (!self) {
    try { convert = ((await import("../../app/src/meshcad/compiler/convert.ts")) as { convert: (mesh: Mesh, knobs: Knobs) => Answer }).convert; } catch (e) {
      console.log(`app/src/meshcad/compiler/convert.ts could not be loaded (${(e as Error).message.split("\n")[0]}).`);
      console.log("The converter is not there yet, so NOTHING IS BEING CONVERTED in this run: it goes on as --self (the truth's own recipe stands in for the converter's answer).\n");
      self = true;
    }
  }
  const rows: Row[] = [];
  console.log(`${pad("part", 20)}${pad("family", 8)}${pad("noise", 6)}${padl("tri", 7)}  ${pad("level", 6)}${pad("kind", 9)}${padl("input", 8)}${padl("mean", 8)}${padl("p95", 8)}${padl("worst", 8)}${padl("gain", 8)}${padl("s", 7)}${padl("snaps", 7)}`);
  console.log(`${pad("", 41)}  ${pad("want/got", 15)}${padl("mean", 8)}${pad("   (the result to the true surface)", 24)}`);
  for (const part of CORPUS) {
    if (filter && !part.name.includes(filter) && part.family !== filter) continue;
    let truth: Prepared | null = null;
    for (const kind of kinds) {
      const row: Row = { part: part.name, family: part.family, noise: kind, triangles: 0, levelExpected: part.levelExpected, levelGot: null, kind: "-", inputMean: NaN, mean: NaN, p95: NaN, worst: NaN, gain: NaN, seconds: NaN, snaps: 0, plans: [] };
      try {
        truth ??= prepared(part.fine());
        const mesh = input(part, kind), given = prepared(mesh);
        row.triangles = given.nt;
        row.inputMean = fitOf(given, truth, 0.1).mean;
        const t0 = clock();
        let recipe: Recipe | null, level: number;
        if (convert) {
          const answer = convert(mesh, { ...DEFAULT_KNOBS, off: [] }), plan = answer.plans[0];
          recipe = plan?.recipe ?? null; level = plan?.level ?? 4; row.snaps = plan ? plan.snaps.filter((s) => s.on).length : 0;
          row.plans = answer.plans.map((p) => `${p.level} ${pad(p.recipe ? p.recipe.kind : "mesh", 8)} to the given mesh: mean ${f(p.fit.mean)} p95 ${f(p.fit.p95)} worst ${f(p.fit.worst)} share ${f(p.fit.share, 2)}  snaps ${p.snaps.filter((s) => s.on).length} on ${p.snaps.filter((s) => !s.on).length} off  ${p.notes.join(" ")}`);
        } else { recipe = part.truth; level = part.levelExpected; }
        row.seconds = clock() - t0;
        row.levelGot = level; row.kind = recipe ? recipe.kind : "mesh";
        const fit = fitOf(recipe ? prepared(tessellate(recipe)) : given, truth, 0.1); // (level 4: the mesh stays as it came)
        row.mean = fit.mean; row.p95 = fit.p95; row.worst = fit.worst; row.gain = row.inputMean < 5e-7 && fit.mean < 5e-7 ? 1 : row.inputMean / Math.max(fit.mean, 1e-9); // (both on the true surface: as good as given)
      } catch (e) { row.error = (e as Error).message.split("\n")[0]; }
      rows.push(row);
      console.log(`${pad(row.part, 20)}${pad(row.family, 8)}${pad(row.noise, 6)}${padl(row.triangles, 7)}  ${pad(`${row.levelExpected}/${row.levelGot ?? "-"}`, 6)}${pad(row.kind, 9)}${padl(f(row.inputMean), 8)}${padl(f(row.mean), 8)}${padl(f(row.p95), 8)}${padl(f(row.worst), 8)}${padl(row.gain > 999 ? ">999" : f(row.gain, 1), 8)}${padl(f(row.seconds, 2), 7)}${padl(row.snaps, 7)}${row.error ? `  ERROR ${row.error}` : ""}`);
      if (flag("plans") !== null) for (const p of row.plans) console.log(`${pad("", 12)}${p}`);
    }
  }
  console.log(`\n${self ? "SELF RUN: the result column is the truth's own recipe (or the raw mesh where the truth is a formula), not a conversion." : "by family"}`);
  console.log(`${pad("family", 8)}${pad("noise", 6)}${padl("cases", 6)}${padl("errors", 7)}${padl("level ok", 9)}${padl("input", 8)}${padl("mean", 8)}${padl("worst", 8)}${padl("gain", 8)}${padl("s", 7)}   (input, mean: averages; worst: the worst; gain: the middle one)`);
  for (const family of ["revolve", "prism", "loft", "mixed", "free", "all"]) for (const kind of kinds) {
    const all = rows.filter((r) => (family === "all" || r.family === family) && r.noise === kind), set = all.filter((r) => !r.error);
    if (!all.length) continue;
    const avg = (get: (r: Row) => number): number => set.reduce((s, r) => s + get(r), 0) / Math.max(1, set.length), gains = set.map((r) => r.gain).sort((a, b) => a - b);
    console.log(`${pad(family, 8)}${pad(kind, 6)}${padl(all.length, 6)}${padl(all.length - set.length, 7)}${padl(set.filter((r) => r.levelGot === r.levelExpected).length, 9)}${padl(f(avg((r) => r.inputMean)), 8)}${padl(f(avg((r) => r.mean)), 8)}${padl(f(Math.max(0, ...set.map((r) => r.worst))), 8)}${padl(set.length ? (gains[gains.length >> 1]! > 999 ? ">999" : f(gains[gains.length >> 1]!, 1)) : "-", 8)}${padl(f(set.reduce((s, r) => s + r.seconds, 0), 1), 7)}`);
  }
  if (!self) {
    console.log("\nkinds chosen (the first plan), by family");
    for (const family of ["revolve", "prism", "loft", "mixed", "free"]) for (const kind of kinds) {
      const set = rows.filter((r) => r.family === family && r.noise === kind);
      if (!set.length) continue;
      const n = new Map<string, number>();
      for (const r of set) { const key = r.error ? "error" : r.kind; n.set(key, (n.get(key) ?? 0) + 1); }
      console.log(`${pad(family, 8)}${pad(kind, 6)} ${["revolve", "prism", "surfaces", "loft", "mesh", "error"].filter((x) => n.has(x)).map((x) => `${x} ${n.get(x)}`).join(", ")}`);
    }
  }
  if (json) { mkdirSync(dirname(json), { recursive: true }); writeFileSync(json, JSON.stringify({ self, rows }, null, 1)); console.log(`\nwritten: ${json}`); }
}
void volumeOfMesh;
await main();

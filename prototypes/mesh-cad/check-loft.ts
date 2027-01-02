// A self-check of app/src/meshcad/compiler/loft.ts on the corpus (prototype: never imported by app code). It prints what was measured; nothing here is a gate.
//   node prototypes/mesh-cad/check-loft.ts [nameFilter] [--noise=exact,fine,scan] [--all] [--history] [--tried] [--same] [--within=mm] [--detail=mm] [--seed= --voxel= --lumps= --grain= --scale= --edge=]
//   node prototypes/mesh-cad/check-loft.ts --stl=model.stl[,truth.stl] [--shift=x,y,z]   (a mesh from a file, and the true part beside it when there is one; the shift is added to the mesh to lay it on the true part)
// --same: the ways the part was found the same as itself (half the distance off / its 99% worst, * when made so). --seed --voxel --lumps --grain: the scan's; --scale: the part made larger; --edge: the fine mesh's longest side.
// The `loft` and `free` families, two turned and two pulled parts (a skin can model them: how well?) and a few parts a skin must refuse, under the three noises of bench.ts.
// --all: every part of the corpus. --tried: the directions tried for each case. --history[=part:noise,...]: results are built in the real kernel through interaction/history.ts (about 3 s to start) and the kernel's skin is set against tessellate.ts's.
// Columns: tri; in: the input mesh to the true surface (mean); mean / p95 / worst: the result to the true surface; gain: in / mean; own: the result's p95 to the mesh it was given (what the
// refusal rule looks at) and the bar it must stay under; sec x pts: sections and points a section; ms; how much of the height the flat end leaves off at each side; steep (`LoftFound.steep`).
import type { Mesh, Recipe } from "../../app/src/meshcad/compiler/types.ts";
import { DEFAULT_KNOBS } from "../../app/src/meshcad/compiler/types.ts";
import { prepared, fitOf, type Prepared } from "../../app/src/meshcad/compiler/prepare.ts";
import { resolved } from "../../app/src/meshcad/compiler/knobs.ts";
import { tessellate } from "../../app/src/meshcad/compiler/tessellate.ts";
import { loftFound } from "../../app/src/meshcad/compiler/loft.ts";
import { CORPUS, type Part } from "./corpus.ts";
import { noisy, scanLike } from "./noise.ts";

const args = process.argv.slice(2), flag = (name: string): string | null => { const a = args.find((x) => x === `--${name}` || x.startsWith(`--${name}=`)); return a === undefined ? null : a.includes("=") ? a.slice(a.indexOf("=") + 1) : ""; };
const filter = args.find((a) => !a.startsWith("--")) ?? "", kinds = (flag("noise") || "exact,fine,scan").split(",");
const clock = (): number => Number(process.hrtime.bigint()) / 1e6;
const f = (x: number, d = 3): string => (Number.isFinite(x) ? x.toFixed(d) : "-");
const pad = (s: string | number, n: number): string => String(s).padEnd(n), padl = (s: string | number, n: number): string => String(s).padStart(n);

/** The mesh a part comes as, under one kind of noise (as bench.ts `input`); --seed, --voxel, --lumps, --grain change the scan, --scale makes the part larger or smaller first, --edge
 * cuts the triangles of the `fine` kind smaller (0.25: about 200k triangles on a part of 80 mm). */
const num = (name: string, by: number): number => (flag(name) ? Number(flag(name)) : by), SCALE = num("scale", 1);
const scaled = (mesh: Mesh): Mesh => (SCALE === 1 ? mesh : { vertices: Float64Array.from(mesh.vertices as ArrayLike<number>, (v) => v * SCALE), triangles: mesh.triangles });
function input(part: Part, kind: string): Mesh {
  if (kind === "fine") return noisy(scaled(part.mesh()), { grain: num("grain", 0.05), lumps: 0, seed: num("seed", 3), ...(flag("edge") ? { edge: num("edge", 0) } : {}) });
  if (kind === "scan") return scanLike(scaled(part.fine()), { voxel: num("voxel", 1.5), lumps: num("lumps", 0.3), grain: num("grain", 0.1), seed: num("seed", 5) });
  return scaled(part.mesh());
}

// ---------- a mesh from a file (a real scan): --stl=model.stl[,truth.stl] [--shift=x,y,z: added to the model to lay it on the truth] ----------
if (flag("stl")) {
  const { readStl } = await import("./stl.ts");
  const [file, truthFile] = flag("stl")!.split(","), shift = (flag("shift") || "0,0,0").split(",").map(Number), raw = readStl(file!);
  const mesh: Mesh = { vertices: Float64Array.from(raw.vertices as ArrayLike<number>, (v, i) => v + shift[i % 3]!), triangles: raw.triangles };
  const m = prepared(mesh), k = resolved(m, { ...DEFAULT_KNOBS, off: [], ...(flag("within") ? { within: Number(flag("within")) } : {}) }), truth = truthFile ? prepared(readStl(truthFile)) : null;
  const t0 = clock(), found = loftFound(m, k), ms = clock() - t0, r = found.recipe;
  console.log(`${file}: ${m.nt} triangles, size ${f(m.size, 1)}, noise ${f(m.noise)}, within ${f(k.within)}, open ${m.open}, pieces ${m.comps}${truth ? `, the mesh to the true part: mean ${f(fitOf(m, truth, 0.1).mean)}` : ""}`);
  if (r && r.kind === "loft") {
    const skin = prepared(tessellate(r)), own = fitOf(m, skin, k.within), fit = truth ? fitOf(skin, truth, 0.1) : null;
    console.log(`  skin ${r.sections.length} x ${r.sections[0]!.points.length} in ${f(ms, 0)} ms; to the mesh given: mean ${f(own.mean)} p95 ${f(own.p95)} worst ${f(own.worst)}${fit ? `; to the true part: mean ${f(fit.mean)} p95 ${f(fit.p95)} worst ${f(fit.worst)}` : ""}; ends left off ${f(found.left[0], 2)} ${f(found.left[1], 2)}; steep ${f(found.steep, 1)}; volume ${f(Math.abs(skin.volume), 0)} (mesh ${f(Math.abs(m.volume), 0)})`);
  } else console.log(`  refused (${found.why}) in ${f(ms, 0)} ms${found.why === "steep" ? `, steep ${f(found.steep, 1)}` : ""}`);
  console.log("  same: " + found.same.map((q) => `${q.kind}${q.count} ${f(q.off)}/${f(q.worst)}${q.on ? "*" : ""}`).join("  "));
  for (const t of found.tried) console.log(`  along (${t.z.map((x) => f(x, 2)).join(", ")}): one line over ${f(100 * t.held, 0)}% of the height${t.off >= 0 ? `, off ${f(t.off)}` : ""}`);
  process.exit(0);
}

const EXTRA = ["bottle", "vase", "sphere", "round-pin", "block", "free-outline", "cylinder", "cone-frustum"], REFUSE = ["mug", "washer", "plate-4-holes", "o-ring", "l-bracket"];
const wanted = (p: Part): boolean => (filter ? p.name.includes(filter) || p.family === filter : flag("all") !== null || p.family === "loft" || p.family === "free" || EXTRA.includes(p.name) || REFUSE.includes(p.name));

interface Out { part: string; family: string; kind: string; recipe: Recipe | null; mean: number; input: number; ms: number }
const outs: Out[] = [];
console.log(`${pad("part", 18)}${pad("family", 8)}${pad("noise", 6)}${padl("tri", 7)}${padl("within", 8)}${padl("in", 8)}${padl("mean", 8)}${padl("p95", 8)}${padl("worst", 8)}${padl("gain", 7)}${padl("own p95", 9)}${padl("bar", 7)}  ${pad("sec x pts", 10)}${padl("ms", 6)}  ends left off`);
for (const part of CORPUS) {
  if (!wanted(part)) continue;
  let truth: Prepared | null = null;
  for (const kind of kinds) {
    try {
      truth ??= prepared(scaled(part.fine()));
      const m = prepared(input(part, kind)), k = resolved(m, { ...DEFAULT_KNOBS, off: [], ...(flag("within") ? { within: Number(flag("within")) } : {}), ...(flag("detail") ? { detail: Number(flag("detail")) } : {}) }), inMean = fitOf(m, truth, 0.1).mean;
      const t0 = clock(), found = loftFound(m, k), ms = clock() - t0, r = found.recipe;
      const head = `${pad(part.name, 18)}${pad(part.family, 8)}${pad(kind, 6)}${padl(m.nt, 7)}${padl(f(k.within), 8)}${padl(f(inMean), 8)}`, bar = 3 * k.within + 0.01 * m.size;
      if (r && r.kind === "loft") {
        const fit = fitOf(prepared(tessellate(r)), truth, 0.1);
        console.log(`${head}${padl(f(fit.mean), 8)}${padl(f(fit.p95), 8)}${padl(f(fit.worst), 8)}${padl(f(inMean / Math.max(fit.mean, 1e-9), 1), 7)}${padl(f(found.fit?.p95 ?? NaN), 9)}${padl(f(bar, 2), 7)}  ${pad(`${r.sections.length} x ${r.sections[0]!.points.length}`, 10)}${padl(f(ms, 0), 6)}  ${f(found.left[0], 2)} ${f(found.left[1], 2)}  steep ${f(found.steep, 1)}`);
        outs.push({ part: part.name, family: part.family, kind, recipe: r, mean: fit.mean, input: inMean, ms });
      } else {
        console.log(`${head}${padl("refused", 8)} (${found.why})${pad("", 25)}${padl(f(found.fit?.p95 ?? NaN), 9)}${padl(f(bar, 2), 7)}  ${pad("", 10)}${padl(f(ms, 0), 6)}`);
        outs.push({ part: part.name, family: part.family, kind, recipe: null, mean: NaN, input: inMean, ms });
      }
      if (flag("same") !== null) console.log("      same: " + found.same.map((q) => `${q.kind}${q.count} ${f(q.off)}/${f(q.worst)}${q.on ? "*" : ""}`).join("  "));
      if (flag("tried") !== null) for (const t of found.tried) console.log(`      along (${t.z.map((x) => f(x, 2)).join(", ")}): one line over ${f(100 * t.held, 0)}% of the height${t.off >= 0 ? `, off ${f(t.off)}` : ""}`);
    } catch (e) { console.log(`${pad(part.name, 18)}${pad(part.family, 8)}${pad(kind, 6)} ERROR ${(e as Error).stack}`); }
  }
}
console.log("\nby family (made / cases; mean: the average of the made ones; gain: the middle one)");
for (const family of ["loft", "free", "revolve", "prism", "mixed"]) for (const kind of kinds) {
  const all = outs.filter((o) => o.family === family && o.kind === kind), made = all.filter((o) => o.recipe);
  if (!all.length) continue;
  const gains = made.map((o) => o.input / Math.max(o.mean, 1e-9)).sort((a, b) => a - b);
  console.log(`${pad(family, 8)}${pad(kind, 6)} ${made.length}/${all.length}  mean ${f(made.reduce((s, o) => s + o.mean, 0) / Math.max(1, made.length))}  gain ${made.length ? f(gains[gains.length >> 1]!, 1) : "-"}  ms (mean over all) ${f(all.reduce((s, o) => s + o.ms, 0) / all.length, 0)}`);
}

// ---------- the real kernel: does a skin with these counts build, and is it the skin tessellate.ts draws? ----------
// Each result is built twice through interaction/history.ts: as history.ts asks for the loft today, and with the loft step's `maxDegree` set to 2 (put on the command here). For each: built or
// the refusal, the volume against that of the skin as tessellate.ts draws it, and how far the kernel's own skin stands from that one (mean / p95 / worst, mm).
if (flag("history") !== null) {
  const { kernel } = await import("../../app/src/compiler/kernel/index.ts");
  const { createSession, scene, run } = await import("../../app/src/interaction/session.ts");
  const { commandsOf } = await import("../../app/src/meshcad/interaction/history.ts");
  await kernel.init();
  const picks = (flag("history") || "pebble:exact,rock:scan,twisted-handle:fine,soap:scan").split(",").map((s) => s.split(":"));
  console.log("\nin the kernel");
  for (const [name, kind] of picks) {
    const o = outs.find((x) => x.part === name && x.kind === kind && x.recipe);
    if (!o || !o.recipe || o.recipe.kind !== "loft") { console.log(`${name} ${kind}: no recipe in this run`); continue; }
    const r = o.recipe, own = prepared(tessellate(r)), gaps = r.sections.slice(1).map((x, i) => x.z - r.sections[i]!.z);
    const head = `${pad(`${name} ${kind}`, 24)}${pad(`${r.sections.length} x ${r.sections[0]!.points.length}`, 9)} gaps ${padl(f(Math.min(...gaps), 2), 6)} to ${padl(f(Math.max(...gaps), 1), 5)}`;
    for (const degree of [0, 2]) {
      const s0 = createSession(kernel), made = commandsOf(scene(s0), r, { name: "part" });
      if ("error" in made) { console.log(`${head}  REFUSED by history.ts (${made.error})`); break; }
      const walk = (c: unknown): void => { // (the loft step inside the command, wherever it is)
        if (Array.isArray(c)) { c.forEach(walk); return; }
        if (!c || typeof c !== "object") return;
        const x = c as { type?: string; step?: { type: string; params: Record<string, unknown> } };
        if (x.type === "addStep" && x.step?.type === "loft" && degree) x.step.params.maxDegree = degree;
        Object.values(c).forEach(walk);
      };
      walk(made.command);
      const t0 = clock(), s = run(s0, made.command), ms = clock() - t0;
      const bodies = Object.values(scene(s).parts).filter((p) => p.kind === "body"), errors = Object.entries(s.outcome.errors).map(([key, v]) => `${key}: ${v}`);
      const ok = !errors.length && bodies.length === 1 && s.history !== s0.history, got = bodies[0]?.volume ?? NaN, want = Math.abs(own.volume);
      const km = s.outcome.kernel?.mesh; // (the kernel's triangles of the body, as drawn on the screen: their own sag is in the distance too)
      const far = ok && km ? fitOf(prepared({ vertices: km.vertices, triangles: km.triangles }), own, 0.1, 3000) : null;
      console.log(`${head}  ${pad(degree ? `maxDegree ${degree}` : "as history.ts", 14)} ${ok ? "built " : "FAILED"} ${padl(f(ms, 0), 6)} ms  volume ${padl(f((100 * (got - want)) / want, 2), 8)}%  kernel's skin to tessellate's: ${far ? `mean ${f(far.mean)} p95 ${f(far.p95)} worst ${f(far.worst)}` : "-"}${errors.length ? `  errors: ${errors.join("; ")}` : ""}${s.history === s0.history ? `  refused: ${s.message}` : ""}`);
    }
  }
  process.exit(0);
}

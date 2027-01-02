// Mesh to CAD (`dec_mesh_to_cad`): does `surfacesOf` (app/src/meshcad/compiler/surfaces.ts) give Repair mesh's builder a mesh it makes a real solid of?
// Run: node prototypes/mesh-cad/check-surfaces.ts [names,comma,separated | all] [exact,fine,scan] [--history] [--stl] [-v]
// For each part and noise (the three of bench.ts): whether a recipe came and why not; the new mesh (triangles, closed, volume, distance to the true surface); then the doctor's own entry
// (`restoredSolids`, as the kernel calls it for an import step with `restore`): built or not, faces by kind against the true ones, volume against the true one, distance of the solid to the truth.
// `--history`: the built ones also go through `commandsOf` and a session, and the STEP export is read for its surface kinds. `--stl`: the new meshes are written to out/. `-v`: the surfaces read, on a failure.
import { kernel } from "../../app/src/compiler/kernel/index.ts";
import { restoredSolids } from "../../app/src/compiler/kernel/occt/surfacesolid.mjs";
import { encodeMesh } from "../../app/src/compiler/kernel/occt/meshdata.mjs";
import { measureVolume } from "../../app/node_modules/replicad/dist/replicad.js";
import { createSession, scene, run } from "../../app/src/interaction/session.ts";
import { exportFile } from "../../app/src/interaction/exportfile.ts";
import { commandsOf } from "../../app/src/meshcad/interaction/history.ts";
import { prepared, fitOf } from "../../app/src/meshcad/compiler/prepare.ts";
import { resolved } from "../../app/src/meshcad/compiler/knobs.ts";
import { surfacesRead } from "../../app/src/meshcad/compiler/surfaces.ts";
import { DEFAULT_KNOBS } from "../../app/src/meshcad/compiler/types.ts";
import type { Mesh } from "../../app/src/meshcad/compiler/types.ts";
import { CORPUS } from "./corpus.ts";
import type { Part } from "./corpus.ts";
import { noisy, scanLike } from "./noise.ts";
import { writeStl } from "./stl.ts";

await kernel.init();
const args = process.argv.slice(2), flags = new Set(args.filter((a) => a.startsWith("-"))), words = args.filter((a) => !a.startsWith("-"));
const SIMPLE = ["block", "cylinder", "plate-4-holes"];
const names = !words[0] || words[0] === "all" ? null : words[0].split(","), kinds = (words[1] ?? "exact,fine,scan").split(",");
/** The faces each part truly has, by the kernel's names for them (null: not a part of exact surfaces, a refusal is the right answer). */
const TRUE: Record<string, Record<string, number> | null> = {
  block: { PLANE: 6 }, cylinder: { PLANE: 2, CYLINDRE: 1 }, "plate-4-holes": { PLANE: 6, CYLINDRE: 4 },
  mug: null, "peg-on-disc": { PLANE: 3, CYLINDRE: 2 }, "ball-and-rod": { SPHERE: 3, CYLINDRE: 2 }, "cross-hole-bracket": { PLANE: 8, CYLINDRE: 2 }, "milled-flat": { PLANE: 4, CYLINDRE: 2 },
  "filleted-block": { PLANE: 6, CYLINDRE: 12, SPHERE: 8 }, elbow: { PLANE: 2, CYLINDRE: 2, TORUS: 1 }, "knurled-cap": null,
};
/** The mesh a part comes as, under one kind of noise (bench.ts `input`). */
function input(part: Part, kind: string): Mesh {
  if (kind === "fine") return noisy(part.mesh(), { grain: 0.05, lumps: 0, seed: 3 });
  if (kind === "scan") return scanLike(part.fine(), { voxel: 1.5, lumps: 0.3, grain: 0.1, seed: 5 });
  return part.mesh();
}
const f = (x: number, d = 3): string => (Number.isFinite(x) ? x.toFixed(d) : String(x));
const kindsText = (k: Record<string, number>): string => Object.entries(k).sort().map(([a, b]) => `${b} ${a.toLowerCase()}`).join(", ");
/** The kernel says a lot on a STEP write: only this script's own lines are shown. */
const quiet = <T>(work: () => T): { value: T; said: string[] } => {
  const said: string[] = [], log = console.log, warn = console.warn;
  console.log = () => {}; console.warn = (...a: unknown[]) => { said.push(a.map(String).join(" ")); };
  try { return { value: work(), said }; } finally { console.log = log; console.warn = warn; }
};

interface Row { part: string; noise: string; recipe: string; built: boolean; faces: string; right: boolean; volume: number; mean: number; worst: number; seconds: number }
const rows: Row[] = [];
for (const part of CORPUS) {
  if (names ? !names.includes(part.name) : part.family !== "mixed" && !SIMPLE.includes(part.name)) continue;
  const truth = prepared(part.fine());
  for (const kind of kinds) {
    const m = prepared(input(part, kind)), k = resolved(m, DEFAULT_KNOBS);
    const t0 = performance.now(), r = surfacesRead(m, k), seconds = (performance.now() - t0) / 1000;
    const row: Row = { part: part.name, noise: kind, recipe: r.why, built: false, faces: "-", right: false, volume: NaN, mean: NaN, worst: NaN, seconds };
    rows.push(row);
    console.log(`${part.name} / ${kind}: ${m.nt} triangles, grain read ${f(m.noise)}; segment asked within ${f(r.within)} detail ${f(r.detail, 2)}, explained ${f(r.explained)}, ${r.shapes} surfaces, ${r.faces} faces; ${r.recipe ? "recipe" : `NO RECIPE (${r.why})`} in ${f(seconds, 2)} s`);
    if (!r.recipe) {
      if (flags.has("-v")) { console.log(`   failed at ${r.where?.map((x) => f(x, 2)).join(" ") ?? "-"} (surfaces ${r.which.join(" ")})`); r.read.forEach((s, i) => console.log(`   ${i} ${s.type} o ${s.o.map((x) => f(x, 2)).join(" ")}${s.a ? ` a ${s.a.map((x) => f(x)).join(" ")}` : ""}${s.r !== undefined ? ` r ${f(s.r)}` : ""}${s.small !== undefined ? ` small ${f(s.small)}` : ""}${s.half !== undefined ? ` half ${f(s.half)}` : ""}`)); }
      continue;
    }
    const out = prepared({ vertices: r.recipe.vertices, triangles: r.recipe.triangles }), fit = fitOf(out, truth, 0.1), given = fitOf(m, truth, 0.1);
    const read: Record<string, number> = {};
    for (const i of new Set(r.recipe.label)) read[r.recipe.shapes[i]!.type] = (read[r.recipe.shapes[i]!.type] ?? 0) + 1;
    console.log(`   new mesh: ${out.nt} triangles, open sides ${out.open}, crowded ${out.crowded}, pieces ${out.comps}, volume ${f(out.volume, 0)} (true ${f(truth.volume, 0)}, ${f((100 * (out.volume - truth.volume)) / truth.volume, 2)} %), to the truth mean ${f(fit.mean)} worst ${f(fit.worst)} (the mesh given: mean ${f(given.mean)} worst ${f(given.worst)}); worst corner off its surfaces ${r.miss.toExponential(1)}; surfaces used: ${kindsText(read)}`);
    if (flags.has("--stl")) writeStl(new URL(`./out/surfaces-${part.name}-${kind}.stl`, import.meta.url).pathname, { vertices: r.recipe.vertices, triangles: r.recipe.triangles });
    // the doctor, as the kernel calls it for an import step: the mesh as the step keeps it (single precision)
    const data = encodeMesh({ vertices: Float32Array.from(r.recipe.vertices), triangles: Uint32Array.from(r.recipe.triangles) });
    const t1 = performance.now();
    const got = quiet(() => { try { return { solids: restoredSolids(data, []) as { faces: { geomType: string }[]; mesh(o: object): { vertices: number[]; triangles: number[] } }[] & { keptFlat?: boolean } }; } catch (e) { return { error: String(e) }; } });
    const took = (performance.now() - t1) / 1000;
    if ("error" in got.value) { console.log(`   doctor: NO SOLID in ${f(took, 1)} s: ${got.said.map((s) => s.replace("the file doctor: ", "").slice(0, 160)).join(" | ")}`); continue; }
    const solids = got.value.solids, found: Record<string, number> = {}, vertices: number[] = [], triangles: number[] = [];
    let volume = 0;
    for (const s of solids) {
      volume += measureVolume(s as never);
      for (const face of s.faces) found[face.geomType] = (found[face.geomType] ?? 0) + 1;
      const at = vertices.length / 3, drawn = s.mesh({ tolerance: 0.01, angularTolerance: 0.1 });
      for (const v of drawn.vertices) vertices.push(v);
      for (const t of drawn.triangles) triangles.push(t + at);
    }
    const solid = fitOf(prepared({ vertices, triangles }), truth, 0.1), want = TRUE[part.name] ?? null;
    row.built = true; row.faces = kindsText(found); row.right = !!want && kindsText(want) === kindsText(found); row.volume = (100 * (volume - truth.volume)) / truth.volume; row.mean = solid.mean; row.worst = solid.worst;
    console.log(`   doctor: SOLID in ${f(took, 1)} s${solids.keptFlat ? " (some curves kept as flat facets)" : ""}: ${solids.length} body, faces ${row.faces}${want ? ` (true: ${kindsText(want)})${row.right ? "" : " WRONG FACES"}` : ""}, volume ${f(volume, 0)} (${f(row.volume, 2)} % off the truth), the solid to the truth mean ${f(solid.mean)} p95 ${f(solid.p95)} worst ${f(solid.worst)}`);
    if (flags.has("--history")) {
      // the way the app takes it: one command on a session, the body and a STEP export of it
      const s0 = createSession(kernel), made = commandsOf(scene(s0), r.recipe, { name: part.name });
      if ("error" in made) { console.log(`   history: REFUSED ${made.error}`); continue; }
      const s1 = quiet(() => run(s0, made.command)).value, bodies = Object.values(s1.outcome.kernel?.bodies ?? {});
      const file = await exportFile(s1, kernel, "step"), text = file.ok ? new TextDecoder().decode(file.bytes) : "";
      const count = (word: string): number => text.split(word).length - 1;
      console.log(`   history: ${made.command.type}, bodies ${bodies.length}, volume ${f((bodies[0] as { volume?: number } | undefined)?.volume ?? NaN, 0)}, errors ${JSON.stringify(s1.outcome.errors)}; STEP ${file.ok ? `${file.bytes.length} bytes: PLANE ${count("PLANE(")}, CYLINDRICAL_SURFACE ${count("CYLINDRICAL_SURFACE(")}, CONICAL_SURFACE ${count("CONICAL_SURFACE(")}, SPHERICAL_SURFACE ${count("SPHERICAL_SURFACE(")}, TOROIDAL_SURFACE ${count("TOROIDAL_SURFACE(")}, B_SPLINE_SURFACE ${count("B_SPLINE_SURFACE")}` : `FAILED ${file.error}`}`);
    }
  }
}
const pad = (s: string | number, n: number): string => String(s).padEnd(n);
console.log(`\n${pad("part", 20)}${pad("noise", 7)}${pad("recipe", 13)}${pad("solid", 7)}${pad("faces right", 13)}${pad("volume off %", 14)}${pad("mean", 8)}${pad("worst", 8)}${pad("s", 6)}faces`);
for (const r of rows) console.log(`${pad(r.part, 20)}${pad(r.noise, 7)}${pad(r.recipe, 13)}${pad(r.built ? "yes" : "no", 7)}${pad(r.built ? (TRUE[r.part] ? (r.right ? "yes" : "NO") : "-") : "-", 13)}${pad(r.built ? f(r.volume, 2) : "-", 14)}${pad(r.built ? f(r.mean) : "-", 8)}${pad(r.built ? f(r.worst) : "-", 8)}${pad(f(r.seconds, 1), 6)}${r.faces}`);
process.exit(0);

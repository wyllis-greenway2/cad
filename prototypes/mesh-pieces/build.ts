// Builds what Mesh to CAD reads from a mesh in the app's real kernel. Run: node build.ts MESH.json [MESH.json ...]   ({v: [...], t: [...]})
import { readFileSync } from "node:fs";
const R = "../../app/src/";
const { kernel } = await import(R + "compiler/kernel/index.ts");
const { createSession, scene, run } = await import(R + "interaction/session.ts");
const { importAny, IMPORT_DEFAULTS } = await import(R + "interaction/importfile.ts");
const { meshOfStep } = await import(R + "interaction/meshcadtarget.ts");
const { commandsOf } = await import(R + "meshcad/interaction/history.ts");
const { convert } = await import(R + "meshcad/compiler/convert.ts");
const { DEFAULT_KNOBS } = await import(R + "meshcad/compiler/types.ts");
const { stlBytes } = await import("../mesh-cad/stl.ts");
await kernel.init();
for (const file of process.argv.slice(2)) {
  const { v, t } = JSON.parse(readFileSync(file, "utf8"));
  const got = await importAny(createSession(kernel), "scan.stl", stlBytes({ vertices: Float32Array.from(v), triangles: Uint32Array.from(t) }), { ...IMPORT_DEFAULTS, as: "mesh", place: "file" });
  const s1 = got.session, step = scene(s1).steps[0]!;
  const t0 = Date.now(), answer = convert(meshOfStep(step)!, { ...DEFAULT_KNOBS, off: [] }, { scan: true });
  const plan = answer.plans[0]!;
  console.log(file, "first plan:", plan.recipe?.kind ?? "stays a mesh", "sweeps", plan.recipe?.sweeps?.length ?? 0, "mean", plan.fit.mean.toFixed(2), "p95", plan.fit.p95.toFixed(2), `${((Date.now() - t0) / 1000).toFixed(1)} s`);
  if (!plan.recipe) continue;
  const made = commandsOf(scene(s1), plan.recipe, { replace: step.id, name: "part" });
  if ("error" in made) { console.log(" history refused:", made.error); continue; }
  const s2 = run(s1, made.command);
  console.log(" steps", scene(s2).steps.map((x: any) => x.type + (x.suppressed ? "(off)" : "")).join("+"), "| refused:", s2.history === s1.history ? s2.message : "no", "| errors", JSON.stringify(s2.outcome.errors));
  console.log(" bodies", Object.values(scene(s2).parts).filter((p: any) => p.kind === "body").map((p: any) => `${p.id} ${p.volume?.toFixed(0)} mm3`).join(", "), "| scan volume", answer.size.toFixed(0), "size");
}

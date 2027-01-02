// Builds what Mesh to CAD reads from a mesh in the app's real kernel. Run: node build.ts MESH.json [MESH.json ...]   ({v: [...], t: [...]})
import { readFileSync, writeFileSync } from "node:fs";
const R = "../../app/src/";
const { exportFile } = await import(R + "interaction/exportfile.ts");
const { kernel } = await import(R + "compiler/kernel/index.ts");
const { createSession, scene, run, undoUser } = await import(R + "interaction/session.ts");
const { importAny, IMPORT_DEFAULTS } = await import(R + "interaction/importfile.ts");
const { meshOfStep } = await import(R + "interaction/meshcadtarget.ts");
const { commandsOf, buildRecipe } = await import(R + "meshcad/interaction/history.ts");
const { convert } = await import(R + "meshcad/compiler/convert.ts");
const { DEFAULT_KNOBS } = await import(R + "meshcad/compiler/types.ts");
const { stlBytes } = await import("../mesh-cad/stl.ts");
const at = (s0: any) => { let s = s0; const seen = Object.keys(s0.outcome.errors).length; return { get session() { return s; }, run: (c: any) => { const n = run(s, c, c.type === "setStepParams" ? { watchAll: true } : {}); if (n.history === s.history) return n.message ?? ""; s = n; return null; }, undo: () => { s = undoUser(s); }, settled: async () => ({ scene: scene(s), failed: Object.keys(s.outcome.errors).length > seen }) }; };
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
  console.log(" fillets asked", JSON.stringify((plan.recipe as any).sweeps?.map((x: any) => x.fillet && x.fillet.radius)));
  const page = at(s1), how = await buildRecipe(made, plan.recipe, scene(s1), page), s2 = page.session;
  console.log(" built:", JSON.stringify(how), (made.command as any).type);
  for (const x of scene(s2).steps) if (x.type === "edgeMod") console.log(" rounded edges", x.parts.length, "radius", x.params.value);
  console.log(" steps", scene(s2).steps.map((x: any) => x.type + (x.suppressed ? "(off)" : "")).join("+"), "| errors", JSON.stringify(s2.outcome.errors));
  if (process.env.STL) { const out = await exportFile(s2, kernel, "stl"); if (out.ok) writeFileSync(process.env.STL, out.bytes); else console.log(" stl export failed", out.error); }
  console.log(" bodies", Object.values(scene(s2).parts).filter((p: any) => p.kind === "body").map((p: any) => `${p.id} ${p.volume?.toFixed(0)} mm3`).join(", "), "| scan volume", answer.size.toFixed(0), "size");
}

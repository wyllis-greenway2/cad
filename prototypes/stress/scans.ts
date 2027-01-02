// One mesh file (STL, mm) through the app's own path: import, Mesh to CAD's first plan, the steps built in the kernel, and the built solid held against the mesh. Run: node scans.ts FILE.stl  (one line of JSON)
import { readFileSync } from "node:fs";
import { basename } from "node:path";
const R = "../../app/src/";
const { kernel } = await import(R + "compiler/kernel/index.ts");
const { createSession, scene, run, undoUser } = await import(R + "interaction/session.ts");
const { importAny, IMPORT_DEFAULTS } = await import(R + "interaction/importfile.ts");
const { exportFile } = await import(R + "interaction/exportfile.ts");
const { meshOfStep } = await import(R + "interaction/meshcadtarget.ts");
const { commandsOf, buildRecipe } = await import(R + "meshcad/interaction/history.ts");
const { convert } = await import(R + "meshcad/compiler/convert.ts");
const { prepared, nearestOn, samples } = await import(R + "meshcad/compiler/prepare.ts");
const { DEFAULT_KNOBS } = await import(R + "meshcad/compiler/types.ts");
const { parseStl } = await import("../mesh-cad/stl.ts");

const out: Record<string, unknown> = { name: basename(process.argv[2]!, ".stl") };
const done = (verdict: string): never => { console.log("ROW " + JSON.stringify({ ...out, verdict })); process.exit(0); };
const at = (s0: any) => { let s = s0; const seen = Object.keys(s0.outcome.errors).length; return { get session() { return s; }, run: (c: any) => { const n = run(s, c, c.type === "setStepParams" ? { watchAll: true } : {}); if (n.history === s.history) return n.message ?? ""; s = n; return null; }, undo: () => { s = undoUser(s); }, settled: async () => ({ scene: scene(s), failed: Object.keys(s.outcome.errors).length > seen }) }; };
await kernel.init();
const bytes = readFileSync(process.argv[2]!);
const got = await importAny(createSession(kernel), "scan.stl", new Uint8Array(bytes), { ...IMPORT_DEFAULTS, as: "mesh", place: "file" });
if (!got.ok) { out.why = got.error.slice(0, 120); done("import-refused"); }
const s1 = got.session, step = scene(s1).steps[0]!;
const t0 = Date.now(), answer = convert(meshOfStep(step)!, { ...DEFAULT_KNOBS, off: [] }, { scan: true }), plan = answer.plans[0]!;
out.seconds = (Date.now() - t0) / 1000;
const size = answer.size; out.size = Math.round(size);
if (!plan.recipe) done("stays-mesh");
const r = plan.recipe;
out.kind = r.kind + (r.sweeps?.length ? `+${r.sweeps.length} sweep` : "") + (r.turns?.length ? `+${r.turns.length} turn` : "");
const made = commandsOf(scene(s1), r, { replace: step.id, name: "part" });
if ("error" in made) { out.why = made.error; done("refused"); }
const page = at(s1), how = await buildRecipe(made, r, scene(s1), page), s2 = page.session;
if (typeof how === "object" || s2.history === s1.history || Object.keys(s2.outcome.errors).length) { out.why = JSON.stringify(typeof how === "object" ? how.why : s2.outcome.errors).slice(0, 120); done("refused"); }
if (how === "sharp") out.sharp = true;
const bodies = Object.values(scene(s2).parts).filter((p: any) => p.kind === "body").length;
const file = await exportFile(s2, kernel, "stl");
if (!file.ok) done("no-export");
const built = parseStl(file.bytes), truth = parseStl(bytes);
const far = (from: any, to: any): number[] => { const near = nearestOn(prepared(to)), s = samples(prepared(from), 4000, 3), d: number[] = []; for (let i = 0; i < s.points.length; i += 3) d.push(near(s.points[i]!, s.points[i + 1]!, s.points[i + 2]!).d); return d.sort((a, b) => a - b); };
const a = far(built, truth), b = far(truth, built), p95 = Math.max(a[Math.floor(0.95 * a.length)]!, b[Math.floor(0.95 * b.length)]!), worst = Math.max(a[a.length - 1]!, b[b.length - 1]!);
out.p95 = Number(p95.toFixed(2)); out.worst = Number(worst.toFixed(1)); out.bodies = bodies;
done(bodies !== 1 ? "bodies" : p95 <= 0.01 * size ? "close" : p95 <= 0.03 * size ? "rough" : "wrong");

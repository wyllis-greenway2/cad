// One shape through the app's own path: mesh, import, Mesh to CAD's first plan, the steps built in the kernel, and the built solid held against the true shape. Run: node score.ts FAMILY SEED  (one line of JSON)
import { writeFileSync } from "node:fs";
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
const { surfaceNets, noisy } = await import("../mesh-cad/noise.ts");
const { stlBytes, parseStl } = await import("../mesh-cad/stl.ts");
const { shapeOf } = await import("./shapes.ts");

const [family, seed] = [process.argv[2]!, Number(process.argv[3])];
const shape = shapeOf(family, seed), out: Record<string, unknown> = { family, seed };
const span = Math.max(...[0, 1, 2].map((i) => shape.max[i]! - shape.min[i]!)), cell = Math.max(0.8, span / 170);
const n = [0, 1, 2].map((i) => Math.ceil((shape.max[i]! - shape.min[i]!) / cell) + 3), origin = shape.min.map((v) => v - cell * 1.013) as [number, number, number];
const value = new Float32Array(n[0]! * n[1]! * n[2]!);
for (let k = 0; k < n[2]!; k++) for (let j = 0; j < n[1]!; j++) for (let i = 0; i < n[0]!; i++) value[(k * n[1]! + j) * n[0]! + i] = shape.field(origin[0] + i * cell, origin[1] + j * cell, origin[2] + k * cell);
const truth = surfaceNets(value, n[0]!, n[1]!, n[2]!, origin, cell);
const scan = noisy(truth, process.env.ROUGH ? { grain: 0.1, lumps: 0.45, edge: 0, seed } : { grain: 0.03, lumps: 0.15, edge: 0, seed }); // (ROUGH=1: a poorer scan)
const done = (verdict: string): never => { console.log(JSON.stringify({ ...out, verdict })); process.exit(0); };

const at = (s0: any) => { let s = s0; const seen = Object.keys(s0.outcome.errors).length; return { get session() { return s; }, run: (c: any) => { const n = run(s, c, c.type === "setStepParams" ? { watchAll: true } : {}); if (n.history === s.history) return n.message ?? ""; s = n; return null; }, undo: () => { s = undoUser(s); }, settled: async () => ({ scene: scene(s), failed: Object.keys(s.outcome.errors).length > seen }) }; };
await kernel.init();
const got = await importAny(createSession(kernel), "scan.stl", stlBytes(scan), { ...IMPORT_DEFAULTS, as: "mesh", place: "file" });
if (!got.ok) done("import-failed");
const s1 = got.session, step = scene(s1).steps[0]!;
const t0 = Date.now(), answer = convert(meshOfStep(step)!, { ...DEFAULT_KNOBS, off: [] }, { scan: true }), plan = answer.plans[0]!;
out.seconds = (Date.now() - t0) / 1000;
const size = answer.size; out.size = Math.round(size);
if (!plan.recipe) done("stays-mesh");
const r = plan.recipe;
out.kind = r.kind + (r.sweeps?.length ? `+${r.sweeps.length} sweep` : "") + (r.turns?.length ? `+${r.turns.length} turn` : "");
const made = commandsOf(scene(s1), r, { replace: step.id, name: "part" });
if ("error" in made) done("history-refused");
const page = at(s1), how = await buildRecipe(made, r, scene(s1), page), s2 = page.session;
if (typeof how === "object") { out.why = how.why; done("kernel-refused"); }
if (how === "sharp") out.sharp = true;
if (s2.history === s1.history || Object.keys(s2.outcome.errors).length) { out.why = s2.message ?? JSON.stringify(s2.outcome.errors); done("kernel-refused"); }
out.steps = scene(s2).steps.filter((x: any) => !x.suppressed).length;
out.bodies = Object.values(scene(s2).parts).filter((p: any) => p.kind === "body").length;
const file = await exportFile(s2, kernel, "stl");
if (!file.ok) done("no-export");
const built = parseStl(file.bytes);
writeFileSync(`${process.env.OUT ?? "."}/${family}-${seed}.json`, JSON.stringify({ scan: { v: Array.from(scan.vertices), t: Array.from(scan.triangles) }, cad: { v: Array.from(built.vertices), t: Array.from(built.triangles) } }));
// both ways: points spread over one surface to the nearest of the other
const far = (from: any, to: any): number[] => { const a = prepared(from), near = nearestOn(prepared(to)), s = samples(a, 4000, 3), d: number[] = []; for (let i = 0; i < s.points.length; i += 3) d.push(near(s.points[i]!, s.points[i + 1]!, s.points[i + 2]!).d); return d.sort((x, y) => x - y); };
const a = far(built, truth), b = far(truth, built), p95 = Math.max(a[Math.floor(0.95 * a.length)]!, b[Math.floor(0.95 * b.length)]!), worst = Math.max(a[a.length - 1]!, b[b.length - 1]!);
out.p95 = Number(p95.toFixed(2)); out.worst = Number(worst.toFixed(1));
const close = Math.max(0.6, 0.006 * size), near = Math.max(1.5, 0.018 * size);
done(out.bodies !== 1 ? "broken-bodies" : p95 <= close && worst <= 4 * close && r.kind !== "loft" && r.kind !== "surfaces" ? "good" : p95 <= near ? "rough" : "wrong");

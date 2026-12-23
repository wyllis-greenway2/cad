// How long opening a project takes, and what comes out of it (`dec_speed_audit_fixes`): the file is replayed with the app's own session and kernel, step by step, as the page does it.
// Run: node tools/speed_bench.ts <project.json> [more ...] [--out results.json]
// Two runs' `--out` files are compared with: node tools/speed_bench.ts --compare before.json after.json (times side by side; any result that differs is said).
import { readFileSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
import { createHash } from "node:crypto";

const args = process.argv.slice(2);
type Step = { ms: number; calls: number; results: string[] };
type Run = { file: string; ms: number; calls: number; slow: { type: string; id: string; ms: number }[]; steps: Step[]; ok: boolean };

if (args[0] === "--compare") {
  const [a, b] = [args[1]!, args[2]!].map((f) => JSON.parse(readFileSync(f, "utf8")) as Run[]);
  let differs = 0;
  for (const after of b!) {
    const before = a!.find((r) => r.file === after.file);
    if (!before) continue;
    // (every answer the compile handed back at every step, in order; the kernel calls made on the way may be fewer or more)
    const bad = Array.from({ length: Math.max(after.steps.length, before.steps.length) }, (_, i) => i).filter((i) => JSON.stringify(before.steps[i]?.results) !== JSON.stringify(after.steps[i]?.results));
    if (bad.length || before.ok !== after.ok) differs++;
    console.log(`${after.file.padEnd(40)} ${String(before.ms).padStart(7)} -> ${String(after.ms).padStart(7)} ms   calls ${before.calls} -> ${after.calls}${bad.length ? `   RESULTS DIFFER at steps ${bad.join(",")}` : ""}${before.ok !== after.ok ? "   OPENS DIFFERENTLY" : ""}`);
  }
  process.exit(differs ? 1 : 0);
}

const SRC = new URL("../app/src/", import.meta.url).href;
const { loadOC } = await import(`${SRC}compiler/kernel/occt/oc.mjs`);
const { kernel } = await import(`${SRC}compiler/kernel/index.ts`);
const { clearKernelCaches } = await import(`${SRC}compiler/kernel/occt/interpreter.mjs`);
const { fromTextSteps } = await import(`${SRC}operation/file.ts`);
const { compile } = await import(`${SRC}compiler/compile.ts`);
await loadOC();
await kernel.init();

const round = (v: unknown): unknown => (typeof v === "number" ? Math.round(v * 1e4) / 1e4 : Array.isArray(v) || ArrayBuffer.isView(v) ? Array.from(v as ArrayLike<unknown>, round) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, round(x)])) : v);
const hash = (v: unknown) => createHash("sha1").update(JSON.stringify(round(v)) ?? "").digest("hex").slice(0, 12);
/** What an answer says of the model, one short code for each part of it. Of a hidden inner round (`_in`) only whether it was left out: its words are shown to nobody. The edges' polylines are left out (how finely a line is drawn is not a result): their ends, middles and kinds are kept. */
const resultOf = (r: any) => [r.volume == null ? "-" : hash(r.volume), r.faces?.length ?? 0, hash(r.faces?.map((f: any) => [f.type, f.n, f.d, f.radius, f.center])), r.edges?.length ?? 0, hash(r.edges?.map((e: any) => [e.type, e.a, e.b, e.mid])), hash([(r.faceNames ?? []).map((f: any) => f.name), (r.edgeNames ?? []).map((e: any) => e.name)]), hash(r.bbox), hash(r.sections?.map((b: any) => b?.map((s: any) => s?.map((f: any) => [f.n, f.d, f.edges, f.curves])))), hash(r.ops.map((o: any) => [o.id, o.error, /_in\d*$/.test(o.id) ? !!o.skipped : o.skipped, o.note]))].join("/");

/** What a compile handed back: the kernel's answer it chose, what it says of each step, and each body's box and volume. */
const outcomeCode = (o: any) => [o.kernel ? resultOf(o.kernel) : "-", hash(o.kernel?.bodies), hash(o.kernel?.faceNames), hash(o.kernel?.edgeNames), hash(o.kernel?.projections), hash(o.kernel?.mesh && [o.kernel.mesh.vertices.length, o.kernel.mesh.triangles.length]), hash([o.errors, o.skipped, o.notes, o.problems, o.modes, o.through, o.lost, o.adrift, o.projections]), o.scene.cutOf || o.scene.cutReach ? hash([o.scene.cutOf, o.scene.cutReach]) : "-"].join("/");

const out = args.indexOf("--out");
const files = args.filter((_, i) => out < 0 || (i !== out && i !== out + 1));
const runs: Run[] = [];
for (const file of files) {
  clearKernelCaches();
  let calls = 0;
  let outcomes: string[] = [];
  const derive = (sc: any) => {
    const o: any = compile(sc, kernel);
    outcomes.push(outcomeCode(o));
    return o.scene;
  };
  const slow: Run["slow"] = [];
  const real = kernel.evaluate;
  kernel.evaluate = (g: any, t: any) => {
    const r = real(g, t);
    calls++;
    for (const o of r.ops) if (o.ms >= 200 && !o.cached) slow.push({ type: o.type, id: o.id, ms: Math.round(o.ms) });
    return r;
  };
  const steps: Step[] = [];
  const start = performance.now();
  let ok = false, total = 0;
  try {
    const it = fromTextSteps(readFileSync(file, "utf8"), derive);
    for (;;) {
      const t = performance.now();
      const n = it.next();
      steps.push({ ms: Math.round(performance.now() - t), calls, results: outcomes });
      total += calls;
      calls = 0;
      outcomes = [];
      if (n.done) { ok = !!n.value.ok; break; }
    }
  } catch (e) {
    console.log(`${basename(file)}: ${e instanceof Error ? e.message : String(e)}`);
  }
  kernel.evaluate = real;
  const run = { file: basename(file), ms: Math.round(performance.now() - start), calls: total, slow: slow.sort((a, b) => b.ms - a.ms).slice(0, 8), steps, ok };
  runs.push(run);
  console.log(`${run.file.padEnd(40)} ${String(run.ms).padStart(7)} ms  ${run.calls} kernel calls${ok ? "" : "  (did not open)"}  slowest: ${run.slow.slice(0, 3).map((s) => `${s.type} ${s.id} ${s.ms}`).join(", ") || "-"}`);
}
if (out >= 0) writeFileSync(args[out + 1]!, JSON.stringify(runs));

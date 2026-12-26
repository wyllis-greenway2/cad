// node prototypes/scan-testset/run.mjs [--held] [--only family] [--condition name] [--judge] [--levels 0,1,2] [--save dir] [--json file]
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { availableParallelism } from "node:os";
import { FAMILIES, HELD_ONLY, random } from "./shapes.mjs";
import { CONDITIONS, render, png } from "./render.mjs";
import { score } from "./score.mjs";
import * as tracer from "../../app/src/compiler/phototrace.mjs";
import { judge } from "../scan-judge/judge.mjs";

/** The tracers under test: today's, run as the app runs it (`compiler/scantrace.ts`), and the same trace with `scan-judge`'s snapping. */
function trace(photo, levels, byEvidence) {
  const traced = tracer.run({ planes: tracer.blur(photo.data, photo.w, photo.h), w: photo.w, h: photo.h, widthMm: photo.widthMm });
  if (!traced) return levels.map(() => null);
  return levels.map((level) => {
    const reach = tracer.reach(level, traced.tol);
    const ops = byEvidence ? judge(traced.shapes, traced.tol, level)
      : level ? tracer.snap(traced.shapes, traced.tol, { shape: reach, size: reach, position: reach }) : [];
    return tracer.build(traced.shapes, ops, traced.tol);
  });
}

function one({ family, seed, condition, levels, byEvidence, save }) {
  const make = FAMILIES[family] ?? HELD_ONLY[family];
  const shape = make(random(seed));
  const photo = render(shape, condition, seed);
  if (save) writeFileSync(join(save, `${family}-${seed}-${condition}.png`), png(photo));
  let drawings, error;
  const began = performance.now();
  try { drawings = trace(photo, levels, byEvidence); } catch (e) { error = String(e); drawings = levels.map(() => null); }
  const seconds = (performance.now() - began) / 1000;
  return drawings.map((pieces, i) => {
    const s = pieces?.length ? score(shape, pieces) : null;
    // more than 3 mm off on average is another thing than the part (the shadow's, the table's): counted as not traced
    return { family, seed, condition, level: levels[i], seconds, error, ...(s && s.mean <= 3 ? s : { failed: true }) };
  });
}

function table(title, rows, key) {
  const groups = new Map();
  for (const r of rows) (groups.get(r[key]) || groups.set(r[key], []).get(r[key])).push(r);
  const line = (name, g) => {
    const ok = g.filter((r) => !r.failed), sum = (f) => ok.reduce((s, r) => s + f(r), 0);
    const med = (f) => { const v = ok.map(f).sort((a, b) => a - b); return v.length ? v[v.length >> 1].toFixed(2) : "-"; };
    const wanted = sum((r) => r.snaps.right + r.snaps.missed);
    return [name.padEnd(9), String(g.length).padStart(4), String(g.length - ok.length).padStart(6), med((r) => r.mean).padStart(8), med((r) => r.worst).padStart(8),
      String(sum((r) => r.snaps.false + r.snaps.falseOrganic)).padStart(6), (wanted ? `${sum((r) => r.snaps.missed)}/${wanted}` : "-").padStart(10),
      String(sum((r) => r.lost)).padStart(5), String(sum((r) => r.extra)).padStart(6), String(sum((r) => r.open)).padStart(5)].join(" ");
  };
  console.log(`\n${title.padEnd(9)}    n failed  mean mm worst mm  false     missed  lost  extra  open`);
  for (const [name, g] of groups) console.log(line(name, g));
  console.log(line("all", rows));
}

if (!isMainThread) {
  parentPort.on("message", (job) => parentPort.postMessage(one(job)));
} else {
  const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? fallback : process.argv[i + 1]; };
  const held = process.argv.includes("--held");
  const byEvidence = process.argv.includes("--judge"); // then the levels are the judge's k
  const levels = arg("levels", byEvidence ? "1.5,2.5,4" : "0,1,2").split(",").map(Number), save = arg("save");
  if (save) mkdirSync(save, { recursive: true });
  const families = Object.keys(held ? { ...FAMILIES, ...HELD_ONLY } : FAMILIES).filter((f) => !arg("only") || f === arg("only"));
  const conditions = Object.keys(CONDITIONS).filter((c) => !arg("condition") || c === arg("condition"));
  const seeds = held ? [9001, 9002, 9003] : [1, 2, 3];
  const jobs = families.flatMap((family) => seeds.flatMap((seed) => conditions.map((condition) => ({ family, seed, condition, levels, byEvidence, save }))));
  const results = new Array(jobs.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(jobs.length, availableParallelism()) }, async () => {
    const worker = new Worker(new URL(import.meta.url), { workerData });
    while (next < jobs.length) {
      const i = next++;
      results[i] = await new Promise((done, fail) => {
        const got = (r) => { worker.off("error", fail); done(r); };
        worker.once("message", got); worker.once("error", fail); worker.postMessage(jobs[i]);
      });
    }
    await worker.terminate();
  }));
  const rows = results.flat();
  console.log(`${held ? "HELD-BACK" : "working"} set: ${jobs.length} pictures`);
  for (const level of levels) {
    const at = rows.filter((r) => r.level === level);
    console.log(`\n=== ${byEvidence ? "judge, k" : "Cleanup"} ${level} ===`);
    table("condition", at, "condition");
    table("family", at, "family");
  }
  const times = rows.filter((r) => r.level === levels[0]).map((r) => r.seconds).sort((a, b) => a - b);
  console.log(`\ntrace time, all levels of one picture: middle ${times[times.length >> 1].toFixed(1)} s, longest ${times[times.length - 1].toFixed(1)} s`);
  for (const r of rows) if (r.error && r.level === levels[0]) console.log(`error: ${r.family} ${r.seed} ${r.condition}: ${r.error}`);
  if (arg("json")) writeFileSync(arg("json"), JSON.stringify(rows));
}

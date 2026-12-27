// The face-naming stress test (run on demand; not part of `npm test`). See tools/naming_stress/README.md.
//   node tools/naming_stress.ts --seeds 1-200 --jobs 4 [--minutes 10] [--out results.json]
//   node tools/naming_stress.ts --seed 17            replay one seed, shrink its failures, print the reproduction
//   node tools/naming_stress.ts --family all --seeds 1-200 --jobs 4     further families, with seeds of their own: alike, partial, size, looks, holepocket (or all, or several with commas)
//   node tools/naming_stress.ts --family looks --seed 5                 replay one seed of a family
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { generate, describe } from "./naming_stress/scenario.ts";
import type { Spec } from "./naming_stress/scenario.ts";
import type { Result } from "./naming_stress/drive.ts";

const arg = (name: string): string | undefined => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? undefined : (process.argv[i + 1] ?? ""); };
const has = (name: string) => process.argv.includes(`--${name}`);
const [from, to] = (arg("seeds") ?? "1-100").split("-").map(Number) as [number, number?];
const jobs = Math.max(1, Number(arg("jobs") ?? 1));
const minutes = Number(arg("minutes") ?? 0);

/** How much of each thing was really exercised. */
function coverage(results: Result[]): string {
  const picks = results.flatMap((r) => r.cover?.picks ?? []), edits = results.flatMap((r) => r.cover?.edits ?? []), verdicts = results.flatMap((r) => r.verdicts);
  const out = ["", "coverage, picks (what became of each one asked for)", "reference".padEnd(14) + ["judged", "not made", "wrong as made", "judgements"].map((c) => c.padStart(15)).join("")];
  for (const k of [...new Set(picks.map((p) => p.kind))].sort()) out.push(k.padEnd(14) + [...(["judged", "could not be made", "not right when made"] as const).map((f) => picks.filter((p) => p.kind === k && p.fate === f).length), verdicts.filter((v) => v.kind === k).length].map((c) => String(c).padStart(15)).join(""));
  const types = [...new Set(edits.map((e) => e.type))].sort();
  out.push("", "coverage, edits", "edit".padEnd(14) + ["applied", "no change", "left out", "broke"].map((c) => c.padStart(12)).join(""));
  for (const t of types) out.push(t.padEnd(14) + (["applied", "changed nothing or refused", "left out", "broke a feature"] as const).map((f) => String(edits.filter((e) => e.type === t && e.fate === f).length).padStart(12)).join(""));
  const kinds = [...new Set(verdicts.map((v) => v.kind))].sort();
  out.push("", "coverage, judgements by reference and by the edit just made", "".padEnd(14) + types.map((t) => t.padStart(13)).join(""));
  for (const k of kinds) out.push(k.padEnd(14) + types.map((t) => String(verdicts.filter((v) => v.kind === k && v.edit === t).length).padStart(13)).join(""));
  return out.join("\n");
}

/** What makes a failure the same failure: the kind of reference and what went wrong. */
const signatures = (r: Result): string[] => [...new Set([
  ...r.verdicts.filter((v) => v.class === "silent wrong").map((v) => `${v.kind}:silent wrong`),
  ...r.reopen.map((x) => `${x.split(" ")[1]} reopen differs`),
  ...r.undo.map((x) => `${x.split(" ")[1]} undo differs`),
  ...(r.crashed ? ["crash"] : []),
])];

async function shrink(spec: Spec, sig: string): Promise<{ spec: Spec; result: Result }> {
  const { runSpec } = await import("./naming_stress/drive.ts");
  let best = spec, result = runSpec(spec);
  const tryOn = (s: Spec): boolean => {
    const r = runSpec(s);
    if (!signatures(r).includes(sig)) return false;
    best = s; result = r;
    return true;
  };
  for (let again = true; again;) {
    again = false;
    for (let i = best.edits.length - 1; i >= 0; i--) if (i < best.edits.length && tryOn({ ...best, edits: best.edits.filter((_, k) => k !== i) })) again = true;
    for (let i = best.refs.length - 1; i >= 0; i--) if (i < best.refs.length && best.refs.length > 1 && tryOn({ ...best, refs: best.refs.filter((_, k) => k !== i) })) again = true;
    for (let i = best.feats.length - 1; i >= 0; i--) if (i < best.feats.length && tryOn({ ...best, feats: best.feats.filter((_, k) => k !== i) })) again = true;
  }
  return { spec: best, result };
}

async function replay(seed: number): Promise<void> {
  const { runSpec } = await import("./naming_stress/drive.ts");
  const spec = generate(seed);
  const r = runSpec(spec);
  console.log(`Seed ${seed}\n${describe(spec)}\n`);
  for (const v of r.verdicts) console.log(`  after edit ${v.step}  ${v.ref} ${v.kind.padEnd(10)} ${v.class.toUpperCase().padEnd(12)} ${v.why}`);
  for (const n of r.notes) console.log(`  note: ${n}`);
  for (const n of r.reopen) console.log(`  reopen: ${n}`);
  for (const n of r.undo) console.log(`  undo: ${n}`);
  if (r.crashed) console.log(`  CRASH: ${r.crashed}`);
  if (has("no-shrink")) return;
  for (const sig of signatures(r)) {
    const small = await shrink(spec, sig);
    console.log(`\n=== smallest reproduction of "${sig}" (seed ${seed}) ===\n${describe(small.spec)}`);
    for (const v of small.result.verdicts.filter((x) => x.class !== "right")) console.log(`  -> after edit ${v.step}: ${v.ref} ${v.class}: ${v.why}`);
    for (const n of [...small.result.reopen, ...small.result.undo]) console.log(`  -> ${n}`);
    if (small.result.crashed) console.log(`  -> CRASH: ${small.result.crashed}`);
  }
}

/** The kernel keeps its memory from seed to seed, so a worker is replaced after this many. */
const PER_WORKER = 40;
/** A worker: seeds from the parent on stdin, one result line each. */
async function worker(): Promise<void> {
  const { runSpec } = await import("./naming_stress/drive.ts");
  for await (const line of createInterface({ input: process.stdin })) {
    const r = runSpec(generate(Number(line)));
    process.stdout.write(`@@${JSON.stringify(r)}\n`);
  }
}

function summary(results: Result[]): string {
  const classes = ["right", "told", "false alarm", "silent wrong", "off face"] as const;
  const kinds = [...new Set(results.flatMap((r) => r.verdicts.map((v) => v.kind)))].sort();
  const row = (name: string, cells: (string | number)[]) => name.padEnd(12) + cells.map((c) => String(c).padStart(14)).join("");
  const count = (kind: string | null, cls: string) => results.reduce((a, r) => a + r.verdicts.filter((v) => (!kind || v.kind === kind) && v.class === cls).length, 0);
  const seedsWith = (kind: string) => results.filter((r) => r.verdicts.some((v) => v.kind === kind && v.class === "silent wrong")).map((r) => r.seed);
  const out = [`${results.length} seeds, ${results.filter((r) => r.verdicts.length).length} with at least one judged reference (one judgement per reference per edit)`, row("reference", [...classes])];
  for (const k of kinds) out.push(row(k, classes.map((c) => count(k, c))));
  out.push(row("all", classes.map((c) => count(null, c))), "");
  for (const k of kinds) if (seedsWith(k).length) out.push(`silent wrong, ${k}: ${seedsWith(k).length} seeds: ${seedsWith(k).slice(0, 15).join(" ")}`);
  const list = (label: string, pick: (r: Result) => boolean) => { const s = results.filter(pick).map((r) => r.seed); if (s.length) out.push(`${label}: ${s.length} seeds: ${s.slice(0, 15).join(" ")}`); };
  list("reopen differs", (r) => r.reopen.length > 0);
  list("undo differs", (r) => r.undo.length > 0);
  list("crashed", (r) => !!r.crashed);
  const made: Record<string, number[]> = {};
  for (const r of results) for (const n of r.notes) { const m = /^not right as made \((\w+), ([\w ]+)\)/.exec(n); if (m) (made[`${m[1]}, ${m[2]}`] ??= []).push(r.seed); }
  for (const [k, s] of Object.entries(made)) out.push(`picks left out as not right when made (${k}): ${s.length}: ${s.slice(0, 10).join(" ")}`);
  return out.join("\n");
}

async function main(): Promise<void> {
  const seeds = Array.from({ length: (to ?? from) - from + 1 }, (_, i) => from + i);
  const until = minutes ? Date.now() + minutes * 60_000 : Infinity;
  const results: Result[] = [];
  const take = () => (Date.now() < until ? seeds.shift() : undefined);
  await Promise.all(Array.from({ length: jobs }, () => new Promise<void>((done) => {
    let current: number | undefined;
    const start = () => {
      let served = 0, retire = false;
      const child = spawn(process.execPath, [fileURLToPath(import.meta.url), "--worker"], { stdio: ["pipe", "pipe", "ignore"] });
      const give = () => { retire = served++ >= PER_WORKER; current = retire ? undefined : take(); if (current === undefined) child.stdin.end(); else child.stdin.write(`${current}\n`); };
      createInterface({ input: child.stdout }).on("line", (line) => {
        if (!line.startsWith("@@")) return;
        results.push(JSON.parse(line.slice(2)));
        current = undefined;
        if (results.length % 50 === 0) console.error(`${results.length} seeds done`);
        give();
      });
      child.on("exit", (code) => {
        if (current === undefined) return retire && seeds.length && Date.now() < until ? start() : done();
        results.push({ seed: current, verdicts: [], notes: [], reopen: [], undo: [], crashed: `the worker died (${code})` });
        start();
      });
      give();
    };
    start();
  })));
  results.sort((a, b) => a.seed - b.seed);
  const file = arg("out");
  if (file) writeFileSync(file, JSON.stringify(results));
  console.log(summary(results));
  console.log(coverage(results));
}

if (has("family")) await (await import("./naming_stress/families.ts")).familyMain();
else if (has("worker")) await worker();
else if (has("seed")) await replay(Number(arg("seed")));
else await main();

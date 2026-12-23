// Opens each saved part by the app's own open/replay path in Node with the permanent-id shadow namer on, and counts where ids and names differ. See README.md.
//   node prototypes/face-ids/trial/run.mjs [--out file.jsonl] [--timeout seconds] [--check-off] [name filter ...]
import { readFileSync, readdirSync, writeFileSync, appendFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

const here = fileURLToPath(import.meta.url);
const app = new URL("../../../app/", import.meta.url);
const fixtures = new URL("test/fixtures/", app);
const SUM = ["faces", "carried", "bornRole", "noBirthRule", "merged", "shared", "agree", "differ", "nameOnly", "idOnly", "copy"];
const REFS = ["total", "one", "severalFaces", "merged", "noRule", "notFound"];

async function child(file) {
  const load = (p) => import(new URL(p, app));
  const { kernel } = await load("src/compiler/kernel/index.ts");
  const { openSession } = await load("src/interaction/session.ts");
  const it = await load("src/compiler/kernel/occt/interpreter.mjs");
  const permid = await load("src/compiler/kernel/occt/permid.mjs");
  await kernel.init();
  const graphs = new WeakMap();
  const watched = { ...kernel, evaluate: (graph, tess) => { const r = kernel.evaluate(graph, tess); graphs.set(r, graph); return r; } };
  const opened = openSession(watched, readFileSync(new URL(file, fixtures), "utf8"));
  if (!opened.ok) return { file, failed: `did not open: ${opened.error}` };
  const outcome = opened.value.outcome;
  const graph = outcome.kernel && graphs.get(outcome.kernel);
  if (!graph) return { file, skipped: "no body (the kernel was asked nothing)" };
  const steps = () => [...it.compile(graph)].filter(([, r]) => !r.error && !r.skipped && r.value?.kind === "solid");
  const digest = (list) => createHash("sha1").update(JSON.stringify(list.map(([id, r]) => [id, (r.value.faceNames ?? []).map((f) => [f.name, f.also ?? []])]))).digest("hex").slice(0, 12);
  const kept = steps();
  const names = digest(kept);
  if (!permid.ON) return { file, names };
  const ids = (list) => new Map(list.map(([id, r]) => [id, JSON.stringify(r.value.permids?.ids)]));
  const first = ids(kept);
  it.clearKernelCaches(); // (made again from nothing: the ids must not depend on what was kept)
  const fresh = steps();
  const again = ids(fresh);
  const unstable = [...first].filter(([id, v]) => again.get(id) !== v).map(([id]) => id);
  const row = { file, names, namesFresh: digest(fresh), steps: fresh.length, unstable, faults: [...new Set(permid.faults)].slice(0, 8), byType: {}, refs: Object.fromEntries(REFS.map((k) => [k, 0])), examples: [] };
  for (const [, r] of fresh) {
    const s = r.value.permidStats;
    if (!s) continue;
    const t = (row.byType[s.type] ??= Object.fromEntries(["steps", ...SUM].map((k) => [k, 0])));
    t.steps++;
    for (const k of SUM) t[k] += s[k];
    for (const k of REFS) row.refs[k] += s.refs?.[k] ?? 0;
    for (const x of s.examples) if (row.examples.length < 12) row.examples.push(`${s.id} ${s.type} ${x.kind} ${x.text}`);
    for (const x of s.refs?.examples ?? []) if (row.examples.length < 16) row.examples.push(`ref ${x}`);
  }
  return row;
}

if (process.argv[2] === "--child") {
  const row = await child(process.argv[3]).catch((e) => ({ file: process.argv[3], failed: String(e?.message ?? e) }));
  process.stdout.write(`\n@@${JSON.stringify(row)}\n`, () => process.exit(0));
} else {
  const args = process.argv.slice(2);
  const take = (flag, has) => { const i = args.indexOf(flag); if (i < 0) return undefined; return args.splice(i, has ? 2 : 1)[has ? 1 : 0]; };
  const out = take("--out", true), seconds = Number(take("--timeout", true) ?? 90), checkOff = take("--check-off", false) !== undefined;
  const files = readdirSync(fixtures).filter((f) => f.endsWith(".json") && !f.endsWith(".expected.json") && (!args.length || args.some((a) => f.includes(a)))).sort();
  if (out) writeFileSync(out, "");
  const open = (file, on) => {
    const env = { ...process.env };
    if (on) env.PERMID = "1"; else delete env.PERMID;
    const p = spawnSync(process.execPath, [here, "--child", file], { env, timeout: seconds * 1000, encoding: "utf8", maxBuffer: 1 << 26, killSignal: "SIGKILL" });
    const line = p.stdout?.split("\n").find((l) => l.startsWith("@@"));
    return line ? JSON.parse(line.slice(2)) : { file, failed: p.error?.code === "ETIMEDOUT" ? `timed out after ${seconds} s` : `no answer: ${(p.stderr ?? "").slice(-300)}` };
  };
  const total = Object.fromEntries(SUM.map((k) => [k, 0])), refs = Object.fromEntries(REFS.map((k) => [k, 0])), byType = {};
  const n = { files: files.length, ran: 0, failed: [], skipped: 0, unstable: [], faulted: [], namesChanged: [], offCompared: 0 };
  for (const file of files) {
    const row = open(file, true);
    if (checkOff && row.names) {
      const off = open(file, false);
      if (off.names) { n.offCompared++; row.namesOff = off.names; if (off.names !== row.names) n.namesChanged.push(file); }
    }
    if (out) appendFileSync(out, `${JSON.stringify(row)}\n`);
    if (row.failed) n.failed.push(`${file}: ${row.failed}`);
    else if (row.skipped) n.skipped++;
    else {
      n.ran++;
      if (row.unstable.length) n.unstable.push(`${file}: ${row.unstable.join(" ")}`);
      if (row.faults.length) n.faulted.push(`${file}: ${row.faults[0]}`);
      for (const [type, t] of Object.entries(row.byType)) {
        const sum = (byType[type] ??= Object.fromEntries(["steps", ...SUM].map((k) => [k, 0])));
        for (const k of Object.keys(sum)) sum[k] += t[k];
        for (const k of SUM) total[k] += t[k];
      }
      for (const k of REFS) refs[k] += row.refs[k];
    }
    process.stderr.write(".");
  }
  process.stderr.write("\n");
  console.log(JSON.stringify({ ...n, total, refs }, null, 1));
  console.table(byType);
}

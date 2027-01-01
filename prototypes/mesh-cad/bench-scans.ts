// The Mesh to CAD test bed on the scanner's REAL output (prototype: never imported by app code).
//   node prototypes/mesh-cad/bench-scans.ts [folder] [name[,name]] [--plans] [--within=1] [--json=out.json]
// The folder is what prototypes/video-cad/rig.py leaves: <part>/work/model.stl (what the scan pipeline made of the two videos) and <part>/truth.stl (the part that was filmed). Each model is put
// through convert() at the default knobs, and for each part this prints: the plans offered (level and kind, in the answer's order), how the chosen (first) plan fits the SCAN, and how far the
// chosen plan and the scan itself stand from the TRUTH, each way (mean / p95, mm). The gain is the scan's mean distance over the plan's (both ways together). --plans: under each row every plan
// with its fit to the scan and its own distance to the truth, so that a plan ranked low can be seen to be nearer.
// The two files do not share a frame: each is centred on its own box in x and y (z is the table in both). They overlay after adding the difference of the two box middles, which the pipeline kept
// in work/model/mesh_world.npz and the rig in truth.json (prototypes/video-cad/score.py does the same and fits nothing). Where the npz is missing the two boxes are laid over each other.
import { existsSync, readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { inflateRawSync } from "node:zlib";
import type { Mesh, Answer, Knobs, Recipe } from "../../app/src/meshcad/compiler/types.ts";
import { DEFAULT_KNOBS } from "../../app/src/meshcad/compiler/types.ts";
import { prepared, nearestOn, samples, type Prepared } from "../../app/src/meshcad/compiler/prepare.ts";
import { tessellate } from "../../app/src/meshcad/compiler/tessellate.ts";
import { convert } from "../../app/src/meshcad/compiler/convert.ts";
import { readStl } from "./stl.ts";

const DEFAULT = "/tmp/claude-0/s/727084007704/scratchpad/video";
const args = process.argv.slice(2), flag = (name: string): string | null => { const a = args.find((x) => x === `--${name}` || x.startsWith(`--${name}=`)); return a === undefined ? null : a.includes("=") ? a.slice(a.indexOf("=") + 1) : ""; };
const plain = args.filter((a) => !a.startsWith("--")), folder = plain.find((a) => a.includes("/") || existsSync(a)) ?? DEFAULT, only = (plain.find((a) => a !== folder) ?? "").split(",").filter(Boolean);
const roomAsked = flag("within") ? Number(flag("within")) : -1; // (--within=0.5: the distance the person allows, in place of the one read from the mesh)
const clock = (): number => Number(process.hrtime.bigint()) / 1e9;
const f = (x: number, d = 2): string => (Number.isFinite(x) ? x.toFixed(d) : "-");
const pad = (s: string | number, n: number): string => String(s).padEnd(n), padl = (s: string | number, n: number): string => String(s).padStart(n);

/** The box of one array of an .npz file (a zip of .npy files, as numpy writes it): least and greatest of each column. Null when the file cannot be read that way. */
function boxOfNpz(file: string, name: string): { lo: number[]; hi: number[] } | null {
  try {
    const b = readFileSync(file), want = `${name}.npy`;
    for (let at = 0; at + 30 < b.length && b.readUInt32LE(at) === 0x04034b50;) {
      const method = b.readUInt16LE(at + 8), packed = b.readUInt32LE(at + 18), nameLen = b.readUInt16LE(at + 26), extra = b.readUInt16LE(at + 28), data = at + 30 + nameLen + extra;
      if (b.toString("latin1", at + 30, at + 30 + nameLen) !== want) { if (packed === 0xffffffff || packed === 0) return null; at = data + packed; continue; } // (sizes kept elsewhere: not walked)
      const raw = method === 0 ? b.subarray(data) : inflateRawSync(b.subarray(data)); // (inflating stops where the packed array ends)
      if (raw.toString("latin1", 1, 6) !== "NUMPY") return null;
      const long = raw[6]! >= 2, headLen = long ? raw.readUInt32LE(8) : raw.readUInt16LE(8), start = (long ? 12 : 10) + headLen, head = raw.toString("latin1", long ? 12 : 10, start);
      const kind = /'descr':\s*'([^']+)'/.exec(head)?.[1], shape = /'shape':\s*\((\d+),\s*(\d+)\)/.exec(head);
      if (!shape || (kind !== "<f8" && kind !== "<f4") || /'fortran_order':\s*True/.test(head)) return null;
      const rows = Number(shape[1]), cols = Number(shape[2]), step = kind === "<f8" ? 8 : 4, lo = new Array<number>(cols).fill(Infinity), hi = new Array<number>(cols).fill(-Infinity);
      for (let i = 0; i < rows; i++) for (let c = 0; c < cols; c++) { const o = start + (i * cols + c) * step, v = step === 8 ? raw.readDoubleLE(o) : raw.readFloatLE(o); if (v < lo[c]!) lo[c] = v; if (v > hi[c]!) hi[c] = v; }
      return { lo, hi };
    }
  } catch { /* not a file of that kind */ }
  return null;
}

/** The box of a mesh's corners. */
function boxOf(m: Mesh): { lo: number[]; hi: number[] } {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], V = m.vertices;
  for (let i = 0; i < V.length; i++) { const v = V[i]!, c = i % 3; if (v < lo[c]!) lo[c] = v; if (v > hi[c]!) hi[c] = v; }
  return { lo, hi };
}

/** Distances from points spread evenly over `a` to `b`: mean and p95. */
function toward(a: Prepared, b: Prepared, shift: number[], seed: number): { mean: number; p95: number } {
  const p = samples(a, 6000, seed).points, near = nearestOn(b), n = p.length / 3, d = new Float64Array(n);
  let sum = 0;
  for (let i = 0; i < n; i++) { const x = near(p[3 * i]! + shift[0]!, p[3 * i + 1]! + shift[1]!, p[3 * i + 2]! + shift[2]!).d; d[i] = x; sum += x; }
  d.sort();
  return n ? { mean: sum / n, p95: d[Math.min(n - 1, Math.floor(0.95 * n))]! } : { mean: NaN, p95: NaN };
}
/** A shape in the scan's frame against the truth: its points to the truth, and the truth's to it. */
interface Apart { out: { mean: number; p95: number }; back: { mean: number; p95: number }; both: number }
function apart(shape: Prepared, truth: Prepared, shift: number[]): Apart {
  const out = toward(shape, truth, shift, 1), back = toward(truth, shape, shift.map((v) => -v), 2);
  return { out, back, both: (out.mean + back.mean) / 2 };
}
const two = (a: { mean: number; p95: number }): string => `${padl(f(a.mean), 5)}/${pad(f(a.p95), 5)}`;

interface Row { part: string; triangles: number; noise: number; within: number; frame: string; plans: string[]; chosen: string; level: number; fit: { mean: number; p95: number; share: number }; plan: Apart; scan: Apart; best: string; bestBoth: number; gain: number; seconds: number; error?: string }

function main(): void {
  if (!existsSync(folder)) { console.log(`The scans folder ${folder} is not there: nothing was measured. (Give the folder of prototypes/video-cad/rig.py as the first argument.)`); return; }
  const parts = readdirSync(folder).filter((n) => existsSync(join(folder, n, "work", "model.stl")) && existsSync(join(folder, n, "truth.stl")) && (!only.length || only.includes(n))).sort();
  if (!parts.length) { console.log(`No <part>/work/model.stl with a truth.stl beside it in ${folder}: nothing was measured.`); return; }
  const rows: Row[] = [], showPlans = flag("plans") !== null;
  console.log(`${pad("part", 9)}${padl("tri", 6)}${padl("noise", 7)}${padl("within", 7)}  ${pad("plans offered (level kind)", 44)}${pad("chosen", 11)}${pad("fit to the scan", 22)}${pad("plan to truth", 15)}${pad("truth to plan", 15)}${pad("scan to truth", 15)}${pad("truth to scan", 15)}${padl("gain", 5)}${padl("s", 6)}`);
  console.log(`${pad("", 75)}${pad("", 11)}${pad("mean / p95 / share", 22)}${pad("mean / p95", 15)}${pad("mean / p95", 15)}${pad("mean / p95", 15)}${pad("mean / p95", 15)}`);
  for (const part of parts) {
    const row: Row = { part, triangles: 0, noise: NaN, within: NaN, frame: "boxes", plans: [], chosen: "-", level: 4, fit: { mean: NaN, p95: NaN, share: NaN }, plan: { out: { mean: NaN, p95: NaN }, back: { mean: NaN, p95: NaN }, both: NaN }, scan: { out: { mean: NaN, p95: NaN }, back: { mean: NaN, p95: NaN }, both: NaN }, best: "-", bestBoth: NaN, gain: NaN, seconds: NaN };
    const under: string[] = [];
    try {
      const mesh = readStl(join(folder, part, "work", "model.stl")), truthMesh = readStl(join(folder, part, "truth.stl")), given = prepared(mesh), truth = prepared(truthMesh);
      row.triangles = given.nt;
      // where the model lies in the truth's frame: the two box middles, as score.py has it (the model's x is the page's, its y the page's turned round)
      const shift = [0, 0, 0], world = boxOfNpz(join(folder, part, "work", "model", "mesh_world.npz"), "verts");
      let middle: number[] | null = null;
      try { middle = (JSON.parse(readFileSync(join(folder, part, "truth.json"), "utf8")) as { middle?: number[] }).middle ?? null; } catch { middle = null; }
      if (world && middle && middle.length >= 2) { shift[0] = (world.lo[0]! + world.hi[0]!) / 2 - middle[0]!; shift[1] = -((world.lo[1]! + world.hi[1]!) / 2 - middle[1]!); row.frame = "page"; }
      else { const a = boxOf(mesh), b = boxOf(truthMesh); for (let c = 0; c < 2; c++) shift[c] = (b.lo[c]! + b.hi[c]!) / 2 - (a.lo[c]! + a.hi[c]!) / 2; }
      row.scan = apart(given, truth, shift);
      const t0 = clock(), answer: Answer = convert(mesh, { ...DEFAULT_KNOBS, within: roomAsked, off: [] } as Knobs);
      row.seconds = clock() - t0; row.noise = answer.noise; row.within = answer.knobs.within;
      row.plans = answer.plans.map((p) => `${p.level} ${p.recipe ? p.recipe.kind : "mesh"}`);
      const first = answer.plans[0];
      const made = (r: Recipe): Prepared => prepared(tessellate(r));
      if (first) { row.chosen = first.recipe ? first.recipe.kind : "mesh"; row.level = first.level; row.fit = first.fit; }
      row.plan = first?.recipe ? apart(made(first.recipe), truth, shift) : row.scan; // (level 4: the scan stays as it came)
      row.gain = row.scan.both / Math.max(row.plan.both, 1e-9);
      // every plan against the truth: which of those offered stands nearest
      row.best = row.chosen; row.bestBoth = row.plan.both;
      answer.plans.forEach((p, i) => {
        const a = i === 0 ? row.plan : p.recipe ? apart(made(p.recipe), truth, shift) : row.scan;
        if (a.both < 0.98 * row.bestBoth) { row.bestBoth = a.both; row.best = p.recipe ? p.recipe.kind : "mesh"; }
        under.push(`${pad("", 12)}${p.level} ${pad(p.recipe ? p.recipe.kind : "mesh", 9)} to the scan: mean ${f(p.fit.mean)} p95 ${f(p.fit.p95)} share ${f(p.fit.share)}   to the truth ${two(a.out)}  truth to it ${two(a.back)}   snaps ${p.snaps.filter((s) => s.on).length} on ${p.snaps.filter((s) => !s.on).length} off  ${p.notes.join(" ")}`);
      });
    } catch (e) { row.error = (e as Error).message.split("\n")[0]; }
    rows.push(row);
    console.log(`${pad(part, 9)}${padl(row.triangles, 6)}${padl(f(row.noise, 3), 7)}${padl(f(row.within), 7)}  ${pad(row.plans.join(", "), 44)}${pad(`${row.level} ${row.chosen}`, 11)}${pad(`${f(row.fit.mean)} / ${f(row.fit.p95)} / ${f(row.fit.share)}`, 22)}${pad(two(row.plan.out), 15)}${pad(two(row.plan.back), 15)}${pad(two(row.scan.out), 15)}${pad(two(row.scan.back), 15)}${padl(f(row.gain), 5)}${padl(f(row.seconds, 1), 6)}${row.frame === "boxes" ? "  (boxes laid over each other)" : ""}${row.error ? `  ERROR ${row.error}` : ""}`);
    if (showPlans) for (const line of under) console.log(line);
  }
  const ok = rows.filter((r) => !r.error), cad = ok.filter((r) => r.level < 4), nearer = ok.filter((r) => r.gain > 1.02), further = ok.filter((r) => r.gain < 0.98);
  console.log(`\n${rows.length} scans, ${rows.length - ok.length} errors. First plan a CAD recipe: ${cad.length} (${cad.map((r) => `${r.part} ${r.level} ${r.chosen}`).join(", ") || "none"}); the mesh kept: ${ok.length - cad.length}.`);
  console.log(`Nearer to the truth than the scan by more than a fiftieth: ${nearer.length} (${nearer.map((r) => r.part).join(", ") || "none"}); further: ${further.length} (${further.map((r) => r.part).join(", ") || "none"}).`);
  const other = ok.filter((r) => r.best !== r.chosen);
  if (other.length) console.log(`A plan further down the list stands nearer to the truth than the first by more than a fiftieth: ${other.map((r) => `${r.part} (${r.best} ${f(r.bestBoth)} for ${f(r.plan.both)})`).join(", ")}.`);
  const json = flag("json");
  if (json) { mkdirSync(dirname(json), { recursive: true }); writeFileSync(json, JSON.stringify(rows, null, 1)); console.log(`written ${json}`); }
}
main();

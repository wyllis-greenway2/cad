// The measurements of the trial over all saved parts, with edits (see README.md).
//   node prototypes/face-ids/trial/measure.mjs run <outdir> [--jobs 4] [--timeout seconds] [--orig <copy of the unchanged app/>] [name filter ...]
//   node prototypes/face-ids/trial/measure.mjs report <outdir>
import { readFileSync, readdirSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { spawn } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = fileURLToPath(import.meta.url);
const app = process.env.TRIAL_APP ? pathToFileURL(`${process.env.TRIAL_APP}/`) : new URL("../../../app/", import.meta.url);
const fixtures = new URL("../../../app/test/fixtures/", import.meta.url);
const r6 = (v) => (Math.abs(v) < 5e-7 ? 0 : Math.round(v * 1e5) / 1e5);
const xyz = (p) => [r6(p.X()), r6(p.Y()), r6(p.Z())];

/** Type, direction and the underlying surface of a face (the surface key tells the pieces of one surface from two surfaces). */
function describe(face) {
  const type = face.geomType;
  const out = { type };
  try {
    if (type === "PLANE") {
      const n = face.normalAt(), l = Math.hypot(n.x, n.y, n.z), c = face.center;
      out.dir = [n.x, n.y, n.z].map((v) => r6(v / l));
      const s = out.dir.find((v) => Math.abs(v) > 1e-4) < 0 ? -1 : 1;
      out.surf = `P ${out.dir.map((v) => r6(v * s))} ${(s * (out.dir[0] * c.x + out.dir[1] * c.y + out.dir[2] * c.z)).toFixed(3)}`;
    } else {
      const a = face._geomAdaptor();
      const g = type === "CYLINDRE" ? a.Cylinder() : type === "CONE" ? a.Cone() : type === "SPHERE" ? a.Sphere() : type === "TORUS" ? a.Torus() : null;
      if (g) {
        const ax = g.Position().Axis(), d = xyz(ax.Direction()), o = xyz(g.Location());
        const s = d.find((v) => Math.abs(v) > 1e-4) < 0 ? -1 : 1, dd = d.map((v) => r6(v * s));
        const along = o[0] * dd[0] + o[1] * dd[1] + o[2] * dd[2], foot = o.map((v, i) => (v - along * dd[i]).toFixed(3));
        if (type === "SPHERE") out.surf = `S ${o.map((v) => v.toFixed(3))} ${g.Radius().toFixed(3)}`;
        else { out.dir = dd; out.surf = `${type} ${dd} ${foot} ${type === "CYLINDRE" ? g.Radius().toFixed(3) : type === "TORUS" ? `${along.toFixed(3)} ${g.MajorRadius().toFixed(3)} ${g.MinorRadius().toFixed(3)}` : `${g.SemiAngle().toFixed(4)} ${g.RefRadius().toFixed(3)} ${along.toFixed(3)}`}`; }
      }
    }
  } catch (e) { out.err = String(e?.message ?? e).slice(0, 80); }
  return out;
}

/** The face names a step of the graph holds: which field, the step whose body they are looked for on, and the name. */
function refsOf(op) {
  const out = [];
  const say = (field, on, r) => {
    for (const x of [r].flat()) {
      if (!x || typeof x !== "object") continue;
      if (typeof x.name !== "string") { if (field === "ref" || field === "refs") out.push({ field: op.type === "edgeMod" ? "edge, no name" : field, on, name: null }); continue; }
      if (op.type === "edgeMod" && field === "ref") for (const part of x.name.replace(/#\d+$/, "").split("|")) out.push({ field: "edge name", on, name: part });
      else out.push({ field, on, name: x.name });
    }
  };
  say("ref", op.target, op.ref); say("refs", op.target, op.refs); say("keep", op.target, op.keep);
  say("dface", op.target, op.face); say("sketch face", op.on?.body, op.on); say("inner", op.target, op.inner?.ref);
  return out.map((x) => ({ ...x, field: x.field === "ref" ? `${op.type} face` : x.field }));
}

/** The saved text with numbers changed upstream, by commands appended to the history as the app itself would append them. */
async function edited(text, kind) {
  const load = (p) => import(new URL(p, app));
  const { kernel } = await load("src/compiler/kernel/index.ts");
  const { openSession } = await load("src/interaction/session.ts");
  await kernel.init();
  const opened = openSession(kernel, text);
  if (!opened.ok) return null;
  const h = opened.value.history;
  const scene = h.snapshots[h.cursor];
  const commands = [], round = (v) => Math.round(v * 100) / 100;
  const depth = (s) => Number(s.params.depth);
  const extrudes = scene.steps.filter((s) => s.type === "extrude" && Number.isFinite(depth(s)) && depth(s) !== 0);
  if (kind === "depth") {
    if (extrudes[0]) commands.push({ type: "setStepParams", id: extrudes[0].id, params: { depth: round(depth(extrudes[0]) * 1.25) } });
  } else {
    for (const s of extrudes) commands.push({ type: "setStepParams", id: s.id, params: { depth: round(depth(s) * 1.1) } });
    for (const s of scene.steps) if (s.type === "edgeMod" && Number(s.params.value)) commands.push({ type: "setStepParams", id: s.id, params: { value: round(Number(s.params.value) * 0.9) } });
    for (const s of scene.steps) if (s.type === "hollow" && Number(s.params.thickness)) commands.push({ type: "setStepParams", id: s.id, params: { thickness: round(Number(s.params.thickness) * 0.8) } });
    const circle = Object.values(scene.parts).find((p) => p.kind === "circle" && p.origin === "drawn" && !p.derived && !p.ref.startsWith("d/g_"));
    if (circle) commands.push({ type: "setRadius", ref: circle.ref, radius: round(circle.radius * 0.9) });
  }
  if (!commands.length) return null;
  const file = JSON.parse(text);
  file.commands = [...file.commands.slice(0, file.cursor), ...commands];
  file.cursor = file.commands.length;
  return { text: JSON.stringify(file), commands: commands.length };
}

/** One load of one part (in its own process): every solid step of the shown graph with its faces. */
async function child(file, variant, scratch) {
  let text = readFileSync(new URL(file, fixtures), "utf8");
  const made = `${scratch}/${file}.${variant}.edit`;
  if (variant === "edit-write") {
    const out = {};
    for (const kind of ["depth", "many"]) { const e = await edited(text, kind); if (e) { writeFileSync(`${scratch}/${file}.${kind}.edit`, e.text); out[kind] = e.commands; } }
    return { file, edits: out };
  }
  if (variant === "depth" || variant === "many") { if (!existsSync(made)) return { file, noEdit: true }; text = readFileSync(made, "utf8"); }
  const load = (p) => import(new URL(p, app));
  const { kernel } = await load("src/compiler/kernel/index.ts");
  const { openSession } = await load("src/interaction/session.ts");
  const it = await load("src/compiler/kernel/occt/interpreter.mjs");
  const { facesOf } = await load("src/compiler/kernel/occt/topo.mjs");
  const permid = existsSync(new URL("src/compiler/kernel/occt/permid.mjs", app)) ? await load("src/compiler/kernel/occt/permid.mjs") : null;
  await kernel.init();
  const graphs = new WeakMap();
  const watched = { ...kernel, evaluate: (graph, tess) => { const r = kernel.evaluate(graph, tess); graphs.set(r, graph); return r; } };
  const t0 = performance.now();
  const opened = openSession(watched, text);
  const ms = performance.now() - t0;
  if (!opened.ok) return { file, failed: `did not open: ${opened.error}` };
  const outcome = opened.value.outcome;
  const graph = outcome.kernel && graphs.get(outcome.kernel);
  if (!graph) return { file, skipped: "no body", ms };
  const results = it.compile(graph);
  const steps = [], refs = [], errors = [];
  for (const op of graph.ops) {
    const r = results.get(op.id);
    if (r?.error) errors.push(`${op.id} ${op.type}: ${String(r.error).slice(0, 100)}`);
    for (const x of refsOf(op)) refs.push({ step: op.id, type: op.type, ...x, failed: !!r?.error });
    if (!r || r.error || r.skipped || r.value?.kind !== "solid") continue;
    const v = r.value, byHash = v.faceNames?.byHash;
    const info = new Map((v.faceNames ?? []).map((f) => [f.name, f]));
    const noRule = new Set(v.permids?.noRule ?? []);
    const faces = facesOf(v.shape).map((face, i) => {
      const name = byHash?.get(face.hashCode) ?? null, n = info.get(name), ids = v.permids?.ids[i];
      return { name, also: n?.also ?? [], body: n?.body ?? null, ...(ids ? { ids, none: ids.every((id) => noRule.has(id)) } : {}), ...describe(face) };
    });
    steps.push({ id: op.id, type: op.type, target: op.target ?? null, others: op.others ?? [], faces, stats: v.permidStats ?? null });
  }
  return { file, ms, steps, refs, errors, faults: [...new Set(permid?.faults ?? [])].slice(0, 8), shells: graph.ops.filter((o) => o.type === "shell").map((o) => ({ id: o.id, target: o.target, thickness: o.thickness, failed: !!results.get(o.id)?.error })) };
}

async function run(dir, args) {
  const take = (flag, d) => { const i = args.indexOf(flag); return i < 0 ? d : args.splice(i, 2)[1]; };
  const jobs = Number(take("--jobs", 4)), seconds = Number(take("--timeout", 90)), orig = take("--orig", null);
  const files = readdirSync(fixtures).filter((f) => f.endsWith(".json") && !f.endsWith(".expected.json") && (!args.length || args.some((a) => f.includes(a)))).sort();
  mkdirSync(dir, { recursive: true });
  const open = (file, variant, on, dirApp) => new Promise((done) => {
    const env = { ...process.env };
    if (on) env.PERMID = "1"; else delete env.PERMID;
    if (dirApp) env.TRIAL_APP = dirApp; else delete env.TRIAL_APP;
    const p = spawn(process.execPath, [here, "--child", file, variant, dir], { env, stdio: ["ignore", "pipe", "pipe"] });
    let out = "", err = "", late = false;
    const timer = setTimeout(() => { late = true; p.kill("SIGKILL"); }, seconds * 1000);
    p.stdout.on("data", (d) => (out += d)); p.stderr.on("data", (d) => (err = (err + d).slice(-300)));
    p.on("close", () => { clearTimeout(timer); const line = out.split("\n").find((l) => l.startsWith("@@")); done(line ? JSON.parse(line.slice(2)) : { file, failed: late ? `timed out after ${seconds} s` : `no answer: ${err}` }); });
  });
  let next = 0, count = 0;
  const worker = async () => {
    while (next < files.length) {
      const file = files[next++];
      const row = { file };
      row.off = await open(file, "plain", false);
      row.on = await open(file, "plain", true);
      row.again = await open(file, "plain", true);
      if (orig) row.orig = await open(file, "plain", false, orig);
      row.edits = (await open(file, "edit-write", false)).edits ?? {};
      for (const kind of Object.keys(row.edits)) row[kind] = await open(file, kind, true);
      writeFileSync(`${dir}/${file}.row`, JSON.stringify(row));
      process.stderr.write(`${++count}/${files.length} ${file}\n`);
    }
  };
  await Promise.all(Array.from({ length: jobs }, worker));
}

function report(dir) {
  const rows = readdirSync(dir).filter((f) => f.endsWith(".row")).map((f) => JSON.parse(readFileSync(`${dir}/${f}`, "utf8")));
  const add = (o, k, n = 1) => (o[k] = (o[k] ?? 0) + n);
  const out = { parts: rows.length, opened: 0, noBody: 0, failed: [], faults: [], stepErrors: 0, partsWithStepErrors: 0 };
  const byType = {}, dup = { all: {}, final: {} }, dupEx = [], merged = { faceSteps: 0, sets: new Set(), parts: new Set(), finalFaces: 0, finalParts: new Set(), curved: new Set(), curvedParts: new Set() };
  const shells = { steps: 0, failed: 0, outward: 0, onMerged: 0, onCurvedMerged: 0, parts: new Set(), list: [] };
  const fresh = { compared: 0, idsDiffer: [], namesDiffer: [] }, names = { offOn: { compared: 0, differ: [] }, offOrig: { compared: 0, differ: [] } };
  const time = { off: 0, on: 0, n: 0, ratios: [] };
  const sig = (l, ids) => JSON.stringify(l.steps?.map((s) => [s.id, s.faces.map((f) => (ids ? f.ids : [f.name, f.also]))]));
  const looks = (f) => `${f.type} ${f.dir ?? ""}`;
  const alike = (x, y) => x.type === y.type && (!x.dir || !y.dir || x.dir[0] * y.dir[0] + x.dir[1] * y.dir[1] + x.dir[2] * y.dir[2] > 0.966);
  const matched = (a, b) => a.every((x) => b.some((y) => alike(x, y))) && b.every((y) => a.some((x) => alike(x, y)));
  const placeholder = (ids) => ids.some((id) => id.includes(":?")); // (a stand-in made from the face's place in the list, not a permanent id)
  const stats = {}, final = { parts: 0, faces: 0, placeholder: 0, partsWithPlaceholder: 0, worst: [] };
  const edits = {};
  for (const row of rows) {
    const { file, on, off } = row;
    if (on.failed) { out.failed.push(`${file}: ${on.failed}`); continue; }
    if (on.skipped) { out.noBody++; continue; }
    out.opened++;
    if (on.faults.length) out.faults.push(`${file}: ${on.faults[0]}`);
    { const last = on.steps[on.steps.length - 1]?.faces ?? [], p = last.filter((f) => f.none).length;
      final.parts++; final.faces += last.length; final.placeholder += p; if (p) final.partsWithPlaceholder++; final.worst.push([p, last.length, file]); }
    for (const s of on.steps) for (const k of ["carried", "bornRole", "noBirthRule", "agree", "differ", "nameOnly", "idOnly", "copy"]) add(stats, k, s.stats?.[k] ?? 0);
    out.stepErrors += on.errors.length; if (on.errors.length) out.partsWithStepErrors++;
    for (const [key, other, ids] of [["offOn", off, false], ["offOrig", row.orig, false]]) {
      const base = key === "offOn" ? on : off;
      if (other?.steps && base.steps) { names[key].compared++; if (sig(other, ids) !== sig(base, ids)) names[key].differ.push(file); }
    }
    if (row.again.steps) { fresh.compared++; if (sig(on, true) !== sig(row.again, true)) fresh.idsDiffer.push(file); if (sig(on, false) !== sig(row.again, false)) fresh.namesDiffer.push(file); }
    if (off.ms && on.ms) { time.off += off.ms; time.on += on.ms; time.n++; time.ratios.push(on.ms / off.ms); }
    const byId = new Map(on.steps.map((s) => [s.id, s]));
    for (const [i, s] of on.steps.entries()) {
      const final = i === on.steps.length - 1;
      const t = (byType[s.type] ??= { steps: 0, faces: 0, noId: 0, onlyNoRule: 0, bornNoRule: 0, merged: 0 });
      t.steps++; t.bornNoRule += s.stats?.noBirthRule ?? 0;
      const groups = new Map();
      for (const f of s.faces) {
        t.faces++;
        if (!f.ids?.length) { t.noId++; continue; }
        if (f.none) t.onlyNoRule++;
        if (f.ids.length > 1) {
          t.merged++; merged.faceSteps++; merged.parts.add(file);
          const k = `${file} ${f.ids.join("+")}`; merged.sets.add(k);
          if (f.type !== "PLANE") { merged.curved.add(k); merged.curvedParts.add(file); }
          if (final) { merged.finalFaces++; merged.finalParts.add(file); }
        }
        for (const id of f.ids) { const k = `${f.body}\u0000${id}`; (groups.get(k) ?? groups.set(k, []).get(k)).push(f); }
      }
      for (const [k, faces] of groups) {
        if (faces.length < 2) continue;
        const surfs = new Set(faces.map((f) => f.surf));
        const kind = faces.some((f) => !f.surf) ? "surface not compared (free-form)" : surfs.size === 1 ? "pieces of one surface (split)" : "on different surfaces (clash)";
        add(dup.all, kind); if (final) add(dup.final, kind);
        if (kind.startsWith("on diff")) { add((dup.clashByType ??= {}), s.type); (dup.clashParts ??= new Set()).add(file); if (dupEx.filter((x) => x.startsWith(file)).length < 1 && dupEx.length < 10) dupEx.push(`${file} ${s.id} (${s.type}): id ${k.split("\u0000")[1]} on ${[...surfs].slice(0, 2).join(" / ")}`); }
      }
    }
    for (const sh of on.shells) {
      shells.steps++; shells.parts.add(file);
      if (sh.failed) shells.failed++;
      if (Number(sh.thickness) < 0) shells.outward++;
      const input = byId.get(sh.target)?.faces ?? [];
      const m = input.filter((f) => f.ids?.length > 1);
      if (m.length) shells.onMerged++;
      if (m.some((f) => f.type !== "PLANE")) shells.onCurvedMerged++;
      shells.list.push(`${file} ${sh.id}: merged in input ${m.length}, curved ${m.filter((f) => f.type !== "PLANE").length}${sh.failed ? ", step failed" : ""}`);
    }
    for (const kind of ["depth", "many"]) {
      const e = (edits[kind] ??= { parts: 0, partsChanged: 0, failed: [], newStepErrors: 0, partsNewErrors: [], steps: 0, stepsLost: 0, ids: {}, placeholders: {}, names: { compared: 0, sameId: 0, overlap: 0, differentId: 0, gone: 0, nameFaceTurned: 0, placeholderInvolved: 0 }, partsDifferentId: new Set(), partsMoved: new Set(), refs: {}, refsByField: {}, examples: { differentId: [], moved: [], ref: [] } });
      const after = row[kind];
      if (!after) continue;
      if (after.failed || !after.steps) { e.failed.push(`${file}: ${after.failed ?? after.skipped}`); continue; }
      e.parts++;
      if (JSON.stringify(on.steps) !== JSON.stringify(after.steps)) e.partsChanged++;
      const fresh_ = after.errors.filter((x) => !on.errors.some((y) => y.split(":")[0] === x.split(":")[0]));
      e.newStepErrors += fresh_.length; if (fresh_.length) e.partsNewErrors.push(`${file}: ${fresh_[0]}`);
      const later = new Map(after.steps.map((s) => [s.id, s]));
      const example = (list, text) => { if (list.filter((x) => x.startsWith(file)).length < 2 && list.length < 12) list.push(text); };
      for (const s of on.steps) {
        const n = later.get(s.id);
        if (!n) { e.stepsLost++; continue; }
        e.steps++;
        const holders = (st) => { const m = new Map(); for (const f of st.faces) for (const id of f.ids ?? []) (m.get(id) ?? m.set(id, []).get(id)).push(f); return m; };
        const a = holders(s), b = holders(n);
        for (const [id, was] of a) {
          const is = b.get(id), into = id.includes(":?") ? e.placeholders : e.ids;
          add(into, "compared");
          if (!is) add(into, "gone");
          else if (!matched(was, is)) { add(into, "moved"); if (into === e.ids) { e.partsMoved.add(file); example(e.examples.moved, `${file} ${s.id} (${s.type}): id ${id} was on ${[...new Set(was.map(looks))].join("; ")}, now ${[...new Set(is.map(looks))].join("; ")}`); } }
          else add(into, was.length === is.length ? "same" : "countChanged");
        }
        for (const id of b.keys()) if (!a.has(id)) add(id.includes(":?") ? e.placeholders : e.ids, "new");
        const byName = new Map(n.faces.filter((f) => f.name).map((f) => [f.name, f]));
        for (const f of s.faces) {
          if (!f.name || !f.ids) continue;
          const g = byName.get(f.name);
          e.names.compared++;
          if (!g) { e.names.gone++; continue; }
          if (!alike(f, g)) e.names.nameFaceTurned++;
          if (placeholder(f.ids) || placeholder(g.ids)) { e.names.placeholderInvolved++; continue; }
          if (f.ids.join() === g.ids.join()) e.names.sameId++;
          else if (f.ids.some((id) => g.ids.includes(id))) e.names.overlap++;
          else { e.names.differentId++; e.partsDifferentId.add(file); example(e.examples.differentId, `${file} ${s.id} (${s.type}): name ${f.name} was id ${f.ids.join("+")} (${looks(f)}), now id ${g.ids.join("+")} (${looks(g)})`); }
        }
      }
      const resolve = (st, name) => st.faces.find((f) => f.name === name) ?? st.faces.find((f) => f.also.includes(name));
      for (const ref of on.refs) {
        const count = (k) => { add(e.refs, k); add((e.refsByField[ref.field] ??= {}), k); };
        if (ref.name === null) { count("no name (position only)"); continue; }
        const s = byId.get(ref.on), n = later.get(ref.on);
        const was = s && resolve(s, ref.name);
        if (!was?.ids) { count("not found by name before the edit"); continue; }
        if (!n) { count("body step gone after the edit"); continue; }
        const is = resolve(n, ref.name);
        const holds = n.faces.filter((f) => f.ids?.some((id) => was.ids.includes(id)));
        const k = placeholder(was.ids) || (is && placeholder(is.ids)) ? "rests on a stand-in id (not comparable)" : !is ? (holds.length ? "name lost, id still found" : "name and id both gone")
          : was.ids.join() === is.ids.join() ? (holds.length > 1 ? "same id, but on several faces" : "same id, one face")
            : was.ids.some((id) => is.ids.includes(id)) ? "id set changed, overlaps" : "DIFFERENT id";
        count(k);
        if (!k.startsWith("same id, one")) example(e.examples.ref, `${file} ${ref.step} (${ref.type}) ${ref.field} "${ref.name}" on ${ref.on}: ${k}; id before ${was.ids.join("+")}${is ? `, after ${is.ids.join("+")}` : ""}${holds.length > 1 ? `, ${holds.length} faces hold it` : ""}`);
      }
    }
  }
  time.ratios.sort((a, b) => a - b);
  const set = (k, v) => (v instanceof Set ? v.size : v);
  final.worst = final.worst.sort((a, b) => b[0] - a[0]).slice(0, 8);
  console.log(JSON.stringify({ ...out, stats, final, byType, merged, duplicates: dup, dupEx, shells: { ...shells, parts: shells.parts.size }, fresh, names, time: { offS: Math.round(time.off / 100) / 10, onS: Math.round(time.on / 100) / 10, n: time.n, medianRatio: time.ratios[time.ratios.length >> 1], p90Ratio: time.ratios[Math.floor(time.ratios.length * 0.9)] }, edits }, set, 1));
}

if (process.argv[2] === "--child") {
  const row = await child(process.argv[3], process.argv[4], process.argv[5]).catch((e) => ({ file: process.argv[3], failed: String(e?.message ?? e) }));
  process.stdout.write(`\n@@${JSON.stringify(row)}\n`, () => process.exit(0));
} else if (process.argv[2] === "report") report(process.argv[3]);
else await run(process.argv[3], process.argv.slice(4));

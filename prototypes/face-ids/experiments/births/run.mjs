// Scratch. node run.mjs [case filter]  (use `timeout 500`)
const APP = "../../../../app/src/compiler/kernel/occt";
const { loadOC } = await import(APP + "/oc.mjs");
const oc = await loadOC();
const it = await import(APP + "/interpreter.mjs");
const { facesOf, edgesOf } = await import(APP + "/topo.mjs");
const namer = await import("./namer.mjs");
namer.watch(oc);
const { CASES } = await import("./cases.mjs");

/** ORACLE (geometry only, the namer never sees it): where a face is, from its surface normal. */
function compass(face) {
  const nv = face.normalAt(), l = Math.hypot(nv.x, nv.y, nv.z), n = [nv.x / l, nv.y / l, nv.z / l];
  const out = [];
  if (Math.abs(n[2]) > 0.99) return [n[2] > 0 ? "end" : "start"];
  if (n[2] > 0.45) out.push("end"); if (n[2] < -0.45) out.push("start");
  const h = Math.hypot(n[0], n[1]);
  if (n[0] / h > 0.38) out.push("E"); if (n[0] / h < -0.38) out.push("W");
  if (n[1] / h > 0.38) out.push("N"); if (n[1] / h < -0.38) out.push("S");
  return out;
}
/** what an id CLAIMS, read from the sketch element names in it */
const claim = (id) => [...new Set([...id.replace(/L\d*:hole\d+/g, "H").matchAll(/\b(S|E|N|W|start|end)\b/g)].map((m) => m[1]))].sort().join("");

function build(graph, hooks) {
  it.clearKernelCaches(); namer.reset();
  const sketches = new Map(graph.ops.filter((o) => o.type === "sketch").map((o) => [o.id, o]));
  let results, body = null;
  for (let k = 1; k <= graph.ops.length; k++) {
    const op = graph.ops[k - 1];
    const prev = op.target ? results.get(op.target)?.value?.shape : null;
    namer.N.ctx = { op, sketches, lofts: 0, prisms: 0, tools: 0, slabs: 0, body: prev?.wrapped, pickedKeys: null };
    if (op.type === "faceExtend" && prev) { const [n, d] = [op.ref.n, op.ref.d]; const f = facesOf(prev).find((g) => { const v = g.normalAt(), c = g.center; return Math.abs(v.x * n[0] + v.y * n[1] + v.z * n[2] - 1) < 1e-6 && Math.abs(c.x * n[0] + c.y * n[1] + c.z * n[2] - d) < 1e-6; }); namer.N.ctx.extendIds = f ? [...(namer.idsOf(f.wrapped) ?? [])] : null; }
    if (op.type === "edgeMod" && prev) namer.N.ctx.pickedKeys = hooks.pickedKeys(prev, op.ref);
    results = it.compile({ params: graph.params ?? {}, names: true, ops: graph.ops.slice(0, k) });
    const r = results.get(op.id);
    if (r.error) throw new Error(`${op.id}: ${r.error}`);
    if (r.skipped) throw new Error(`${op.id} skipped: ${r.skipped}`);
    if (r.value.note) body = r.value.note;
  }
  return { shape: results.get(graph.ops.at(-1).id).value.shape, note: body };
}
// (only to emulate the missing report "this tool is for that edge": regionRound builds one tool per picked edge in the body's edge order; here the picks' own points find those edges)
const hooks = {
  pickedKeys(shape, refs) {
    const same = (p, q) => Math.hypot(p.X() - q[0], p.Y() - q[1], p.Z() - q[2]) < 1e-6;
    const out = [];
    for (const e of edgesOf(shape)) {
      const c = new oc.BRepAdaptor_Curve(e.wrapped), a = c.Value(c.FirstParameter()), b = c.Value(c.LastParameter());
      if (!refs.some((r) => (same(a, r.a) && same(b, r.b)) || (same(a, r.b) && same(b, r.a)))) continue;
      const fs = facesOf(shape).filter((g) => namer.subs(g.wrapped, "EDGE").some((x) => x.IsSame(e.wrapped)));
      out.push([...new Set(fs.map((g) => [...(namer.idsOf(g.wrapped) ?? ["?"])].sort().join("+")))].sort().join("|"));
    }
    return out;
  },
};

const filter = process.argv[2];
const total = { cases: 0, pass: 0, faces: 0, noId: 0, shared: 0, wrong: 0, gone: 0, added: 0, claimWrong: 0, failedBuild: 0, blind: 0, noClaimCheck: 0 };
for (const c of CASES) {
  if (filter && !c.name.startsWith(filter)) continue;
  total.cases++;
  const problems = [], stats = { faces: 0, noId: 0, shared: 0, wrong: 0, gone: 0, added: 0, claimWrong: 0, failedBuild: 0, blind: 0, noClaimCheck: 0 };
  let base = null, log = null, notes = new Set();
  for (const [v, params] of c.variants.entries()) {
    let built;
    try { built = build(c.graph(params), hooks); }
    catch (e) { stats.failedBuild++; problems.push(`v${v} build: ${String(e.message ?? e).slice(0, 160)}`); continue; }
    if (built.note) notes.add(built.note.slice(0, 80));
    log = { ...namer.N.log };
    const rows = facesOf(built.shape).map((f) => ({ ids: [...(namer.idsOf(f.wrapped) ?? [])].sort().join("+"), where: [...compass(f)].sort().join("") + (c.zone?.(f, params) ?? ""), type: f.geomType }));
    stats.faces += rows.length;
    const byId = new Map(), byWhere = new Map();
    for (const r of rows) {
      if (!r.ids) { stats.noId++; problems.push(`v${v} NO ID: ${r.type} at ${r.where}`); continue; }
      (byId.get(r.ids) ?? byId.set(r.ids, []).get(r.ids)).push(r.where);
      (byWhere.get(r.where) ?? byWhere.set(r.where, []).get(r.where)).push(r.ids);
    }
    for (const [id, ws] of byId) if (ws.length > 1 && !(c.halves && ws.length === 2)) { stats.shared += ws.length; problems.push(`v${v} SHARED ${id} on ${ws.join(",")}`); }
    if (c.claims !== false) for (const r of rows) if (r.ids && !r.ids.includes("+")) {
      const cl = claim(r.ids), want = [...compass({ normalAt: () => ({ x: 0, y: 0, z: 1 }) }).slice(0, 0)];
      const got = (r.where.match(/start|end|[SENW]/g) ?? []).sort().join("");
      if (cl !== got) { stats.claimWrong++; problems.push(`v${v} CLAIM ${r.ids} is at ${r.where}`); }
    }
    // how coarse the oracle is: faces that share a place label cannot be told apart by it
    const places = new Map(); for (const r of rows) places.set(r.where, (places.get(r.where) ?? 0) + 1);
    stats.blind += [...places.values()].filter((x) => x > 1).reduce((a, x) => a + x, 0);
    if (c.claims === false) stats.noClaimCheck += rows.length;
    const now = new Map(rows.filter((r) => r.ids).map((r) => [r.ids, r.where]));
    if (!base) base = now;
    else {
      for (const [id, w] of now) if (!base.has(id)) { stats.added++; problems.push(`v${v} NEW id ${id} at ${w}`); } else if (base.get(id) !== w) { stats.wrong++; problems.push(`v${v} MOVED ${id}: ${base.get(id)} -> ${w}`); }
      for (const [id, w] of base) if (!now.has(id) && !c.expectGone?.includes(id)) { stats.gone++; problems.push(`v${v} GONE ${id} (was ${w})`); }
    }
  }
  const ok = !problems.length;
  total.pass += ok;
  for (const k of Object.keys(stats)) total[k] += stats[k];
  console.log(`\n== ${c.name}: ${ok ? "pass" : "FAIL"}  variants ${c.variants.length} faces ${stats.faces} ${Object.entries(stats).filter(([k, v]) => v && k !== "faces").map(([k, v]) => `${k}=${v}`).join(" ")}`);
  console.log(`   paths ${JSON.stringify(log)}${notes.size ? "  note: " + [...notes].join(" / ") : ""}`);
  for (const p of problems.slice(0, 8)) console.log("   " + p);
  if (problems.length > 8) console.log(`   ... ${problems.length - 8} more`);
  if (c.show && base) console.log("   ids: " + [...base].map(([i, w]) => `${w}=${i}`).join("  "));
}
console.log("\nTOTAL " + JSON.stringify(total));
process.exit(0);

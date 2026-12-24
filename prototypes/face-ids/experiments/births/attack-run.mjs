// Attack on experiment 2. Same namer (unchanged), same build loop as run.mjs, harder cases. `timeout 500 node attack-run.mjs [filter]`
// Oracle: face normal (compass) plus the face centre; the namer sees neither.
const APP = "../../../../app/src/compiler/kernel/occt";
const { loadOC } = await import(APP + "/oc.mjs");
const oc = await loadOC();
const it = await import(APP + "/interpreter.mjs");
const { facesOf, edgesOf } = await import(APP + "/topo.mjs");
const namer = await import("./namer.mjs");
namer.watch(oc);

const frame = (z) => ({ origin: [0, 0, z], xDir: [1, 0, 0], normal: [0, 0, 1] });
const poly = (id, points, sides, z = 0, extra = {}) => ({ id, type: "sketch", shape: "polygon", points, sides, plane: "XY", origin: 0, frame: frame(z), ...extra });
// rectangle with side names; cw: the same drawn clockwise (names stay with their sides)
const rect = (id, w, d, z = 0, cx = 0, cy = 0, cw = false) => {
  const p = [[cx - w / 2, cy - d / 2], [cx + w / 2, cy - d / 2], [cx + w / 2, cy + d / 2], [cx - w / 2, cy + d / 2]];
  if (!cw) return poly(id, p, ["S", "E", "N", "W"].map((s) => `${id}.${s}`), z);
  return poly(id, [p[0], p[3], p[2], p[1]], ["W", "N", "E", "S"].map((s) => `${id}.${s}`), z);
};
const loft = (s) => ({ id: "L", type: "loft", sections: s.map((q) => ({ profile: q, holes: [] })), smooth: false, mode: "add" });
const box = (w, d, h) => [rect("k", w, d), { id: "B", type: "extrude", profile: "k", distance: h, mode: "add" }];
const e3 = (a, b) => ({ a, b, mid: a.map((v, i) => (v + b[i]) / 2) });
const mod = (id, target, ref, value) => ({ id, type: "edgeMod", target, ref, mode: "fillet", value });
const push = (id, target, n, point, distance, type = "faceExtrude") => ({ id, type, target, ref: { n, d: n[0] * point[0] + n[1] * point[1] + n[2] * point[2], point }, distance });

function nrm(f) { const v = f.normalAt(), l = Math.hypot(v.x, v.y, v.z); return [v.x / l, v.y / l, v.z / l]; }
function compass(f) {
  const n = nrm(f), out = [];
  if (Math.abs(n[2]) > 0.99) return n[2] > 0 ? "end" : "start";
  if (n[2] > 0.45) out.push("end"); if (n[2] < -0.45) out.push("start");
  const h = Math.hypot(n[0], n[1]);
  if (n[0] / h > 0.38) out.push("E"); if (n[0] / h < -0.38) out.push("W");
  if (n[1] / h > 0.38) out.push("N"); if (n[1] / h < -0.38) out.push("S");
  return out.sort().join("");
}
const claim = (id) => [...new Set([...id.matchAll(/\b(S|E|N|W|start|end)\b/g)].map((m) => m[1]))].sort().join("");

// the same emulation of the missing app report as run.mjs's hooks.pickedKeys
function pickedKeys(shape, refs) {
  const same = (p, q) => Math.hypot(p.X() - q[0], p.Y() - q[1], p.Z() - q[2]) < 1e-6;
  const out = [];
  for (const e of edgesOf(shape)) {
    const c = new oc.BRepAdaptor_Curve(e.wrapped), a = c.Value(c.FirstParameter()), b = c.Value(c.LastParameter());
    if (!refs.some((r) => (same(a, r.a) && same(b, r.b)) || (same(a, r.b) && same(b, r.a)))) continue;
    const fs = facesOf(shape).filter((g) => namer.subs(g.wrapped, "EDGE").some((x) => x.IsSame(e.wrapped)));
    out.push([...new Set(fs.map((g) => [...(namer.idsOf(g.wrapped) ?? ["?"])].sort().join("+")))].sort().join("|"));
  }
  return out;
}

function build(graph, { warm = false } = {}) {
  if (!warm) { it.clearKernelCaches(); namer.reset(); }
  namer.N.log = {};
  const sketches = new Map(graph.ops.filter((o) => o.type === "sketch").map((o) => [o.id, o]));
  let results, body = null;
  for (let k = 1; k <= graph.ops.length; k++) {
    const op = graph.ops[k - 1];
    const prev = op.target ? results.get(op.target)?.value?.shape : null;
    namer.N.ctx = { op, sketches, lofts: 0, prisms: 0, tools: 0, slabs: 0, body: prev?.wrapped, pickedKeys: null };
    if (op.type === "faceExtend" && prev) { const [n, d] = [op.ref.n, op.ref.d]; const f = facesOf(prev).find((g) => { const v = g.normalAt(), c = g.center; return Math.abs(v.x * n[0] + v.y * n[1] + v.z * n[2] - 1) < 1e-6 && Math.abs(c.x * n[0] + c.y * n[1] + c.z * n[2] - d) < 1e-6; }); namer.N.ctx.extendIds = f ? [...(namer.idsOf(f.wrapped) ?? [])] : null; }
    if (op.type === "edgeMod" && prev) namer.N.ctx.pickedKeys = pickedKeys(prev, [].concat(op.ref));
    results = it.compile({ params: {}, names: true, ops: graph.ops.slice(0, k) });
    const r = results.get(op.id);
    if (r.error) throw new Error(`${op.id}: ${r.error}`);
    if (r.skipped) throw new Error(`${op.id} skipped: ${r.skipped}`);
    if (r.value.note) body = r.value.note;
  }
  const shape = results.get(graph.ops.at(-1).id).value.shape;
  const rows = facesOf(shape).map((f) => { const c = f.center; return { ids: [...(namer.idsOf(f.wrapped) ?? [])].sort().join("+"), where: compass(f), at: [c.x, c.y, c.z].map((v) => +v.toFixed(1)).join(","), type: f.geomType }; });
  return { rows, log: { ...namer.N.log }, note: body };
}

function report(name, built, { claims = false, list = false } = {}) {
  const { rows } = built;
  const byId = new Map(); let noId = 0, shared = 0, wrong = 0;
  for (const r of rows) { if (!r.ids) noId++; else (byId.get(r.ids) ?? byId.set(r.ids, []).get(r.ids)).push(r); }
  const lines = [];
  for (const [id, rs] of byId) if (rs.length > 1) { shared += rs.length; lines.push(`   SHARED ${id} on ${rs.map((r) => r.where + "@" + r.at).join(" ; ")}`); }
  if (claims) for (const r of rows) if (r.ids && !r.ids.includes("+") && claim(r.ids) !== r.where) { wrong++; lines.push(`   CLAIM ${r.ids} is at ${r.where} (${r.at})`); }
  console.log(`\n== ${name}: faces ${rows.length} noId=${noId} shared=${shared} claimWrong=${wrong}  paths ${JSON.stringify(built.log)}${built.note ? " note: " + built.note.slice(0, 90) : ""}`);
  for (const r of rows.filter((r) => !r.ids)) lines.push(`   NO ID ${r.type} ${r.where} @${r.at}`);
  for (const l of lines.slice(0, 10)) console.log(l);
  if (list) for (const r of rows) console.log(`     ${r.where.padEnd(8)} @${r.at.padEnd(14)} ${r.ids}`);
}
// compare ids across an edit; a face is followed by its place (normal + which side of the middle), only for ids
function diff(a, b) {
  const A = new Set(a.rows.map((r) => r.ids)), B = new Set(b.rows.map((r) => r.ids));
  console.log(`   gone: ${[...A].filter((x) => !B.has(x)).join(" | ") || "-"}\n   new:  ${[...B].filter((x) => !A.has(x)).join(" | ") || "-"}`);
}
const only = process.argv[2];
const T = (name, fn) => { if (only && !name.startsWith(only)) return; try { fn(name); } catch (e) { console.log(`\n== ${name}: BUILD FAILED ${String(e.message ?? e).slice(0, 200)}`); } };

// ---- push/pull: a face with two edges against the same neighbour (a notched face)
const slot = (w, d, h, q, y) => [...box(w, d, h), rect("s", q, q, h, 0, y), { id: "S", type: "extrude", profile: "s", distance: -h / 2, mode: "cut", target: "B" }];
T("A1 pull a notched top", (n) => report(n, build({ ops: [...slot(30, 20, 10, 8, -10), push("P", "S", [0, 0, 1], [-10, 0, 10], 5)] }), { list: true }));
T("A2 pull the front face with a notch in it", (n) => report(n, build({ ops: [...slot(30, 20, 10, 8, -10), push("P", "S", [0, -1, 0], [-10, -10, 5], 4)] }), { list: true }));
// ---- round: an upstream SIZE edit creates a twin edge (admitted in the README, not run)
T("A3 fillet one top edge, then a pocket grows until it notches that edge", (n) => {
  const g = (q) => ({ ops: [...slot(30, 20, 10, q, -4), mod("F", "S", [e3([-15, -10, 10], q >= 12 ? [-q / 2, -10, 10] : [15, -10, 10])], 1.5)] });
  const a = build(g(8)), b = build(g(14));
  report(n + " (pocket inside)", a); report(n + " (pocket reaches the edge)", b); diff(a, b);
});
// ---- loft: winding
for (const [name, ca, cb] of [["both clockwise", true, true], ["first clockwise", true, false], ["second clockwise", false, true]])
  T(`A4 loft, ${name}`, (n) => report(n, build({ ops: [rect("a", 20, 16, 0, 0, 0, ca), rect("b", 14, 10, 30, 0, 0, cb), loft(["a", "b"])] }), { claims: true }));
T("A5 extrude of a clockwise rectangle, one top edge filleted", (n) => report(n, build({ ops: [rect("k", 30, 20, 0, 0, 0, true), { id: "B", type: "extrude", profile: "k", distance: 10, mode: "add" }, mod("F", "B", [e3([15, -10, 10], [15, 10, 10])], 2)] }), { claims: true }));
// ---- extrude siblings made in one step (`also`), then fillet
T("A6 extrude with a sibling figure (op.also)", (n) => report(n, build({ ops: [rect("k", 10, 10), rect("m", 10, 10, 0, 30), { id: "B", type: "extrude", profile: "k", holes: [], also: [{ profile: "m", holes: [] }], distance: 10, mode: "add" }] }), { list: true }));
// ---- faceExtend with tangent round walls (the app's stretch path), e.g. a box with filleted uprights, side pulled
const up = (w, d, h) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => e3([(x * w) / 2, (y * d) / 2, 0], [(x * w) / 2, (y * d) / 2, h]));
T("A7 faceExtend pulls a side of a box with round uprights", (n) => report(n, build({ ops: [...box(30, 20, 10), mod("F", "B", up(30, 20, 10), 3), push("P", "F", [1, 0, 0], [15, 0, 5], 6, "faceExtend")] }), { list: true }));
T("A8 faceExtrude pulls a side of the same box", (n) => report(n, build({ ops: [...box(30, 20, 10), mod("F", "B", up(30, 20, 10), 3), push("P", "F", [1, 0, 0], [15, 0, 5], 6)] }), { list: true }));
// ---- radius edits that make faces meet
T("A9 fillet top four, radius to half the depth", (n) => { const g = (r) => ({ ops: [...box(30, 20, 14), mod("F", "B", [e3([-15, -10, 14], [15, -10, 14]), e3([15, -10, 14], [15, 10, 14]), e3([15, 10, 14], [-15, 10, 14]), e3([-15, 10, 14], [-15, -10, 14])], r)] }); const a = build(g(2)), b = build(g(10)); report(n, b, { claims: true }); diff(a, b); });
// ---- the app's edit flow: caches warm, a step before the extrude changes, the extrude's prism is reused
T("W1 warm rebuild: an unrelated body is added before the extrude", (n) => {
  const g = (extra) => ({ ops: [...(extra ? [rect("z", 4, 4, 0, 100), { id: "Z", type: "extrude", profile: "z", distance: extra, mode: "add" }] : [rect("z", 4, 4, 0, 100), { id: "Z", type: "extrude", profile: "z", distance: 2, mode: "add" }]), rect("k", 30, 20), { id: "B", type: "extrude", profile: "k", distance: 10, mode: "add", target: "Z" }, mod("F", "B", [e3([15, -10, 10], [15, 10, 10])], 2)] });
  build(g(2)); report(n, build(g(3), { warm: true }));
});
T("W2 warm rebuild: only the sketch side that is not used by the key changes (same graph twice)", (n) => {
  const g = (r) => ({ ops: [...box(30, 20, 10), mod("F", "B", [e3([15, -10, 10], [15, 10, 10])], r)] });
  build(g(2)); report(n, build(g(3), { warm: true }));
});

// ---- warm rebuild of each kind, with the app's own reuse counters
const warm = (name, g1, g2) => T(name, (n) => {
  const a = build(g1), s0 = { ...it.kernelStats }; const b = build(g2, { warm: true });
  const d = Object.fromEntries(Object.entries(it.kernelStats).map(([k, v]) => [k, v - (s0[k] ?? 0)]).filter(([, v]) => v));
  console.log(`\n(${n}: reuse on the rebuild ${JSON.stringify(d)})`);
  report(n, b); diff(a, b);
});
const zbox = (h) => [rect("z", 40, 30, -h), { id: "Z", type: "extrude", profile: "z", distance: h, mode: "add" }];
const onZ = (h, tail) => ({ ops: [...zbox(h), ...tail] });
const exB = [rect("k", 20, 16), { id: "B", type: "extrude", profile: "k", distance: 10, mode: "add", target: "Z" }, mod("F", "B", [e3([10, -8, 10], [10, 8, 10])], 2)];
warm("W3 extrude on a base, the base depth changes", onZ(3, exB), onZ(5, exB));
const lfB = [rect("a", 20, 16), rect("b", 14, 10, 30), { ...loft(["a", "b"]), target: "Z" }];
warm("W4 loft on a base, the base depth changes", onZ(3, lfB), onZ(5, lfB));
// ---- push: two edges of the pushed face against the same SLANTED neighbour (walls cannot merge into it)
const nl = [rect("a", 40, 30), rect("b", 30, 20, 20), loft(["a", "b"]), rect("s", 8, 8, 20, 0, -10), { id: "S", type: "extrude", profile: "s", distance: -6, mode: "cut", target: "L" }];
T("A10 pull the notched top of a loft", (n) => report(n, build({ ops: [...nl, push("P", "S", [0, 0, 1], [-10, 0, 20], 5)] }), { list: true }));
T("A11 pull the notched top of a box whose front edges were filleted", (n) => report(n, build({ ops: [...slot(30, 20, 10, 8, -10), mod("F", "S", [e3([-15, -10, 10], [-4, -10, 10]), e3([4, -10, 10], [15, -10, 10])], 1.5), push("P", "F", [0, 0, 1], [-10, 0, 10], 5)] }), { list: true }));
// ---- region rounds, name against place (run.mjs ran these with claims off)
const TOPW = (w, d, h) => ({ E: e3([w / 2, -d / 2, h], [w / 2, d / 2, h]), W: e3([-w / 2, d / 2, h], [-w / 2, -d / 2, h]), S: e3([-w / 2, -d / 2, h], [w / 2, -d / 2, h]), N: e3([w / 2, d / 2, h], [-w / 2, d / 2, h]) });
T("A12 region fillet, four top edges, radius past the face", (n) => { const t = TOPW(30, 20, 4); report(n, build({ ops: [...box(30, 20, 4), mod("F", "B", [t.S, t.E, t.N, t.W], 6)] }), { claims: true, list: true }); });
T("A13 fillet top four: radius sweep on a 30x20x14 box", (n) => { const t = TOPW(30, 20, 14); for (const r of [2, 8, 9.9, 10, 10.5, 12]) report(`${n} r=${r}`, build({ ops: [...box(30, 20, 14), mod("F", "B", [t.S, t.E, t.N, t.W], r)] })); });
T("A14 fillet one top edge: radius sweep around the side height 10", (n) => { const t = TOPW(30, 20, 10); for (const r of [9.9, 10, 10.5]) report(`${n} r=${r}`, build({ ops: [...box(30, 20, 10), mod("F", "B", [t.E], r)] })); });
process.exit(0);

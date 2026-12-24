// Fixed cases. node cases.mjs [union|flag|shadow|nomerge]
import * as E from "./engine.mjs";
import { judge } from "./oracle.mjs";
E.options.rule = process.argv[2] ?? "shadow";
E.options.oriented = true;
E.options.vote = process.argv[3] !== "novote";

const rect = (p, x0, y0, x1, y1) => [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]].map(([a, b, c, d], i) => ({ id: p + i, a: [a, b], b: [c, d] }));
const box = (id, x0, y0, x1, y1, z, h, mode, body = "s1") => ({ id, op: "extrude", sketch: rect(id + "l", x0, y0, x1, y1), at: z, h, ...(mode ? { mode, body } : {}) });
const top = (x, y, z = 10) => [2, 1, z, x, y].join();
const front = (x, z, y = 0) => [1, -1, y, x, z].join();
const join = { id: "j", op: "combine", kind: "fuse", body: "s1", tools: ["s2"] };
// A = x 0..20, B = x 20..40, merged by "j"
const A = box("s1", 0, 0, 20, 10, 0, 10), Bn = box("s2", 20, 0, 40, 10, 0, 10, "new");
const AB = [A, Bn, join];
const cut = (id, x0, y0, x1, y1, z = -1, h = 13) => box(id, x0, y0, x1, y1, z, h, "cut");
const cutB = cut("s3", 20, -1, 41, 11), cutA = cut("s3", -1, -1, 20, 11);

export const cases = [];
const add = (name, c) => cases.push({ name, ...c });

add("1 before-merge pick B, B cut away", { doc: [...AB, cutB], k: 2, at: top(30, 5) });
add("2 before-merge pick A, B cut away", { doc: [...AB, cutB], k: 2, at: top(5, 5) });
add("3 before-merge pick B, A cut away", { doc: [...AB, cutA], k: 2, at: top(30, 5) });
add("4 after-merge pick, B cut away", { doc: [...AB, cutB], k: 3, at: top(30, 5) });
add("5 pick B, merged face partly cut (both remain)", { doc: [...AB, cut("s3", 15, 3, 25, 7, 8, 3)], k: 2, at: top(30, 5) });
add("6 pick B, half of B cut", { doc: [...AB, cut("s3", 30, -1, 41, 11)], k: 2, at: top(35, 5) });
add("7 pick B, slot through B splits face", { doc: [...AB, cut("s3", 28, -1, 32, 11, 8, 3)], k: 2, at: top(35, 5) });
add("8 pick B, slot along the seam unmerges A|B", { doc: [...AB, cut("s3", 18, -1, 20, 11, 8, 3)], k: 2, at: top(30, 5) });
add("9 pick A, slot along the seam unmerges A|B", { doc: [...AB, cut("s3", 18, -1, 20, 11, 8, 3)], k: 2, at: top(5, 5) });
add("10 pick B, two cuts remove B in halves", { doc: [...AB, cut("s3", 30, -1, 41, 11), cut("s4", 20, -1, 30, 11)], k: 2, at: top(35, 5) });
add("11 pick B, B cut away then refilled", { doc: [...AB, cutB, box("s4", 20, 0, 40, 10, 0, 10, "fuse")], k: 2, at: top(30, 5) });
// flush boss by upstream depth edit (the pick is made while the boss stands proud)
const plate = box("s1", 0, 0, 40, 20, 0, 5);
const toFlush = (cs) => cs.map((c) => { const a = c.split(","); a[2] = "5"; return a.join(); });

// a boss of height 0 is not buildable: the boss is a level pad instead (s2 fused at z 0..5, edited to stand 3 above)
const pad = (h) => box("s2", 40, 5, 50, 15, 0, h, "fuse");
const padCase = (name, extra) => add(name, { pickDoc: [plate, pad(8)], doc: [plate, pad(5), ...extra], at: top(45, 10, 8), map: toFlush, from: 2 });
padCase("12 boss made level with plate: still there", []);
padCase("13 boss made level, then cut away entirely", [cut("s3", 40, 4, 51, 16)]);
padCase("14 boss made level, then pocket over part of it", [cut("s3", 45, 4, 51, 16, 2, 6)]);
padCase("15 boss made level, plate cut away", [cut("s3", -1, -1, 40, 21)]);
add("16 level then not level (merged then unmerged)", { pickDoc: [plate, pad(5)], doc: [plate, pad(8)], at: top(45, 10, 5), map: (cs) => cs.map((c) => { const a = c.split(","); if (+a[3] >= 40) a[2] = "8"; return a.join(); }), from: 2 });
// linear copy union
const half = box("s1", 0, 0, 20, 20, 0, 10), lin = { id: "s2", op: "linear", source: "s1", n: 2, d: [20, 0, 0], body: "s1" };
add("17 linear copy: pick original, original half cut away", { doc: [half, lin, cut("s3", -1, -1, 20, 21)], k: 1, at: top(10, 10) });
add("18 linear copy: pick original, copy half cut away", { doc: [half, lin, cut("s3", 20, -1, 41, 21)], k: 1, at: top(10, 10) });
add("19 linear copy: pick merged, original half cut away", { doc: [half, lin, cut("s3", -1, -1, 20, 21)], k: 2, at: top(30, 10) });
// side walls (flush boss on a side)
add("20 front wall of B, B cut away", { doc: [...AB, cutB], k: 2, at: front(30, 5) });
add("21 front wall of B, partly cut", { doc: [...AB, cut("s3", 30, -1, 41, 11)], k: 2, at: front(35, 5) });
// overlap: both sources cover x 20..30
const ov = [A, box("s2", 10, 0, 30, 10, 0, 10, "new"), join];
add("22 overlap: pick B, B-only part cut (shared part stays)", { doc: [...ov, cut("s3", 20, -1, 31, 11)], k: 2, at: top(25, 5) });
add("23 overlap: pick B, all of B cut", { doc: [...ov, cut("s3", 10, -1, 31, 11)], k: 2, at: top(25, 5) });
add("24 overlap: pick A, A cut, B-only stays", { doc: [...ov, cut("s3", -1, -1, 20, 11)], k: 2, at: top(5, 5) });
// three sources
const three = [A, Bn, join, box("s4", 40, 0, 60, 10, 0, 10, "fuse")];
add("25 three-way: pick middle, middle cut out", { doc: [...three, cut("s5", 20, -1, 40, 11)], k: 2, at: top(30, 5) });
add("26 three-way: pick middle, ends cut", { doc: [...three, cut("s5", -1, -1, 20, 11), cut("s6", 40, -1, 61, 11)], k: 2, at: top(30, 5) });
// moves after the merge
const tr = { id: "t", op: "translate", body: "s1", d: [3, 4, 5] };
add("27 merge, translate, B cut away", { doc: [...AB, tr, cut("s3", 23, 0, 44, 20, 0, 25)], k: 2, at: top(30, 5) });
add("28 merge, translate, A cut away", { doc: [...AB, tr, cut("s3", 0, 0, 23, 20, 0, 25)], k: 2, at: top(30, 5) });
const mir = { id: "m", op: "mirror", body: "s1", n: [1, 0, 0], at: [20, 0, 0] };
add("29 merge, mirror in place, B side cut away", { doc: [...AB, mir, cut("s3", -1, -1, 20, 11)], k: 2, at: top(30, 5) });
// push/pull of the merged face, then cut
const pp = { id: "p", op: "pushpull", ref: null, vec: [0, 0, 4], mode: "fuse", o: { add: true, b: [0, 0, 10, 40, 10, 14] }, moveCells: (c) => { const a = c.split(","); if (a[0] === "2" && a[1] === "1" && a[2] === "10") a[2] = "14"; return a.join(); } };
const ppRef = () => { const was = E.options.rule; const m = E.build(AB); const g = E.allGroups(m).find((x) => x.g.ids.has("s1/end")); return E.pickFace(m, g.bid, g.g.faces[0]); };
add("30 merge, pull merged top, B cut away", { make: () => [...AB, { ...pp, ref: ppRef() }, cut("s3", 20, -1, 41, 11, -1, 20)], k: 2, at: top(30, 5) });
add("31 merge, pull merged top, A cut away", { make: () => [...AB, { ...pp, ref: ppRef() }, cut("s3", -1, -1, 20, 11, -1, 20)], k: 2, at: top(30, 5) });
// hollow after the merge (open top), then cut B
const hol = { id: "h", op: "shell", t: 2, open: null, o: { add: false, b: [2, 2, 2, 38, 8, 10] } };
const holRef = () => { const m = E.build(AB); const g = E.allGroups(m).find((x) => x.g.ids.has("s1/end")); return E.pickFace(m, g.bid, g.g.faces[0]); };
const holed = (extra) => () => [...AB, { ...hol, open: [holRef()] }, ...extra];
add("32 hollow: outer wall of B, B cut away", { make: holed([cut("s3", 20, -1, 41, 11)]), k: 2, at: front(30, 5) });
add("33 hollow: INNER wall picked after hollow, B end cut away", { make: holed([cut("s3", 20, -1, 41, 11)]), k: 4, at: [1, 1, 2, 30, 5].join() });
add("34 hollow: rim picked after hollow, B end cut away", { make: holed([cut("s3", 20, -1, 41, 11)]), k: 4, at: top(30, 1) });
add("35 hollow: rim picked before a flush block is added", { pickDoc: null, make: () => [...AB, { ...hol, open: [holRef()] }], makePick: () => [A, { ...hol, o: { add: false, b: [2, 2, 2, 18, 8, 10] }, open: [(() => { const m = E.build([A]); const g = E.allGroups(m).find((x) => x.g.ids.has("s1/end")); return E.pickFace(m, g.bid, g.g.faces[0]); })()] }], at: top(10, 1), map: (c) => c, from: 4 });
// fillet elsewhere after the merge
const fil = () => { const m = E.build(AB); const le = E.allGroups(m); const body = m.bodies.s1; const e = E.logicalEdges(body).find((x) => { const n = x.ids.map((s) => [...s].join("+")).join("|"); return n.includes("s1/start") && n.includes("s1/side(s1l3)"); }); return { id: "f", op: "fillet", body: "s1", r: 2, edges: [{ key: "r0", ref: E.pickEdge(m, "s1", e) }] }; };
add("36 merge, fillet elsewhere, B cut away", { make: () => [...AB, fil(), cutB], k: 2, at: top(30, 5) });
// curved: two stacked cylinders of one radius (points judged by height)
const cyl = (id, z, h, mode) => ({ id, op: "extrude", sketch: [{ id: id + "c", c: [0, 0], r: 5 }], at: z, h, mode, body: "s1" });
const stack = [cyl("s1", 0, 10, "new"), cyl("s2", 10, 10, "new"), join];
const ring = (z) => [30, 140, 220, 310].map((d) => [5 * Math.cos((d * Math.PI) / 180), 5 * Math.sin((d * Math.PI) / 180), z]);
const zcut = (id, z, h) => box(id, -9, -9, 9, 9, z, h, "cut");
add("37 cylinders: pick upper wall, upper cut away", { doc: [...stack, zcut("s3", 10, 12)], k: 2, points: ring(15), alive: () => false });
add("38 cylinders: pick upper wall, lower cut away", { doc: [...stack, zcut("s3", -1, 11)], k: 2, points: ring(15), alive: () => true });

export function run(list = cases) {
  const tally = {}, rows = [];
  for (const c of list) {
    let r;
    try { r = judge(c.make ? { ...c, doc: c.make(), ...(c.makePick ? { pickDoc: c.makePick() } : {}) } : c); }
    catch (e) { r = { v: "BUILD-ERR", why: E.say(e) }; }
    tally[r.v] = (tally[r.v] ?? 0) + 1; rows.push([c.name, r.v, r.why]);
  }
  return { tally, rows };
}
if (process.argv[1].endsWith("cases.mjs")) {
  const { tally, rows } = run();
  for (const [n, v, w] of rows) console.log(`${v.padEnd(20)} ${n}   ${v.startsWith("ok") ? "" : w}`);
  console.log("rule", E.options.rule, E.options.vote ? "" : "novote", JSON.stringify(tally));
}

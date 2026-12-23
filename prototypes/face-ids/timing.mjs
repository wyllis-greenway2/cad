// What the naming costs, beside the kernel's own work.
import * as H from "./harness.mjs";
import * as E from "./engine.mjs";
E.options.oriented = true;
const { stats } = E;
const zero = () => { stats.kernel = stats.carry = stats.adjacency = stats.resolve = 0; stats.by = {}; };
const t = (f) => { const a = performance.now(); const r = f(); return [performance.now() - a, r]; };
const med = (a) => a.sort((x, y) => x - y)[a.length >> 1];

function holes(n) {
  const side = Math.ceil(Math.sqrt(n));
  return [H.box("s1", 0, 0, side * 6, side * 6, 0, 4), H.cyl("s2", [3, 3], 2, -1, 6), { id: "s3", op: "linear", source: "s2", body: "s1", n: side, n2: Math.ceil(n / side), d: [6, 0, 0], d2: [0, 6, 0], mode: "cut" }, H.cyl("s4", [3, 3], 2, -1, 6, "cut")];
}
function chain(n) { // n separate cut steps one after another
  const d = [H.box("s1", 0, 0, n * 6 + 6, 20, 0, 6)];
  for (let k = 0; k < n; k++) d.push(H.box("c" + k, 3 + 6 * k, 5, 6 + 6 * k, 15, 3, 6, "cut"));
  return d;
}
console.log("model            faces edges | build: kernel  carry(ids) | once per body asked: faces+adjacency  logical edges | one face ref  one edge ref");
for (const [name, doc] of [["25 holes", holes(25)], ["100 holes", holes(100)], ["400 holes", holes(400)], ["30 cut steps", chain(30)], ["100 cut steps", chain(100)]]) {
  const runs = [];
  for (let k = 0; k < (name.startsWith("400") || name.startsWith("100 cut") ? 3 : 5); k++) {
    zero();
    const m = E.build(doc);
    if (Object.keys(m.errors).length) throw new Error(JSON.stringify(m.errors));
    const kernel = stats.kernel, carry = stats.carry;
    const body = m.bodies.s1;
    const [adj] = t(() => E.topo(body));
    const [le, les] = t(() => E.logicalEdges(body));
    const g = E.topo(body).groups;
    const [pf, fref] = t(() => E.pickFace(m, "s1", g[g.length >> 1].faces[0]));
    const [rf] = t(() => E.resolveFace(m, fref));
    const eref = E.pickEdge(m, "s1", les[les.length >> 1]);
    const [re] = t(() => E.resolveEdge(m, eref));
    runs.push({ faces: body.faces.length, edges: les.length, kernel, carry, adj, le, rf, re });
  }
  const c = (k) => med(runs.map((r) => r[k]));
  console.log(`${name.padEnd(16)} ${String(c("faces")).padStart(5)} ${String(c("edges")).padStart(5)} | ${c("kernel").toFixed(0).padStart(9)} ms ${c("carry").toFixed(1).padStart(8)} ms | ${c("adj").toFixed(1).padStart(24)} ms ${c("le").toFixed(1).padStart(9)} ms | ${c("rf").toFixed(2).padStart(9)} ms ${c("re").toFixed(2).padStart(9)} ms`);
}
// per kind of operation, over a mixed model built many times
const block = H.box("s1", 0, 0, 40, 30, 0, 12);
const m0 = E.build([block]);
const e = (x, y) => H.clickEdge(m0, (i) => H.near(i.c, [x, y, 6]));
const top = H.click(m0, (i) => i.c[2] === 12);
const mixed = [block, { id: "f", op: "fillet", body: "s1", r: 3, edges: [{ key: "r0", ref: e(0, 0) }, { key: "r1", ref: e(40, 30) }] }, H.cyl("h", [20, 15], 4, -1, 14, "cut"), H.box("b", 5, 5, 12, 12, 12, 4, "fuse"), { id: "sh", op: "shell", body: "s1", t: 1, open: [] },
  { id: "rt", op: "rotate", body: "s1", angle: 30 }, { id: "u", op: "unify", body: "s1" }];
mixed[4] = { id: "sh", op: "shell", body: "s1", t: 0.8, open: [H.click(E.build(mixed.slice(0, 4)), (i) => i.c[2] === 0)] };
zero();
for (let k = 0; k < 30; k++) { const m = E.build(mixed); if (k === 0 && Object.keys(m.errors).length) console.log(m.errors); }
console.log("\nper operation, mean over 30 builds of a small mixed model (kernel call / id carrying):");
for (const [op, o] of Object.entries(stats.by)) console.log(`  ${op.padEnd(10)} kernel ${(o.kernel / o.n).toFixed(2).padStart(7)} ms   ids ${(o.carry / o.n).toFixed(2).padStart(6)} ms`);
console.log(`  whole build: kernel ${(stats.kernel / 30).toFixed(1)} ms, ids ${(stats.carry / 30).toFixed(1)} ms, adjacency for pushpull/blend/shell ${(stats.adjacency / 30).toFixed(1)} ms, resolving ${(stats.resolve / 30).toFixed(2)} ms`);

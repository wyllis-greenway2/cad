// Systematic: pick every edge, then add ONE later step (a chamfer or fillet on any one or two other edges, or a hollow with
// any one face open). Nothing moves, so the judge is oracle.truth with the identity map. node attack2-blend.mjs [fixed|base]
const which = process.argv[2] ?? "fixed";
const E = await import(which === "fixed" ? "./engine-fixed.mjs" : "../../engine.mjs");
import { box, cyl } from "../../harness.mjs";
import { truth } from "./oracle.mjs";
E.options.oriented = true;
const B = () => box("s1", 0, 0, 40, 20, 0, 10);
const notch = (id, x, w) => box(id, x, -1, x + w, 5, 7, 4, "cut");
const MODELS = {
  "plain box": [B()],
  "two notches": [B(), notch("s2", 8, 4), notch("s3", 24, 5)],
  "slot + hole": [box("s1", 0, 0, 40, 30, 0, 10), box("s2", 10, -1, 16, 31, 6, 5, "cut"), cyl("s3", [28, 15], 4, -1, 12, "cut")],
  groove: [B(), cyl("s2", [20, 10], 4, -1, 22, "cut", "s1", "XZ")],
};
const logical = (m) => Object.entries(m.bodies).flatMap(([bid, body]) => E.logicalEdges(body).map((le) => ({ bid, body, ...le })));
const total = {}, examples = {};
for (const [name, doc] of Object.entries(MODELS)) {
  const base = E.build(doc), old = logical(base);
  const refs = old.map((c) => JSON.parse(JSON.stringify(E.pickEdge(base, c.bid, c))));
  const steps = [];
  for (const op of ["chamfer", "fillet"]) for (let i = 0; i < old.length; i++) for (let j = i; j < old.length; j++)
    if (i === j || (i * 31 + j) % 11 === 0) steps.push([`${op} 1`, { id: "z", op, body: "s1", r: 1, edges: (i === j ? [i] : [i, j]).map((k, n) => ({ key: "k" + n, ref: refs[k] })) }]);
  for (const g of E.allGroups(base)) steps.push(["hollow", { id: "z", op: "shell", t: 1, open: [E.pickFace(base, g.bid, g.g.faces[0])] }]);
  for (const [kind, step] of steps) {
    const m = E.build([...doc, step]);
    const cls = kind.split(" ")[0]; total[cls] ??= { variants: 0, "not built": 0 };
    if (Object.keys(m.errors).length) { total[cls]["not built"]++; continue; }
    total[cls].variants++;
    const now = logical(m), T = truth(old.map((c) => c.es), now.map((c) => c.es), (p) => p);
    refs.forEach((ref, i) => {
      const r = E.resolveEdge(m, ref);
      const hits = r.status === "one" || r.status === "many" ? r.hits.map((h) => now.findIndex((c) => c.bid === h.bid && c.es[0].IsSame(h.es[0]))) : [];
      const t = T[i];
      let k;
      if (t.same !== null) k = hits.length === 1 && hits[0] === t.same ? "right" : hits.length ? "SILENT WRONG" : r.status === "gone" ? "false gone" : "ambiguous (edge exists)";
      else if (!t.over.length) k = hits.length ? "SILENT WRONG" : r.status === "gone" ? "right: gone" : "ambiguous (edge removed)";
      else k = !hits.length ? (r.status === "gone" ? "edge cut/extended: gone" : "edge cut/extended: ambiguous")
        : hits.some((h) => !t.over.includes(h)) ? "SILENT WRONG" : hits.length === t.over.length ? "edge cut/extended: all its pieces" : "edge cut/extended: only some of its pieces, silently";
      total[cls][k] = (total[cls][k] ?? 0) + 1;
      if (/SILENT|some of|false|cut\/extended: gone/.test(k)) (examples[`${name} ${cls} ${k}`] ??= []).push({ edge: `${ref.a}|${ref.b} ${ref.from}->${ref.to}`, step: (step.edges ?? []).map((e) => `${e.ref.a}|${e.ref.b}`), status: r.status });
    });
  }
}
console.log(which, JSON.stringify(total, null, 1));
for (const [k, l] of Object.entries(examples)) console.log(l.length, "x", k, JSON.stringify(l[0]));

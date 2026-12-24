// Random COMBINED edits of the top front edge: move/resize both notches AND add a later step (a third notch, or a chamfer
// on the x=W corner). Judge: 1D intervals on x, written here, independent of ids, names and logicalEdges.
// The picked edge is "the material of the line between feature L's right wall and feature R's left wall" (same meaning as
// sweep.mjs, extended: a later feature inside it splits it). node attack2-fuzz.mjs [fixed|base] [N] [seed]
const which = process.argv[2] ?? "fixed", N = +(process.argv[3] ?? 600);
const E = await import(which === "fixed" ? "./engine-fixed.mjs" : "../../engine.mjs");
import { box } from "../../harness.mjs";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
// variants whose added chamfer step stops in the fixed engine are left out of BOTH runs, so run "fixed" first
const SKIPFILE = `out_attack2_fuzz_skip_seed${process.argv[4] ?? 1}.json`, skip = which !== "fixed" && existsSync(SKIPFILE) ? new Set(JSON.parse(readFileSync(SKIPFILE))) : new Set(), stopped = [];
E.options.oriented = true;
const { oc } = E;
let seed = +(process.argv[4] ?? 1);
const rnd = (a, b) => { seed = (seed * 48271) % 2147483647; return +(a + ((b - a) * seed) / 2147483647).toFixed(2); };
const B = () => box("s1", 0, 0, 40, 20, 0, 10);
const notch = (id, x, w) => box(id, x, -1, x + w, 5, 7, 4, "cut");
const base = E.build([B(), notch("s2", 8, 4), notch("s3", 24, 5)]);
const span = (e) => { const c = new oc.BRepAdaptor_Curve(e), p = c.Value(c.FirstParameter()), q = c.Value(c.LastParameter()); return [p, q].every((v) => Math.abs(v.Y()) < 1e-3 && Math.abs(v.Z() - 10) < 1e-3) ? [+Math.min(p.X(), q.X()).toFixed(2), +Math.max(p.X(), q.X()).toFixed(2)] : null; };
const les = E.logicalEdges(base.bodies.s1);
const pick = (f) => JSON.parse(JSON.stringify(E.pickEdge(base, "s1", les.find(f))));
const picks = [[0, 8], [12, 24], [29, 40]].map((s) => pick((l) => String(span(l.es[0])) === String(s)));
const corner = pick((l) => { const c = new oc.BRepAdaptor_Curve(l.es[0]), p = c.Value(c.FirstParameter()), q = c.Value(c.LastParameter()); return [p, q].every((v) => Math.abs(v.X() - 40) < 1e-3 && Math.abs(v.Y()) < 1e-3); });
const total = {}, first = {};
for (const mode of ["add step only", "move only", "move + add step"]) {
  total[mode] = {};
  for (let v = 0; v < N; v++) {
    const a = mode === "add step only" ? 8 : rnd(-3, 36), aw = mode === "add step only" ? 4 : rnd(1, 30), b = mode === "add step only" ? 24 : rnd(2, 42), bw = mode === "add step only" ? 5 : rnd(1, 20);
    const doc = [B(), notch("s2", a, aw), notch("s3", b, bw)];
    const cuts = [[a, a + aw], [b, b + bw]];
    if (mode !== "move only") {
      if (rnd(0, 1) < 0.7) { const c = rnd(-3, 40), cw = rnd(0.5, 12); doc.push(notch("s9", c, cw)); cuts.push([c, c + cw]); }
      else { const r = rnd(0.5, 4); doc.push({ id: "z", op: "chamfer", body: "s1", r, edges: [{ key: "k", ref: corner }] }); cuts.push([40 - r, 41]); }
    }
    const m = E.build(doc);
    if (skip.has(mode + v) || Object.keys(m.errors).length) { total[mode]["variants left out (a step stopped under the fix)"] = (total[mode]["variants left out (a step stopped under the fix)"] ?? 0) + 1; stopped.push(mode + v); continue; }
    // material = [0,40] minus all cuts
    let mat = [[0, 40]];
    for (const [c, d] of cuts) mat = mat.flatMap(([p, q]) => [[p, Math.min(q, c)], [Math.max(p, d), q]]).filter(([p, q]) => q - p > 0.005);
    const owners = [[0, a], [a + aw, b], [b + bw, 40]];
    picks.forEach((ref, i) => {
      const [lo, hi] = owners[i];
      const want = hi - lo > 0.005 ? mat.map(([p, q]) => [+Math.max(p, lo).toFixed(2), +Math.min(q, hi).toFixed(2)]).filter(([p, q]) => q - p > 0.005) : [];
      const r = E.resolveEdge(m, ref);
      const got = (r.status === "one" || r.status === "many" ? r.hits.flatMap((h) => h.es) : []).map(span).sort((p, q) => p?.[0] - q?.[0]);
      let k;
      if (got.length) {
        const eq = (x, y) => x && Math.abs(x[0] - y[0]) < 0.011 && Math.abs(x[1] - y[1]) < 0.011;
        k = got.length === want.length && got.every((g, j) => eq(g, want[j])) ? "right"
          : got.every((g) => want.some((w) => eq(g, w))) ? "SILENT PARTIAL" : "SILENT WRONG";
      } else k = r.status === "gone" ? (want.length ? "false gone" : "right: gone") : want.length ? "ambiguous (edge exists)" : "ambiguous (edge removed)";
      total[mode][k] = (total[mode][k] ?? 0) + 1;
      // "clean" = both bounding walls of the picked edge are still within the part's x extent (nothing was moved off it)
      if (k === "SILENT WRONG" && lo >= 0 && lo <= 40 && hi >= 0 && hi <= 40) total[mode]["  of which SILENT WRONG with both bounding walls within 0..40"] = (total[mode]["  of which SILENT WRONG with both bounding walls within 0..40"] ?? 0) + 1;
      if (/SILENT/.test(k)) first[`${mode} ${k}`] ??= { edge: i, a, aw, b, bw, add: doc[3]?.id, cuts: cuts[2], got, want, why: r.why };
    });
  }
}
if (which === "fixed") writeFileSync(SKIPFILE, JSON.stringify(stopped));
console.log(which, "seed", process.argv[4] ?? 1, JSON.stringify(total, null, 1));
console.log(JSON.stringify(first, null, 1));

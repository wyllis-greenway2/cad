// Stress the one thing everything rests on: does EVERY face get an id, after fillet, chamfer, push/pull, hollow, turn, unify?
import * as H from "./harness.mjs";
import * as E from "./engine.mjs";
import { base, makeTools, step, reseed, current, rnd } from "./gen.mjs";
E.options.oriented = true;
reseed(12345);
const { oc } = E;
const tot = {}, gapAt = [];
const count = (op, k) => { (tot[op] ??= { built: 0, kernelRefused: 0, refRefused: 0, GAP: 0 })[k]++; };
for (let d = 0; d < +(process.argv[2] ?? 200); d++) {
  const seed = current();
  let doc = [base, ...makeTools().map((t) => step(t))];
  let m = E.build(doc);
  if (Object.keys(m.errors).length) continue;
  for (let k = 0; k < 4; k++) {
    const op = ["fillet", "chamfer", "pushpull", "shell", "rotate", "unify"][Math.floor(rnd() * 6)];
    const id = "x" + k;
    let s;
    if (op === "fillet" || op === "chamfer") {
      const les = E.logicalEdges(m.bodies.s1);
      const le = les[Math.floor(rnd() * les.length)];
      s = { id, op, body: "s1", r: 0.2 + rnd() * 0.5, edges: [{ key: "r0", ref: E.pickEdge(m, "s1", le) }] };
    } else if (op === "pushpull" || op === "shell") {
      const gs = E.allGroups(m).filter((x) => x.g.faces.length === 1 && new oc.BRepAdaptor_Surface(x.body.faces[x.g.faces[0]], true).GetType() === oc.GeomAbs_SurfaceType.GeomAbs_Plane);
      const g = gs[Math.floor(rnd() * gs.length)];
      const ref = E.pickFace(m, g.bid, g.g.faces[0]);
      if (op === "shell") s = { id, op, body: "s1", t: 0.3, open: [ref] };
      else { // the push needs a direction: the face's own normal (geometry used to DO the operation, not to name anything)
        const f = g.body.faces[g.g.faces[0]], srf = new oc.BRepAdaptor_Surface(f, true), ax = srf.Plane().Axis().Direction();
        const sign = (f.Orientation() === oc.TopAbs_Orientation.TopAbs_REVERSED ? -1 : 1) * (srf.Plane().Position().Direct() ? 1 : -1);
        const inward = rnd() < 0.4, len = (inward ? -1 : 1) * (0.3 + rnd() * 2);
        s = { id, op, ref, vec: [ax.X(), ax.Y(), ax.Z()].map((v) => v * sign * len), mode: inward ? "cut" : "fuse" };
      }
    } else if (op === "rotate") s = { id, op, body: "s1", angle: 5 + rnd() * 80, axis: [rnd(), rnd(), 1] };
    else s = { id, op, body: "s1" };
    const next = E.build([...doc, s]);
    const err = next.errors[id];
    if (!err) { count(op, "built"); doc = [...doc, s]; m = next; }
    else if (err.includes("no id")) { count(op, "GAP"); gapAt.push(`seed=${seed} ${op}: ${err}`); }
    else if (/is (gone|ambiguous)|edge .* is/.test(err)) count(op, "refRefused");
    else count(op, "kernelRefused");
  }
}
console.log(tot);
console.log(gapAt.slice(0, 6).join("\n"));

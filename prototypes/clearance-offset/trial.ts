// Trial: can the adjusted body of `dec_clearance_tool` be made by moving its faces one after another with the engine's `moveFace` and `offsetFace`?
//   node --experimental-strip-types prototypes/clearance-offset/trial.ts      (after `npm ci` in next/)
// Throwaway: it imports the engine; nothing imports it.
import * as K from "../../next/src/engine/kernel/kernel.ts";
import { Engine } from "../../next/src/engine/engine.ts";
import { type Body, fromClaims } from "../../next/src/engine/kernel/lineage.ts";
import { idKey, mint } from "../../next/src/engine/kernel/id.ts";
import { kinds } from "../../next/src/engine/steps/steps.ts";
void Engine; // (loading the engine registers every step kind)
await K.initKernel();

type V = [number, number, number];
const PI = Math.PI;
const poly = (pts: V[], mids: (V | null)[] = pts.map(() => null)) => K.profileFace({ kind: "poly", pts, mids });
const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) =>
  K.prism(poly([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]]), [0, 0, z1 - z0]).solid;
const cyl = (r: number, z0: number, z1: number, x = 0, y = 0) =>
  K.prism(K.profileFace({ kind: "circle", c: [x, y, z0], r, normal: [0, 0, 1] }), [0, 0, z1 - z0]).solid;
const minus = (a: K.Solid, ...tools: K.Solid[]) => tools.reduce((s, t) => K.cut(s, t).solid, a);
const named = (s: K.Solid): Body => fromClaims(s, s.faces().map((face, i) => ({ id: mint("t", "f", i), face })), "t");

interface Move { face: (q: K.Facts) => boolean; d: number; name: string }
const near = (a: number, b: number) => Math.abs(a - b) < 1e-3;
const flat = (axis: 0 | 1 | 2, at: number, q: K.Facts) => q.type === "PLANE" && near(q.ce[axis], at) && near(Math.abs(q.ne[axis]), 1);
/** a round face by its box's width across x */
const round = (r: number) => (q: K.Facts) => q.type === "CYLINDRE" && near((q.hi[0] - q.lo[0]) / 2, r);

/** the faces are picked on the true body, then moved in the order given; positive adds material */
function adjust(body: Body, moves: Move[]): { body: Body } | { why: string } {
  const picked = moves.map((m) => {
    const found = body.faces.filter((f) => m.face(K.facts(f.h)));
    if (!found.length) throw new Error(`the trial found no face "${m.name}"`);
    return found.map((f) => ({ id: f.id, d: m.d, name: m.name }));
  }).flat();
  let now = body;
  for (const [i, p] of picked.entries()) {
    const at = now.find(p.id);
    if (!at.length) return { why: `"${p.name}" was lost after ${i} moves` };
    const kind = K.facts(at[0]!.h).type === "CYLINDRE" ? "offsetFace" : "moveFace";
    try {
      now = kinds[kind]!.run([now], { step: { id: `c${i}`, kind, params: { face: p.id, dist: p.d }, inputs: ["t"] }, temp: <T>(x: T) => x, age: () => 0 } as never) as Body;
    } catch (e) {
      return { why: `"${p.name}" (${kind}): ${(e as Error).message}` };
    }
  }
  return { body: now };
}
const orders = <T>(xs: T[]): T[][] => (xs.length < 2 ? [xs] : xs.flatMap((x, i) => orders(xs.filter((_, j) => j !== i)).map((r) => [x, ...r])));

/** every order of the moves: how many give the expected volume, a valid solid and the same number of faces */
function trial(title: string, solid: K.Solid, moves: Move[], expected: number | null) {
  const body = named(solid), seen = new Map<string, number>();
  const all = orders(moves), start = performance.now();
  for (const order of all) {
    const r = adjust(body, order);
    let said: string;
    if ("why" in r) said = `refused: ${r.why}`;
    else {
      const v = K.volume(r.body.solid), faces = r.body.faces.length, ids = new Set(r.body.faces.map((f) => idKey(f.id))).size;
      const right = expected === null ? true : Math.abs(v - expected) < 1e-6 * expected;
      said = right && K.valid(r.body.solid) && faces === body.faces.length
        ? `right (volume ${v.toFixed(3)}, ${faces} faces, ${ids} names${expected === null ? ", no expected volume" : ""})`
        : `WRONG: volume ${v.toFixed(3)} for ${expected?.toFixed(3)}, faces ${body.faces.length} -> ${faces}, valid ${K.valid(r.body.solid)}`;
    }
    seen.set(said, (seen.get(said) ?? 0) + 1);
  }
  console.log(`\n${title}  [${all.length} orders, ${((performance.now() - start) / all.length / moves.length).toFixed(0)} ms a move]`);
  for (const [s, n] of seen) console.log(`   ${n} x ${s}`);
}

for (const d of [0.2, -0.2]) {
  console.log(`\n================ ${d > 0 ? "adds" : "removes"} ${Math.abs(d)} per side ================`);
  trial("through hole r5", minus(box(-20, -15, 0, 20, 15, 10), cyl(5, -1, 11)), [{ face: round(5), d, name: "hole" }], 12000 - PI * (5 - d) ** 2 * 10);
  trial("loose rod r5 x 30: wall and top", cyl(5, 0, 30), [{ face: round(5), d, name: "wall" }, { face: (q) => flat(2, 30, q), d, name: "top" }], PI * (5 + d) ** 2 * (30 + d));
  trial("boss r5 x 10 on a plate: wall and top", K.fuse(box(-20, -15, 0, 20, 15, 5), cyl(5, 5, 15)).solid,
    [{ face: round(5), d, name: "wall" }, { face: (q) => flat(2, 15, q), d, name: "top" }], 6000 + PI * (5 + d) ** 2 * (10 + d));
  trial("bearing seat: seat wall, seat floor, shaft hole", minus(box(-30, -20, 0, 30, 20, 20), cyl(11, 13, 21), cyl(6, -1, 21)),
    [{ face: round(11), d, name: "seat wall" }, { face: (q) => flat(2, 13, q), d, name: "seat floor" }, { face: round(6), d, name: "shaft hole" }],
    48000 - PI * (11 - d) ** 2 * (7 - d) - PI * (6 - d) ** 2 * (13 + d));
  trial("rectangular pocket 14 x 18 x 8: four walls and floor", minus(box(-20, -15, 0, 20, 15, 10), box(-7, -9, 2, 7, 9, 11)), [
    { face: (q) => flat(0, -7, q), d, name: "left" }, { face: (q) => flat(0, 7, q), d, name: "right" },
    { face: (q) => flat(1, -9, q), d, name: "front" }, { face: (q) => flat(1, 9, q), d, name: "back" }, { face: (q) => flat(2, 2, q), d, name: "floor" },
  ], 12000 - (14 - 2 * d) * (18 - 2 * d) * (8 - d));
  trial("the top of a plate with a hole and a pocket in it", minus(box(-20, -15, 0, 20, 15, 10), cyl(4, -1, 11, -10), box(2, -5, 4, 14, 5, 11)),
    [{ face: (q) => flat(2, 10, q), d, name: "top" }], 40 * 30 * (10 + d) - PI * 16 * (10 + d) - 12 * 10 * (6 + d));
  // a slot: two flat walls and two half round ends, cut through
  const slot = K.prism(poly([[-8, -4, -1], [8, -4, -1], [8, 4, -1], [-8, 4, -1]], [null, [12, 0, -1], null, [-12, 0, -1]]), [0, 0, 12]).solid;
  const r = 4 - d;
  trial("through slot 8 wide: two flat walls and two round ends", minus(box(-20, -15, 0, 20, 15, 10), slot), [
    { face: (q) => flat(1, -4, q), d, name: "front wall" }, { face: (q) => flat(1, 4, q), d, name: "back wall" },
    { face: (q) => q.type === "CYLINDRE" && q.ce[0] > 0, d, name: "right end" }, { face: (q) => q.type === "CYLINDRE" && q.ce[0] < 0, d, name: "left end" },
  ], 12000 - (16 * 2 * r + PI * r * r) * 10);
  // the same hole with its mouth chamfered or rounded
  for (const mode of ["chamfer", "fillet"] as const) {
    const holed = minus(box(-20, -15, 0, 20, 15, 10), cyl(5, -1, 11));
    const mouth = holed.faces().flatMap((h) => K.faceEdges(h)).find((e) => { const c = K.edgeCircle(e); return !!c && near(K.edgeMid(e)[2], 10); });
    if (!mouth) { console.log(`\nno mouth edge found for the ${mode}`); continue; }
    trial(`hole r5 with a ${mode} of 1 at its mouth`, K.roundEdges(holed, [mouth], 1, mode).solid, [{ face: round(5), d, name: "hole" }], null);
  }
  // a pocket with rounded upright corners, as a cutter leaves it: only the flat walls and the floor
  const corners = K.prism(poly([[-5, -9, 2], [5, -9, 2], [7, -7, 2], [7, 7, 2], [5, 9, 2], [-5, 9, 2], [-7, 7, 2], [-7, -7, 2]],
    [null, [6.414214, -8.414214, 2], null, [6.414214, 8.414214, 2], null, [-6.414214, 8.414214, 2], null, [-6.414214, -8.414214, 2]]), [0, 0, 9]).solid;
  trial("pocket with rounded corners: one flat wall", minus(box(-20, -15, 0, 20, 15, 10), corners), [{ face: (q) => flat(0, 7, q), d, name: "right wall" }], null);
  trial("pocket with rounded corners: its floor", minus(box(-20, -15, 0, 20, 15, 10), corners), [{ face: (q) => flat(2, 2, q), d, name: "floor" }], null);
}

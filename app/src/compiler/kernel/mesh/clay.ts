// Sculpting an exact body like clay (`dec_sculpt`): the step keeps the body's surface as it was and as the brushes left it. What the second has beyond the first is added, what it lacks is scraped away, and both are
// done to the exact body as all the exact steps leave it, so its untouched faces are still picked, pushed and pulled.
import type { Manifold } from "../../../../vendor/manifold/manifold.js";
import type { Vec } from "../adapter.ts";
import { moveClay, type ClayMove } from "../../../math/claymove.ts";
import { sheath, type Sheet } from "../../../math/claysheath.ts";
import { rounded } from "../../../math/rounded.ts";
import { unpackShells } from "../../meshkeep.ts";
import { solidFrom, type Surfaces } from "./solid.ts";
import { meshLibrary } from "./lib.ts";

/** Pieces smaller than this are what is left of two surfaces that lie on each other (mm3). */
const DUST = 0.01;
export interface Box { min: Vec; max: Vec }

function withoutDust(solid: Manifold): Manifold {
  const { Manifold } = meshLibrary();
  const parts = solid.decompose(), big = parts.filter((p) => Math.abs(p.volume()) >= DUST);
  const made = Manifold.compose(big);
  parts.forEach((p) => p.delete());
  solid.delete();
  return made;
}

/**
 * `body` with the clay of one step. `was` is the exact body's box when it was sculpted and `now` its box at the end of the history: where it has been cut back since, the added clay beyond it goes with the cut.
 */
export function clayed(body: Manifold, data: string, op: string, surfaces: Surfaces, was?: Box, now?: Box, moves: readonly ClayMove[] = []): Manifold {
  const shells = unpackShells(data);
  if (shells?.length !== 2) throw new Error("the sculpted mesh in this step is damaged");
  const [first, is] = shells as [(typeof shells)[number], (typeof shells)[number]];
  // (what was never brushed is not rounded, so it lies exactly on the body and nothing is added or scraped there. A face pushed or pulled since takes the clay on it along)
  const round = rounded(is.vertices, is.triangles, 500_000, first.vertices);
  const tools = sheath(first, round);
  const solid = (m: Sheet, own: boolean): Manifold => solidFrom({ vertices: moveClay(m.vertices, moves), triangles: m.triangles }, { kind: "mesh", op, soft: true, ...(own ? { own } : {}) }, surfaces);
  const difference = (of: Manifold, less: Manifold): Manifold => { const d = of.subtract(less); of.delete(); less.delete(); return withoutDust(d); };
  const cut = difference(solid(tools.scrape.from, false), solid(tools.scrape.to, true));
  let add = difference(solid(tools.add.to, true), solid(tools.add.from, false));
  if (was && now) for (let k = 0; k < 3; k++) for (const side of [1, -1]) {
    const at = side > 0 ? now.max[k]! : now.min[k]!, old = side > 0 ? was.max[k]! : was.min[k]!;
    if (side * (old - at) <= 1e-3) continue;
    const normal: Vec = [0, 0, 0];
    normal[k] = -side;
    const kept = add.trimByPlane(normal, -side * at);
    add.delete(); add = kept;
  }
  add = withoutDust(add);
  const less = body.subtract(cut);
  let made = less.add(add);
  // (added clay that no longer reaches the body, a wall it stood on having been moved in, goes: nothing is left floating)
  const parts = made.decompose();
  if (parts.length > 1) {
    const held = parts.filter((p) => { const both = p.intersect(less), v = both.volume(); both.delete(); return v > DUST; });
    if (held.length && held.length < parts.length) { made.delete(); made = meshLibrary().Manifold.compose(held); }
  }
  parts.forEach((p) => p.delete());
  for (const s of [add, cut, less, body]) s.delete();
  return made;
}

/** The exact edges and corners still on the surface of a sculpted body: one the clay covers or has scraped off is not offered. */
export function onSurface(solid: Manifold): (p: ArrayLike<number>) => boolean {
  const m = solid.getMesh(), np = m.numProp, P = m.vertProperties, T = m.triVerts;
  return (p) => {
    for (let t = 0; t < T.length; t += 3) {
      const a = np * T[t]!, b = np * T[t + 1]!, c = np * T[t + 2]!;
      let off = false;
      for (let k = 0; k < 3 && !off; k++) off = (P[a + k]! < p[k]! - 0.05 && P[b + k]! < p[k]! - 0.05 && P[c + k]! < p[k]! - 0.05) || (P[a + k]! > p[k]! + 0.05 && P[b + k]! > p[k]! + 0.05 && P[c + k]! > p[k]! + 0.05);
      if (off) continue;
      const u = [P[b]! - P[a]!, P[b + 1]! - P[a + 1]!, P[b + 2]! - P[a + 2]!], v = [P[c]! - P[a]!, P[c + 1]! - P[a + 1]!, P[c + 2]! - P[a + 2]!], w = [p[0]! - P[a]!, p[1]! - P[a + 1]!, p[2]! - P[a + 2]!];
      const n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!], nn = n[0]! * n[0]! + n[1]! * n[1]! + n[2]! * n[2]!;
      if (!nn || Math.abs(n[0]! * w[0]! + n[1]! * w[1]! + n[2]! * w[2]!) / Math.sqrt(nn) > 0.03) continue;
      const uu = u[0]! * u[0]! + u[1]! * u[1]! + u[2]! * u[2]!, uv = u[0]! * v[0]! + u[1]! * v[1]! + u[2]! * v[2]!, vv = v[0]! * v[0]! + v[1]! * v[1]! + v[2]! * v[2]!;
      const wu = w[0]! * u[0]! + w[1]! * u[1]! + w[2]! * u[2]!, wv = w[0]! * v[0]! + w[1]! * v[1]! + w[2]! * v[2]!;
      const s = (vv * wu - uv * wv) / nn, q = (uu * wv - uv * wu) / nn;
      if (s >= -0.01 && q >= -0.01 && s + q <= 1.01) return true;
    }
    return false;
  };
}

// Sculpting an exact body like clay (`dec_sculpt`): the step keeps the body's surface as it was and as the brushes left it. What the second has beyond the first is added, what it lacks is scraped away, and both are
// done to the exact body as all the exact steps leave it, so its untouched faces are still picked, pushed and pulled.
import type { Manifold } from "../../../../vendor/manifold/manifold.js";
import type { Vec } from "../adapter.ts";
import { moveBox, moveClay, rides, type ClayMove, type Prism } from "../../../math/claymove.ts";
import { sheath, unchanged, type Sheet } from "../../../math/claysheath.ts";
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

/** Each side of the body's box that has been drawn in since it was sculpted: the way into what is kept, and how far along that way the new side is. */
function cutBack(was?: Box, now?: Box): { normal: Vec; at: number }[] {
  const out: { normal: Vec; at: number }[] = [];
  if (was && now) for (let k = 0; k < 3; k++) for (const side of [1, -1]) {
    const at = side > 0 ? now.max[k]! : now.min[k]!, old = side > 0 ? was.max[k]! : was.min[k]!;
    if (side * (old - at) <= 1e-3) continue;
    const normal: Vec = [0, 0, 0];
    normal[k] = -side;
    out.push({ normal, at: -side * at });
  }
  return out;
}

/** The solid a slash takes away. */
function prismSolid(p: Prism): Manifold {
  const { Manifold } = meshLibrary();
  const [x, y] = [p.x, p.y], n = [x[1]! * y[2]! - x[2]! * y[1]!, x[2]! * y[0]! - x[0]! * y[2]!, x[0]! * y[1]! - x[1]! * y[0]!];
  let area = 0;
  for (let i = 0; i < p.ring.length; i++) { const a = p.ring[i]!, b = p.ring[(i + 1) % p.ring.length]!; area += a[0]! * b[1]! - b[0]! * a[1]!; }
  const ring = (area < 0 ? [...p.ring].reverse() : p.ring).map((q) => [q[0]!, q[1]!] as [number, number]);
  const flat = Manifold.extrude([ring], 2 * p.half);
  const made = flat.warp((v) => {
    const [u, w, h] = [v[0], v[1], v[2] - p.half];
    for (let k = 0; k < 3; k++) v[k] = p.o[k]! + p.x[k]! * u + p.y[k]! * w + n[k]! * h;
  });
  flat.delete();
  return made;
}

/** A sculpted surface sliced where the body has been cut back: what is left of it keeps its triangles. */
function sliced(sheet: Sheet, cuts: readonly { normal: Vec; at: number }[], prisms: readonly Prism[], op: string, surfaces: Surfaces): Sheet {
  let solid = solidFrom(sheet, { kind: "mesh", op }, surfaces);
  for (const c of cuts) { const kept = solid.trimByPlane(c.normal, c.at); solid.delete(); solid = kept; }
  for (const p of prisms) { const tool = prismSolid(p), kept = solid.subtract(tool); tool.delete(); solid.delete(); solid = kept; }
  const m = solid.getMesh(), np = m.numProp, vertices = new Float32Array((m.vertProperties.length / np) * 3);
  for (let i = 0; i < vertices.length / 3; i++) for (let k = 0; k < 3; k++) vertices[3 * i + k] = m.vertProperties[np * i + k]!;
  const triangles = Uint32Array.from(m.triVerts);
  solid.delete();
  return { vertices, triangles };
}

/**
 * The sculpted surface itself as the body, where the body is still the one that was sculpted: nothing is added to or scraped from anything, so no shred, hole or step can come of putting them together. Each triangle that
 * was never brushed is still a part of its exact face, and is picked and pushed as before; the rest are the sculpted surface. Null when the body has been changed since (a hole drilled, a corner cut).
 */
function itself(body: Manifold, before: Sheet, after: Sheet, op: string, surfaces: Surfaces): Manifold | null {
  const { Manifold, Mesh } = meshLibrary();
  const had = body.getMesh(), np = had.numProp, tris = had.triVerts;
  const corners = new Float32Array((had.vertProperties.length / np) * 3);
  for (let i = 0; i < corners.length / 3; i++) for (let k = 0; k < 3; k++) corners[3 * i + k] = had.vertProperties[np * i + k]!;
  // (every corner of the body lies on the surface that was sculpted, and they hold as much)
  if (unchanged(before, { vertices: Float32Array.from(corners), triangles: [] }, 0.15).includes(0)) return null;
  const was = solidFrom(before, { kind: "mesh", op }, surfaces), volume = was.volume();
  was.delete();
  if (Math.abs(volume - body.volume()) > 1 + 0.003 * Math.abs(volume)) return null;

  const ids: number[] = [], faceIds: number[] = [];
  for (let r = 0; r < had.runOriginalID.length; r++) for (let t = had.runIndex[r]! / 3; t < had.runIndex[r + 1]! / 3; t++) { ids[t] = had.runOriginalID[r]!; faceIds[t] = had.faceID[t]!; }
  const mine = Manifold.reserveIDs(1);
  surfaces.set(mine, { kind: "mesh", op, own: true, soft: true });

  // (which of the body's triangles a triangle of the sculpted surface lies on, found by the cube of space its middle is in)
  const own: Sheet = { vertices: Float32Array.from(after.vertices), triangles: after.triangles };
  const on = unchanged(before, own);
  const side = 4, cubes = new Map<string, number[]>();
  const point = (V: Float32Array, i: number): number[] => [V[3 * i]!, V[3 * i + 1]!, V[3 * i + 2]!];
  const facing = (a: number[], b: number[], c: number[]): number[] => {
    const x = [0, 1, 2].map((k) => b[k]! - a[k]!), y = [0, 1, 2].map((k) => c[k]! - a[k]!);
    const n = [x[1]! * y[2]! - x[2]! * y[1]!, x[2]! * y[0]! - x[0]! * y[2]!, x[0]! * y[1]! - x[1]! * y[0]!], l = Math.hypot(...n) || 1;
    return n.map((v) => v / l);
  };
  const faces: { p: number[][]; n: number[] }[] = [];
  for (let t = 0; t < tris.length / 3; t++) {
    const p = [0, 1, 2].map((k) => point(corners, tris[3 * t + k]!)), n = facing(p[0]!, p[1]!, p[2]!);
    faces.push({ p, n });
    const lo = [0, 1, 2].map((k) => Math.floor((Math.min(...p.map((q) => q[k]!)) - 0.2) / side)), hi = [0, 1, 2].map((k) => Math.floor((Math.max(...p.map((q) => q[k]!)) + 0.2) / side));
    for (let i = lo[0]!; i <= hi[0]!; i++) for (let j = lo[1]!; j <= hi[1]!; j++) for (let k = lo[2]!; k <= hi[2]!; k++) {
      const key = `${i},${j},${k}`;
      let list = cubes.get(key);
      if (!list) cubes.set(key, (list = []));
      list.push(t);
    }
  }
  const under = (m: number[], n: number[]): number => {
    let best = -1, nearest = 0.2;
    for (const t of cubes.get(m.map((x) => Math.floor(x / side)).join(",")) ?? []) {
      const f = faces[t]!;
      if (f.n[0]! * n[0]! + f.n[1]! * n[1]! + f.n[2]! * n[2]! < 0.9) continue;
      const off = Math.abs(f.n.reduce((a, x, k) => a + x * (m[k]! - f.p[0]![k]!), 0));
      const inside = f.p.every((a, k) => { const b = f.p[(k + 1) % 3]!, e = facing(a, b, m); return e[0]! * f.n[0]! + e[1]! * f.n[1]! + e[2]! * f.n[2]! > -0.3; });
      if (inside && off < nearest) { nearest = off; best = t; }
    }
    return best;
  };
  const runs = new Map<number, { tris: number[]; faces: number[] }>();
  for (let t = 0; t < own.triangles.length; t += 3) {
    const c = [own.triangles[t]!, own.triangles[t + 1]!, own.triangles[t + 2]!] as const;
    let id = mine, face = 0;
    if (on[c[0]] && on[c[1]] && on[c[2]]) {
      const p = c.map((v) => point(own.vertices, v));
      const at = under([0, 1, 2].map((k) => (p[0]![k]! + p[1]![k]! + p[2]![k]!) / 3), facing(p[0]!, p[1]!, p[2]!));
      if (at >= 0) { id = ids[at]!; face = faceIds[at]!; }
    }
    let run = runs.get(id);
    if (!run) runs.set(id, (run = { tris: [], faces: [] }));
    run.tris.push(...c); run.faces.push(face);
  }
  const order = [...runs.keys()].sort((a, b) => a - b), index = [0], all: number[] = [], faceID: number[] = [];
  for (const id of order) { const run = runs.get(id)!; for (const v of run.tris) all.push(v); for (const f of run.faces) faceID.push(f); index.push(all.length); } // (one at a time: a whole sculpted mesh spread into one call overflows it)
  try {
    const made = Manifold.ofMesh(new Mesh({ numProp: 3, vertProperties: own.vertices, triVerts: new Uint32Array(all), runIndex: new Uint32Array(index), runOriginalID: new Uint32Array(order), faceID: new Uint32Array(faceID) }));
    if (made.status() === "NoError" && !made.isEmpty()) return made;
    made.delete();
  } catch { /* (does not close up: put together the other way) */ }
  return null;
}

/**
 * `body` with the clay of one step. `was` is the exact body's box when it was sculpted and `now` its box at the end of the history: where it has been cut back since, the added clay beyond it goes with the cut.
 * `moves` are the faces pushed, pulled or resized since, in order: the clay goes with those that stretch it (`rides`).
 */
export function clayed(body: Manifold, data: string, op: string, surfaces: Surfaces, was?: Box, now?: Box, moves: readonly ClayMove[] = []): Manifold {
  const shells = unpackShells(data);
  if (shells?.length !== 2) throw new Error("the sculpted mesh in this step is damaged");
  const [first, is] = shells as [(typeof shells)[number], (typeof shells)[number]];
  // (the surface goes on the body as it was brushed; what was never brushed lies exactly on the body, so nothing is added or scraped there)
  const going: ClayMove[] = [];
  let box = was, one = first as Sheet, two = is as Sheet;
  for (const m of moves) {
    if (!rides(one, two, m)) continue;
    going.push(m);
    one = { vertices: moveClay(one.vertices, [m]), triangles: one.triangles };
    two = { vertices: moveClay(two.vertices, [m]), triangles: two.triangles };
    if (box) box = moveBox(box, m) as Box;
  }
  let whole = itself(body, one, two, op, surfaces);
  // (a face pushed in since: the sculpted surface is sliced there and is still the body. Put together from the exact body and the clay, its flat places came out in long slivers with ragged rims)
  const cuts = cutBack(box, now);
  const prisms = moves.flatMap((m) => ("prism" in m ? [m.prism] : []));
  // (a slash takes its own shape out; the box it leaves behind says nothing of where it went)
  if (!whole && (cuts.length || prisms.length)) {
    const planes = prisms.length ? [] : cuts;
    whole = itself(body, sliced(one, planes, prisms, op, surfaces), sliced(two, planes, prisms, op, surfaces), op, surfaces);
  }
  if (whole) { body.delete(); return whole; }
  const tools = sheath(first, is);
  const solid = (m: Sheet, own: boolean): Manifold => solidFrom({ vertices: moveClay(m.vertices, going), triangles: m.triangles }, { kind: "mesh", op, soft: true, ...(own ? { own } : {}) }, surfaces);
  const difference = (of: Manifold, less: Manifold): Manifold => { const d = of.subtract(less); of.delete(); less.delete(); return withoutDust(d); };
  const cut = difference(solid(tools.scrape.from, false), solid(tools.scrape.to, true));
  let add = difference(solid(tools.add.to, true), solid(tools.add.from, false));
  for (const c of prisms.length ? [] : cuts) { const kept = add.trimByPlane(c.normal, c.at); add.delete(); add = kept; }
  for (const p of prisms) { const tool = prismSolid(p), kept = add.subtract(tool); tool.delete(); add.delete(); add = kept; }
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

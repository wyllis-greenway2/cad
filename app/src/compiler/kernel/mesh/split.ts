// The part splitter on a mesh body (`dec_mesh_bodies`, stage 3): the same cuts, joints and dowels as on an exact body (`joints.mjs`; `splitGrid`, `splitDrawn` and `split` in `occt/interpreter.mjs`), made on the triangles.
import type { Manifold } from "../../../../vendor/manifold/manifold.js";
import type { KernelOp, Vec } from "../adapter.ts";
import { flatJoint, roundJoint, placeDowels, strokeCuts, fanOf, inStages, heldPieces, type Cylinder, type Join, type Piece } from "../joints.mjs";
import { meshLibrary } from "./lib.ts";
import { solidFrom, type Surfaces } from "./solid.ts";

/** The share of a dowel's room that has to be material: higher than on an exact body, a mesh cylinder against itself loses nothing and a lower share let a hole nick the skin. */
const MATERIAL = 0.995;
/** The width of the cut a drawn line makes (mm): the joint tolerance is 0.001. */
const KERF = 0.0015;
const SIDES = 48;

interface Cell extends Piece { shape: Manifold; holes: Cylinder[] }
type Dowel = { dia: number; depth: number; clearance: number; wall: number };
interface Grid { x: number[]; y: number[]; z: number[] }
export interface MeshSplit { pieces: Manifold[]; note?: string }

const unit = (v: number[]): number[] => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };

/** A cylinder from `from` along `d`, `len` long, its wall one face and each end one. */
function cylinder(c: Cylinder, op: string, surfaces: Surfaces): Manifold {
  const d = unit(c.d);
  const k = Math.abs(d[0]!) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const u = unit([d[1]! * k[2]! - d[2]! * k[1]!, d[2]! * k[0]! - d[0]! * k[2]!, d[0]! * k[1]! - d[1]! * k[0]!]);
  const v = [d[1]! * u[2]! - d[2]! * u[1]!, d[2]! * u[0]! - d[0]! * u[2]!, d[0]! * u[1]! - d[1]! * u[0]!];
  const vertices: number[] = [], triangles: number[] = [], faces: number[] = [];
  for (const h of [0, c.len]) for (let i = 0; i < SIDES; i++) {
    const a = (2 * Math.PI * i) / SIDES;
    vertices.push(...[0, 1, 2].map((q) => c.from[q]! + d[q]! * h + c.r * (u[q]! * Math.cos(a) + v[q]! * Math.sin(a))));
  }
  for (let i = 0; i < SIDES; i++) {
    const j = (i + 1) % SIDES;
    triangles.push(i, j, SIDES + j, i, SIDES + j, SIDES + i);
    faces.push(0, 0);
  }
  for (let i = 1; i + 1 < SIDES; i++) { triangles.push(0, i + 1, i, SIDES, SIDES + i, SIDES + i + 1); faces.push(1, 2); }
  return solidFrom({ vertices, triangles }, { kind: "tool", op }, surfaces, faces);
}

/** The part of a solid on the side of a plane the normal points to. */
const beyond = (m: Manifold, n: number[], d: number): Manifold => m.trimByPlane(n as Vec, d);

/** The separate lumps of a solid, leaving out crumbs; the solid given is deleted. */
function lumps(m: Manifold): Manifold[] {
  const all = m.decompose();
  m.delete();
  return all.filter((p) => { const keep = p.volume() > 1e-6; if (!keep) p.delete(); return keep; });
}

export function splitMesh(body: Manifold, op: KernelOp, surfaces: Surfaces): MeshSplit {
  const b = body.boundingBox();
  const size = [0, 1, 2].map((i) => b.max[i]! - b.min[i]!), middle = [0, 1, 2].map((i) => (b.min[i]! + b.max[i]!) / 2);
  const grid = op.grid as Grid | undefined;
  if (!grid) { // (a copy cut in two, `depth` in from a flat face)
    const ref = op.ref as { n: number[]; d: number };
    const depth = Number(op.depth ?? 0), gap = Number(op.gap ?? 0);
    const n = unit(ref.n), at = ref.d - depth;
    const halves = [beyond(body, n, at), beyond(body, n.map((x) => -x), -at)];
    if (halves.some((h) => !(h.volume() > 1e-6))) throw new Error("the cut does not cross the body");
    const along = Math.abs(n[0]!) <= Math.abs(n[1]!) ? 0 : 1;
    return { pieces: halves.flatMap((h, k) => lumps(h).map((p) => { const dir = k ? -1 : 1; const moved = p.translate([0, 1, 2].map((i) => (i === along ? size[i]! + gap : 0) + (dir * gap * n[i]!) / 2) as Vec); p.delete(); return moved; })) };
  }
  const cuts = [grid.x, grid.y, grid.z].map((list, i) => [...new Set(list)].filter((v) => v > 1e-3 && v < size[i]! - 1e-3).sort((p, q) => p - q));
  const edges = cuts.map((c, i) => [b.min[i]! - 1, ...c.map((v) => b.min[i]! + v), b.max[i]! + 1]);
  const spread = Math.max(0, Number(op.spread ?? 0));
  const cells = new Map<string, Cell>(), joins: Join<Cell>[] = [];
  const piece = (key: string, shape: Manifold, move: number[]): void => { if (shape.volume() > 1e-6) cells.set(key, { shape, move, holes: [], boxes: [] }); else shape.delete(); };
  const join = (from: string, to: string, joint: Join<Cell>["joint"], face: "from" | "to" = "from"): void => { const f = cells.get(from), t = cells.get(to); if (f && t) joins.push({ from: f, to: t, joint, face }); };
  const tooMany = (n: number): void => { if (n > 512) throw new Error("that is more than 512 pieces: use a bigger piece size"); };
  let strokes = 0;
  const draw = op.draw as { d: number[] }[] | undefined;
  if (draw) {
    const min = b.min as unknown as number[], long = 2 * Math.hypot(...size) + 10;
    const { quads: all, planes } = strokeCuts(draw, min, long);
    if (!all.length) throw new Error("draw a line on the part first");
    const { Manifold } = meshLibrary();
    const bladesOf = (strokes: unknown[]): Manifold[] => {
      const { quads, normals, filled } = strokeCuts(strokes, min, long);
      return quads.flatMap((q, i) => (filled.has(i) ? fanOf(q, normals[i]!) : [q]).map((face) => Manifold.hull(face.flatMap((p) => [-KERF / 2, KERF / 2].map((h) => p.map((x, k) => x + normals[i]![k]! * h) as Vec)))));
    };
    const cutBy = (solid: Manifold, blades: Manifold[]): Manifold => {
      let cut = solid;
      for (const blade of blades) { const next = cut.subtract(blade); if (cut !== solid) cut.delete(); cut = next; }
      return cut;
    };
    const has = (piece: Manifold, p: number[]): boolean => {
      const box = Manifold.cube([0.04, 0.04, 0.04], true), there = box.translate(p as Vec), both = piece.intersect(there), is = both.volume() > 1e-8;
      box.delete(); there.delete(); both.delete();
      return is;
    };
    const [through, stopping] = inStages(draw);
    const first = bladesOf(through), whole = cutBy(body, first);
    first.forEach((x) => x.delete());
    let solids = lumps(whole === body ? body.translate([0, 0, 0]) : whole);
    for (const seam of stopping) {
      const held = heldPieces(seam, min, solids, has), blades = bladesOf(seam);
      solids = solids.flatMap((s) => { if (!held.has(s)) return [s]; const next = cutBy(s, blades); if (next === s) return [s]; s.delete(); return lumps(next); });
      blades.forEach((x) => x.delete());
    }
    tooMany(solids.length);
    if (op.inplace) { // (the Part cutter, `dec_part_cutter`: the pieces stay where they are, in the place of the body)
      if (solids.length < 2) throw new Error("that line does not cut through the part");
      return { pieces: solids };
    }
    const back = unit(draw[0]!.d).map((x) => -x);
    const at: number[][] = [];
    solids.forEach((shape, i) => {
      const box = shape.boundingBox(), c = [0, 1, 2].map((k) => (box.min[k]! + box.max[k]!) / 2);
      const under = at.filter((q) => Math.hypot(...q.map((x, k) => x - c[k]!)) < spread / 2).length; // (a plug and its ring share a middle: the later one is drawn out toward the person)
      at.push(c);
      const move = c.map((x, k) => (x - middle[k]!) * 0.35 + back[k]! * under * (spread + size.reduce((s, v, j) => s + v * Math.abs(back[j]!), 0)));
      move[0]! += size[0]! * 1.3 + 20;
      cells.set(String(i), { shape, move, holes: [], boxes: [] });
    });
    strokes = (draw as { loop?: unknown; n?: unknown }[]).filter((s) => !(s.loop && !s.n)).length; // (a curved cut takes no dowel, and is not looked for)
    for (const { joint, lines } of planes) for (const from of cells.values()) for (const to of cells.values()) if (from !== to) joins.push({ from, to, joint, face: "from", pair: true, lines });
  } else if (op.slices) {
    const { axis: a, n, turn, core } = op.slices as { axis: number; n: number; turn: number; core: number };
    const [u, v] = [(a + 1) % 3, (a + 2) % 3];
    const levels = edges[a]!.length - 1, theta = (2 * Math.PI) / n, start = (turn * Math.PI) / 180;
    tooMany((n + (core > 0 ? 1 : 0)) * levels);
    const centre = (h: number): number[] => { const p = [0, 0, 0]; p[a] = h; p[u] = middle[u]!; p[v] = middle[v]!; return p; };
    const way = [0, 1, 2].map((k) => (k === a ? 1 : 0));
    const dir = (angle: number, q = 0): number[] => { const d = [0, 0, 0]; d[u] = Math.cos(angle + q); d[v] = Math.sin(angle + q); return d; };
    const dot = (p: number[], q: number[]): number => p[0]! * q[0]! + p[1]! * q[1]! + p[2]! * q[2]!;
    const out = n > 1 ? Math.max(spread / (2 * Math.sin(Math.PI / n)), core > 0 ? spread : 0) : 0;
    const base = (k: number, radial: number | null): number[] => { const m = [0, 0, 0]; m[a] = (k - (levels - 1) / 2) * spread; if (radial !== null) { m[u] = out * Math.cos(radial); m[v] = out * Math.sin(radial); } m[0]! += size[0]! + 20 + out; return m; };
    for (let k = 0; k < levels; k++) {
      const [lo, hi] = [edges[a]![k]!, edges[a]![k + 1]!];
      const slab = beyond(body, way, lo), level = beyond(slab, way.map((x) => -x), -hi);
      slab.delete();
      const rod = core > 0 ? cylinder({ r: core, from: centre(lo), d: way, len: hi - lo }, op.id, surfaces) : null;
      for (let i = 0; i < n; i++) {
        const a0 = start + i * theta;
        // the half of space ahead of the plane through the axis at `a0` (with one slice: everything)
        const ahead = dir(a0, Math.PI / 2);
        let shape = n > 1 ? beyond(level, ahead, dot(ahead, centre(0))) : level.translate([0, 0, 0]);
        if (n > 2) { const back = dir(a0 + theta, -Math.PI / 2), next = beyond(shape, back, dot(back, centre(0))); shape.delete(); shape = next; }
        if (rod) { const next = shape.subtract(rod); shape.delete(); shape = next; }
        piece(`${i},${k}`, shape, base(k, a0 + theta / 2));
      }
      if (rod) { piece(`c,${k}`, level.intersect(rod), base(k, null)); rod.delete(); }
      level.delete();
    }
    for (let k = 0; k < levels; k++) {
      for (let i = 0; i < n; i++) {
        const a0 = start + i * theta, a1 = a0 + theta, here = `${i},${k}`;
        const ahead = dir(a1);
        join(here, `${(i + 1) % n},${k}`, flatJoint(centre(0), dir(a1, Math.PI / 2), (p) => [0, 1, 2].reduce((s, q) => s + (p[q]! - (q === a ? 0 : middle[q]!)) * ahead[q]!, 0) > -1e-3));
        if (k + 1 < levels) join(here, `${i},${k + 1}`, flatJoint(centre(edges[a]![k + 1]!), way));
        if (core > 0) join(`c,${k}`, here, roundJoint(a, middle, core, a0 + theta / 2, theta / 2), "to");
      }
      if (core > 0 && k + 1 < levels) join(`c,${k}`, `c,${k + 1}`, flatJoint(centre(edges[a]![k + 1]!), way));
    }
  } else {
    const count = cuts.map((c) => c.length + 1) as [number, number, number];
    tooMany(count[0] * count[1] * count[2]);
    const every = (fn: (at: number[]) => void): void => { for (let i = 0; i < count[0]; i++) for (let j = 0; j < count[1]; j++) for (let k = 0; k < count[2]; k++) fn([i, j, k]); };
    every((at) => {
      let shape = body.translate([0, 0, 0]);
      for (let a = 0; a < 3; a++) {
        const way = [0, 0, 0];
        way[a] = 1;
        for (const [n, d] of [[way, edges[a]![at[a]!]!], [way.map((x) => -x), -edges[a]![at[a]! + 1]!]] as const) { const next = beyond(shape, n as number[], d); shape.delete(); shape = next; }
      }
      piece(at.join(), shape, at.map((v, a) => (a === 0 ? size[0]! + 20 + v * spread : (v - (count[a]! - 1) / 2) * spread)));
    });
    every((at) => {
      for (let a = 0; a < 3; a++) {
        const o = [0, 0, 0];
        o[a] = edges[a]![at[a]! + 1]!;
        join(at.join(), at.map((x, q) => (q === a ? x + 1 : x)).join(), flatJoint(o, [0, 1, 2].map((q) => (q === a ? 1 : 0))));
      }
    });
  }

  const meshes = new Map<Cell, { vertices: Float32Array; triangles: Uint32Array }>();
  const meshOf = (c: Cell): { vertices: Float32Array; triangles: Uint32Array } => {
    let had = meshes.get(c);
    if (!had) { const m = c.shape.getMesh(); meshes.set(c, (had = { vertices: m.vertProperties, triangles: m.triVerts })); }
    return had;
  };
  const solidRound = (p: number[], d: number[], room: number, depth: number): boolean => {
    const probe = cylinder({ r: room, from: p.map((x, k) => x - d[k]! * depth), d, len: 2 * depth }, op.id, surfaces);
    const inside = probe.intersect(body);
    const ok = inside.volume() >= MATERIAL * probe.volume();
    inside.delete(); probe.delete();
    return ok;
  };
  const { placed, used, unkeyed } = placeDowels(joins, op.dowel as Dowel | undefined, { meshOf, solidRound, trials: [40, 80] });
  const pieces = [...cells.values()].flatMap((c) => {
    let shape = c.shape;
    for (const h of c.holes) { const tool = cylinder(h, op.id, surfaces), next = shape.subtract(tool); tool.delete(); shape.delete(); shape = next; }
    return lumps(shape).map((p) => { const moved = p.translate(c.move as Vec); p.delete(); return moved; });
  });
  const loose = Math.max(0, strokes - used.size);
  const notes = [...(unkeyed ? [`joints with no dowel: ${unkeyed}`] : []), ...(loose > 0 ? [`lines that cut nothing: ${loose}`] : [])];
  return { pieces: [...pieces, ...placed.map((p) => cylinder(p, op.id, surfaces))], ...(notes.length ? { note: notes.join("; ") } : {}) };
}

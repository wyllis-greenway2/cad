// A mesh body's solid (a Manifold) made from plain triangles, and described as the plain data a kernel answer carries (`dec_mesh_bodies`).
import type { Manifold } from "../../../../vendor/manifold/manifold.js";
import type { KernelFace, KernelResult, Vec } from "../adapter.ts";
import { meshLibrary } from "./lib.ts";

/** Which surface a triangle belongs to, kept through every boolean by Manifold's original ids: an imported skin, or a face of a tool (`op`: the step that made it). */
export interface Surface { kind: "mesh" | "tool"; op: string }
export type Surfaces = Map<number, Surface>;

export interface Plain { vertices: ArrayLike<number>; triangles: ArrayLike<number> }

/** Corners at one place joined (to 1e-5 mm) and triangles with two corners in one place dropped. `faces` gives each triangle a number that is kept with it. */
export function welded(mesh: Plain, faces?: ArrayLike<number>): { vertices: Float32Array; triangles: Uint32Array; faces: Uint32Array } {
  const at = new Map<string, number>(), verts: number[] = [], map = new Uint32Array(mesh.vertices.length / 3);
  for (let i = 0; i < map.length; i++) {
    const x = mesh.vertices[3 * i]!, y = mesh.vertices[3 * i + 1]!, z = mesh.vertices[3 * i + 2]!;
    const k = `${Math.round(x * 1e5)},${Math.round(y * 1e5)},${Math.round(z * 1e5)}`;
    let n = at.get(k);
    if (n === undefined) { at.set(k, (n = verts.length / 3)); verts.push(x, y, z); }
    map[i] = n;
  }
  const tris: number[] = [], kept: number[] = [];
  for (let t = 0; t < mesh.triangles.length / 3; t++) {
    const a = map[mesh.triangles[3 * t]!]!, b = map[mesh.triangles[3 * t + 1]!]!, c = map[mesh.triangles[3 * t + 2]!]!;
    if (a === b || b === c || a === c) continue;
    tris.push(a, b, c);
    kept.push(faces?.[t] ?? 0);
  }
  return { vertices: new Float32Array(verts), triangles: new Uint32Array(tris), faces: new Uint32Array(kept) };
}

/** A closed mesh as a solid whose triangles carry `surface`. Throws when it does not close up. */
export function solidFrom(mesh: Plain, surface: Surface, surfaces: Surfaces, faces?: ArrayLike<number>): Manifold {
  const { Manifold, Mesh } = meshLibrary();
  const w = welded(mesh, faces);
  const id = Manifold.reserveIDs(1);
  surfaces.set(id, surface);
  const given = new Mesh({ numProp: 3, vertProperties: w.vertices, triVerts: w.triangles, runIndex: new Uint32Array([0, w.triangles.length]), runOriginalID: new Uint32Array([id]), ...(faces ? { faceID: w.faces } : {}) });
  let made: Manifold;
  try { made = Manifold.ofMesh(given); } catch { throw new Error("this mesh does not close up into a solid: repair it first (the file doctor, or a mesh program)"); }
  if (made.status() !== "NoError" || made.isEmpty()) { made.delete(); throw new Error("this mesh does not close up into a solid: repair it first (the file doctor, or a mesh program)"); }
  return made;
}

/** The corners of a tool moved out by `by` mm from each face that meets there, so that a tool drawn flush with a face of the body does not leave a skin on it. */
export function stoodOff(mesh: Plain, faces: ArrayLike<number>, by: number): Plain {
  const w = welded(mesh, faces);
  const normals = new Map<string, number[]>();
  for (let t = 0; t < w.triangles.length / 3; t++) {
    const [a, b, c] = [0, 1, 2].map((k) => w.triangles[3 * t + k]!) as [number, number, number];
    const n = normalOf(w.vertices, a, b, c);
    for (const v of [a, b, c]) normals.set(`${v}:${w.faces[t]}`, [...(normals.get(`${v}:${w.faces[t]}`) ?? [0, 0, 0])].map((x, i) => x + n[i]!));
  }
  const moved = new Float32Array(w.vertices);
  for (const [key, n] of normals) {
    const v = Number(key.split(":")[0]), l = Math.hypot(n[0]!, n[1]!, n[2]!) || 1;
    for (let i = 0; i < 3; i++) moved[3 * v + i]! += (n[i]! / l) * by;
  }
  return { vertices: moved, triangles: w.triangles };
}

/** The normal of a triangle, its length twice the area. */
function normalOf(v: ArrayLike<number>, a: number, b: number, c: number): [number, number, number] {
  const ux = v[3 * b]! - v[3 * a]!, uy = v[3 * b + 1]! - v[3 * a + 1]!, uz = v[3 * b + 2]! - v[3 * a + 2]!;
  const wx = v[3 * c]! - v[3 * a]!, wy = v[3 * c + 1]! - v[3 * a + 1]!, wz = v[3 * c + 2]! - v[3 * a + 2]!;
  return [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx];
}

export function boxOf(solids: readonly Manifold[]): { min: Vec; max: Vec } | null {
  if (!solids.length) return null;
  const boxes = solids.map((s) => s.boundingBox());
  return { min: [0, 1, 2].map((i) => Math.min(...boxes.map((b) => b.min[i]!))) as Vec, max: [0, 1, 2].map((i) => Math.max(...boxes.map((b) => b.max[i]!))) as Vec };
}

export interface Described { vertices: Float32Array; normals: Float32Array; triangles: Uint32Array; sharp: Float32Array; faces: KernelFace[]; volume: number; min: Vec; max: Vec }

const CREASE = Math.cos((40 * Math.PI) / 180);
const described = new WeakMap<Manifold, Described>();

/** A solid as the answer carries a body: triangles grouped by the face they came from, normals smooth inside a face except over a crease, lines where two faces meet. */
export function describe(solid: Manifold, surfaces: Surfaces): Described {
  const had = described.get(solid);
  if (had) return had;
  const m = solid.getMesh();
  const stride = m.numProp, count = m.triVerts.length / 3;
  const groups = new Map<string, { surface: Surface; tris: number[] }>();
  for (let r = 0; r < m.runOriginalID.length; r++) {
    const surface = surfaces.get(m.runOriginalID[r]!) ?? { kind: "tool" as const, op: "" }; // (a face a plane cut made has no record: it is flat, a face of its own)
    for (let t = m.runIndex[r]! / 3; t < m.runIndex[r + 1]! / 3; t++) {
      // an imported skin is one face; a tool's faces are told apart by the number each was given
      const key = surface.kind === "mesh" ? "mesh" : `${m.runOriginalID[r]}:${m.faceID[t]}`;
      let g = groups.get(key);
      if (!g) groups.set(key, (g = { surface, tris: [] }));
      g.tris.push(t);
    }
  }
  const pos = new Float32Array((m.vertProperties.length / stride) * 3);
  for (let i = 0; i < pos.length / 3; i++) for (let k = 0; k < 3; k++) pos[3 * i + k] = m.vertProperties[stride * i + k]!;

  const outPos: number[] = [], outNormal: number[] = [];
  const triangles = new Uint32Array(count * 3);
  const faces: KernelFace[] = [];
  const edgeGroup = new Map<number, number>(), sharp: number[] = [];
  const span = pos.length / 3;
  let at = 0;
  [...groups.values()].forEach((g, gi) => {
    const start = at;
    const clusters = new Map<number, { n: number[]; out: number }[]>();
    const lo: Vec = [Infinity, Infinity, Infinity], hi: Vec = [-Infinity, -Infinity, -Infinity];
    let flat: number[] | null = null, isFlat = true, d = 0;
    for (const t of g.tris) {
      const c = [0, 1, 2].map((k) => m.triVerts[3 * t + k]!) as [number, number, number];
      const n = normalOf(pos, ...c), l = Math.hypot(...n) || 1, unit = [n[0] / l, n[1] / l, n[2] / l];
      if (l > 1e-9) {
        if (!flat) { flat = unit; d = unit[0]! * pos[3 * c[0]]! + unit[1]! * pos[3 * c[0] + 1]! + unit[2]! * pos[3 * c[0] + 2]!; }
        else if (unit[0]! * flat[0]! + unit[1]! * flat[1]! + unit[2]! * flat[2]! < 1 - 1e-6) isFlat = false;
      }
      for (const v of c) {
        let list = clusters.get(v);
        if (!list) clusters.set(v, (list = []));
        let into = list.find((q) => (q.n[0]! * unit[0]! + q.n[1]! * unit[1]! + q.n[2]! * unit[2]!) / (Math.hypot(q.n[0]!, q.n[1]!, q.n[2]!) || 1) > CREASE);
        if (!into) {
          list.push((into = { n: [0, 0, 0], out: outPos.length / 3 }));
          outPos.push(pos[3 * v]!, pos[3 * v + 1]!, pos[3 * v + 2]!);
          outNormal.push(0, 0, 0);
          for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k]!, pos[3 * v + k]!); hi[k] = Math.max(hi[k]!, pos[3 * v + k]!); }
        }
        for (let k = 0; k < 3; k++) { into.n[k]! += n[k]!; outNormal[3 * into.out + k]! += n[k]!; }
        triangles[at++] = into.out;
      }
      for (let k = 0; k < 3; k++) {
        const a = c[k]!, b = c[(k + 1) % 3]!, key = a < b ? a * span + b : b * span + a;
        const other = edgeGroup.get(key);
        if (other === undefined) edgeGroup.set(key, gi);
        else if (other !== gi) sharp.push(pos[3 * a]!, pos[3 * a + 1]!, pos[3 * a + 2]!, pos[3 * b]!, pos[3 * b + 1]!, pos[3 * b + 2]!);
      }
    }
    if (g.surface.kind === "tool" && isFlat && flat) faces.push({ start, count: at - start, n: flat as unknown as Vec, d });
    else faces.push({ start, count: at - start, type: "surf", surface: g.surface.kind === "mesh" ? "mesh" : "cut", lo, hi });
  });
  const normals = new Float32Array(outNormal.length);
  for (let i = 0; i < normals.length; i += 3) {
    const l = Math.hypot(outNormal[i]!, outNormal[i + 1]!, outNormal[i + 2]!) || 1;
    for (let k = 0; k < 3; k++) normals[i + k] = outNormal[i + k]! / l;
  }
  const box = solid.boundingBox();
  const out: Described = { vertices: new Float32Array(outPos), normals, triangles, sharp: new Float32Array(sharp), faces, volume: solid.volume(), min: [...box.min] as Vec, max: [...box.max] as Vec };
  described.set(solid, out);
  return out;
}

/** The mesh bodies as a kernel answer of their own, to be put beside the exact one. */
export function answerOf(bodies: readonly { id: string; solid: Manifold }[], surfaces: Surfaces): KernelResult {
  const parts = bodies.map((b) => ({ id: b.id, d: describe(b.solid, surfaces) }));
  const nV = parts.reduce((a, p) => a + p.d.vertices.length, 0), nT = parts.reduce((a, p) => a + p.d.triangles.length, 0), nS = parts.reduce((a, p) => a + p.d.sharp.length, 0);
  const mesh = { vertices: new Float32Array(nV), normals: new Float32Array(nV), triangles: new Uint32Array(nT), sharp: new Float32Array(nS), sharpDeg: 40 };
  const faces: KernelFace[] = [];
  let [vo, to, so] = [0, 0, 0];
  parts.forEach((p, body) => {
    mesh.vertices.set(p.d.vertices, vo); mesh.normals.set(p.d.normals, vo); mesh.sharp.set(p.d.sharp, so);
    for (let k = 0; k < p.d.triangles.length; k++) mesh.triangles[to + k] = p.d.triangles[k]! + vo / 3;
    for (const f of p.d.faces) faces.push({ ...f, start: f.start + to, body });
    vo += p.d.vertices.length; to += p.d.triangles.length; so += p.d.sharp.length;
  });
  const any = parts.length > 0;
  return {
    ops: [], finalId: null, totalMs: 0,
    volume: any ? parts.reduce((a, p) => a + p.d.volume, 0) : null,
    bbox: boxOf(bodies.map((b) => b.solid)),
    bodies: any ? parts.map((p) => ({ id: p.id, min: p.d.min, max: p.d.max, volume: p.d.volume })) : null,
    mesh: any ? mesh : null,
    faces: any ? faces : null,
    edges: any ? [] : null,
    vertices: any ? [] : null,
  };
}

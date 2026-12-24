// The adjusted surface of a mesh, for showing and measuring a clearance (`dec_clearance_tool`): every face moves along its outward normal by its own amount, and a point shared by faces goes where all of
// their moved surfaces meet (exact where flat faces meet and where a round wall meets a flat end square on; a face with no amount stays). It works on the triangles, not the exact body: the model is never changed.
import type { Vec3 as V3 } from "../math/vec.ts";

/** two normals nearer than this (1 - cosine, about 8 degrees) are one surface: where a round runs smoothly into a flat face, the triangles' normals differ by part of a facet */
const SAME_NORMAL = 0.01;

export interface Surface {
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint32Array;
  faces: readonly { start: number; count: number }[];
}

const at = (a: Float32Array, i: number): V3 => [a[3 * i]!, a[3 * i + 1]!, a[3 * i + 2]!];
/** points nearer than this (mm) are one point: the faces of a body share the points of their edges */
const WELD = 1e3;
const placeKey = (p: V3): string => `${Math.round(p[0] * WELD)},${Math.round(p[1] * WELD)},${Math.round(p[2] * WELD)}`;
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** A surface from faces given as loose triangles (flat xyz, wound outward, as a face part of the scene keeps them): points of one face at one place are one point, so a round face has one normal there. */
export function surfaceOf(faces: readonly (readonly number[])[]): Surface {
  const positions: number[] = [], normals: number[] = [], indices: number[] = [], ranges: { start: number; count: number }[] = [];
  for (const mesh of faces) {
    const own = new Map<string, number>();
    const start = indices.length;
    for (let i = 0; i + 8 < mesh.length; i += 9) {
      const p = [0, 1, 2].map((k) => [mesh[i + 3 * k]!, mesh[i + 3 * k + 1]!, mesh[i + 3 * k + 2]!] as unknown as V3);
      const u = [0, 1, 2].map((j) => p[1]![j]! - p[0]![j]!), v = [0, 1, 2].map((j) => p[2]![j]! - p[0]![j]!);
      const n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
      for (const q of p) {
        const key = placeKey(q);
        let at0 = own.get(key);
        if (at0 === undefined) { at0 = positions.length / 3; own.set(key, at0); positions.push(...q); normals.push(0, 0, 0); }
        for (let j = 0; j < 3; j++) normals[3 * at0 + j] = normals[3 * at0 + j]! + n[j]!;
        indices.push(at0);
      }
    }
    ranges.push({ start, count: indices.length - start });
  }
  for (let i = 0; i < normals.length; i += 3) {
    const len = Math.hypot(normals[i]!, normals[i + 1]!, normals[i + 2]!) || 1;
    for (let j = 0; j < 3; j++) normals[i + j] = normals[i + j]! / len;
  }
  return { positions: new Float32Array(positions), normals: new Float32Array(normals), indices: Uint32Array.from(indices), faces: ranges };
}

/** the smallest move δ with n·δ = d for every surface through a point */
function meet(planes: readonly { n: V3; d: number }[]): V3 {
  // least squares, held near nothing where the surfaces leave a direction free
  const A = [
      [1e-7, 0, 0],
      [0, 1e-7, 0],
      [0, 0, 1e-7],
    ],
    b = [0, 0, 0];
  for (const { n, d } of planes)
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) A[i]![j] = A[i]![j]! + n[i]! * n[j]!;
      b[i] = b[i]! + n[i]! * d;
    }
  const det = (M: number[][]) =>
    M[0]![0]! * (M[1]![1]! * M[2]![2]! - M[1]![2]! * M[2]![1]!) -
    M[0]![1]! * (M[1]![0]! * M[2]![2]! - M[1]![2]! * M[2]![0]!) +
    M[0]![2]! * (M[1]![0]! * M[2]![1]! - M[1]![1]! * M[2]![0]!);
  const D = det(A);
  const x = [0, 1, 2].map((c) => det(A.map((row, i) => row.map((v, j) => (j === c ? b[i]! : v)))) / D) as unknown as V3;
  // two surfaces that nearly touch along their length would send the point far off: it is held within four times the largest amount
  const most = 4 * Math.max(...planes.map((p) => Math.abs(p.d))),
    len = Math.hypot(...x);
  return len > most ? [(x[0] * most) / len, (x[1] * most) / len, (x[2] * most) / len] : x;
}

/** the mesh's points with each face moved by `amounts[face]` (mm along its outward normal; missing: 0) */
export function adjusted(m: Surface, amounts: readonly number[]): Float32Array {
  const normals = m.normals,
    places = new Map<string, { points: Set<number>; planes: { n: V3; d: number }[] }>();
  m.faces.forEach((f, fi) => {
    const d = amounts[fi] ?? 0;
    for (let k = f.start; k < f.start + f.count; k++) {
      const v = m.indices[k]!,
        key = placeKey(at(m.positions, v)),
        place = places.get(key) ?? { points: new Set<number>(), planes: [] };
      places.set(key, place);
      place.points.add(v);
      const n = at(normals, v),
        same = place.planes.find((p) => dot(p.n, n) > 1 - SAME_NORMAL);
      // surfaces that run into each other smoothly are one surface here; the one that moves says how far
      if (!same) place.planes.push({ n, d });
      else if (Math.abs(d) > Math.abs(same.d)) same.d = d;
    }
  });
  const out = new Float32Array(m.positions);
  for (const { points, planes } of places.values()) {
    if (planes.every((p) => p.d === 0)) continue;
    const move = meet(planes);
    for (const v of points) for (let j = 0; j < 3; j++) out[3 * v + j] = out[3 * v + j]! + move[j]!;
  }
  return out;
}

/** The ghost of one face: a little body between the true surface and the moved one (both skins and the rim), as loose triangles, and the moved rim as pairs of points. */
export function ghostOf(m: Surface, moved: Float32Array, face: { start: number; count: number }): { triangles: Float32Array; lines: Float32Array } {
  const tris: number[] = [],
    lines: number[] = [],
    edges = new Map<string, { a: number; b: number; used: number }>();
  for (let k = face.start; k < face.start + face.count; k += 3) {
    const t = [m.indices[k]!, m.indices[k + 1]!, m.indices[k + 2]!] as const;
    for (const from of moved === m.positions ? [moved] : [m.positions, moved]) for (const i of t) tris.push(...at(from, i));
    for (let j = 0; j < 3; j++) {
      const a = t[j]!,
        b = t[(j + 1) % 3]!,
        ka = placeKey(at(m.positions, a)),
        kb = placeKey(at(m.positions, b)),
        key = ka < kb ? `${ka};${kb}` : `${kb};${ka}`,
        e = edges.get(key);
      if (ka === kb) continue;
      if (e) e.used++;
      else edges.set(key, { a, b, used: 1 });
    }
  }
  for (const e of edges.values()) {
    if (e.used !== 1) continue; // (inside the face, or the seam of a round wall)
    const a = at(m.positions, e.a),
      b = at(m.positions, e.b),
      a2 = at(moved, e.a),
      b2 = at(moved, e.b);
    tris.push(...a, ...b, ...b2, ...a, ...b2, ...a2);
    lines.push(...a2, ...b2);
  }
  return { triangles: new Float32Array(tris), lines: new Float32Array(lines) };
}

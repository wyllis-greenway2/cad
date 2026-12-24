// The surfaces beside a pulled or pushed face (`dec_tool_preview`, `dec_one_pull_push`): the pull repositions the face's surface and the faces beside it are carried on until they meet it, so the new outline of the face is where
// its moved plane meets each neighbouring surface, not a straight slide of the old outline. A neighbour that is a plane or a cylinder is known exactly (the kernel's face list says which and where), so the tool's wall is drawn on it.
// Pure: the picture of the body as it was, the kernel's faces and the face's outline in; for each point of the outline the surfaces beside it, and where it goes for a height along the pull.
import type { Vec3 } from "../math/vec.ts";

export type Surface = { kind: "plane"; n: Vec3; d: number } | { kind: "cyl"; axis: 0 | 1 | 2; c: Vec3; r: number };

/** The part of the kernel's picture this reads (the faces are ranges of the picture's triangle indices). */
export interface Picture { vertices: Float32Array; triangles: Uint32Array }
export interface FaceRecord { start: number; count: number; ranges?: { start: number; count: number }[]; type?: string; n?: number[]; d?: number; axis?: number; center?: number[]; radius?: number; axisOf?: { axis: number; center: number[] }; surface?: string }

const KEY = 1e3;
const keyOf = (x: number, y: number, z: number): string => `${Math.round(x * KEY)},${Math.round(y * KEY)},${Math.round(z * KEY)}`;

/** The plane or cylinder a face of the kernel lies on; null for any other surface. */
export function surfaceOf(f: FaceRecord): Surface | null {
  if (!f.type && f.n && f.d !== undefined && f.n.length === 3) return { kind: "plane", n: [f.n[0]!, f.n[1]!, f.n[2]!], d: f.d };
  if (f.type === "cyl" && f.axis !== undefined && f.center && f.radius) return { kind: "cyl", axis: f.axis as 0 | 1 | 2, c: [f.center[0]!, f.center[1]!, f.center[2]!], r: f.radius };
  if (f.type === "surf" && f.surface === "CYLINDRE" && f.axisOf && f.radius) return { kind: "cyl", axis: f.axisOf.axis as 0 | 1 | 2, c: [f.axisOf.center[0]!, f.axisOf.center[1]!, f.axisOf.center[2]!], r: f.radius };
  return null;
}

const value = (s: Surface, q: Vec3): number => {
  if (s.kind === "plane") return s.n[0] * q[0] + s.n[1] * q[1] + s.n[2] * q[2] - s.d;
  const w = [q[0] - s.c[0], q[1] - s.c[1], q[2] - s.c[2]]; w[s.axis] = 0;
  return Math.hypot(w[0]!, w[1]!, w[2]!) - s.r;
};
const gradient = (s: Surface, q: Vec3): Vec3 => {
  if (s.kind === "plane") return s.n;
  const w = [q[0] - s.c[0], q[1] - s.c[1], q[2] - s.c[2]]; w[s.axis] = 0;
  const l = Math.hypot(w[0]!, w[1]!, w[2]!);
  return l < 1e-9 ? [0, 0, 0] : [w[0]! / l, w[1]! / l, w[2]! / l];
};

/** Where `q` goes along the unit direction `u` to lie on `s` (the nearest way; a cylinder that is never reached is touched at its nearest). */
function along(s: Surface, q: Vec3, u: Vec3): Vec3 {
  if (s.kind === "plane") {
    const den = s.n[0] * u[0] + s.n[1] * u[1] + s.n[2] * u[2];
    if (Math.abs(den) < 1e-6) return q;
    const l = -value(s, q) / den;
    return [q[0] + u[0] * l, q[1] + u[1] * l, q[2] + u[2] * l];
  }
  const w = [q[0] - s.c[0], q[1] - s.c[1], q[2] - s.c[2]], o = [u[0], u[1], u[2]];
  w[s.axis] = 0; o[s.axis] = 0;
  const a = o[0]! * o[0]! + o[1]! * o[1]! + o[2]! * o[2]!;
  if (a < 1e-12) return q;
  // a direction that runs mostly along the cylinder's axis reaches its wall only far away, if at all (the foot of a round that ends on the wall: `model_97`'s spike, `in_2534`): the point goes across the axis instead, the way that does change its distance from it
  if (a < 0.25) { const k = 1 / Math.sqrt(a); return along(s, q, [o[0]! * k, o[1]! * k, o[2]! * k]); }
  const b = 2 * (w[0]! * o[0]! + w[1]! * o[1]! + w[2]! * o[2]!), cc = w[0]! * w[0]! + w[1]! * w[1]! + w[2]! * w[2]! - s.r * s.r;
  const disc = b * b - 4 * a * cc;
  const l = disc < 0 ? -b / (2 * a) : (() => { const [r1, r2] = [(-b - Math.sqrt(disc)) / (2 * a), (-b + Math.sqrt(disc)) / (2 * a)]; return Math.abs(r1) <= Math.abs(r2) ? r1 : r2; })();
  return [q[0] + u[0] * l, q[1] + u[1] * l, q[2] + u[2] * l];
}

/**
 * The outline point `p` of a face, moved to height `h` along the pull `n` and onto the surfaces `ss` beside it: with one it goes out (or in) along `out` to meet it; with two it is where the moved plane meets both (Newton in
 * the plane from the straight move). The plain move along `n` when there are none.
 */
export function surfacePoint(p: Vec3, h: number, n: Vec3, out: Vec3, ss: readonly Surface[]): Vec3 {
  const q0: Vec3 = [p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h];
  if (!ss.length || h === 0) return q0;
  if (ss.length === 1) {
    const s0 = ss[0]!;
    // a pull across a cylinder's axis: a point of the outline on its wall keeps its height along the axis and goes round the wall (the rim of a round carried with the face is the same curve moved, `in_2534`), whichever way the outline faces there
    if (s0.kind === "cyl" && Math.abs(n[s0.axis]!) < 1e-3) {
      const o = [out[0], out[1], out[2]]; o[s0.axis] = 0;
      const l = Math.hypot(o[0]!, o[1]!, o[2]!);
      // past the cylinder's side there is no place on its wall at this height along the pull (a round whose foot has run off the body, `in_2546`): the point stays on the wall, at the place nearest to where it would be, and nothing stands out of the body
      const w = [q0[0] - s0.c[0], q0[1] - s0.c[1], q0[2] - s0.c[2]]; w[s0.axis] = 0;
      const acr = l > 1e-6 ? (w[0]! * o[0]! + w[1]! * o[1]! + w[2]! * o[2]!) / l : 0, off2 = w[0]! * w[0]! + w[1]! * w[1]! + w[2]! * w[2]! - acr * acr;
      if (off2 > s0.r * s0.r) { const k = s0.r / Math.hypot(w[0]!, w[1]!, w[2]!); const p3 = [s0.c[0] + w[0]! * k, s0.c[1] + w[1]! * k, s0.c[2] + w[2]! * k]; p3[s0.axis] = q0[s0.axis]!; return [p3[0]!, p3[1]!, p3[2]!]; }
      if (l > 1e-6) return along(s0, q0, [o[0]! / l, o[1]! / l, o[2]! / l]);
    }
    return along(s0, q0, out);
  }
  const ref: Vec3 = Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const e1r: Vec3 = [n[1] * ref[2] - n[2] * ref[1], n[2] * ref[0] - n[0] * ref[2], n[0] * ref[1] - n[1] * ref[0]];
  const l1 = Math.hypot(...e1r), e1: Vec3 = [e1r[0] / l1, e1r[1] / l1, e1r[2] / l1];
  const e2: Vec3 = [n[1] * e1[2] - n[2] * e1[1], n[2] * e1[0] - n[0] * e1[2], n[0] * e1[1] - n[1] * e1[0]];
  const [sa, sb] = [ss[0]!, ss[1]!];
  let q = q0;
  for (let it = 0; it < 16; it++) {
    const [fa, fb] = [value(sa, q), value(sb, q)];
    if (Math.abs(fa) < 1e-7 && Math.abs(fb) < 1e-7) return q;
    const [ga, gb] = [gradient(sa, q), gradient(sb, q)];
    const [a11, a12, a21, a22] = [ga[0] * e1[0] + ga[1] * e1[1] + ga[2] * e1[2], ga[0] * e2[0] + ga[1] * e2[1] + ga[2] * e2[2], gb[0] * e1[0] + gb[1] * e1[1] + gb[2] * e1[2], gb[0] * e2[0] + gb[1] * e2[1] + gb[2] * e2[2]];
    const det = a11 * a22 - a12 * a21;
    if (Math.abs(det) < 1e-9) break;
    const [x, y] = [(-fa * a22 + fb * a12) / det, (-fb * a11 + fa * a21) / det];
    q = [q[0] + e1[0] * x + e2[0] * y, q[1] + e1[1] * x + e2[1] * y, q[2] + e1[2] * x + e2[2] * y];
  }
  return Math.abs(value(sa, q)) < 1e-4 && Math.abs(value(sb, q)) < 1e-4 ? q : along(sa, q0, out); // (no meeting found: the nearer surface alone)
}

const memo = new WeakMap<object, { edges: Map<string, number[]>; faceOf: Int32Array }>();
function indexOf(mesh: Picture, faces: readonly FaceRecord[]): { edges: Map<string, number[]>; faceOf: Int32Array } {
  const hit = memo.get(faces);
  if (hit) return hit;
  const v = mesh.vertices, t = mesh.triangles;
  const keys: string[] = new Array(v.length / 3);
  const kk = (i: number): string => (keys[i] ??= keyOf(v[3 * i]!, v[3 * i + 1]!, v[3 * i + 2]!));
  const edges = new Map<string, number[]>();
  for (let k = 0; k + 2 < t.length; k += 3) for (let j = 0; j < 3; j++) {
    const [a, b] = [kk(t[k + j]!), kk(t[k + (j + 1) % 3]!)];
    const e = a < b ? `${a}|${b}` : `${b}|${a}`;
    const list = edges.get(e);
    if (list) list.push(k / 3); else edges.set(e, [k / 3]);
  }
  const faceOf = new Int32Array(t.length / 3).fill(-1);
  faces.forEach((f, fi) => { for (const r of f.ranges ?? [{ start: f.start, count: f.count }]) for (let i = r.start; i < r.start + r.count; i += 3) faceOf[i / 3] = fi; });
  const out = { edges, faceOf };
  memo.set(faces, out);
  return out;
}

/**
 * For each point of a face's outline (`pts`, flat xyz, `edges` its directed outline sides as point indices), the surfaces of the faces on the other side of its sides, in the picture of the body as it was. A point has up to two (a
 * corner); a side whose neighbour is not a plane or a cylinder gives none.
 */
export function neighbourSurfaces(mesh: Picture, faces: readonly FaceRecord[], pts: readonly number[], edges: readonly (readonly [number, number])[]): Surface[][] {
  const { edges: at, faceOf } = indexOf(mesh, faces);
  const t = mesh.triangles, v = mesh.vertices;
  const N = pts.length / 3;
  const ptKeys = pts.length ? Array.from({ length: N }, (_, i) => keyOf(pts[3 * i]!, pts[3 * i + 1]!, pts[3 * i + 2]!)) : [];
  const mine = new Set(ptKeys);
  const out: Surface[][] = Array.from({ length: N }, () => []);
  const seen: Set<number>[] = Array.from({ length: N }, () => new Set<number>());
  for (const [a, c] of edges) {
    const [ka, kc] = [ptKeys[a]!, ptKeys[c]!];
    const list = at.get(ka < kc ? `${ka}|${kc}` : `${kc}|${ka}`);
    if (!list) continue;
    for (const tri of list) {
      const third = [t[3 * tri]!, t[3 * tri + 1]!, t[3 * tri + 2]!].map((i) => keyOf(v[3 * i]!, v[3 * i + 1]!, v[3 * i + 2]!)).find((q) => q !== ka && q !== kc);
      if (third === undefined || mine.has(third)) continue; // (a triangle of the face itself, or of what it carries)
      const fi = faceOf[tri]!;
      const s = fi >= 0 ? surfaceOf(faces[fi]!) : null;
      if (!s) continue;
      for (const p of [a, c]) if (!seen[p]!.has(fi)) { seen[p]!.add(fi); out[p]!.push(s); }
      break;
    }
  }
  return out;
}

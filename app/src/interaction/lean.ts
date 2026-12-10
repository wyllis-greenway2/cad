// Where a wall beside a pulled or pushed face leans (`dec_tool_preview`, `in_2444`): the tool is a prism standing on the face, and a wall that is not square to the face goes on in its own direction.
// The face is found in the body's picture as it was before the step, by its shape (a footprint box and a plane); that is used only to read the walls' directions, so a face that is not found just gives a straight prism.
// Pure: the picture and the face in, the direction at each point of the face's outline out.
import type { Vec3 } from "../math/vec.ts";

export interface DrawnMesh { vertices: Float32Array; normals: Float32Array; triangles: Uint32Array }

const KEY = 1e3; // (a position as it is told apart: a thousandth of a millimetre)
const keyOf = (x: number, y: number, z: number): string => `${Math.round(x * KEY)},${Math.round(y * KEY)},${Math.round(z * KEY)}`;

/** The vertices of the mesh at the same places as `seed` (the vertex index list): a face's points are doubled in the neighbouring faces' vertices, and all of them move. */
function sharing(mesh: DrawnMesh, seed: readonly number[]): Int32Array {
  const v = mesh.vertices;
  const at = new Set<string>();
  for (const i of seed) at.add(keyOf(v[3 * i]!, v[3 * i + 1]!, v[3 * i + 2]!));
  const out: number[] = [];
  for (let i = 0; i < v.length / 3; i++) if (at.has(keyOf(v[3 * i]!, v[3 * i + 1]!, v[3 * i + 2]!))) out.push(i);
  return Int32Array.from(out);
}

/** The vertices of `group` split into the pieces their triangles join (a plane cut by a groove has two). */
function pieces(mesh: DrawnMesh, group: readonly number[]): number[][] {
  const part = new Map<number, number>();
  for (const i of group) part.set(i, i);
  const root = (i: number): number => { let r = i; while (part.get(r) !== r) r = part.get(r)!; part.set(i, r); return r; };
  const t = mesh.triangles;
  for (let k = 0; k + 2 < t.length; k += 3) {
    const ids = [t[k]!, t[k + 1]!, t[k + 2]!];
    if (!ids.every((i) => part.has(i))) continue;
    for (const i of ids.slice(1)) part.set(root(i), root(ids[0]!));
  }
  const out = new Map<number, number[]>();
  for (const i of group) (out.get(root(i)) ?? out.set(root(i), []).get(root(i))!).push(i);
  return [...out.values()];
}

/**
 * A flat face pulled or pushed (`face`: the triangles it had before the step, flat xyz; `n`: its outward normal). Found in the picture as the vertices that face the same way and stand in one plane over the same footprint; the picture may
 * be an earlier size of the same pull.
 */
export function flatStretch(mesh: DrawnMesh, face: readonly number[], n: Vec3, middle = true): { indices: Int32Array; slide: Float32Array | null } | null {
  if (face.length < 9) return null;
  // the footprint of a face: the box of its points as they lie over the plane (without their height along the normal). The picture may be tessellated differently from the scene's face (a rough picture has fewer points on a
  // round edge), so faces are told apart by that box and not by their points.
  const box = (pts: (i: number) => Vec3, count: number): number[] => {
    const out = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let i = 0; i < count; i++) {
      const [x, y, z] = pts(i);
      const h = x * n[0] + y * n[1] + z * n[2];
      const q = [x - n[0] * h, y - n[1] * h, z - n[2] * h];
      for (let k = 0; k < 3; k++) { out[k] = Math.min(out[k]!, q[k]!); out[3 + k] = Math.max(out[3 + k]!, q[k]!); }
    }
    return out;
  };
  const want = box((i) => [face[3 * i]!, face[3 * i + 1]!, face[3 * i + 2]!], face.length / 3);
  const size = Math.max(...[0, 1, 2].map((k) => want[3 + k]! - want[k]!));
  const tol = Math.max(0.05, 0.02 * size); // (a round edge drawn as a polygon is short of the true circle by a hundredth of its radius or so, and the scene and the picture do not use the same polygon)
  const d0 = face[0]! * n[0] + face[1]! * n[1] + face[2]! * n[2];
  const v = mesh.vertices, nr = mesh.normals;
  const groups = new Map<number, number[]>(); // (by height along the normal, a thousandth of a millimetre)
  for (let i = 0; i < v.length / 3; i++) {
    if (nr[3 * i]! * n[0] + nr[3 * i + 1]! * n[1] + nr[3 * i + 2]! * n[2] < 0.999) continue;
    const h = Math.round((v[3 * i]! * n[0] + v[3 * i + 1]! * n[1] + v[3 * i + 2]! * n[2]) * KEY);
    (groups.get(h) ?? groups.set(h, []).get(h)!).push(i);
  }
  let best: { h: number; seed: number[] } | null = null;
  const fits = (seed: number[]): boolean => { const got = box((i) => [v[3 * seed[i]!]!, v[3 * seed[i]! + 1]!, v[3 * seed[i]! + 2]!], seed.length); return !got.some((x, k) => Math.abs(x - want[k]!) > tol); };
  for (const [h, group] of groups) {
    // the face is the group, or, when the same plane holds several pieces (a groove across the face), the one piece of it whose triangles hold together
    const found = fits(group) ? [group] : pieces(mesh, group).filter(fits);
    for (const seed of found) if (!best || Math.abs(h / KEY - d0) < Math.abs(best.h / KEY - d0)) best = { h, seed };
  }
  if (!best && middle) {
    // (only for a face that was there before the step, a pushed or pulled one: the sketch of an extrude is not a face of the body, and the face over its middle is the body's own)
    // the picture's face may not be the shape the face had when the drag began (a pull out of a groove makes two strips into one face, a pull into a body makes a face smaller): then the face is the one of the same way that lies over the middle of
    // the face as it was, nearest the height it was at
    const mid = [0, 1, 2].map((k) => (want[k]! + want[3 + k]!) / 2);
    for (const [h, group] of groups) {
      const got = box((i) => [v[3 * group[i]!]!, v[3 * group[i]! + 1]!, v[3 * group[i]! + 2]!], group.length);
      if (!mid.every((x, k) => x >= got[k]! - tol && x <= got[3 + k]! + tol)) continue;
      if (!best || Math.abs(h / KEY - d0) < Math.abs(best.h / KEY - d0)) best = { h, seed: group };
    }
  }
  if (!best) return null;
  const moved = sharing(mesh, best.seed);
  return { indices: moved, slide: slideOf(mesh, moved, n) };
}

/**
 * Where each moved point goes for one unit along the pull. A point on a wall that is square to the pull goes along the pull, and the wall stretches. A wall that leans (the side of a prism whose corner is not square, a face at an angle) is a plane: its edge at the
 * moved point runs along the wall, and the point goes along that edge, so the wall stays in its plane and the face's rim slides along it, as the true surface does, instead of the wall's triangles being sheared. The edge is the one of the triangles
 * from the point to a point that stays that leans least from the pull (a wall's own edge, not its diagonal). Null when every point goes along the pull.
 */
function slideOf(mesh: DrawnMesh, moved: Int32Array, n: Vec3): Float32Array | null {
  const v = mesh.vertices, t = mesh.triangles;
  const key = (i: number): string => keyOf(v[3 * i]!, v[3 * i + 1]!, v[3 * i + 2]!);
  const movedKeys = new Set<string>();
  for (const i of moved) movedKeys.add(key(i));
  const best = new Map<string, { score: number; d: Vec3 }>();
  for (let k = 0; k + 2 < t.length; k += 3) {
    const ids = [t[k]!, t[k + 1]!, t[k + 2]!];
    const ks = ids.map(key), isMoved = ks.map((q) => movedKeys.has(q));
    for (let a = 0; a < 3; a++) {
      if (!isMoved[a]) continue;
      for (let b = 0; b < 3; b++) {
        if (isMoved[b]) continue;
        const e = [v[3 * ids[b]!]! - v[3 * ids[a]!]!, v[3 * ids[b]! + 1]! - v[3 * ids[a]! + 1]!, v[3 * ids[b]! + 2]! - v[3 * ids[a]! + 2]!];
        const len = Math.hypot(e[0]!, e[1]!, e[2]!);
        if (len < 1e-9) continue;
        const along = (e[0]! * n[0] + e[1]! * n[1] + e[2]! * n[2]) / len;
        const score = Math.abs(along);
        const cur = best.get(ks[a]!);
        if (score >= 0.2 && (!cur || score > cur.score)) { const sg = along < 0 ? -1 : 1; best.set(ks[a]!, { score, d: [(sg * e[0]!) / len / score, (sg * e[1]!) / len / score, (sg * e[2]!) / len / score] }); }
      }
    }
  }
  const out = new Float32Array(3 * moved.length);
  let differs = false;
  moved.forEach((i, q) => {
    const b = best.get(key(i));
    const d: Vec3 = b ? b.d : n;
    out[3 * q] = d[0]; out[3 * q + 1] = d[1]; out[3 * q + 2] = d[2];
    if (Math.hypot(d[0] - n[0], d[1] - n[1], d[2] - n[2]) > 1e-3) differs = true;
  });
  return differs ? out : null;
}

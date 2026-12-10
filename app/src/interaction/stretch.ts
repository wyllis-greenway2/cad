// The body's own picture moved while an operation is pending (`dec_arrow_ghost` rule 7, step one, `in_2385`): a pulled face and the points it shares with its neighbouring walls shift along the pull; a round wall's points go to the new radius.
// Nothing is drawn that is not the body: the picture on the screen is the kernel's last answer, with some of its points moved, so it looks like the model itself being edited and no old face or edge is left behind.
// Pure: the drawn mesh and what the operation acts on in, the points to move (and where the picture stands now, so the move is the rest of the way) out. Null when the change is not one of these exact ones (a neighbour that is not
// straight along the pull, a face that cannot be found in the picture): the old ghost is drawn then.
import type { Vec3 } from "../math/vec.ts";

export interface DrawnMesh { vertices: Float32Array; normals: Float32Array; triangles: Uint32Array }

/** What a frame hands the view: the points of the drawn mesh to move (by index) and how. `by` and `scale` are what is left to move from where the picture stands. */
export type Stretch =
  | { mesh: object; indices: Int32Array; mode: "shift"; n: Vec3; by: number; shown: number; /** the face's own points */ face: Int32Array; /** where a point goes for each unit of `by`, 3 numbers for each of `indices`: along the pull for most, along the wall's own edge for a point on a wall that is not square to the pull (null when all go along the pull) */ slide: Float32Array | null; /** the face has gone through the body: it is not drawn (there is no face there any more) */ through: boolean; /** it went through the whole body: nothing is drawn */ gone: boolean }
  | { mesh: object; indices: Int32Array; mode: "radial"; axis: 0 | 1 | 2; centre: Vec3; radius: number; shown: number };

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

/** Does every triangle that has some of its points among the moved and some not stand the way `ok` says (the faces beside the moved one)? A triangle with all its points moved is the moved face or a wall moving whole. */
function neighboursOk(mesh: DrawnMesh, moved: Int32Array, ok: (nx: number, ny: number, nz: number) => boolean): boolean {
  const flag = new Uint8Array(mesh.vertices.length / 3);
  for (const i of moved) flag[i] = 1;
  const t = mesh.triangles, nr = mesh.normals;
  for (let k = 0; k + 2 < t.length; k += 3) {
    const [a, b, c] = [t[k]!, t[k + 1]!, t[k + 2]!];
    const some = flag[a]! + flag[b]! + flag[c]!;
    if (some === 0 || some === 3) continue;
    if (!ok(nr[3 * a]!, nr[3 * a + 1]!, nr[3 * a + 2]!)) return false;
  }
  return true;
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
 * The points that follow a pulled face when its neighbours follow it: from the face's points, every triangle that is neither a wall (all its normals run along the plane) nor a flat face of the same plane (all its normals along the pull) is a slope (a chamfer's, a
 * round's), and all of its points go with the face, found again from those, until no slope is left touching. A wall is not entered: its points at the moved places move, its far end stays, so it stretches.
 */
function carried(mesh: DrawnMesh, moved: Int32Array, n: Vec3): Int32Array | null {
  const v = mesh.vertices, nr = mesh.normals, t = mesh.triangles;
  const dot = (i: number): number => Math.abs(nr[3 * i]! * n[0] + nr[3 * i + 1]! * n[1] + nr[3 * i + 2]! * n[2]);
  const at = new Set<string>();
  const add = (i: number): boolean => { const k = keyOf(v[3 * i]!, v[3 * i + 1]!, v[3 * i + 2]!); if (at.has(k)) return false; at.add(k); return true; };
  for (const i of moved) add(i);
  const slopes: number[] = [];
  for (let k = 0; k + 2 < t.length; k += 3) {
    const d = [dot(t[k]!), dot(t[k + 1]!), dot(t[k + 2]!)];
    if (d.every((x) => x < 1e-3) || d.every((x) => x >= 0.999)) continue; // (a wall, or a flat face across the pull)
    slopes.push(k);
  }
  let [lo, hi] = [Infinity, -Infinity];
  const taken = new Set<number>();
  for (let grew = true; grew;) {
    grew = false;
    for (const k of slopes) {
      if (taken.has(k)) continue;
      const ids = [t[k]!, t[k + 1]!, t[k + 2]!];
      if (!ids.some((i) => at.has(keyOf(v[3 * i]!, v[3 * i + 1]!, v[3 * i + 2]!)))) continue;
      taken.add(k);
      for (const i of ids) { lo = Math.min(lo, dot(i)); hi = Math.max(hi, dot(i)); if (add(i)) grew = true; }
    }
  }
  if (hi - lo > 0.05) return null; // (a chamfer leans one way all over, a plane or a cone: a surface that turns away as it goes, a hole's wall that the face runs into, stays where it is; the points of it at the face's edge are the only ones that move)
  const out: number[] = [];
  for (let i = 0; i < v.length / 3; i++) if (at.has(keyOf(v[3 * i]!, v[3 * i + 1]!, v[3 * i + 2]!))) out.push(i);
  return Int32Array.from(out);
}

/**
 * A flat face pulled or pushed (`face`: the triangles it had before the step, flat xyz; `n`: its outward normal). Found in the picture as the vertices that face the same way and stand in one plane over the same footprint; the picture may
 * be an earlier size of the same pull, so where it stands (`shown`, along `n` from the face before) is worked out from it.
 */
export function flatStretch(mesh: DrawnMesh, face: readonly number[], n: Vec3, carry = false, middle = true): { indices: Int32Array; slide: Float32Array | null; face: Int32Array; shown: number; from: number; floor: number | null; covers: boolean } | null {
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
  let moved = sharing(mesh, best.seed);
  // what goes with the face: its points, and the neighbours' points at the same places (a wall beside it stretches, a surface it runs into is drawn a little skewed at the edge until the answer is in); when the history makes the neighbours follow
  // it (`carry`: the pull changes the step that made the face, so a chamfer on its rim is made again at the new place) the chamfer's own slope goes whole with it.
  if (carry) moved = carried(mesh, moved, n) ?? moved;
  const from = best.h / KEY;
  return { indices: moved, slide: slideOf(mesh, moved, n), face: Int32Array.from(best.seed), shown: from - d0, from, floor: floorUnder(mesh, best.seed, n, from), covers: covers(mesh, best.seed, n, tol) };
}

/**
 * How far the face can go into the body before it is through: the height (along `n`) of the nearest surface that faces the other way below the face, found from a few points of the face by a ray straight down; the lowest of them, so the face is
 * through only when all of it is. Null when some point has nothing below it (the face is not backed by the body's far side: it does not go through).
 */
function floorUnder(mesh: DrawnMesh, seed: readonly number[], n: Vec3, from: number): number | null {
  const v = mesh.vertices, nr = mesh.normals, t = mesh.triangles;
  const own = new Set(seed);
  const centres: Vec3[] = [];
  const mine: number[] = [];
  for (let k = 0; k + 2 < t.length; k += 3) if (own.has(t[k]!) && own.has(t[k + 1]!) && own.has(t[k + 2]!)) mine.push(k);
  if (!mine.length) return null;
  const step = Math.max(1, Math.floor(mine.length / 8));
  for (let q = 0; q < mine.length; q += step) {
    const c: number[] = [0, 0, 0];
    for (let j = 0; j < 3; j++) for (let a = 0; a < 3; a++) c[a] = c[a]! + v[3 * t[mine[q]! + j]! + a]! / 3;
    centres.push(c as unknown as Vec3);
  }
  const down: Vec3 = [-n[0], -n[1], -n[2]];
  let floor = Infinity;
  for (const c of centres) {
    let best = -Infinity;
    for (let k = 0; k + 2 < t.length; k += 3) {
      const [a, b, d] = [3 * t[k]!, 3 * t[k + 1]!, 3 * t[k + 2]!];
      if (nr[a]! * n[0] + nr[a + 1]! * n[1] + nr[a + 2]! * n[2] > -0.999) continue; // (a surface that faces away from the face: the far side of the body)
      const e1 = [v[b]! - v[a]!, v[b + 1]! - v[a + 1]!, v[b + 2]! - v[a + 2]!], e2 = [v[d]! - v[a]!, v[d + 1]! - v[a + 1]!, v[d + 2]! - v[a + 2]!];
      const h = [down[1] * e2[2]! - down[2] * e2[1]!, down[2] * e2[0]! - down[0] * e2[2]!, down[0] * e2[1]! - down[1] * e2[0]!];
      const det = e1[0]! * h[0]! + e1[1]! * h[1]! + e1[2]! * h[2]!;
      if (Math.abs(det) < 1e-12) continue;
      const s = [c[0]! - v[a]!, c[1]! - v[a + 1]!, c[2]! - v[a + 2]!];
      const u = (s[0]! * h[0]! + s[1]! * h[1]! + s[2]! * h[2]!) / det;
      if (u < -1e-6 || u > 1 + 1e-6) continue;
      const w = [s[1]! * e1[2]! - s[2]! * e1[1]!, s[2]! * e1[0]! - s[0]! * e1[2]!, s[0]! * e1[1]! - s[1]! * e1[0]!];
      const q = (down[0] * w[0]! + down[1] * w[1]! + down[2] * w[2]!) / det;
      if (q < -1e-6 || u + q > 1 + 1e-6) continue;
      const dist = (e2[0]! * w[0]! + e2[1]! * w[1]! + e2[2]! * w[2]!) / det;
      if (dist < 1e-4) continue;
      best = Math.max(best, from - dist); // (the nearest one below: the highest)
    }
    if (best === -Infinity) return null;
    floor = Math.min(floor, best);
  }
  return floor === Infinity ? null : floor;
}

/** Does the face cover the whole body's footprint (so that going through it takes the whole body)? The picture's points over the plane all lie within the face's own box. */
function covers(mesh: DrawnMesh, seed: readonly number[], n: Vec3, tol: number): boolean {
  const v = mesh.vertices;
  const proj = (i: number): number[] => { const h = v[3 * i]! * n[0] + v[3 * i + 1]! * n[1] + v[3 * i + 2]! * n[2]; return [v[3 * i]! - n[0] * h, v[3 * i + 1]! - n[1] * h, v[3 * i + 2]! - n[2] * h]; };
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const i of seed) { const q = proj(i); for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k]!, q[k]!); hi[k] = Math.max(hi[k]!, q[k]!); } }
  for (let i = 0; i < v.length / 3; i++) { const q = proj(i); for (let k = 0; k < 3; k++) if (q[k]! < lo[k]! - tol || q[k]! > hi[k]! + tol) return false; }
  return true;
}

/**
 * A full round wall (a post, a hole): `axis`, `centre`, the axial range `lo`..`hi` and which way it faces. Found as the vertices that face along the radius (out for a post, in for a hole) round the axis over the whole range; the
 * radius it stands at in the picture is worked out from them.
 */
export function radialStretch(mesh: DrawnMesh, c: { axis: 0 | 1 | 2; centre: Vec3; radius: number; lo: number; hi: number; convex: boolean }): { indices: Int32Array; shown: number } | null {
  const v = mesh.vertices, nr = mesh.normals;
  const [u, w] = [0, 1, 2].filter((i) => i !== c.axis) as [number, number];
  const groups = new Map<number, { seed: number[]; lo: number; hi: number }>();
  const eps = 1e-3 * Math.max(1, c.hi - c.lo);
  for (let i = 0; i < v.length / 3; i++) {
    const along = v[3 * i + c.axis]!;
    if (along < c.lo - eps || along > c.hi + eps || Math.abs(nr[3 * i + c.axis]!) > 1e-3) continue;
    const [du, dw] = [v[3 * i + u]! - c.centre[u]!, v[3 * i + w]! - c.centre[w]!];
    const r = Math.hypot(du, dw);
    if (r < 1e-6) continue;
    const out = (nr[3 * i + u]! * du + nr[3 * i + w]! * dw) / r; // (1: faces away from the axis, -1: towards it)
    if (c.convex ? out < 0.999 : out > -0.999) continue;
    const key = Math.round(r * KEY);
    const g = groups.get(key) ?? groups.set(key, { seed: [], lo: Infinity, hi: -Infinity }).get(key)!;
    g.seed.push(i);
    g.lo = Math.min(g.lo, along); g.hi = Math.max(g.hi, along);
  }
  let best: { r: number; seed: number[] } | null = null;
  for (const [key, g] of groups) {
    if (Math.abs(g.lo - c.lo) > eps || Math.abs(g.hi - c.hi) > eps) continue; // (the whole wall, not a piece of another one)
    if (!best || Math.abs(key / KEY - c.radius) < Math.abs(best.r - c.radius)) best = { r: key / KEY, seed: g.seed };
  }
  if (!best) return null;
  const moved = sharing(mesh, best.seed);
  if (!neighboursOk(mesh, moved, (x, y, z) => Math.abs([x, y, z][c.axis]!) > 0.999)) return null; // (a round at the end of the wall or a cone beside it: not a wall that goes to a new radius)
  return { indices: moved, shown: best.r };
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

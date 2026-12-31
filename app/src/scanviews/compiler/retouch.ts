// The brush and the line edits on the made solid (`dec_scan_views`): Impression's strokes, put on a solid in place of a flat panel. A stroke is
// kept as places on the solid, in shares of its height, and put on the mesh anew each time, so it stays as the dials are moved. Pure.
// Axes as in `solid.ts`: X right as seen from the front, Y from the front to the back, Z up.

export type V3 = [number, number, number];
export type Face = "front" | "side" | "back" | "other" | "top" | "bottom";
export interface Mesh { positions: Float32Array; triangles: Uint32Array }
export interface Box { width: number; depth: number; height: number; /** the object's front is at the right of the side picture */ flip: boolean }
/** A place on the surface and the way the surface faces there. */
export type Spot = [number, number, number, number, number, number];
export type Mark =
  | { kind: "push" | "pull" | "smooth"; /** 0 to 1 */ strength: number; /** place, facing, radius */ dabs: [number, number, number, number, number, number, number][] }
  | { kind: "vee" | "gouge"; width: number; depth: number; taper: boolean; paths: Spot[][] };
/** One of a picture's strokes pushed in or pulled out (`push`, a length, below 0 in). */
export interface Ridge { push: number; width: number; path: Spot[] }

/** How far a brush stroke at full strength takes the surface, as a share of Impression's "Depth". */
export const STEP = 0.15;
const felt = (k: number): number => (k >= 1 ? 0 : (1 - k * k) ** 2);
// the most triangles a mesh is split into for narrow cuts (the browser's own copy of the project holds only so much)
const MOST = 108_000;

/** The way a picture's face looks out of the solid. */
export function outOf(face: Face, flip: boolean): V3 {
  if (face === "front") return [0, -1, 0];
  if (face === "back") return [0, 1, 0];
  if (face === "top") return [0, 0, 1];
  if (face === "bottom") return [0, 0, -1];
  return [(face === "side") !== flip ? 1 : -1, 0, 0];
}
/** The place a share across and down a face's picture stands over, its depth along the face's own axis left 0 (as `press` in `solid.ts`). */
function over(face: Face, u: number, v: number, { width, depth, height, flip }: Box): V3 {
  const x = u * width - width / 2, z = height - v * height;
  if (face === "front") return [x, 0, z];
  if (face === "back") return [-x, 0, z];
  if (face === "top") return [x, (1 - v) * depth, 0];
  if (face === "bottom") return [x, v * depth, 0];
  const along = face === "side" ? u : 1 - u;
  return [0, flip ? (1 - along) * depth : along * depth, z];
}

const GRID = 320;
/** The outermost surface seen from a face, ready to be asked where a place of its picture lies on the solid (null: nothing there). */
export function seenFrom(mesh: Mesh, face: Face, box: Box): (u: number, v: number) => V3 | null {
  const out = outOf(face, box.flip), axis = out.findIndex((c) => c !== 0), sign = out[axis]!;
  // where a point of space falls on the picture: `over` is straight, so three places tell it
  const o = over(face, 0, 0, box), du = over(face, 1, 0, box).map((c, k) => c - o[k]!), dv = over(face, 0, 1, box).map((c, k) => c - o[k]!);
  const share = (p: Float32Array, i: number, d: number[]): number => ((p[i]! - o[0]) * d[0]! + (p[i + 1]! - o[1]) * d[1]! + (p[i + 2]! - o[2]) * d[2]!) / (d[0]! ** 2 + d[1]! ** 2 + d[2]! ** 2);
  const far = new Float32Array(GRID * GRID).fill(-Infinity);
  const { positions: p, triangles: t } = mesh;
  for (let n = 0; n < t.length; n += 3) {
    const at = [3 * t[n]!, 3 * t[n + 1]!, 3 * t[n + 2]!];
    const x = at.map((i) => share(p, i, du) * (GRID - 1)), y = at.map((i) => share(p, i, dv) * (GRID - 1)), h = at.map((i) => p[i + axis]! * sign);
    const area = (x[1]! - x[0]!) * (y[2]! - y[0]!) - (x[2]! - x[0]!) * (y[1]! - y[0]!);
    if (!area) continue;
    for (let j = Math.max(0, Math.ceil(Math.min(...y))); j <= Math.min(GRID - 1, Math.floor(Math.max(...y))); j++) for (let i = Math.max(0, Math.ceil(Math.min(...x))); i <= Math.min(GRID - 1, Math.floor(Math.max(...x))); i++) {
      const a = ((x[1]! - i) * (y[2]! - j) - (x[2]! - i) * (y[1]! - j)) / area, b = ((x[2]! - i) * (y[0]! - j) - (x[0]! - i) * (y[2]! - j)) / area, c = 1 - a - b;
      if (a < -0.01 || b < -0.01 || c < -0.01) continue;
      const value = a * h[0]! + b * h[1]! + c * h[2]!;
      if (value > far[j * GRID + i]!) far[j * GRID + i] = value;
    }
  }
  return (u, v) => {
    const value = far[Math.min(GRID - 1, Math.max(0, Math.round(v * (GRID - 1)))) * GRID + Math.min(GRID - 1, Math.max(0, Math.round(u * (GRID - 1))))]!;
    if (value === -Infinity) return null;
    const at = over(face, u, v, box);
    at[axis] = value * sign;
    return at;
  };
}

/** The first place the line of sight meets the mesh, and the way it faces there. */
export function pick({ positions: p, triangles: t }: Mesh, o: readonly number[], d: readonly number[]): Spot | null {
  let best = Infinity, found: V3 | null = null;
  for (let n = 0; n < t.length; n += 3) {
    const a = 3 * t[n]!, b = 3 * t[n + 1]!, c = 3 * t[n + 2]!;
    const e1x = p[b]! - p[a]!, e1y = p[b + 1]! - p[a + 1]!, e1z = p[b + 2]! - p[a + 2]!, e2x = p[c]! - p[a]!, e2y = p[c + 1]! - p[a + 1]!, e2z = p[c + 2]! - p[a + 2]!;
    const px = d[1]! * e2z - d[2]! * e2y, py = d[2]! * e2x - d[0]! * e2z, pz = d[0]! * e2y - d[1]! * e2x, det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-9) continue;
    const sx = o[0]! - p[a]!, sy = o[1]! - p[a + 1]!, sz = o[2]! - p[a + 2]!, u = (sx * px + sy * py + sz * pz) / det;
    if (u < 0 || u > 1) continue;
    const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (d[0]! * qx + d[1]! * qy + d[2]! * qz) / det;
    if (v < 0 || u + v > 1) continue;
    const far = (e2x * qx + e2y * qy + e2z * qz) / det;
    if (far <= 0 || far >= best) continue;
    best = far;
    found = [e1y * e2z - e1z * e2y, e1z * e2x - e1x * e2z, e1x * e2y - e1y * e2x];
  }
  if (!found) return null;
  const long = Math.hypot(...found) || 1;
  return [o[0]! + best * d[0]!, o[1]! + best * d[1]!, o[2]! + best * d[2]!, found[0] / long, found[1] / long, found[2] / long];
}

function normalsOf({ positions: p, triangles: t }: Mesh): Float32Array {
  const out = new Float32Array(p.length);
  for (let n = 0; n < t.length; n += 3) {
    const a = 3 * t[n]!, b = 3 * t[n + 1]!, c = 3 * t[n + 2]!;
    const ux = p[b]! - p[a]!, uy = p[b + 1]! - p[a + 1]!, uz = p[b + 2]! - p[a + 2]!, vx = p[c]! - p[a]!, vy = p[c + 1]! - p[a + 1]!, vz = p[c + 2]! - p[a + 2]!;
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const i of [a, b, c]) { out[i] = out[i]! + x; out[i + 1] = out[i + 1]! + y; out[i + 2] = out[i + 2]! + z; }
  }
  for (let i = 0; i < out.length; i += 3) {
    const long = Math.hypot(out[i]!, out[i + 1]!, out[i + 2]!) || 1;
    out[i] = out[i]! / long; out[i + 1] = out[i + 1]! / long; out[i + 2] = out[i + 2]! / long;
  }
  return out;
}

/** How far a point is from the stretch between two places, and how far along it (0 to 1) the nearest point lies. */
function away(x: number, y: number, z: number, a: Spot, b: Spot): [number, number] {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], square = dx * dx + dy * dy + dz * dz || 1;
  const k = Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / square));
  return [Math.hypot(x - a[0] - k * dx, y - a[1] - k * dy, z - a[2] - k * dz), k];
}

/** Where a stroke needs the mesh fine: within `reach` of the path, no edge much longer than `target`. */
interface Fine { path: Spot[]; reach: number; target: number }
/** The mesh with the edges near the strokes halved until they are short enough to show them (a turned part's rings lie far apart), both sides
 *  of a halved edge alike. */
function refined(mesh: Mesh, paths: Fine[]): Mesh {
  if (!paths.length) return mesh;
  const points = Array.from(mesh.positions);
  let tris = Array.from(mesh.triangles);
  for (let pass = 0; pass < 8; pass++) {
    const halves = new Map<number, number>(), total = points.length / 3;
    const key = (a: number, b: number): number => Math.min(a, b) * total + Math.max(a, b);
    let room = (MOST - tris.length / 3) / 2;
    for (const { path, reach, target } of paths) {
      for (let s = 0; s < Math.max(1, path.length - 1) && room > 0; s++) {
        const a = path[s]!, b = path[s + 1] ?? a;
        const lo = [0, 1, 2].map((k) => Math.min(a[k]!, b[k]!) - reach), hi = [0, 1, 2].map((k) => Math.max(a[k]!, b[k]!) + reach);
        for (let n = 0; n < tris.length && room > 0; n++) {
          const i = tris[n]!, j = tris[n % 3 === 2 ? n - 2 : n + 1]!;
          const mx = (points[3 * i]! + points[3 * j]!) / 2, my = (points[3 * i + 1]! + points[3 * j + 1]!) / 2, mz = (points[3 * i + 2]! + points[3 * j + 2]!) / 2;
          if (mx < lo[0]! || mx > hi[0]! || my < lo[1]! || my > hi[1]! || mz < lo[2]! || mz > hi[2]!) continue;
          const long = Math.hypot(points[3 * i]! - points[3 * j]!, points[3 * i + 1]! - points[3 * j + 1]!, points[3 * i + 2]! - points[3 * j + 2]!);
          if (long <= target || halves.has(key(i, j)) || away(mx, my, mz, a, b)[0] > reach) continue;
          halves.set(key(i, j), points.length / 3);
          points.push(mx, my, mz);
          room--;
        }
      }
    }
    if (!halves.size) break;
    const next: number[] = [];
    const mid = (a: number, b: number): number | undefined => halves.get(key(a, b));
    for (let n = 0; n < tris.length; n += 3) {
      let [a, b, c] = [tris[n]!, tris[n + 1]!, tris[n + 2]!];
      let ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
      const count = [ab, bc, ca].filter((m) => m !== undefined).length;
      if (!count) next.push(a, b, c);
      else if (count === 3) next.push(a, ab!, ca!, ab!, b, bc!, ca!, bc!, c, ab!, bc!, ca!);
      else {
        // turned round until the halved edge is `ab` (one), or the whole one is `ca` (two)
        for (let turn = 0; turn < 3 && !(count === 1 ? ab !== undefined : ca === undefined); turn++) { [a, b, c] = [b, c, a]; [ab, bc, ca] = [bc, ca, ab]; }
        if (count === 1) next.push(a, ab!, c, ab!, b, c);
        else next.push(a, ab!, c, ab!, bc!, c, ab!, b, bc!);
      }
    }
    tris = next;
  }
  return { positions: Float32Array.from(points), triangles: Uint32Array.from(tris) };
}

/** The mesh with the line edits and then the brush strokes on it. Within a stroke the strongest touch counts, so going over a place again adds
 *  nothing. `deep` is Impression's "Depth": what a brush's push is a share of. The mesh given is not changed. */
export function retouched(base: Mesh, marks: Mark[], ridges: Ridge[], deep: number): Mesh {
  if (!marks.length && !ridges.length) return base;
  const narrow = (path: Spot[], width: number): Fine => ({ path, reach: width / 2 + 1.5, target: Math.max(0.7, width / 2) });
  const fine = refined(base, [...ridges.map(({ path, width }) => narrow(path, width)), ...marks.flatMap((m) => ("paths" in m
    ? m.paths.map((path) => narrow(path, m.width))
    : m.dabs.map(([x, y, z, nx, ny, nz, r]): Fine => ({ path: [[x, y, z, nx, ny, nz]], reach: r, target: Math.max(1.2, r / 4) }))))]);
  const positions = fine.positions === base.positions ? base.positions.slice() : fine.positions, mesh = { positions, triangles: fine.triangles };
  let normals = normalsOf(mesh);
  const count = positions.length / 3, mask = new Float32Array(count);
  // the points in cells, so that a stroke looks only at those near it
  const CELL = 4, cells = new Map<string, number[]>();
  for (let v = 0; v < count; v++) {
    const key = `${Math.floor(positions[3 * v]! / CELL)},${Math.floor(positions[3 * v + 1]! / CELL)},${Math.floor(positions[3 * v + 2]! / CELL)}`;
    let cell = cells.get(key);
    if (!cell) cells.set(key, (cell = []));
    cell.push(v);
  }
  const near = (lo: number[], hi: number[], each: (v: number) => void): void => {
    for (let i = Math.floor(lo[0]! / CELL); i <= Math.floor(hi[0]! / CELL); i++) for (let j = Math.floor(lo[1]! / CELL); j <= Math.floor(hi[1]! / CELL); j++) for (let k = Math.floor(lo[2]! / CELL); k <= Math.floor(hi[2]! / CELL); k++) for (const v of cells.get(`${i},${j},${k}`) ?? []) each(v);
  };
  /** (a stroke does not reach through to the other side of a thin part) */
  const faces = (v: number, s: Spot | readonly number[]): boolean => normals[3 * v]! * s[3]! + normals[3 * v + 1]! * s[4]! + normals[3 * v + 2]! * s[5]! > 0.1;
  const move = (v: number, by: number): void => { for (let k = 0; k < 3; k++) positions[3 * v + k] = positions[3 * v + k]! + normals[3 * v + k]! * by; };
  /** `shape`: how much is felt `q` of the way from a path to its edge; the most felt over the path, thinning towards its ends if `taper` */
  const along = (path: Spot[], width: number, taper: boolean, shape: (q: number) => number, amount: Float32Array, touched: number[]): void => {
    const lengths = [0];
    for (let i = 1; i < path.length; i++) lengths.push(lengths[i - 1]! + Math.hypot(path[i]![0] - path[i - 1]![0], path[i]![1] - path[i - 1]![1], path[i]![2] - path[i - 1]![2]));
    const long = lengths.at(-1)!, whole = width / 2, end = Math.min(long / 2, 6 * whole);
    for (let s = 0; s < Math.max(1, path.length - 1); s++) {
      const a = path[s]!, b = path[s + 1] ?? a;
      near([0, 1, 2].map((k) => Math.min(a[k]!, b[k]!) - whole), [0, 1, 2].map((k) => Math.max(a[k]!, b[k]!) + whole), (v) => {
        const [far, k] = away(positions[3 * v]!, positions[3 * v + 1]!, positions[3 * v + 2]!, a, b);
        const at = lengths[s]! + k * ((lengths[s + 1] ?? lengths[s]!) - lengths[s]!);
        const thin = taper && end > 0 ? Math.min(1, at / end, (long - at) / end) : 1, r = whole * (0.3 + 0.7 * thin);
        if (far >= r || !faces(v, k < 0.5 ? a : b)) return;
        const value = thin * shape(far / r);
        if (value <= amount[v]!) return;
        if (!amount[v]) touched.push(v);
        amount[v] = value;
      });
    }
  };
  // the line edits: a round-topped ridge or groove along each, and where they meet the strongest of them
  const more = new Float32Array(count), changed: number[] = [];
  for (const { push, width, path } of ridges) {
    const touched: number[] = [];
    along(path, width, false, felt, mask, touched);
    for (const v of touched) { const by = push * mask[v]!; if (Math.abs(by) > Math.abs(more[v]!)) { if (!more[v]) changed.push(v); more[v] = by; } mask[v] = 0; }
  }
  for (const v of changed) move(v, more[v]!);
  // the brush strokes, one after the other
  let around: number[][] | null = null;
  for (const mark of marks) {
    normals = normalsOf(mesh);
    const touched: number[] = [];
    if ("paths" in mark) {
      for (const path of mark.paths) along(path, mark.width, mark.taper, mark.kind === "vee" ? (q) => 1 - q : (q) => 1 - q * q, mask, touched);
      for (const v of touched) { move(v, -mark.depth * mask[v]!); mask[v] = 0; }
      continue;
    }
    for (const [x, y, z, nx, ny, nz, r] of mark.dabs) near([x - r, y - r, z - r], [x + r, y + r, z + r], (v) => {
      const amount = felt(Math.hypot(positions[3 * v]! - x, positions[3 * v + 1]! - y, positions[3 * v + 2]! - z) / r);
      if (amount <= mask[v]! || !faces(v, [0, 0, 0, nx, ny, nz])) return;
      if (!mask[v]) touched.push(v);
      mask[v] = amount;
    });
    if (mark.kind === "smooth") {
      if (!around) {
        around = Array.from({ length: count }, () => []);
        const t = mesh.triangles;
        for (let n = 0; n < t.length; n++) around[t[n]!]!.push(t[n % 3 === 2 ? n - 2 : n + 1]!);
      }
      // each point goes towards the mean of those round it, many times over
      for (let again = 0; again < 12; again++) {
        const to = touched.map((v) => {
          const sum: V3 = [0, 0, 0], by = mark.strength * Math.min(1, 2 * mask[v]!);
          for (const o of around![v]!) for (let k = 0; k < 3; k++) sum[k] = sum[k]! + positions[3 * o + k]!;
          return sum.map((s, k) => positions[3 * v + k]! + by * (s / around![v]!.length - positions[3 * v + k]!));
        });
        touched.forEach((v, n) => positions.set(to[n]!, 3 * v));
      }
    } else for (const v of touched) move(v, (mark.kind === "pull" ? STEP : -STEP) * mark.strength * deep * mask[v]!);
    for (const v of touched) mask[v] = 0;
  }
  return mesh;
}

// The painted surface (`dec_spray_paint`): a body's triangles cut fine, a colour at each corner, and the things done to those colours. Pure data; nothing is drawn here.
import { refined } from "../../math/deform.ts";

export type V3 = [number, number, number];
export type Rgb = [number, number, number];

export interface Skin {
  P: Float32Array;
  N: Float32Array;
  T: Uint32Array;
  /** sRGB, three bytes a corner */
  C: Uint8Array;
  /** neighbours of corner i: `near[start[i]] .. near[start[i + 1]]` */
  start: Int32Array;
  near: Int32Array;
}

/** A patch of the surface round a spot, laid flat: each corner's place (mm) from the spot, along the two ways given. */
export interface Patch {
  ids: Int32Array;
  x: Float32Array;
  y: Float32Array;
  radius: number;
}

/** A square picture cut out of a picture, RGBA, what is in hand as a sticker. */
export interface Stamp { size: number; data: Uint8ClampedArray }

/** The body's triangles (corners at one place joined), cut until a colour at each corner is fine enough to carry a picture. */
export function skinOf(vertices: ArrayLike<number>, triangles: ArrayLike<number>, colour: Rgb): Skin {
  const V: number[] = [], F: number[] = [], ids = new Map<string, number>();
  const seen = new Int32Array(vertices.length / 3).fill(-1); // (a corner of the kernel's mesh is looked up once, however many triangles it is in)
  const id = (i: number): number => {
    if (seen[i]! >= 0) return seen[i]!;
    const x = vertices[3 * i]!, y = vertices[3 * i + 1]!, z = vertices[3 * i + 2]!;
    const key = `${Math.round(x * 1e4)},${Math.round(y * 1e4)},${Math.round(z * 1e4)}`;
    let n = ids.get(key);
    if (n === undefined) { n = V.length / 3; V.push(x, y, z); ids.set(key, n); }
    return (seen[i] = n);
  };
  let area = 0;
  for (let t = 0; t + 2 < triangles.length; t += 3) {
    const a = id(triangles[t]!), b = id(triangles[t + 1]!), c = id(triangles[t + 2]!);
    if (a === b || b === c || c === a) continue;
    F.push(a, b, c);
    const [x, y, z] = cross(sub(V, b, a), sub(V, c, a)); area += 0.5 * Math.sqrt(x * x + y * y + z * z);
  }
  const fine = refined({ vertices: V, triangles: F }, Math.max(0.15, Math.sqrt(area / 120000)));
  const P = Float32Array.from(fine.vertices), T = Uint32Array.from(fine.triangles), count = P.length / 3;
  const N = new Float32Array(P.length), degree = new Int32Array(count + 1);
  for (let t = 0; t < T.length; t += 3) {
    const a = T[t]!, b = T[t + 1]!, c = T[t + 2]!, n = cross(sub(P, b, a), sub(P, c, a));
    for (const v of [a, b, c]) { for (let k = 0; k < 3; k++) N[3 * v + k]! += n[k]!; degree[v]! += 2; }
  }
  for (let i = 0; i < count; i++) { const l = Math.hypot(N[3 * i]!, N[3 * i + 1]!, N[3 * i + 2]!) || 1; for (let k = 0; k < 3; k++) N[3 * i + k]! /= l; }
  // (each neighbour is listed once for each of the two triangles beside its edge; the doubles are harmless to what reads it)
  const start = new Int32Array(count + 1);
  for (let i = 0; i < count; i++) start[i + 1] = start[i]! + degree[i]!;
  const near = new Int32Array(start[count]!), at = Int32Array.from(start);
  for (let t = 0; t < T.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = T[t + k]!;
    near[at[a]!++] = T[t + ((k + 1) % 3)]!;
    near[at[a]!++] = T[t + ((k + 2) % 3)]!;
  }
  const C = new Uint8Array(P.length);
  for (let i = 0; i < count; i++) C.set(colour, 3 * i);
  return { P, N, T, C, start, near };
}

const sub = (V: ArrayLike<number>, a: number, b: number): V3 => [V[3 * a]! - V[3 * b]!, V[3 * a + 1]! - V[3 * b + 1]!, V[3 * a + 2]! - V[3 * b + 2]!];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export interface Hit { at: V3; corner: number; triangle: number }

/** The triangles sorted into boxes within boxes, so a ray asks only the few it passes through. Made once for a skin, when first pointed at. */
export interface Tree { order: Uint32Array; box: Float32Array; /** a leaf: where its triangles begin in `order`; else its second child (the first stands next) */ link: Int32Array; count: Int32Array }
const trees = new WeakMap<Skin, Tree>();
/** Sort `order` by where each triangle's middle falls on the curve that visits a grid of 1024³ cells octant within octant (Morton). */
function alongCurve(order: Uint32Array, mid: Float32Array): void {
  const n = order.length, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < 3 * n; i++) { const k = i % 3, v = mid[i]!; if (v < lo[k]!) lo[k] = v; if (v > hi[k]!) hi[k] = v; }
  const spread = (v: number): number => { v = (v | (v << 16)) & 0x030000ff; v = (v | (v << 8)) & 0x0300f00f; v = (v | (v << 4)) & 0x030c30c3; return (v | (v << 2)) & 0x09249249; };
  const scale = lo.map((l, k) => 1023 / (hi[k]! - l || 1)), code = new Uint32Array(n);
  for (let t = 0; t < n; t++) code[t] = spread((mid[3 * t]! - lo[0]!) * scale[0]!) | (spread((mid[3 * t + 1]! - lo[1]!) * scale[1]!) << 1) | (spread((mid[3 * t + 2]! - lo[2]!) * scale[2]!) << 2);
  let from: Uint32Array = order, to: Uint32Array = new Uint32Array(n);
  for (let shift = 0; shift < 30; shift += 10) {
    const at = new Uint32Array(1025);
    for (let i = 0; i < n; i++) at[((code[i]! >>> shift) & 1023) + 1]!++;
    for (let d = 0; d < 1024; d++) at[d + 1]! += at[d]!;
    for (let i = 0; i < n; i++) { const t = from[i]!; to[at[(code[t]! >>> shift) & 1023]!++] = t; }
    [from, to] = [to, from];
  }
  if (from !== order) order.set(from);
}

export function treeOf(s: Skin): Tree {
  let tree = trees.get(s);
  if (tree) return tree;
  const { P, T } = s, n = T.length / 3, order = Uint32Array.from({ length: n }, (_, i) => i), mid = new Float32Array(3 * n);
  for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) mid[3 * t + k] = (P[3 * T[3 * t]! + k]! + P[3 * T[3 * t + 1]! + k]! + P[3 * T[3 * t + 2]! + k]!) / 3;
  // (the triangles are put in the order of a curve that goes through space cell by cell, so that any run of them lies close together: sorted once, by number, instead of at every level)
  alongCurve(order, mid);
  // (the boxes are made from the leaves up: each triangle's corners are looked at once, not once at every level)
  const most = Math.max(8, Math.ceil(n / 2)), box = new Float32Array(6 * most), link = new Int32Array(most), count = new Int32Array(most);
  let nodes = 0;
  const build = (from: number, to: number): number => {
    const node = nodes++, at = 6 * node;
    if (to - from <= 8) {
      link[node] = from; count[node] = to - from;
      for (let k = 0; k < 3; k++) { box[at + k] = Infinity; box[at + 3 + k] = -Infinity; }
      for (let i = from; i < to; i++) {
        const t = 3 * order[i]!;
        for (let c = 0; c < 3; c++) {
          const v = 3 * T[t + c]!;
          for (let k = 0; k < 3; k++) { const p = P[v + k]!; if (p < box[at + k]!) box[at + k] = p; if (p > box[at + 3 + k]!) box[at + 3 + k] = p; }
        }
      }
      return node;
    }
    const half = (from + to) >> 1;
    count[node] = 0;
    build(from, half);
    const second = build(half, to);
    link[node] = second;
    for (let k = 0; k < 3; k++) {
      box[at + k] = Math.min(box[6 * (node + 1) + k]!, box[6 * second + k]!);
      box[at + 3 + k] = Math.max(box[6 * (node + 1) + 3 + k]!, box[6 * second + 3 + k]!);
    }
    return node;
  };
  build(0, n);
  trees.set(s, (tree = { order, box, link, count }));
  return tree;
}

/** The surface under a ray, the nearest first. */
export function hitSkin(s: Skin, o: V3, d: V3): Hit | null {
  const { P, T } = s, { order, box, link, count } = treeOf(s);
  let best = Infinity, found = -1, bu = 0, bv = 0;
  const stack = [0];
  while (stack.length) {
    const node = stack.pop()!;
    let near = 0, far = best;
    for (let k = 0; k < 3 && near <= far; k++) {
      const inv = 1 / (d[k]! || 1e-12), a = (box[6 * node + k]! - 1e-4 - o[k]!) * inv, b = (box[6 * node + 3 + k]! + 1e-4 - o[k]!) * inv;
      near = Math.max(near, Math.min(a, b)); far = Math.min(far, Math.max(a, b));
    }
    if (near > far) continue;
    if (!count[node]) { stack.push(node + 1, link[node]!); continue; }
    for (let q = link[node]!; q < link[node]! + count[node]!; q++) {
      const t = 3 * order[q]!, a = 3 * T[t]!, b = 3 * T[t + 1]!, c = 3 * T[t + 2]!;
      const ax = P[a]!, ay = P[a + 1]!, az = P[a + 2]!;
      const e1x = P[b]! - ax, e1y = P[b + 1]! - ay, e1z = P[b + 2]! - az, e2x = P[c]! - ax, e2y = P[c + 1]! - ay, e2z = P[c + 2]! - az;
      const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x;
      const det = e1x * px + e1y * py + e1z * pz;
      if (det < 1e-12 && det > -1e-12) continue;
      const sx = o[0] - ax, sy = o[1] - ay, sz = o[2] - az;
      const u = (sx * px + sy * py + sz * pz) / det;
      if (u < -1e-6 || u > 1) continue;
      const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
      const v = (d[0] * qx + d[1] * qy + d[2] * qz) / det;
      if (v < -1e-6 || u + v > 1 + 1e-6) continue;
      const dist = (e2x * qx + e2y * qy + e2z * qz) / det;
      if (dist > 0 && dist < best) { best = dist; found = t; bu = u; bv = v; }
    }
  }
  if (found < 0) return null;
  const corner = T[found + (bu > 0.5 ? 1 : bv > 0.5 ? 2 : 0)]!;
  return { at: [o[0] + d[0] * best, o[1] + d[1] * best, o[2] + d[2] * best], corner, triangle: found };
}

/** What the walk over the surface writes on, kept for a skin from one walk to the next (a new mark each walk says what is stale): no collections made on each move of the pointer. */
interface Slate { mark: number; known: Uint32Array; placed: Uint32Array; spent: Uint32Array; dist: Float64Array; flat: Float64Array; axis: Float64Array }
const slates = new WeakMap<Skin, Slate>();
function slateOf(s: Skin): Slate {
  let w = slates.get(s);
  const n = s.P.length / 3;
  if (!w) slates.set(s, (w = { mark: 0, known: new Uint32Array(n), placed: new Uint32Array(n), spent: new Uint32Array(n), dist: new Float64Array(n), flat: new Float64Array(2 * n), axis: new Float64Array(3 * n) }));
  w.mark++;
  return w;
}

/**
 * The surface round a spot, laid flat along it (the discrete exponential map, Schmidt, Grimm and Wyvill 2006): from the spot outwards, each corner takes its
 * neighbour's place plus the step between them, so a circle lies over folds and round walls as a sticker would. `right` is the way the picture's across runs.
 */
export function patchAt(s: Skin, hit: Hit, right: V3, radius: number): Patch {
  const { P, N, start, near, T } = s;
  const reach = radius * 1.3 + 1e-3;
  const { mark, known, placed, spent, dist, flat, axis } = slateOf(s);
  const hd: number[] = [], hi: number[] = [];
  const push = (d: number, i: number): void => {
    let k = hd.length;
    for (let up = (k - 1) >> 1; k > 0 && hd[up]! > d; k = up, up = (k - 1) >> 1) { hd[k] = hd[up]!; hi[k] = hi[up]!; }
    hd[k] = d; hi[k] = i;
  };
  const drop = (): void => {
    const d = hd.pop()!, i = hi.pop()!, size = hd.length;
    if (!size) return;
    let k = 0;
    for (let m = 1; m < size; m = 2 * k + 1) {
      if (m + 1 < size && hd[m + 1]! < hd[m]!) m++;
      if (d <= hd[m]!) break;
      hd[k] = hd[m]!; hi[k] = hi[m]!; k = m;
    }
    hd[k] = d; hi[k] = i;
  };
  const set = (i: number, x: number, y: number, ux: number, uy: number, uz: number): void => {
    placed[i] = mark; flat[2 * i] = x; flat[2 * i + 1] = y;
    // (the across, kept lying on the corner's own face of the surface, one long)
    const nx = N[3 * i]!, ny = N[3 * i + 1]!, nz = N[3 * i + 2]!, on = ux * nx + uy * ny + uz * nz, ax = ux - nx * on, ay = uy - ny * on, az = uz - nz * on, l = Math.hypot(ax, ay, az) || 1;
    axis[3 * i] = ax / l; axis[3 * i + 1] = ay / l; axis[3 * i + 2] = az / l;
  };
  for (let c = 0; c < 3; c++) {
    const i = T[hit.triangle + c]!, ex = P[3 * i]! - hit.at[0], ey = P[3 * i + 1]! - hit.at[1], ez = P[3 * i + 2]! - hit.at[2];
    set(i, 0, 0, right[0], right[1], right[2]);
    const ux = axis[3 * i]!, uy = axis[3 * i + 1]!, uz = axis[3 * i + 2]!, nx = N[3 * i]!, ny = N[3 * i + 1]!, nz = N[3 * i + 2]!;
    flat[2 * i] = ex * ux + ey * uy + ez * uz;
    flat[2 * i + 1] = ex * (ny * uz - nz * uy) + ey * (nz * ux - nx * uz) + ez * (nx * uy - ny * ux);
    known[i] = mark; dist[i] = Math.hypot(ex, ey, ez);
    push(dist[i]!, i);
  }
  const out: number[] = [], r2 = radius * radius;
  while (hd.length) {
    const d = hd[0]!, i = hi[0]!;
    drop();
    if (spent[i] === mark || d > reach) continue;
    spent[i] = mark;
    if (placed[i] !== mark) {
      let x = 0, y = 0, sum = 0, ux = 0, uy = 0, uz = 0;
      for (let k = start[i]!; k < start[i + 1]!; k++) {
        const j = near[k]!;
        if (spent[j] !== mark || j === i) continue;
        const fx = axis[3 * j]!, fy = axis[3 * j + 1]!, fz = axis[3 * j + 2]!, mx = N[3 * j]!, my = N[3 * j + 1]!, mz = N[3 * j + 2]!;
        const ex = P[3 * i]! - P[3 * j]!, ey = P[3 * i + 1]! - P[3 * j + 1]!, ez = P[3 * i + 2]! - P[3 * j + 2]!, len = Math.hypot(ex, ey, ez) || 1e-9;
        const a = ex * fx + ey * fy + ez * fz, b = ex * (my * fz - mz * fy) + ey * (mz * fx - mx * fz) + ez * (mx * fy - my * fx), across = Math.hypot(a, b) || 1e-9, weight = 1 / len;
        x += weight * (flat[2 * j]! + (a * len) / across); y += weight * (flat[2 * j + 1]! + (b * len) / across); sum += weight;
        ux += weight * fx; uy += weight * fy; uz += weight * fz;
      }
      if (!sum) continue;
      set(i, x / sum, y / sum, ux, uy, uz);
    }
    if (flat[2 * i]! * flat[2 * i]! + flat[2 * i + 1]! * flat[2 * i + 1]! <= r2) out.push(i);
    for (let k = start[i]!; k < start[i + 1]!; k++) {
      const j = near[k]!;
      if (spent[j] === mark) continue;
      const next = d + Math.hypot(P[3 * i]! - P[3 * j]!, P[3 * i + 1]! - P[3 * j + 1]!, P[3 * i + 2]! - P[3 * j + 2]!);
      if (next <= reach && (known[j] !== mark || next < dist[j]!)) { known[j] = mark; dist[j] = next; push(next, j); }
    }
  }
  return { ids: Int32Array.from(out), x: Float32Array.from(out, (i) => flat[2 * i]!), y: Float32Array.from(out, (i) => flat[2 * i + 1]!), radius };
}

/**
 * The corners within `radius` of a spot, reached along the surface: all a round brush needs (each one's distance, in `x`; `y` nothing), at a fraction of the work
 * of laying the surface flat. A corner facing right away from the spot's side is left: a thin wall is not painted through.
 */
export function around(s: Skin, hit: Hit, radius: number): Patch {
  const { P, N, start, near, T } = s, { mark, spent } = slateOf(s);
  const [ax, ay, az] = hit.at, r2 = radius * radius, f = 3 * hit.corner, nx = N[f]!, ny = N[f + 1]!, nz = N[f + 2]!;
  const out: number[] = [], far: number[] = [];
  const look = (i: number): void => {
    if (spent[i] === mark) return;
    spent[i] = mark;
    const x = P[3 * i]! - ax, y = P[3 * i + 1]! - ay, z = P[3 * i + 2]! - az, d = x * x + y * y + z * z;
    if (d > r2 || N[3 * i]! * nx + N[3 * i + 1]! * ny + N[3 * i + 2]! * nz < -0.3) return;
    out.push(i); far.push(Math.sqrt(d));
  };
  for (let c = 0; c < 3; c++) look(T[hit.triangle + c]!);
  for (let q = 0; q < out.length; q++) { const i = out[q]!; for (let k = start[i]!; k < start[i + 1]!; k++) look(near[k]!); }
  return { ids: Int32Array.from(out), x: Float32Array.from(far), y: new Float32Array(out.length), radius };
}

/** How much a brush does at `t` of the way to its rim: all of it in the middle, falling to nothing over the last `soft` of the way. */
export function falloff(t: number, soft: number): number {
  if (t >= 1) return 0;
  const from = 1 - Math.max(0.02, soft);
  if (t <= from) return 1;
  const k = (1 - t) / (1 - from);
  return k * k * (3 - 2 * k);
}

/** Colour sprayed on: `into` is `skin.C` or a copy of it to look at. */
export function spray(into: Uint8Array, p: Patch, colour: Rgb, strength: number, soft: number, mask?: Float32Array | null): void {
  for (let n = 0; n < p.ids.length; n++) {
    const a = strength * falloff(Math.hypot(p.x[n]!, p.y[n]!) / p.radius, soft) * (mask ? mask[p.ids[n]!]! : 1), i = 3 * p.ids[n]!;
    for (let k = 0; k < 3; k++) into[i + k] = Math.round(into[i + k]! + (colour[k]! - into[i + k]!) * a);
  }
}

/** Where a corner's colour is taken from, in radii of the picture (its own place, unless the picture is pulled out of shape). */
export type Warp = (x: number, y: number) => [number, number];

/** A stroke's paint: each corner goes towards `colour` by the opacity times how much the stroke has covered it. `build` adds up, as an airbrush does; else passing again adds nothing. */
export function lay(into: Uint8Array, p: Patch, before: Uint8Array, cover: Float32Array, colour: Rgb, opacity: number, soft: number, build: boolean, mask?: Float32Array | null): void {
  for (let n = 0; n < p.ids.length; n++) {
    const i = p.ids[n]!, f = falloff(Math.hypot(p.x[n]!, p.y[n]!) / p.radius, soft), c = cover[i]!;
    const now = build ? 1 - (1 - c) * (1 - 0.25 * f) : Math.max(c, f);
    cover[i] = now;
    const a = opacity * now * (mask ? mask[i]! : 1);
    for (let k = 3 * i, j = 0; j < 3; k++, j++) into[k] = Math.round(before[k]! + (colour[j]! - before[k]!) * a);
  }
}

const halved = new WeakMap<Stamp, Stamp>();
/**
 * The sticker made as coarse as the surface can carry: a colour a corner holds nothing finer than the corners stand apart (`apart`, in the sticker's own pixels), and finer detail
 * than that lands on them by chance, as a speckle of triangles. Each step averages four pixels into one.
 */
export function suited(stamp: Stamp, apart: number): Stamp {
  let now = stamp;
  for (let left = apart; left > 1.5 && now.size > 16; left /= 2) {
    let next = halved.get(now);
    if (!next) {
      const size = now.size >> 1, data = new Uint8ClampedArray(4 * size * size);
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) for (let k = 0; k < 4; k++) {
        const a = 4 * (2 * y * now.size + 2 * x) + k;
        data[4 * (y * size + x) + k] = (now.data[a]! + now.data[a + 4]! + now.data[a + 4 * now.size]! + now.data[a + 4 * now.size + 4]!) / 4;
      }
      halved.set(now, (next = { size, data }));
    }
    now = next;
  }
  return now;
}

/** The sticker laid on the patch, `radius` mm from its middle to its rim, turned by `angle`. */
export function paste(into: Uint8Array, p: Patch, stamp: Stamp, angle: number, strength: number, soft: number, radius: number = p.radius, warp?: Warp): void {
  const c = Math.cos(angle), s = Math.sin(angle), { size, data } = stamp;
  for (let n = 0; n < p.ids.length; n++) {
    let x = p.x[n]! / radius, y = p.y[n]! / radius;
    if (warp) [x, y] = warp(x, y);
    if (x * x + y * y >= 1) continue;
    // (the picture turns by `angle` anticlockwise: the place is turned back to find what lands on it)
    const u = Math.min(size - 1, Math.max(0, ((c * x + s * y) / 2 + 0.5) * (size - 1))), v = Math.min(size - 1, Math.max(0, (0.5 - (c * y - s * x) / 2) * (size - 1)));
    const u0 = Math.floor(u), v0 = Math.floor(v), u1 = Math.min(size - 1, u0 + 1), v1 = Math.min(size - 1, v0 + 1), fu = u - u0, fv = v - v0;
    const at = (a: number, b: number, k: number): number => data[4 * (b * size + a) + k]!;
    const mix = (k: number): number => (at(u0, v0, k) * (1 - fu) + at(u1, v0, k) * fu) * (1 - fv) + (at(u0, v1, k) * (1 - fu) + at(u1, v1, k) * fu) * fv;
    const a = strength * falloff(Math.hypot(x, y), soft) * (mix(3) / 255), i = 3 * p.ids[n]!;
    for (let k = 0; k < 3; k++) into[i + k] = Math.round(into[i + k]! + (mix(k) - into[i + k]!) * a);
  }
}

// ---------- the cage: a net of points over a picture, pulled to reshape it ----------

/** `pull` holds `n * n` moves (x, y, in radii) of a net laid evenly over -1..1; between them the move runs smoothly (Catmull-Rom). */
export function cageWarp(n: number, pull: Float32Array): Warp {
  const at = (i: number, j: number, k: number): number => pull[2 * (Math.max(0, Math.min(n - 1, j)) * n + Math.max(0, Math.min(n - 1, i))) + k]!;
  const curve = (a: number, b: number, c: number, d: number, t: number): number => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  const move = (x: number, y: number): [number, number] => {
    const gx = ((Math.max(-1, Math.min(1, x)) + 1) / 2) * (n - 1), gy = ((Math.max(-1, Math.min(1, y)) + 1) / 2) * (n - 1);
    const i = Math.min(n - 2, Math.floor(gx)), j = Math.min(n - 2, Math.floor(gy)), u = gx - i, v = gy - j;
    const one = (k: number): number => { const row = (r: number): number => curve(at(i - 1, r, k), at(i, r, k), at(i + 1, r, k), at(i + 2, r, k), u); return curve(row(j - 1), row(j), row(j + 1), row(j + 2), v); };
    return [one(0), one(1)];
  };
  // (the colour that lands here comes from the place the net carried here: found by stepping back twice)
  return (x, y) => { let [dx, dy] = move(x, y); [dx, dy] = move(x - dx, y - dy); return [x - dx, y - dy]; };
}

/** Paint already there, reshaped by the cage: `g` holds it as it was. Beyond `radius` nothing moves. */
export function reshape(s: Skin, g: Grab, radius: number, warp: Warp): void {
  const p = g.patch;
  for (let n = 0; n < p.ids.length; n++) {
    const x = p.x[n]! / radius, y = p.y[n]! / radius;
    if (Math.abs(x) >= 1 || Math.abs(y) >= 1) continue;
    const [u, v] = warp(x, y), colour = sample(g, u * radius, v * radius);
    if (colour) s.C.set(colour.map(Math.round), 3 * p.ids[n]!);
  }
}

/** Each corner under the brush takes some of the mean of its neighbours. */
export function blend(s: Skin, p: Patch, strength: number, soft: number, passes: number): void {
  const { C, start, near } = s, { ids } = p, count = ids.length;
  // where each corner stands in the patch, one more than its number there (none: it is outside, and keeps its colour)
  const place = new Int32Array(C.length / 3), much = new Float32Array(count);
  let was = new Float32Array(3 * count), next = new Float32Array(3 * count);
  for (let n = 0; n < count; n++) {
    const i = ids[n]!;
    place[i] = n + 1;
    much[n] = strength * falloff(Math.hypot(p.x[n]!, p.y[n]!) / p.radius, soft);
    for (let k = 0; k < 3; k++) was[3 * n + k] = C[3 * i + k]!;
  }
  for (let pass = 0; pass < passes; pass++) {
    for (let n = 0; n < count; n++) {
      const i = ids[n]!, from = start[i]!, to = start[i + 1]!;
      let r = 0, g = 0, b = 0;
      for (let k = from; k < to; k++) {
        const j = near[k]!, m = place[j]! - 1;
        if (m < 0) { r += C[3 * j]!; g += C[3 * j + 1]!; b += C[3 * j + 2]!; }
        else { r += was[3 * m]!; g += was[3 * m + 1]!; b += was[3 * m + 2]!; }
      }
      const a = to > from ? much[n]! : 0, q = 3 * n;
      next[q] = was[q]! + (r / (to - from || 1) - was[q]!) * a;
      next[q + 1] = was[q + 1]! + (g / (to - from || 1) - was[q + 1]!) * a;
      next[q + 2] = was[q + 2]! + (b / (to - from || 1) - was[q + 2]!) * a;
    }
    [was, next] = [next, was];
  }
  for (let n = 0; n < count; n++) for (let k = 0; k < 3; k++) C[3 * ids[n]! + k] = Math.round(was[3 * n + k]!);
}

/** How many passes of averaging a dab of the blend makes, at this much spread (0 to 1). */
export const passesOf = (spread: number): number => 1 + Math.round(47 * spread * spread);

// ---------- stretch: the paint is taken hold of and drawn along the surface ----------

const GRID = 384;

/** What a stretch holds: the patch round the spot taken hold of, and its colours as a flat picture. */
export interface Grab { patch: Patch; picture: Float32Array; brush: number }

export function grab(s: Skin, patch: Patch, brush: number): Grab {
  const picture = new Float32Array(GRID * GRID * 3).fill(-1), R = patch.radius;
  const place = new Map<number, [number, number]>();
  for (let n = 0; n < patch.ids.length; n++) place.set(patch.ids[n]!, [((patch.x[n]! / R + 1) / 2) * (GRID - 1), ((patch.y[n]! / R + 1) / 2) * (GRID - 1)]);
  for (let t = 0; t < s.T.length; t += 3) {
    const i = [s.T[t]!, s.T[t + 1]!, s.T[t + 2]!], p = i.map((v) => place.get(v));
    if (!p[0] || !p[1] || !p[2]) continue;
    const [a, b, c] = p as [[number, number], [number, number], [number, number]];
    const den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
    if (Math.abs(den) < 1e-9) continue;
    for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))); y <= Math.min(GRID - 1, Math.ceil(Math.max(a[1], b[1], c[1]))); y++) {
      for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))); x <= Math.min(GRID - 1, Math.ceil(Math.max(a[0], b[0], c[0]))); x++) {
        const u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / den, v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / den, w = 1 - u - v;
        if (u < -0.02 || v < -0.02 || w < -0.02) continue;
        for (let k = 0; k < 3; k++) picture[3 * (y * GRID + x) + k] = u * s.C[3 * i[0]! + k]! + v * s.C[3 * i[1]! + k]! + w * s.C[3 * i[2]! + k]!;
      }
    }
  }
  return { patch, picture, brush };
}

/** The held picture's colour at a place of the patch (mm), or nothing where it has none. */
function sample({ patch, picture }: Grab, x: number, y: number): Rgb | null {
  const R = patch.radius, gx = ((x / R + 1) / 2) * (GRID - 1), gy = ((y / R + 1) / 2) * (GRID - 1), x0 = Math.floor(gx), y0 = Math.floor(gy);
  const out: Rgb = [0, 0, 0];
  let sum = 0;
  for (const [i, j] of [[x0, y0], [x0 + 1, y0], [x0, y0 + 1], [x0 + 1, y0 + 1]] as const) {
    if (i < 0 || j < 0 || i >= GRID || j >= GRID || picture[3 * (j * GRID + i)]! < 0) continue;
    const w = (1 - Math.abs(gx - i)) * (1 - Math.abs(gy - j)) + 1e-6;
    for (let c = 0; c < 3; c++) out[c]! += w * picture[3 * (j * GRID + i) + c]!;
    sum += w;
  }
  return sum ? [out[0] / sum, out[1] / sum, out[2] / sum] : null;
}

/** The held paint drawn `dx, dy` (mm, in the patch's ways): most at the spot, nothing at the brush's rim, and never so far that it folds over itself. */
export function drawOut(s: Skin, g: Grab, dx: number, dy: number): void {
  const { patch, brush } = g;
  const far = Math.hypot(dx, dy), most = 0.6 * brush, k = far > most ? most / far : 1;
  for (let n = 0; n < patch.ids.length; n++) {
    const x = patch.x[n]!, y = patch.y[n]!, t = Math.hypot(x, y) / brush;
    if (t >= 1) continue;
    const w = (1 - t * t) ** 2, colour = sample(g, x - dx * k * w, y - dy * k * w);
    if (colour) s.C.set(colour.map(Math.round), 3 * patch.ids[n]!);
  }
}

// ---------- painting from the shape: what stands out, what lies in, which way it faces, how high it is ----------

/** For each corner, -1 (deep in a hollow) to 1 (on a raised edge or point): how it stands from its neighbours along its normal, evened over a few rings of them. */
export function reliefOf(s: Skin): Float32Array {
  const { P, N, start, near } = s, count = P.length / 3;
  let now = new Float32Array(count), next = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    let sum = 0;
    for (let k = start[i]!; k < start[i + 1]!; k++) {
      const j = near[k]!, x = P[3 * i]! - P[3 * j]!, y = P[3 * i + 1]! - P[3 * j + 1]!, z = P[3 * i + 2]! - P[3 * j + 2]!;
      sum += (x * N[3 * i]! + y * N[3 * i + 1]! + z * N[3 * i + 2]!) / (Math.hypot(x, y, z) || 1);
    }
    now[i] = sum / Math.max(1, start[i + 1]! - start[i]!);
  }
  for (let pass = 0; pass < 6; pass++) {
    for (let i = 0; i < count; i++) {
      let sum = now[i]!;
      for (let k = start[i]!; k < start[i + 1]!; k++) sum += now[near[k]!]!;
      next[i] = sum / (1 + start[i + 1]! - start[i]!);
    }
    [now, next] = [next, now];
  }
  // (the scale is the body's own: all but its sharpest twentieth lie within -1..1)
  const sizes = Float32Array.from(now, Math.abs).sort(), most = sizes[Math.floor(0.95 * (count - 1))] || 1;
  return now.map((v) => Math.max(-1, Math.min(1, v / most)));
}

const smooth = (t: number): number => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };

/**
 * How much paint each corner takes by how high it stands. `bias` -1..1: nothing at 0 (every place alike), towards 1 the raised places take it and the hollows fade out, towards -1
 * the other way about. `soft` 0..1 is how gradually it fades from the one to the other (the brush's own soft edge).
 */
export function reachOf(relief: Float32Array, bias: number, soft: number): Float32Array {
  const far = Math.abs(bias), k = Math.min(1, 1.6 * far), middle = 0.35 + 0.35 * far, wide = 0.03 + 0.47 * soft;
  // (most of a body is nearly flat: its small rises and dips are opened out, so that they are told apart)
  return relief.map((v) => 1 - k * (1 - smooth((0.5 + 0.5 * Math.sign(bias * v) * Math.sqrt(Math.abs(v)) - (middle - wide)) / (2 * wide))));
}

const towards = (C: Uint8Array, i: number, colour: Rgb, a: number): void => { for (let k = 0; k < 3; k++) C[3 * i + k] = Math.round(C[3 * i + k]! + (colour[k]! - C[3 * i + k]!) * a); };

/** The whole body in one colour (where the mask lets it). */
export function fill(s: Skin, colour: Rgb, opacity: number, mask: Float32Array | null): void {
  for (let i = 0; i < s.P.length / 3; i++) towards(s.C, i, colour, opacity * (mask ? mask[i]! : 1));
}

/** Old stone or bronze: dirt in the hollows, wear on what stands out. */
export function age(s: Skin, relief: Float32Array, amount: number): void {
  relief.forEach((v, i) => towards(s.C, i, v < 0 ? [38, 28, 16] : [255, 248, 228], amount * smooth(Math.abs(v)) * (v < 0 ? 0.85 : 0.6)));
}

/** A light from straight above, painted on: what faces up is lighter, what faces down darker. */
export function topLight(s: Skin, amount: number): void {
  for (let i = 0; i < s.P.length / 3; i++) { const up = s.N[3 * i + 2]!; towards(s.C, i, up > 0 ? [255, 250, 235] : [10, 12, 30], amount * Math.abs(up) * 0.6); }
}

/** One colour at the foot running into another at the top. */
export function heightFade(s: Skin, foot: Rgb, top: Rgb, amount: number): void {
  let lo = Infinity, hi = -Infinity;
  for (let i = 2; i < s.P.length; i += 3) { lo = Math.min(lo, s.P[i]!); hi = Math.max(hi, s.P[i]!); }
  for (let i = 0; i < s.P.length / 3; i++) {
    const t = (s.P[3 * i + 2]! - lo) / (hi - lo || 1);
    towards(s.C, i, foot.map((v, k) => v + (top[k]! - v) * t) as Rgb, amount);
  }
}

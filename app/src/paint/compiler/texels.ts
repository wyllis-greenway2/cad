// The paint itself (`dec_spray_paint`): each triangle of the skin holds its own small lattice of colour dots, n steps along each side, so a picture's detail does not depend on how far the
// mesh's corners stand apart. The skin's corners still give the shape: a dot's place, on the body or on a patch laid flat, is found between those of its triangle's three corners, so dots that two
// triangles share along an edge come out alike in both. Pure data; nothing is drawn here.
import { around, falloff, type Hit, type Patch, type Rgb, type Skin, type Stamp, type V3, type Warp } from "./skin.ts";

/** the colours are laid out in a picture this many dots across, cut into layers (`ui/view.ts` reads them the same way) */
export const WIDE = 2048;
/** about how many dots a body is given: three quarters of this much memory in MB, four times over, is the colours */
const BUDGET = 8_000_000;

export interface Texels {
  skin: Skin;
  /** steps along a triangle's side, and the dots a triangle holds */
  n: number;
  per: number;
  /** triangles */
  count: number;
  /** sRGB and an unused fourth byte, dot after dot: the triangle's dots together, a row of the lattice after another */
  C: Uint8Array;
  /** the height of a layer of the picture the colours are laid out in */
  rows: number;
  /** for each dot of a triangle, how much of its second and third corner it is (the rest is of the first) */
  uv: Float32Array;
  /** the triangles at corner i: `tris[first[i]] .. tris[first[i + 1]]` */
  first: Int32Array;
  tris: Int32Array;
  /** the longest side of any triangle, mm */
  long: number;
  /** a mark each search writes on, so a triangle is taken once */
  seen: Uint32Array;
  slot: Int32Array;
  mark: number;
}

/** The colours of the triangles about to be changed, as they were: for Undo, and for putting back what is only being tried. */
export type Kept = Map<number, Uint8Array>;

export function texelsOf(skin: Skin, colour: Rgb): Texels {
  const { T, P } = skin, count = T.length / 3, corners = P.length / 3;
  let n = 1;
  while (n < 8 && (count * (n + 2) * (n + 3)) / 2 <= BUDGET) n++;
  const per = ((n + 1) * (n + 2)) / 2, total = count * per;
  const rows = Math.max(32, Math.ceil(total / WIDE / 250)), layers = Math.max(1, Math.ceil(total / (WIDE * rows)));
  const C = new Uint8Array(4 * WIDE * rows * layers);
  new Uint32Array(C.buffer).fill((255 << 24) | (colour[2] << 16) | (colour[1] << 8) | colour[0]);
  const uv = new Float32Array(2 * per);
  for (let j = 0, k = 0; j <= n; j++) for (let i = 0; i <= n - j; i++, k++) { uv[2 * k] = i / n; uv[2 * k + 1] = j / n; }
  const first = new Int32Array(corners + 1);
  for (let i = 0; i < T.length; i++) first[T[i]! + 1]!++;
  for (let i = 0; i < corners; i++) first[i + 1]! += first[i]!;
  const tris = new Int32Array(T.length), at = Int32Array.from(first);
  let long = 0;
  for (let t = 0; t < count; t++) for (let k = 0; k < 3; k++) {
    const a = T[3 * t + k]!, b = T[3 * t + ((k + 1) % 3)]!;
    tris[at[a]!++] = t;
    const x = P[3 * a]! - P[3 * b]!, y = P[3 * a + 1]! - P[3 * b + 1]!, z = P[3 * a + 2]! - P[3 * b + 2]!;
    long = Math.max(long, x * x + y * y + z * z);
  }
  return { skin, n, per, count, C, rows, uv, first, tris, long: Math.sqrt(long), seen: new Uint32Array(count), slot: new Int32Array(corners), mark: 0 };
}

/** The dot at `i` steps towards the second corner and `j` towards the third, within its triangle. */
const dot = (n: number, i: number, j: number): number => j * (n + 1) - (j * (j - 1)) / 2 + i;

/** The triangles that touch any of these corners. */
export function touching(x: Texels, ids: Int32Array): number[] {
  const mark = ++x.mark, out: number[] = [];
  for (const i of ids) for (let k = x.first[i]!; k < x.first[i + 1]!; k++) { const t = x.tris[k]!; if (x.seen[t] !== mark) { x.seen[t] = mark; out.push(t); } }
  return out;
}

/** The triangles a flat patch covers whole, with `slot` set so that `x.slot[corner] - 1` is each corner's number in the patch. */
export function within(x: Texels, p: Patch): number[] {
  x.slot.fill(0);
  for (let n = 0; n < p.ids.length; n++) x.slot[p.ids[n]!] = n + 1;
  const T = x.skin.T;
  return touching(x, p.ids).filter((t) => x.slot[T[3 * t]!]! && x.slot[T[3 * t + 1]!]! && x.slot[T[3 * t + 2]!]!);
}

export function remember(x: Texels, into: Kept, t: number): void {
  if (!into.has(t)) into.set(t, x.C.slice(4 * x.per * t, 4 * x.per * (t + 1)));
}
/** Put the kept colours back; the triangles they belong to. */
export function restore(x: Texels, from: Kept): number[] {
  const out: number[] = [];
  for (const [t, colours] of from) { x.C.set(colours, 4 * x.per * t); out.push(t); }
  return out;
}

/** A dot's place on a flat patch, call after `within`: each dot of triangle `t`, its colours' offset in `C`, and its place. */
function flat(x: Texels, p: Patch, t: number, each: (at: number, k: number, px: number, py: number) => void): void {
  const T = x.skin.T, a = x.slot[T[3 * t]!]! - 1, b = x.slot[T[3 * t + 1]!]! - 1, c = x.slot[T[3 * t + 2]!]! - 1, uv = x.uv;
  const ax = p.x[a]!, ay = p.y[a]!, bx = p.x[b]! - ax, by = p.y[b]! - ay, cx = p.x[c]! - ax, cy = p.y[c]! - ay;
  for (let k = 0, at = 4 * x.per * t; k < x.per; k++, at += 4) each(at, k, ax + uv[2 * k]! * bx + uv[2 * k + 1]! * cx, ay + uv[2 * k]! * by + uv[2 * k + 1]! * cy);
}

/** A value kept at the skin's corners (how raised, how much it may take), at dot `k` of triangle `t`. */
function between(x: Texels, of: ArrayLike<number>, t: number, k: number): number {
  const T = x.skin.T, a = of[T[3 * t]!]!, u = x.uv[2 * k]!, v = x.uv[2 * k + 1]!;
  return a + u * (of[T[3 * t + 1]!]! - a) + v * (of[T[3 * t + 2]!]! - a);
}

const towards = (C: Uint8Array, at: number, r: number, g: number, b: number, a: number): void => {
  C[at] = C[at]! + (r - C[at]!) * a + 0.5; C[at + 1] = C[at + 1]! + (g - C[at + 1]!) * a + 0.5; C[at + 2] = C[at + 2]! + (b - C[at + 2]!) * a + 0.5;
};

/** The dots within `radius` of a spot in space, on the side of the surface the spot is on: each one's distance as a share of the radius. */
function round(x: Texels, hit: Hit, radius: number, each: (t: number, at: number, k: number, far: number) => void): number[] {
  const { P, N, T } = x.skin, [hx, hy, hz] = hit.at, f = 3 * hit.corner, nx = N[f]!, ny = N[f + 1]!, nz = N[f + 2]!, uv = x.uv;
  const list = touching(x, around(x.skin, hit, radius + x.long).ids);
  const r2 = radius * radius;
  for (const t of list) {
    const a = 3 * T[3 * t]!, b = 3 * T[3 * t + 1]!, c = 3 * T[3 * t + 2]!;
    if ((N[a]! + N[b]! + N[c]!) * nx + (N[a + 1]! + N[b + 1]! + N[c + 1]!) * ny + (N[a + 2]! + N[b + 2]! + N[c + 2]!) * nz < -0.9) continue; // (a face turned right away: a thin wall is not painted through)
    const ax = P[a]! - hx, ay = P[a + 1]! - hy, az = P[a + 2]! - hz;
    const bx = P[b]! - P[a]!, by = P[b + 1]! - P[a + 1]!, bz = P[b + 2]! - P[a + 2]!, cx = P[c]! - P[a]!, cy = P[c + 1]! - P[a + 1]!, cz = P[c + 2]! - P[a + 2]!;
    for (let k = 0, at = 4 * x.per * t; k < x.per; k++, at += 4) {
      const u = uv[2 * k]!, v = uv[2 * k + 1]!, dx = ax + u * bx + v * cx, dy = ay + u * by + v * cy, dz = az + u * bz + v * cz, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < r2) each(t, at, k, Math.sqrt(d2) / radius);
    }
  }
  return list;
}

/** A stroke of spray as it goes: what was there, and how much the stroke has covered each dot of the triangles it has been on. */
export interface Stroke { kept: Kept; cover: Map<number, Float32Array> }

/**
 * A dab of a stroke: each dot goes towards `colour` by the opacity times how much the stroke has covered it. `build` adds up, as an airbrush does; else passing again adds nothing.
 * The triangles changed.
 */
export function lay(x: Texels, s: Stroke, hit: Hit, radius: number, colour: Rgb, opacity: number, soft: number, build: boolean, mask: Float32Array | null): number[] {
  const changed = new Set<number>(), C = x.C;
  round(x, hit, radius, (t, at, k, far) => {
    let cover = s.cover.get(t);
    if (!cover) { s.cover.set(t, (cover = new Float32Array(x.per))); remember(x, s.kept, t); }
    const f = falloff(far, soft), had = cover[k]!, now = build ? 1 - (1 - had) * (1 - 0.25 * f) : Math.max(had, f);
    if (now <= had) return;
    cover[k] = now;
    const was = s.kept.get(t)!, a = opacity * now * (mask ? between(x, mask, t, k) : 1), j = 4 * k;
    C[at] = was[j]! + (colour[0] - was[j]!) * a + 0.5; C[at + 1] = was[j + 1]! + (colour[1] - was[j + 1]!) * a + 0.5; C[at + 2] = was[j + 2]! + (colour[2] - was[j + 2]!) * a + 0.5;
    changed.add(t);
  });
  return [...changed];
}

/**
 * A dab of the blend: the colours at the corners are evened with their neighbours `passes` times over, and each dot under the brush takes some of what that makes between its corners.
 * The triangles changed.
 */
export function blend(x: Texels, kept: Kept, hit: Hit, radius: number, strength: number, soft: number, passes: number): number[] {
  const { skin } = x, { T, start, near } = skin, C = x.C;
  const ids = around(skin, hit, radius + 2 * x.long).ids, count = ids.length;
  x.slot.fill(0);
  for (let n = 0; n < count; n++) x.slot[ids[n]!] = n + 1;
  // a corner's colour is that of the corner dot of any triangle at it
  const corner = (i: number): number => { const t = x.tris[x.first[i]!]!, k = T[3 * t] === i ? 0 : T[3 * t + 1] === i ? x.n : x.per - 1; return 4 * (x.per * t + k); };
  let was = new Float32Array(3 * count), next = new Float32Array(3 * count);
  for (let n = 0; n < count; n++) { const at = corner(ids[n]!); for (let k = 0; k < 3; k++) was[3 * n + k] = C[at + k]!; }
  for (let pass = 0; pass < passes; pass++) {
    for (let n = 0; n < count; n++) {
      const i = ids[n]!, from = start[i]!, to = start[i + 1]!;
      let r = 0, g = 0, b = 0, sum = 0;
      for (let k = from; k < to; k++) { const m = x.slot[near[k]!]! - 1; if (m >= 0) { r += was[3 * m]!; g += was[3 * m + 1]!; b += was[3 * m + 2]!; sum++; } }
      const q = 3 * n;
      next[q] = sum ? r / sum : was[q]!; next[q + 1] = sum ? g / sum : was[q + 1]!; next[q + 2] = sum ? b / sum : was[q + 2]!;
    }
    [was, next] = [next, was];
  }
  const changed = new Set<number>();
  const number = x.slot; // (`round` marks triangles, not these)
  round(x, hit, radius, (t, at, k, far) => {
    const a = number[T[3 * t]!]! - 1, b = number[T[3 * t + 1]!]! - 1, c = number[T[3 * t + 2]!]! - 1;
    if (a < 0 || b < 0 || c < 0) return;
    remember(x, kept, t);
    const u = x.uv[2 * k]!, v = x.uv[2 * k + 1]!, w = 1 - u - v;
    towards(C, at, w * was[3 * a]! + u * was[3 * b]! + v * was[3 * c]!, w * was[3 * a + 1]! + u * was[3 * b + 1]! + v * was[3 * c + 1]!, w * was[3 * a + 2]! + u * was[3 * b + 2]! + v * was[3 * c + 2]!, strength * falloff(far, soft));
    changed.add(t);
  });
  return [...changed];
}

/** The sticker laid on the patch, `radius` mm from its middle to its rim, turned by `angle`. The triangles it reached. */
export function paste(x: Texels, kept: Kept, p: Patch, stamp: Stamp, angle: number, strength: number, soft: number, radius: number, warp?: Warp): number[] {
  const c = Math.cos(angle), s = Math.sin(angle), { size, data } = stamp, C = x.C, out: number[] = [], reach = (1.5 * radius) ** 2;
  for (const t of within(x, p)) {
    const i = x.slot[x.skin.T[3 * t]!]! - 1;
    if (!warp && p.x[i]! ** 2 + p.y[i]! ** 2 > (radius + x.long) ** 2) continue;
    if (warp && p.x[i]! ** 2 + p.y[i]! ** 2 > reach + x.long ** 2) continue;
    remember(x, kept, t);
    out.push(t);
    flat(x, p, t, (at, _k, px, py) => {
      let fx = px / radius, fy = py / radius;
      if (warp) [fx, fy] = warp(fx, fy);
      if (fx * fx + fy * fy >= 1) return;
      // (the picture turns by `angle` anticlockwise: the place is turned back to find what lands on it)
      const u = Math.min(size - 1, Math.max(0, ((c * fx + s * fy) / 2 + 0.5) * (size - 1))), v = Math.min(size - 1, Math.max(0, (0.5 - (c * fy - s * fx) / 2) * (size - 1)));
      const u0 = u | 0, v0 = v | 0, u1 = Math.min(size - 1, u0 + 1), v1 = Math.min(size - 1, v0 + 1), fu = u - u0, fv = v - v0;
      const a00 = 4 * (v0 * size + u0), a10 = 4 * (v0 * size + u1), a01 = 4 * (v1 * size + u0), a11 = 4 * (v1 * size + u1), w00 = (1 - fu) * (1 - fv), w10 = fu * (1 - fv), w01 = (1 - fu) * fv, w11 = fu * fv;
      const mix = (k: number): number => data[a00 + k]! * w00 + data[a10 + k]! * w10 + data[a01 + k]! * w01 + data[a11 + k]! * w11;
      towards(C, at, mix(0), mix(1), mix(2), strength * falloff(Math.sqrt(fx * fx + fy * fy), soft) * (mix(3) / 255));
    });
  }
  return out;
}

// ---------- reading the paint: a colour anywhere on a triangle ----------

/** The colour at `u` of the way to the second corner and `v` to the third, between the three dots round it (as the screen draws it). */
export function colourAt(x: Texels, t: number, u: number, v: number, out: number[]): void {
  const n = x.n;
  const a = Math.max(0, u * n), b = Math.max(0, v * n);
  let i = Math.min(n - 1, a | 0), j = Math.min(n - 1, b | 0);
  if (i + j > n - 1) { if (i > j) i = n - 1 - j; else j = n - 1 - i; }
  const fa = Math.min(1, a - i), fb = Math.min(1, b - j), base = x.per * t;
  const upper = fa + fb > 1 && i + j < n - 1;
  const p = 4 * (base + (upper ? dot(n, i + 1, j + 1) : dot(n, i, j))), q = 4 * (base + dot(n, i + 1, j)), r = 4 * (base + dot(n, i, j + 1));
  const wp = upper ? fa + fb - 1 : 1 - fa - fb, wq = upper ? 1 - fb : fa, wr = upper ? 1 - fa : fb;
  for (let k = 0; k < 3; k++) out[k] = x.C[p + k]! * wp + x.C[q + k]! * wq + x.C[r + k]! * wr;
}

/** The colour of the paint where the pointer is. */
export function pickAt(x: Texels, hit: Hit): Rgb {
  const { P, T } = x.skin, t = hit.triangle / 3, a = 3 * T[hit.triangle]!, b = 3 * T[hit.triangle + 1]!, c = 3 * T[hit.triangle + 2]!;
  const e1: V3 = [P[b]! - P[a]!, P[b + 1]! - P[a + 1]!, P[b + 2]! - P[a + 2]!], e2: V3 = [P[c]! - P[a]!, P[c + 1]! - P[a + 1]!, P[c + 2]! - P[a + 2]!], d: V3 = [hit.at[0] - P[a]!, hit.at[1] - P[a + 1]!, hit.at[2] - P[a + 2]!];
  const by = (m: V3, n: V3): number => m[0] * n[0] + m[1] * n[1] + m[2] * n[2];
  const d11 = by(e1, e1), d12 = by(e1, e2), d22 = by(e2, e2), r1 = by(d, e1), r2 = by(d, e2), den = d11 * d22 - d12 * d12 || 1;
  const u = Math.max(0, Math.min(1, (d22 * r1 - d12 * r2) / den)), v = Math.max(0, Math.min(1 - u, (d11 * r2 - d12 * r1) / den)), out = [0, 0, 0];
  colourAt(x, t, u, v, out);
  return [Math.round(out[0]!), Math.round(out[1]!), Math.round(out[2]!)];
}

// ---------- the paint taken hold of: stretched, or pulled about in a cage ----------

const GRID = 768;

/** What a stretch holds: the patch round the spot taken hold of, and its colours as a flat picture. */
export interface Grab { patch: Patch; picture: Uint8Array; brush: number }

export function grab(x: Texels, patch: Patch, brush: number): Grab {
  const picture = new Uint8Array(GRID * GRID * 4), R = patch.radius, T = x.skin.T, colour = [0, 0, 0];
  const on = (v: number): number => ((v / R + 1) / 2) * (GRID - 1);
  for (const t of within(x, patch)) {
    const i = x.slot[T[3 * t]!]! - 1, j = x.slot[T[3 * t + 1]!]! - 1, k = x.slot[T[3 * t + 2]!]! - 1;
    const ax = on(patch.x[i]!), ay = on(patch.y[i]!), bx = on(patch.x[j]!) - ax, by = on(patch.y[j]!) - ay, cx = on(patch.x[k]!) - ax, cy = on(patch.y[k]!) - ay;
    const den = bx * cy - cx * by;
    if (Math.abs(den) < 1e-9) continue;
    for (let y = Math.max(0, Math.floor(ay + Math.min(0, by, cy))); y <= Math.min(GRID - 1, Math.ceil(ay + Math.max(0, by, cy))); y++) {
      for (let g = Math.max(0, Math.floor(ax + Math.min(0, bx, cx))); g <= Math.min(GRID - 1, Math.ceil(ax + Math.max(0, bx, cx))); g++) {
        const u = ((g - ax) * cy - cx * (y - ay)) / den, v = (bx * (y - ay) - (g - ax) * by) / den;
        if (u < -0.02 || v < -0.02 || u + v > 1.02) continue;
        colourAt(x, t, u, v, colour);
        const at = 4 * (y * GRID + g);
        picture[at] = colour[0]! + 0.5; picture[at + 1] = colour[1]! + 0.5; picture[at + 2] = colour[2]! + 0.5; picture[at + 3] = 255;
      }
    }
  }
  return { patch, picture, brush };
}

/** The held picture's colour at a place of the patch (mm) put at `at` of the colours; where the picture has none, nothing changes. */
function sample({ patch, picture }: Grab, px: number, py: number, C: Uint8Array, at: number): void {
  const R = patch.radius, gx = ((px / R + 1) / 2) * (GRID - 1), gy = ((py / R + 1) / 2) * (GRID - 1), x0 = Math.floor(gx), y0 = Math.floor(gy);
  let r = 0, g = 0, b = 0, sum = 0;
  for (let j = y0; j <= y0 + 1; j++) for (let i = x0; i <= x0 + 1; i++) {
    if (i < 0 || j < 0 || i >= GRID || j >= GRID || !picture[4 * (j * GRID + i) + 3]) continue;
    const w = (1 - Math.abs(gx - i)) * (1 - Math.abs(gy - j)) + 1e-6, q = 4 * (j * GRID + i);
    r += w * picture[q]!; g += w * picture[q + 1]!; b += w * picture[q + 2]!; sum += w;
  }
  if (sum) { C[at] = r / sum + 0.5; C[at + 1] = g / sum + 0.5; C[at + 2] = b / sum + 0.5; }
}

/** Paint already there, reshaped by the cage: `g` holds it as it was. Beyond `radius` nothing moves, and what the net leaves in place is left as it is. */
export function reshape(x: Texels, kept: Kept, g: Grab, radius: number, warp: Warp): number[] {
  const out: number[] = [];
  for (const t of within(x, g.patch)) {
    let changed = false;
    flat(x, g.patch, t, (at, _k, px, py) => {
      const fx = px / radius, fy = py / radius;
      if (Math.abs(fx) >= 1 || Math.abs(fy) >= 1) return;
      const [u, v] = warp(fx, fy);
      if (Math.abs(u - fx) < 1e-3 && Math.abs(v - fy) < 1e-3) return;
      if (!changed) { changed = true; remember(x, kept, t); out.push(t); }
      sample(g, u * radius, v * radius, x.C, at);
    });
  }
  return out;
}

/** The held paint drawn `dx, dy` (mm, in the patch's ways): most at the spot, nothing at the brush's rim, and never so far that it folds over itself. */
export function drawOut(x: Texels, kept: Kept, g: Grab, dx: number, dy: number): number[] {
  const { patch, brush } = g, far = Math.hypot(dx, dy), most = 0.6 * brush, k = far > most ? most / far : 1, out: number[] = [];
  restore(x, kept); // (each pull is from the paint as it was taken hold of)
  for (const t of within(x, patch)) {
    let changed = false;
    flat(x, patch, t, (at, _d, px, py) => {
      const q = (px * px + py * py) / (brush * brush);
      if (q >= 1) return;
      const w = (1 - q) ** 2;
      if (!changed) { changed = true; remember(x, kept, t); out.push(t); }
      sample(g, px - dx * k * w, py - dy * k * w, x.C, at);
    });
  }
  return out;
}

// ---------- the whole body at once ----------

const smooth = (t: number): number => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };

/** Every dot of the body, given to `each` with its triangle's number; the triangles it changed are kept as they were. */
function every(x: Texels, kept: Kept, each: (at: number, t: number, k: number) => void): number[] {
  const out: number[] = [], C = x.C;
  for (let t = 0; t < x.count; t++) {
    const from = 4 * x.per * t, was = C.slice(from, from + 4 * x.per);
    for (let k = 0; k < x.per; k++) each(from + 4 * k, t, k);
    for (let j = 0; j < was.length; j++) if (was[j] !== C[from + j]) { kept.set(t, was); out.push(t); break; }
  }
  return out;
}

/** The whole body in one colour (where the mask lets it). */
export const fill = (x: Texels, kept: Kept, colour: Rgb, opacity: number, mask: Float32Array | null): number[] =>
  every(x, kept, (at, t, k) => towards(x.C, at, colour[0], colour[1], colour[2], opacity * (mask ? between(x, mask, t, k) : 1)));

/** Old stone or bronze: dirt in the hollows, wear on what stands out. */
export const age = (x: Texels, kept: Kept, relief: Float32Array, amount: number): number[] =>
  every(x, kept, (at, t, k) => {
    const v = between(x, relief, t, k);
    if (v < 0) towards(x.C, at, 38, 28, 16, amount * smooth(-v) * 0.85); else towards(x.C, at, 255, 248, 228, amount * smooth(v) * 0.6);
  });

/** A light from straight above, painted on: what faces up is lighter, what faces down darker. */
export function topLight(x: Texels, kept: Kept, amount: number): number[] {
  const up = Float32Array.from({ length: x.skin.N.length / 3 }, (_, i) => x.skin.N[3 * i + 2]!);
  return every(x, kept, (at, t, k) => {
    const v = between(x, up, t, k);
    if (v > 0) towards(x.C, at, 255, 250, 235, amount * v * 0.6); else towards(x.C, at, 10, 12, 30, amount * -v * 0.6);
  });
}

/** One colour at the foot running into another at the top. */
export function heightFade(x: Texels, kept: Kept, foot: Rgb, top: Rgb, amount: number): number[] {
  const z = Float32Array.from({ length: x.skin.P.length / 3 }, (_, i) => x.skin.P[3 * i + 2]!);
  let lo = Infinity, hi = -Infinity;
  for (const v of z) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  return every(x, kept, (at, t, k) => {
    const s = (between(x, z, t, k) - lo) / (hi - lo || 1);
    towards(x.C, at, foot[0] + (top[0] - foot[0]) * s, foot[1] + (top[1] - foot[1]) * s, foot[2] + (top[2] - foot[2]) * s, amount);
  });
}

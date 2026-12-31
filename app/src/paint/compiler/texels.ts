// The paint itself (`dec_spray_paint`): each triangle of the skin holds its own small lattice of colour dots, n steps along each side, so a picture's detail does not depend on how far the
// mesh's corners stand apart. n is each triangle's own: it starts the same everywhere (the body's `Detail`), and a triangle is cut finer where something finer lands on it (`sharpen`). The skin's corners still give the shape: a dot's place, on the body or on a patch laid flat, is found between those of its triangle's three corners, so dots that two
// triangles share along an edge come out alike in both. Pure data; nothing is drawn here.
import { around, falloff, inFront, type Hit, type Patch, type Rgb, type Skin, type Stamp, type V3, type Warp } from "./skin.ts";

/** the colours are laid out in a picture this many dots across, cut into layers (`ui/view.ts` reads them the same way) */
export const WIDE = 2048;
/** the height of a layer of that picture */
export const ROWS = 128;
const LAYER_DOTS = WIDE * ROWS;
/** the most dots a body may hold (four bytes each, here and on the graphics card) */
const MOST = 190 * LAYER_DOTS;
/** the most steps along a triangle's side */
const FINEST = 64;
/** the choices of `Detail`: about how many dots the whole body is given, and the most steps a side */
const DETAIL: readonly [dots: number, steps: number][] = [[8_000_000, 8], [16_000_000, 12], [32_000_000, 16]];

export interface Texels {
  skin: Skin;
  /** triangles */
  count: number;
  /** for each triangle: where its dots begin in `C` (in dots), and its steps along a side */
  at: Uint32Array;
  /** the longest side of each triangle, mm */
  edge: Float32Array;
  /** sRGB and an unused fourth byte, dot after dot: the triangle's dots together, a row of the lattice after another. A longer array takes its place when more room is wanted */
  C: Uint8Array;
  /** dots given out so far, and the places given back, by steps */
  used: number;
  free: Map<number, number[]>;
  /** the triangles given another place or other steps since the screen was last told */
  moved: Set<number>;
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

/** how many dots a triangle of n steps holds, and back */
const per = (n: number): number => ((n + 1) * (n + 2)) / 2;
const stepsFor = (dots: number): number => Math.round((Math.sqrt(8 * dots + 1) - 3) / 2);
/** for each dot of a triangle of n steps, how much of its second and third corner it is (the rest is of the first) */
const lattices: Float32Array[] = [];
function lattice(n: number): Float32Array {
  let uv = lattices[n];
  if (uv) return uv;
  lattices[n] = uv = new Float32Array(2 * per(n));
  for (let j = 0, k = 0; j <= n; j++) for (let i = 0; i <= n - j; i++, k++) { uv[2 * k] = i / n; uv[2 * k + 1] = j / n; }
  return uv;
}
/** The dot at `i` steps towards the second corner and `j` towards the third, within its triangle. */
const dot = (n: number, i: number, j: number): number => j * (n + 1) - (j * (j - 1)) / 2 + i;

/** A place for a triangle of n steps (in dots); -1 when the body holds as much as it may. */
function room(x: Texels, n: number): number {
  const back = x.free.get(n)?.pop();
  if (back !== undefined) return back;
  const at = x.used, end = at + per(n);
  if (end > MOST) return -1;
  if (4 * end > x.C.length) {
    const more = new Uint8Array(4 * LAYER_DOTS * Math.min(MOST / LAYER_DOTS, Math.ceil((1.25 * end) / LAYER_DOTS)));
    more.set(x.C);
    x.C = more;
  }
  x.used = end;
  return at;
}
/** Give triangle `t` a lattice of `n` steps, its dots not yet written; false when there is no room. */
export function setSteps(x: Texels, t: number, n: number): boolean {
  const had = x.at[2 * t + 1]!;
  if (had === n) return true;
  const at = room(x, n);
  if (at < 0) return false;
  let spare = x.free.get(had);
  if (!spare) x.free.set(had, (spare = []));
  spare.push(x.at[2 * t]!);
  x.at[2 * t] = at; x.at[2 * t + 1] = n;
  x.moved.add(t);
  return true;
}
/** Cut triangle `t` into `n` steps a side, keeping its picture (exactly so when `n` is a whole number of times what it was). */
export function refine(x: Texels, t: number, n: number): void {
  const had = x.at[2 * t + 1]!;
  if (had >= n) return;
  // (all one colour, as an unpainted triangle is: no dot need be worked)
  const from = 4 * x.at[2 * t]!, words = new Uint32Array(x.C.buffer, x.C.byteOffset + from, per(had));
  if (words.every((w) => w === words[0])) { const one = words[0]!; if (setSteps(x, t, n)) new Uint32Array(x.C.buffer, x.C.byteOffset + 4 * x.at[2 * t]!, per(n)).fill(one); return; }
  const uv = lattice(n), made = new Uint8Array(4 * per(n)), colour = [0, 0, 0, 0];
  for (let k = 0; k < per(n); k++) {
    colourAt(x, t, uv[2 * k]!, uv[2 * k + 1]!, colour);
    made[4 * k] = colour[0]! + 0.5; made[4 * k + 1] = colour[1]! + 0.5; made[4 * k + 2] = colour[2]! + 0.5; made[4 * k + 3] = colour[3]! + 0.5;
  }
  if (setSteps(x, t, n)) x.C.set(made, 4 * x.at[2 * t]!);
}
/** The steps triangle `t` needs for its dots to stand `spacing` mm apart: a whole number of times what it has. */
function wanted(x: Texels, t: number, spacing: number): number {
  const has = x.at[2 * t + 1]!, need = x.edge[t]! / Math.max(spacing, 1e-6);
  return need <= has ? has : Math.min(Math.max(has, Math.floor(FINEST / has) * has), Math.ceil(need / has) * has);
}
/** Cut triangle `t` fine enough for dots `spacing` mm apart, keeping in `kept` how it was. */
export function sharpen(x: Texels, kept: Kept, t: number, spacing: number): void {
  const n = wanted(x, t, spacing);
  if (n <= x.at[2 * t + 1]!) return;
  remember(x, kept, t);
  refine(x, t, n);
}
/** The steps the body's triangles start with, for a choice of `Detail`. */
function base(count: number, detail: number): number {
  const [dots, most] = DETAIL[detail] ?? DETAIL[0]!;
  let n = 1;
  while (n < most && count * per(n + 1) <= dots) n++;
  return n;
}
/** The whole body at least as fine as a choice of `Detail` asks (never coarser than it is); the triangles that were cut. */
export function detailed(x: Texels, detail: number): number[] {
  const n = base(x.count, detail), out: number[] = [];
  for (let t = 0; t < x.count; t++) {
    const has = x.at[2 * t + 1]!;
    if (has >= n) continue;
    refine(x, t, Math.ceil(n / has) * has);
    out.push(t);
  }
  return out;
}

/** The colours of the triangles about to be changed, as they were: for Undo, and for putting back what is only being tried. */
export type Kept = Map<number, Uint8Array>;

export function texelsOf(skin: Skin, colour: Rgb): Texels {
  const { T, P } = skin, count = T.length / 3, corners = P.length / 3;
  const n = base(count, 0), total = count * per(n);
  const C = new Uint8Array(4 * LAYER_DOTS * Math.ceil((total + LAYER_DOTS) / LAYER_DOTS));
  new Uint32Array(C.buffer).fill((colour[2] << 16) | (colour[1] << 8) | colour[0]);
  const at = new Uint32Array(2 * count), edge = new Float32Array(count);
  for (let t = 0; t < count; t++) { at[2 * t] = t * per(n); at[2 * t + 1] = n; }
  const first = new Int32Array(corners + 1);
  for (let i = 0; i < T.length; i++) first[T[i]! + 1]!++;
  for (let i = 0; i < corners; i++) first[i + 1]! += first[i]!;
  const tris = new Int32Array(T.length), next = Int32Array.from(first);
  let long = 0;
  for (let t = 0; t < count; t++) for (let k = 0; k < 3; k++) {
    const a = T[3 * t + k]!, b = T[3 * t + ((k + 1) % 3)]!;
    tris[next[a]!++] = t;
    const x = P[3 * a]! - P[3 * b]!, y = P[3 * a + 1]! - P[3 * b + 1]!, z = P[3 * a + 2]! - P[3 * b + 2]!, d = Math.sqrt(x * x + y * y + z * z);
    edge[t] = Math.max(edge[t]!, d);
    long = Math.max(long, d);
  }
  return { skin, count, at, edge, C, used: total, free: new Map(), moved: new Set(), first, tris, long, seen: new Uint32Array(count), slot: new Int32Array(corners), mark: 0 };
}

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
  if (!into.has(t)) into.set(t, x.C.slice(4 * x.at[2 * t]!, 4 * (x.at[2 * t]! + per(x.at[2 * t + 1]!))));
}
/** A triangle put as a copy of it was, its steps too. */
export function put(x: Texels, t: number, block: Uint8Array): void {
  if (setSteps(x, t, stepsFor(block.length / 4))) x.C.set(block, 4 * x.at[2 * t]!);
}
/** Whether a triangle looks as a copy of it does (it may be cut finer, with the same picture). */
export function same(x: Texels, t: number, block: Uint8Array): boolean {
  const had = stepsFor(block.length / 4), n = x.at[2 * t + 1]!, from = 4 * x.at[2 * t]!, uv = lattice(n), colour = [0, 0, 0, 0];
  for (let k = 0; k < per(n); k++) {
    if (had === n) { for (let c = 0; c < 4; c++) if (x.C[from + 4 * k + c] !== block[4 * k + c]) return false; continue; }
    colourIn(block, 0, had, uv[2 * k]!, uv[2 * k + 1]!, colour);
    for (let c = 0; c < 4; c++) if (x.C[from + 4 * k + c] !== Math.floor(colour[c]! + 0.5)) return false;
  }
  return true;
}
/** Put the kept colours back; the triangles they belong to. */
export function restore(x: Texels, from: Kept): number[] {
  const out: number[] = [];
  for (const [t, block] of from) { put(x, t, block); out.push(t); }
  return out;
}

/** A dot's place on a flat patch, call after `within`: each dot of triangle `t`, its colours' offset in `C`, and its place. */
function flat(x: Texels, p: Patch, t: number, each: (at: number, k: number, px: number, py: number) => void): void {
  const T = x.skin.T, a = x.slot[T[3 * t]!]! - 1, b = x.slot[T[3 * t + 1]!]! - 1, c = x.slot[T[3 * t + 2]!]! - 1;
  const ax = p.x[a]!, ay = p.y[a]!, bx = p.x[b]! - ax, by = p.y[b]! - ay, cx = p.x[c]! - ax, cy = p.y[c]! - ay;
  const n = x.at[2 * t + 1]!, uv = lattice(n);
  for (let k = 0, at = 4 * x.at[2 * t]!, end = per(n); k < end; k++, at += 4) each(at, k, ax + uv[2 * k]! * bx + uv[2 * k + 1]! * cx, ay + uv[2 * k]! * by + uv[2 * k + 1]! * cy);
}

/** A value kept at the skin's corners (how raised, how much it may take), at dot `k` of triangle `t`. */
function between(x: Texels, of: ArrayLike<number>, t: number, k: number): number {
  const T = x.skin.T, a = of[T[3 * t]!]!, uv = lattice(x.at[2 * t + 1]!), u = uv[2 * k]!, v = uv[2 * k + 1]!;
  return a + u * (of[T[3 * t + 1]!]! - a) + v * (of[T[3 * t + 2]!]! - a);
}

/** A dot taken `a` of the way to a colour. Its fourth byte is how much of it is paint, `to` of the new (all of it, unless paint is only being moved about). */
const towards = (C: Uint8Array, at: number, r: number, g: number, b: number, a: number, to = 255): void => {
  C[at + 3] = C[at + 3]! + (to - C[at + 3]!) * a + 0.5;
  C[at] = C[at]! + (r - C[at]!) * a + 0.5; C[at + 1] = C[at + 1]! + (g - C[at + 1]!) * a + 0.5; C[at + 2] = C[at + 2]! + (b - C[at + 2]!) * a + 0.5;
};

/** The dots within `radius` of a spot in space, on the side of the surface the spot is on: each one's distance as a share of the radius. */
function round(x: Texels, hit: Hit, radius: number, each: (t: number, at: number, k: number, far: number, u: number, v: number) => void, before?: (t: number) => void): number[] {
  const { P, N, T } = x.skin, [hx, hy, hz] = hit.at, f = 3 * hit.corner, nx = N[f]!, ny = N[f + 1]!, nz = N[f + 2]!;
  const list = touching(x, around(x.skin, hit, radius + x.long).ids);
  const r2 = radius * radius;
  for (const t of list) {
    const a = 3 * T[3 * t]!, b = 3 * T[3 * t + 1]!, c = 3 * T[3 * t + 2]!;
    if ((N[a]! + N[b]! + N[c]!) * nx + (N[a + 1]! + N[b + 1]! + N[c + 1]!) * ny + (N[a + 2]! + N[b + 2]! + N[c + 2]!) * nz < -0.9) continue; // (a face turned right away: a thin wall is not painted through)
    const ax = P[a]! - hx, ay = P[a + 1]! - hy, az = P[a + 2]! - hz;
    const bx = P[b]! - P[a]!, by = P[b + 1]! - P[a + 1]!, bz = P[b + 2]! - P[a + 2]!, cx = P[c]! - P[a]!, cy = P[c + 1]! - P[a + 1]!, cz = P[c + 2]! - P[a + 2]!;
    before?.(t);
    const n = x.at[2 * t + 1]!, uv = lattice(n);
    for (let k = 0, at = 4 * x.at[2 * t]!, end = per(n); k < end; k++, at += 4) {
      const u = uv[2 * k]!, v = uv[2 * k + 1]!, dx = ax + u * bx + v * cx, dy = ay + u * by + v * cy, dz = az + u * bz + v * cz, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < r2) each(t, at, k, Math.sqrt(d2) / radius, u, v);
    }
  }
  return list;
}

/** A stroke of spray as it goes: what was there, and how much the stroke has covered each dot of the triangles it has been on. */
export interface Stroke { kept: Kept; cover: Map<number, Float32Array>; /** what was there, spread to the finer lattice a triangle was given */ was?: Map<number, Uint8Array> }

/**
 * A dab of a stroke: each dot goes towards `colour` by the opacity times how much the stroke has covered it. `build` adds up, as an airbrush does; else passing again adds nothing.
 * The triangles changed.
 */
export function lay(x: Texels, s: Stroke, hit: Hit, radius: number, colour: Rgb, opacity: number, soft: number, build: boolean, mask: Float32Array | null): number[] {
  const changed = new Set<number>();
  // (a fine brush cuts the triangles it comes to finer, so that its edge is drawn)
  const before = (t: number): void => { if (!s.cover.has(t)) sharpen(x, s.kept, t, radius / 16); };
  round(x, hit, radius, (t, at, k, far) => {
    let cover = s.cover.get(t);
    if (!cover) { s.cover.set(t, (cover = new Float32Array(per(x.at[2 * t + 1]!)))); remember(x, s.kept, t); }
    const C = x.C;
    const f = falloff(far, soft), had = cover[k]!, now = build ? 1 - (1 - had) * (1 - 0.25 * f) : Math.max(had, f);
    if (now <= had) return;
    cover[k] = now;
    // (what was there may have been coarser than the triangle is now)
    let was = s.kept.get(t)!;
    if (was.length !== 4 * cover.length) {
      s.was ??= new Map();
      let spread = s.was.get(t);
      if (!spread) s.was.set(t, (spread = finer(was, x.at[2 * t + 1]!)));
      was = spread;
    }
    const a = opacity * now * (mask ? between(x, mask, t, k) : 1), j = 4 * k;
    C[at] = was[j]! + (colour[0] - was[j]!) * a + 0.5; C[at + 1] = was[j + 1]! + (colour[1] - was[j + 1]!) * a + 0.5; C[at + 2] = was[j + 2]! + (colour[2] - was[j + 2]!) * a + 0.5;
    C[at + 3] = was[j + 3]! + (255 - was[j + 3]!) * a + 0.5;
    changed.add(t);
  }, before);
  return [...changed];
}

/** A copy of a triangle's dots, spread to a lattice of `n` steps. */
function finer(block: Uint8Array, n: number): Uint8Array {
  const had = stepsFor(block.length / 4), uv = lattice(n), out = new Uint8Array(4 * per(n)), colour = [0, 0, 0, 0];
  for (let k = 0; k < per(n); k++) {
    colourIn(block, 0, had, uv[2 * k]!, uv[2 * k + 1]!, colour);
    out[4 * k] = colour[0]! + 0.5; out[4 * k + 1] = colour[1]! + 0.5; out[4 * k + 2] = colour[2]! + 0.5; out[4 * k + 3] = colour[3]! + 0.5;
  }
  return out;
}

/**
 * A dab of the blend: the colours at the corners are evened with their neighbours `passes` times over, and each dot under the brush takes some of what that makes between its corners.
 * The triangles changed.
 */
export function blend(x: Texels, kept: Kept, hit: Hit, radius: number, strength: number, soft: number, passes: number): number[] {
  const { skin } = x, { T, start, near } = skin;
  const ids = around(skin, hit, radius + 2 * x.long).ids, count = ids.length;
  x.slot.fill(0);
  for (let n = 0; n < count; n++) x.slot[ids[n]!] = n + 1;
  // a corner's colour is that of the corner dot of any triangle at it
  const corner = (i: number): number => { const t = x.tris[x.first[i]!]!, n = x.at[2 * t + 1]!, k = T[3 * t] === i ? 0 : T[3 * t + 1] === i ? n : per(n) - 1; return 4 * (x.at[2 * t]! + k); };
  let was = new Float32Array(4 * count), next = new Float32Array(4 * count);
  for (let n = 0; n < count; n++) { const at = corner(ids[n]!); for (let k = 0; k < 4; k++) was[4 * n + k] = x.C[at + k]!; }
  for (let pass = 0; pass < passes; pass++) {
    for (let n = 0; n < count; n++) {
      const i = ids[n]!, from = start[i]!, to = start[i + 1]!;
      let r = 0, g = 0, b = 0, p = 0, sum = 0;
      for (let k = from; k < to; k++) { const m = x.slot[near[k]!]! - 1; if (m >= 0) { r += was[4 * m]!; g += was[4 * m + 1]!; b += was[4 * m + 2]!; p += was[4 * m + 3]!; sum++; } }
      const q = 4 * n;
      next[q] = sum ? r / sum : was[q]!; next[q + 1] = sum ? g / sum : was[q + 1]!; next[q + 2] = sum ? b / sum : was[q + 2]!; next[q + 3] = sum ? p / sum : was[q + 3]!;
    }
    [was, next] = [next, was];
  }
  const changed = new Set<number>();
  const number = x.slot; // (`round` marks triangles, not these)
  round(x, hit, radius, (t, at, _k, far, u, v) => {
    const a = number[T[3 * t]!]! - 1, b = number[T[3 * t + 1]!]! - 1, c = number[T[3 * t + 2]!]! - 1;
    if (a < 0 || b < 0 || c < 0) return;
    remember(x, kept, t);
    const w = 1 - u - v;
    const mix = (k: number): number => w * was[4 * a + k]! + u * was[4 * b + k]! + v * was[4 * c + k]!;
    towards(x.C, at, mix(0), mix(1), mix(2), strength * falloff(far, soft), mix(3));
    changed.add(t);
  });
  return [...changed];
}

/** Whether a bent picture misses triangle `t` altogether: every corner lands further off it than the triangle is wide there. */
function outside(x: Texels, p: Patch, t: number, radius: number, warp: Warp): boolean {
  const [a, b, c] = [0, 1, 2].map((k) => { const i = x.slot[x.skin.T[3 * t + k]!]! - 1; return warp(p.x[i]! / radius, p.y[i]! / radius); });
  const gap = (u: number[], v: number[]): number => Math.hypot(u[0]! - v[0]!, u[1]! - v[1]!);
  const wide = Math.max(gap(a!, b!), gap(b!, c!), gap(c!, a!));
  return Math.min(Math.hypot(...a!), Math.hypot(...b!), Math.hypot(...c!)) > 1 + wide;
}
/** Where the last bend asked of `bent` went (kept here so that a dot costs no list of its own). */
const BENT = new Float64Array(2);
/** A bend worked once at the points of a fine net and read between them: a picture of a million dots asks it a million times. Beyond the net it is worked afresh. */
function bent(warp: Warp): (x: number, y: number) => void {
  const n = 257, far = 1.6, step = (2 * far) / (n - 1), net = new Float64Array(2 * n * n).fill(NaN);
  const node = (i: number, j: number): number => {
    const q = 2 * (j * n + i);
    if (Number.isNaN(net[q]!)) { const [u, v] = warp(i * step - far, j * step - far); net[q] = u; net[q + 1] = v; }
    return q;
  };
  return (x, y) => {
    const gx = (x + far) / step, gy = (y + far) / step, i = Math.floor(gx), j = Math.floor(gy);
    if (!(i >= 0 && j >= 0 && i < n - 1 && j < n - 1)) { const [u, v] = warp(x, y); BENT[0] = u; BENT[1] = v; return; }
    const a = node(i, j), b = node(i + 1, j), c = node(i, j + 1), d = node(i + 1, j + 1), fx = gx - i, fy = gy - j;
    for (let k = 0; k < 2; k++) BENT[k] = (net[a + k]! * (1 - fx) + net[b + k]! * fx) * (1 - fy) + (net[c + k]! * (1 - fx) + net[d + k]! * fx) * fy;
  };
}

/**
 * Gaps in what was just painted: places that carry no paint, with paint all round them over the surface, within `most` mm of it and inside what `covers` says the paint was meant for,
 * take the colour of the new paint round them, drawn across from corner to corner. The triangles changed.
 */
export function closeGaps(x: Texels, kept: Kept, painted: readonly number[], covers: (x: number, y: number, z: number) => boolean, most: number): number[] {
  const { P, T, start, near } = x.skin, corners = P.length / 3, far = new Float64Array(corners).fill(Infinity), queue: number[] = [];
  for (const t of painted) for (let k = 0; k < 3; k++) { const i = T[3 * t + k]!; if (far[i] !== 0) { far[i] = 0; queue.push(i); } }
  // (a painted triangle's corner may itself be bare: the distance is counted from the triangles reached)
  const reached: number[] = queue.slice();
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q]!;
    for (let e = start[i]!; e < start[i + 1]!; e++) {
      const j = near[e]!, to = far[i]! + Math.hypot(P[3 * j]! - P[3 * i]!, P[3 * j + 1]! - P[3 * i + 1]!, P[3 * j + 2]! - P[3 * i + 2]!);
      if (to > most || to >= far[j]! || !covers(P[3 * j]!, P[3 * j + 1]!, P[3 * j + 2]!)) continue;
      if (far[j] === Infinity) reached.push(j);
      far[j] = to; queue.push(j);
    }
  }
  // (where a corner's own dot stands in a block of `n` steps)
  const own = (t: number, i: number, n: number): number => (T[3 * t] === i ? 0 : T[3 * t + 1] === i ? n : per(n) - 1);
  /** A corner's standing: bare, or painted before and untouched now, or painted by this picture (whose colour is then in `of`). */
  const of = new Float64Array(4 * corners), has = new Uint8Array(corners), standing = new Int8Array(corners).fill(-1), BARE = 0, OLD = 1, NEW = 2;
  const stand = (i: number): number => {
    if (standing[i]! >= 0) return standing[i]!;
    let found = BARE;
    for (let e = x.first[i]!; e < x.first[i + 1]! && found !== NEW; e++) {
      const t = x.tris[e]!, n = x.at[2 * t + 1]!, at = 4 * (x.at[2 * t]! + own(t, i, n));
      if (x.C[at + 3]! < 128) continue;
      found = OLD;
      const was = kept.get(t);
      if (!was) continue;
      const q = 4 * own(t, i, stepsFor(was.length / 4));
      if ([0, 1, 2, 3].every((k) => was[q + k] === x.C[at + k])) continue;
      found = NEW;
      has[i] = 1;
      for (let k = 0; k < 4; k++) of[4 * i + k] = x.C[at + k]!;
    }
    return (standing[i] = found);
  };
  const out: number[] = [], C = x.C, within = new Set<number>();
  for (const i of reached) if (covers(P[3 * i]!, P[3 * i + 1]!, P[3 * i + 2]!)) within.add(i);
  // a gap is bare corners joined together with paint all round them: one that runs on beyond what was reached is no gap, and is left (so nothing spills on to what lies behind)
  const open = new Uint8Array(corners), met = new Uint8Array(corners), gaps: number[] = [];
  for (const first of within) {
    if (met[first] || stand(first) !== BARE) continue;
    const part = [first];
    let leaks = false;
    met[first] = 1;
    for (let q = 0; q < part.length; q++) {
      const i = part[q]!;
      for (let e = start[i]!; e < start[i + 1]!; e++) {
        const j = near[e]!;
        if (stand(j) !== BARE) continue;
        if (!within.has(j)) leaks = true;
        else if (!met[j]) { met[j] = 1; part.push(j); }
      }
    }
    for (const i of part) if (leaks) open[i] = 1; else gaps.push(i);
  }
  // the gaps are given their neighbours' colours, ring by ring
  for (const i of within) stand(i);
  let left = gaps;
  while (left.length) {
    const next: number[] = [], still: number[] = [];
    for (const i of left) {
      let n = 0, r = 0, g = 0, b = 0, p = 0;
      for (let e = start[i]!; e < start[i + 1]!; e++) { const j = near[e]!; stand(j); if (has[j] === 1) { r += of[4 * j]!; g += of[4 * j + 1]!; b += of[4 * j + 2]!; p += of[4 * j + 3]!; n++; } }
      if (!n) { still.push(i); continue; }
      of[4 * i] = r / n; of[4 * i + 1] = g / n; of[4 * i + 2] = b / n; of[4 * i + 3] = p / n;
      next.push(i);
    }
    if (!next.length) break;
    for (const i of next) has[i] = 1; // (only after the ring: each is made from what stood before it)
    left = still;
  }
  const corner = new Float64Array(12), known = [false, false, false];
  for (const t of touching(x, Int32Array.from(within))) {
    const a = T[3 * t]!, b = T[3 * t + 1]!, c = T[3 * t + 2]!;
    // (only a triangle wholly among those reached: a great flat one that merely starts here is not a gap)
    if (!within.has(a) || !within.has(b) || !within.has(c) || open[a] || open[b] || open[c]) continue;
    const from = 4 * x.at[2 * t]!, end = from + 4 * per(x.at[2 * t + 1]!);
    let at = from;
    while (at < end && C[at + 3]! >= 128) at += 4;
    if (at === end) continue;
    for (let j = 0; j < 3; j++) {
      const i = j === 0 ? a : j === 1 ? b : c;
      known[j] = has[i] === 1;
      for (let k = 0; k < 4; k++) corner[4 * j + k] = of[4 * i + k]!;
    }
    if (!known[0] && !known[1] && !known[2]) continue;
    remember(x, kept, t);
    out.push(t);
    const uv = lattice(x.at[2 * t + 1]!);
    for (at = from; at < end; at += 4) {
      if (C[at + 3]! >= 128) continue;
      const d = (at - from) / 4, u = uv[2 * d]!, v = uv[2 * d + 1]!, wa = known[0] ? 1 - u - v : 0, wb = known[1] ? u : 0, wc = known[2] ? v : 0, share = wa + wb + wc;
      if (share < 1e-6) continue;
      for (let k = 0; k < 4; k++) C[at + k] = (wa * corner[k]! + wb * corner[4 + k]! + wc * corner[8 + k]!) / share + 0.5;
    }
  }
  return out;
}

/** The sticker laid on the patch, `radius` mm from its middle to its rim, turned by `angle`. The triangles it reached. */
export function paste(x: Texels, kept: Kept, p: Patch, stamp: Stamp, angle: number, strength: number, soft: number, radius: number, warp?: Warp, finest = 0, zoom = 1): number[] {
  const c = Math.cos(angle), s = Math.sin(angle), { size, data } = stamp, out: number[] = [], reach = (1.5 * radius) ** 2;
  const spacing = Math.max(finest, (2 * radius) / (size * zoom)), bend = warp && bent(warp); // (`zoom`: how many times smaller than the circle the picture lands)
  // // (the dots as close as the picture's own pixels: no finer is wanted, and no coarser loses any; while it is only shown, no finer than the screen)
  for (const t of within(x, p)) {
    const i = x.slot[x.skin.T[3 * t]!]! - 1;
    if (!warp && p.x[i]! ** 2 + p.y[i]! ** 2 > (radius + x.long) ** 2) continue;
    if (warp && p.x[i]! ** 2 + p.y[i]! ** 2 > reach + x.long ** 2) continue;
    if (warp && outside(x, p, t, radius, warp)) continue;
    // (a picture thrown along a way lands only on what it meets first: nothing behind)
    const front = p.front, deep = p.deep, ids = front ? [0, 1, 2].map((k) => x.slot[x.skin.T[3 * t + k]!]! - 1) : [];
    if (front && !ids.some((i) => inFront(front, p.x[i]!, p.y[i]!, deep![i]!))
      && !inFront(front, (p.x[ids[0]!]! + p.x[ids[1]!]! + p.x[ids[2]!]!) / 3, (p.y[ids[0]!]! + p.y[ids[1]!]! + p.y[ids[2]!]!) / 3, (deep![ids[0]!]! + deep![ids[1]!]! + deep![ids[2]!]!) / 3)) continue;
    remember(x, kept, t);
    sharpen(x, kept, t, spacing);
    out.push(t);
    const C = x.C, uv = lattice(x.at[2 * t + 1]!);
    flat(x, p, t, (at, k, px, py) => {
      if (front) {
        const a = deep![ids[0]!]!;
        if (!inFront(front, px, py, a + uv[2 * k]! * (deep![ids[1]!]! - a) + uv[2 * k + 1]! * (deep![ids[2]!]! - a))) return;
      }
      let fx = px / radius, fy = py / radius;
      if (bend) { bend(fx, fy); fx = BENT[0]!; fy = BENT[1]!; }
      if (fx * fx + fy * fy >= 1) return;
      // (the picture turns by `angle` anticlockwise: the place is turned back to find what lands on it)
      const u = Math.min(size - 1, Math.max(0, ((c * fx + s * fy) / 2 + 0.5) * (size - 1))), v = Math.min(size - 1, Math.max(0, (0.5 - (c * fy - s * fx) / 2) * (size - 1)));
      const u0 = u | 0, v0 = v | 0, u1 = Math.min(size - 1, u0 + 1), v1 = Math.min(size - 1, v0 + 1), fu = u - u0, fv = v - v0;
      const a00 = 4 * (v0 * size + u0), a10 = 4 * (v0 * size + u1), a01 = 4 * (v1 * size + u0), a11 = 4 * (v1 * size + u1), w00 = (1 - fu) * (1 - fv), w10 = fu * (1 - fv), w01 = (1 - fu) * fv, w11 = fu * fv;
      towards(C, at, data[a00]! * w00 + data[a10]! * w10 + data[a01]! * w01 + data[a11]! * w11,
        data[a00 + 1]! * w00 + data[a10 + 1]! * w10 + data[a01 + 1]! * w01 + data[a11 + 1]! * w11,
        data[a00 + 2]! * w00 + data[a10 + 2]! * w10 + data[a01 + 2]! * w01 + data[a11 + 2]! * w11,
        strength * falloff(Math.sqrt(fx * fx + fy * fy), soft) * ((data[a00 + 3]! * w00 + data[a10 + 3]! * w10 + data[a01 + 3]! * w01 + data[a11 + 3]! * w11) / 255));
    });
  }
  return out;
}

// ---------- reading the paint: a colour anywhere on a triangle ----------

/** The colour at `u` of the way to the second corner and `v` to the third, between the three dots round it (as the screen draws it). */
export function colourAt(x: Texels, t: number, u: number, v: number, out: number[]): void {
  colourIn(x.C, x.at[2 * t]!, x.at[2 * t + 1]!, u, v, out);
}
/** The same in the dots of one triangle of `n` steps, which begin at `base`. */
function colourIn(C: Uint8Array, base: number, n: number, u: number, v: number, out: number[]): void {
  const a = Math.max(0, u * n), b = Math.max(0, v * n);
  let i = Math.min(n - 1, a | 0), j = Math.min(n - 1, b | 0);
  if (i + j > n - 1) { if (i > j) i = n - 1 - j; else j = n - 1 - i; }
  const fa = Math.min(1, a - i), fb = Math.min(1, b - j);
  const upper = fa + fb > 1 && i + j < n - 1;
  const p = 4 * (base + (upper ? dot(n, i + 1, j + 1) : dot(n, i, j))), q = 4 * (base + dot(n, i + 1, j)), r = 4 * (base + dot(n, i, j + 1));
  const wp = upper ? fa + fb - 1 : 1 - fa - fb, wq = upper ? 1 - fb : fa, wr = upper ? 1 - fa : fb;
  for (let k = 0; k < 4; k++) out[k] = C[p + k]! * wp + C[q + k]! * wq + C[r + k]! * wr;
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
export interface Grab { patch: Patch; picture: Uint8Array; brush: number; /** how close the dots stand where the paint is finest, mm */ spacing: number }

export function grab(x: Texels, patch: Patch, brush: number): Grab {
  const picture = new Uint8Array(GRID * GRID * 4), R = patch.radius, T = x.skin.T, colour = [0, 0, 0, 0];
  const on = (v: number): number => ((v / R + 1) / 2) * (GRID - 1);
  let spacing = Infinity;
  for (const t of within(x, patch)) {
    spacing = Math.min(spacing, x.edge[t]! / x.at[2 * t + 1]!);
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
        picture[at] = colour[0]! + 0.5; picture[at + 1] = colour[1]! + 0.5; picture[at + 2] = colour[2]! + 0.5; picture[at + 3] = 1.5 + (colour[3]! * 254) / 255;
      }
    }
  }
  return { patch, picture, brush, spacing: Math.max(spacing, (2 * R) / GRID) }; // (finer than the picture taken of it would gain nothing)
}

/** The held picture's colour at a place of the patch (mm) put at `at` of the colours; where the picture has none, nothing changes. */
function sample({ patch, picture }: Grab, px: number, py: number, C: Uint8Array, at: number): void {
  const R = patch.radius, gx = ((px / R + 1) / 2) * (GRID - 1), gy = ((py / R + 1) / 2) * (GRID - 1), x0 = Math.floor(gx), y0 = Math.floor(gy);
  let r = 0, g = 0, b = 0, p = 0, sum = 0;
  for (let j = y0; j <= y0 + 1; j++) for (let i = x0; i <= x0 + 1; i++) {
    if (i < 0 || j < 0 || i >= GRID || j >= GRID || !picture[4 * (j * GRID + i) + 3]) continue;
    const w = (1 - Math.abs(gx - i)) * (1 - Math.abs(gy - j)) + 1e-6, q = 4 * (j * GRID + i);
    r += w * picture[q]!; g += w * picture[q + 1]!; b += w * picture[q + 2]!; p += w * (picture[q + 3]! - 1); sum += w;
  }
  if (sum) { C[at] = r / sum + 0.5; C[at + 1] = g / sum + 0.5; C[at + 2] = b / sum + 0.5; C[at + 3] = ((p / sum) * 255) / 254 + 0.5; }
}

/** Paint already there, reshaped by the cage: `g` holds it as it was. Beyond `radius` nothing moves, and what the net leaves in place is left as it is. */
export function reshape(x: Texels, kept: Kept, g: Grab, radius: number, warp: Warp): number[] {
  const out: number[] = [];
  for (const t of within(x, g.patch)) {
    let changed = false;
    const corners = [0, 1, 2].map((k) => x.slot[x.skin.T[3 * t + k]!]! - 1);
    if (corners.some((i) => Math.abs(g.patch.x[i]!) < radius + x.long && Math.abs(g.patch.y[i]!) < radius + x.long)) sharpen(x, kept, t, g.spacing);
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
    if ([0, 1, 2].some((k) => { const i = x.slot[x.skin.T[3 * t + k]!]! - 1; return patch.x[i]! ** 2 + patch.y[i]! ** 2 < (brush + x.long) ** 2; })) sharpen(x, kept, t, g.spacing);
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
    const from = 4 * x.at[2 * t]!, dots = per(x.at[2 * t + 1]!), was = C.slice(from, from + 4 * dots);
    for (let k = 0; k < dots; k++) each(from + 4 * k, t, k);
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

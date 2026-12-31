// Views to 3D model (`dec_scan_views`): the object cut from its background, and the fine relief of a depth reading. Pure.

export interface Pixels { data: Uint8ClampedArray; w: number; h: number }
/** The object found in a picture: its box in the picture's pixels and which pixels of the box are object (1). */
export interface Shape { box: [number, number, number, number]; mask: Uint8Array }

/** The background is what can be reached from the border in nearly the border's colour (or what is see-through, where the picture has that);
 *  `tolerance` is how near, 0 to 255 or so. The largest thing left is the object. Null: nothing was told apart. */
export function cutOut({ data, w, h }: Pixels, tolerance: number): Shape | null {
  const n = w * h, border: number[] = [];
  for (let x = 0; x < w; x++) border.push(x, (h - 1) * w + x);
  for (let y = 1; y < h - 1; y++) border.push(y * w, y * w + w - 1);
  const clear = border.some((i) => data[4 * i + 3]! < 128);
  const ground = [0, 1, 2].map((c) => border.map((i) => data[4 * i + c]!).sort((a, b) => a - b)[border.length >> 1]!);
  const far = (i: number): number => Math.hypot(data[4 * i]! - ground[0]!, data[4 * i + 1]! - ground[1]!, data[4 * i + 2]! - ground[2]!);
  const step = (i: number, j: number): number => Math.hypot(data[4 * i]! - data[4 * j]!, data[4 * i + 1]! - data[4 * j + 1]!, data[4 * i + 2]! - data[4 * j + 2]!);
  const out = new Uint8Array(n), stack: number[] = [];
  const reach = (i: number, from: number): void => {
    if (out[i]) return;
    // (a background that shades slowly is followed, as long as it stays somewhat near the border's colour)
    const behind = clear ? data[4 * i + 3]! < 128 : far(i) < tolerance || (from >= 0 && step(i, from) < tolerance / 6 && far(i) < 1.8 * tolerance);
    if (behind) { out[i] = 1; stack.push(i); }
  };
  for (const i of border) reach(i, -1);
  const round = (i: number): number[] => { const x = i % w; return [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w].filter((j) => j >= 0 && j < n); };
  while (stack.length) { const i = stack.pop()!; for (const j of round(i)) reach(j, i); }
  const seen = new Uint8Array(n);
  const patch = (s: number, is: (j: number) => boolean): number[] => {
    const part = [s]; seen[s] = 1;
    for (let k = 0; k < part.length; k++) for (const j of round(part[k]!)) if (!seen[j] && is(j)) { seen[j] = 1; part.push(j); }
    return part;
  };
  let best: number[] = [];
  for (let s = 0; s < n; s++) if (!out[s] && !seen[s]) { const part = patch(s, (j) => !out[j]); if (part.length > best.length) best = part; }
  if (best.length < n * 0.01 || best.length > n * 0.98) return null;
  const solid = new Uint8Array(n);
  for (const i of best) solid[i] = 1;
  // a gap right through the object (inside a handle, between legs): shut in, and plainly the background's colour
  if (!clear) {
    seen.fill(0);
    const like = (j: number): boolean => solid[j] === 1 && far(j) < tolerance / 2;
    for (let s = 0; s < n; s++) if (!seen[s] && like(s)) { const part = patch(s, like); if (part.length > best.length * 0.01) for (const i of part) solid[i] = 0; }
  }
  return boxed(solid, best, w, h);
}

/** The pixels of `solid` as a shape: their box, and which pixels of it they are. */
function boxed(solid: Uint8Array, pixels: number[], w: number, h: number): Shape {
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (const i of pixels) { const x = i % w, y = (i / w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1, mask = new Uint8Array(bw * bh);
  for (let y = 0; y < bh; y++) mask.set(solid.subarray((y0 + y) * w + x0, (y0 + y) * w + x0 + bw), y * bw);
  return { box: [x0, y0, bw, bh], mask };
}

/** A depth reading (larger is nearer) at any place of a picture `w` by `h` that it is a reading of. */
function reader(depth: { data: Float32Array; w: number; h: number }, w: number, h: number): (x: number, y: number) => number {
  const d = depth.data;
  return (x, y) => {
    const u = Math.min(depth.w - 1, Math.max(0, ((x + 0.5) * depth.w) / w - 0.5)), v = Math.min(depth.h - 1, Math.max(0, ((y + 0.5) * depth.h) / h - 0.5));
    const x0 = Math.floor(u), y0 = Math.floor(v), x1 = Math.min(depth.w - 1, x0 + 1), y1 = Math.min(depth.h - 1, y0 + 1), fx = u - x0, fy = v - y0;
    return (d[y0 * depth.w + x0]! * (1 - fx) + d[y0 * depth.w + x1]! * fx) * (1 - fy) + (d[y1 * depth.w + x0]! * (1 - fx) + d[y1 * depth.w + x1]! * fx) * fy;
  };
}

/** The object as what stands before the background in a depth reading of the whole picture: for a background that colour does not tell
 *  apart. `tolerance` as in `cutOut`, 35 the usual: more takes more away. Null: nothing stands out. */
export function cutByDepth(w: number, h: number, depth: { data: Float32Array; w: number; h: number }, tolerance: number): Shape | null {
  const n = w * h, at = reader(depth, w, h), z = new Float32Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) z[y * w + x] = at(x, y);
  // the background is what the two sides of each row show, the lower of the two (a floor or a light makes it nearer towards the foot, and
  // an object may touch one side)
  const edge = Math.max(1, Math.round(w / 40)), middle = (y: number, x0: number): number => Array.from(z.subarray(y * w + x0, y * w + x0 + edge)).sort((a, b) => a - b)[edge >> 1]!;
  const ground = Array.from({ length: h }, (_, y) => Math.min(middle(y, 0), middle(y, w - edge)));
  const near = z.slice().sort()[Math.floor(n * 0.98)]!, far = ground.slice().sort((a, b) => a - b)[h >> 1]!;
  if (!(near > far)) return null;
  const rise = (near - far) * Math.min(0.8, Math.max(0.04, 0.16 + (tolerance - 35) / 250));
  const stands = (i: number): boolean => z[i]! - ground[(i / w) | 0]! > rise;
  const solid = new Uint8Array(n), seen = new Uint8Array(n);
  let best: number[] = [];
  for (let s = 0; s < n; s++) {
    if (seen[s] || !stands(s)) continue;
    const part = [s]; seen[s] = 1;
    for (let k = 0; k < part.length; k++) {
      const i = part[k]!, x = i % w;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < n && !seen[j] && stands(j)) { seen[j] = 1; part.push(j); }
    }
    if (part.length > best.length) best = part;
  }
  if (best.length < n * 0.01 || best.length > n * 0.95) return null;
  for (const i of best) solid[i] = 1;
  return boxed(solid, best, w, h);
}

/** How alike two cuts of one picture are: shared pixels over all pixels of either. */
export function alike(a: Shape, b: Shape): number {
  const [ax, ay, aw] = a.box, [bx, by, bw, bh] = b.box;
  let both = 0, na = 0, nb = 0;
  for (let i = 0; i < a.mask.length; i++) if (a.mask[i]) {
    na++;
    const x = ax + (i % aw) - bx, y = ay + ((i / aw) | 0) - by;
    if (x >= 0 && y >= 0 && x < bw && y < bh && b.mask[y * bw + x]) both++;
  }
  for (const m of b.mask) nb += m;
  return both / Math.max(1, na + nb - both);
}

/** The object of a picture: what colour tells apart, where the depth reading agrees or there is none; otherwise what the depth reading
 *  stands out (a background of wood or cloth, which colour does not tell from the object). Null: nothing was told apart. */
export function objectIn(picture: Pixels, depth: { data: Float32Array; w: number; h: number } | null, tolerance: number): Shape | null {
  const colour = cutOut(picture, tolerance), deep = depth && cutByDepth(picture.w, picture.h, depth, tolerance);
  return !deep || (colour && alike(colour, deep) > 0.9) ? colour : deep;
}

/** The depth reading of a whole picture over the object's box, 0 at its farthest to 1 at its nearest: the broad shape of what the
 *  camera saw. Outside the object 0. */
export function nearOf({ box: [bx, by, bw, bh], mask }: Shape, w: number, h: number, depth: { data: Float32Array; w: number; h: number }): Float32Array {
  const at = reader(depth, w, h), out = new Float32Array(bw * bh);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) out[y * bw + x] = at(bx + x, by + y);
  const inside = out.filter((_, i) => mask[i]).sort();
  const low = inside[Math.floor(inside.length * 0.01)] ?? 0, span = Math.max(1e-6, (inside[Math.floor(inside.length * 0.99)] ?? 1) - low);
  return out.map((v, i) => (mask[i] ? Math.min(1, Math.max(0, (v - low) / span)) : 0));
}

function blur(a: Float32Array, w: number, h: number, r: number): Float32Array {
  const pass = (from: Float32Array, count: number, length: number, stride: number, next: number): Float32Array => {
    const to = new Float32Array(from.length);
    for (let line = 0; line < count; line++) {
      const at = (k: number): number => from[line * next + Math.min(length - 1, Math.max(0, k)) * stride]!;
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += at(k);
      for (let k = 0; k < length; k++) { to[line * next + k * stride] = sum / (2 * r + 1); sum += at(k + r + 1) - at(k - r); }
    }
    return to;
  };
  return pass(pass(a, h, w, 1, w), w, h, w, 1);
}

/** What of a depth reading of the object's box is finer than its broad shape, positive towards the viewer, as shares of the object's height
 *  (the depth model's numbers are no measure of distance, only of what stands out). Faded out at the outline. */
export function reliefOf({ box: [, , w, h], mask }: Shape, depth: { data: Float32Array; w: number; h: number }): Float32Array {
  const at = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = Math.min(depth.w - 1, Math.max(0, ((x + 0.5) * depth.w) / w - 0.5)), v = Math.min(depth.h - 1, Math.max(0, ((y + 0.5) * depth.h) / h - 0.5));
    const x0 = Math.floor(u), y0 = Math.floor(v), x1 = Math.min(depth.w - 1, x0 + 1), y1 = Math.min(depth.h - 1, y0 + 1), fx = u - x0, fy = v - y0, d = depth.data;
    at[y * w + x] = (d[y0 * depth.w + x0]! * (1 - fx) + d[y0 * depth.w + x1]! * fx) * (1 - fy) + (d[y1 * depth.w + x0]! * (1 - fx) + d[y1 * depth.w + x1]! * fx) * fy;
  }
  const inside = at.filter((_, i) => mask[i]).sort();
  const span = Math.max(1e-6, (inside[Math.floor(inside.length * 0.98)] ?? 1) - (inside[Math.floor(inside.length * 0.02)] ?? 0));
  const r = Math.max(2, Math.round(h / 40));
  const weight = blur(Float32Array.from(mask), w, h, r), sum = blur(at.map((v, i) => (mask[i] ? v / span : 0)), w, h, r);
  // (the share of object round about tells how near the outline a pixel is: at the outline it is about half)
  return at.map((v, i) => (mask[i] ? Math.min(0.08, Math.max(-0.08, v / span - sum[i]! / Math.max(1e-6, weight[i]!))) * Math.min(1, Math.max(0, weight[i]! * 2 - 1)) : 0));
}

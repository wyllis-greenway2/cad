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

/** Every pixel within `r` (by rows, then by columns) of one that is set; `all`: only where every one within `r` is set. */
function spread(mask: Uint8Array, w: number, h: number, r: number, all: boolean): Uint8Array {
  let from = mask;
  for (const [count, length, stride, next] of [[h, w, 1, w], [w, h, w, 1]] as const) {
    const to = new Uint8Array(w * h);
    for (let line = 0; line < count; line++) {
      const at = (k: number): number => from[line * next + Math.min(length - 1, Math.max(0, k)) * stride]!;
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += at(k);
      for (let k = 0; k < length; k++) { to[line * next + k * stride] = (all ? sum === 2 * r + 1 : sum > 0) ? 1 : 0; sum += at(k + r + 1) - at(k - r); }
    }
    from = to;
  }
  return from;
}

/** A line drawing: dark lines on a light paper of any tint, the object's inside as much paper as the outside. The object is what the lines
 *  enclose (small breaks in them shut), with the dimension and leader lines, which enclose nothing, worn away. What is paper inside it is not
 *  a gap, and a depth reading says nothing of it. `tolerance` as in `cutOut`: more takes fainter lines for paper. Null: not a drawing. */
export function drawingIn({ data, w, h }: Pixels, tolerance = 35): Shape | null {
  const n = w * h, border: number[] = [];
  for (let x = 0; x < w; x++) border.push(x, (h - 1) * w + x);
  for (let y = 1; y < h - 1; y++) border.push(y * w, y * w + w - 1);
  const paper = [0, 1, 2].map((c) => border.map((i) => data[4 * i + c]!).sort((a, b) => a - b)[border.length >> 1]!);
  const light = (paper[0]! + paper[1]! + paper[2]!) / 3;
  if (light < 120) return null;
  // ink is what is clearly darker than the paper
  const ink = new Uint8Array(n), dark = light - Math.max(28, 1.4 * tolerance);
  let near = 0, inked = 0;
  for (let i = 0; i < n; i++) {
    const r = data[4 * i]!, g = data[4 * i + 1]!, b = data[4 * i + 2]!;
    if (Math.hypot(r - paper[0]!, g - paper[1]!, b - paper[2]!) < 40) near++;
    if ((r + g + b) / 3 < dark) { ink[i] = 1; inked++; }
  }
  // (mostly bare paper, and little ink: a photograph on a plain ground has its object's mass in it)
  if (near < 0.75 * n || !inked || inked > 0.16 * n) return null;
  // small breaks in the lines are shut before the paper is flooded from the border
  const shut = Math.max(1, Math.round(Math.max(w, h) / 500)), wall = spread(ink, w, h, shut, false);
  const out = new Uint8Array(n), stack: number[] = [];
  const reach = (i: number): void => { if (!out[i] && !wall[i]) { out[i] = 1; stack.push(i); } };
  for (const i of border) reach(i);
  while (stack.length) { const i = stack.pop()!, x = i % w; if (x > 0) reach(i - 1); if (x < w - 1) reach(i + 1); if (i >= w) reach(i - w); if (i < n - w) reach(i + w); }
  // back to the lines' own width, then what is no wider than a drawn line is worn away
  const filled = spread(Uint8Array.from(out, (o) => (o ? 0 : 1)), w, h, shut, true);
  const thin = Math.max(2, Math.round(Math.max(w, h) / 220)), solid = spread(spread(filled, w, h, thin, true), w, h, thin, false);
  const seen = new Uint8Array(n);
  let best: number[] = [];
  for (let s = 0; s < n; s++) {
    if (seen[s] || !solid[s]) continue;
    const part = [s]; seen[s] = 1;
    for (let k = 0; k < part.length; k++) {
      const i = part[k]!, x = i % w;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < n && !seen[j] && solid[j]) { seen[j] = 1; part.push(j); }
    }
    if (part.length > best.length) best = part;
  }
  if (best.length < n * 0.01 || best.length > n * 0.98) return null;
  let white = 0, inside = new Uint8Array(n);
  for (const i of best) { inside[i] = 1; if (!ink[i]) white++; }
  return white > 0.75 * best.length ? boxed(inside, best, w, h) : null;
}

/** Whether the picture's background is one flat colour (or see-through): nearly all of its border is that colour, or nearly. */
export function flatGround({ data, w, h }: Pixels): boolean {
  const border: number[] = [];
  for (let x = 0; x < w; x++) border.push(x, (h - 1) * w + x);
  for (let y = 1; y < h - 1; y++) border.push(y * w, y * w + w - 1);
  if (border.some((i) => data[4 * i + 3]! < 128)) return true;
  const ground = [0, 1, 2].map((c) => border.map((i) => data[4 * i + c]!).sort((a, b) => a - b)[border.length >> 1]!);
  return border.filter((i) => Math.hypot(data[4 * i]! - ground[0]!, data[4 * i + 1]! - ground[1]!, data[4 * i + 2]! - ground[2]!) < 8).length > 0.9 * border.length;
}

/** The object of a picture: what colour tells apart, on a flat background or where the depth reading agrees or there is none; otherwise what
 *  the depth reading stands out (a background of wood or cloth, which colour does not tell from the object). Null: nothing was told apart. */
export function objectIn(picture: Pixels, depth: { data: Float32Array; w: number; h: number } | null, tolerance: number): Shape | null {
  const colour = cutOut(picture, tolerance), deep = depth && cutByDepth(picture.w, picture.h, depth, tolerance);
  return !deep || (colour && (flatGround(picture) || alike(colour, deep) > 0.9)) ? colour : deep;
}

/** The depth reading of a whole picture over the object's box, 0 at its farthest to 1 at its nearest: the broad shape of what the
 *  camera saw. Outside the object 0. */
export function nearOf({ box: [bx, by, bw, bh], mask }: Shape, w: number, h: number, depth: { data: Float32Array; w: number; h: number }): Float32Array {
  const at = reader(depth, w, h), out = new Float32Array(bw * bh);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) out[y * bw + x] = at(bx + x, by + y);
  // (smoothed within the object: this says only the broad shape, and a groove must not dig into the solid)
  const r = Math.max(1, Math.round(bh / 60)), weight = blur(Float32Array.from(mask), bw, bh, r), sum = blur(out.map((v, i) => (mask[i] ? v : 0)), bw, bh, r);
  for (let i = 0; i < out.length; i++) if (mask[i]) out[i] = sum[i]! / Math.max(1e-6, weight[i]!);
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

/** A surface as Impression makes it for a view's object (`main.ts` lends it): heights on a grid of `nx` by `ny` cells, 1 the depth asked
 *  for, and which corners are object. */
export interface Heights { nx: number; ny: number; height: Float32Array; inside: Uint8Array }
/** What is pressed onto the solid: `w` by `h` points over the object's box. */
export interface Pressed { data: Float32Array; w: number; h: number }

/** The part of those heights finer than the broad shape, positive towards the viewer (the broad shape is the other views' to say). Faded out
 *  at the outline. */
export function finerOf({ nx, ny, height, inside }: Heights): Pressed {
  const w = nx + 1, h = ny + 1, r = Math.max(2, Math.round(h / 20));
  const weight = blur(Float32Array.from(inside), w, h, r), sum = blur(height.map((v, i) => (inside[i] ? v : 0)), w, h, r);
  // (the share of object round about tells how near the outline a point is: at the outline it is about half)
  return { w, h, data: height.map((v, i) => (inside[i] ? Math.min(0.25, Math.max(-0.25, v - sum[i]! / Math.max(1e-6, weight[i]!))) * Math.min(1, Math.max(0, weight[i]! * 2 - 1)) : 0)) };
}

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
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (const i of best) { const x = i % w, y = (i / w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1, mask = new Uint8Array(bw * bh);
  for (let y = 0; y < bh; y++) mask.set(solid.subarray((y0 + y) * w + x0, (y0 + y) * w + x0 + bw), y * bw);
  return { box: [x0, y0, bw, bh], mask };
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

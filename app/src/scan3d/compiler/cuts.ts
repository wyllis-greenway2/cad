// The deep cuts a photo shows, to be pressed into the depth (`dec_scan3d`): the depth model rounds grooves off. A groove is a ratio darker
// than what is round it, however brightly that part is lit; grain is finer and fainter, so a smooth board is left alone. Pure.
import type { Pixels, Found, Depth } from "./relief.ts";

// how much darker (in the logarithm of the light) a point must be to be cut at all, and to be cut at full depth
const FLOOR = 0.16, FULL = 0.75;

/** Each line of `a` (rows, or columns) made over by `line`. */
function byLines(a: Float32Array, w: number, h: number, line: (from: Float32Array, to: Float32Array) => void): Float32Array {
  const out = new Float32Array(a.length);
  for (const [count, length, step, next] of [[h, w, 1, w], [w, h, w, 1]] as const) {
    const from = new Float32Array(length), to = new Float32Array(length), source = count === h ? a : out.slice();
    for (let l = 0; l < count; l++) {
      for (let k = 0; k < length; k++) from[k] = source[l * next + k * step]!;
      line(from, to);
      for (let k = 0; k < length; k++) out[l * next + k * step] = to[k]!;
    }
  }
  return out;
}

/** The mean over a square of side 2r+1. */
const mean = (a: Float32Array, w: number, h: number, r: number): Float32Array => byLines(a, w, h, (from, to) => {
  const at = (k: number): number => from[Math.min(from.length - 1, Math.max(0, k))]!;
  let sum = 0;
  for (let k = -r; k <= r; k++) sum += at(k);
  for (let k = 0; k < from.length; k++) { to[k] = sum / (2 * r + 1); sum += at(k + r + 1) - at(k - r); }
});

/** The highest (`sign` 1) or lowest (-1) over a square of side 2r+1. */
const extreme = (a: Float32Array, w: number, h: number, r: number, sign: 1 | -1): Float32Array => byLines(a, w, h, (from, to) => {
  // (the places still in the window, their values falling in the sense asked for: each is taken in and dropped once)
  const held = new Int32Array(from.length);
  let head = 0, tail = 0, next = 0;
  for (let k = 0; k < from.length; k++) {
    for (; next < from.length && next <= k + r; next++) {
      while (tail > head && sign * from[held[tail - 1]!]! <= sign * from[next]!) tail--;
      held[tail++] = next;
    }
    while (held[head]! < k - r) head++;
    to[k] = from[held[head]!]!;
  }
});

/** How deep each point of the panel's box is cut, 0 to 1. */
export function deepCuts(picture: Pixels, { box: [bx, by, w, h] }: Found): Depth {
  const light = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = 4 * ((by + y) * picture.w + bx + x);
    light[y * w + x] = Math.log(0.299 * picture.data[p]! + 0.587 * picture.data[p + 1]! + 0.114 * picture.data[p + 2]! + 12);
  }
  const side = Math.max(w, h), soft = Math.max(1, Math.round(side / 900));
  const v = mean(mean(light, w, h, soft), w, h, soft);
  const out = new Float32Array(w * h);
  for (const part of [200, 80, 36]) { // (narrow to broad grooves)
    const r = Math.max(1, Math.round(side / part)), shut = extreme(extreme(v, w, h, r, 1), w, h, r, -1);
    for (let i = 0; i < out.length; i++) out[i] = Math.max(out[i]!, shut[i]! - v[i]!);
  }
  const data = mean(out, w, h, 1).map((d) => Math.min(1, Math.max(0, (d - FLOOR) / (FULL - FLOOR))) ** 0.8);
  return { data, w, h };
}

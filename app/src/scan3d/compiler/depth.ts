// The panel's picture as the depth model takes it (`dec_scan3d`). Pure: pixels in, numbers out.
import { blur, type Pixels, type Found, type Depth } from "./relief.ts";

/** Red, green and blue planes of `w` by `h` points, each less its usual mean and over its usual spread. */
export interface ModelInput { data: Float32Array; w: number; h: number }

const MEAN = [0.485, 0.456, 0.406], SPREAD = [0.229, 0.224, 0.225];

/** The panel's box at `long` points on its longer side; both sides a whole number of the model's 14 point patches. */
export function inputOf(picture: Pixels, [bx, by, bw, bh]: Found["box"], long: number): ModelInput {
  const patches = (side: number): number => 14 * Math.max(2, Math.round((side * long) / Math.max(bw, bh) / 14));
  const w = patches(bw), h = patches(bh), data = new Float32Array(3 * w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = Math.min(bw - 1, Math.max(0, ((i + 0.5) * bw) / w - 0.5)), y = Math.min(bh - 1, Math.max(0, ((j + 0.5) * bh) / h - 0.5));
    const x0 = Math.floor(x), y0 = Math.floor(y), x1 = Math.min(bw - 1, x0 + 1), y1 = Math.min(bh - 1, y0 + 1), fx = x - x0, fy = y - y0;
    for (let c = 0; c < 3; c++) {
      const at = (px: number, py: number): number => picture.data[4 * ((by + py) * picture.w + bx + px) + c]!;
      const v = (at(x0, y0) * (1 - fx) + at(x1, y0) * fx) * (1 - fy) + (at(x0, y1) * (1 - fx) + at(x1, y1) * fx) * fy;
      data[c * w * h + j * w + i] = (v / 255 - MEAN[c]!) / SPREAD[c]!;
    }
  }
  return { data, w, h };
}

// Close-ups (`dec_scan3d`): the model, given the whole panel, rounds its grooves off; given a part of it, it reads them. Each close-up is set
// to the whole reading's scale and only what of it is finer than the whole's is taken, so the broad shape stays the whole's.

/** The close-ups of a panel `w` by `h`: squares a third of its longer side, half over one another, as boxes within it. */
export function closeUps(w: number, h: number): [number, number, number, number][] {
  const size = closeUpSide(w, h), step = Math.round(size / 2);
  const spots = (n: number): number[] => [...new Set(Array.from({ length: Math.ceil(Math.max(1, n - step) / step) }, (_, i) => Math.min(i * step, Math.max(0, n - size))))];
  return spots(h).flatMap((y) => spots(w).map((x): [number, number, number, number] => [x, y, Math.min(size, w - x), Math.min(size, h - y)]));
}
const closeUpSide = (w: number, h: number): number => Math.max(56, Math.round(Math.max(w, h) / 3));

/** `d` at `w` by `h` points. */
export function resized(d: Depth, w: number, h: number): Depth {
  const data = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = Math.min(d.w - 1, Math.max(0, ((i + 0.5) * d.w) / w - 0.5)), y = Math.min(d.h - 1, Math.max(0, ((j + 0.5) * d.h) / h - 0.5));
    const x0 = Math.floor(x), y0 = Math.floor(y), x1 = Math.min(d.w - 1, x0 + 1), y1 = Math.min(d.h - 1, y0 + 1), fx = x - x0, fy = y - y0;
    data[j * w + i] = (d.data[y0 * d.w + x0]! * (1 - fx) + d.data[y0 * d.w + x1]! * fx) * (1 - fy) + (d.data[y1 * d.w + x0]! * (1 - fx) + d.data[y1 * d.w + x1]! * fx) * fy;
  }
  return { data, w, h };
}

/** The fine shape the close-ups add to the whole reading (given at the panel's own size), taken in one at a time and blended where they overlap. */
export function fineShape(whole: Depth): { add(box: [number, number, number, number], reading: Depth): void; done(): Float32Array } {
  const { w, h } = whole, sum = new Float32Array(w * h), weight = new Float32Array(w * h), r = Math.round(closeUpSide(w, h) / 24);
  return {
    add([bx, by, bw, bh], reading) {
      const close = resized(reading, bw, bh).data, under = new Float32Array(bw * bh);
      for (let j = 0; j < bh; j++) under.set(whole.data.subarray((by + j) * w + bx, (by + j) * w + bx + bw), j * bw);
      // (the scale and level that bring the close-up nearest to the whole, by least squares)
      let mc = 0, mu = 0, cc = 0, cu = 0;
      for (let i = 0; i < close.length; i++) { mc += close[i]!; mu += under[i]!; }
      mc /= close.length; mu /= close.length;
      for (let i = 0; i < close.length; i++) { const c = close[i]! - mc; cc += c * c; cu += c * (under[i]! - mu); }
      const scale = cc > 0 ? cu / cc : 0;
      const apart = close.map((c, i) => mu + scale * (c - mc) - under[i]!);
      const broad = blur(blur(blur(apart, bw, bh, r), bw, bh, r), bw, bh, r);
      const fall = (k: number, n: number): number => 0.5 - 0.5 * Math.cos((2 * Math.PI * (k + 1)) / (n + 1));
      for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) {
        const at = (by + j) * w + bx + i, k = j * bw + i, share = fall(i, bw) * fall(j, bh) + 1e-4;
        sum[at] = sum[at]! + share * (apart[k]! - broad[k]!); weight[at] = weight[at]! + share;
      }
    },
    done: () => sum.map((v, i) => v / Math.max(1e-9, weight[i]!)),
  };
}

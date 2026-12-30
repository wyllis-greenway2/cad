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

// Sharpening (`dec_scan3d`): the model rounds grooves off at the size it first reads; read again larger, it finds them. The larger reading is
// set to the first one's scale and only what of it is finer is taken, so the broad shape stays the first's.

// the larger reading's longer side at most, and its points at most (more take memory a browser may not have: about 1.6 GB at this)
const LARGE = 1288, POINTS = 940_000;
/** The longer side of the larger reading of a panel `w` by `h`. */
export const largeSide = (w: number, h: number): number => Math.min(LARGE, Math.round(Math.sqrt((POINTS * Math.max(w, h)) / Math.min(w, h))));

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

/** The fine shape the larger reading adds to the first one (`whole`, given at the panel's own size). */
export function fineShape(whole: Depth, larger: Depth): Float32Array {
  const { w, h } = whole, near = resized(larger, w, h).data, under = whole.data, r = Math.round(Math.max(w, h) / 72);
  // (the scale and level that bring the larger reading nearest to the first, by least squares)
  let mc = 0, mu = 0, cc = 0, cu = 0;
  for (let i = 0; i < near.length; i++) { mc += near[i]!; mu += under[i]!; }
  mc /= near.length; mu /= near.length;
  for (let i = 0; i < near.length; i++) { const c = near[i]! - mc; cc += c * c; cu += c * (under[i]! - mu); }
  const scale = cc > 0 ? cu / cc : 0;
  const apart = near.map((c, i) => mu + scale * (c - mc) - under[i]!);
  const broad = blur(blur(blur(apart, w, h, r), w, h, r), w, h, r);
  return apart.map((v, i) => v - broad[i]!);
}

// The panel's picture as the depth model takes it (`dec_scan3d`). Pure: pixels in, numbers out.
import type { Pixels, Found } from "./relief.ts";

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

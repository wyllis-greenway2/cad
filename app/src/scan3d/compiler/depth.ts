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

// Sharpening (`dec_scan3d`): the model rounds grooves off at the size it first reads; read again in two larger halves, it finds them. Each half
// is set to the first reading's scale and only what of it is finer is taken, so the broad shape stays the first's.

// a half's larger reading: longer side at most, and its points at most (measured: more took over twice the time for no difference to the eye)
const LARGE = 1288, POINTS = 610_000;
/** The longer side of the larger reading of a piece `w` by `h`. */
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

// each half's share of the panel's longer side (they overlap, and go over into one another there)
const HALF = 0.56;
/** The two halves of a panel `w` by `h`, across its longer side, as boxes within it. */
export function halves(w: number, h: number): [number, number, number, number][] {
  if (w >= h) { const side = Math.ceil(w * HALF); return [[0, 0, side, h], [w - side, 0, side, h]]; }
  const side = Math.ceil(h * HALF);
  return [[0, 0, w, side], [0, h - side, w, side]];
}

/** The fine shape the halves' readings add to the first one (`whole`, given at the panel's own size), taken in one at a time. */
export function fineShape(whole: Depth): { add(box: [number, number, number, number], reading: Depth): void; done(): Float32Array } {
  const { w, h } = whole, sum = new Float32Array(w * h), weight = new Float32Array(w * h), across = w >= h;
  const lap = 2 * Math.ceil(Math.max(w, h) * HALF) - Math.max(w, h);
  return {
    add([bx, by, bw, bh], reading) {
      const near = resized(reading, bw, bh).data, under = new Float32Array(bw * bh), r = Math.round(Math.max(bw, bh) / 16);
      for (let j = 0; j < bh; j++) under.set(whole.data.subarray((by + j) * w + bx, (by + j) * w + bx + bw), j * bw);
      // (the scale and level that bring the half's reading nearest to the first, by least squares)
      let mc = 0, mu = 0, cc = 0, cu = 0;
      for (let i = 0; i < near.length; i++) { mc += near[i]!; mu += under[i]!; }
      mc /= near.length; mu /= near.length;
      for (let i = 0; i < near.length; i++) { const c = near[i]! - mc; cc += c * c; cu += c * (under[i]! - mu); }
      const scale = cc > 0 ? cu / cc : 0;
      const apart = near.map((c, i) => mu + scale * (c - mc) - under[i]!);
      const broad = blur(blur(blur(apart, bw, bh, r), bw, bh, r), bw, bh, r);
      // (its share goes down evenly across the overlap, towards the side the other half covers)
      const second = across ? bx > 0 : by > 0;
      for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) {
        const along = across ? i : j, length = across ? bw : bh, k = j * bw + i, at = (by + j) * w + bx + i;
        const share = Math.max(1e-4, Math.min(1, (second ? along : length - 1 - along) / lap));
        sum[at] = sum[at]! + share * (apart[k]! - broad[k]!); weight[at] = weight[at]! + share;
      }
    },
    done: () => sum.map((v, i) => v / Math.max(1e-9, weight[i]!)),
  };
}

/** A whole picture read as a panel is when it is sharpened: once whole, then in two larger halves. The reading is at the picture's own size.
 *  (For another tool that wants Impression's reading; `main.ts` lends it.) */
export async function readSharp(read: (input: ModelInput) => Promise<Depth | null>, picture: Pixels, first: number): Promise<Depth | null> {
  const { w, h } = picture, whole = await read(inputOf(picture, [0, 0, w, h], first));
  if (!whole) return null;
  const at = resized(whole, w, h), shape = fineShape(at);
  for (const box of halves(w, h)) {
    const got = await read(inputOf(picture, box, largeSide(box[2], box[3])));
    if (!got) return at;
    shape.add(box, got);
  }
  const add = shape.done();
  return { ...at, data: at.data.map((v, i) => v + add[i]!) };
}

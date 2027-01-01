// The catalogue's cleaning of a picture (`dec_picture_catalogue`). Pure: pixels in, pixels out.

import type { Pixels } from "../../compiler/straighten.ts";

/** Quarter turns to the right. */
export function turned(p: Pixels, quarters: number): Pixels {
  let out = p;
  for (let n = ((quarters % 4) + 4) % 4; n > 0; n--) {
    const { data, w, h } = out, next = new Uint8ClampedArray(data.length);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) next.set(data.subarray(4 * (y * w + x), 4 * (y * w + x) + 4), 4 * (x * h + (h - 1 - y)));
    out = { data: next, w: h, h: w };
  }
  return out;
}

const CELLS = 24;

/** Grey, with the paper made white and uneven light taken out: the paper's tone is found cell by cell and each pixel measured against it. */
export function whitePaper({ data, w, h }: Pixels): Pixels {
  const grey = new Float32Array(w * h);
  for (let i = 0; i < grey.length; i++) grey[i] = 0.299 * data[4 * i]! + 0.587 * data[4 * i + 1]! + 0.114 * data[4 * i + 2]!;
  const size = Math.max(8, Math.ceil(Math.max(w, h) / CELLS)), across = Math.ceil(w / size), down = Math.ceil(h / size);
  const paper = new Float32Array(across * down), seen = new Uint32Array(256);
  for (let j = 0; j < down; j++) for (let i = 0; i < across; i++) {
    seen.fill(0);
    let count = 0;
    for (let y = j * size; y < Math.min(h, (j + 1) * size); y++) for (let x = i * size; x < Math.min(w, (i + 1) * size); x++) { seen[grey[y * w + x]! | 0]!++; count++; }
    let tone = 255;
    for (let left = count / 10; tone > 0 && left > 0; tone--) left -= seen[tone]!; // (the tone a tenth of the cell is lighter than)
    paper[j * across + i] = tone + 1;
  }
  // a cell that is all ink takes its paper from the cells round it
  const all = Float32Array.from(paper).sort(), usual = all[all.length >> 1]!;
  for (let k = 0; k < paper.length; k++) paper[k] = Math.max(paper[k]!, usual * 0.75);
  const out = new Uint8ClampedArray(w * h * 4);
  const cell = (i: number, j: number): number => paper[Math.min(down - 1, Math.max(0, j)) * across + Math.min(across - 1, Math.max(0, i))]!;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = x / size - 0.5, v = y / size - 0.5, i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j;
    const under = (cell(i, j) * (1 - fu) + cell(i + 1, j) * fu) * (1 - fv) + (cell(i, j + 1) * (1 - fu) + cell(i + 1, j + 1) * fu) * fv;
    const k = y * w + x, value = (grey[k]! / (under * 0.92)) * 255;
    out[4 * k] = out[4 * k + 1] = out[4 * k + 2] = value;
    out[4 * k + 3] = 255;
  }
  return { data: out, w, h };
}

// The carved lines a photo shows, each pressed into or raised from the depth by the same amount (`dec_scan3d`): the depth model rounds
// grooves off. A line is a thin dark crest, strong enough (the detection asked for) and running some way; away from a line nothing. Pure.
import type { Pixels, Found, Depth } from "./relief.ts";

/** The mean over a square of side 2r+1 (the edge's value carried on past the edge). */
function mean(a: Float32Array, w: number, h: number, r: number): Float32Array {
  const out = Float32Array.from(a);
  for (const [count, length, step, next] of [[h, w, 1, w], [w, h, w, 1]] as const) {
    const from = new Float32Array(length);
    for (let l = 0; l < count; l++) {
      for (let k = 0; k < length; k++) from[k] = out[l * next + k * step]!;
      const at = (k: number): number => from[Math.min(length - 1, Math.max(0, k))]!;
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += at(k);
      for (let k = 0; k < length; k++) { out[l * next + k * step] = sum / (2 * r + 1); sum += at(k + r + 1) - at(k - r); }
    }
  }
  return out;
}

/** What is needed of a photo to find its lines at any detection: at each point of the panel's box how strong a line's crest is there, 0 off a crest. */
export interface Crests { strength: Float32Array; w: number; h: number }

export function crestsOf(picture: Pixels, { box: [bx, by, w, h] }: Found): Crests {
  // the light's logarithm: a groove is a ratio darker than what is beside it, however brightly that part is lit
  const light = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = 4 * ((by + y) * picture.w + bx + x);
    light[y * w + x] = Math.log(0.299 * picture.data[p]! + 0.587 * picture.data[p + 1]! + 0.114 * picture.data[p + 2]! + 12);
  }
  const side = Math.max(w, h), best = new Float32Array(w * h), ux = new Float32Array(w * h), uy = new Float32Array(w * h);
  for (const r of [Math.max(1, Math.round(side / 800)), Math.max(2, Math.round(side / 300))]) { // (narrow and broad grooves)
    const g = mean(mean(mean(light, w, h, r), w, h, r), w, h, r);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const xx = g[i + 1]! - 2 * g[i]! + g[i - 1]!, yy = g[i + w]! - 2 * g[i]! + g[i - w]!, xy = (g[i + w + 1]! - g[i + w - 1]! - g[i - w + 1]! + g[i - w - 1]!) / 4;
      const middle = (xx + yy) / 2, part = Math.hypot((xx - yy) / 2, xy), across = middle + part, along = middle - part;
      // a dark line bends up across itself, and more than it bends along itself
      const s = across > Math.abs(along) * 1.2 ? across * r * (r + 1) : 0;
      if (s <= best[i]!) continue;
      const vx = Math.abs(xy) > 1e-9 ? across - yy : Math.abs(xx) >= Math.abs(yy) ? 1 : 0, vy = Math.abs(xy) > 1e-9 ? xy : Math.abs(xx) >= Math.abs(yy) ? 0 : 1, long = Math.hypot(vx, vy) || 1;
      best[i] = s; ux[i] = vx / long; uy[i] = vy / long;
    }
  }
  const strength = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, s = best[i]!, dx = Math.round(ux[i]!), dy = Math.round(uy[i]!);
    if (s > 0 && s >= best[i + dy * w + dx]! && s >= best[i - dy * w - dx]!) strength[i] = s;
  }
  return { strength, w, h };
}

/** The lines found at this detection (0: only the strongest, 1: faint ones too), 1 along a line and falling away round beside it. */
export function linesOf({ strength, w, h }: Crests, detection: number): Depth {
  const strong = 0.3 * (0.04 / 0.3) ** detection, weak = strong * 0.45, side = Math.max(w, h);
  const least = Math.max(12, Math.round(side / 40)), radius = Math.max(2, Math.round(side / 260));
  const stamp: [number, number, number][] = [];
  for (let dy = -2 * radius; dy <= 2 * radius; dy++) for (let dx = -2 * radius; dx <= 2 * radius; dx++) stamp.push([dx, dy, Math.exp(-(dx * dx + dy * dy) / (radius * radius))]);
  const seen = new Uint8Array(w * h), data = new Float32Array(w * h);
  for (let start = 0; start < w * h; start++) {
    if (seen[start] || strength[start]! < strong) continue;
    // followed from a strong point through weaker ones; only what runs some way is a line
    const line = [start]; seen[start] = 1;
    let left = w, right = 0, top = h, bottom = 0;
    for (let k = 0; k < line.length; k++) {
      const i = line[k]!, x = i % w, y = (i / w) | 0;
      left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
      for (const j of [i - w - 1, i - w, i - w + 1, i - 1, i + 1, i + w - 1, i + w, i + w + 1]) if (j >= 0 && j < w * h && !seen[j] && strength[j]! >= weak) { seen[j] = 1; line.push(j); }
    }
    if (Math.max(right - left, bottom - top) < least) continue;
    for (const i of line) {
      const x = i % w, y = (i / w) | 0;
      for (const [dx, dy, v] of stamp) {
        const xx = x + dx, yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < w && yy < h && v > data[yy * w + xx]!) data[yy * w + xx] = v;
      }
    }
  }
  return { data, w, h };
}

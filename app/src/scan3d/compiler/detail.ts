// The fine part of the photo's light and shade, cleaned for carving (`dec_scan3d`). As it is it makes a spike of every glint and speck of grain.
// Cleaned: lone specks out; smoothed along the way each ridge or groove runs, never across it; what is faint taken to nothing, so that faces stay
// smooth; tops levelled off. Pure.
import { blur } from "./relief.ts";

// steps each way along a line, and how many times over
const REACH = 5, TURNS = 2;
// the share of points whose detail is taken to be grain, the share at which it is full, and how strong the cleaned detail is made
const QUIET = 0.35, FULL = 0.88, GAIN = 1.7;

/** The middle value of the nine round each point. */
function median(a: Float32Array, w: number, h: number): Float32Array {
  const out = new Float32Array(a.length), nine = new Float32Array(9);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let k = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) nine[k++] = a[Math.min(h - 1, Math.max(0, y + dy)) * w + Math.min(w - 1, Math.max(0, x + dx))]!;
    out[y * w + x] = nine.sort()[4]!;
  }
  return out;
}

/** The value between the points, at (x, y). */
function at(a: Float32Array, w: number, h: number, x: number, y: number): number {
  const cx = Math.min(w - 1.001, Math.max(0, x)), cy = Math.min(h - 1.001, Math.max(0, y)), x0 = cx | 0, y0 = cy | 0, fx = cx - x0, fy = cy - y0, i = y0 * w + x0;
  return (a[i]! * (1 - fx) + a[i + 1]! * fx) * (1 - fy) + (a[i + w]! * (1 - fx) + a[i + w + 1]! * fx) * fy;
}

/** `f` smoothed along its own ridges and grooves, which are followed as they curve. */
function along(f: Float32Array, w: number, h: number): Float32Array {
  const g = blur(f, w, h, 1), xx = new Float32Array(f.length), yy = new Float32Array(f.length), xy = new Float32Array(f.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, gx = (g[y * w + Math.min(w - 1, x + 1)]! - g[y * w + Math.max(0, x - 1)]!) / 2, gy = (g[Math.min(h - 1, y + 1) * w + x]! - g[Math.max(0, y - 1) * w + x]!) / 2;
    xx[i] = gx * gx; yy[i] = gy * gy; xy[i] = gx * gy;
  }
  const r = Math.max(3, Math.floor(Math.max(w, h) / 120)), sx = blur(xx, w, h, r), sy = blur(yy, w, h, r), s = blur(xy, w, h, r);
  const dx = new Float32Array(f.length), dy = new Float32Array(f.length);
  for (let i = 0; i < f.length; i++) { const angle = 0.5 * Math.atan2(2 * s[i]!, sx[i]! - sy[i]!) + Math.PI / 2; dx[i] = Math.cos(angle); dy[i] = Math.sin(angle); }
  const weights = Array.from({ length: REACH }, (_, k) => Math.exp(-(((k + 1) / (0.6 * REACH)) ** 2)));
  let out = f;
  for (let turn = 0; turn < TURNS; turn++) {
    const from = out;
    out = new Float32Array(f.length);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      let sum = from[i]!, total = 1;
      for (const sign of [1, -1]) {
        let px = x, py = y, vx = sign * dx[i]!, vy = sign * dy[i]!;
        for (let k = 0; k < REACH; k++) {
          px += vx; py += vy;
          const nx = at(dx, w, h, px, py), ny = at(dy, w, h, px, py), flip = nx * vx + ny * vy < 0 ? -1 : 1;
          vx = nx * flip; vy = ny * flip;
          sum += weights[k]! * at(from, w, h, px, py); total += weights[k]!;
        }
      }
      out[i] = sum / total;
    }
  }
  return out;
}

/** The fine detail `f` of a panel `w` by `h` points, cleaned. */
export function cleaned(f: Float32Array, inside: Uint8Array, w: number, h: number): Float32Array {
  const lined = along(median(f, w, h), w, h);
  const sizes = lined.filter((_, i) => inside[i] === 1).map(Math.abs).sort();
  const quiet = sizes[Math.floor((sizes.length - 1) * QUIET)] ?? 0, top = Math.max(1e-6, (sizes[Math.floor((sizes.length - 1) * FULL)] ?? 0) - quiet);
  return blur(lined.map((v) => top * Math.tanh((Math.sign(v) * Math.max(0, Math.abs(v) - quiet)) / top)), w, h, 1).map((v) => GAIN * v);
}

/** The highest value over a square of side 2r+1 round each point. */
function highest(a: Float32Array, w: number, h: number, r: number): Float32Array {
  let out = a;
  for (const [dx, dy] of [[1, 0], [0, 1]] as const) {
    const from = out;
    out = new Float32Array(a.length);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let top = 0;
      for (let k = -r; k <= r; k++) top = Math.max(top, from[Math.min(h - 1, Math.max(0, y + k * dy)) * w + Math.min(w - 1, Math.max(0, x + k * dx))]!);
      out[y * w + x] = top;
    }
  }
  return out;
}

// how much darker than round about (in the logarithm of the light) a point is when it begins to count as shadow, and when fully
const DIM = 0.08, DARK = 0.3;

/** 1 where the photo (`light`, 0 to 1) is darker than round about, and just beside, 0 on open faces. A ratio, so that lit and unlit parts count alike. */
export function shadows(light: Float32Array, w: number, h: number): Float32Array {
  const v = light.map((l) => Math.log(l + 0.05)), side = Math.max(w, h), wide = Math.max(1, Math.floor(side / 40));
  const round = blur(blur(v, w, h, wide), w, h, wide), here = blur(v, w, h, 1);
  const dark = round.map((b, i) => Math.min(1, Math.max(0, (b - here[i]! - DIM) / (DARK - DIM))));
  const soft = Math.max(1, Math.round(side / 320));
  return blur(blur(highest(dark, w, h, Math.max(1, Math.round(side / 213))), w, h, soft), w, h, soft);
}

/** How much each point is on a thin line darker than what is round it (a carved vein, the edge of a feather or a scale), 0 to 1; specks taken out. */
export function carvedLines(light: Float32Array, w: number, h: number): Float32Array {
  const r = Math.max(2, Math.round(Math.max(w, h) / 130));
  const near = blur(light, w, h, 1), round = blur(blur(light, w, h, r), w, h, r);
  const dark = near.map((v, i) => Math.max(0, (round[i]! - v) / (round[i]! + 0.08)));
  const high = Float32Array.from(dark).sort()[Math.floor(dark.length * 0.97)]! || 1;
  const lines = dark.map((v) => Math.min(1, Math.max(0, (v / high - 0.3) / 0.7)));
  // (the middle of the nine round each point: a speck goes, a line stays)
  const clean = lines.slice(), nine = new Float32Array(9);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    for (let k = 0; k < 9; k++) nine[k] = lines[(y + ((k / 3) | 0) - 1) * w + x + (k % 3) - 1]!;
    clean[y * w + x] = nine.sort()[4]!;
  }
  return blur(clean, w, h, 1);
}

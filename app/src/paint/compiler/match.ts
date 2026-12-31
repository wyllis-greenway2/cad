// A sticker fitted to pairs of points (`dec_spray_paint`): a feature marked on the picture, and where it belongs on the body. Two pairs give place, size and turn; with more, the picture is
// also stretched so that each lands on its spot, dying away from them. Pure data.
import type { Warp } from "./skin.ts";

export type Pt = [number, number];
export interface Fit {
  /** a place on the surface, flat, to the place of the picture that lands there */
  warp: Warp;
  /** how many of the picture's units a unit of the surface is */
  zoom: number;
  /** the surface place the middle of the picture lands on */
  middle: Pt;
  /** the warp as numbers: turned and sized by `straight` (a, b, then what is added), and pulled by bells `wide` across, each `[x, y, by x, by y]` */
  straight: [number, number, number, number];
  wide: number;
  bumps: [number, number, number, number][];
}

/** `at`: places on the surface, flat; `on`: the same features on the picture. Null when the pairs do not say (fewer than two, or on top of each other). */
export function fitPoints(at: readonly Pt[], on: readonly Pt[]): Fit | null {
  const n = at.length;
  if (n < 2) return null;
  const mean = (list: readonly Pt[]): Pt => [list.reduce((s, p) => s + p[0], 0) / n, list.reduce((s, p) => s + p[1], 0) / n];
  const q = mean(at), p = mean(on);
  // (on = a * at + b, with a a turn and a size, the closest to all the pairs)
  let re = 0, im = 0, over = 0;
  for (let i = 0; i < n; i++) {
    const x = at[i]![0] - q[0], y = at[i]![1] - q[1], u = on[i]![0] - p[0], v = on[i]![1] - p[1];
    re += x * u + y * v; im += x * v - y * u; over += x * x + y * y;
  }
  if (over < 1e-6) return null;
  re /= over; im /= over;
  const zoom = Math.hypot(re, im);
  if (zoom < 1e-3) return null;
  const bx = p[0] - (re * q[0] - im * q[1]), by = p[1] - (im * q[0] + re * q[1]);
  const plain = (x: number, y: number): Pt => [re * x - im * y + bx, im * x + re * y + by];
  const middle: Pt = [-(re * bx + im * by) / (zoom * zoom), -(re * by - im * bx) / (zoom * zoom)];
  const alone: Fit = { warp: plain, zoom, middle, straight: [re, im, bx, by], wide: 1, bumps: [] };
  if (n === 2) return alone;
  // (what the turn and size leave over at each pair is spread round it, by a bell as wide as the pairs stand apart)
  let apart = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) apart += Math.hypot(at[i]![0] - at[j]![0], at[i]![1] - at[j]![1]);
  const wide = Math.max(1e-3, (0.6 * apart) / ((n * (n - 1)) / 2));
  const bell = (dx: number, dy: number): number => Math.exp(-(dx * dx + dy * dy) / (wide * wide));
  const rows = at.map((a, i) => {
    const [x, y] = plain(a[0], a[1]);
    return [...at.map((b, j) => bell(a[0] - b[0], a[1] - b[1]) + (i === j ? 1e-3 : 0)), on[i]![0] - x, on[i]![1] - y];
  });
  for (let c = 0; c < n; c++) {
    let top = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(rows[r]![c]!) > Math.abs(rows[top]![c]!)) top = r;
    [rows[c], rows[top]] = [rows[top]!, rows[c]!];
    const lead = rows[c]![c]!;
    if (Math.abs(lead) < 1e-9) return alone;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = rows[r]![c]! / lead;
      for (let k = c; k < n + 2; k++) rows[r]![k]! -= f * rows[c]![k]!;
    }
  }
  const wx = rows.map((r, i) => r[n]! / r[i]!), wy = rows.map((r, i) => r[n + 1]! / r[i]!);
  return {
    zoom, middle, straight: alone.straight, wide,
    bumps: at.map((a, i) => [a[0], a[1], wx[i]!, wy[i]!]),
    warp: (x, y) => {
      const out = plain(x, y);
      for (let i = 0; i < n; i++) { const w = bell(x - at[i]![0], y - at[i]![1]); out[0] += w * wx[i]!; out[1] += w * wy[i]!; }
      return out;
    },
  };
}

// The brush on the panel's surface (`dec_scan3d`): the person pushes in, pulls out or smooths where they paint. Strokes are kept as the places
// touched, in shares of the panel's width and height, and put on the surface anew each time, so they stay as the sliders are moved.
import type { Relief } from "./relief.ts";

export type Brushing = "push" | "pull" | "smooth";
export interface Stroke {
  kind: Brushing;
  /** 0 to 1 */ strength: number;
  /** each place touched: across, down, and the brush's radius as a share of the longer side */ dabs: [number, number, number][];
}

/** How far one stroke at full strength takes the surface, as a share of the panel's depth. */
export const STEP = 0.15;
/** How much of the brush is felt `k` of the way from its middle to its rim. */
export const felt = (k: number): number => (k >= 1 ? 0 : (1 - k * k) ** 2);

/** The surface with the strokes on it, one after the other. Within a stroke the strongest touch counts, so going over a place again in it adds nothing. */
export function painted(relief: Relief, strokes: Stroke[]): Relief {
  const { nx, ny, inside } = relief, w = nx + 1, side = Math.max(nx, ny);
  const height = relief.height.slice(), mask = new Float32Array(height.length);
  for (const { kind, strength, dabs } of strokes) {
    const touched: number[] = [];
    let widest = 0;
    for (const [u, v, share] of dabs) {
      const x = u * nx, y = v * ny, r = Math.max(1.5, share * side);
      widest = Math.max(widest, r);
      for (let j = Math.max(0, Math.ceil(y - r)); j <= Math.min(ny, Math.floor(y + r)); j++) for (let i = Math.max(0, Math.ceil(x - r)); i <= Math.min(nx, Math.floor(x + r)); i++) {
        const at = j * w + i, amount = felt(Math.hypot(i - x, j - y) / r);
        if (!inside[at] || amount <= mask[at]!) continue;
        if (!mask[at]) touched.push(at);
        mask[at] = amount;
      }
    }
    if (kind === "smooth") {
      // each point goes towards the mean of those round it, a few times over
      const reach = Math.max(1, Math.round(widest / 8));
      for (let again = 0; again < 3; again++) {
        const to = touched.map((at) => {
          const i = at % w, j = (at / w) | 0;
          let sum = 0, count = 0;
          for (let y = Math.max(0, j - reach); y <= Math.min(ny, j + reach); y++) for (let x = Math.max(0, i - reach); x <= Math.min(nx, i + reach); x++) if (inside[y * w + x]) { sum += height[y * w + x]!; count++; }
          return height[at]! + strength * Math.min(1, 2 * mask[at]!) * (sum / count - height[at]!);
        });
        touched.forEach((at, n) => { height[at] = to[n]!; });
      }
    } else for (const at of touched) height[at] = Math.max(0, height[at]! + (kind === "pull" ? STEP : -STEP) * strength * mask[at]!);
    for (const at of touched) mask[at] = 0;
  }
  return { ...relief, height };
}

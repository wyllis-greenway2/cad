// The brush on the panel's surface (`dec_scan3d`): the person pushes in, pulls out or smooths where they paint. Strokes are kept as the places
// touched, in shares of the panel's width and height, and put on the surface anew each time, so they stay as the sliders are moved.
import type { Relief } from "./relief.ts";

export type Brushing = "push" | "pull" | "smooth" | "local" | Chisel;
/** The sliders that can be brushed onto part of the panel (`local.ts`). */
export type Setting = "depth" | "boost" | "detail" | "smoothing" | "mesh" | "sharp" | "carved" | "even" | "ground" | "crisp" | "edges";
export interface Local {
  kind: "local"; setting: Setting; /** more of it, or less */ sign: 1 | -1;
  strength: number; dabs: [number, number, number][];
}
/** A V chisel leaves a sharp groove, a round gouge a hollow one. */
export type Chisel = "vee" | "gouge";
export interface Cut {
  kind: Chisel;
  /** the groove's width as a share of the longer side, and its depth as a share of the panel's depth */ width: number; depth: number;
  /** thinning out to nothing at both ends */ taper: boolean;
  /** what the chisel went along, each in shares across and down */ paths: [number, number][][];
}
export interface Dabbed {
  kind: "push" | "pull" | "smooth";
  /** 0 to 1 */ strength: number;
  /** each place touched: across, down, and the brush's radius as a share of the longer side */ dabs: [number, number, number][];
}

/** How far one stroke at full strength takes the surface, as a share of the panel's depth. */
export const STEP = 0.15;
/** How much of the brush is felt `k` of the way from its middle to its rim. */
export const felt = (k: number): number => (k >= 1 ? 0 : (1 - k * k) ** 2);

export type Stroke = Dabbed | Cut | Local;

/** `path` with its corners cut off twice, its ends kept: a hand's unsteadiness does not show in the groove. */
function eased(path: [number, number][]): [number, number][] {
  for (let again = 0; again < 2 && path.length > 2; again++) {
    const out: [number, number][] = [path[0]!];
    for (let i = 0; i + 1 < path.length; i++) {
      const [a, b] = path[i]!, [c, d] = path[i + 1]!;
      out.push([0.75 * a + 0.25 * c, 0.75 * b + 0.25 * d], [0.25 * a + 0.75 * c, 0.25 * b + 0.75 * d]);
    }
    out.push(path.at(-1)!);
    path = out;
  }
  return path;
}

/** How deep a cut goes at each point, 0 to 1 of its depth, written into `into`; the points it reaches are added to `touched`. */
function carve({ kind, width, taper, paths }: Cut, nx: number, ny: number, into: Float32Array, touched: number[]): void {
  const w = nx + 1, whole = Math.max(0.75, (width * Math.max(nx, ny)) / 2);
  for (const path of paths) {
    const points = eased(path).map(([u, v]): [number, number] => [u * nx, v * ny]);
    const along = [0];
    for (let i = 1; i < points.length; i++) along.push(along[i - 1]! + Math.hypot(points[i]![0] - points[i - 1]![0], points[i]![1] - points[i - 1]![1]));
    const long = along.at(-1)!, end = Math.min(long / 2, 6 * whole);
    // (a single touch is a dent)
    for (let i = 0; i < Math.max(1, points.length - 1); i++) {
      const [ax, ay] = points[i]!, [bx, by] = points[i + 1] ?? points[i]!, dx = bx - ax, dy = by - ay, square = dx * dx + dy * dy || 1;
      for (let y = Math.max(0, Math.floor(Math.min(ay, by) - whole)); y <= Math.min(ny, Math.ceil(Math.max(ay, by) + whole)); y++) {
        for (let x = Math.max(0, Math.floor(Math.min(ax, bx) - whole)); x <= Math.min(nx, Math.ceil(Math.max(ax, bx) + whole)); x++) {
          const k = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / square)), far = Math.hypot(x - ax - k * dx, y - ay - k * dy);
          const s = along[i]! + k * ((along[i + 1] ?? along[i]!) - along[i]!);
          const thin = taper && end > 0 ? Math.min(1, s / end, (long - s) / end) : 1, r = whole * (0.3 + 0.7 * thin);
          if (far >= r) continue;
          const q = far / r, deep = thin * (kind === "vee" ? 1 - q : 1 - q * q), at = y * w + x;
          if (deep <= into[at]!) continue;
          if (!into[at]) touched.push(at);
          into[at] = deep;
        }
      }
    }
  }
}

/** The surface with the strokes on it, one after the other. Within a stroke the strongest touch counts, so going over a place again in it adds nothing. */
export function painted(relief: Relief, strokes: Stroke[]): Relief {
  const { nx, ny, inside } = relief, w = nx + 1, side = Math.max(nx, ny);
  const height = relief.height.slice(), mask = new Float32Array(height.length);
  for (const stroke of strokes) {
    const touched: number[] = [];
    if (stroke.kind === "local") continue; // (put on before these, `local.ts`)
    if ("paths" in stroke) {
      carve(stroke, nx, ny, mask, touched);
      for (const at of touched) { if (inside[at]) height[at] = Math.max(0, height[at]! - stroke.depth * mask[at]!); mask[at] = 0; }
      continue;
    }
    const { kind, strength, dabs } = stroke;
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

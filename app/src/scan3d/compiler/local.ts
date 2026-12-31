// A setting brushed onto part of the panel (`dec_scan_local_brush`): more or less of one slider where the person paints. The surface is made once
// more with that setting turned up (or down), and each point goes over to it by as much as it was painted. Mesh detail changes no height: it is
// handed on to the meshing. Pure.
import type { Relief } from "./relief.ts";
import { felt, type Stroke, type Local, type Setting } from "./paint.ts";

// what a setting is brushed towards, less and more, in the units of `Work` (depth and mesh detail are not made from a second surface)
export const ENDS: Record<Exclude<Setting, "depth" | "mesh">, [less: number, more: number]> = {
  boost: [0.5, 3], detail: [0, 2], smoothing: [0, 1], sharp: [0, 2], carved: [0, 2], edges: [0, 1], ground: [0, 1], crisp: [0, 1], even: [0, 1],
};
// how much deeper or shallower a fully painted place is than the Depth slider says
const DEEPER = 0.5;
// these move the whole surface up or down as well as changing its shape; only the change of shape is wanted under the brush
const FLOATS: readonly Setting[] = ["boost", "detail"];

export const isLocal = (s: Stroke): s is Local => s.kind === "local";

/** How much each point is painted for `setting`, -1 (less) to 1 (more); null: not at all. Within a stroke the strongest touch counts; strokes add up. */
export function maskOf({ nx, ny }: Relief, strokes: readonly Stroke[], setting: Setting): Float32Array | null {
  const own = strokes.filter((s): s is Local => isLocal(s) && s.setting === setting);
  if (!own.length) return null;
  const w = nx + 1, side = Math.max(nx, ny), mask = new Float32Array(w * (ny + 1)), one = new Float32Array(mask.length);
  for (const { sign, strength, dabs } of own) {
    const touched: number[] = [];
    for (const [u, v, share] of dabs) {
      const x = u * nx, y = v * ny, r = Math.max(1.5, share * side);
      for (let j = Math.max(0, Math.ceil(y - r)); j <= Math.min(ny, Math.floor(y + r)); j++) for (let i = Math.max(0, Math.ceil(x - r)); i <= Math.min(nx, Math.floor(x + r)); i++) {
        const at = j * w + i, amount = felt(Math.hypot(i - x, j - y) / r);
        if (amount <= one[at]!) continue;
        if (!one[at]) touched.push(at);
        one[at] = amount;
      }
    }
    // (at half strength, the usual, one stroke goes half way at its middle and a second the rest)
    for (const at of touched) { mask[at] = Math.min(1, Math.max(-1, mask[at]! + sign * strength * one[at]!)); one[at] = 0; }
  }
  return mask;
}

/** `base` with what was brushed of each setting. `made(setting, sign)` is the surface with that setting all the way down or up; null: it cannot be. */
export function localized(base: Relief, strokes: readonly Stroke[], made: (setting: Exclude<Setting, "depth" | "mesh">, sign: 1 | -1) => Relief | null): Relief {
  if (!strokes.some(isLocal)) return base;
  const height = base.height.slice(), { inside } = base;
  for (const setting of Object.keys(ENDS) as (keyof typeof ENDS)[]) {
    const mask = maskOf(base, strokes, setting);
    if (!mask) continue;
    for (const sign of [1, -1] as const) {
      if (!mask.some((m) => m * sign > 0)) continue;
      const other = made(setting, sign);
      if (!other || other.height.length !== height.length) continue;
      let shift = 0;
      if (FLOATS.includes(setting)) {
        const apart: number[] = [];
        for (let i = 0; i < height.length; i += 7) if (inside[i]) apart.push(other.height[i]! - base.height[i]!);
        shift = apart.sort()[apart.length >> 1] ?? 0;
      }
      for (let i = 0; i < height.length; i++) if (inside[i] && mask[i]! * sign > 0) height[i]! += Math.abs(mask[i]!) * (other.height[i]! - shift - base.height[i]!);
    }
  }
  const depth = maskOf(base, strokes, "depth");
  for (let i = 0; i < height.length; i++) if (inside[i]) height[i] = Math.max(0, height[i]! * (1 + DEEPER * (depth?.[i] ?? 0)));
  const mesh = maskOf(base, strokes, "mesh");
  return { ...base, height, ...(mesh ? { mesh } : {}) };
}

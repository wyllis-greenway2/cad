// The exploded view (`dec_feature_assembly_aids`, `in_2704`): how far each body is drawn from where it is, for a look at how an assembly goes together. Pure: the scene and an amount in, a shift for each body
// out. Nothing of the model is changed by it: the shifts are only where the picture of each body is drawn (`frame.ts`), and the amount is a state of the view (`AppState.exploded`).
import { isBodyHidden } from "../operation/commands.ts";
import type { Ref } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import type { Scene } from "../operation/scene.ts";

/** The middle of a box. */
const middle = (b: { min: readonly number[]; max: readonly number[] }): Vec3 => [(b.min[0]! + b.max[0]!) / 2, (b.min[1]! + b.max[1]!) / 2, (b.min[2]! + b.max[2]!) / 2];

/** The bodies an exploded view moves apart: those that are shown and have a size. */
export const explodable = (scene: Scene): { ref: Ref; at: Vec3 }[] =>
  Object.values(scene.parts).flatMap((p) => (p.kind === "body" && p.bbox && !isBodyHidden(scene, p.ref) ? [{ ref: p.ref, at: middle(p.bbox) }] : []));

/** Why there is nothing to explode, or null: an exploded view is of two bodies or more that are shown. */
export const whyNoExplode = (scene: Scene): string | null => (explodable(scene).length >= 2 ? null : "an exploded view is of two bodies or more that are shown");

/**
 * How far each body is drawn from its place at `amount`: straight away from the middle of the assembly (the middle of the box round every body shown), by `amount` times its own distance from that middle. At 0
 * nothing moves; at 1 each body is twice as far from the middle as it is. A body whose middle is the assembly's middle stays where it is. Only the bodies that move are listed.
 */
export function explodeShifts(scene: Scene, amount: number): { body: Ref; shift: Vec3 }[] {
  const bodies = explodable(scene);
  if (bodies.length < 2 || !(amount > 0) || !Number.isFinite(amount)) return [];
  const lo: [number, number, number] = [Infinity, Infinity, Infinity], hi: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const p of Object.values(scene.parts)) {
    if (p.kind !== "body" || !p.bbox || isBodyHidden(scene, p.ref)) continue;
    for (const k of [0, 1, 2] as const) { lo[k] = Math.min(lo[k], p.bbox.min[k]!); hi[k] = Math.max(hi[k], p.bbox.max[k]!); }
  }
  const c = middle({ min: lo, max: hi });
  return bodies.flatMap((b) => {
    const shift: Vec3 = [(b.at[0] - c[0]) * amount, (b.at[1] - c[1]) * amount, (b.at[2] - c[2]) * amount];
    return Math.hypot(shift[0], shift[1], shift[2]) > 1e-9 ? [{ body: b.ref, shift }] : [];
  });
}

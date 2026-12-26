// The brush's mirror images (`dec_sculpt`): across the planes square to X, Y and Z through a middle, any of them at once.

type V3 = [number, number, number];
export type MirrorAxes = readonly [boolean, boolean, boolean];
export interface Image { at: V3; sign: V3 }

/** Whether `p` sits on the mirror plane of axis `k`, for a brush of that radius. */
const onPlane = (p: V3, middle: V3, radius: number, k: number): boolean => Math.abs(p[k]! - middle[k]!) <= radius * 0.3;

/** Where the mirrored touches of one at `p` go (none for an axis it sits on): one, three or seven. */
export function images(p: V3, middle: V3, radius: number, axes: MirrorAxes): Image[] {
  let out: Image[] = [{ at: [...p] as V3, sign: [1, 1, 1] }];
  for (let k = 0; k < 3; k++) {
    if (!axes[k] || onPlane(p, middle, radius, k)) continue;
    out = [...out, ...out.map((o) => {
      const at = [...o.at] as V3, sign = [...o.sign] as V3;
      at[k] = 2 * middle[k]! - at[k]!; sign[k] = -sign[k]!;
      return { at, sign };
    })];
  }
  return out.slice(1);
}

/** What a drag from `p` moves: the hand's own way first, then each image's. Taken on a mirror plane it does not leave it. */
export function moved(by: V3, p: V3, middle: V3, radius: number, axes: MirrorAxes, to: readonly Image[]): V3[] {
  const own = by.map((v, k) => (axes[k] && onPlane(p, middle, radius, k) ? 0 : v)) as V3;
  return [own, ...to.map((o) => own.map((v, k) => v * o.sign[k]!) as V3)];
}

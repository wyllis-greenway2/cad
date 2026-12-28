// How an area select is set up (its shape, whether it reaches through, what it takes) and the geometry of the three shapes on the screen.
export type PickShape = "box" | "round" | "free";
export type PickWhat = "any" | "body" | "face" | "edge" | "vertex";
export interface PickSet { shape: PickShape; /** also what is behind the model */ through: boolean; what: PickWhat; /** the round brush, px */ radius: number }
export const PICK_USUAL: PickSet = { shape: "box", through: false, what: "any", radius: 30 };
export const RADIUS_LEAST = 8, RADIUS_MOST = 150;
export const SHAPES: readonly PickShape[] = ["box", "round", "free"];
export const WHATS: readonly PickWhat[] = ["any", "body", "face", "edge", "vertex"];
export const SHAPE_WORDS: Record<PickShape, string> = { box: "Square select", round: "Round select", free: "Free select" };
export const WHAT_WORDS: Record<PickWhat, string> = { any: "Select anything", body: "Select bodies", face: "Select faces", edge: "Select edges", vertex: "Select vertices" };

type P = readonly [number, number];
/** How far `p` is from the stretch `a`-`b`. */
export function fromStretch(p: P, a: P, b: P): number {
  const sx = b[0] - a[0], sy = b[1] - a[1], k = Math.min(1, Math.max(0, ((p[0] - a[0]) * sx + (p[1] - a[1]) * sy) / (sx * sx + sy * sy || 1)));
  return Math.hypot(p[0] - a[0] - sx * k, p[1] - a[1] - sy * k);
}
const side = (a: P, b: P, c: P): number => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const cross = (a: P, b: P, c: P, d: P): boolean => side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
/** Does the stretch `a`-`b` come within `radius` of the brush's path? */
export function brushed(a: P, b: P, path: readonly P[], radius: number): boolean {
  return path.some((q, i) => {
    const r = path[i + 1] ?? q;
    return cross(a, b, q, r) || Math.min(fromStretch(q, a, b), fromStretch(r, a, b), fromStretch(a, q, r), fromStretch(b, q, r)) <= radius;
  });
}
/** Is `p` inside the loop drawn (closed from its end back to its beginning)? */
export function looped(p: P, path: readonly P[]): boolean {
  let inside = false;
  for (let i = 0, j = path.length - 1; i < path.length; j = i++) {
    const [ax, ay] = path[i]!, [bx, by] = path[j]!;
    if ((ay > p[1]) !== (by > p[1]) && p[0] < ((bx - ax) * (p[1] - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}

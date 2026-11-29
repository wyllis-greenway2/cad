import { TOL } from "./tolerance.ts";
// Plain vector arithmetic on `[x, y, z]` and `[x, y]`, written once (the page and the engine each had a copy). Pure; no DOM, no kernel. A vector is read-only: every function makes a new one.
/** a place or a vector in space (mm); the functions below only read what they are given (`RV3`) and make a new one */
export type V3 = [number, number, number];
export type RV3 = readonly [number, number, number];
/** a place or a vector in a plane's own two axes (mm) */
export type V2 = [number, number];
export const add = (a: RV3, b: RV3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: RV3, b: RV3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: RV3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: RV3, b: RV3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: RV3, b: RV3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const len = (a: RV3): number => Math.hypot(a[0], a[1], a[2]);
/** how far apart two places are */
export const dist3 = (a: RV3, b: RV3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const dist2 = (a: V2, b: V2): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** the vector of length one in the same direction (a vector of nothing is left as it is) */
export const unit = (a: RV3): V3 => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
/** `v` turned about the unit `axis` by `angle` (right-hand rule). */
export function rotate(v: RV3, axis: RV3, angle: number): V3 {
  const c = Math.cos(angle),
    s = Math.sin(angle);
  return add(add(scale(v, c), scale(cross(axis, v), s)), scale(axis, dot(axis, v) * (1 - c)));
}
export const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
export const ease = (k: number): number => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
/** The signed shortest turn from angle `a` to `b`, in (-PI, PI]. */
export function shortest(a: number, b: number): number {
  const T = Math.PI * 2;
  let d = (b - a) % T;
  if (d > Math.PI) d -= T;
  if (d <= -Math.PI) d += T;
  return d;
}
/** the axes a sketch on a face is drawn in: `u` is as `n` allows (the world's X across the face, or Y when the face is square to X), `v` across it (the engine's frame of a face, and the screen's, the same one, so a drawing made on the screen lands on the face) */
export function faceAxes(n: RV3): { u: V3; v: V3 } {
  let u: V3 = [1 - n[0] * n[0], -n[0] * n[1], -n[0] * n[2]];
  if (Math.hypot(...u) < TOL.visible) u = [-n[1] * n[0], 1 - n[1] * n[1], -n[1] * n[2]];
  u = unit(u);
  return { u, v: cross(n, u) };
}

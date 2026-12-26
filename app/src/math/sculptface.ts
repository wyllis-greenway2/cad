// The numbers a flat face is sculpted in (`dec_sculpt`): u and v along the face, h out of it. The same plane normal always gives the same directions, so a kept sheet is put back where it was.
import type { Point } from "./sculptmesh.ts";

export interface FaceFrame { n: Point; u: Point; v: Point; origin: Point }
export function faceFrame(n: readonly number[], d: number): FaceFrame {
  const l = Math.hypot(n[0]!, n[1]!, n[2]!) || 1, x: Point = [n[0]! / l, n[1]! / l, n[2]! / l];
  const c = (a: Point, b: Point): Point => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const raw = c(Math.abs(x[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0], x), r = Math.hypot(...raw);
  const u: Point = [raw[0] / r, raw[1] / r, raw[2] / r];
  return { n: x, u, v: c(x, u), origin: [x[0] * d, x[1] * d, x[2] * d] };
}
export const toFace = (f: FaceFrame, p: readonly number[]): Point => {
  const q = [p[0]! - f.origin[0], p[1]! - f.origin[1], p[2]! - f.origin[2]];
  return [f.u, f.v, f.n].map((a) => a[0] * q[0]! + a[1] * q[1]! + a[2] * q[2]!) as Point;
};
export const fromFace = (f: FaceFrame, u: number, v: number, h: number): Point => [0, 1, 2].map((i) => f.origin[i]! + f.u[i]! * u + f.v[i]! * v + f.n[i]! * h) as Point;

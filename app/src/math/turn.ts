// Turns worked out from directions (the shortest turn of one direction onto another, a turn to a given angle, a turn as three turns about X, Y and Z), and the few facts of a point against a line or a plane that
// the mates between bodies (`dec_body_mates`) and the table of alignments (`dec_body_alignment`) both read. Pure: numbers in, numbers out (`inv_math_pure`). The turns were in `interaction/mate.ts` and are here
// unchanged, so the table (in `operation/`) can use the same ones.
import type { Vec3 } from "./vec.ts";
import { sub, scale, dot, cross, normalize, length } from "./vec.ts";
import type { Mat3 } from "./rotation.ts";

/** A turn as its three rows (a point `v` goes to `[dot(m[0], v), dot(m[1], v), dot(m[2], v)]`). */
export type Mat = [Vec3, Vec3, Vec3];

/** The turn by `rad` radians about the direction `axis` (the right hand rule). */
export const turnAbout = (axis: Vec3, rad: number): Mat => {
  const [x, y, z] = normalize(axis);
  const [c, s, t] = [Math.cos(rad), Math.sin(rad), 1 - Math.cos(rad)];
  return [[t * x * x + c, t * x * y - s * z, t * x * z + s * y], [t * x * y + s * z, t * y * y + c, t * y * z - s * x], [t * x * z - s * y, t * y * z + s * x, t * z * z + c]];
};
/** The turn that takes direction `from` onto direction `to` by the shortest way. */
export function turnBetween(from: Vec3, to: Vec3): Mat {
  const [f, t] = [normalize(from), normalize(to)];
  const c = dot(f, t);
  if (c > 1 - 1e-12) return [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  if (c < -1 + 1e-12) { const across = Math.abs(f[0]) < 0.9 ? cross(f, [1, 0, 0]) : cross(f, [0, 1, 0]); return turnAbout(across, Math.PI); }
  return turnAbout(cross(f, t), Math.acos(Math.max(-1, Math.min(1, c))));
}
/** A direction after a turn. */
export const turned = (m: Mat, v: Vec3): Vec3 => [dot(m[0], v), dot(m[1], v), dot(m[2], v)];
/** The turn that brings the angle between two directions (as lines) to `degrees`, by the smaller turn: about the line across both, toward the other when the angle is to be less, away when it is to be more. */
export function turnToAngle(a: Vec3, b: Vec3, degrees: number): Mat {
  const b2: Vec3 = degrees > 90 || dot(a, b) >= 0 ? b : [-b[0], -b[1], -b[2]]; // (to 90 the angle is between lines: the nearer way round; past 90 it is between the directions themselves, `in_326`)
  const phi = Math.acos(Math.max(-1, Math.min(1, dot(normalize(a), normalize(b2)))));
  const psi = phi - (degrees * Math.PI) / 180;
  if (Math.abs(psi) < 1e-12) return [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const across = cross(a, b2);
  const axis = length(across) > 1e-9 ? across : Math.abs(a[0]) < 0.9 ? cross(a, [1, 0, 0]) : cross(a, [0, 1, 0]); // (parallel already: any line across them)
  return turnAbout(axis, psi);
}

/** The turns about X, then Y, then Z (degrees) that make this turn: R = Rz Ry Rx. */
export function eulerXYZ(m: Mat): { axis: 0 | 1 | 2; angle: number }[] {
  const b = -Math.asin(Math.max(-1, Math.min(1, m[2][0])));
  const [a, c] = Math.abs(Math.cos(b)) > 1e-9 ? [Math.atan2(m[2][1], m[2][2]), Math.atan2(m[1][0], m[0][0])] : [Math.atan2(-m[1][2], m[1][1]), 0];
  const deg = (r: number) => Math.round(((r * 180) / Math.PI) * 1e6) / 1e6;
  return ([[0, deg(a)], [1, deg(b)], [2, deg(c)]] as [0 | 1 | 2, number][]).filter(([, angle]) => Math.abs(angle) > 1e-9).map(([axis, angle]) => ({ axis, angle }));
}

/** The same turn in the other form the code keeps (`math/rotation.ts`: nine numbers, row by row), and back. */
export const flat = (m: Mat): Mat3 => [m[0][0], m[0][1], m[0][2], m[1][0], m[1][1], m[1][2], m[2][0], m[2][1], m[2][2]];
export const rowsOf = (m: Mat3): Mat => [[m[0], m[1], m[2]], [m[3], m[4], m[5]], [m[6], m[7], m[8]]];

/** The part of `w` that is across the unit direction `d` (what is left when its part along `d` is taken away): from a line to a point, from a point to its place seen along a normal. */
export const across = (w: Vec3, d: Vec3): Vec3 => sub(w, scale(d, dot(w, d)));
/** How far the point `p` stands off the plane through `at` with the unit normal `n`, along that normal (negative: behind it). The foot of the point on the plane is `p - n * offPlane`. */
export const offPlane = (p: Vec3, at: Vec3, n: Vec3): number => dot(sub(p, at), n);
/** The angle between two directions as lines (0 to 90 degrees: a line has no way round). */
export const lineAngle = (a: Vec3, b: Vec3): number => (Math.acos(Math.max(-1, Math.min(1, Math.abs(dot(normalize(a), normalize(b)))))) * 180) / Math.PI;
/** A unit direction across `d` (any one: which does not matter where only "square to it" is asked). */
export const square = (d: Vec3): Vec3 => normalize(cross(Math.abs(d[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], d));
/** What is left of the directions something may move along (unit, square to each other: a line, a plane, or all three) once the unit direction `e`, which lies in them, is taken away. */
export const without = (basis: readonly Vec3[], e: Vec3): Vec3[] => { if (basis.length < 2) return []; if (basis.length === 2) return [normalize(cross(cross(basis[0]!, basis[1]!), e))]; const t = square(e); return [t, cross(e, t)]; };

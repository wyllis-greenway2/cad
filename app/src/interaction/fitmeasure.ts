// What a picked face measures, true and with its clearance (`dec_clearance_tool`, point 6): the diameter of a round face, the gap or thickness between two flat faces that face each other or back onto each other,
// and for any other face how far it moves. Read from the triangles of the true body.
import { lengthSetText, units } from "../shared/units.ts";
import { t } from "../shared/i18n.ts";
import { cross, dot, sub, normalize as unit, type Vec3 as V3 } from "../math/vec.ts";
import type { Surface } from "./fitmesh.ts";

export interface Line {
  label: string;
  value: string;
}
export type Shape = { kind: "flat"; point: V3; normal: V3 } | { kind: "round"; diameter: number; hole: boolean } | { kind: "other" };

const mm = (x: number): string => (units.system === "in" ? lengthSetText(x) : x.toFixed(2));
/** "adds 0.20", "removes 0.20", "none" */
const amountWords = (d: number): string => (d > 0 ? t("adds {0}", mm(d)) : d < 0 ? t("removes {0}", mm(-d)) : t("none"));

export function shapeOf(m: Surface, face: { start: number; count: number }): Shape {
  const normals = m.normals,
    ids = [...new Set(m.indices.subarray(face.start, face.start + face.count))],
    of = (a: Float32Array, i: number): V3 => [a[3 * i]!, a[3 * i + 1]!, a[3 * i + 2]!];
  if (!ids.length) return { kind: "other" };
  const pts = ids.map((i) => of(m.positions, i)),
    ns = ids.map((i) => of(normals, i)),
    n0 = ns[0]!;
  if (ns.every((n) => dot(n, n0) > 1 - 1e-5)) return { kind: "flat", point: pts[0]!, normal: n0 };
  // a round wall: every normal is across one axis, and seen along it the points are on a circle
  let other = n0;
  for (const n of ns) if (Math.abs(dot(n, n0)) < Math.abs(dot(other, n0))) other = n;
  const axis = unit(cross(n0, other));
  if (ns.some((n) => Math.abs(dot(n, axis)) > 1e-3)) return { kind: "other" };
  const u = n0,
    v = unit(cross(axis, u)),
    P = pts.map((p) => [dot(sub(p, pts[0]!), u), dot(sub(p, pts[0]!), v)] as const);
  // the circle x² + y² = 2ax + 2by + c that fits the points best
  const A = [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ],
    r = [0, 0, 0];
  for (const [x, y] of P) {
    const row = [2 * x, 2 * y, 1],
      z = x * x + y * y;
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) A[i]![j] = A[i]![j]! + row[i]! * row[j]!;
      r[i] = r[i]! + row[i]! * z;
    }
  }
  const det = (M: number[][]) =>
    M[0]![0]! * (M[1]![1]! * M[2]![2]! - M[1]![2]! * M[2]![1]!) -
    M[0]![1]! * (M[1]![0]! * M[2]![2]! - M[1]![2]! * M[2]![0]!) +
    M[0]![2]! * (M[1]![0]! * M[2]![1]! - M[1]![1]! * M[2]![0]!);
  const D = det(A);
  if (Math.abs(D) < 1e-12) return { kind: "other" };
  const [a, b, c] = [0, 1, 2].map((k) => det(A.map((row, i) => row.map((x, j) => (j === k ? r[i]! : x)))) / D) as unknown as V3,
    radius = Math.sqrt(Math.max(0, c + a * a + b * b));
  if (!(radius > 0) || P.some(([x, y]) => Math.abs(Math.hypot(x - a, y - b) - radius) > 1e-3 * radius + 1e-3)) return { kind: "other" };
  return { kind: "round", diameter: 2 * radius, hole: a > 0 }; // (u is the normal at the first point: the middle lies that way in a hole)
}

/** the lines for the picked faces; `amounts` is what each adds (mm) */
export function readout(faces: readonly { shape: Shape; amount: number }[]): Line[] {
  const out: Line[] = [],
    lines = (label: string, before: string, after: string, amount: string) =>
      out.push({ label, value: before }, { label: "Clearance", value: amount }, { label: "After", value: after });
  const [a, b] = faces;
  if (faces.length === 1 && a) {
    const s = a.shape;
    if (s.kind === "round") {
      const after = s.diameter + 2 * (s.hole ? -a.amount : a.amount);
      lines("True diameter", `Ø${mm(s.diameter)}`, `Ø${mm(after)}`, t("{0} per side", amountWords(a.amount)));
    } else out.push({ label: "Clearance", value: amountWords(a.amount) });
  } else if (a && b && faces.length === 2 && a.shape.kind === "flat" && b.shape.kind === "flat" && dot(a.shape.normal, b.shape.normal) < -1 + 1e-5) {
    const along = dot(sub(b.shape.point, a.shape.point), a.shape.normal),
      gap = along > 0, // (the other face is out in the open from this one: there is air between them)
      before = Math.abs(along),
      after = gap ? before - a.amount - b.amount : before + a.amount + b.amount;
    lines(gap ? "True gap" : "True thickness", mm(before), mm(after), `${amountWords(a.amount)}, ${amountWords(b.amount)}`);
  } else if (faces.length) {
    const d = faces[0]!.amount;
    out.push({ label: "Clearance", value: faces.every((f) => f.amount === d) ? amountWords(d) : "differs between these faces" });
  }
  return out;
}

// The solids of Shape (`dec_solids`): what each is, the numbers it takes, and its faces. Pure. Faces are polygons seen counter-clockwise from outside; a solid stands on the plane z = 0, its base
// middle at the origin. The kernel is given these faces for the flat-faced solids; the round ones it makes exactly, and these faces are only their preview.
import type { Vec3 } from "../math/vec.ts";

export type SolidShape = "box" | "cylinder" | "cone" | "prism" | "pyramid" | "sphere" | "geodesic" | "torus" | "tetrahedron" | "octahedron" | "dodecahedron" | "icosahedron";
/** `base`: follows the pointer on the plane; `height`: follows the pointer off it; a count is a whole number */
export interface SolidField { label: string; role: "width" | "depth" | "base" | "height" | "top" | "tube" | "sides" | "detail"; }
const f = (label: string, role: SolidField["role"]): SolidField => ({ label, role });
const DIAMETER = f("Diameter", "base"), HEIGHT = f("Height", "height"), SIDES = f("Sides", "sides"), TOP = f("Top diameter", "top");
export const SOLIDS: Record<SolidShape, { label: string; icon: string; fields: SolidField[] }> = {
  box: { label: "Box", icon: "cube", fields: [f("Width", "width"), f("Depth", "depth"), HEIGHT] },
  cylinder: { label: "Cylinder", icon: "cylinder", fields: [DIAMETER, HEIGHT] },
  cone: { label: "Cone", icon: "cone", fields: [DIAMETER, TOP, HEIGHT] },
  prism: { label: "Polygon prism", icon: "prism", fields: [SIDES, DIAMETER, HEIGHT] },
  pyramid: { label: "Pyramid", icon: "pyramid", fields: [SIDES, DIAMETER, TOP, HEIGHT] },
  sphere: { label: "Sphere", icon: "sphere", fields: [DIAMETER] },
  geodesic: { label: "Polygon sphere", icon: "geodesic", fields: [DIAMETER, f("Detail", "detail")] },
  torus: { label: "Torus", icon: "torus", fields: [DIAMETER, f("Tube diameter", "tube")] },
  tetrahedron: { label: "Tetrahedron", icon: "pyramid", fields: [DIAMETER] },
  octahedron: { label: "Octahedron", icon: "geodesic", fields: [DIAMETER] },
  dodecahedron: { label: "Dodecahedron", icon: "geodesic", fields: [DIAMETER] },
  icosahedron: { label: "Icosahedron", icon: "geodesic", fields: [DIAMETER] },
};
export const isRound = (s: SolidShape): boolean => s === "cylinder" || s === "cone" || s === "sphere" || s === "torus";

export interface SolidSizes { width: number; depth: number; base: number; height: number; top: number; tube: number; sides: number; detail: number }
/** Why no solid can be made of these numbers, or null. */
export function solidProblem(shape: SolidShape, d: SolidSizes): string | null {
  for (const { role } of SOLIDS[shape].fields) {
    if (role === "sides" && !(d.sides >= 3 && d.sides <= 64)) return "the sides are a whole number from 3 to 64";
    if (role === "detail" && !(d.detail >= 1 && d.detail <= 8)) return "the detail is a whole number from 1 to 8";
    if (role !== "sides" && role !== "detail" && role !== "top" && !(Math.abs(d[role]) >= 0.05)) return "every size must be above 0";
  }
  if (shape === "torus" && !(d.tube < d.base / 2)) return "the tube must be thinner than half the diameter";
  return null;
}

export interface Faceted { points: Vec3[]; faces: number[][] }
const len = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec3): Vec3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Sides between a ring of radius `r0` at z = 0 and one of radius `r1` at `h` (0: a point). */
function frustum(sides: number, r0: number, r1: number, h: number): Faceted {
  const ring = (r: number, z: number): Vec3[] => Array.from({ length: sides }, (_, i) => { const a = (2 * Math.PI * i) / sides; return [r * Math.cos(a), r * Math.sin(a), z] as Vec3; });
  const points = ring(r0, 0), bottom = points.map((_, i) => sides - 1 - i), faces: number[][] = [bottom];
  if (r1 < 1e-9) {
    points.push([0, 0, h]);
    for (let i = 0; i < sides; i++) faces.push([i, (i + 1) % sides, sides]);
  } else {
    points.push(...ring(r1, h));
    for (let i = 0; i < sides; i++) faces.push([i, (i + 1) % sides, sides + ((i + 1) % sides), sides + i]);
    faces.push(Array.from({ length: sides }, (_, i) => sides + i));
  }
  return { points, faces };
}
/** The faces of the convex solid these points are the corners of. */
function hull(points: Vec3[]): Faceted {
  const faces: number[][] = [], seen = new Set<string>();
  for (let i = 0; i < points.length; i++) for (let j = i + 1; j < points.length; j++) for (let k = j + 1; k < points.length; k++) {
    let n = unit(cross(sub(points[j]!, points[i]!), sub(points[k]!, points[i]!)));
    if (len(n) < 0.5) continue;
    if (dot(n, points[i]!) < 0) n = [-n[0], -n[1], -n[2]]; // (the middle is the origin)
    const at = dot(n, points[i]!);
    if (points.some((p) => dot(n, p) > at + 1e-6)) continue;
    const on = points.map((_, m) => m).filter((m) => dot(n, points[m]!) > at - 1e-6), key = on.join();
    if (seen.has(key)) continue;
    seen.add(key);
    const mid = on.reduce<Vec3>((s, m) => [s[0] + points[m]![0] / on.length, s[1] + points[m]![1] / on.length, s[2] + points[m]![2] / on.length], [0, 0, 0]);
    const a = unit(sub(points[on[0]!]!, mid)), b = cross(n, a);
    const angle = (m: number): number => Math.atan2(dot(sub(points[m]!, mid), b), dot(sub(points[m]!, mid), a));
    faces.push(on.sort((p, q) => angle(p) - angle(q)));
  }
  return { points, faces };
}
const PHI = (1 + Math.sqrt(5)) / 2;
const turns = (a: number, b: number): Vec3[] => [-1, 1].flatMap((s) => [-1, 1].flatMap((t): Vec3[] => [[0, s * a, t * b], [s * a, t * b, 0], [t * b, 0, s * a]]));
function corners(shape: SolidShape): Vec3[] {
  if (shape === "tetrahedron") return [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]];
  if (shape === "octahedron") return [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const cube: Vec3[] = [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z): Vec3 => [x, y, z])));
  if (shape === "dodecahedron") return [...cube, ...turns(1 / PHI, PHI)];
  return turns(1, PHI); // (icosahedron)
}
/** An icosahedron whose triangles are cut into `n` × `n` and pushed out to the ball. */
function ball(n: number, r: number): Faceted {
  const ico = hull(turns(1, PHI)), points: Vec3[] = [], faces: number[][] = [], at = new Map<string, number>();
  const put = (p: Vec3): number => {
    const q = unit(p), key = q.map((x) => Math.round(x * 1e6)).join();
    let i = at.get(key);
    if (i === undefined) { i = points.length; points.push([q[0] * r, q[1] * r, q[2] * r]); at.set(key, i); }
    return i;
  };
  for (const [a, b, c] of ico.faces as [number, number, number][]) {
    const g = (i: number, j: number): number => put([0, 1, 2].map((k) => ico.points[a]![k]! + ((ico.points[b]![k]! - ico.points[a]![k]!) * i + (ico.points[c]![k]! - ico.points[a]![k]!) * j) / n) as unknown as Vec3);
    for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) {
      faces.push([g(i, j), g(i + 1, j), g(i, j + 1)]);
      if (i + j < n - 1) faces.push([g(i + 1, j), g(i + 1, j + 1), g(i, j + 1)]);
    }
  }
  return { points, faces };
}
function ring(R: number, r: number): Faceted {
  const N = 48, M = 24, points: Vec3[] = [], faces: number[][] = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
    const a = (2 * Math.PI * i) / N, b = (2 * Math.PI * j) / M, out = R + r * Math.cos(b);
    points.push([out * Math.cos(a), out * Math.sin(a), r * Math.sin(b)]);
    faces.push([i * M + j, ((i + 1) % N) * M + j, ((i + 1) % N) * M + ((j + 1) % M), i * M + ((j + 1) % M)]);
  }
  return { points, faces };
}
/** Turned so that one face is flat on the floor. */
function faceDown(s: Faceted): Faceted {
  const [a, b, c] = s.faces[0]!.map((i) => s.points[i]!) as [Vec3, Vec3, Vec3];
  const n = unit(cross(sub(b, a), sub(c, a))), axis = cross(n, [0, 0, -1]), cos = -n[2], sin = len(axis), k = unit(axis);
  if (sin < 1e-9) return cos > 0 ? s : { ...s, points: s.points.map((p): Vec3 => [p[0], -p[1], -p[2]]) };
  return { ...s, points: s.points.map((p): Vec3 => { const x = cross(k, p), d = dot(k, p) * (1 - cos); return [p[0] * cos + x[0] * sin + k[0] * d, p[1] * cos + x[1] * sin + k[1] * d, p[2] * cos + x[2] * sin + k[2] * d]; }) };
}
const onFloor = (s: Faceted): Faceted => { const low = Math.min(...s.points.map((p) => p[2])); return { ...s, points: s.points.map((p): Vec3 => [p[0], p[1], p[2] - low]) }; };

/** The faces of the solid, standing on z = 0. The height and the sizes are taken as above 0. */
export function solidFaces(shape: SolidShape, d: SolidSizes): Faceted {
  const h = Math.abs(d.height), r = d.base / 2;
  if (shape === "box") {
    const s = frustum(4, Math.SQRT1_2, Math.SQRT1_2, h), turn = Math.SQRT1_2;
    // (the ring of four turned by an eighth of a turn is a square of side 1)
    return { ...s, points: s.points.map((p): Vec3 => [(p[0] - p[1]) * turn * Math.abs(d.width), (p[0] + p[1]) * turn * Math.abs(d.depth), p[2]]) };
  }
  if (shape === "cylinder") return frustum(48, r, r, h);
  if (shape === "cone") return frustum(48, r, d.top / 2, h);
  if (shape === "prism") return frustum(d.sides, r, r, h);
  if (shape === "pyramid") return frustum(d.sides, r, d.top / 2, h);
  if (shape === "sphere") return onFloor(ball(8, r));
  if (shape === "geodesic") return onFloor(ball(d.detail, r));
  if (shape === "torus") return onFloor(ring(r, d.tube / 2));
  const s = hull(corners(shape)), k = r / len(s.points[0]!);
  return onFloor(faceDown({ ...s, points: s.points.map((p): Vec3 => [p[0] * k, p[1] * k, p[2] * k]) }));
}
/** Where a solid stands: its base middle, and the ways its x and its up point (unit vectors, square to each other). */
export interface SolidFrame { o: Vec3; u: Vec3; n: Vec3 }
export function placed(s: Faceted, at: SolidFrame): Vec3[] {
  const v = cross(at.n, at.u);
  return s.points.map((p): Vec3 => [0, 1, 2].map((i) => at.o[i]! + at.u[i]! * p[0] + v[i]! * p[1] + at.n[i]! * p[2]) as unknown as Vec3);
}
/** A step's numbers as the sizes and the frame. */
export function solidOfParams(p: Record<string, number | string | undefined>): { shape: SolidShape; sizes: SolidSizes; frame: SolidFrame } | null {
  const shape = String(p.shape) as SolidShape;
  if (!(shape in SOLIDS)) return null;
  const n = (k: string): number => Number(p[k] ?? 0), v = (k: string): Vec3 => [n(`${k}x`), n(`${k}y`), n(`${k}z`)];
  return { shape, sizes: { width: n("width"), depth: n("depth"), base: n("base"), height: n("height"), top: n("top"), tube: n("tube"), sides: n("sides"), detail: n("detail") }, frame: { o: v("o"), u: v("u"), n: v("n") } };
}

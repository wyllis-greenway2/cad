// Parts whose true shape is known, for the Mesh to CAD test bed (prototype: never imported by app code). Real-part sizes (20 to 150 mm); every other one lies crooked in space.
// Where the truth is a recipe the mesh is its tessellation at an STL's coarseness; the `mixed` and `free` parts are formulas (signed distances) meshed here by surface nets.
import type { Mesh, Recipe, Loop, Side, Region, Ring, Frame, V2, V3 } from "../../app/src/meshcad/compiler/types.ts";
import { tessellate } from "../../app/src/meshcad/compiler/tessellate.ts";
import { rng, cross, unit, toFrame, fromFrame } from "../../app/src/meshcad/compiler/kit.ts";
import { meshOfField } from "./noise.ts";

export type Family = "revolve" | "prism" | "loft" | "mixed" | "free";
export interface Part {
  name: string; family: Family;
  /** the recipe the part was made from; null where it is a formula */ truth: Recipe | null;
  /** the mesh as an STL export or a mesher would give it */ mesh(): Mesh;
  /** the true surface, as fine as can be had: what results are measured against */ fine(): Mesh;
  levelExpected: 1 | 2 | 3 | 4;
}

const TAU = 2 * Math.PI, random = rng(20270101);
const STRAIGHT: Frame = { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
/** A frame turned any way and set off from the middle: the same one every run. */
function crooked(): Frame {
  const u = 2 * random() - 1, a = TAU * random(), s = Math.sqrt(1 - u * u), z: V3 = [s * Math.cos(a), s * Math.sin(a), u];
  const k: V3 = Math.abs(z[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], x0 = unit(cross(k, z)), y0 = cross(z, x0), spin = TAU * random(), c = Math.cos(spin), n = Math.sin(spin);
  const x: V3 = [c * x0[0] + n * y0[0], c * x0[1] + n * y0[1], c * x0[2] + n * y0[2]];
  return { o: [80 * random() - 40, 80 * random() - 40, 80 * random() - 40], x, y: cross(z, x), z };
}

// ---------- drawing outlines ----------
const ln = (x: number, y: number): Side => ({ kind: "line", to: [x, y] });
const arc = (x: number, y: number, bulge: number): Side => ({ kind: "arc", to: [x, y], bulge });
const cv = (x: number, y: number, through: V2[]): Side => ({ kind: "curve", to: [x, y], through });
/** The bulge of an arc that turns `turn` radians counterclockwise (minus: clockwise). */
const bulgeOf = (turn: number): number => -Math.tan(turn / 4) / 2;
const poly = (p: V2[]): Loop => ({ start: p[0]!, sides: [...p.slice(1), p[0]!].map((q) => ln(q[0], q[1])) });
const rect = (w: number, h: number, cx = 0, cy = 0): Loop => poly([[cx - w / 2, cy - h / 2], [cx + w / 2, cy - h / 2], [cx + w / 2, cy + h / 2], [cx - w / 2, cy + h / 2]]);
const ring = (x: number, y: number, r: number): Ring => ({ c: [x, y], r });
function roundRect(w: number, h: number, r: number, cx = 0, cy = 0): Loop {
  const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2, b = bulgeOf(Math.PI / 2);
  return { start: [x0 + r, y0], sides: [ln(x1 - r, y0), arc(x1, y0 + r, b), ln(x1, y1 - r), arc(x1 - r, y1, b), ln(x0 + r, y1), arc(x0, y1 - r, b), ln(x0, y0 + r), arc(x0 + r, y0, b)] };
}
/** A slot: two straight sides and two half circles. */
function stadium(length: number, width: number, cx = 0, cy = 0): Loop {
  const r = width / 2, a = length / 2 - r;
  return { start: [cx - a, cy - r], sides: [ln(cx + a, cy - r), arc(cx + a, cy + r, -0.5), ln(cx - a, cy + r), arc(cx - a, cy - r, -0.5)] };
}
const ngon = (n: number, r: number, turn = 0): Loop => poly(Array.from({ length: n }, (_, i) => [r * Math.cos(turn + (TAU * i) / n), r * Math.sin(turn + (TAU * i) / n)] as V2));
const region = (outer: Loop | Ring, ...holes: (Loop | Ring)[]): Region => ({ outer, holes });

// ---------- the parts ----------
const parts: Part[] = [];
let count = 0;
function keep<T>(make: () => T): () => T { let known: T | undefined; return () => (known ??= make()); }
function recipe(name: string, family: Family, level: 1 | 2 | 3, make: (frame: Frame) => Recipe): void {
  const frame = count++ % 2 ? crooked() : STRAIGHT, truth = make(frame), chord = [0.05, 0.1, 0.2][count % 3]!;
  parts.push({ name, family, truth, levelExpected: level, mesh: keep(() => tessellate(truth, chord)), fine: keep(() => tessellate(truth, 0.004)) });
}
const revolve = (name: string, level: 1 | 2, profile: Loop): void => recipe(name, "revolve", level, (frame) => ({ kind: "revolve", frame, profile }));
const prism = (name: string, level: 1 | 2, ...slabs: { z0: number; z1: number; regions: Region[] }[]): void => recipe(name, "prism", level, (frame) => ({ kind: "prism", frame, slabs }));
const loft = (name: string, sections: { z: number; points: V2[] }[]): void => recipe(name, "loft", 3, (frame) => ({ kind: "loft", frame, sections }));

// revolves: [distance from the axis, height]
revolve("cylinder", 1, poly([[0, 0], [15, 0], [15, 40], [0, 40]]));
revolve("stepped-shaft", 1, poly([[0, 0], [10, 0], [10, 30], [15, 30], [15, 50], [8, 50], [8, 90], [0, 90]]));
revolve("knob", 1, { start: [0, 0], sides: [ln(18, 0), ln(18, 6), arc(18, 26, 0.15), ln(18, 30), arc(0, 38, -0.2), ln(0, 0)] });
revolve("flanged-bushing", 1, poly([[6, 0], [20, 0], [20, 5], [12, 5], [12, 30], [6, 30]]));
revolve("cone-frustum", 1, poly([[0, 0], [25, 0], [12, 40], [0, 40]]));
revolve("sphere-on-stem", 1, { start: [0, 0], sides: [ln(5, 0), ln(5, 30), arc(0, 30 + Math.sqrt(200) + 15, bulgeOf(Math.PI / 2 + Math.atan2(Math.sqrt(200), 5))), ln(0, 0)] });
revolve("bottle", 2, { start: [0, 0], sides: [ln(30, 0), ln(30, 60), cv(11, 100, [[29, 70], [24, 80], [15, 90]]), ln(11, 120), ln(0, 120), ln(0, 0)] });
revolve("vase", 2, { start: [0, 0], sides: [ln(20, 0), cv(26, 120, [[32, 25], [36, 50], [22, 80], [18, 100]]), ln(0, 120), ln(0, 0)] });
revolve("washer", 1, poly([[8, 0], [20, 0], [20, 3], [8, 3]]));
revolve("pulley", 1, poly([[6, 0], [30, 0], [30, 4], [22, 10], [30, 16], [30, 20], [6, 20]]));
revolve("sphere", 1, { start: [0, -25], sides: [arc(0, 25, -0.5), ln(0, -25)] });
revolve("o-ring", 1, { start: [30, -5], sides: [arc(30, 5, -0.5), arc(30, -5, -0.5)] });
revolve("goblet", 2, { start: [0, 0], sides: [ln(22, 0), ln(22, 3), cv(4, 14, [[12, 5], [6, 9]]), ln(4, 50), cv(24, 95, [[10, 56], [22, 70], [27, 84]]), ln(0, 95), ln(0, 0)] });
revolve("spool", 1, poly([[5, 0], [25, 0], [25, 4], [10, 4], [10, 36], [25, 36], [25, 40], [5, 40]]));
revolve("round-pin", 1, { start: [0, 0], sides: [arc(8, 8, bulgeOf(Math.PI / 2)), ln(8, 48), arc(0, 56, bulgeOf(Math.PI / 2)), ln(0, 0)] });

// prisms
prism("block", 1, { z0: 0, z1: 20, regions: [region(rect(50, 30))] });
prism("l-bracket", 1, { z0: 0, z1: 30, regions: [region(poly([[0, 0], [60, 0], [60, 8], [8, 8], [8, 40], [0, 40]]))] });
prism("plate-4-holes", 1, { z0: 0, z1: 6, regions: [region(rect(80, 50), ring(-30, -15, 4), ring(30, -15, 4), ring(30, 15, 4), ring(-30, 15, 4))] });
prism("slot-plate", 1, { z0: 0, z1: 5, regions: [region(roundRect(90, 40, 8), stadium(40, 10))] });
prism("hex-nut", 1, { z0: 0, z1: 12, regions: [region(ngon(6, 15), ring(0, 0, 8))] });
prism("stepped-block", 1, { z0: 0, z1: 10, regions: [region(rect(60, 60))] }, { z0: 10, z1: 20, regions: [region(rect(40, 40))] }, { z0: 20, z1: 30, regions: [region(rect(20, 20))] });
prism("gear", 1, { z0: 0, z1: 10, regions: [region(poly(Array.from({ length: 48 }, (_, i) => { const r = i % 4 < 2 ? 32 : 26, a = (TAU * (i + (i % 4 === 0 || i % 4 === 2 ? 0.2 : -0.2))) / 48; return [r * Math.cos(a), r * Math.sin(a)] as V2; })), ring(0, 0, 6))] });
prism("t-profile", 1, { z0: 0, z1: 80, regions: [region(poly([[-20, 0], [20, 0], [20, 6], [3, 6], [3, 40], [-3, 40], [-3, 6], [-20, 6]]))] });
prism("bolt-circle", 1, { z0: 0, z1: 8, regions: [region(ring(0, 0, 40), ring(0, 0, 10), ...Array.from({ length: 6 }, (_, i) => ring(28 * Math.cos((TAU * i) / 6), 28 * Math.sin((TAU * i) / 6), 4)))] });
{
  // two circles and the two straight lines that touch both
  const r1 = 18, r2 = 8, d = 50, a = Math.acos((r1 - r2) / d);
  prism("key", 1, { z0: 0, z1: 6, regions: [region({ start: [r1 * Math.cos(a), -r1 * Math.sin(a)], sides: [ln(d + r2 * Math.cos(a), -r2 * Math.sin(a)), arc(d + r2 * Math.cos(a), r2 * Math.sin(a), bulgeOf(2 * a)), ln(r1 * Math.cos(a), r1 * Math.sin(a)), arc(r1 * Math.cos(a), -r1 * Math.sin(a), bulgeOf(TAU - 2 * a))] }, ring(0, 0, 6))] });
}
prism("free-outline", 2, { z0: 0, z1: 12, regions: [region({ start: [-30, 0], sides: [ln(30, 0), cv(-30, 0, [[40, 20], [25, 45], [0, 38], [-25, 45], [-40, 20]])] })] });
prism("boss-plate", 1, { z0: 0, z1: 8, regions: [region(rect(70, 50), ring(0, 0, 6))] }, { z0: 8, z1: 28, regions: [region(ring(0, 0, 15), ring(0, 0, 6))] });
prism("plus", 1, { z0: 0, z1: 15, regions: [region(poly([[-8, -30], [8, -30], [8, -8], [30, -8], [30, 8], [8, 8], [8, 30], [-8, 30], [-8, 8], [-30, 8], [-30, -8], [-8, -8]]))] });
prism("c-channel", 1, { z0: 0, z1: 70, regions: [region(poly([[0, 0], [40, 0], [40, 5], [5, 5], [5, 25], [40, 25], [40, 30], [0, 30]]))] });
prism("link", 1, { z0: 0, z1: 6, regions: [region(stadium(70, 24), ring(-23, 0, 5), ring(23, 0, 5))] });
prism("pocket-plate", 1, { z0: 0, z1: 4, regions: [region(rect(80, 60))] }, { z0: 4, z1: 12, regions: [region(rect(80, 60), roundRect(50, 30, 5))] });

// lofts: sections of matched points
const around = (n: number, at: (t: number) => V2): V2[] => Array.from({ length: n }, (_, i) => at((TAU * i) / n));
const supers = (a: number, b: number, power: number, turn = 0) => (t: number): V2 => {
  const c = Math.cos(t), s = Math.sin(t), x = a * Math.sign(c) * Math.abs(c) ** (2 / power), y = b * Math.sign(s) * Math.abs(s) ** (2 / power);
  return [x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn)];
};
const along = (n: number, length: number, at: (u: number) => V2[]): { z: number; points: V2[] }[] => Array.from({ length: n }, (_, i) => ({ z: (length * i) / (n - 1), points: at(i / (n - 1)) }));
loft("pebble", along(9, 70, (u) => { const k = Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2 * 0.93)); return around(24, supers(26 * k, 15 * k * (1 + 0.3 * u), 2)); }));
loft("twisted-handle", along(9, 100, (u) => around(32, supers(12 - 4 * u, 8 - 2 * u, 4, u * 1.0))));
loft("mouse", along(9, 100, (u) => { const w = 12 + 22 * Math.sin(Math.PI * (0.12 + 0.8 * u)) , h = 6 + 28 * Math.sin(Math.PI * (0.1 + 0.75 * u)) ** 1.5; return around(32, (t) => [w * Math.cos(t), Math.sin(t) > 0 ? h * Math.sin(t) : 4 * Math.sin(t)]); }));
loft("square-to-round", along(7, 60, (u) => around(32, supers(20 - 8 * u, 20 - 8 * u, 6 - 4 * u))));
loft("soap", along(9, 80, (u) => { const k = Math.max(0, 1 - (2 * u - 1) ** 4 * 0.9) ** 0.5; return around(32, supers(28 * k, 12 * k, 3)); }));

// ---------- parts given as formulas ----------
type Field = (x: number, y: number, z: number) => number;
const ball = (c: V3, r: number): Field => (x, y, z) => Math.hypot(x - c[0], y - c[1], z - c[2]) - r;
/** A box about `c` with half sizes `h`, its edges rounded by `r`. */
const box = (c: V3, h: V3, r = 0): Field => (x, y, z) => {
  const dx = Math.abs(x - c[0]) - h[0] + r, dy = Math.abs(y - c[1]) - h[1] + r, dz = Math.abs(z - c[2]) - h[2] + r;
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dy, dz), 0) - r;
};
/** A rod of radius r from a to b with flat ends. */
const rod = (a: V3, b: V3, r: number): Field => {
  const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(d[0], d[1], d[2]), u: V3 = [d[0] / l, d[1] / l, d[2] / l];
  return (x, y, z) => {
    const px = x - a[0], py = y - a[1], pz = z - a[2], t = px * u[0] + py * u[1] + pz * u[2], off = Math.sqrt(Math.max(0, px * px + py * py + pz * pz - t * t)) - r, end = Math.abs(t - l / 2) - l / 2;
    return Math.hypot(Math.max(off, 0), Math.max(end, 0)) + Math.min(Math.max(off, end), 0);
  };
};
/** A rod with round ends whose radius goes from ra to rb. */
const pill = (a: V3, b: V3, ra: number, rb = ra): Field => {
  const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
  return (x, y, z) => { const t = Math.max(0, Math.min(1, ((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / l2)); return Math.hypot(x - a[0] - t * d[0], y - a[1] - t * d[1], z - a[2] - t * d[2]) - (ra + (rb - ra) * t); };
};
/** A ring about the z axis through c: radius R, tube r. */
const torus = (c: V3, R: number, r: number): Field => (x, y, z) => Math.hypot(Math.hypot(x - c[0], y - c[1]) - R, z - c[2]) - r;
const either = (...f: Field[]): Field => (x, y, z) => { let d = Infinity; for (const g of f) d = Math.min(d, g(x, y, z)); return d; };
const both = (...f: Field[]): Field => (x, y, z) => { let d = -Infinity; for (const g of f) d = Math.max(d, g(x, y, z)); return d; };
const less = (a: Field, ...f: Field[]): Field => (x, y, z) => { let d = a(x, y, z); for (const g of f) d = Math.max(d, -g(x, y, z)); return d; };
/** Joined with a smooth neck of about k mm. */
const melt = (k: number, ...f: Field[]): Field => (x, y, z) => { let s = 0; for (const g of f) s += Math.exp(-g(x, y, z) / k); return -k * Math.log(s); };

function formula(name: string, family: "mixed" | "free", level: 1 | 2 | 3 | 4, min: V3, max: V3, f: Field): void {
  const frame = count++ % 2 ? crooked() : STRAIGHT, cell = [1.0, 1.25, 1.5][count % 3]!;
  // the box of the part where it lies: the corners of its own box, carried over
  const lo: V3 = [Infinity, Infinity, Infinity], hi: V3 = [-Infinity, -Infinity, -Infinity];
  for (let n = 0; n < 8; n++) { const p = fromFrame(frame, [n & 1 ? max[0] : min[0], n & 2 ? max[1] : min[1], n & 4 ? max[2] : min[2]]); for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c]!, p[c]!); hi[c] = Math.max(hi[c]!, p[c]!); } }
  const g: Field = frame === STRAIGHT ? f : (x, y, z) => { const q = toFrame(frame, [x, y, z]); return f(q[0], q[1], q[2]); };
  parts.push({ name, family, truth: null, levelExpected: level, mesh: keep(() => meshOfField(g, lo, hi, cell)), fine: keep(() => meshOfField(g, lo, hi, 0.5)) });
}

formula("mug", "mixed", 4, [-31, -31, 0], [53, 31, 70], either(less(rod([0, 0, 0], [0, 0, 70], 30), rod([0, 0, 5], [0, 0, 80], 26)), less((x, y, z) => Math.hypot(Math.hypot(x - 30, z - 35) - 18, y) - 4, rod([0, 0, -5], [0, 0, 80], 28))));
formula("peg-on-disc", "mixed", 1, [-30, -30, 0], [30, 30, 33], either(rod([0, 0, 0], [0, 0, 8], 30), rod([12, 0, 4], [12, 0, 33], 6)));
formula("ball-and-rod", "mixed", 1, [-12, -12, -12], [62, 40, 12], either(ball([0, 0, 0], 12), ball([50, 0, 0], 12), rod([0, 0, 0], [50, 0, 0], 4), rod([25, 0, 0], [25, 30, 0], 4), ball([25, 30, 0], 9)));
formula("cross-hole-bracket", "mixed", 1, [0, 0, 0], [60, 40, 30], less(either(box([30, 4, 15], [30, 4, 15]), box([4, 20, 15], [4, 20, 15])), rod([-5, 25, 15], [15, 25, 15], 6), rod([40, -5, 15], [40, 15, 15], 5)));
formula("milled-flat", "mixed", 1, [-20, -20, 0], [20, 20, 60], both(either(rod([0, 0, 0], [0, 0, 40], 20), rod([0, 0, 30], [0, 0, 60], 12)), (x) => x - 15));
formula("filleted-block", "mixed", 1, [-30, -20, -10], [30, 20, 10], box([0, 0, 0], [30, 20, 10], 4));
formula("elbow", "mixed", 1, [-26, -26, -9], [39, 39, 9], either(both(torus([0, 0, 0], 30, 8), (x) => -x, (_x, y) => -y), rod([30, 1, 0], [30, -25, 0], 8), rod([1, 30, 0], [-25, 30, 0], 8)));
formula("knurled-cap", "mixed", 2, [-22, -22, 0], [22, 22, 18], (x, y, z) => { const r = Math.hypot(x, y), a = Math.atan2(y, x), side = r - 20 - 1.2 * Math.cos(12 * a), end = Math.abs(z - 9) - 9; return Math.max(side * 0.8, end); });
formula("banana", "free", 4, [-62, -15, -15], [62, 50, 15], (x, y, z) => {
  // a tube along an arc, thick in the middle and thin at the ends: not a skin along one straight line
  const R = 70, a = Math.max(-0.85, Math.min(0.85, Math.atan2(x, y + 40))), cx = R * Math.sin(a), cy = R * Math.cos(a) - 40;
  return (Math.hypot(x - cx, y - cy, z) - (13 - 9 * (a / 0.85) ** 2)) * 0.8;
});
formula("three-arms", "free", 4, [-50, -45, -14], [50, 55, 30], melt(3, pill([0, 0, 0], [0, 40, 12], 12, 7), pill([0, 0, 0], [36, -26, 0], 12, 8), pill([0, 0, 0], [-36, -26, 6], 12, 6)));
formula("rock", "free", 3, [-32, -26, -22], [32, 26, 22], (x, y, z) => (Math.hypot(x / 1.3, y, z * 1.25) - 20 - 1.6 * Math.sin(x / 6) * Math.cos(y / 5 + 1) - 1.2 * Math.sin(z / 4 + x / 9)) * 0.6);
formula("figure", "free", 4, [-26, -14, 0], [26, 14, 82], melt(2, pill([0, 0, 30], [0, 0, 55], 11, 9), ball([0, 0, 70], 10), pill([-6, 0, 28], [-9, 0, 4], 6, 4.5), pill([6, 0, 28], [9, 0, 4], 6, 4.5), pill([-10, 0, 52], [-22, 0, 30], 4.5, 3.5), pill([10, 0, 52], [22, 0, 30], 4.5, 3.5)));

/** The parts, in a fixed order. */
export const CORPUS: Part[] = parts;

// Shapes whose true surface is known, for the Mesh to CAD stress test: distance fields (minus inside), sizes picked from a seed. Standing on z = 0, turned about z by the seed.
import { rng } from "../../app/src/meshcad/compiler/kit.ts";
export type V = [number, number, number];
type F = (x: number, y: number, z: number) => number;
export interface Shape { family: string; field: F; min: V; max: V }

const len = Math.hypot;
const union = (...f: F[]): F => (x, y, z) => Math.min(...f.map((g) => g(x, y, z)));
const blend = (k: number, ...f: F[]): F => (x, y, z) => { let d = Infinity; for (const g of f) { const e = g(x, y, z), h = Math.max(k - Math.abs(d - e), 0) / k; d = Math.min(d, e) - (h * h * k) / 4; } return d; };
const less = (a: F, ...b: F[]): F => (x, y, z) => Math.max(a(x, y, z), ...b.map((g) => -g(x, y, z)));
const box = (c: V, h: V, r = 0): F => (x, y, z) => { const q = [Math.abs(x - c[0]) - h[0] + r, Math.abs(y - c[1]) - h[1] + r, Math.abs(z - c[2]) - h[2] + r]; return len(...q.map((v) => Math.max(v, 0))) + Math.min(Math.max(...q), 0) - r; };
/** a turned solid: the outline [radius, height] turned about z */
const turned = (o: [number, number][]): F => (x, y, z) => {
  const p = [len(x, y), z], pts: [number, number][] = [[0, o[0]![1]], ...o, [0, o[o.length - 1]![1]]];
  let d = Infinity, inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[j]!, b = pts[i]!, ux = b[0] - a[0], uy = b[1] - a[1], l = ux * ux + uy * uy || 1, t = Math.max(0, Math.min(1, ((p[0]! - a[0]) * ux + (p[1]! - a[1]) * uy) / l));
    if (a[0] > 0 || b[0] > 0) d = Math.min(d, len(p[0]! - a[0] - t * ux, p[1]! - a[1] - t * uy));
    if (a[1] > p[1]! !== b[1] > p[1]! && p[0]! < a[0] + ((p[1]! - a[1]) / (b[1] - a[1])) * (b[0] - a[0])) inside = !inside;
  }
  return inside ? -d : d;
};
/** a rod of round or oval section along the points; `radii` one for each point */
const tube = (p: V[], radii: number[], wide = 1): F => (x, y, z) => {
  let d = Infinity;
  for (let i = 0; i + 1 < p.length; i++) {
    const a = p[i]!, b = p[i + 1]!, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [x - a[0], (y - a[1]) / wide, z - a[2]]; u[1]! /= wide;
    const t = Math.max(0, Math.min(1, (w[0]! * u[0]! + w[1]! * u[1]! + w[2]! * u[2]!) / (u[0]! * u[0]! + u[1]! * u[1]! + u[2]! * u[2]! || 1)));
    d = Math.min(d, len(w[0]! - t * u[0]!, w[1]! - t * u[1]!, w[2]! - t * u[2]!) - (radii[i]! + t * (radii[i + 1]! - radii[i]!)));
  }
  return d;
};
/** the path of a handle on a body of radius R: out, down and back */
const handlePath = (R: number, out: number, low: number, high: number, twist = 0): V[] => Array.from({ length: 25 }, (_, i) => { const a = Math.PI / 2 - (Math.PI * i) / 24, c = Math.max(0, Math.cos(a)) ** 0.5; return [R - 3 + (out + 3) * c, twist * Math.sin((2 * Math.PI * i) / 24), (low + high) / 2 + ((high - low) / 2) * Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.7] as V; });

export const FAMILIES = ["cylinder-steps", "vase", "block", "plate-with-holes", "L-bracket", "hex-prism", "mug", "two-handled-pot", "thick-thin-handle", "twisted-handle", "boss-on-side", "spout", "knob", "block-with-pull", "block-with-bosses", "hollow-cup", "soft-pebble", "tee-pipe"] as const;

export function shapeOf(family: string, seed: number): Shape {
  const r = rng(seed * 977 + FAMILIES.indexOf(family as never) * 131 + 7), u = (a: number, b: number) => a + (b - a) * r();
  const R = u(22, 45), H = u(50, 100);
  const body = (): F => turned([[R * u(0.75, 0.95), 0], [R, H * u(0.25, 0.4)], [R * u(0.92, 1), H]]);
  const round = (k: number, h: number) => tube([[0, 0, 0], [0, 0, h]], [k, k]);
  let f: F, ext = R * 2.2, top = H + 5;
  switch (family) {
    case "cylinder-steps": { const a = H * u(0.25, 0.4), b = H * u(0.6, 0.75); f = turned([[R, 0], [R, a], [R * 0.7, a], [R * 0.7, b], [R * 0.4, b], [R * 0.4, H]]); break; }
    case "vase": f = turned(Array.from({ length: 21 }, (_, i) => [R * (0.7 + 0.3 * Math.sin((i / 20) * u(3.4, 3.6) + 0.4)), (H * i) / 20] as [number, number])); break;
    case "block": { const h: V = [u(20, 45), u(12, 30), u(8, 25)]; f = box([0, 0, h[2]], h, u(0, 3)); ext = 55; top = 55; break; }
    case "plate-with-holes": { const w = u(30, 50), d = u(20, 35), t = u(3, 6), k = u(2.5, 5); f = less(box([0, 0, t], [w, d, t], 1), ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => box([a! * (w - 9), b! * (d - 9), t], [k, k, t * 3], k))); ext = 58; top = 20; break; }
    case "L-bracket": { const w = u(25, 40), d = u(12, 22), h = u(30, 55), t = u(4, 8); f = union(box([0, 0, t], [w, d, t]), box([-w + t, 0, h / 2], [t, d, h / 2])); ext = 48; top = 60; break; }
    case "hex-prism": { const a = u(15, 30), h = u(15, 50); f = (x, y, z) => Math.max(Math.abs(y) - a, Math.abs(0.866 * x + 0.5 * y) - a, Math.abs(0.866 * x - 0.5 * y) - a, -z, z - h); ext = 40; break; }
    case "mug": f = blend(u(2, 6), body(), tube(handlePath(R, u(18, 28), H * 0.2, H * 0.82), Array(25).fill(u(3.5, 6)))); ext = R + 36; break;
    case "two-handled-pot": { const p = handlePath(R, u(12, 20), H * 0.45, H * 0.8), k = Array(25).fill(u(3.5, 5)); f = blend(3, body(), tube(p, k), tube(p.map((q) => [-q[0], q[1], q[2]] as V), k)); ext = R + 28; break; }
    case "thick-thin-handle": { const k = u(5, 7); f = blend(3, body(), tube(handlePath(R, u(18, 28), H * 0.2, H * 0.82), Array.from({ length: 25 }, (_, i) => k * (1 - 0.5 * Math.sin((Math.PI * i) / 24))))); ext = R + 36; break; }
    case "twisted-handle": f = blend(3, body(), tube(handlePath(R, u(18, 28), H * 0.2, H * 0.82, u(8, 14)), Array(25).fill(u(3.5, 5)))); ext = R + 36; break;
    case "boss-on-side": { const k = u(6, 11); f = blend(u(0.5, 3), body(), tube([[0, 0, H * 0.55], [R + u(8, 18), 0, H * 0.55]], [k, k])); ext = R + 22; break; }
    case "spout": f = blend(3, body(), tube([[R - 6, 0, H * 0.4], [R + u(10, 16), 0, H * 0.65], [R + u(20, 28), 0, H * 0.9]], [u(7, 10), 5, 3.5])); ext = R + 34; break;
    case "knob": { const s = R * u(0.25, 0.4); f = blend(u(2, 4), turned([[R, 0], [R, 6], [s, 8], [s, H * 0.5]]), (x, y, z) => len(x, y, (z - H * 0.55) * 1.6) - R * 0.6); top = H; break; }
    case "block-with-pull": { const w = u(30, 45), d = u(18, 28), h = u(8, 15); f = blend(2, box([0, 0, h], [w, d, h], 1), tube([[-w * 0.5, 0, 2 * h - 2], [-w * 0.45, 0, 2 * h + 12], [0, 0, 2 * h + 15], [w * 0.45, 0, 2 * h + 12], [w * 0.5, 0, 2 * h - 2]], Array(5).fill(4))); ext = 52; top = 60; break; }
    case "block-with-bosses": { const w = u(28, 45), d = u(18, 30), h = u(5, 9), k = u(5, 8); f = union(box([0, 0, h], [w, d, h]), ...[-0.5, 0.5].map((a) => tube([[a * w, 0, h], [a * w, 0, 2 * h + u(8, 18)]], [k, k]))); ext = 52; top = 50; break; }
    case "hollow-cup": f = less(body(), turned([[R * 0.62, 5], [R - 4, H * 0.4], [R * 0.92 - 4, H + 10]])); break;
    case "soft-pebble": { const a = u(25, 40), b = u(18, 30), c = u(12, 22), p = u(0, 6); f = (x, y, z) => (len(x / a, y / b, (z - c) / c) - 1 - 0.08 * Math.sin(x / 9 + p) * Math.cos(y / 7)) * Math.min(a, b, c); ext = 48; top = 50; break; }
    case "tee-pipe": { const k = u(9, 14), L = u(35, 50); f = blend(u(1, 3), tube([[-L, 0, k], [L, 0, k]], [k, k]), tube([[0, 0, k], [0, u(30, 45), k]], [k * 0.8, k * 0.8])); const g = f; f = (x, y, z) => Math.max(g(x, y, z), Math.abs(x) - L, y - 45); ext = 65; top = 35; break; }
    default: f = round(R, H);
  }
  const yaw = u(0, 2 * Math.PI), c = Math.cos(yaw), s = Math.sin(yaw), g = f, e = ext * 1.45 + 4;
  return { family, field: (x, y, z) => Math.max(g(c * x + s * y, -s * x + c * y, z), -z), min: [-e, -e, -3], max: [e, e, top + 8] };
}

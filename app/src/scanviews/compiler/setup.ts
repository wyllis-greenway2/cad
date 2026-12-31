// Setting the pictures up (`dec_scan_views`): a picture turned, what is kept of it, and where it stands in the world. Pure.
import type { Shape } from "./cut.ts";
type Which = "front" | "side" | "back" | "other" | "top" | "bottom";

/** What is kept of a turned picture, as shares of its width and height: left, top, right, bottom. */
export type Crop = [number, number, number, number];
export const WHOLE: Crop = [0, 0, 1, 1];
type V3 = [number, number, number];
/** A picture standing in the world: its top left corner, and the ways across and down its whole width and height, in mm. */
export interface Stand { o: V3; u: V3; v: V3 }

/** The box that holds a picture turned by this much. */
export function turnedSize(w: number, h: number, deg: number): [number, number] {
  const a = (deg * Math.PI) / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
  return [Math.round(w * c + h * s), Math.round(w * s + h * c)];
}

/** A depth reading turned as its picture is (clockwise on the screen); what comes from outside takes the nearest edge's value. */
export function turnedDepth(d: { data: Float32Array; w: number; h: number }, deg: number): { data: Float32Array; w: number; h: number } {
  if (!deg) return d;
  const [w, h] = turnedSize(d.w, d.h, deg), a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), data = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = x + 0.5 - w / 2, dy = y + 0.5 - h / 2;
    const fx = Math.min(d.w - 1, Math.max(0, c * dx + s * dy + d.w / 2 - 0.5)), fy = Math.min(d.h - 1, Math.max(0, -s * dx + c * dy + d.h / 2 - 0.5));
    data[y * w + x] = d.data[Math.round(fy) * d.w + Math.round(fx)]!;
  }
  return { data, w, h };
}

/** The part of a shape inside what is kept of its picture (`w` by `h`); null: nothing of it is. */
export function within({ box: [bx, by, bw, bh], mask }: Shape, [left, top, right, bottom]: Crop, w: number, h: number): Shape | null {
  const x0 = Math.max(bx, Math.round(left * w)), y0 = Math.max(by, Math.round(top * h)), x1 = Math.min(bx + bw, Math.round(right * w)), y1 = Math.min(by + bh, Math.round(bottom * h));
  let lx = Infinity, ly = Infinity, hx = -1, hy = -1;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (mask[(y - by) * bw + x - bx]) { lx = Math.min(lx, x); hx = Math.max(hx, x); ly = Math.min(ly, y); hy = Math.max(hy, y); }
  if (hx < 0) return null;
  const nw = hx - lx + 1, nh = hy - ly + 1, out = new Uint8Array(nw * nh);
  for (let y = 0; y < nh; y++) out.set(mask.subarray((ly + y - by) * bw + lx - bx, (ly + y - by) * bw + lx - bx + nw), y * nw);
  return { box: [lx, ly, nw, nh], mask: out };
}

/** Where a view's picture stands: its object at the size the model will have, on the far side of it from where the picture was taken.
 *  `box`: the object's box in the picture (null: the whole picture); `size`: the model's width, depth and height. */
export function standOf(which: Which, w: number, h: number, box: Shape["box"] | null, [W, D, H]: V3, flip: boolean): Stand {
  const [bx, by, bw, bh] = box ?? [0, 0, w, h], upright = which !== "top" && which !== "bottom", s = upright ? H / bh : W / bw;
  const cx = (bx + bw / 2) * s, cy = (by + bh / 2) * s, foot = (by + bh) * s, gap = 0.03 * H, across = w * s, down: V3 = [0, 0, -h * s];
  if (which === "front") return { o: [-cx, D + gap, foot], u: [across, 0, 0], v: down };
  if (which === "back") return { o: [cx, -gap, foot], u: [-across, 0, 0], v: down };
  if (which === "top") return { o: [-cx, D / 2 + cy, 0], u: [across, 0, 0], v: [0, -h * s, 0] };
  if (which === "bottom") return { o: [-cx, D / 2 - cy, 0], u: [across, 0, 0], v: [0, h * s, 0] };
  // the flanks: the side picture is taken from +X when the object's front is at its left
  return (which === "side") !== flip ? { o: [-W / 2 - gap, D / 2 - cx, foot], u: [0, across, 0], v: down } : { o: [W / 2 + gap, D / 2 + cx, foot], u: [0, -across, 0], v: down };
}

/** The place of a picture (shares across and down) in the world. */
export const placeOn = ({ o, u, v }: Stand, a: number, b: number): V3 => [o[0] + a * u[0] + b * v[0], o[1] + a * u[1] + b * v[1], o[2] + a * u[2] + b * v[2]];

/** Where a ray meets a picture's plane, as shares across and down; null: it runs along it. */
export function onStand({ o, u, v }: Stand, ray: { o: readonly [number, number, number]; d: readonly [number, number, number] }): [number, number] | null {
  const n: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], dot = (a: readonly [number, number, number], b: readonly [number, number, number]): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const along = dot(n, ray.d);
  if (Math.abs(along) < 1e-6 * Math.sqrt(dot(n, n))) return null;
  const k = (dot(n, o) - dot(n, ray.o)) / along, p: V3 = [ray.o[0] + k * ray.d[0] - o[0], ray.o[1] + k * ray.d[1] - o[1], ray.o[2] + k * ray.d[2] - o[2]];
  // (across and down are square to each other)
  return [dot(p, u) / dot(u, u), dot(p, v) / dot(v, v)];
}

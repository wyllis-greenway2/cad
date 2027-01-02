// Setting the pictures up (`dec_scan_views`): a picture turned, what is kept of it, and where it stands in the world. Pure.
import type { Shape } from "./cut.ts";
import type { View } from "./solid.ts";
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

/** Level lines matched by the person: for each, how far down the front picture's object it is and how far down the side's (0 the head, 1 the
 *  foot), top line first. */
export type Lines = [number, number][];
export const LEVEL: Lines = [[0.2, 0.2], [0.5, 0.5], [0.8, 0.8]];
// (past the outer lines the outer stretch runs on, but no steeper or flatter than this: two lines set close say little of what is beyond)
const SLOWEST = 0.7, FASTEST = 1.4;

/** Where a height of the front's object (a share down) is in the side's. */
function sideShare(lines: Lines, s: number): number {
  const slope = (i: number): number => (lines[i + 1]![1] - lines[i]![1]) / Math.max(1e-6, lines[i + 1]![0] - lines[i]![0]);
  const last = lines.length - 1, outer = (i: number): number => Math.min(FASTEST, Math.max(SLOWEST, slope(i)));
  if (s <= lines[0]![0]) return lines[0]![1] + outer(0) * (s - lines[0]![0]);
  if (s >= lines[last]![0]) return lines[last]![1] + outer(last - 1) * (s - lines[last]![0]);
  let i = 0;
  while (s > lines[i + 1]![0]) i++;
  return lines[i]![1] + slope(i) * (s - lines[i]![0]);
}

/** The side view stretched so that its lines stand level with the front's: what runs past the front's head or foot is left out. */
export function linedUp(view: View, lines: Lines): View {
  if (lines.every(([s, t]) => Math.abs(s - t) < 1e-4)) return view;
  const { w, h, mask, near, relief } = view;
  // (as many rows as keep a pixel the size it was: across the picture the side's millimetres go by its rows)
  const rows = Math.max(8, Math.round(h * (sideShare(lines, 1) - sideShare(lines, 0))));
  const from = (s: number): number => Math.min(1, Math.max(0, sideShare(lines, s)));
  const source = Array.from({ length: rows }, (_, y) => Math.min(h - 1, Math.floor(from((y + 0.5) / rows) * h)));
  let left = w, right = -1;
  for (const y of source) for (let x = 0; x < w; x++) if (mask[y * w + x]) { left = Math.min(left, x); right = Math.max(right, x); }
  if (right < 0) return view;
  const wide = right - left + 1, out = new Uint8Array(wide * rows), read = near ? new Float32Array(wide * rows) : null;
  source.forEach((y, k) => {
    out.set(mask.subarray(y * w + left, y * w + right + 1), k * wide);
    read?.set(near!.subarray(y * w + left, y * w + right + 1), k * wide);
  });
  let surface = relief;
  if (relief) {
    const { nx, ny, height, inside } = relief, mx = Math.max(2, Math.round((nx * wide) / w)), my = Math.max(2, Math.round((ny * rows) / h));
    const heights = new Float32Array((mx + 1) * (my + 1)), within_ = new Uint8Array((mx + 1) * (my + 1));
    for (let j = 0; j <= my; j++) for (let i = 0; i <= mx; i++) {
      const x = ((left + (i / mx) * wide) / w) * nx, y = from(j / my) * ny;
      const x0 = Math.min(nx - 1, Math.floor(x)), y0 = Math.min(ny - 1, Math.floor(y)), fx = x - x0, fy = y - y0, at = y0 * (nx + 1) + x0, to = j * (mx + 1) + i;
      heights[to] = (height[at]! * (1 - fx) + height[at + 1]! * fx) * (1 - fy) + (height[at + nx + 1]! * (1 - fx) + height[at + nx + 2]! * fx) * fy;
      within_[to] = inside[Math.round(y) * (nx + 1) + Math.round(x)]!;
    }
    surface = { nx: mx, ny: my, height: heights, inside: within_ };
  }
  return { ...view, mask: out, w: wide, h: rows, near: read, relief: surface };
}

// a piece under an object is taken for background caught by the cut when it is no taller than this share of the height and no wider than
// this share of what stands on it, while another view at those heights stays this wide
const STUB_TALL = 0.1, STUB_WIDE = 0.25, STAYS = 0.7;

/** How much of each row of a shape is object, as shares of its box's width. */
const rowsOf = ({ box: [, , w, h], mask }: Shape): number[] => Array.from({ length: h }, (_, y) => { let n = 0; for (let x = 0; x < w; x++) n += mask[y * w + x]!; return n / w; });
const median = (a: number[]): number => [...a].sort((x, y) => x - y)[a.length >> 1]!;

/** A shape without a small piece that sticks out under it and that the other view says is not there: a cut from a busy background (wood,
 *  cloth) can keep a patch of it under the object's foot, which makes this view taller than the others. `w`, `h`: the picture's size.
 *  (Both views are level at their feet, so a real foot or leg shows as narrow in the other one too, and is kept.) */
export function withoutStub(shape: Shape, other: Shape, w: number, h: number): Shape {
  const rows = rowsOf(shape), theirs = rowsOf(other), tall = rows.length, above = Math.max(3, Math.round(0.05 * tall));
  for (let r = Math.ceil((1 - STUB_TALL) * tall); r < tall; r++) {
    const on = median(rows.slice(r - above, r));
    if (Math.max(...rows.slice(r)) >= STUB_WIDE * on) continue;
    const at = Math.floor((r / tall) * theirs.length), there = median(theirs.slice(Math.max(0, at - above), at));
    if (median(theirs.slice(at)) < STAYS * there) return shape;
    return within(shape, [0, 0, 1, (shape.box[1] + r) / h], w, h) ?? shape;
  }
  return shape;
}

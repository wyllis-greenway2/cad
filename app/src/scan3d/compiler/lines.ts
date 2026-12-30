// Editable lines (`dec_scan3d`): the photo's thin dark lines found as separate strokes, which the person pushes into the carving or pulls out of it
// one at a time. A stroke's points are in shares of the panel's width and height, so it lies the same on a grid of any size.
import { carvedLines } from "./detail.ts";
import type { Pixels, Relief } from "./relief.ts";

export interface Line {
  points: [number, number][];
  /** how far it is pulled out (below 0: pushed in), as a share of the panel's depth; and how wide that is, as a share of the longer side */
  push: number; width: number;
  /** taken away by the person */
  gone: boolean;
}

export const USUAL_WIDTH = 0.003;
// the grid the lines are found on, the shortest stroke kept (cells), and the most strokes (the longest are kept)
const LONG = 800, SHORTEST = 14, MOST = 500;

/** The strokes of the panel cut from `picture` by `box`. */
export function findLines(picture: Pixels, [bx, by, bw, bh]: [number, number, number, number]): Line[] {
  const k = Math.min(1, LONG / Math.max(bw, bh)), w = Math.max(2, Math.round(bw * k)), h = Math.max(2, Math.round(bh * k));
  const light = new Float32Array(w * h), count = new Uint16Array(w * h);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    const p = 4 * ((by + y) * picture.w + bx + x), at = Math.min(h - 1, (y * h / bh) | 0) * w + Math.min(w - 1, (x * w / bw) | 0);
    light[at] = light[at]! + 0.2126 * picture.data[p]! + 0.7152 * picture.data[p + 1]! + 0.0722 * picture.data[p + 2]!;
    count[at] = count[at]! + 1;
  }
  const marked = carvedLines(light.map((v, i) => v / (255 * Math.max(1, count[i]!))), w, h);
  const on = thinned(Uint8Array.from(marked, (v) => (v > 0.45 ? 1 : 0)), w, h);
  return traced(on, w, h)
    .filter((path) => path.length >= SHORTEST)
    .sort((a, b) => b.length - a.length)
    .slice(0, MOST)
    .map((path) => ({ points: straightened(path, 0.9).map(([x, y]): [number, number] => [(x + 0.5) / w, (y + 0.5) / h]), push: 0, width: USUAL_WIDTH, gone: false }));
}

// the eight points round one, in order, starting above it
const ROUND = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]] as const;

/** The marked patches worn down to lines one point wide (Zhang and Suen's way); the outermost points are cleared. */
function thinned(on: Uint8Array, w: number, h: number): Uint8Array {
  for (let x = 0; x < w; x++) on[x] = on[(h - 1) * w + x] = 0;
  for (let y = 0; y < h; y++) on[y * w] = on[y * w + w - 1] = 0;
  const off = ROUND.map(([dx, dy]) => dy * w + dx), n = new Array<number>(8);
  let left: number[] = [];
  for (let i = 0; i < on.length; i++) if (on[i]) left.push(i);
  for (let again = true; again;) {
    again = false;
    for (const pass of [0, 1]) {
      const worn: number[] = [];
      for (const i of left) {
        if (!on[i]) continue;
        let many = 0, turns = 0;
        for (let k = 0; k < 8; k++) n[k] = on[i + off[k]!]!;
        for (let k = 0; k < 8; k++) { many += n[k]!; if (!n[k] && n[(k + 1) % 8]) turns++; }
        if (many < 2 || many > 6 || turns !== 1) continue;
        if (pass === 0 ? n[0]! * n[2]! * n[4]! || n[2]! * n[4]! * n[6]! : n[0]! * n[2]! * n[6]! || n[0]! * n[4]! * n[6]!) continue;
        worn.push(i);
      }
      for (const i of worn) on[i] = 0;
      if (worn.length) again = true;
    }
    left = left.filter((i) => on[i]);
  }
  return on;
}

/** The lines walked into strokes: first from their ends, then what is left (rings). Where lines meet, one goes on and the others end. */
function traced(on: Uint8Array, w: number, h: number): [number, number][][] {
  const seen = new Uint8Array(on.length), paths: [number, number][][] = [];
  // (the four beside before the four at the corners, so that no point is stepped over)
  const steps = [-w, 1, w, -1, -w + 1, w + 1, w - 1, -w - 1];
  const near = (i: number): number => steps.reduce((sum, d) => sum + on[i + d]!, 0);
  const walk = (from: number): void => {
    const path: [number, number][] = [];
    for (let at: number | undefined = from; at !== undefined;) {
      seen[at] = 1;
      path.push([at % w, (at / w) | 0]);
      const here: number = at;
      const step = steps.find((d) => on[here + d] && !seen[here + d]);
      at = step === undefined ? undefined : here + step;
    }
    paths.push(path);
  };
  for (let i = w; i < on.length - w; i++) if (on[i] && !seen[i] && near(i) === 1) walk(i);
  for (let i = w; i < on.length - w; i++) if (on[i] && !seen[i]) walk(i);
  return paths;
}

/** The fewest of the path's points that stay within `loose` cells of it (Douglas and Peucker's way). */
function straightened(path: [number, number][], loose: number): [number, number][] {
  const keep = new Uint8Array(path.length);
  keep[0] = keep[path.length - 1] = 1;
  const stack: [number, number][] = [[0, path.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    let far = -1, most = loose;
    for (let i = a + 1; i < b; i++) {
      const d = away(path[i]!, path[a]!, path[b]!);
      if (d > most) { most = d; far = i; }
    }
    if (far >= 0) { keep[far] = 1; stack.push([a, far], [far, b]); }
  }
  return path.filter((_, i) => keep[i]);
}

/** How far a point is from the stretch between two others. */
function away([px, py]: [number, number], [ax, ay]: [number, number], [bx, by]: [number, number]): number {
  const dx = bx - ax, dy = by - ay, long = dx * dx + dy * dy;
  const k = long ? Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / long)) : 0;
  return Math.hypot(px - ax - k * dx, py - ay - k * dy);
}

/** The panel with the strokes' pushes and pulls in it: a round-topped ridge or groove along each, and where strokes meet the strongest of them. */
export function raised(relief: Relief, lines: Line[]): Relief {
  const changed = lines.filter((l) => !l.gone && l.push);
  if (!changed.length) return relief;
  const { nx, ny, inside } = relief, w = nx + 1, more = new Float32Array(relief.height.length);
  for (const { points, push, width } of changed) {
    const r = Math.max(1.2, width * Math.max(nx, ny)), cells = points.map(([u, v]): [number, number] => [u * nx, v * ny]);
    for (let s = 0; s + 1 < cells.length; s++) {
      const a = cells[s]!, b = cells[s + 1]!;
      const x1 = Math.min(nx, Math.ceil(Math.max(a[0], b[0]) + r)), y1 = Math.min(ny, Math.ceil(Math.max(a[1], b[1]) + r));
      for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1]) - r)); y <= y1; y++) for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0]) - r)); x <= x1; x++) {
        const k = away([x, y], a, b) / r;
        if (k >= 1) continue;
        const by_ = push * (1 - k * k) * (1 - k * k), at = y * w + x;
        if (Math.abs(by_) > Math.abs(more[at]!)) more[at] = by_;
      }
    }
  }
  // (never below the panel's lowest)
  return { ...relief, height: relief.height.map((v, i) => (inside[i] ? Math.max(0, v + more[i]!) : v)) };
}

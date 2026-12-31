// A sheet of paper of known size under the part (`dec_scan_part`): find its four corners in the photo and lay it flat, as seen from
// straight above, at a known number of pixels to the millimetre. That takes the camera's slant out and gives the drawing its true size.
// Pure.
import { findLoops, solve, area } from "./phototrace-mask.mjs";
import { fitLine } from "./phototrace-fit.mjs";

type V = [number, number];
type Pixels = { data: Uint8ClampedArray; w: number; h: number };
export type Sheet = "a4" | "letter";
/** Width and height in mm, short side first. */
const SIZES: Record<Sheet, V> = { a4: [210, 297], letter: [215.9, 279.4] };
/** Cut off all round, so the sheet's own edge and its shadow are not taken for the part. */
const MARGIN = 4;
/** The longest side the flat picture is made at. */
const FLAT_SIDE = 1600;

export interface Flat extends Pixels { /** pixels to the millimetre */ scale: number; /** a point of the flat picture to the photo */ toPhoto(p: V): V; /** the sheet's corners in the photo */ corners: V[] }

const dist = (a: V, b: V): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
const turn = (a: V, b: V, c: V): number => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

function hull(points: V[]): V[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const side = (from: V[]): V[] => {
    const out: V[] = [];
    for (const p of from) { while (out.length > 1 && turn(out[out.length - 2]!, out[out.length - 1]!, p) <= 0) out.pop(); out.push(p); }
    out.pop();
    return out;
  };
  return [...side(sorted), ...side([...sorted].reverse())];
}

/** The four of a convex ring's points that hold the most area, in order round it. */
function widest(ring: V[]): V[] | null {
  const n = ring.length;
  let best: V[] | null = null, most = 0;
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    let a = -1, b = -1, left = 0, right = 0;
    for (let k = i + 1; k < j; k++) { const v = Math.abs(turn(ring[i]!, ring[j]!, ring[k]!)); if (v > left) { left = v; a = k; } }
    for (let k = j + 1; k < n + i; k++) { const v = Math.abs(turn(ring[i]!, ring[j]!, ring[k % n]!)); if (v > right) { right = v; b = k % n; } }
    if (a >= 0 && b >= 0 && left + right > most) { most = left + right; best = [ring[i]!, ring[a]!, ring[j]!, ring[b]!]; }
  }
  return best;
}

/** How far `p` is from the side a-b, and how far along it (0 at a, 1 at b). */
function onSide(p: V, a: V, b: V): { off: number; along: number } {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = dx * dx + dy * dy || 1;
  return { off: Math.abs(turn(a, b, p)) / Math.sqrt(len), along: ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len };
}

/** The photo at 1/k the size, each pixel the mean of k by k: a busy table's grain averages out. */
function smaller(photo: Pixels, k: number): Pixels {
  const w = Math.floor(photo.w / k), h = Math.floor(photo.h / k), data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 4; c++) {
    let t = 0;
    for (let v = 0; v < k; v++) for (let u = 0; u < k; u++) t += photo.data[((y * k + v) * photo.w + x * k + u) * 4 + c]!;
    data[(y * w + x) * 4 + c] = t / (k * k);
  }
  return { data, w, h };
}

/** The sheet's corners, clockwise on the picture from the top left one; null when nothing four-sided and large enough stands out. */
export function findSheet(photo: Pixels): V[] | null {
  for (const k of [1, 4, 8]) {
    if (k > 1 && Math.min(photo.w, photo.h) / k < 100) break;
    const found = fourSided(k > 1 ? smaller(photo, k) : photo);
    if (found) return found.map(([x, y]): V => [x * k, y * k]);
  }
  return null;
}

function fourSided(photo: Pixels): V[] | null {
  const { w, h } = photo;
  const outline = findLoops(photo.data, w, h)?.[0] as V[] | undefined;
  if (!outline || Math.abs(area(outline)) < 0.1 * w * h) return null;
  const ring = hull(outline), step = Math.max(1, ring.length / 64);
  const rough = widest(Array.from({ length: Math.floor(ring.length / step) }, (_, i) => ring[Math.floor(i * step)]!));
  if (!rough) return null;
  // each side again, from the edge's own points along it (the ends left out: corners curl and get worn), and the corners where they cross
  const size = Math.sqrt(Math.abs(area(rough))), reach = Math.max(4, 0.02 * size);
  const sides = rough.map((a, i) => {
    const b = rough[(i + 1) % 4]!;
    const mine = outline.filter((p) => { const s = onSide(p, a, b); return s.off < reach && s.along > 0.06 && s.along < 0.94; });
    return mine.length > 8 ? fitLine(mine, 0, mine.length - 1) : null;
  });
  if (sides.some((s) => !s)) return null;
  const corners = sides.map((s, i): V | null => {
    const a = sides[(i + 3) % 4]!, b = s!;
    const d = a!.dir[0] * b.dir[1] - a!.dir[1] * b.dir[0];
    if (Math.abs(d) < 0.3) return null;
    const t = ((b.at[0] - a!.at[0]) * b.dir[1] - (b.at[1] - a!.at[1]) * b.dir[0]) / d;
    return [a!.at[0] + t * a!.dir[0], a!.at[1] + t * a!.dir[1]];
  });
  if (corners.some((c) => !c || c[0] < -2 || c[1] < -2 || c[0] > w + 1 || c[1] > h + 1)) return null;
  let found = corners as V[];
  // nearly all of the edge lies on the four sides, or it is not a sheet (or the part hangs over it)
  const close = Math.max(3, 0.008 * size);
  const on = outline.filter((p) => found.some((a, i) => { const s = onSide(p, a, found[(i + 1) % 4]!); return s.off < close && s.along > -0.02 && s.along < 1.02; })).length;
  if (on < 0.85 * outline.length) return null;
  // paper's corners are sharp (one may be folded or curled): a rounded plate is not a sheet
  const sharp = found.filter((c) => outline.some((p) => dist(p, c) < Math.max(1.6, 0.012 * size))).length;
  if (sharp < 3) return null;
  if (area(found) < 0) found = [...found].reverse(); // (clockwise on the screen, y down)
  let top = 0;
  for (let i = 1; i < 4; i++) if (found[i]![0] + found[i]![1] < found[top]![0] + found[top]![1]) top = i;
  return found.map((_, i) => found[(top + i) % 4]!);
}

/** The sheet laid flat; null when it is not found in the photo. */
export function flatten(photo: Pixels, sheet: Sheet): Flat | null {
  const corners = findSheet(photo);
  if (!corners) return null;
  const [tl, tr, br, bl] = corners as [V, V, V, V];
  const across = (dist(tl, tr) + dist(bl, br)) / 2, down = (dist(tl, bl) + dist(tr, br)) / 2;
  const shape = Math.max(across, down) / Math.min(across, down);
  const [short, long] = SIZES[sheet];
  if (shape > (long / short) * 1.25 || shape < (long / short) / 1.25) return null; // (a slant of 35 degrees changes its proportions by less)
  const wide = across > down ? long : short, high = across > down ? short : long;
  // the map from millimetres on the sheet to the photo, from the four corners
  const rows: number[][] = [], to: number[] = [];
  ([[0, 0], [wide, 0], [wide, high], [0, high]] as V[]).forEach(([u, v], i) => {
    const [x, y] = corners[i]!;
    rows.push([u, v, 1, 0, 0, 0, -u * x, -v * x], [0, 0, 0, u, v, 1, -u * y, -v * y]);
    to.push(x, y);
  });
  const m = solve(rows, to);
  if (!m) return null;
  const onto = (u: number, v: number): V => { const k = m[6]! * u + m[7]! * v + 1; return [(m[0]! * u + m[1]! * v + m[2]!) / k, (m[3]! * u + m[4]! * v + m[5]!) / k]; };
  // as fine as the photo is, and no finer
  const scale = Math.min(FLAT_SIDE / long, Math.max(2, Math.max(across, down) / long));
  const w = Math.round((wide - 2 * MARGIN) * scale), h = Math.round((high - 2 * MARGIN) * scale);
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [px, py] = onto(MARGIN + (x + 0.5) / scale, MARGIN + (y + 0.5) / scale);
    const sx = Math.max(0, Math.min(photo.w - 1.001, px - 0.5)), sy = Math.max(0, Math.min(photo.h - 1.001, py - 0.5));
    const xi = Math.floor(sx), yi = Math.floor(sy), fx = sx - xi, fy = sy - yi, i = (yi * photo.w + xi) * 4, j = i + photo.w * 4;
    for (let c = 0; c < 3; c++) data[(y * w + x) * 4 + c] = (photo.data[i + c]! * (1 - fx) + photo.data[i + 4 + c]! * fx) * (1 - fy) + (photo.data[j + c]! * (1 - fx) + photo.data[j + 4 + c]! * fx) * fy;
    data[(y * w + x) * 4 + 3] = 255;
  }
  return { data, w, h, scale, corners, toPhoto: ([x, y]) => onto(MARGIN + x / scale, MARGIN + y / scale) };
}

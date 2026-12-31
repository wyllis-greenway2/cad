// Views to 3D model (`dec_scan_views`): a turned part (a table leg, a baluster, a vase), whose two pictures show the same outline, each mirror
// alike. It is built as rings along its height straight from the two outlines, so it is round and smooth, its shoulders stay sharp, and it takes
// none of a depth reading's guesses. Pure.
import type { Job, View } from "./solid.ts";

/** One row of a view: the middle and half width of what is object in it, pixels, and in how many stretches. */
function rows({ mask, w, h }: View): { c: number; r: number; runs: number }[] {
  return Array.from({ length: h }, (_, y) => {
    let first = -1, last = -1, runs = 0;
    for (let x = 0; x < w; x++) if (mask[y * w + x]) { if (first < 0) first = x; if (x !== last + 1 || last < 0) runs++; last = x; }
    return { c: (first + last + 1) / 2, r: first < 0 ? 0 : (last + 1 - first) / 2, runs };
  });
}

/** A ring: its height, its middle front to back and side to side, its half widths, and whether it is a square block's; all mm. */
export interface Ring { z: number; x: number; y: number; a: number; b: number; square: boolean }

const median = (list: number[]): number => list.slice().sort((p, q) => p - q)[list.length >> 1] ?? 0;

/** The rings of a turned part, top to foot, one for each row of the front picture; null: it is not one (another outline from the side, more
 *  than one stretch in a row, or not mirror alike). */
export function ringsOf({ front, side, height, flip }: Pick<Job, "front" | "side" | "height" | "flip">): Ring[] | null {
  // (with no depth reading of either, as from a line drawing, the two outlines are all there is to say: rings say it best, alike or not)
  const drawn = !front.near && !side.near;
  const f = rows(front), s = rows(side), sf = height / front.h, ss = height / side.h, depth = side.w * ss, width = front.w * sf;
  const at = f.map((_, i) => s[Math.min(side.h - 1, Math.floor(((i + 0.5) * side.h) / front.h))]!);
  const widest = Math.max(...f.map((row) => row.r)) * sf, cx = median(f.map((row) => row.c * sf)), cy = median(at.map((row) => row.c * ss));
  const slack = Math.max(0.06 * widest, 2.5 * sf);
  const fits = f.filter((row, i) => {
    const other = at[i]!;
    return row.runs === 1 && other.runs === 1 && (drawn || (Math.abs(row.r * sf - other.r * ss) <= slack && Math.abs(row.c * sf - cx) <= slack && Math.abs(other.c * ss - cy) <= slack));
  }).length;
  if (fits < 0.93 * front.h) return null;
  const rings: Ring[] = f.map((row, i) => {
    const other = at[i]!, y = other.c * ss;
    return { z: height - (i + 0.5) * (height / front.h), x: row.c * sf - width / 2, y: flip ? depth - y : y, a: row.r * sf, b: other.r * ss, square: false };
  }).filter((ring) => ring.a > 0 && ring.b > 0);
  // (the last few rows of an outline are often ragged: a corner of a few pixels, a stub of a line)
  const whole = (r: Ring, q: Ring): boolean => r.a > 0.93 * q.a && r.b > 0.93 * q.b && Math.abs(r.x - q.x) < 0.04 * widest + sf;
  for (const end of [0, 1]) {
    const list = end ? rings.reverse() : rings, deep = Math.min(8, list.length >> 3);
    let cut = 0;
    while (cut < deep && !whole(list[cut]!, list[deep]!)) cut++;
    if (cut < deep) list.splice(0, cut);
    if (end) rings.reverse();
  }
  if (rings.length < 8) return null;
  rings[0]!.z = height; rings.at(-1)!.z = 0;
  // (a drawing all in straight uprights is of blocks: square all the way)
  if (drawn && straight(rings, height)) for (const ring of rings) ring.square = true;
  else squared(rings, height, widest);
  return rings;
}

/** Whether the rings are a few straight stretches and nothing else, each at least a twentieth of the height, and not all of one width or
 *  several: no slope and no curve anywhere. */
function straight(rings: Ring[], height: number): boolean {
  let covered = 0, from = 0;
  for (let i = 1; i <= rings.length; i++) {
    const a = rings[from]!, b = rings[i];
    if (b && Math.abs(b.a - a.a) < 0.015 * a.a + 0.3 && Math.abs(b.b - a.b) < 0.015 * a.b + 0.3) continue;
    const long = a.z - rings[i - 1]!.z;
    if (long >= 0.05 * height) covered += long;
    from = i;
  }
  return covered > 0.96 * height;
}

/** The square blocks a leg or a baluster begins and ends with: a straight, wide stretch at an end that stops in a sharp shoulder. A part that
 *  is straight most of its length is a cylinder, and stays round. */
function squared(rings: Ring[], height: number, widest: number): void {
  const n = rings.length, blocks: [number, number][] = [];
  for (const [from, step] of [[0, 1], [n - 1, -1]] as const) {
    // (a little way in: a block's end is often rounded or chamfered)
    const near = from + step * Math.max(2, Math.round(n / 16)), wide = rings[near]!.a;
    if (wide < 0.8 * widest) continue;
    let end = near;
    while (rings[end + step] && Math.abs(rings[end + step]!.a - wide) < 0.025 * wide) end += step;
    const beyond = rings[end + step * Math.max(3, Math.round(n / 60))], long = Math.abs(rings[end]!.z - rings[from]!.z);
    if (!beyond || beyond.a > 0.88 * wide || long < 0.05 * height || long > 0.45 * height) continue;
    blocks.push(step > 0 ? [from, end] : [end, from]);
  }
  for (const [a, b] of blocks) {
    const block = rings.slice(a, b + 1), mid = (k: "a" | "b" | "x" | "y"): number => median(block.map((r) => r[k]));
    const [wa, wb, x, y] = [mid("a"), mid("b"), mid("x"), mid("y")];
    for (const ring of block) Object.assign(ring, { square: true, a: wa, b: wb, x, y });
  }
}

/** The rings no straight stretch between their neighbours says as well (Douglas and Peucker's way), within `slack` mm. */
function fewer(rings: Ring[], slack: number): Ring[] {
  const keep = new Set([0, rings.length - 1]);
  // (a block's last ring and the first beyond it both stay: the shoulder between them is flat)
  rings.forEach((r, i) => { if (rings[i + 1] && rings[i + 1]!.square !== r.square) { keep.add(i); keep.add(i + 1); } });
  const ends = [...keep].sort((p, q) => p - q);
  const stack: [number, number][] = ends.slice(1).map((b, i) => [ends[i]!, b]);
  while (stack.length) {
    const [a, b] = stack.pop()!, p = rings[a]!, q = rings[b]!;
    let worst = slack, found = -1;
    for (let i = a + 1; i < b; i++) {
      const r = rings[i]!, t = (p.z - r.z) / (p.z - q.z || 1);
      const off = Math.max(...(["x", "y", "a", "b"] as const).map((k) => Math.abs(r[k] - (p[k] + t * (q[k] - p[k])))));
      if (off > worst) { worst = off; found = i; }
    }
    if (found >= 0) { keep.add(found); stack.push([a, found], [found, b]); }
  }
  return [...keep].sort((p, q) => p - q).map((i) => rings[i]!);
}

/** The closed surface through the rings. `round` 0 a box's cross-section to 1 an ellipse's; null: round, the blocks at the ends square.
 *  `fine`: every ring kept, for detail to be pressed on. */
export function loft(all: Ring[], round: number | null, fine: boolean): { positions: Float32Array; triangles: Uint32Array } {
  // one pass over the steps of the pixels, leaving the shoulders
  const eased = all.map((r, i) => {
    const p = all[i - 1], q = all[i + 1];
    if (!p || !q || Math.abs(p.a - q.a) > 0.06 * r.a || p.square !== q.square) return r;
    return { ...r, a: (p.a + 2 * r.a + q.a) / 4, b: (p.b + 2 * r.b + q.b) / 4, x: (p.x + 2 * r.x + q.x) / 4, y: (p.y + 2 * r.y + q.y) / 4 };
  });
  const rings = fine ? eased : fewer(eased, Math.max(0.12, (eased[0]!.z - eased.at(-1)!.z) / 1500));
  const M = fine ? 180 : 128, n = rings.length;
  const positions = new Float32Array(3 * (n * M + 2)), triangles: number[] = [];
  rings.forEach((r, i) => {
    const p = round === null ? (r.square ? 24 : 2) : round > 0 ? Math.min(24, 2 / round) : 24;
    // (a shoulder is flat: the block's face and the ring under it at one height)
    const next = rings[i + 1], prev = rings[i - 1];
    const z = next && r.square && !next.square ? next.z : prev && r.square && !prev.square ? prev.z : r.z;
    for (let k = 0; k < M; k++) {
      // (from a corner's direction, so that a square has its corners)
      const t = ((k + 0.5) * 2 * Math.PI) / M, c = Math.cos(t), s = Math.sin(t);
      const long = Math.pow(Math.pow(Math.abs(c), p) + Math.pow(Math.abs(s), p), 1 / p);
      positions.set([r.x + (r.a * c) / long, r.y + (r.b * s) / long, z], 3 * (i * M + k));
    }
  });
  const top = n * M, foot = top + 1, last = rings[n - 1]!;
  positions.set([rings[0]!.x, rings[0]!.y, rings[0]!.z], 3 * top);
  positions.set([last.x, last.y, last.z], 3 * foot);
  for (let k = 0; k < M; k++) {
    const l = (k + 1) % M;
    for (let i = 0; i + 1 < n; i++) triangles.push(i * M + k, (i + 1) * M + k, (i + 1) * M + l, i * M + k, (i + 1) * M + l, i * M + l);
    triangles.push(top, k, l, foot, (n - 1) * M + l, (n - 1) * M + k);
  }
  return { positions, triangles: Uint32Array.from(triangles) };
}

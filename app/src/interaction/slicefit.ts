// How big the pie slices of a part come out (`dec_split_screen`), worked out from the part's own outline seen along the slice axis: each triangle of its picture is cut to a slice's angle, and the slice is as big as
// the smallest square it goes in, turned as it likes. No kernel work: it is asked while a slice is being turned.

type P = readonly [number, number];
/** The part seen along the axis: the corners of its triangles, three in a row, measured from the axis. */
export type Outline = readonly P[];

export function outlineOf(mesh: { vertices: ArrayLike<number>; triangles: ArrayLike<number> } | null | undefined, b: { min: readonly number[]; max: readonly number[] }, axis: number): Outline {
  const u = (axis + 1) % 3, v = (axis + 2) % 3, cu = (b.min[u]! + b.max[u]!) / 2, cv = (b.min[v]! + b.max[v]!) / 2;
  const out: P[] = [];
  if (mesh) {
    const inBox = (i: number): boolean => [0, 1, 2].every((k) => mesh.vertices[3 * i + k]! >= b.min[k]! - 0.01 && mesh.vertices[3 * i + k]! <= b.max[k]! + 0.01); // (not of another body)
    for (let t = 0; t + 2 < mesh.triangles.length; t += 3) {
      const corners = [mesh.triangles[t]!, mesh.triangles[t + 1]!, mesh.triangles[t + 2]!];
      if (corners.every(inBox)) for (const i of corners) out.push([mesh.vertices[3 * i + u]! - cu, mesh.vertices[3 * i + v]! - cv]);
    }
  }
  if (out.length) return out;
  // no picture yet: the box's own outline
  const x = (b.max[u]! - b.min[u]!) / 2, y = (b.max[v]! - b.min[v]!) / 2;
  return [[-x, -y], [x, -y], [x, y], [-x, -y], [x, y], [-x, y]];
}

/** What of a shape lies to the left of the ray from the axis at angle `a` (`sign` 1), or to its right (-1). */
function clip(shape: P[], a: number, sign: number): P[] {
  const side = (p: P): number => sign * (Math.cos(a) * p[1] - Math.sin(a) * p[0]);
  const out: P[] = [];
  for (let i = 0; i < shape.length; i++) {
    const p = shape[i]!, q = shape[(i + 1) % shape.length]!, sp = side(p), sq = side(q);
    if (sp >= -1e-9) out.push(p);
    if ((sp > 1e-9 && sq < -1e-9) || (sp < -1e-9 && sq > 1e-9)) out.push([p[0] + ((q[0] - p[0]) * sp) / (sp - sq), p[1] + ((q[1] - p[1]) * sp) / (sp - sq)]);
  }
  return out;
}

function hull(points: P[]): P[] {
  const s = [...points].sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  if (s.length < 3) return s;
  const turn = (o: P, a: P, b: P): number => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: P[]): P[] => { const h: P[] = []; for (const p of list) { while (h.length > 1 && turn(h[h.length - 2]!, h[h.length - 1]!, p) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
  return [...half(s), ...half([...s].reverse())];
}

/** The side of the smallest square the shape goes in; stops looking once it is within `enough`. */
export function squareSide(points: readonly P[], enough: number): number {
  const h = hull([...points]);
  if (!h.length) return 0;
  const side = (d: number): number => {
    const c = Math.cos((d * Math.PI) / 180), s = Math.sin((d * Math.PI) / 180);
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const [x, y] of h) { const a = c * x + s * y, b = c * y - s * x; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
    return Math.max(a1 - a0, b1 - b0);
  };
  let best = Infinity, at = 0;
  for (let d = 0; d < 90 && best > enough; d++) { const v = side(d); if (v < best) { best = v; at = d; } }
  // a degree is a few millimetres on a long slice: looked at more finely about the best one
  for (let k = -19; k <= 19 && best > enough; k++) best = Math.min(best, side(at + k / 20));
  return best;
}

const known = new WeakMap<Outline, Map<string, boolean>>();

/** Whether every one of `n` slices, the first face `turn` degrees round, with a core of radius `core` left in the middle, goes in a square of side `max`. */
export function slicesFit(outline: Outline, n: number, turn: number, core: number, max: number): boolean {
  const key = `${n}:${turn}:${core}:${max}`;
  let mine = known.get(outline);
  if (!mine) known.set(outline, (mine = new Map()));
  let fit = mine.get(key);
  if (fit !== undefined) return fit;
  const theta = (2 * Math.PI) / n, start = (turn * Math.PI) / 180;
  fit = true;
  for (let i = 0; i < n && fit; i++) {
    const a0 = start + i * theta, points: P[] = [];
    let beyond = false;
    for (let t = 0; t < outline.length; t += 3) {
      let part = clip([outline[t]!, outline[t + 1]!, outline[t + 2]!], a0, 1);
      if (n > 2) part = clip(part, a0 + theta, -1);
      for (const p of part) if (core <= 0 || Math.hypot(p[0], p[1]) >= core - 1e-6) { points.push(p); beyond = true; }
    }
    if (core > 0 && beyond) for (let k = 0; k <= 8; k++) points.push([core * Math.cos(a0 + (theta * k) / 8), core * Math.sin(a0 + (theta * k) / 8)]); // (the round inner side)
    fit = squareSide(points, max + 0.01) <= max + 0.01;
  }
  if (mine.size > 2000) mine.clear();
  mine.set(key, fit);
  return fit;
}

/** A turn at which `n` slices all fit, the one with no turn first; null where none does. */
export function fittingTurn(outline: Outline, n: number, core: number, max: number): number | null {
  for (let k = 0; k < 12; k++) { const turn = Math.round((k * 3000) / n) / 100; if (slicesFit(outline, n, turn, core, max)) return turn; }
  return null;
}

/** The fewest slices, `from` or more, that all fit, and a turn for them; null where no number does (the part reaches too far from the axis for the core left). */
export function planSlices(outline: Outline, from: number, core: number, max: number): { n: number; turn: number } | null {
  for (let n = from; n <= 48; n++) { const turn = fittingTurn(outline, n, core, max); if (turn !== null) return { n, turn }; }
  return null;
}

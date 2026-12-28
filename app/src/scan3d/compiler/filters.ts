// Filters on the panel's heights, to set the carving by eye (`dec_scan3d`). Pure: heights on a grid in, heights out.
// The heights run about 0 to 1; only the panel's points (`inside`) are read and changed. Radii go with the grid, so a finer grid looks the same.

/** How far each is applied, 0 (not at all) to 1. */
export interface Filters { edges: number; ground: number; crisp: number; even: number }
export const NO_FILTERS: Filters = { edges: 0, ground: 0, crisp: 0, even: 0 };

interface Grid { w: number; h: number; inside: Uint8Array }

/** The lowest (`pick` = Math.min) or highest of the panel's points in a square of side 2r+1 round each point. */
function extreme(a: Float32Array, { w, h, inside }: Grid, r: number, pick: (a: number, b: number) => number): Float32Array {
  const none = pick(1, -1) < 0 ? Infinity : -Infinity;
  const pass = (from: Float32Array, count: number, length: number, step: number, next: number): Float32Array => {
    const to = new Float32Array(from.length);
    for (let line = 0; line < count; line++) for (let k = 0; k < length; k++) {
      let best = none;
      for (let j = Math.max(0, k - r); j <= Math.min(length - 1, k + r); j++) best = pick(best, from[line * next + j * step]!);
      to[line * next + k * step] = best;
    }
    return to;
  };
  return pass(pass(a.map((v, i) => (inside[i] ? v : none)), h, w, 1, w), w, h, w, 1).map((v, i) => (inside[i] ? v : 0));
}

/** The mean of the panel's points in a square of side 2r+1 round each point. */
function mean(a: Float32Array, { w, h, inside }: Grid, r: number): Float32Array {
  const pass = (from: Float32Array, count: number, length: number, step: number, next: number): Float32Array => {
    const to = new Float32Array(from.length);
    for (let line = 0; line < count; line++) {
      const at = (k: number): number => from[line * next + Math.min(length - 1, Math.max(0, k)) * step]!;
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += at(k);
      for (let k = 0; k < length; k++) { to[line * next + k * step] = sum; sum += at(k + r + 1) - at(k - r); }
    }
    return to;
  };
  const summed = (b: Float32Array): Float32Array => pass(pass(b, h, w, 1, w), w, h, w, 1);
  const sum = summed(a.map((v, i) => (inside[i] ? v : 0))), count = summed(Float32Array.from(inside));
  return sum.map((v, i) => (inside[i] ? v / Math.max(1, count[i]!) : 0));
}

/** max(x, 0), rounded over `soft`. */
const knee = (x: number, soft: number): number => (x > soft ? x - soft / 2 : x < 0 ? 0 : (x * x) / (2 * soft));

/** A mean over near points of nearly the same height, twice: ripples go, steps stay. */
function smoothKeepingEdges(a: Float32Array, { w, h, inside }: Grid, side: number): Float32Array {
  const r = Math.max(1, Math.round(side / 180)), size = 2 * r + 1;
  const near = Float32Array.from({ length: size * size }, (_, k) => Math.exp(-(((k % size) - r) ** 2 + (((k / size) | 0) - r) ** 2) / (r * r)));
  let from = a;
  for (let again = 0; again < 2; again++) {
    const to = from.slice();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, at = from[i]!;
      if (!inside[i]) continue;
      let sum = 0, weight = 0;
      for (let dy = Math.max(-r, -y); dy <= Math.min(r, h - 1 - y); dy++) for (let dx = Math.max(-r, -x); dx <= Math.min(r, w - 1 - x); dx++) {
        const j = i + dy * w + dx;
        if (!inside[j]) continue;
        const apart = (from[j]! - at) / 0.07;
        if (apart > 3 || apart < -3) continue;
        const k = near[(dy + r) * size + dx + r]! * Math.exp(-apart * apart);
        sum += k * from[j]!; weight += k;
      }
      to[i] = sum / weight;
    }
    from = to;
  }
  return from;
}

/** The floor round each point (the lowest near by, smoothed) is levelled, and what is nearly on it is laid flat. */
function flatBackground(a: Float32Array, grid: Grid, side: number): Float32Array {
  const r = Math.max(2, Math.round(side / 22));
  const floor = mean(mean(extreme(extreme(a, grid, r, Math.min), grid, r, Math.max), grid, r), grid, r);
  return a.map((v, i) => (grid.inside[i] ? knee(v - Math.min(floor[i]!, v) - 0.07, 0.06) * 1.1 : v));
}

/** Between the low and the high round each point, heights are pushed towards one or the other: a slope becomes a wall. */
function crispCuts(a: Float32Array, grid: Grid, side: number): Float32Array {
  const r = Math.max(1, Math.round(side / 130));
  const low = mean(extreme(a, grid, r, Math.min), grid, r), high = mean(extreme(a, grid, r, Math.max), grid, r);
  const change = a.map((v, i) => {
    const step = high[i]! - low[i]!, on = Math.min(1, Math.max(0, (step - 0.08) / 0.12)); // (only where there is a step to sharpen)
    let s = Math.min(1, Math.max(0, (v - low[i]!) / Math.max(1e-4, step)));
    s = s * s * (3 - 2 * s); s = s * s * (3 - 2 * s);
    return grid.inside[i] ? on * (low[i]! + s * step - v) : 0;
  });
  const soft = mean(change, grid, 1); // (the change alone is softened, against stair steps)
  return a.map((v, i) => v + soft[i]!);
}

/** The depth scale evened so the high points near by meet one top and the low points one floor. A smooth surface lies over the highs and one
 *  under the lows (the mean of a max is never under its point), and each point keeps its place between them: nothing is flattened. No area is
 *  stretched more than three times, or a plain board's grain would become carving. */
function evenDepth(a: Float32Array, grid: Grid, side: number): Float32Array {
  const r = Math.max(2, Math.round(side / 24));
  const low = mean(extreme(a, grid, r, Math.min), grid, r), high = mean(extreme(a, grid, r, Math.max), grid, r);
  let bottom = Infinity, top = -Infinity;
  for (let i = 0; i < a.length; i++) if (grid.inside[i]) { bottom = Math.min(bottom, a[i]!); top = Math.max(top, a[i]!); }
  const whole = Math.max(1e-4, top - bottom);
  return a.map((v, i) => {
    if (!grid.inside[i]) return v;
    const gain = Math.min(whole / Math.max(1e-4, high[i]! - low[i]!), 3);
    const floor = bottom + Math.min(1, Math.max(0, ((low[i]! + high[i]!) / 2 - bottom) / whole)) * Math.max(0, whole - (high[i]! - low[i]!) * gain);
    return floor + (v - low[i]!) * gain;
  });
}

export function filtered(heights: Float32Array, inside: Uint8Array, w: number, h: number, filters: Filters): Float32Array {
  const grid: Grid = { w, h, inside }, side = Math.max(w, h) - 1;
  let out = heights;
  const apply = (amount: number, filter: (a: Float32Array, grid: Grid, side: number) => Float32Array): void => {
    if (!(amount > 0)) return;
    const from = out, to = filter(from, grid, side);
    out = from.map((v, i) => v + amount * (to[i]! - v));
  };
  apply(filters.edges, smoothKeepingEdges);
  apply(filters.ground, flatBackground);
  apply(filters.crisp, crispCuts);
  apply(filters.even, evenDepth);
  return out;
}

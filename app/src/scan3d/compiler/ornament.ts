// The carving on the blocks of a border, taken from the photo (`dec_scan_rebuild`): the depth model sees flat blocks where the photo shows
// cut petals. The ideal unit is made from a few copies only, those most like each other, each first settled onto the others (moved, sized,
// turned and then bent patch by patch): many copies mixed make a design more tangled than the carved one. Every block then keeps its own
// carving and is only drawn toward the ideal. Bright is taken as raised and dark as cut. Pure: numbers in, numbers out.

/** A side of a band: its length in the panel's points, and the photo's grey at `u` points along and `v` points in from its outer edge. */
export interface OrnamentSide { length: number; grey(u: number, v: number): number }
/** One copy found: where its middle is on its side, and how the ideal lies on it. All in the fine points (`scale` of them to a panel's). */
export interface Placed { side: number; x: number; y: number; dx: number; dy: number; grow: number; turn: number; score: number }
export interface Ornament {
  /** each side's photo, its light evened out, `w` by `h` fine points, `margin` of them outside the band on each side */ sides: { w: number; h: number; fine: Float32Array }[];
  margin: number; scale: number; size: number;
  /** the ideal unit as it may be, the likeliest first, each `size` by `size`; the person chooses */ choices: Float32Array[];
  placed: Placed[];
}

const K = 3;
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

function blur(v: Float32Array, w: number, h: number, r: number): Float32Array {
  const sum = new Float64Array((w + 1) * (h + 1)), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += v[y * w + x]!; sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1]! + row; } }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1), y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    out[y * w + x] = (sum[y1 * (w + 1) + x1]! - sum[y0 * (w + 1) + x1]! - sum[y1 * (w + 1) + x0]! + sum[y0 * (w + 1) + x0]!) / ((x1 - x0) * (y1 - y0));
  }
  return out;
}

/** What stands out from the few points round it, at one strength everywhere: the cuts and ridges, without the light they stand in. */
export function evened(grey: Float32Array, w: number, h: number, r: number): Float32Array {
  const broad = blur(grey, w, h, r), part = grey.map((v, i) => v - broad[i]!), power = blur(part.map((v) => v * v), w, h, Math.round(r * 1.5));
  return blur(part.map((v, i) => v / (Math.sqrt(power[i]!) + 6)), w, h, 1);
}

export const sample = (a: Float32Array, w: number, h: number, x: number, y: number): number => {
  const cx = clamp(x, 0, w - 1.001), cy = clamp(y, 0, h - 1.001), x0 = cx | 0, y0 = cy | 0, fx = cx - x0, fy = cy - y0, i = y0 * w + x0;
  return (a[i]! * (1 - fx) + a[i + 1]! * fx) * (1 - fy) + (a[i + w]! * (1 - fx) + a[i + w + 1]! * fx) * fy;
};

/** How alike two squares are, -1 to 1, over their middle, every other point. */
function alike(n: number, a: Float32Array, b: Float32Array): number {
  const m = n >> 4;
  let sa = 0, sb = 0, ab = 0, aa = 0, bb = 0, count = 0;
  for (let y = m; y < n - m; y += 2) for (let x = m; x < n - m; x += 2) { const p = a[y * n + x]!, q = b[y * n + x]!; sa += p; sb += q; ab += p * q; aa += p * p; bb += q * q; count++; }
  return (ab - (sa * sb) / count) / (Math.sqrt((aa - (sa * sa) / count) * (bb - (sb * sb) / count)) || 1);
}

interface Pose { dx: number; dy: number; grow: number; turn: number }
/** The square moved, sized and turned: what is at a point of the result is at `posed(point)` of the square. */
function posed(n: number, a: Float32Array, { dx, dy, grow, turn }: Pose): Float32Array {
  const out = new Float32Array(n * n), c = (n - 1) / 2, co = Math.cos(turn) / grow, si = Math.sin(turn) / grow;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) out[y * n + x] = sample(a, n, n, c + (x - c) * co - (y - c) * si + dx, c + (x - c) * si + (y - c) * co + dy);
  return out;
}

/** The move, size and turn that lay a square best on the target: tried widely, then in ever smaller steps. */
function settled(n: number, a: Float32Array, target: Float32Array): Pose & { score: number } {
  let best = { dx: 0, dy: 0, grow: 1, turn: 0, score: -2 };
  const tried = (p: Pose): boolean => { const score = alike(n, posed(n, a, p), target); if (score <= best.score + 1e-4) return false; best = { ...p, score }; return true; };
  for (let dy = -12; dy <= 12; dy += 4) for (let dx = -12; dx <= 12; dx += 4) tried({ dx, dy, grow: 1, turn: 0 });
  for (const [move, more] of [[2, 0.04], [1, 0.02], [0.5, 0.01]] as const) {
    for (let again = true, rounds = 0; again && rounds < 12; rounds++) {
      again = false;
      for (const [key, d] of [["dx", move], ["dy", move], ["grow", more], ["turn", more]] as const) for (const sign of [1, -1]) {
        const next = { dx: best.dx, dy: best.dy, grow: best.grow, turn: best.turn };
        next[key] += sign * d;
        if (tried(next)) again = true;
      }
    }
  }
  return best;
}

/** The square bent patch by patch onto the target. */
function bent(n: number, a: Float32Array, target: Float32Array): Float32Array {
  const block = Math.max(12, Math.round(n / 6)), g = Math.floor(n / block) + 1, reach = 5, fx = new Float32Array(g * g), fy = new Float32Array(g * g);
  for (let j = 0; j < g; j++) for (let i = 0; i < g; i++) {
    const cx = (i * (n - 1)) / (g - 1), cy = (j * (n - 1)) / (g - 1);
    let best = { score: -9, dx: 0, dy: 0 };
    for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
      let ab = 0, aa = 0, bb = 0;
      for (let y = Math.max(0, Math.round(cy - block)); y < Math.min(n, cy + block); y += 2) for (let x = Math.max(0, Math.round(cx - block)); x < Math.min(n, cx + block); x += 2) {
        const p = a[clamp(y + dy, 0, n - 1) * n + clamp(x + dx, 0, n - 1)]!, q = target[y * n + x]!;
        ab += p * q; aa += p * p; bb += q * q;
      }
      const score = ab / (Math.sqrt(aa * bb) || 1) - 0.008 * Math.hypot(dx, dy);
      if (score > best.score) best = { score, dx, dy };
    }
    fx[j * g + i] = best.dx; fy[j * g + i] = best.dy;
  }
  const smooth = (f: Float32Array): Float32Array => f.map((_, k) => {
    const i = k % g, j = (k / g) | 0, near: number[] = [];
    for (let y = Math.max(0, j - 1); y <= Math.min(g - 1, j + 1); y++) for (let x = Math.max(0, i - 1); x <= Math.min(g - 1, i + 1); x++) near.push(f[y * g + x]!);
    return near.sort((p, q) => p - q)[near.length >> 1]!;
  });
  const sx = smooth(fx), sy = smooth(fy), out = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) out[y * n + x] = sample(a, n, n, x + sample(sx, g, g, (x * (g - 1)) / (n - 1), (y * (g - 1)) / (n - 1)), y + sample(sy, g, g, (x * (g - 1)) / (n - 1), (y * (g - 1)) / (n - 1)));
  return out;
}

/** A few copies laid on one another: the mean of each point, the highest and lowest left out. */
function ideal(n: number, seed: Float32Array, others: Float32Array[]): Float32Array {
  let target = seed;
  const strength = (a: Float32Array): number => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length);
  for (let pass = 0; pass < 2; pass++) {
    const stack = [seed, ...others.map((o) => bent(n, o, target))], drop = stack.length >> 2, here = new Float64Array(stack.length);
    const next = new Float32Array(n * n);
    for (let i = 0; i < next.length; i++) {
      for (let k = 0; k < stack.length; k++) here[k] = stack[k]![i]!;
      here.sort();
      let sum = 0;
      for (let k = drop; k < stack.length - drop; k++) sum += here[k]!;
      next[i] = sum / (stack.length - 2 * drop);
    }
    // (as strong as a single copy: a mean is fainter than what it is made of)
    const k = strength(seed) / (strength(next) || 1);
    target = next.map((v) => v * k);
  }
  return target;
}

/** The carving of a border whose units are about `period` points long and `deep` points across. Null when a unit is not its own mirror image. */
export function ornamentOf(sides: OrnamentSide[], period: number, deep: number): Ornament | null {
  const step = period * K, half = Math.round(0.41 * step), n = 2 * half, margin = 4 * K, reach = 5 * K;
  const images: Ornament["sides"] = [], copies: { side: number; x: number; y: number; sym: number; square: Float32Array }[] = [];
  sides.forEach((side, s) => {
    const w = Math.round(side.length * K), h = Math.round(deep * K) + 2 * margin;
    const grey = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) grey[y * w + x] = side.grey(x / K, (y - margin) / K);
    const fine = evened(grey, w, h, 8 * K);
    images[s] = { w, h, fine };
    if (w < 2 * step || h < n) return;
    // where the cuts between the units fall: the columns that are darkest, one step apart
    const column = new Float32Array(w);
    for (let x = 0; x < w; x++) for (let y = h >> 2; y < h - (h >> 2); y++) column[x] = column[x]! + grey[y * w + x]!;
    let start = { sum: Infinity, at: 0 };
    for (let o = 0; o < step; o++) {
      let sum = 0, count = 0;
      for (let x = o; x < w; x += step) { sum += column[Math.min(w - 1, Math.round(x))]!; count++; }
      if (sum / count < start.sum) start = { sum: sum / count, at: o };
    }
    const square = (cx: number, cy: number): Float32Array => {
      const out = new Float32Array(n * n);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) out[j * n + i] = fine[(cy - half + j) * w + cx - half + i]!;
      return out;
    };
    for (let k = -1; ; k++) {
      const middle = Math.round(start.at + (k + 0.5) * step);
      if (middle + half >= w) break;
      if (middle - half < 0) continue;
      // the unit's own middle: where it is most its own mirror image both ways
      let best = { sym: -9, x: middle, y: h >> 1 };
      for (let y = (h >> 1) - reach - K; y <= (h >> 1) + reach + K; y += 2) for (let x = middle - reach; x <= middle + reach; x += 2) {
        if (x - half < 0 || x + half > w || y - half < 0 || y + half > h) continue;
        let sym = 0;
        for (const [fx, fy] of [[true, false], [false, true]] as const) {
          let ab = 0, aa = 0, bb = 0;
          for (let j = 0; j < n; j += 3) for (let i = 0; i < n; i += 3) {
            const p = fine[(y - half + j) * w + x - half + i]!, q = fine[(y - half + (fy ? n - 1 - j : j)) * w + x - half + (fx ? n - 1 - i : i)]!;
            ab += p * q; aa += p * p; bb += q * q;
          }
          sym += ab / (Math.sqrt(aa * bb) || 1);
        }
        if (sym > best.sym) best = { sym, x, y };
      }
      if (best.sym > -8) copies.push({ side: s, x: best.x, y: best.y, sym: best.sym / 2, square: square(best.x, best.y) });
    }
  });
  if (copies.length < 4) return null;
  const top = copies.map((c) => c.sym).sort((a, b) => b - a).slice(0, 6);
  if (top.reduce((a, v) => a + v, 0) / top.length < 0.25) return null;
  // the copies the others are most like are where an ideal is grown from
  const worth = copies.map((a) => copies.map((b) => alike(n, a.square, b.square)).sort((p, q) => q - p).slice(0, 9).reduce((s, v) => s + v, 0));
  const order = copies.map((_, i) => i).sort((a, b) => worth[b]! - worth[a]!);
  const choices: Float32Array[] = [];
  for (const seed of order.slice(0, 3)) {
    const t = copies[seed]!.square;
    const near = copies.map((c, i) => ({ i, pose: i === seed ? null : settled(n, c.square, t) })).filter((c) => c.pose).sort((a, b) => b.pose!.score - a.pose!.score);
    const laid = near.slice(0, 7).map((c) => posed(n, copies[c.i]!.square, c.pose!));
    choices.push(ideal(n, t, laid.slice(0, 3)));
    if (seed === order[0]) choices.push(ideal(n, t, laid));
  }
  // how the first ideal lies on every copy: the move, size and turn that lay the copy on it, to be undone when it is drawn
  const placed = copies.map((c): Placed => { const p = settled(n, c.square, choices[0]!); return { side: c.side, x: c.x, y: c.y, dx: p.dx, dy: p.dy, grow: p.grow, turn: p.turn, score: p.score }; });
  return { sides: images, margin, scale: K, size: n, choices, placed };
}

/** The ideal where it falls at a fine point of a copy: the settling undone. Null outside it. */
export function idealAt({ size: n }: Ornament, choice: Float32Array, p: Placed, x: number, y: number): number | null {
  const c = (n - 1) / 2, qx = x - (p.x - n / 2) - c - p.dx, qy = y - (p.y - n / 2) - c - p.dy, co = Math.cos(p.turn) * p.grow, si = Math.sin(p.turn) * p.grow;
  const ix = c + qx * co + qy * si, iy = c - qx * si + qy * co;
  return ix < 0 || iy < 0 || ix > n - 1 || iy > n - 1 ? null : sample(choice, n, n, ix, iy);
}

// What repeats along a strip of a panel, at any size, and the one shape all its copies make together (`dec_scan_rebuild`). Hand carving is
// never twice the same: every copy is placed, then bent patch by patch onto the others, so that the same cut falls on the same cut before
// they are combined, and the combined shape is given back the depth of cut a single copy has. Pure: numbers in, numbers out.

/** A strip, the repeat running along its width: depth, how sharp the photo's edges are, and the photo's small marks. */
export interface Strip { w: number; h: number; z: Float32Array; e: Float32Array; m: Float32Array }
export interface Repeat {
  /** each strip rebuilt from the one shape */ out: Float32Array[];
  /** how many times it repeats along each strip */ counts: number[];
  /** how alike the copies are to the shape made of them, -1 to 1 */ score: number;
  /** how many copies are alike enough to make it */ copies: number;
  /** the shape, `p` wide and `h` deep, beginning at a cut; its height is measured from `level` */ motif: Float32Array; p: number; h: number; level: number;
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const median = (a: ArrayLike<number>): number => { const s = Float64Array.from(a).sort(); return s.length ? (s[(s.length - 1) >> 1]! + s[s.length >> 1]!) / 2 : 0; };
/** A copy this alike to the shape has a say in it, and is rebuilt from it. */
const ALIKE = 0.35;

/** The mean of each point's square of `r` each way. */
function blur(v: Float32Array, w: number, h: number, r: number): Float32Array {
  const sum = new Float64Array((w + 1) * (h + 1)), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += v[y * w + x]!; sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1]! + row; } }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1), y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    out[y * w + x] = (sum[y1 * (w + 1) + x1]! - sum[y0 * (w + 1) + x1]! - sum[y1 * (w + 1) + x0]! + sum[y0 * (w + 1) + x0]!) / ((x1 - x0) * (y1 - y0));
  }
  return out;
}

/** What is compared: the depth's finer shape and the photo's edges, each with what a row has all along taken off, at an even strength. */
function telling(s: Strip, size: number): Float32Array {
  const broad = blur(s.z, s.w, s.h, Math.max(4, Math.round(size / 8)));
  const even = (v: Float32Array): Float32Array => {
    const out = v.slice();
    for (let y = 0; y < s.h; y++) { let mean = 0; for (let x = 0; x < s.w; x++) mean += out[y * s.w + x]!; mean /= s.w; for (let x = 0; x < s.w; x++) out[y * s.w + x] = out[y * s.w + x]! - mean; }
    let sum = 0;
    for (const q of out) sum += q * q;
    const k = 1 / (Math.sqrt(sum / out.length) || 1);
    return out.map((q) => q * k);
  };
  const a = even(s.z.map((v, i) => v - broad[i]!)), b = even(s.e);
  return a.map((v, i) => v + b[i]!);
}

/** How far along a strip it looks most like itself moved, between `from` and `to`: the shortest such way, so one copy and not two. */
export function periodOf(s: Strip, from: number, to: number): { period: number; score: number } | null {
  from = Math.max(8, Math.round(from)); to = Math.min(Math.round(to), s.w - 8);
  if (to <= from + 2) return null;
  const f = telling(s, to), scores: number[] = [];
  for (let d = from - 1; d <= to + 1; d++) {
    let ab = 0, aa = 0, bb = 0;
    for (let y = 0; y < s.h; y += 2) for (let x = 0; x + d < s.w; x += 2) { const p = f[y * s.w + x]!, q = f[y * s.w + x + d]!; ab += p * q; aa += p * p; bb += q * q; }
    scores.push(ab / (Math.sqrt(aa * bb) || 1));
  }
  const peaks = scores.map((v, i) => ({ v, d: from - 1 + i })).filter((p, i) => i > 0 && i < scores.length - 1 && p.v >= scores[i - 1]! && p.v > scores[i + 1]!);
  const best = Math.max(0, ...peaks.map((p) => p.v));
  if (best < 0.12) return null;
  const first = peaks.find((p) => p.v >= 0.7 * best)!;
  return { period: first.d, score: first.v };
}

interface Copy { strip: number; k: number; x: number; y: number; score: number; level: number; z: Float32Array; m: Float32Array; seen: Uint8Array }

/** Where, near (x, y), the strip looks most like the template (`tw` by `h`, sampled every `step` points). */
function placed(f: Float32Array, s: Strip, t: Float32Array, tw: number, x: number, y: number, rx: number, ry: number, step: number): { x: number; y: number; score: number } {
  let best = { x, y, score: -2 };
  for (let dy = -ry; dy <= ry; dy += step) for (let dx = -rx; dx <= rx; dx += step) {
    let ab = 0, aa = 0, bb = 0, n = 0;
    for (let v = 0; v < s.h; v += step) {
      const yy = v + y + dy;
      if (yy < 0 || yy >= s.h) continue;
      for (let u = 0; u < tw; u += step) {
        const xx = u + x + dx;
        if (xx < 0 || xx >= s.w) continue;
        const p = f[yy * s.w + xx]!, q = t[v * tw + u]!;
        ab += p * q; aa += p * p; bb += q * q; n++;
      }
    }
    // (a place that shows only a small part of the shape says little)
    if (n * step * step < 0.35 * tw * s.h) continue;
    const score = ab / (Math.sqrt(aa * bb) || 1);
    if (score > best.score) best = { x: x + dx, y: y + dy, score };
  }
  return best;
}

/** How far each patch of a copy sits from the template's, on a coarse net, smoothed. */
function bent(f: Float32Array, s: Strip, t: Float32Array, tw: number, at: { x: number; y: number }): (u: number, v: number) => [number, number] {
  const block = Math.max(10, Math.round(tw / 6), Math.round(s.h / 10)), nx = Math.max(2, Math.ceil(tw / block) + 1), ny = Math.max(2, Math.ceil(s.h / block) + 1);
  const reach = clamp(Math.round(block / 3), 3, 9), stride = Math.max(2, Math.round(block / 12)), gx = new Float32Array(nx * ny), gy = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const cu = (i / (nx - 1)) * (tw - 1), cv = (j / (ny - 1)) * (s.h - 1);
    let best = { score: -2, dx: 0, dy: 0 };
    for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
      let ab = 0, aa = 0, bb = 0;
      for (let v = Math.round(cv - block); v <= cv + block; v += stride) for (let u = Math.round(cu - block); u <= cu + block; u += stride) {
        const xx = u + at.x + dx, yy = v + at.y + dy;
        if (u < 0 || u >= tw || v < 0 || v >= s.h || xx < 0 || xx >= s.w || yy < 0 || yy >= s.h) continue;
        const p = f[yy * s.w + xx]!, q = t[v * tw + u]!;
        ab += p * q; aa += p * p; bb += q * q;
      }
      // (a move is taken only when it is clearly better than staying)
      const score = ab / (Math.sqrt(aa * bb) || 1) - 0.004 * Math.hypot(dx, dy);
      if (score > best.score) best = { score, dx, dy };
    }
    gx[j * nx + i] = best.dx; gy[j * nx + i] = best.dy;
  }
  const smooth = (g: Float32Array): Float32Array => g.map((_, n) => {
    const i = n % nx, j = (n / nx) | 0, near: number[] = [];
    for (let b = Math.max(0, j - 1); b <= Math.min(ny - 1, j + 1); b++) for (let a = Math.max(0, i - 1); a <= Math.min(nx - 1, i + 1); a++) near.push(g[b * nx + a]!);
    return median(near);
  });
  const sx = smooth(gx), sy = smooth(gy);
  return (u, v) => {
    const a = clamp((u / (tw - 1)) * (nx - 1), 0, nx - 1.001), b = clamp((v / (s.h - 1)) * (ny - 1), 0, ny - 1.001), i = a | 0, j = b | 0, fa = a - i, fb = b - j, k = j * nx + i;
    const mix = (g: Float32Array): number => (g[k]! * (1 - fa) + g[k + 1]! * fa) * (1 - fb) + (g[k + nx]! * (1 - fa) + g[k + nx + 1]! * fa) * fb;
    return [mix(sx), mix(sy)];
  };
}

/** Bilinear, the edge carried on. */
const sample = (v: Float32Array, w: number, h: number, x: number, y: number): number => {
  const cx = clamp(x, 0, w - 1.001), cy = clamp(y, 0, h - 1.001), x0 = cx | 0, y0 = cy | 0, fx = cx - x0, fy = cy - y0, i = y0 * w + x0;
  return (v[i]! * (1 - fx) + v[i + 1]! * fx) * (1 - fy) + (v[i + w]! * (1 - fx) + v[i + w + 1]! * fx) * fy;
};
/** The same, going round sideways: the shape's end runs into its beginning. */
const around = (v: Float32Array, w: number, h: number, x: number, y: number): number => {
  const cx = ((x % w) + w) % w, cy = clamp(y, 0, h - 1.001), x0 = cx | 0, x1 = (x0 + 1) % w, y0 = cy | 0, fx = cx - x0, fy = cy - y0;
  return (v[y0 * w + x0]! * (1 - fx) + v[y0 * w + x1]! * fx) * (1 - fy) + (v[(y0 + 1) * w + x0]! * (1 - fx) + v[(y0 + 1) * w + x1]! * fx) * fy;
};

/** The middle value of the copies at each point, then each size of detail set back to the strength a single copy has. */
function combined(copies: Copy[], tw: number, h: number, key: "z" | "m", spare: Float32Array, deepen: boolean): Float32Array {
  const one = new Float32Array(tw * h), here: number[] = [];
  for (let i = 0; i < one.length; i++) {
    here.length = 0;
    for (const c of copies) if (c.seen[i]) here.push(c[key][i]!);
    one[i] = here.length >= 2 ? median(here) : spare[i]!;
  }
  if (!deepen) return one;
  const bands = (v: Float32Array): [Float32Array, Float32Array, Float32Array] => {
    const a = blur(v, tw, h, 1), b = blur(v, tw, h, Math.max(4, Math.round(tw / 16)));
    return [v.map((q, i) => q - a[i]!), a.map((q, i) => q - b[i]!), b];
  };
  const rms = (v: Float32Array, seen: Uint8Array): number => { let sum = 0, n = 0; for (let i = 0; i < v.length; i++) if (seen[i]) { sum += v[i]! * v[i]!; n++; } return Math.sqrt(sum / (n || 1)); };
  const made = bands(one), each = copies.map((c) => ({ bands: bands(c.z), seen: c.seen }));
  const gain = [0, 1].map((n) => clamp(median(each.map((c) => rms(c.bands[n]!, c.seen))) / (rms(made[n]!, new Uint8Array(tw * h).fill(1)) || 1), 1, 1.7));
  return one.map((_, i) => made[2]![i]! + gain[1]! * made[1]![i]! + gain[0]! * made[0]![i]!);
}

/** The repeat of `period` along these strips (of one depth), made into one shape and set out evenly. Null when its copies are not alike. */
export function repeatOf(strips: Strip[], period: number, ends: "all" | "alike"): Repeat | null {
  const h = strips[0]!.h, tw = Math.round(period), step = Math.max(1, Math.round(Math.sqrt(tw * h) / 56));
  const fs = strips.map((s) => telling(s, tw));
  const cut = (f: Float32Array, s: Strip, x: number): Float32Array => {
    const t = new Float32Array(tw * h);
    for (let v = 0; v < h; v++) for (let u = 0; u < tw; u++) t[v * tw + u] = f[v * s.w + clamp(x + u, 0, s.w - 1)]!;
    return t;
  };
  // the copy the others are most like is where they are all lined up from
  const whole: { strip: number; x: number }[] = [];
  strips.forEach((s, strip) => { for (let x = Math.round(((s.w % tw) || 0) / 2); x + tw <= s.w; x += tw) whole.push({ strip, x }); });
  if (whole.length < 2) return null;
  const reach = Math.round(tw / 2), rise = Math.max(2, Math.round(h * 0.05));
  let start = { score: -2, template: cut(fs[whole[0]!.strip]!, strips[whole[0]!.strip]!, whole[0]!.x) };
  for (let n = 0; n < Math.min(5, whole.length); n++) {
    const c = whole[Math.floor(((n + 0.5) * whole.length) / Math.min(5, whole.length))]!, template = cut(fs[c.strip]!, strips[c.strip]!, c.x);
    const scores = whole.filter((o) => o !== c).map((o) => placed(fs[o.strip]!, strips[o.strip]!, template, tw, o.x, 0, reach, rise, step).score);
    const score = median(scores);
    if (score > start.score) start = { score, template };
  }
  let template = start.template, copies: Copy[] = [], one: Float32Array = new Float32Array(tw * h), mark: Float32Array = one, spacing = period;
  const origins = strips.map(() => 0);
  for (let round = 0; round < 3; round++) {
    copies = [];
    strips.forEach((s, strip) => {
      const f = fs[strip]!;
      // where the shape begins on this strip, then each copy near where even spacing would put it
      const first = placed(f, s, template, tw, round ? Math.round(origins[strip]!) : 0, 0, round ? 4 : reach, rise, round ? Math.max(1, step >> 1) : step);
      for (let k = -Math.ceil((first.x + tw) / spacing); first.x + k * spacing < s.w; k++) {
        const near = Math.round(first.x + k * spacing);
        if (near + tw * 0.6 < 0 || near > s.w - tw * 0.4) continue;
        const at = placed(f, s, template, tw, near, first.y, Math.max(3, Math.round(tw * 0.12)), rise, round ? Math.max(1, step >> 1) : step);
        if (at.score < -1) continue;
        const flow = bent(f, s, template, tw, at);
        const z = new Float32Array(tw * h), m = new Float32Array(tw * h), seen = new Uint8Array(tw * h);
        for (let v = 0; v < h; v++) for (let u = 0; u < tw; u++) {
          const [dx, dy] = flow(u, v), x = at.x + u + dx, y = at.y + v + dy, i = v * tw + u;
          if (x < 0 || x > s.w - 1) continue;
          seen[i] = 1; z[i] = sample(s.z, s.w, h, x, y); m[i] = sample(s.m, s.w, h, x, y);
        }
        copies.push({ strip, k, x: at.x, y: at.y, score: at.score, level: 0, z, m, seen });
      }
    });
    // each copy's height is its own affair (measured from the shape as it stands, when there is one): the copies are compared as shapes
    for (const c of copies) {
      let sum = 0, n = 0;
      for (let i = 0; i < c.z.length; i++) if (c.seen[i]) { sum += c.z[i]! - (round ? one[i]! : 0); n++; }
      c.level = sum / (n || 1);
      c.z = c.z.map((v) => v - c.level);
    }
    const good = copies.filter((c) => c.score >= (round ? ALIKE : 0.15));
    if (good.length < 3) return null;
    one = combined(good, tw, h, "z", good[0]!.z, round === 2);
    mark = combined(good, tw, h, "m", good[0]!.m, false);
    // the spacing and the beginning that fit the copies found
    let top = 0, bottom = 0;
    strips.forEach((_, strip) => {
      const on = good.filter((c) => c.strip === strip);
      if (!on.length) return;
      const mk = on.reduce((a, c) => a + c.k, 0) / on.length, mx = on.reduce((a, c) => a + c.x, 0) / on.length;
      for (const c of on) { top += (c.k - mk) * (c.x - mx); bottom += (c.k - mk) ** 2; }
    });
    if (bottom > 0) spacing = clamp(top / bottom, period * 0.92, period * 1.08);
    strips.forEach((_, strip) => { const on = good.filter((c) => c.strip === strip); origins[strip] = on.length ? median(on.map((c) => c.x - c.k * spacing)) : 0; });
    const t = telling({ w: tw, h, z: one, e: combinedEdges(good, strips, tw, h), m: mark }, tw);
    template = t;
  }
  const good = copies.filter((c) => c.score >= ALIKE);
  const score = good.reduce((a, c) => a + c.score, 0) / (good.length || 1);
  if (good.length < 3 || good.length < copies.length * 0.5) return null;
  // the photo's small marks, the same in every copy, give the shape its fine carving
  let motif = one.map((v, i) => v + 0.001 * mark[i]!);
  // its own mirror image: averaged with it when it all but is one already
  const mean = motif.reduce((a, v) => a + v, 0) / motif.length;
  let flip = { score: -2, s: 0 };
  for (let s = 0; s < tw; s++) {
    let ab = 0, aa = 0, bb = 0;
    for (let v = 0; v < h; v += 2) for (let u = 0; u < tw; u += 2) { const p = motif[v * tw + u]! - mean, q = motif[v * tw + ((s - u + tw) % tw)]! - mean; ab += p * q; aa += p * p; bb += q * q; }
    const sc = ab / (Math.sqrt(aa * bb) || 1);
    if (sc > flip.score) flip = { score: sc, s };
  }
  if (flip.score > 0.6) {
    const other = motif.map((_, i) => motif[((i / tw) | 0) * tw + ((flip.s - (i % tw) + tw) % tw)]!);
    // (only where the two halves agree: a band that goes over on one side and under on the other stays so)
    const apart = blur(motif.map((v, i) => Math.abs(v - other[i]!)), tw, h, 3);
    motif = motif.map((v, i) => v + clamp((0.14 - apart[i]!) / 0.07, 0, 1) * (other[i]! - v) / 2);
  }
  const margin = Math.min(8, tw >> 3);
  for (let v = 0; v < h; v++) {
    const gap = motif[v * tw]! - motif[v * tw + tw - 1]!;
    for (let u = 0; u < margin; u++) { const k = (gap / 2) * (1 - u / margin); motif[v * tw + u] = motif[v * tw + u]! - k; motif[v * tw + tw - 1 - u] = motif[v * tw + tw - 1 - u]! + k; }
  }
  // the few columns where one copy's end meets the next one's beginning are drawn straight across
  const seam = 3;
  for (let v = 0; v < h; v++) {
    const before = motif[v * tw + tw - 1 - seam]!, after = motif[v * tw + seam]!;
    for (let k = -seam; k < seam; k++) motif[v * tw + ((k + tw) % tw)] = before + ((after - before) * (k + seam + 1)) / (2 * seam + 1);
  }
  const level = median(good.map((c) => c.level));
  // turned so that it begins at its lowest column: the cut between two copies
  let lowest = { sum: Infinity, u: 0 };
  for (let u = 0; u < tw; u++) { let sum = 0; for (let v = 0; v < h; v++) sum += motif[v * tw + u]!; if (sum < lowest.sum) lowest = { sum, u }; }
  const turned = motif.map((_, i) => motif[((i / tw) | 0) * tw + (((i % tw) + lowest.u) % tw)]!);
  const counts: number[] = [];
  const out = strips.map((s, strip) => {
    const on = good.filter((c) => c.strip === strip), result = s.z.slice();
    counts[strip] = Math.round(s.w / spacing);
    // (a side of a border with no copy clear enough of its own is still a side of that border)
    const from_ = on.length ? on : ends === "all" ? copies.filter((c) => c.strip === strip) : [];
    if (!from_.length) return result;
    const x0 = on.length ? origins[strip]! : median(from_.map((c) => c.x - c.k * spacing)), y0 = median(from_.map((c) => c.y)), height = median(from_.map((c) => c.level));
    const made = new Float32Array(s.w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < s.w; x++) made[y * s.w + x] = height + around(motif, tw, h, ((x - x0) / spacing) * tw, y - y0);
    // the ends are rebuilt as far as they go on looking like the shape: a frame or another figure there stays as it was read
    const span = Math.max(4, Math.round(tw / 8));
    // (what a row has all along is no sign of the pattern: rails run past its ends)
    const mean = (v: Float32Array, y: number): number => { let sum = 0; for (let x = 0; x < s.w; x++) sum += v[y * s.w + x]!; return sum / s.w; };
    const rows = [s.z, made].map((v) => Array.from({ length: h }, (_, y) => mean(v, y)));
    const alike = (x: number): number => {
      let ab = 0, aa = 0, bb = 0;
      for (let u = Math.max(0, x - span); u <= Math.min(s.w - 1, x + span); u++) for (let y = 0; y < h; y += 2) { const p = s.z[y * s.w + u]! - rows[0]![y]!, q = made[y * s.w + u]! - rows[1]![y]!; ab += p * q; aa += p * p; bb += q * q; }
      return ab / (Math.sqrt(aa * bb) || 1);
    };
    let left = 0, right = s.w - 1;
    if (ends === "alike") {
      // from the middle outwards, as long as it goes on looking like the shape
      left = right = Math.round((Math.min(...on.map((c) => c.x)) + Math.max(...on.map((c) => c.x + tw))) / 2);
      while (left > 0 && alike(left - 1) > 0.25) left--;
      while (right < s.w - 1 && alike(right + 1) > 0.25) right++;
      // a straight step through nearly every row near an end is a frame's edge: the pattern stops there
      const reachIn = Math.min(s.w >> 3, tw >> 1);
      const straight = (x: number): number => { let n = 0; for (let y = 0; y < h; y++) { let most = 0; for (let u = x - 2; u <= x + 2; u++) most = Math.max(most, Math.abs(s.z[y * s.w + clamp(u + 2, 0, s.w - 1)]! - s.z[y * s.w + clamp(u - 2, 0, s.w - 1)]!)); if (most > 0.07) n++; } return n / h; };
      let edge = { share: 0.7, x: -1 };
      for (let x = 4; x < reachIn; x++) { const share = straight(x); if (share > edge.share) edge = { share, x }; }
      if (edge.x >= 0) left = Math.max(left, edge.x + 6);
      edge = { share: 0.7, x: -1 };
      for (let x = s.w - 5; x > s.w - reachIn; x--) { const share = straight(x); if (share > edge.share) edge = { share, x }; }
      if (edge.x >= 0) right = Math.min(right, edge.x - 6);
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < s.w; x++) {
      const i = y * s.w + x, f = ends === "all" ? 1 : clamp(Math.min(x - left, right - x) / 6 + 1, 0, 1);
      result[i] = result[i]! + f * (made[i]! - result[i]!);
    }
    return result;
  });
  return { out, counts, score, copies: good.length, motif: turned, p: tw, h, level };
}

/** The copies' edges together, for lining up by (the edges of the shape itself are smoothed by combining). */
function combinedEdges(copies: Copy[], strips: Strip[], tw: number, h: number): Float32Array {
  const out = new Float32Array(tw * h), n = new Float32Array(tw * h);
  for (const c of copies) {
    const s = strips[c.strip]!;
    for (let v = 0; v < h; v++) for (let u = 0; u < tw; u++) {
      const x = c.x + u, y = clamp(c.y + v, 0, h - 1), i = v * tw + u;
      if (x < 0 || x >= s.w) continue;
      out[i] = out[i]! + s.e[y * s.w + x]!; n[i] = n[i]! + 1;
    }
  }
  return out.map((v, i) => v / (n[i]! || 1));
}

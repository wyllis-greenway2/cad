// Line art for the Scan screen (`dec_scan_line_art`): the lines inside a picture as free curves. Nothing is perfected and no shape is
// guessed. All the lines there are get found once; the Detail dial and the erasing only choose among them. Pure.
import { splinePoints } from "../../operation/spline.ts";

type V = [number, number];
/** A photograph has edges where the tone changes; a drawing already has lines, and their middles are followed. */
export type LineSource = "photo" | "drawing";
export interface Dab { x: number; y: number; r: number }
interface Stroke { pts: V[]; score: number }
export interface LinesTraced { strokes: Stroke[] /* strongest first */ }
/** Each curve as the points it passes through (two: a straight line), and each as points along it to draw; both in the picture's pixels. */
export interface LineResult { curves: V[][]; lines: V[][] }

/** The long side the picture is worked at: the thresholds below are for this size. */
const WORKED = 1000;

function grey(data: Uint8ClampedArray, w: number, h: number): { g: Float32Array; w: number; h: number; k: number } {
  const k = Math.min(2, WORKED / Math.max(w, h));
  const W = Math.max(8, Math.round(w * k)), H = Math.max(8, Math.round(h * k));
  const g = new Float32Array(W * H);
  const at = (x: number, y: number): number => { const i = 4 * (y * w + x); return 0.299 * data[i]! + 0.587 * data[i + 1]! + 0.114 * data[i + 2]!; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const sx = Math.min(w - 1, x / k), sy = Math.min(h - 1, y / k), x0 = Math.floor(sx), y0 = Math.floor(sy), x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(h - 1, y0 + 1), fx = sx - x0, fy = sy - y0;
    g[y * W + x] = (at(x0, y0) * (1 - fx) + at(x1, y0) * fx) * (1 - fy) + (at(x0, y1) * (1 - fx) + at(x1, y1) * fx) * fy;
  }
  return { g, w: W, h: H, k };
}

function blur(src: Float32Array, w: number, h: number, sigma: number): Float32Array {
  const r = Math.ceil(3 * sigma), k: number[] = [];
  for (let i = -r; i <= r; i++) k.push(Math.exp(-i * i / (2 * sigma * sigma)));
  const sum = k.reduce((a, b) => a + b), tmp = new Float32Array(w * h), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = 0; for (let i = -r; i <= r; i++) v += k[i + r]! * src[y * w + Math.min(w - 1, Math.max(0, x + i))]!; tmp[y * w + x] = v / sum; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = 0; for (let i = -r; i <= r; i++) v += k[i + r]! * tmp[Math.min(h - 1, Math.max(0, y + i)) * w + x]!; out[y * w + x] = v / sum; }
  return out;
}

/** Where a line passes: a strength for each pixel and the direction across the line, then only the crest kept, one pixel wide. */
function crests(g: Float32Array, w: number, h: number, source: LineSource): Float32Array {
  const s = blur(g, w, h, source === "drawing" ? 1.3 : 1.6);
  const mag = new Float32Array(w * h), nx = new Float32Array(w * h), ny = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, v = (j: number): number => s[j]!;
    if (source === "photo") {
      const gx = (v(i - w + 1) + 2 * v(i + 1) + v(i + w + 1) - v(i - w - 1) - 2 * v(i - 1) - v(i + w - 1)) / 8;
      const gy = (v(i + w - 1) + 2 * v(i + w) + v(i + w + 1) - v(i - w - 1) - 2 * v(i - w) - v(i - w + 1)) / 8;
      const m = Math.hypot(gx, gy);
      mag[i] = m;
      if (m) { nx[i] = gx / m; ny[i] = gy / m; }
    } else {
      const xx = v(i + 1) - 2 * v(i) + v(i - 1), yy = v(i + w) - 2 * v(i) + v(i - w), xy = (v(i + w + 1) - v(i + w - 1) - v(i - w + 1) + v(i - w - 1)) / 4;
      const big = (xx + yy) / 2 + Math.hypot((xx - yy) / 2, xy); // the curvature across a dark line is large and positive
      if (big <= 0) continue;
      let vx = xy, vy = big - xx;
      if (Math.hypot(vx, vy) < 1e-9) { vx = big - yy; vy = xy; }
      const n = Math.hypot(vx, vy) || 1;
      mag[i] = big * 3; nx[i] = vx / n; ny[i] = vy / n;
    }
  }
  const floor = source === "drawing" ? 4 : 2.5, keep = new Float32Array(w * h);
  const at = (x: number, y: number): number => {
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, i = y0 * w + x0;
    return mag[i]! * (1 - fx) * (1 - fy) + mag[i + 1]! * fx * (1 - fy) + mag[i + w]! * (1 - fx) * fy + mag[i + w + 1]! * fx * fy;
  };
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
    const i = y * w + x, m = mag[i]!;
    if (m > floor && m >= at(x + nx[i]!, y + ny[i]!) && m > at(x - nx[i]!, y - ny[i]!)) keep[i] = m;
  }
  return keep;
}

interface Chain { pts: V[]; strength: number }

/** Crest pixels walked into chains: from a strong pixel both ways, going as straight on as the pixels allow. */
function chains(keep: Float32Array, w: number, h: number): Chain[] {
  const used = new Uint8Array(w * h), order: number[] = [];
  for (let i = 0; i < w * h; i++) if (keep[i]) order.push(i);
  order.sort((a, b) => keep[b]! - keep[a]!);
  const near: [number, number, number][] = [];
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (dx || dy) near.push([dx, dy, Math.hypot(dx, dy)]);
  near.sort((a, b) => a[2] - b[2]);
  const walk = (start: number, hx: number, hy: number): number[] => {
    const out: number[] = [];
    let i = start;
    for (;;) {
      const x = i % w, y = (i / w) | 0;
      let best = -1, score = -Infinity, bx = 0, by = 0;
      for (const [dx, dy, d] of near) {
        const j = i + dy * w + dx;
        if (!keep[j] || used[j]) continue;
        const ux = dx / d, uy = dy / d, ahead = hx || hy ? ux * hx + uy * hy : 0;
        if ((hx || hy) && ahead < 0.2) continue;
        if (ahead - 0.6 * d > score) { score = ahead - 0.6 * d; best = j; bx = ux; by = uy; }
      }
      if (best < 0) return out;
      for (const [dx, dy, d] of near) if (d < 1.5) { const j = y * w + x + dy * w + dx; if (j !== best) used[j] = 1; } // beside the line, not on it
      used[best] = 1; out.push(best); i = best;
      const n = Math.hypot(hx * 2 + bx, hy * 2 + by) || 1;
      hx = (hx * 2 + bx) / n; hy = (hy * 2 + by) / n;
    }
  };
  const out: Chain[] = [];
  for (const s of order) {
    if (used[s]) continue;
    used[s] = 1;
    const a = walk(s, 0, 0);
    let hx = 0, hy = 0;
    if (a.length) {
      const j = a[Math.min(3, a.length - 1)]!;
      hx = (j % w) - (s % w); hy = ((j / w) | 0) - ((s / w) | 0);
      const n = Math.hypot(hx, hy) || 1;
      hx /= n; hy /= n;
    }
    const ids = [...walk(s, -hx, -hy).reverse(), s, ...a];
    if (ids.length < 4) continue;
    let sum = 0;
    for (const i of ids) sum += keep[i]!;
    out.push({ pts: ids.map((i): V => [i % w, (i / w) | 0]), strength: sum / ids.length });
  }
  return out;
}

/** Chains that end close together and carry on the same way are one line. */
function link(list: Chain[], gap: number): Chain[] {
  const tip = (i: number, e: number): V => list[i]!.pts[e ? list[i]!.pts.length - 1 : 0]!;
  const dir = (i: number, e: number): V => {
    const p = list[i]!.pts, a = tip(i, e), b = p[e ? Math.max(0, p.length - 7) : Math.min(6, p.length - 1)]!, n = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1;
    return [(a[0] - b[0]) / n, (a[1] - b[1]) / n];
  };
  const ends = new Map<string, [number, number][]>();
  list.forEach((_, i) => [0, 1].forEach((e) => {
    const p = tip(i, e), k = `${(p[0] / gap) | 0},${(p[1] / gap) | 0}`;
    (ends.get(k) ?? ends.set(k, []).get(k)!).push([i, e]);
  }));
  const pairs: { i: number; e: number; j: number; f: number; cost: number }[] = [];
  list.forEach((_, i) => [0, 1].forEach((e) => {
    const p = tip(i, e), d = dir(i, e), cx = (p[0] / gap) | 0, cy = (p[1] / gap) | 0;
    for (let y = cy - 1; y <= cy + 1; y++) for (let x = cx - 1; x <= cx + 1; x++) for (const [j, f] of ends.get(`${x},${y}`) ?? []) {
      if (j <= i) continue;
      const q = tip(j, f), far = Math.hypot(q[0] - p[0], q[1] - p[1]), v = dir(j, f);
      const on = -(d[0] * v[0] + d[1] * v[1]), aim = far < 2 ? 1 : (d[0] * (q[0] - p[0]) + d[1] * (q[1] - p[1])) / far;
      if (far <= gap && on > 0.6 && aim > 0.6) pairs.push({ i, e, j, f, cost: far + 4 * (2 - on - aim) });
    }
  }));
  pairs.sort((a, b) => a.cost - b.cost);
  const partner = new Map<string, [number, number]>(), root = list.map((_, i) => i);
  const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i]!)));
  for (const p of pairs) {
    const a = `${p.i}:${p.e}`, b = `${p.j}:${p.f}`;
    if (partner.has(a) || partner.has(b) || find(p.i) === find(p.j)) continue;
    root[find(p.i)] = find(p.j); partner.set(a, [p.j, p.f]); partner.set(b, [p.i, p.e]);
  }
  const done = new Set<number>(), out: Chain[] = [];
  list.forEach((_, i) => {
    for (const e of [0, 1]) {
      if (done.has(i) || partner.has(`${i}:${e}`)) continue;
      let at = i, from = e, sum = 0, n = 0;
      const pts: V[] = [];
      while (!done.has(at)) {
        done.add(at);
        const c = list[at]!;
        pts.push(...(from ? [...c.pts].reverse() : c.pts)); sum += c.strength * c.pts.length; n += c.pts.length;
        const next = partner.get(`${at}:${1 - from}`);
        if (!next) break;
        [at, from] = next;
      }
      out.push({ pts, strength: sum / n });
    }
  });
  return out;
}

const smooth = (p: V[], passes: number): V[] => {
  for (let k = 0; k < passes; k++) p = p.map((v, i): V => (i && i < p.length - 1 ? [(p[i - 1]![0] + 2 * v[0] + p[i + 1]![0]) / 4, (p[i - 1]![1] + 2 * v[1] + p[i + 1]![1]) / 4] : v));
  return p;
};

export function simplify(p: V[], tol: number): V[] {
  if (p.length < 3) return p;
  const a = p[0]!, b = p[p.length - 1]!, dx = b[0] - a[0], dy = b[1] - a[1], n = Math.hypot(dx, dy);
  let far = 0, at = 0;
  for (let i = 1; i < p.length - 1; i++) {
    const d = n < 1e-9 ? Math.hypot(p[i]![0] - a[0], p[i]![1] - a[1]) : Math.abs((p[i]![0] - a[0]) * dy - (p[i]![1] - a[1]) * dx) / n;
    if (d > far) { far = d; at = i; }
  }
  return far <= tol ? [a, b] : [...simplify(p.slice(0, at + 1), tol).slice(0, -1), ...simplify(p.slice(at), tol)];
}

const lengthOf = (p: V[]): number => p.reduce((s, q, i) => (i ? s + Math.hypot(q[0] - p[i - 1]![0], q[1] - p[i - 1]![1]) : 0), 0);

/** All the lines of a picture, strongest first, in its own pixels. */
export function traceLines(photo: { data: Uint8ClampedArray; w: number; h: number }, source: LineSource): LinesTraced {
  const { g, w, h, k } = grey(photo.data, photo.w, photo.h);
  const strokes = link(chains(crests(g, w, h, source), w, h), 6).map((c) => {
    const pts = simplify(smooth(c.pts, 3), 0.9), length = lengthOf(pts);
    return { pts: pts.map((p): V => [p[0] / k, p[1] / k]), length, score: c.strength * Math.pow(length, 0.8) };
  });
  return { strokes: strokes.filter((s) => s.length >= 5 && s.pts.length > 1).sort((a, b) => b.score - a.score) };
}

/** A sharp turn ends one curve and starts the next, and a line that comes back to its start is two halves. */
function curvesOf(p: V[]): V[][] {
  const out: V[][] = [];
  let run: V[] = [p[0]!];
  for (let i = 1; i < p.length; i++) {
    run.push(p[i]!);
    if (i === p.length - 1) break;
    const a: V = [p[i]![0] - p[i - 1]![0], p[i]![1] - p[i - 1]![1]], b: V = [p[i + 1]![0] - p[i]![0], p[i + 1]![1] - p[i]![1]];
    if ((a[0] * b[0] + a[1] * b[1]) / (Math.hypot(...a) * Math.hypot(...b) || 1) < 0.35) { out.push(run); run = [p[i]!]; }
  }
  out.push(run);
  return out.flatMap((c) => {
    const closed = c.length > 3 && Math.hypot(c[0]![0] - c[c.length - 1]![0], c[0]![1] - c[c.length - 1]![1]) < 1.5;
    const mid = c.length >> 1;
    return closed ? [c.slice(0, mid + 1), c.slice(mid)] : [c];
  });
}

/** The lines at a setting of the dial (0 to 100), without what has been erased. */
export function chooseLines(traced: LinesTraced, detail: number, erased: readonly Dab[]): LineResult {
  const all = traced.strokes;
  const share = Math.pow(0.03 + 0.97 * detail / 100, 1.6); // how far down the list, strongest first
  const least = all[Math.min(all.length - 1, Math.floor(share * all.length))]?.score ?? 0;
  const curves: V[][] = [];
  for (const s of all) {
    if (s.score < least) break;
    let run: V[] = [];
    for (const p of [...s.pts, null]) {
      if (p && !erased.some((d) => Math.hypot(p[0] - d.x, p[1] - d.y) < d.r)) run.push(p);
      else { if (run.length > 1) curves.push(...curvesOf(run)); run = []; }
    }
  }
  return drawn(curves);
}

/** The curves with each as points along it, to draw. */
const drawn = (curves: V[][]): LineResult => ({ curves, lines: curves.map((c) => splinePoints(c.map((p): [number, number, number] => [p[0], p[1], 0]), 8).map((p): V => [p[0], p[1]])) });

/** Each closed outline of the dark areas of a picture (of the light ones when the picture's edge is mostly dark). `dark` (0 to 100) is how
 *  light a tone still counts: 50 splits the picture's tones where they fall into two groups. The outlines are closed by construction. */
export function traceFilled(photo: { data: Uint8ClampedArray; w: number; h: number }, dark: number, erased: readonly Dab[]): LineResult {
  const { g, w, h, k } = grey(photo.data, photo.w, photo.h);
  const s = blur(g, w, h, 0.8);
  // Otsu: the split that leaves each side most alike
  const hist = new Float64Array(256);
  for (const v of s) hist[Math.min(255, Math.max(0, Math.round(v)))]!++;
  let all = 0;
  for (let i = 0; i < 256; i++) all += i * hist[i]!;
  let n = 0, sum = 0, best = -1, split = 128;
  for (let i = 0; i < 256; i++) {
    n += hist[i]!; sum += i * hist[i]!;
    if (!n || n === s.length) continue;
    const between = n * (s.length - n) * (sum / n - (all - sum) / (s.length - n)) ** 2;
    if (between > best) { best = between; split = i + 0.5; }
  }
  let edgeDark = 0, edge = 0;
  for (let x = 0; x < w; x++) for (const y of [0, h - 1]) { edge++; if (s[y * w + x]! < split) edgeDark++; }
  for (let y = 0; y < h; y++) for (const x of [0, w - 1]) { edge++; if (s[y * w + x]! < split) edgeDark++; }
  const turned = edgeDark > edge / 2; // (a light shape on a dark ground)
  const level = split + (dark - 50) * (turned ? -1.6 : 1.6);
  // how far inside a shape each place is (more than nothing: inside); beyond the picture's edge is outside, so every outline closes
  const at = (x: number, y: number): number => (x < 0 || y < 0 || x >= w || y >= h ? -1 : (turned ? s[y * w + x]! - level : level - s[y * w + x]!));
  return outlines(at, w, h, k, erased);
}

/** Marching squares: where the value crosses nothing, followed round into closed loops, each smoothed and cut into curves. */
function outlines(at: (x: number, y: number) => number, w: number, h: number, k: number, erased: readonly Dab[]): LineResult {
  const W = w + 2, points = new Map<number, V>(), next = new Map<number, number[]>();
  const link = (a: number, b: number): void => { (next.get(a) ?? next.set(a, []).get(a)!).push(b); };
  /** the crossing on the edge from (x, y) to the right (down = 0) or downwards (down = 1) */
  const cross = (x: number, y: number, down: 0 | 1): number => {
    const id = ((y + 1) * W + (x + 1)) * 2 + down;
    if (!points.has(id)) { const a = at(x, y), b = at(x + 1 - down, y + down), f = a / (a - b); points.set(id, down ? [x, y + f] : [x + f, y]); }
    return id;
  };
  for (let y = -1; y < h; y++) for (let x = -1; x < w; x++) {
    const a = at(x, y) > 0, b = at(x + 1, y) > 0, c = at(x + 1, y + 1) > 0, d = at(x, y + 1) > 0;
    const cuts: number[] = [];
    if (a !== b) cuts.push(cross(x, y, 0));
    if (b !== c) cuts.push(cross(x + 1, y, 1));
    if (c !== d) cuts.push(cross(x, y + 1, 0));
    if (d !== a) cuts.push(cross(x, y, 1));
    if (cuts.length === 2) { link(cuts[0]!, cuts[1]!); link(cuts[1]!, cuts[0]!); }
    else if (cuts.length === 4) { // (two opposite corners inside: the middle says whether they are one shape)
      const joined = at(x, y) + at(x + 1, y) + at(x + 1, y + 1) + at(x, y + 1) > 0;
      const pairs = joined === a ? [[0, 1], [2, 3]] : [[0, 3], [1, 2]];
      for (const [i, j] of pairs) { link(cuts[i!]!, cuts[j!]!); link(cuts[j!]!, cuts[i!]!); }
    }
  }
  const seen = new Set<number>(), curves: V[][] = [];
  for (const start of next.keys()) {
    if (seen.has(start)) continue;
    const loop: V[] = [];
    let from = -1, id = start;
    while (!seen.has(id)) {
      seen.add(id); loop.push(points.get(id)!);
      const to = next.get(id)!.find((j) => j !== from);
      if (to === undefined) break;
      from = id; id = to;
    }
    let area = 0;
    loop.forEach((p, i) => { const q = loop[(i + 1) % loop.length]!; area += p[0] * q[1] - q[0] * p[1]; });
    if (loop.length < 8 || Math.abs(area) / 2 < 20) continue; // (a speck)
    const n = loop.length, soft = loop.map((p, i): V => { const a = loop[(i + n - 1) % n]!, b = loop[(i + 1) % n]!; return [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4]; });
    // (simplified as two halves, from the first point to the one farthest from it, so that the ends stay put)
    let far = 0;
    for (let i = 1; i < n; i++) if (Math.hypot(soft[i]![0] - soft[0]![0], soft[i]![1] - soft[0]![1]) > Math.hypot(soft[far]![0] - soft[0]![0], soft[far]![1] - soft[0]![1])) far = i;
    const parts = [simplify(soft.slice(0, far + 1), 0.9), simplify([...soft.slice(far), soft[0]!], 0.9)].flatMap((half) => curvesOf(half.map((p): V => [p[0] / k, p[1] / k])));
    if (parts.every((c) => c.length === 2) && parts.length < 3) continue; // (nothing with an inside)
    if (erased.some((d) => parts.some((c) => c.some((p) => Math.hypot(p[0] - d.x, p[1] - d.y) < d.r)))) continue; // (erased whole: part of an outline would not be closed)
    curves.push(...parts);
  }
  return drawn(curves);
}

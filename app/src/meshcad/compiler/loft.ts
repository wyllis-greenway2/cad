// Mesh to CAD (`dec_mesh_to_cad`): the smooth skin (level 3), for parts that are neither turned nor pulled: a bottle with an oval body, a handle, a pebble, a tapered duct.
// The mesh is cut across a spine direction at many heights; each cut, one closed line, is made the same number of points, matched from cut to cut so that the skin does not twist; the fewest cuts
// that hold the shape are kept as the sections; then the section points are moved until the skin through them (as `tessellate.ts` makes it: a cubic along z, a closed Catmull-Rom curve around, flat
// ends) lies in the middle of the mesh's surface. Pure numbers in, plain data out.
// Three things on top of that. The spine is straightened (`straighter`: the part's own flat ends and the line of its cuts' middles say where it points, closer than the mesh's main
// directions do). Where the cuts show the part to be the same as itself (`sameOf`: across a plane along the spine, turned about it, end for end), the skin is made so: every way halves what
// a scan's lumps leave in it, and only the builder can do this (a snap afterwards cannot find the pairs in a lumpy skin); knob `mirror` 0 leaves it out. And a part whose cuts jump from one
// height to the next (`steepOf`: an arm across, a flat shoulder) is refused, a skin overshoots there. On a clean mesh the points stand closer where the cut bends (`paceOf`).
import type { V2, V3, Frame, Recipe, Knobs, Fit } from "./types.ts";
import { cross, dot, unit, sub, mul, eigen3, square } from "./kit.ts";
import { prepared, samples, fitOf, type Prepared } from "./prepare.ts";
import { sliceAt } from "./outline.ts";
import { mainFrame } from "./global.ts";
import { tessellate, faultOf } from "./tessellate.ts";

/** The part's length between its flat ends is counted in `GRID` parts and cut at `STEPS` even steps (and a few more near the ends). The most sections and points a section a skin is given. */
const GRID = 512, STEPS = 64, MOST_SECTIONS = 24, MOST_POINTS = 48, LEAST_POINTS = 16, ROUNDS = 6, GATE = 0.1, STEEP = 3, PACE = 512, ACROSS = 45, PIECES = 3, COUNTS = [16, 20, 24, 28, 32, 40];

/** One cut: its height and its points x y x y ... */
interface Row { z: number; p: Float64Array; /** where it is along the part, in 512ths of the length between the flat ends */ at: number; /** how far its own cut is believed, 0 to 1 (`cutsAlong`): its points are moved to the mesh by that much only */ free: number }

// ---------- the skin, as tessellate.ts makes it ----------
/** The slope along z of every point's track at every section: tessellate.ts `loft`, to the letter (the skin measured here must be the skin made there). */
function slopesOf(rows: Row[]): Float64Array[] {
  const count = rows.length, n2 = rows[0]!.p.length, out = rows.map(() => new Float64Array(n2));
  const rise = (k: number, i: number): number => (rows[k + 1]!.p[i]! - rows[k]!.p[i]!) / Math.max(rows[k + 1]!.z - rows[k]!.z, 1e-12);
  for (let i = 0; i < n2; i++) {
    for (let k = 1; k + 1 < count; k++) {
      const h0 = rows[k]!.z - rows[k - 1]!.z, h1 = rows[k + 1]!.z - rows[k]!.z;
      out[k]![i] = (h1 * rise(k - 1, i) + h0 * rise(k, i)) / Math.max(h0 + h1, 1e-12);
    }
    out[0]![i] = count > 2 ? (3 * rise(0, i) - out[1]![i]!) / 2 : rise(0, i);
    out[count - 1]![i] = count > 2 ? (3 * rise(count - 2, i) - out[count - 2]![i]!) / 2 : rise(count - 2, i);
  }
  return out;
}
/** The skin's own cut at height `z` (between the first and the last section), written into `out`. Gives back the number of the stretch between sections it lies in, and through `part` how far along it. */
function cutAt(rows: Row[], slope: Float64Array[], z: number, out: Float64Array, part?: { t: number }): number {
  let k = 0;
  while (k + 2 < rows.length && rows[k + 1]!.z <= z) k++;
  const a = rows[k]!, b = rows[k + 1]!, h = b.z - a.z, t = Math.max(0, Math.min(1, (z - a.z) / Math.max(h, 1e-12))), t2 = t * t, t3 = t2 * t;
  const w0 = 2 * t3 - 3 * t2 + 1, w1 = (t3 - 2 * t2 + t) * h, w2 = -2 * t3 + 3 * t2, w3 = (t3 - t2) * h, sa = slope[k]!, sb = slope[k + 1]!;
  for (let i = 0; i < out.length; i++) out[i] = w0 * a.p[i]! + w1 * sa[i]! + w2 * b.p[i]! + w3 * sb[i]!;
  if (part) part.t = t;
  return k;
}
/** The closed curve round a section between its points 1 and 2 (tessellate.ts `smooth`: centripetal Catmull-Rom), at `t` of the way, into `out`. */
function around(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, t: number, out: Float64Array): void {
  const d1 = Math.sqrt(Math.hypot(x1 - x0, y1 - y0)), d2 = Math.sqrt(Math.hypot(x2 - x1, y2 - y1)), d3 = Math.sqrt(Math.hypot(x3 - x2, y3 - y2));
  if (d2 < 1e-9) { out[0] = x1; out[1] = y1; return; }
  const a = d1 < 1e-9 ? d2 : d1, c = d3 < 1e-9 ? d2 : d3, t1 = a, t2 = a + d2, t3 = a + d2 + c, u = t1 + t * d2;
  for (let k = 0; k < 2; k++) {
    const p1 = k ? y1 : x1, p2 = k ? y2 : x2, q0 = d1 < 1e-9 ? 2 * p1 - p2 : k ? y0 : x0, q3 = d3 < 1e-9 ? 2 * p2 - p1 : k ? y3 : x3;
    const a1 = ((t1 - u) * q0 + u * p1) / t1, a2 = ((t2 - u) * p1 + (u - t1) * p2) / (t2 - t1), a3 = ((t3 - u) * p2 + (u - t2) * q3) / (t3 - t2);
    const b1 = ((t2 - u) * a1 + u * a2) / t2, b2 = ((t3 - u) * a2 + (u - t1) * a3) / (t3 - t1);
    out[k] = ((t2 - u) * b1 + (u - t1) * b2) / (t2 - t1);
  }
}

// ---------- a closed line made evenly spaced points ----------
/** `count` points spread evenly by length round the closed line `loop` (x y x y ...), the first `s0` (a length) on from its first point. With `pace` (`paceOf`) they are spread evenly by that
 * count of the length instead: closer together where the line bends. */
function spread(loop: Float64Array, count: number, s0: number, pace?: Float64Array | null): Float64Array {
  const n = loop.length / 2, cum = new Float64Array(n + 1), out = new Float64Array(2 * count);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; cum[i + 1] = cum[i]! + Math.hypot(loop[2 * j]! - loop[2 * i]!, loop[2 * j + 1]! - loop[2 * i + 1]!); }
  const total = cum[n]!;
  if (!(total > 0)) { for (let i = 0; i < count; i++) { out[2 * i] = loop[0]!; out[2 * i + 1] = loop[1]!; } return out; }
  let start = s0 % total;
  if (start < 0) start += total;
  // (with a pace: the place along the line where the counted length reaches each even step; the table gives the counted length at even steps of the true one)
  const D = pace ? pace.length - 1 : 0;
  let node = 0;
  const placeOf = (t: number): number => {
    if (!pace) return t;
    if (pace[node]! > t) node = 0;
    while (node < D - 1 && pace[node + 1]! <= t) node++;
    return ((node + (t - pace[node]!) / Math.max(pace[node + 1]! - pace[node]!, 1e-300)) * total) / D;
  };
  let seg = 0;
  for (let i = 0; i < count; i++) {
    let t = start + (i * total) / count;
    if (t >= total) t -= total;
    const s = Math.min(placeOf(t), total * (1 - 1e-15));
    if (cum[seg]! > s) seg = 0;
    while (seg < n - 1 && cum[seg + 1]! <= s) seg++;
    const j = (seg + 1) % n, u = (s - cum[seg]!) / Math.max(cum[seg + 1]! - cum[seg]!, 1e-300);
    out[2 * i] = loop[2 * seg]! + u * (loop[2 * j]! - loop[2 * seg]!); out[2 * i + 1] = loop[2 * seg + 1]! + u * (loop[2 * j + 1]! - loop[2 * seg + 1]!);
  }
  return out;
}
/** How the length of the closed line `loop` counts when points are spread round it (`spread`'s `pace`): the counted length up to each of `PACE` even steps of the true length (the last: all
 * of it). Half by the length itself, half by the root of how much the line turns there, so that points stand closer where the line bends tightly (the crease along a body's side) and wider
 * on its flanks: the closed curve through the same number of points then lies nearer. How much it turns is taken over a stretch about as long as points stand apart, whatever pieces the
 * line is made of (the cuts of one flat face at two heights are made of different pieces; their points must still lie above each other). Nowhere do points stand closer than a quarter of
 * the even spacing. */
function paceOf(loop: Float64Array): Float64Array {
  const n = loop.length / 2, turn = new Float64Array(PACE), out = new Float64Array(PACE + 1);
  let L = 0;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; L += Math.hypot(loop[2 * j]! - loop[2 * i]!, loop[2 * j + 1]! - loop[2 * i + 1]!); }
  if (!(L > 0)) return out;
  // every corner's turn is put at its place along the line, then spread over `REACH` steps on both sides, twice (a hat)
  let s = 0;
  for (let i = 0; i < n; i++) {
    const h = (i + n - 1) % n, j = (i + 1) % n, ax = loop[2 * i]! - loop[2 * h]!, ay = loop[2 * i + 1]! - loop[2 * h + 1]!, bx = loop[2 * j]! - loop[2 * i]!, by = loop[2 * j + 1]! - loop[2 * i + 1]!, la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
    if (la > 0 && lb > 0) turn[Math.min(PACE - 1, Math.floor((s / L) * PACE))]! += Math.abs(Math.atan2(ax * by - ay * bx, ax * bx + ay * by));
    s += lb;
  }
  const REACH = PACE / 64;
  let now = turn;
  for (let pass = 0; pass < 2; pass++) {
    const next = new Float64Array(PACE);
    let sum = 0;
    for (let d = -REACH; d <= REACH; d++) sum += now[(d + PACE) % PACE]!;
    for (let i = 0; i < PACE; i++) { next[i] = sum / (2 * REACH + 1); sum += now[(i + REACH + 1) % PACE]! - now[(i - REACH + PACE) % PACE]!; }
    now = next;
  }
  let mean = 0;
  for (let i = 0; i < PACE; i++) { now[i] = Math.sqrt(Math.max(0, now[i]!)); mean += now[i]! / PACE; }
  if (!(mean > 1e-12)) { for (let i = 0; i <= PACE; i++) out[i] = (i * L) / PACE; return out; }
  let sum = 0;
  for (let i = 0; i < PACE; i++) { now[i] = Math.min(4, 0.5 + (0.5 * now[i]!) / mean); sum += now[i]!; }
  for (let i = 0; i < PACE; i++) out[i + 1] = out[i]! + (now[i]! * L) / sum;
  out[PACE] = L;
  return out;
}
const lengthOf = (loop: Float64Array): number => { let s = 0; const n = loop.length / 2; for (let i = 0; i < n; i++) { const j = (i + 1) % n; s += Math.hypot(loop[2 * j]! - loop[2 * i]!, loop[2 * j + 1]! - loop[2 * i + 1]!); } return s; };
const areaOfFlat = (p: Float64Array): number => { let s = 0; const n = p.length / 2; for (let i = 0, j = n - 1; i < n; j = i++) s += p[2 * j]! * p[2 * i + 1]! - p[2 * i]! * p[2 * j + 1]!; return s / 2; };
/** The middle of a closed line of evenly spaced points. */
const middleOf = (p: Float64Array): [number, number] => { let x = 0, y = 0; const n = p.length / 2; for (let i = 0; i < n; i++) { x += p[2 * i]!; y += p[2 * i + 1]!; } return [x / n, y / n]; };
const areaOf = (p: V2[]): number => { let s = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += p[j]![0] * p[i]![1] - p[i]![0] * p[j]![1]; return s / 2; };
/** A closed line of evenly spaced points with the roughness taken out: each point the value at it of the parabola that fits best its `h` neighbours on both sides (so a round stays as round as it is). */
function calmed(p: Float64Array, h: number): Float64Array {
  const n = p.length / 2, out = new Float64Array(p.length), den = (2 * h - 1) * (2 * h + 1) * (2 * h + 3);
  if (h < 1 || n < 2 * h + 1) return p;
  for (let i = 0; i < n; i++) {
    let x = 0, y = 0;
    for (let j = -h; j <= h; j++) { const w = (3 * (3 * h * h + 3 * h - 1 - 5 * j * j)) / den, a = 2 * ((i + j + n) % n); x += w * p[a]!; y += w * p[a + 1]!; }
    out[2 * i] = x; out[2 * i + 1] = y;
  }
  return out;
}
/** The closed curve through the points `p` as the skin has it, as a closed line of `pieces` points a stretch. */
function curved(p: Float64Array, pieces: number): Float64Array {
  const n = p.length / 2, out = new Float64Array(2 * n * pieces), q = new Float64Array(2);
  for (let i = 0; i < n; i++) {
    const a = 2 * ((i + n - 1) % n), b = 2 * i, c = 2 * ((i + 1) % n), d = 2 * ((i + 2) % n);
    for (let s = 0; s < pieces; s++) {
      if (s === 0) { q[0] = p[b]!; q[1] = p[b + 1]!; } else around(p[a]!, p[a + 1]!, p[b]!, p[b + 1]!, p[c]!, p[c + 1]!, p[d]!, p[d + 1]!, s / pieces, q);
      out[2 * (i * pieces + s)] = q[0]!; out[2 * (i * pieces + s) + 1] = q[1]!;
    }
  }
  return out;
}
/** How far the point (x, y) is from the closed line `p` near its point `i` (the pieces from `i - reach` to `i + reach`). */
function offLine(p: Float64Array, i: number, reach: number, x: number, y: number): number {
  const n = p.length / 2;
  let best = Infinity;
  for (let s = i - reach; s < i + reach; s++) {
    const a = 2 * (((s % n) + n) % n), b = 2 * ((((s + 1) % n) + n) % n), ux = p[b]! - p[a]!, uy = p[b + 1]! - p[a + 1]!, t = Math.max(0, Math.min(1, ((x - p[a]!) * ux + (y - p[a + 1]!) * uy) / (ux * ux + uy * uy || 1)));
    const d = (p[a]! + t * ux - x) ** 2 + (p[a + 1]! + t * uy - y) ** 2;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

/** The fastest any point of a cut moves sideways from one height to the next, mm a mm, in the middle three quarters of the part (towards a rounded end every cut grows fast). A skin is for a
 * part whose cuts change gently. Where an arm or a flat shoulder begins the cut jumps (an arm lying across the spine is there all at once), and the skin between the two sections swings. */
function steepOf(rows: Row[], n: number): number {
  let most = 0;
  for (let j = 0; j + 1 < rows.length; j++) {
    const a = rows[j]!, b = rows[j + 1]!, h = b.z - a.z;
    if (a.at < GRID / 8 || b.at > GRID - GRID / 8 || !(h > 1e-9)) continue;
    let far = 0;
    for (let i = 0; i < n; i++) far = Math.max(far, Math.min(offLine(a.p, i, 3, b.p[2 * i]!, b.p[2 * i + 1]!), offLine(b.p, i, 3, a.p[2 * i]!, a.p[2 * i + 1]!))); // (off the other cut's line: a point that slides along it is no change of shape)
    most = Math.max(most, far / h);
  }
  return most;
}

// ---------- cutting along one direction ----------
/** The one closed line of the cut at `z`, or null when the cut is not one line (a hole, two pieces, nothing): a second line counts once its area is over `small`. */
function oneLoop(m: Prepared, f: Frame, z: number, small: number): V2[] | null {
  const loops = sliceAt(m, f, z);
  let best: V2[] | null = null, bestArea = 0, rest = 0;
  for (const l of loops) { const a = Math.abs(areaOf(l)); if (a > bestArea) { if (bestArea > rest) rest = bestArea; bestArea = a; best = l; } else if (a > rest) rest = a; }
  if (!best || best.length < 8 || rest > Math.max(small, 0.005 * bestArea)) return null;
  return areaOf(best) > 0 ? best : [...best].reverse();
}
const flat = (l: V2[]): Float64Array => { const out = new Float64Array(2 * l.length); for (let i = 0; i < l.length; i++) { out[2 * i] = l[i]![0]; out[2 * i + 1] = l[i]![1]; } return out; };

interface Cuts { frame: Frame; rows: Row[]; /** `steepOf` */ steep: number; /** the heights of the two end cuts (the ends' lines are set a little beyond them) */ ends: [number, number]; /** the share of the height whose cuts were one line */ held: number; n: number; /** how much of the part's height the flat end at each side leaves off */ left: [number, number] }
/** The part cut across the frame's z at some seventy heights (even steps, closer together at both ends), each cut `n` points matched to the cut before it.
 * `rough`: the mesh's roughness; above nothing the cuts are calmed round and along. `tol`: how far the curve through a cut's points may stand from the cut. */
function cutsAlong(m: Prepared, f: Frame, k: Knobs, rough: number, tol: number): Cuts | null {
  const { P, nv, nt, tc, ta, tn } = m;
  let lo = Infinity, hi = -Infinity;
  for (let v = 0; v < nv; v++) { const h = (P[3 * v]! - f.o[0]) * f.z[0] + (P[3 * v + 1]! - f.o[1]) * f.z[1] + (P[3 * v + 2]! - f.o[2]) * f.z[2]; if (h < lo) lo = h; if (h > hi) hi = h; }
  const H = hi - lo, small = Math.max(k.detail * k.detail, 1e-6 * H * H);
  if (!(H > 1e-9)) return null;
  // the ends: the first cut, going in from the end, that is one line and nothing else (a rough flat end is cut into islands until the cut is under its lumps)
  // (a cut inside a rough flat end's lumps is thousands of islands on a dense mesh, and sorting them takes seconds: the search starts where the flat end's own triangles end. A flat end:
  // the triangles that face out along z near the end lie within a fiftieth of their width in height; those of a rounded end do not, its search starts at the tip as before)
  const under = (side: number): number => {
    const d: number[] = [], w: number[] = [];
    let sum = 0;
    for (let t = 0; t < nt; t++) {
      if ((tn[3 * t]! * f.z[0] + tn[3 * t + 1]! * f.z[1] + tn[3 * t + 2]! * f.z[2]) * side > -0.9) continue;
      const h = (tc[3 * t]! - f.o[0]) * f.z[0] + (tc[3 * t + 1]! - f.o[1]) * f.z[1] + (tc[3 * t + 2]! - f.o[2]) * f.z[2], in_ = side > 0 ? h - lo : hi - h;
      if (in_ < 0.12 * H) { d.push(in_); w.push(ta[t]!); sum += ta[t]!; }
    }
    if (d.length < 200 || !(sum > small)) return 0;
    const order = d.map((_, i) => i).sort((a, b) => d[a]! - d[b]! || a - b);
    let run = 0, low = -1, high = 0;
    for (const i of order) { run += w[i]!; if (low < 0 && run >= 0.02 * sum) low = d[i]!; if (run >= 0.995 * sum) { high = d[i]!; break; } }
    return high - low < 0.02 * Math.sqrt(sum) ? high : 0;
  };
  const ends: { z: number; loop: V2[] }[] = [];
  for (const side of [1, -1]) {
    let e = Math.max(rough > 0 ? Math.max(0.5 * k.within, 2 * rough) : Math.max(0.25 * k.within, 2e-4 * H), rough > 0 ? under(side) : 0), got: V2[] | null = null;
    for (; e < 0.12 * H; e *= 1.5) {
      const loops = sliceAt(m, f, side > 0 ? lo + e : hi - e);
      if (loops.length !== 1 || loops[0]!.length < 8 || !(areaOf(loops[0]!) > 0)) continue;
      // (the tip of a lump on a flat end is one line too: half as deep again the cut of a rounded end is 1.5 times as large, of a pointed one 2.25 times, of a lump's tip many times)
      const deeper = sliceAt(m, f, side > 0 ? lo + 1.5 * e : hi - 1.5 * e);
      if (deeper.length === 1 && areaOf(deeper[0]!) < 4 * areaOf(loops[0]!)) { got = loops[0]!; break; }
    }
    if (!got) return null;
    ends.push({ z: side > 0 ? lo + e : hi - e, loop: got });
  }
  const z0 = ends[0]!.z, z1 = ends[1]!.z;
  // the flat ends: each end cut's line is set at the mean height of the surface beyond it (a flat end: the end itself; a rounded one: half way into what the cut leaves off)
  const flatAt = [lo, hi];
  for (const side of [0, 1]) {
    const zc = side ? z1 : z0;
    let sum = 0, weight = 0;
    for (let t = 0; t < nt; t++) {
      const h = (tc[3 * t]! - f.o[0]) * f.z[0] + (tc[3 * t + 1]! - f.o[1]) * f.z[1] + (tc[3 * t + 2]! - f.o[2]) * f.z[2];
      if (side ? h <= zc : h >= zc) continue;
      const w = ta[t]! * Math.abs(tn[3 * t]! * f.z[0] + tn[3 * t + 1]! * f.z[1] + tn[3 * t + 2]! * f.z[2]);
      sum += w * h; weight += w;
    }
    if (weight > 0) flatAt[side] = sum / weight;
  }
  const zA = flatAt[0]!, zB = flatAt[1]!;
  // The heights cut: `STEPS` even steps from end to end, and near each end three more, each half as far from the end as the one before (a rounded end changes fastest there). All are whole
  // numbers of a 512th of the length, so that a stretch between two sections can be cut in two again and again (`chosen`).
  const spots: number[] = [];
  for (let q = 0; q <= GRID; q += GRID / STEPS) spots.push(q);
  for (let q = GRID / STEPS / 2; q >= 1; q /= 2) spots.push(q, GRID - q);
  spots.sort((a, b) => a - b);
  const raw: (Float64Array | null)[] = [], zs: number[] = [], DENSE = spots.length;
  let longest = 0, widest = -1, widestArea = 0, heldCount = 0, asked = 0;
  for (let j = 0; j < DENSE; j++) {
    const q = spots[j]!, z = zA + ((zB - zA) * q) / GRID, inside = z > z0 && z < z1, l = q === 0 ? ends[0]!.loop : q === GRID ? ends[1]!.loop : inside ? oneLoop(m, f, z, small) : null;
    zs.push(z); raw.push(l ? flat(l) : null);
    if (inside && q % (GRID / STEPS) === 0) { asked++; if (l) heldCount++; }
    if (l) { const a = areaOf(l); longest = Math.max(longest, lengthOf(raw[j]!)); if (a > widestArea) { widestArea = a; widest = j; } }
  }
  const held = heldCount / Math.max(1, asked);
  if (widest < 0 || held < 0.9) return { frame: f, rows: [], ends: [z0, z1], held, n: 0, steep: 0, left: [0, 0] };
  // how many points a section: the fewest whose closed curve stays within the tolerance of the cuts themselves (tried on ten of them), and never closer together than a feature is small
  // A rough mesh's cuts are calmed. Where the surface lies down (towards the tip of a rounded end) its roughness shows in a cut that many times larger (a tenth of a millimetre up or down
  // moves the cut's line by a millimetre): there the cut is calmed over that much more of its length, up to an eighth of the way round on both sides.
  const wide = new Float64Array(DENSE).fill(1);
  if (rough > 0) {
    const size = raw.map((l) => (l ? Math.sqrt(Math.abs(areaOfFlat(l)) / Math.PI) : 0));
    for (let j = 0; j < DENSE; j++) {
      if (!raw[j]) continue;
      let a = j, b = j;
      for (let i = j - 1; i >= 0; i--) if (raw[i]) { a = i; break; }
      for (let i = j + 1; i < DENSE; i++) if (raw[i]) { b = i; break; }
      const cutAtZ = (i: number): number => (i === 0 ? z0 : i === DENSE - 1 ? z1 : zs[i]!); // (the end cuts were made a little inside the heights they are set at)
      const g = b > a ? (size[b]! - size[a]!) / Math.max(cutAtZ(b) - cutAtZ(a), 1e-12) : 0;
      wide[j] = Math.sqrt(1 + g * g);
    }
  }
  const fine = 8, ready = (j: number): Float64Array => (rough > 0 ? calmed(spread(raw[j]!, fine * MOST_POINTS, 0), Math.round((fine / 2) * Math.min(6, wide[j]!))) : raw[j]!);
  // (on a clean mesh the points are spread by how the line bends; a rough mesh's cut bends with its roughness, its points are spread evenly)
  const paces = new Map<Float64Array, Float64Array | null>(), pace = (line: Float64Array): Float64Array | null => { let p = paces.get(line); if (p === undefined) { p = rough > 0 ? null : paceOf(line); paces.set(line, p); } return p; };
  const most = Math.max(LEAST_POINTS, Math.min(MOST_POINTS, 4 * Math.round(longest / Math.max(k.detail, 1e-9) / 4))), tried: Float64Array[] = [];
  for (let i = 0; i < 10; i++) { const j = Math.round(((DENSE - 1) * (i + 0.5)) / 10); if (raw[j]) tried.push(ready(j)); }
  if (!tried.length) tried.push(ready(widest));
  let n = most;
  for (const c of COUNTS) {
    if (c >= most) break;
    let worst = 0;
    for (const line of tried) {
      const curve = curved(spread(line, c, 0, pace(line)), 6), dense = spread(line, 6 * c, 0, pace(line));
      for (let i = 0; i < 6 * c && worst <= tol; i++) worst = Math.max(worst, offLine(curve, i, 6, dense[2 * i]!, dense[2 * i + 1]!));
      if (worst > tol) break;
    }
    if (worst <= tol) { n = c; break; }
  }
  // matched points: the widest cut starts where it reaches furthest along x; every other cut starts where its points lie nearest those of the cut before it (the least way for the skin to go: no twist)
  const F = fine * n, rows: (Row | null)[] = raw.map(() => null);
  const place = (j: number, prev: Float64Array | null): void => {
    const line = ready(j), total = lengthOf(line), dense = spread(line, F, 0, pace(line));
    let best = 0, shift = 0;
    if (!prev) { for (let i = 1; i < F; i++) if (dense[2 * i]! > dense[2 * best]!) best = i; } else {
      const cost = (off: number): number => { let s = 0; for (let i = 0; i < n; i++) { const a = 2 * ((off + fine * i) % F); s += (dense[a]! - prev[2 * i]!) ** 2 + (dense[a + 1]! - prev[2 * i + 1]!) ** 2; } return s; };
      let least = Infinity;
      for (let off = 0; off < F; off++) { const c = cost(off); if (c < least) { least = c; best = off; } }
      const a = cost((best + F - 1) % F), b = cost((best + 1) % F), bend = a + b - 2 * least;
      if (bend > 1e-300) shift = Math.max(-0.5, Math.min(0.5, (a - b) / (2 * bend)));
    }
    const p = spread(line, n, ((best + shift) * total) / F, pace(line));
    // Where the surface lies down so far that a rough mesh's cut is mostly roughness (it shows over twice as large: `wide`), the cut's shape is not believed, only its size and its place, which
    // the roughness cancels out of: it takes the shape of the nearest cut towards the middle that can be believed, made as large as itself. In between the two are mixed.
    const own = spots[j]! > GRID / 8 && spots[j]! < GRID - GRID / 8 ? 1 : Math.max(0, Math.min(1, 2 - wide[j]! / 2)); // (1 up to twice, 0 from four times; towards an end only: in the middle a cut that grows fast is a shoulder or an arm, its shape its own)
    if (own < 1 && j !== widest) {
      const step = j > widest ? -1 : 1;
      let from = -1;
      for (let i = j + step; i !== widest + step; i += step) if (rows[i] && wide[i]! <= 2) { from = i; break; }
      if (from < 0) from = widest;
      const q = rows[from]!.p, a = areaOfFlat(p), b = areaOfFlat(q), scale = b > 0 && a > 0 ? Math.sqrt(a / b) : 1, cp = middleOf(p), cq = middleOf(q);
      for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) p[2 * i + c] = own * p[2 * i + c]! + (1 - own) * (cp[c]! + scale * (q[2 * i + c]! - cq[c]!));
    }
    rows[j] = { z: zs[j]!, at: spots[j]!, free: own, p };
  };
  place(widest, null);
  let last = widest;
  for (let j = widest + 1; j < DENSE; j++) if (raw[j]) { place(j, rows[last]!.p); last = j; }
  last = widest;
  for (let j = widest - 1; j >= 0; j--) if (raw[j]) { place(j, rows[last]!.p); last = j; }
  let got = rows.filter((r): r is Row => r !== null);
  const steep = steepOf(got, n); // (before the cuts are calmed along z, which takes the edge off a jump)
  // a rough mesh: the tracks calmed along z too (a parabola through two cuts on both sides; by the count of cuts, in which a rounded end runs straight)
  if (rough > 0 && got.length >= 7) {
    const c = [-3 / 35, 12 / 35, 17 / 35, 12 / 35, -3 / 35];
    got = got.map((r, j) => {
      if (j < 2 || j + 2 >= got.length) return r;
      const p = new Float64Array(2 * n);
      // (no point is moved further than roughness can have put it off: where an arm begins, its cut jumps out by tens of millimetres from one height to the next, and the parabola would swing out beyond it)
      const most = 4 * rough * Math.min(4, wide[rows.indexOf(r)] ?? 1);
      for (let i = 0; i < n; i++) {
        let x = 0, y = 0;
        for (let d = -2; d <= 2; d++) { x += c[d + 2]! * got[j + d]!.p[2 * i]!; y += c[d + 2]! * got[j + d]!.p[2 * i + 1]!; }
        const dx = x - r.p[2 * i]!, dy = y - r.p[2 * i + 1]!, far = Math.hypot(dx, dy), by = far > most ? most / far : 1;
        p[2 * i] = r.p[2 * i]! + by * dx; p[2 * i + 1] = r.p[2 * i + 1]! + by * dy;
      }
      return { z: r.z, at: r.at, free: r.free, p };
    });
  }
  return { frame: f, rows: got, ends: [z0, z1], held, n, steep, left: [got[0]!.z - lo, hi - got[got.length - 1]!.z] };
}

// ---------- the fewest sections that hold the shape ----------
/** The cuts kept as sections (their numbers in `rows`). It starts with the two ends; then, again and again, the stretch between two sections in which the skin through the sections kept so far
 * misses a cut by most is cut in two at its middle, until no cut is missed by more than `tol` or `most` are kept. A miss is measured across the surface (a cut's own plane overstates it where
 * the surface leans).
 * No stretch is left more than twice as long as the one beside it, so a cut in two goes on into the neighbours that have become too long. The app's loft (the kernel's smooth skin through
 * sketches) is another curve along z than `tessellate.ts` draws, and it swings out where a long stretch lies beside a short one: a bottle of 12 sections with stretches of 38, 18, 11, 3, 10 mm
 * came out of the kernel with 24 times its volume. Even stretches are not enough for the kernel as `interaction/history.ts` asks for it today (the same bottle with 16 graded sections: 3 times
 * its volume); with the loft step's `maxDegree` 2 the kernel's skin lies within 0.06 mm (mean) of this one on every part tried (`prototypes/mesh-cad/check-loft.ts --history`). */
/** How much the surface leans at each point of each cut: 1 where it stands straight up along z, less where it lies down. */
function leanOf(rows: Row[], n: number): Float64Array[] {
  const M = rows.length;
  return rows.map((r, j) => {
    const a = rows[Math.max(0, j - 1)]!, b = rows[Math.min(M - 1, j + 1)]!, h = Math.max(b.z - a.z, 1e-12), l = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const i0 = (i + n - 1) % n, i1 = (i + 1) % n, tx = r.p[2 * i1]! - r.p[2 * i0]!, ty = r.p[2 * i1 + 1]! - r.p[2 * i0 + 1]!, tl = Math.hypot(tx, ty) || 1;
      const g = (((b.p[2 * i]! - a.p[2 * i]!) * ty - (b.p[2 * i + 1]! - a.p[2 * i + 1]!) * tx) / tl) / h;
      l[i] = 1 / Math.sqrt(1 + g * g);
    }
    return l;
  });
}
function chosen(rows: Row[], n: number, tol: number, most: number): number[] {
  const M = rows.length, out = new Float64Array(2 * n), rowAt = new Map<number, number>();
  rows.forEach((r, j) => rowAt.set(r.at, j));
  const lean = leanOf(rows, n);
  /** `keep` (places, in order) with the stretch that starts at its number `i` cut in two, and after it every stretch that is now over twice as long as a neighbour; null when a middle has no cut. */
  const halved = (keep: number[], i: number): number[] | null => {
    const now = keep.slice(), todo = [now[i]!];
    while (todo.length) {
      const k = now.indexOf(todo.pop()!);
      if (k < 0 || k + 1 >= now.length) continue;
      const mid = (now[k]! + now[k + 1]!) / 2;
      if (!rowAt.has(mid)) return null;
      now.splice(k + 1, 0, mid);
      for (let j = Math.max(0, k - 1); j <= k + 2 && j + 1 < now.length; j++) {
        const g = now[j + 1]! - now[j]!, before = j > 0 ? now[j]! - now[j - 1]! : g, after = j + 2 < now.length ? now[j + 2]! - now[j + 1]! : g;
        if (g > 2 * Math.min(before, after)) todo.push(now[j]!);
      }
    }
    return now;
  };
  let keep = [0, GRID];
  const shut = new Set<number>(); // (stretches that cannot be cut: by the place they start at and their length)
  for (;;) {
    const sel = keep.map((q) => rows[rowAt.get(q)!]!), slope = slopesOf(sel), miss = new Float64Array(keep.length);
    for (let j = 1, k = 0; j + 1 < M; j++) {
      const r = rows[j]!;
      while (k + 2 < keep.length && keep[k + 1]! <= r.at) k++;
      if (keep[k] === r.at) continue;
      cutAt(sel, slope, r.z, out);
      let worst = 0;
      for (let i = 0; i < n; i++) { const d = offLine(r.p, i, 3, out[2 * i]!, out[2 * i + 1]!) * lean[j]![i]!; if (d > worst) worst = d; }
      if (worst > miss[k]!) miss[k] = worst;
    }
    let next: number[] | null = null;
    for (;;) {
      let at = -1, worst = tol;
      for (let k = 0; k + 1 < keep.length; k++) if (miss[k]! > worst && !shut.has(keep[k]! * (GRID + 1) + keep[k + 1]! - keep[k]!)) { worst = miss[k]!; at = k; }
      if (at < 0) break;
      next = halved(keep, at);
      if (next && next.length <= most) break;
      shut.add(keep[at]! * (GRID + 1) + keep[at + 1]! - keep[at]!); next = null;
    }
    if (!next) break;
    keep = next;
  }
  return keep.map((q) => rowAt.get(q)!);
}

// ---------- the skin moved into the middle of the mesh's surface ----------
interface Spots { n: number; /** each spot in the frame (x y z), and how much its surface stands up: 0 flat across z, 1 upright */ x: Float64Array; y: Float64Array; z: Float64Array; up: Float64Array }
/** `count` spots spread evenly over the mesh, in the frame. */
function spotsOf(m: Prepared, f: Frame, count: number): Spots {
  const s = samples(m, count, 7), n = s.tri.length, x = new Float64Array(n), y = new Float64Array(n), z = new Float64Array(n), up = new Float64Array(n), { P, T, tn, ta, vt, vtAt } = m;
  const g = new Float64Array(3);
  for (let i = 0; i < n; i++) {
    const t = s.tri[i]!, nx = tn[3 * t]!, ny = tn[3 * t + 1]!, nz = tn[3 * t + 2]!;
    let px = s.points[3 * i]!, py = s.points[3 * i + 1]!, pz = s.points[3 * i + 2]!;
    // A coarse mesh of a curved part has its corners on the true surface and its flats inside it. The spot is lifted to where the surface is by the corners' normals (half way to the mean of the
    // three planes that touch the surface at the corners: exact for a round). A corner's normal is taken over the triangles round it that face within 35 degrees of this one: not across a sharp edge.
    let sum = 0, h = 0;
    for (let c = 0; c < 3; c++) {
      const v = T[3 * t + c]!, a = 3 * v, b = 3 * T[3 * t + ((c + 1) % 3)]!, d = 3 * T[3 * t + ((c + 2) % 3)]!;
      g[0] = 0; g[1] = 0; g[2] = 0;
      for (let e = vtAt[v]!; e < vtAt[v + 1]!; e++) { const u = vt[e]!, ux = tn[3 * u]!, uy = tn[3 * u + 1]!, uz = tn[3 * u + 2]!; if (ux * nx + uy * ny + uz * nz > 0.82) { g[0]! += ta[u]! * ux; g[1]! += ta[u]! * uy; g[2]! += ta[u]! * uz; } }
      // the spot's share of this corner: the area of the triangle it makes with the other two, over the whole
      const ex = P[b]! - px, ey = P[b + 1]! - py, ez = P[b + 2]! - pz, fx = P[d]! - px, fy = P[d + 1]! - py, fz = P[d + 2]! - pz;
      const w = Math.abs((ey * fz - ez * fy) * nx + (ez * fx - ex * fz) * ny + (ex * fy - ey * fx) * nz);
      const along = g[0]! * nx + g[1]! * ny + g[2]! * nz;
      if (along > 1e-12) h += (w * ((P[a]! - px) * g[0]! + (P[a + 1]! - py) * g[1]! + (P[a + 2]! - pz) * g[2]!)) / along; // (how far along this triangle's normal the corner's plane lies over the spot)
      sum += w;
    }
    if (sum > 0) { const d = (0.5 * h) / sum; px += d * nx; py += d * ny; pz += d * nz; }
    const a = px - f.o[0], b = py - f.o[1], c = pz - f.o[2];
    x[i] = a * f.x[0] + b * f.x[1] + c * f.x[2]; y[i] = a * f.y[0] + b * f.y[1] + c * f.y[2]; z[i] = a * f.z[0] + b * f.z[1] + c * f.z[2];
    const across = nx * f.z[0] + ny * f.z[1] + nz * f.z[2];
    up[i] = Math.sqrt(Math.max(0, 1 - across * across));
  }
  return { n, x, y, z, up };
}
/** One round: every spot of the mesh is set against the skin's cut at its own height; how far it is off (in the cut's plane, times how upright the surface is there: about the true distance) is
 * shared among the four section points round it, and each point moves by the weighted mean of what it was handed. `move` 0: only measured. Gives back the root mean square distance (spots past
 * the flat ends count by their height over the end). */
function round(rows: Row[], n: number, s: Spots, move: number, hub: number): number {
  const slope = slopesOf(rows), cut = new Float64Array(2 * n), q = new Float64Array(2), part = { t: 0 }, K = rows.length;
  const num = rows.map(() => new Float64Array(2 * n)), den = rows.map(() => new Float64Array(n)), zA = rows[0]!.z, zB = rows[K - 1]!.z, PIECES = 6; // (its own count)
  let sum = 0, weight = 0;
  for (let e = 0; e < s.n; e++) {
    const x = s.x[e]!, y = s.y[e]!, z = s.z[e]!, up = s.up[e]!;
    if (z < zA || z > zB) { const d = (z < zA ? zA - z : z - zB) * Math.sqrt(1 - up * up); sum += d * d; weight++; continue; }
    const k = cutAt(rows, slope, z, cut, part);
    // the nearest straight piece of the cut, then the curve on that stretch and the ones beside it
    let best = Infinity, bi = 0;
    for (let i = 0; i < n; i++) {
      const a = 2 * i, b = 2 * ((i + 1) % n), ux = cut[b]! - cut[a]!, uy = cut[b + 1]! - cut[a + 1]!, t = Math.max(0, Math.min(1, ((x - cut[a]!) * ux + (y - cut[a + 1]!) * uy) / (ux * ux + uy * uy || 1)));
      const d = (cut[a]! + t * ux - x) ** 2 + (cut[a + 1]! + t * uy - y) ** 2;
      if (d < best) { best = d; bi = i; }
    }
    let near = Infinity, ni = bi, nt = 0, nx = 0, ny = 0, inside = false;
    for (let g = -1; g <= 1; g++) {
      const i1 = (bi + g + n) % n, i0 = (i1 + n - 1) % n, i2 = (i1 + 1) % n, i3 = (i1 + 2) % n;
      let ax = cut[2 * i1]!, ay = cut[2 * i1 + 1]!;
      for (let c = 1; c <= PIECES; c++) {
        if (c === PIECES) { q[0] = cut[2 * i2]!; q[1] = cut[2 * i2 + 1]!; } else around(cut[2 * i0]!, cut[2 * i0 + 1]!, cut[2 * i1]!, cut[2 * i1 + 1]!, cut[2 * i2]!, cut[2 * i2 + 1]!, cut[2 * i3]!, cut[2 * i3 + 1]!, c / PIECES, q);
        const ux = q[0]! - ax, uy = q[1]! - ay, t = Math.max(0, Math.min(1, ((x - ax) * ux + (y - ay) * uy) / (ux * ux + uy * uy || 1))), px = ax + t * ux, py = ay + t * uy, d = (px - x) ** 2 + (py - y) ** 2;
        if (d < near) { near = d; ni = i1; nt = (c - 1 + t) / PIECES; nx = px; ny = py; inside = ux * (y - py) - uy * (x - px) > 0; }
        ax = q[0]!; ay = q[1]!;
      }
    }
    const d = Math.sqrt(near) * up, end = Math.min(z - zA, zB - z);
    if (inside && end < d) { sum += end * end; weight++; continue; } // (a spot of a flat end that the roughness has put inside the skin: it is the end it lies near, not the wall)
    sum += d * d; weight++;
    if (!move) continue;
    const w = up * up * (d > hub ? hub / d : 1), rx = x - nx, ry = y - ny, j = (ni + 1) % n; // (far spots pull less: a lump, a stray piece)
    const w00 = w * (1 - part.t) * (1 - nt), w01 = w * (1 - part.t) * nt, w10 = w * part.t * (1 - nt), w11 = w * part.t * nt;
    num[k]![2 * ni]! += w00 * rx; num[k]![2 * ni + 1]! += w00 * ry; den[k]![ni]! += w00;
    num[k]![2 * j]! += w01 * rx; num[k]![2 * j + 1]! += w01 * ry; den[k]![j]! += w01;
    num[k + 1]![2 * ni]! += w10 * rx; num[k + 1]![2 * ni + 1]! += w10 * ry; den[k + 1]![ni]! += w10;
    num[k + 1]![2 * j]! += w11 * rx; num[k + 1]![2 * j + 1]! += w11 * ry; den[k + 1]![j]! += w11;
  }
  const was = move ? rows.map((row) => row.p.slice()) : [];
  // a point that few spots speak for (where the surface lies down: the small sections of a rounded end) moves by less: what it is handed counts against a fifth of what a point commonly gets
  let common = 0;
  if (move) { const all: number[] = []; for (const d of den) for (let i = 0; i < n; i++) all.push(d[i]!); all.sort((a, b) => a - b); common = all[all.length >> 1] ?? 0; }
  if (move) for (let r = 0; r < K; r++) for (let i = 0; i < n; i++) {
    const w = den[r]![i]! + 0.2 * common;
    if (den[r]![i]! <= 0.05) continue;
    // a point moves square to its section's line only (along it nothing is gained and the points would bunch), and no further in a round than half the way to its nearer neighbour
    const p = was[r]!, a = 2 * ((i + n - 1) % n), b = 2 * ((i + 1) % n), tx = p[b]! - p[a]!, ty = p[b + 1]! - p[a + 1]!, tl = Math.hypot(tx, ty);
    if (tl < 1e-12) continue;
    const most = 0.5 * Math.min(Math.hypot(p[2 * i]! - p[a]!, p[2 * i + 1]! - p[a + 1]!), Math.hypot(p[2 * i]! - p[b]!, p[2 * i + 1]! - p[b + 1]!));
    const d = Math.max(-most, Math.min(most, (move * rows[r]!.free * (num[r]![2 * i]! * ty - num[r]![2 * i + 1]! * tx)) / (w * tl)));
    rows[r]!.p[2 * i]! += (d * ty) / tl; rows[r]!.p[2 * i + 1]! -= (d * tx) / tl;
  }
  return Math.sqrt(sum / Math.max(1, weight));
}

/** Whether the closed line through the points crosses itself. */
function tangled(p: Float64Array): boolean {
  const n = p.length / 2, side = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  for (let i = 0; i < n; i++) {
    const a = 2 * i, b = 2 * ((i + 1) % n);
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const c = 2 * j, d = 2 * ((j + 1) % n);
      if (side(p[a]!, p[a + 1]!, p[b]!, p[b + 1]!, p[c]!, p[c + 1]!) * side(p[a]!, p[a + 1]!, p[b]!, p[b + 1]!, p[d]!, p[d + 1]!) < 0 && side(p[c]!, p[c + 1]!, p[d]!, p[d + 1]!, p[a]!, p[a + 1]!) * side(p[c]!, p[c + 1]!, p[d]!, p[d + 1]!, p[b]!, p[b + 1]!) < 0) return true;
    }
  }
  return false;
}

// ---------- the part the same as itself ----------
/** A way the part is the same as itself: in every cut's plane a point p goes to (a b; c d) p + (tx, ty), and with `flip` the heights are turned over between the two flat ends. */
interface Same { a: number; b: number; c: number; d: number; tx: number; ty: number; flip: boolean }
const mirrorAt = (phi: number, d: number, flip = false): Same => { const x = Math.cos(phi), y = Math.sin(phi); return { a: 1 - 2 * x * x, b: -2 * x * y, c: -2 * x * y, d: 1 - 2 * y * y, tx: 2 * d * x, ty: 2 * d * y, flip }; };
const turnAt = (angle: number, cx: number, cy: number, flip = false): Same => { const co = Math.cos(angle), si = Math.sin(angle); return { a: co, b: -si, c: si, d: co, tx: cx - co * cx + si * cy, ty: cy - si * cx - co * cy, flip }; };
/** First `g`, then `h`. */
const after = (h: Same, g: Same): Same => ({ a: h.a * g.a + h.b * g.c, b: h.a * g.b + h.b * g.d, c: h.c * g.a + h.d * g.c, d: h.c * g.b + h.d * g.d, tx: h.a * g.tx + h.b * g.ty + h.tx, ty: h.c * g.tx + h.d * g.ty + h.ty, flip: h.flip !== g.flip });
/** How far the cuts, moved as `g` says, stand from the cuts themselves: half of it is what making the part the same would move its surface by. Root mean square, and the most but for a hundredth
 * of the points. Only every `every`th cut is asked, and none whose own shape is not believed. */
function apart(rows: Row[], lines: Float64Array[], lean: Float64Array[], n: number, g: Same, every: number): { rms: number; worst: number } {
  const M = rows.length, all: number[] = [];
  let partner: Map<number, number> | null = null;
  if (g.flip) { partner = new Map(); rows.forEach((r, j) => partner!.set(r.at, j)); }
  let sum = 0;
  for (let j = 0; j < M; j += every) {
    const r = rows[j]!, to = partner ? partner.get(GRID - r.at) : j;
    if (r.free < 1 || to === undefined || rows[to]!.free < 1) continue;
    const q = lines[to]!, l = lean[j]!, lt = lean[to]!, N = q.length / 2, REACH = Math.min(N >> 1, 2 * PIECES);
    let last = 0;
    for (let i = 0; i < n; i++) {
      const x = g.a * r.p[2 * i]! + g.b * r.p[2 * i + 1]! + g.tx, y = g.c * r.p[2 * i]! + g.d * r.p[2 * i + 1]! + g.ty;
      // (the first point is set against the whole line, each next one against the pieces near where the one before it landed: the moved cut runs along the line)
      let best = Infinity, bi = 0;
      const from = i ? last - REACH : 0, upTo = i ? last + REACH : N - 1;
      for (let e = from; e <= upTo; e++) {
        const s = ((e % N) + N) % N, a = 2 * s, b = 2 * ((s + 1) % N), ux = q[b]! - q[a]!, uy = q[b + 1]! - q[a + 1]!, t = Math.max(0, Math.min(1, ((x - q[a]!) * ux + (y - q[a + 1]!) * uy) / (ux * ux + uy * uy || 1)));
        const d = (q[a]! + t * ux - x) ** 2 + (q[a + 1]! + t * uy - y) ** 2;
        if (d < best) { best = d; bi = s; }
      }
      last = bi;
      const d = Math.sqrt(best) * Math.min(l[i]!, lt[Math.floor(bi / PIECES)]!);
      sum += d * d; all.push(d);
    }
  }
  if (!all.length) return { rms: Infinity, worst: Infinity };
  all.sort((a, b) => a - b);
  return { rms: Math.sqrt(sum / all.length), worst: all[Math.min(all.length - 1, Math.floor(0.99 * all.length))]! };
}
/** One way looked at (`LoftFound.same`). */
interface Looked { kind: "mirror" | "turn" | "flip"; count: number; off: number; worst: number; on: boolean }
/** The ways the part is the same as itself, as far as its cuts show: across a plane along the spine (and a second one square to it), turned about the spine by a share of a full turn, turned
 * over end for end. Each holds when making the part so moves its surface by no more than `gate` (root mean square; and hardly anywhere by over three times that: a knob on one side only is not
 * noise). Gives back all the moves that follow from those found (the first: none), the middle they share, and the direction of the first plane. */
function sameOf(rows: Row[], n: number, gate: number, phi: number, looked: Looked[]): { moves: Same[]; c: [number, number]; along: number | null } {
  const lean = leanOf(rows, n), M = rows.length, every = Math.max(1, Math.floor(M / 24)), lines = rows.map((r) => curved(r.p, PIECES)); // (the cuts as the curves the skin has through them)
  let cx = 0, cy = 0, count = 0, reach = 0;
  for (const r of rows) { if (r.free < 1) continue; const c = middleOf(r.p); cx += c[0]; cy += c[1]; count++; }
  if (!count) return { moves: [], c: [0, 0], along: null };
  cx /= count; cy /= count;
  for (const r of rows) for (let i = 0; i < n; i++) reach = Math.max(reach, Math.hypot(r.p[2 * i]! - cx, r.p[2 * i + 1]! - cy));
  gate = Math.min(gate, 0.03 * reach); // (and never by more than a thirtieth of the part's reach from its spine: on a small rough part every way holds within the roughness, a twist and a corner go)
  const holds = (e: { rms: number; worst: number }): boolean => e.rms <= 2 * gate && e.worst <= 6 * gate;
  // (a way that holds much worse than one that holds already is not in the part but within the gate by chance: a small rough part is nearly a ball in every way)
  let least = Infinity;
  const note = (kind: Looked["kind"], turns: number, e: { rms: number; worst: number }): boolean => {
    const on = holds(e) && e.rms / 2 <= Math.max(2 * least, 0.6 * gate);
    looked.push({ kind, count: turns, off: e.rms / 2, worst: e.worst / 2, on });
    if (on) least = Math.min(least, e.rms / 2);
    return on;
  };
  /** `start` made better by small steps of its numbers (the steps halved when none helps). */
  const settled = (start: number[], steps: number[], make: (v: number[]) => Same): { v: number[]; e: { rms: number; worst: number } } => {
    let v = start.slice(), e = apart(rows, lines, lean, n, make(v), every);
    const s = steps.slice();
    for (let round = 0; round < 12; round++) {
      let moved = false;
      for (let i = 0; i < v.length; i++) for (const sign of [1, -1]) {
        const w = v.slice(); w[i] = w[i]! + sign * s[i]!;
        const f = apart(rows, lines, lean, n, make(w), every);
        if (f.rms < e.rms) { v = w; e = f; moved = true; break; }
      }
      if (!moved) for (let i = 0; i < s.length; i++) s[i] = s[i]! / 2;
    }
    return { v, e: apart(rows, lines, lean, n, make(v), 1) };
  };
  // across a plane: the direction the quick look gave (`acrossOf`), made better
  const moves: Same[] = [{ a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0, flip: false }];
  let first: Same | null = null, along: number | null = null, turns = 1;
  const near = 2 * Math.max(4 * gate, 0.008 * reach), start = apart(rows, lines, lean, n, mirrorAt(phi, Math.cos(phi) * cx + Math.sin(phi) * cy), every); // (`near`: worth making better)
  if (start.rms > 2 * near) note("mirror", 1, start); else {
    const m1 = settled([phi, Math.cos(phi) * cx + Math.sin(phi) * cy], [Math.PI / (2 * ACROSS), 0.01 * reach], (v) => mirrorAt(v[0]!, v[1]!));
    if (note("mirror", 1, m1.e)) {
      const p1 = m1.v[0]!, d1 = m1.v[1]!, x1 = Math.cos(p1), y1 = Math.sin(p1);
      first = mirrorAt(p1, d1); along = p1 + Math.PI / 2;
      // the middle: on the plane; where a second plane square to the first holds, where the two cross
      const side = cx * x1 + cy * y1 - d1; cx -= side * x1; cy -= side * y1;
      const m2 = settled([-y1 * cx + x1 * cy], [0.01 * reach], (v) => mirrorAt(p1 + Math.PI / 2, v[0]!));
      if (note("mirror", 2, m2.e)) { const to = m2.v[0]! - (-y1 * cx + x1 * cy); cx -= to * y1; cy += to * x1; turns = 2; }
    }
  }
  // turned about the spine: with two planes only the even counts are new, with one only the odd ones (an even count would make the second plane). The largest count that holds.
  const counts = first ? (turns === 2 ? [8, 6, 4] : [5, 3]) : [8, 6, 5, 4, 3, 2];
  const rough = counts.map((c) => apart(rows, lines, lean, n, turnAt((2 * Math.PI) / c, cx, cy), every).rms), nearest = Math.min(...rough);
  // (with no plane the middle is only about known: it is made better once, for the count that is nearest to holding, where one is near at all)
  if (!first && nearest <= near) { const c = counts[rough.indexOf(nearest)]!, t = settled([cx, cy], [0.01 * reach, 0.01 * reach], (v) => turnAt((2 * Math.PI) / c, v[0]!, v[1]!)); cx = t.v[0]!; cy = t.v[1]!; }
  for (let i = 0; i < counts.length; i++) {
    const c = counts[i]!;
    if (rough[i]! > 3 * nearest + 4 * gate) continue;
    if (note("turn", c, apart(rows, lines, lean, n, turnAt((2 * Math.PI) / c, cx, cy), 1))) { turns = c; break; }
  }
  for (let j = 1; j < turns; j++) moves.push(turnAt((2 * Math.PI * j) / turns, cx, cy));
  if (first) for (let j = 0; j < turns; j++) moves.push(after(moves[j]!, first));
  // end for end (the cuts are at the same places counted from both ends)
  const flip: Same = { a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0, flip: true };
  if (note("flip", 1, apart(rows, lines, lean, n, flip, 1))) for (let j = 0, all = moves.length; j < all; j++) moves.push(after(flip, moves[j]!));
  return { moves, c: [cx, cy], along };
}
const twoPlanes = (looked: Looked[]): boolean => looked.some((q) => q.kind === "mirror" && q.count === 2 && q.on);
/** The spots, and with them the spots moved in every way the part is the same as itself: a skin set into the middle of all of them is the same as itself too, and what the scan got wrong on
 * one side only is halved. `zSum`: the heights of the two flat ends, added. */
function spotsMoved(s: Spots, moves: Same[], zSum: number): Spots {
  const k = moves.length, n = s.n * k, x = new Float64Array(n), y = new Float64Array(n), z = new Float64Array(n), up = new Float64Array(n);
  for (let j = 0; j < k; j++) { const g = moves[j]!; for (let i = 0, o = j * s.n; i < s.n; i++, o++) { x[o] = g.a * s.x[i]! + g.b * s.y[i]! + g.tx; y[o] = g.c * s.x[i]! + g.d * s.y[i]! + g.ty; z[o] = g.flip ? zSum - s.z[i]! : s.z[i]!; up[o] = s.up[i]!; } }
  return { n, x, y, z, up };
}

/** A better direction for the spine than the frame's z, where the part shows one a little off it (between a sixtieth of a degree and three degrees), else null. Two things show it:
 * - flat ends: the spine stands square on them (a skin has flat ends; cut askew, a flat end comes as a wedge that wants many sections);
 * - the middles of the cuts (of their areas): a part that is the same on both sides of a plane has them on the plane, one turned about its spine has them on the spine. Cut a degree askew the
 *   cuts do not show that the part is so (a turn about a spine a degree off moves the ends of a handle of 100 mm by nearly a millimetre).
 * Each is believed as far as it can be wrong: a flat end by its own roughness over its width, the line through the middles by how far they lie off it over the part's length (a bent spine is
 * no line). They are asked along two directions apart, across the plane the part is most nearly the same on both sides of (`phi`) and along it, since the middles of a part with one such
 * plane lie in it on a bent line. The better of the two is taken where it is better than what the part's own directions are known to (half a degree). */
function straighter(m: Prepared, f: Frame, c: Cuts, phi: number): { z: V3; /** the flat ends say so */ flat: boolean } | null {
  // each cut that is believed: its middle, its height, its area, and how its area is spread about its middle (x x, x y, y y)
  const rows = c.rows, mids: number[][] = [];
  for (const r of rows) {
    if (r.free < 1) continue;
    const n = r.p.length / 2;
    let a = 0, x = 0, y = 0, xx = 0, xy = 0, yy = 0;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const x0 = r.p[2 * j]!, y0 = r.p[2 * j + 1]!, x1 = r.p[2 * i]!, y1 = r.p[2 * i + 1]!, w = x0 * y1 - x1 * y0;
      a += w; x += w * (x0 + x1); y += w * (y0 + y1); xx += w * (x0 * x0 + x0 * x1 + x1 * x1); yy += w * (y0 * y0 + y0 * y1 + y1 * y1); xy += w * (x0 * y1 + 2 * x0 * y0 + 2 * x1 * y1 + x1 * y0);
    }
    if (!(Math.abs(a) > 1e-12)) continue;
    const A = a / 2, mx = x / (3 * a), my = y / (3 * a);
    mids.push([mx, my, r.z, A, xx / 12 - A * mx * mx, xy / 24 - A * mx * my, yy / 12 - A * my * my]);
  }
  if (mids.length < 8) return null;
  // the flat ends: the triangles beyond the end cuts that face along the spine; their mean direction, how rough they are, how wide
  const { nt, tc, ta, tn } = m, KNOWN = 0.01;
  let widest = 0;
  for (const q of mids) widest = Math.max(widest, Math.abs(q[3]!));
  let nx = 0, ny = 0, nz = 0, wide = 0, flatArea = 0, rough2 = 0;
  for (const side of [0, 1]) {
    const zc = c.ends[side]!, cut = Math.abs(areaOfFlat(rows[side ? rows.length - 1 : 0]!.p));
    let ax = 0, ay = 0, az = 0, area = 0, h1 = 0, h2 = 0;
    for (let t = 0; t < nt; t++) {
      const qx = tc[3 * t]! - f.o[0], qy = tc[3 * t + 1]! - f.o[1], qz = tc[3 * t + 2]! - f.o[2], h = qx * f.z[0] + qy * f.z[1] + qz * f.z[2];
      if (side ? h <= zc : h >= zc) continue;
      const along = tn[3 * t]! * f.z[0] + tn[3 * t + 1]! * f.z[1] + tn[3 * t + 2]! * f.z[2];
      if ((side ? along : -along) < 0.9) continue;
      const w = ta[t]!, sign = side ? 1 : -1;
      ax += sign * w * (tn[3 * t]! * f.x[0] + tn[3 * t + 1]! * f.x[1] + tn[3 * t + 2]! * f.x[2]); ay += sign * w * (tn[3 * t]! * f.y[0] + tn[3 * t + 1]! * f.y[1] + tn[3 * t + 2]! * f.y[2]); az += sign * w * along;
      area += w; h1 += w * h; h2 += w * h * h;
    }
    if (!(area > 0.6 * cut) || !(cut > 0.03 * widest)) continue; // (not a flat end: a rounded one, one with a step in it, the tip of a point)
    nx += ax; ny += ay; nz += az; flatArea += area; wide = Math.max(wide, Math.sqrt(cut)); rough2 += h2 - (h1 * h1) / area;
  }
  const flatOff = flatArea > 0 && wide > 0 ? (1.5 * Math.sqrt(Math.max(0, rough2) / flatArea)) / wide : Infinity;
  // Along each of the two directions: what the middles say, and how far that can be wrong. Cut askew by a small angle e along x, a part with a straight spine has its cuts' middles not at
  // e times the height but at e (h + I'(h) / A(h)), I the spread of the cut's area along x and I' how fast it grows with the height: where the part tapers the cut reaches further up on one
  // side than on the other (for a ball, whose every direction is a spine, that is nothing at all heights). So the middles are set against that, not against the height.
  const lean: [number, number] = [0, 0], N = mids.length;
  for (let d = 0; d < 2; d++) {
    const ux = d ? -Math.sin(phi) : Math.cos(phi), uy = d ? Math.cos(phi) : Math.sin(phi);
    const spreadAt = mids.map((q) => q[4]! * ux * ux + 2 * q[5]! * ux * uy + q[6]! * uy * uy), at = new Float64Array(N), v = new Float64Array(N);
    let mu = 0, ma = 0, lo = Infinity, hi = -Infinity;
    for (let i = 0; i < N; i++) {
      // (how fast the spread grows: the slope of the line through it at three cuts on both sides)
      let sz = 0, ss = 0, count = 0, zz = 0, zs = 0;
      for (let j = Math.max(0, i - 3); j <= Math.min(N - 1, i + 3); j++) { sz += mids[j]![2]!; ss += spreadAt[j]!; count++; }
      for (let j = Math.max(0, i - 3); j <= Math.min(N - 1, i + 3); j++) { zz += (mids[j]![2]! - sz / count) ** 2; zs += (mids[j]![2]! - sz / count) * (spreadAt[j]! - ss / count); }
      at[i] = mids[i]![2]! + (zz > 1e-12 ? zs / zz : 0) / mids[i]![3]!; v[i] = mids[i]![0]! * ux + mids[i]![1]! * uy;
      mu += v[i]! / N; ma += at[i]! / N; lo = Math.min(lo, at[i]!); hi = Math.max(hi, at[i]!);
    }
    let zz = 0, zu = 0, uu = 0;
    for (let i = 0; i < N; i++) { zz += (at[i]! - ma) ** 2; zu += (at[i]! - ma) * (v[i]! - mu); uu += (v[i]! - mu) ** 2; }
    const g = zz > 1e-12 ? zu / zz : 0, lineOff = hi - lo > 1e-9 ? (1.5 * Math.sqrt(Math.max(0, uu - g * zu) / N)) / (hi - lo) : Infinity;
    const flatLean = flatArea > 0 && nz > 0 ? (nx * ux + ny * uy) / nz : 0;
    // The two are weighed by how far each can be wrong, with what is known beforehand (no lean, as sure as the part's own directions are found: half a degree). Where flat ends and the
    // middles say different things the part leans over its ends (a sheared one): the ends are followed, since the skin's ends are flat across the spine.
    const sheared = flatOff < Infinity && Math.abs(flatLean - g) > 3 * (flatOff + lineOff), wf = flatOff < Infinity ? 1 / Math.max(flatOff, 1e-6) ** 2 : 0, wl = sheared || lineOff === Infinity ? 0 : 1 / Math.max(lineOff, 1e-6) ** 2;
    const by = (wf * flatLean + wl * g) / (wf + wl + 1 / (KNOWN * KNOWN));
    lean[0] += by * ux; lean[1] += by * uy;
  }
  const all = Math.hypot(lean[0], lean[1]);
  if (all < 3e-4 || all > 0.05) return null;
  return { z: unit([f.z[0] + lean[0] * f.x[0] + lean[1] * f.y[0], f.z[1] + lean[0] * f.x[1] + lean[1] * f.y[1], f.z[2] + lean[0] * f.x[2] + lean[1] * f.y[2]]), flat: flatOff < KNOWN / 2 };
}
/** The direction (an angle in the cuts' plane) across which the cuts are most nearly the same on both sides, through their common middle: a quick look. */
function acrossOf(rows: Row[], n: number): number {
  const lean = leanOf(rows, n), every = Math.max(1, Math.floor(rows.length / 12)), lines = rows.map((r, j) => (j % every === 0 ? curved(r.p, PIECES) : r.p));
  let cx = 0, cy = 0, count = 0, phi = 0, least = Infinity;
  for (const r of rows) { if (r.free < 1) continue; const c = middleOf(r.p); cx += c[0]; cy += c[1]; count++; }
  if (!count) return 0;
  cx /= count; cy /= count;
  for (let i = 0; i < ACROSS; i++) { const a = (Math.PI * i) / ACROSS, e = apart(rows, lines, lean, n, mirrorAt(a, Math.cos(a) * cx + Math.sin(a) * cy), every).rms; if (e < least) { least = e; phi = a; } }
  return phi;
}

// ---------- the whole ----------
/** The directions a spine is tried along: the part's own three, then the three its surface is spread along (longest first) where they differ. Each with an x y to draw in. */
function spines(m: Prepared): Frame[] {
  const f = mainFrame(m), c: V3 = [0, 0, 0], out: Frame[] = [];
  for (let t = 0; t < m.nt; t++) for (let j = 0; j < 3; j++) c[j] = c[j]! + (m.ta[t]! * m.tc[3 * t + j]!) / Math.max(m.area, 1e-300);
  const add = (z: V3, x: V3): void => {
    if (out.some((g) => Math.abs(dot(g.z, z)) > 0.995)) return;
    const xs = unit(sub(x, mul(z, dot(x, z))));
    out.push({ o: [c[0], c[1], c[2]], x: xs, y: cross(z, xs), z });
  };
  add(f.z, f.x); add(f.x, f.y); add(f.y, f.z);
  const S = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let t = 0; t < m.nt; t++) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) S[a]![b]! += m.ta[t]! * (m.tc[3 * t + a]! - c[a]!) * (m.tc[3 * t + b]! - c[b]!);
  const e = eigen3(S);
  if (e.length === 3) for (const i of [2, 1, 0]) { const z = unit(e[i]!.vec); add(z, Math.abs(dot(z, f.x)) < 0.9 ? f.x : square(z)); }
  return out;
}

/** What `loftOf` found, with the reasons. `why` (one word): "ok"; "empty" (no mesh); "loops" (no direction whose cuts are one closed line over 90% of the height: a hole through, a branch);
 * "steep" (along every such direction a cut jumps from one height to the next, by over `STEEP` times the step: an arm across, a flat shoulder; `steep` says by how much);
 * "far" (the best skin stands further from the mesh than allowed: its p95 over 3 `within` + 1% of the size). `fit`: the skin against the mesh, when one was made. */
export interface LoftFound { recipe: Recipe | null; fit: Fit | null; why: "ok" | "empty" | "loops" | "steep" | "far"; /** how much of the part's height the skin's flat end leaves off at its first and its last section, mm (a flat end: about nothing; a rounded one: what is cut off it) */ left: [number, number]; /** the directions tried: the share of the height whose cuts were one line, and how far the skin was off (root mean square, mm; -1: not made) */ tried: { z: V3; held: number; off: number }[];
  /** the ways the part was looked at for being the same as itself: across a plane along the spine (`count` 1: the first, 2: the one square to it), turned about the spine (`count` times in a
   * full turn), turned end for end. `off`, `worst`: how far making it so moves the surface (root mean square; at most, but for a hundredth), mm. `on`: it was made so. */
  same: Looked[];
  /** the fastest a cut grows from one height to the next (`steepOf`), mm a mm */ steep: number }

/** The part as a smooth skin, with how it was come by. `k`: the knobs with their defaults filled in (`knobs.ts` `resolved`). */
export function loftFound(m: Prepared, k: Knobs): LoftFound {
  const found: LoftFound = { recipe: null, fit: null, why: "empty", left: [0, 0], tried: [], same: [], steep: 0 };
  if (m.nt < 4 || !(m.size > 0)) return found;
  found.why = "loops";
  // `rough`: the mesh's roughness where it counts against the tolerance (then the cuts are calmed, and the roughness is not taken for shape that wants more sections)
  const within = Math.max(k.within, 1e-6), rough = m.noise > 0.1 * within ? m.noise : 0;
  const tol = 0.5 * within + 1.5 * rough; // (what a section or a point left out may cost; measured: half the sections of 0.2 `within` at the same distance from the true part)
  let steep = 0;
  const made: { f: Frame; rows: Row[]; cuts: Cuts; n: number; off: number; left: [number, number] }[] = [];
  for (const f of spines(m)) {
    // a quick look first: a direction whose cuts are not one line is not cut 72 times
    let lo = Infinity, hi = -Infinity, ok = 0;
    for (let v = 0; v < m.nv; v++) { const h = (m.P[3 * v]! - f.o[0]) * f.z[0] + (m.P[3 * v + 1]! - f.o[1]) * f.z[1] + (m.P[3 * v + 2]! - f.o[2]) * f.z[2]; if (h < lo) lo = h; if (h > hi) hi = h; }
    const LOOKS = 11, small = Math.max(k.detail * k.detail, 1e-6 * (hi - lo) ** 2);
    for (let i = 0; i < LOOKS; i++) if (oneLoop(m, f, lo + ((hi - lo) * (i + 0.5)) / LOOKS, small)) ok++;
    if (ok < LOOKS - 1) { found.tried.push({ z: f.z, held: ok / LOOKS, off: -1 }); continue; }
    const cuts = cutsAlong(m, f, k, rough, tol);
    if (!cuts || !cuts.rows.length) { found.tried.push({ z: f.z, held: cuts ? cuts.held : 0, off: -1 }); continue; }
    if (cuts.steep > STEEP) { steep = Math.max(steep, cuts.steep); found.tried.push({ z: f.z, held: cuts.held, off: -1 }); continue; } // (an arm, a shoulder: no part for a skin along this direction)
    const keep = chosen(cuts.rows, cuts.n, tol, MOST_SECTIONS);
    const rows = keep.map((j) => ({ z: cuts.rows[j]!.z, at: cuts.rows[j]!.at, free: cuts.rows[j]!.free, p: cuts.rows[j]!.p.slice() }));
    const off = round(rows, cuts.n, spotsOf(m, f, 1500), 0, Infinity);
    found.tried.push({ z: f.z, held: cuts.held, off });
    made.push({ f, rows, cuts, n: cuts.n, off, left: cuts.left });
  }
  if (!made.length) { if (steep > 0) { found.why = "steep"; found.steep = steep; } return found; }
  made.sort((a, b) => a.off * (1 + 0.01 * a.rows.length) - b.off * (1 + 0.01 * b.rows.length)); // (the nearer skin; between two as near, the one of fewer sections)
  found.why = "far";
  for (const c of made.slice(0, 2)) {
    // The ways the part is the same as itself. And where its flat ends or the middles of its cuts show a spine a little off the direction cut along, it is cut again square to that: kept when
    // the flat ends say so (a skin's ends are flat across its spine), or when the part is then the same as itself in more ways, or more nearly (the middles of a bent part lie on no line).
    const none = { moves: [] as Same[], c: [0, 0] as [number, number], along: null as number | null }, gate = Math.max(3 * m.noise, GATE * within); // (a clean mesh: only what costs next to nothing)
    const phi = acrossOf(c.cuts.rows, c.n), sum = (l: Looked[]): number => l.reduce((t, q) => t + (q.on ? q.off : 0), 0);
    const seen = (f: Frame, cuts: Cuts): { f: Frame; cuts: Cuts; looked: Looked[]; same: typeof none } => { const looked: Looked[] = []; return { f, cuts, looked, same: k.mirror ? sameOf(cuts.rows, cuts.n, gate, phi, looked) : none }; };
    let now = seen(c.f, c.cuts), trial = now;
    for (let pass = 0; pass < 3; pass++) { // (a step is as sure as the cuts it was read from were square: the second is surer than the first)
      const spine = straighter(m, trial.f, trial.cuts, phi);
      if (!spine || (!spine.flat && !trial.looked.some((q) => q.off <= Math.max(4 * gate, 0.004 * m.size)))) break; // (no step to take; or nothing the part is nearly the same in, that a step could bring out)
      const z = spine.z, xs = unit(sub(trial.f.x, mul(z, dot(trial.f.x, z)))), f: Frame = { o: trial.f.o, x: xs, y: cross(z, xs), z }, cuts = cutsAlong(m, f, k, rough, tol);
      if (!cuts || !cuts.rows.length) break;
      trial = seen(f, cuts);
      if (spine.flat || trial.same.moves.length > now.same.moves.length || (trial.same.moves.length === now.same.moves.length && now.same.moves.length > 1 && sum(trial.looked) < sum(now.looked))) now = trial;
      else if (pass > 0 || !trial.looked.some((q) => q.off <= 2 * gate)) break; // (nothing gained, and nothing near)
    }
    const looked = now.looked, same = now.same;
    if (now.cuts !== c.cuts) {
      const cuts = now.cuts, keep = chosen(cuts.rows, cuts.n, tol, MOST_SECTIONS);
      c.f = now.f; c.cuts = cuts; c.n = cuts.n; c.left = cuts.left; c.rows = keep.map((j) => ({ z: cuts.rows[j]!.z, at: cuts.rows[j]!.at, free: cuts.rows[j]!.free, p: cuts.rows[j]!.p.slice() }));
    }
    const ask = Math.max(4000, Math.min(12000, 12 * c.rows.length * c.n)), hub = 3 * within + 0.01 * m.size;
    const spots = same.moves.length > 1 ? spotsMoved(spotsOf(m, c.f, Math.max(1500, Math.round((1.5 * ask) / same.moves.length))), same.moves, c.rows[0]!.z + c.rows[c.rows.length - 1]!.z) : spotsOf(m, c.f, ask);
    let best: Float64Array[] = c.rows.map((r) => r.p.slice()), least = Infinity;
    for (let r = 0; r <= ROUNDS; r++) {
      const was = c.rows.map((row) => row.p.slice()), off = round(c.rows, c.n, spots, r < ROUNDS ? 1 : 0, hub); // (a round measures the skin as it was, then moves it)
      if (off >= least * 0.98) break;
      least = off; best = was;
    }
    // a section whose line crosses itself cannot be drawn: it is calmed until it does not, or left out (the app's loft refuses such a sketch)
    let rows = c.rows.map((r, j) => ({ z: r.z, at: r.at, free: r.free, p: best[j]! }));
    for (const r of rows) for (let h = 1; h <= c.n / 8 && tangled(r.p); h++) r.p = calmed(r.p, h);
    // (nor can one that goes round next to no area, the cut through the very tip of a needle: left out too)
    rows = rows.filter((r) => !tangled(r.p) && areaOfFlat(r.p) > 1e-8 * m.size * m.size);
    if (rows.length < 2) continue;
    c.rows = rows; best = rows.map((r) => r.p);
    // The frame: on the spine at the first section. A part that is the same as itself is drawn about the middle its moves share, its x along the first plane (of two planes square to each
    // other: along the one nearer the x it had).
    const z0 = c.rows[0]!.z, whole = same.moves.length > 1, turn = same.along === null ? 0 : same.along - (Math.PI / (twoPlanes(looked) ? 2 : 1)) * Math.round(same.along / (Math.PI / (twoPlanes(looked) ? 2 : 1)));
    const ox = whole ? same.c[0] : 0, oy = whole ? same.c[1] : 0, co = Math.cos(turn), si = Math.sin(turn), fx = c.f.x, fy = c.f.y, fz = c.f.z;
    const x: V3 = [co * fx[0] + si * fy[0], co * fx[1] + si * fy[1], co * fx[2] + si * fy[2]];
    const frame: Frame = { o: [c.f.o[0] + z0 * fz[0] + ox * fx[0] + oy * fy[0], c.f.o[1] + z0 * fz[1] + ox * fx[1] + oy * fy[1], c.f.o[2] + z0 * fz[2] + ox * fx[2] + oy * fy[2]], x, y: cross(fz, x), z: fz };
    const recipe: Recipe = { kind: "loft", frame, sections: c.rows.map((r, j) => ({ z: r.z - z0, points: Array.from({ length: c.n }, (_, i) => { const px = best[j]![2 * i]! - ox, py = best[j]![2 * i + 1]! - oy; return [co * px + si * py, co * py - si * px] as V2; }) })) };
    if (faultOf(recipe)) continue; // (sections that cannot be drawn after all: two points in one place, heights that do not rise)
    const fit = fitOf(m, prepared(tessellate(recipe, Math.max(0.02, 0.25 * within, 0.0005 * m.size))), within, 3000);
    if (!found.fit || fit.p95 < found.fit.p95) found.fit = fit;
    if (fit.p95 <= 3 * within + 0.01 * m.size) { found.fit = fit; found.recipe = recipe; found.left = c.left; found.same = looked; found.steep = c.cuts.steep; found.why = "ok"; return found; }
  }
  return found;
}

/** The part as a smooth skin through cross-sections (`Recipe` `loft`), or null when it is not one: no direction along which every cut (over 90% of the height at least) is one closed line,
 * or the cuts jump where an arm or a flat shoulder begins, or the best skin stands further from the mesh than 3 `within` + 1% of the part's size at its p95. `k`: the knobs with their defaults filled in. */
export function loftOf(m: Prepared, k: Knobs): Recipe | null {
  return loftFound(m, k).recipe;
}

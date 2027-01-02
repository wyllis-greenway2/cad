// Views to 3D model (`dec_scan_views`): straight-on views of one object into one solid. Pure: masks in, triangles out.
// The object is what every view's outline allows. An outline says nothing about the cross-section, so it is rounded by a dial: each
// stretch of the front outline against each stretch of the side outline, from a box to an ellipse. The depth readings add surface detail.
// With a top picture the three outlines shape it (`byOutlines`): no fitted sheets, no carving by depth readings, hardly any rounding.
// Axes: X right as seen from the front, Y from the front (0) to the back, Z up from 0. Millimetres.

import { decimate } from "../../compiler/meshrepair.ts";
import { project, type Look } from "./project.ts";
import { finerOf, type Heights } from "./cut.ts";
import { ringsOf, loft } from "./turned.ts";
import { sheetsOf } from "./fitted.ts";

/** One view, cut to the object's box: which pixels are object, and what stands out on it (shares of the picture's height), if read. */
export interface View { mask: Uint8Array; w: number; h: number; /** Impression's whole surface of the object, over the box on a grid of its own */ relief: Heights | null; /** the depth reading's broad shape, 0 farthest to 1 nearest (`nearOf`) */ near?: Float32Array | null; /** a line drawing */ drawn?: boolean }
/** The six views: the back as seen from behind; the other side from across from the side; the top with the front at its picture's foot, the
 *  bottom with the front at its picture's head. */
export interface Job {
  front: View; side: View; back: View | null; other: View | null; top: View | null; bottom: View | null;
  /** mm */ height: number;
  /** the object's front is at the right of the side picture */ flip: boolean;
  /** 0 a box's cross-section, 1 an ellipse's; null: not set by the person (`usual`; a turned part is round, its end blocks square) */ round: number | null;
  /** how deep the surface detail stands, mm (Impression's "Depth") */ deep: number;
  /** Impression's "Smooth all", 0 to 1 */ smooth?: number;
}
export interface Made { positions: Float32Array; triangles: Uint32Array; width: number; depth: number; /** the rounding used */ round: number; /** how far the back's, the other side's and the top's or bottom's proportions are from the others', as a share */ apart: { back: number; side: number; ends: number } }

// A depth reading may shape the solid only so far into what the outlines allow: front to back, this share of the side outline's length at
// that height; sideways, down to this share of the front outline's half width. (Unbounded, two right-looking readings took a headdress away.)
const INTO = 0.55, NARROWEST = 0.6;
// the reach of the blend of a ridge, as a share of the half thickness there at full Rounding; and how far behind the side outline's front a
// front reading may cut, as a multiple of the front outline's width there (a face is not deeper than it is wide)
const BLEND = 0.75, DEEPER = 1;
// mm over which two of the fitted sheets' surfaces are sewn where they cross; and, as a share of the height, the reach of the rounded join where
// what the front and back sheets leave meets what the flanks leave (the only rounding a fitted solid gets unless the person asks for more)
const SEW = 2.5, SEAM_REACH = 0.03;
// where the sheets empty a line of sight of the front picture's outline, how much of it is given back (mm), and how small a patch of such
// lines is left alone (cells either way: a single row would come back as a stray rod)
const GIVEN = 5, PATCH = 5;
// rounds of smoothing along the seams between sheets
const SEAM_ROUNDS = 10;
/** the rounding of a part that is not turned, unless the person says */
export const USUAL_ROUND = 0.6;
// the rounding with a top picture, unless the person says: three outlines give the cross-sections, and rounding would take from them
const OUTLINES_ROUND = 0.01;
// cells along the longest side (more for fitted sheets, whose detail is in the field), and the most triangles kept
const CELLS = 280, SHEET_CELLS = 340, TRIANGLES = 100_000;
// (how far the Impression's surfaces stand on the block, as a multiple of "Depth": the block's rounding takes some of it from the eye)
const STAND = 1.3; // (more, and two edits of one scan no longer fit the browser's own copy of the project)

/** The squared distance from each point to the nearest one where `is` (Felzenszwalb's two passes). */
function squared(mask: Uint8Array, w: number, h: number, is: number): Float64Array {
  const BIG = 1e12, out = new Float64Array(w * h).map((_, i) => (mask[i] === is ? 0 : BIG));
  const n = Math.max(w, h), f = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  const line = (start: number, stride: number, length: number): void => {
    for (let q = 0; q < length; q++) f[q] = out[start + q * stride]!;
    let k = 0; v[0] = 0; z[0] = -BIG; z[1] = BIG;
    for (let q = 1; q < length; q++) {
      let s = (f[q]! + q * q - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!);
      while (s <= z[k]!) { k--; s = (f[q]! + q * q - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!); }
      v[++k] = q; z[k] = s; z[k + 1] = BIG;
    }
    k = 0;
    for (let q = 0; q < length; q++) { while (z[k + 1]! < q) k++; out[start + q * stride] = (q - v[k]!) * (q - v[k]!) + f[v[k]!]!; }
  };
  for (let x = 0; x < w; x++) line(x, w, h);
  for (let y = 0; y < h; y++) line(y * w, 1, w);
  return out;
}

/** A view's signed distance (pixels, positive inside), read at any place; outside its box it goes on falling. */
function distances({ mask, w, h }: View): (u: number, v: number) => number {
  // (a ring of background round the box, so that the outline is an edge where it touches the box)
  const pw = w + 2, ph = h + 2, padded = new Uint8Array(pw * ph);
  for (let y = 0; y < h; y++) padded.set(mask.subarray(y * w, (y + 1) * w), (y + 1) * pw + 1);
  const out = squared(padded, pw, ph, 0), ins = squared(padded, pw, ph, 1);
  const d = Float32Array.from(padded, (m, i) => (m ? Math.sqrt(out[i]!) - 0.5 : 0.5 - Math.sqrt(ins[i]!)));
  return (u, v) => {
    const x = u + 1, y = v + 1, cx = Math.min(pw - 1.001, Math.max(0, x)), cy = Math.min(ph - 1.001, Math.max(0, y));
    const x0 = Math.floor(cx), y0 = Math.floor(cy), fx = cx - x0, fy = cy - y0, at = y0 * pw + x0;
    return (d[at]! * (1 - fx) + d[at + 1]! * fx) * (1 - fy) + (d[at + pw]! * (1 - fx) + d[at + pw + 1]! * fx) * fy - Math.hypot(x - cx, y - cy);
  };
}

/** The unbroken stretches of each row of a view, as middle and half width in pixels. */
function runs({ mask, w, h }: View): [number, number][][] {
  return Array.from({ length: h }, (_, y) => {
    const out: [number, number][] = [];
    for (let x = 0, from = -1; x <= w; x++) {
      const on = x < w && mask[y * w + x] === 1;
      if (on && from < 0) from = x;
      if (!on && from >= 0) { out.push([(from + x) / 2, (x - from) / 2]); from = -1; }
    }
    return out;
  });
}
/** Where `u` lies in the nearest stretch: from its middle as a share of its half width, and that half width. */
function within(row: [number, number][], u: number): [number, number] {
  let best: [number, number] = [9, 1], near = Infinity;
  for (const [c, r] of row) {
    const off = Math.abs(u - c) - r;
    if (off < near) { near = off; best = [Math.abs(u - c) / r, r]; }
  }
  return best;
}

/** A depth reading tied to millimetres. `reach[row]` is where the other view's outline ends on the side the camera is on, growing towards
 *  the camera (NaN: the row says nothing). One straight line over all the rows says how many mm a step of the reading is; each row is then
 *  moved so that its nearest place lands on the outline, so that the reading only shapes within the outlines and never cuts into one.
 *  Null: too few rows, or the reading says nothing. */
function tied({ mask, w, h, near }: View, reach: (row: number) => number): ((d: number, row: number) => number) | null {
  if (!near) return null;
  const top = new Float64Array(h).fill(NaN), end = new Float64Array(h).fill(NaN);
  for (let y = 0; y < h; y++) {
    const row: number[] = [];
    for (let x = 0; x < w; x++) if (mask[y * w + x]) row.push(near[y * w + x]!);
    const to = reach(y);
    if (row.length < 3 || Number.isNaN(to)) continue;
    row.sort((a, b) => a - b);
    top[y] = row[Math.floor(row.length * 0.96)]!; end[y] = to;
  }
  const rows = [...top.keys()].filter((y) => !Number.isNaN(top[y]!));
  if (rows.length < 8) return null;
  const mean = (of: Float64Array): number => rows.reduce((s, y) => s + of[y]!, 0) / rows.length, md = mean(top), mv = mean(end);
  let dd = 0, dv = 0;
  for (const y of rows) { dd += (top[y]! - md) ** 2; dv += (top[y]! - md) * (end[y]! - mv); }
  if (!(dd > 1e-9) || !(dv > 0)) return null;
  const slope = dv / dd, moved = new Float64Array(h).map((_, y) => (Number.isNaN(top[y]!) ? 0 : end[y]! - slope * top[y]!));
  // (a row that says nothing takes the nearest one's)
  for (let y = 0, last = moved[rows[0]!]!; y < h; y++) { if (Number.isNaN(top[y]!)) moved[y] = last; else last = moved[y]!; }
  // (from row to row the moves jump, which would ring the solid with ridges: the most of the rows about, then their mean, which is smooth and
  // never less than the row's own)
  const reachOver = Math.max(2, Math.round(h / 30)), about = (from: Float64Array, of: (list: Float64Array) => number): Float64Array => from.map((_, y) => of(from.subarray(Math.max(0, y - reachOver), Math.min(h, y + reachOver + 1))));
  const smooth = about(about(moved, (l) => l.reduce((a, b) => Math.max(a, b), -Infinity)), (l) => l.reduce((a, b) => a + b, 0) / l.length);
  return (d, row) => slope * d + smooth[Math.min(h - 1, Math.max(0, Math.round(row)))]!;
}

/** A view's depth reading at a place (pixels of its box), taken from the nearest object pixel of the row when off the object. */
function reading({ mask, w, h, near }: View): (u: number, v: number) => number {
  const filled = near!.slice();
  for (let y = 0; y < h; y++) {
    let last = -1;
    for (let x = 0; x < w; x++) if (mask[y * w + x]) { if (last < 0) filled.fill(filled[y * w + x]!, y * w, y * w + x); last = x; } else if (last >= 0) filled[y * w + x] = filled[y * w + last]!;
  }
  return (u, v) => filled[Math.min(h - 1, Math.max(0, Math.round(v))) * w + Math.min(w - 1, Math.max(0, Math.round(u)))]!;
}

export function solidOf(asked: Job): Made {
  // ("Depth" at 0: the depth readings say nothing, and the outlines alone shape it, smooth)
  const bare = (v: View | null): View | null => v && { ...v, near: null };
  // (a top picture is the third outline: then the outlines alone shape it, and a depth reading cannot take away what they show)
  const byOutlines = !!asked.top;
  const job = asked.deep > 0 && !byOutlines ? asked : { ...asked, front: bare(asked.front)!, side: bare(asked.side)!, back: bare(asked.back), other: bare(asked.other) };
  const { front, side, back, other, top, bottom, height, flip } = job;
  // (two outlines alike, each mirror alike: a turned part, built from its rings)
  const rings = !top && !bottom ? ringsOf(job) : null;
  if (rings) return turnedPart(job, rings);
  const sf = height / front.h, ss = height / side.h; // mm per pixel
  const width = front.w * sf, depth = side.w * ss;
  // (both upright views with their Impression: their sheets shape the solid, and the carving by depth readings is left out)
  const sheets = byOutlines ? null : sheetsOf(job, width, depth), cuts = new Float64Array(sheets?.count ?? 0);
  const seamOnly = job.round === null && !!sheets;
  const round = job.round ?? (byOutlines || sheets ? OUTLINES_ROUND : USUAL_ROUND);
  /** two bounds of the solid, both kept, their corner rounded over `r` mm */
  const join = (p: number, q: number, r: number): number => { const h = Math.max(r - Math.abs(p - q), 0) / r; return Math.min(p, q) - h * h * r * 0.25; };
  const cell = Math.max(width, depth, height) / (sheets ? SHEET_CELLS : CELLS);
  const nx = Math.ceil(width / cell) + 5, ny = Math.ceil(depth / cell) + 5, nz = Math.ceil(height / cell) + 5;
  const X = (i: number): number => (i - (nx - 1) / 2) * cell, Y = (j: number): number => depth / 2 + (j - (ny - 1) / 2) * cell, Z = (k: number): number => height / 2 + (k - (nz - 1) / 2) * cell;
  const inFront = distances(front), inSide = distances(side), inTop = top && distances(top), inBottom = bottom && distances(bottom);
  const fr = runs(front), sr = runs(side);
  const sideU = (y: number): number => (flip ? (depth - y) / ss : y / ss);
  // What each depth reading says of the surface it saw (`tied`): the front and back views how far in front and behind, the two flanks
  // how far to the sides. A flank without a picture of its own is the pictured one mirrored about the front view's middle of the row.
  const colOf = (v: View, row: number, from: number, to: number, step: number): number => { for (let x = from; x !== to; x += step) if (v.mask[row * v.w + x]) return x; return NaN; };
  const rowAt = (v: View, row: number, of: View): number => Math.min(v.h - 1, Math.max(0, Math.floor(((row + 0.5) * v.h) / of.h)));
  /** how far towards the front (mm before y = depth) the side picture's outline reaches in a row of the front view */
  const sideReach = (row: number, of: View, towardsFront: boolean): number => {
    const r = rowAt(side, row, of), leftward = flip !== towardsFront, x = colOf(side, r, leftward ? 0 : side.w - 1, leftward ? side.w : -1, leftward ? 1 : -1);
    const y = flip ? depth - (x + 0.5) * ss : (x + 0.5) * ss;
    return towardsFront ? depth - y : y;
  };
  const frontY = sheets ? null : tied(front, (row) => sideReach(row, front, true));
  const backY = !sheets && back && tied(back, (row) => sideReach(row, back, false));
  /** how far out on one flank (mm from the middle) the front view reaches in a row of a side view; `plus`: the flank at +X */
  const flankReach = (v: View, plus: boolean) => (row: number): number => {
    const r = rowAt(front, row, v), x = colOf(front, r, plus ? front.w - 1 : 0, plus ? -1 : front.w, plus ? -1 : 1);
    const at = (x + 0.5) * sf - width / 2;
    return plus ? at : -at;
  };
  // (the side picture is taken from +X when the object's front is at its left)
  const nearFlank = sheets ? null : tied(side, flankReach(side, !flip)), farFlank = !sheets && other && tied(other, flankReach(other, flip));
  const seenFront = frontY && reading(front), seenBack = backY && reading(back!), seenSide = nearFlank && reading(side), seenOther = farFlank && reading(other!);
  const carved = !!(sheets || frontY || nearFlank);
  // how square the cross-section is: the power of its superellipse (where the depth readings shape the surface, the dial does less)
  const powerOf = (r: number): number => (r > 0 ? Math.min(24, 2 / (carved ? 0.75 * r : r)) : 0);

  const power = powerOf(round), limit = 3 * cell;
  /** what the top and bottom pictures' outlines leave */
  const inTops = (x: number, y: number, f: number): number => {
    if (inTop) f = Math.min(f, inTop(((x + width / 2) / width) * top!.w - 0.5, ((depth - y) / depth) * top!.h - 0.5) * (width / top!.w));
    if (inBottom) f = Math.min(f, inBottom(((x + width / 2) / width) * bottom!.w - 0.5, (y / depth) * bottom!.h - 0.5) * (width / bottom!.w));
    return f;
  };
  let field = new Float32Array(nx * ny * nz);
  const hull = sheets && new Float32Array(field.length); // (the field without the sheets' cuts)
  const kept = sheets && new Uint8Array(field.length); // (places a front or back sheet owns: their detail is not smoothed)
  for (let k = 0; k < nz; k++) {
    const z = Z(k), vf = (height - z) / sf, vs = (height - z) / ss;
    const rowF = fr[Math.min(front.h - 1, Math.max(0, Math.floor(vf)))]!, rowS = sr[Math.min(side.h - 1, Math.max(0, Math.floor(vs)))]!;
    const sd = Array.from({ length: ny }, (_, j) => inSide(sideU(Y(j)) - 0.5, vs - 0.5) * ss);
    const sw = Array.from({ length: ny }, (_, j) => within(rowS, sideU(Y(j))));
    const across = rowF.length ? [rowF[0]![0] - rowF[0]![1], rowF.at(-1)![0] + rowF.at(-1)![1]] : [0, front.w];
    const middle = ((across[0]! + across[1]!) / 2) * sf - width / 2, floor = NARROWEST * ((across[1]! - across[0]!) / 2) * sf;
    // where the side outline begins and ends at this height, front to back
    const run = rowS.length ? [(rowS[0]![0] - rowS[0]![1]) * ss, (rowS.at(-1)![0] + rowS.at(-1)![1]) * ss] : [0, depth];
    const [first, last] = flip ? [depth - run[1]!, depth - run[0]!] : [run[0]!, run[1]!];
    const deepest = first + INTO * (last - first), rearmost = last - INTO * (last - first);
    for (let i = 0; i < nx; i++) {
      const x = X(i), uf = (x + width / 2) / sf, fd = inFront(uf - 0.5, vf - 0.5) * sf, [a, rx] = within(rowF, uf);
      for (let j = 0; j < ny; j++) {
        // (where two of the things that bound the solid meet, the ridge is blended, over a reach that goes with the thickness there)
        const k_ = BLEND * round * Math.min(rx * sf, sw[j]![1] * ss);
        const sm = (p: number, q: number): number => { const h = k_ > 0 ? Math.max(k_ - Math.abs(p - q), 0) / k_ : 0; return Math.min(p, q) - h * h * k_ * 0.25; };
        const y = Y(j);
        let f = sm(fd, sd[j]!), owned = 0, bare = f;
        if (sheets && f > -limit) {
          owned = sheets.at(x, y, z, cuts);
          if (owned > 0.5) kept![(k * ny + j) * nx + i] = 1;
          // (sewn over a short reach only: the block's wide blend of ridges would smear the sheets' detail)
          if (!seamOnly) for (const cut of cuts) f = join(f, cut, SEW);
          else {
            let ends = 8 * limit, flanks = 8 * limit;
            for (let n = 0; n < cuts.length; n++) if (n < sheets.frontal) ends = join(ends, cuts[n]!, SEW); else flanks = join(flanks, cuts[n]!, SEW);
            f = join(f, join(ends, flanks, SEAM_REACH * height), SEW);
          }
        }
        if (power && (sheets ? bare : f) > -limit) {
          const [b, ry] = sw[j]!, out = Math.max(a, b);
          const norm = out > 0 ? out * Math.pow(Math.pow(a / out, power) + Math.pow(b / out, power), 1 / power) : 0;
          // (where a sheet has the say, the dial does not round its surface away)
          const rounded = (1 - norm) * Math.min(rx * sf, ry * ss) + (sheets ? 2 * sheets.reach * owned : 0);
          f = Math.min(f, rounded); bare = Math.min(bare, rounded);
        }
        if (seenFront) f = sm(f, y - Math.min(deepest, first + DEEPER * 2 * rx * sf, depth - frontY!(seenFront(uf - 0.5, vf - 0.5), vf - 0.5)));
        if (seenBack) f = sm(f, Math.max(rearmost, backY!(seenBack((width / 2 - x) / (width / back!.w) - 0.5, vf * (back!.h / front.h) - 0.5), vf * (back!.h / front.h) - 0.5)) - y);
        if (seenSide) {
          // (`middle`: the front view's middle of this row, about which the unpictured flank is the pictured one mirrored)
          const su = sideU(y) - 0.5, plus = !flip, out = nearFlank!(seenSide(su, vs - 0.5), vs - 0.5);
          f = sm(f, plus ? Math.max(out, middle + floor) - x : x + Math.max(out, floor - middle));
          const behind = seenOther ? farFlank!(seenOther(other!.w - 1 - su * (other!.w / side.w), vs * (other!.h / side.h) - 0.5), vs * (other!.h / side.h) - 0.5) : out + (plus ? -2 : 2) * middle;
          f = sm(f, plus ? x + Math.max(behind, floor - middle) : Math.max(behind, middle + floor) - x);
        }
        f = inTops(x, y, f);
        field[(k * ny + j) * nx + i] = Math.max(-limit, Math.min(limit, f));
        if (hull) hull[(k * ny + j) * nx + i] = Math.max(-limit, Math.min(limit, inTops(x, y, bare)));
      }
    }
  }
  if (hull) giveBack(field, hull, nx, ny, nz);
  // one pass of smoothing takes the steps of the pictures' rows off (two where no front or back sheet owns the ground)
  for (const [stride, n] of [[1, nx], [nx, ny], [nx * ny, nz], ...(sheets ? ([[1, nx], [nx, ny], [nx * ny, nz]] as const) : [])] as const) {
    const next = field.slice();
    for (let p = 0; p < field.length; p++) {
      const along = Math.floor(p / stride) % n;
      if (along > 0 && along < n - 1 && !kept?.[p]) next[p] = 0.25 * field[p - stride]! + 0.5 * field[p]! + 0.25 * field[p + stride]!;
    }
    field = next;
  }

  const { positions, triangles: all } = surface(field, nx, ny, nz, (i, j, k) => [X(i), Y(j), Z(k)]);
  const triangles = whole(positions.length / 3, all);
  // (the block is smoothed before the detail goes on, so that the detail stays)
  relax(positions, triangles, Math.round((sheets ? 1 : 4) + (sheets ? 15 : 40) * (job.smooth ?? 0.1)));
  // (the sheets carry their pictures' detail already; only the top's and bottom's are still to lay on)
  if (sheets) {
    // (the seams, where the say passes from one sheet to another, are smoothed into each other)
    const seam = new Float32Array(positions.length / 3);
    for (let p = 0; p < seam.length; p++) { const o = sheets.at(positions[3 * p]!, positions[3 * p + 1]!, positions[3 * p + 2]!, cuts); seam[p] = Math.min(1, 6 * o * (1 - o)); }
    relax(positions, triangles, SEAM_ROUNDS, seam);
  }
  if (job.deep > 0) {
    const bare = (v: View | null): View | null => v && { ...v, relief: null };
    if (!sheets) lay(positions, triangles, job, width, depth);
    else if (top || bottom) lay(positions, triangles, { ...job, front: bare(front)!, side: bare(side)!, back: bare(back), other: bare(other) }, width, depth);
  }
  const slim = decimate({ vertices: positions, triangles }, TRIANGLES);
  const ratio = (v: View): number => v.w / v.h;
  return {
    positions: Float32Array.from(slim.vertices), triangles: Uint32Array.from(slim.triangles), width, depth, round: seamOnly ? 0 : round,
    apart: {
      back: back ? Math.abs(ratio(back) / ratio(front) - 1) : 0, side: other ? Math.abs(ratio(other) / ratio(side) - 1) : 0,
      ends: Math.max(0, ...[top, bottom].map((v) => (v ? Math.abs(ratio(v) / (width / depth) - 1) : 0))),
    },
  };
}

/** The solid seen from the front still fills that picture's outline: where the sheets emptied a patch of lines of sight (a horse's neck, the
 *  top of a head), each is given back where it was thickest, never past what the outlines and the rounding allow (`hull`). */
function giveBack(field: Float32Array, hull: Float32Array, nx: number, ny: number, nz: number): void {
  const short = new Float32Array(nx * nz), empty = new Uint8Array(nx * nz);
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    let most = -Infinity, was = -Infinity;
    for (let j = 0; j < ny; j++) { const p = (k * ny + j) * nx + i; most = Math.max(most, hull[p]!); was = Math.max(was, field[p]!); }
    if (most > 0 && was <= 0) { empty[k * nx + i] = 1; short[k * nx + i] = Math.min(GIVEN, most) - was; }
  }
  /** shrunk (`all`) or grown by the patch */
  const sweep = (from: Uint8Array, all: boolean): Uint8Array => from.map((_, p) => {
    const i = p % nx, k = (p - i) / nx;
    for (let dk = -PATCH; dk <= PATCH; dk++) for (let di = -PATCH; di <= PATCH; di++) {
      const a = i + di, b = k + dk, on = a >= 0 && a < nx && b >= 0 && b < nz && from[b * nx + a] === 1;
      if (on !== all) return on ? 1 : 0;
    }
    return all ? 1 : 0;
  });
  const patches = sweep(sweep(empty, true), false);
  for (let p = 0; p < empty.length; p++) {
    if (!empty[p] || !patches[p]) continue;
    const i = p % nx, k = (p - i) / nx;
    for (let j = 0; j < ny; j++) { const q = (k * ny + j) * nx + i; field[q] = Math.max(field[q]!, Math.min(hull[q]!, field[q]! + short[p]!)); }
  }
}

function turnedPart(job: Job, rings: Parameters<typeof loft>[0]): Made {
  const { front, side, height } = job, width = (front.w * height) / front.h, depth = (side.w * height) / side.h;
  const detail = job.deep > 0 && !!(front.relief || side.relief);
  let mesh = loft(rings, job.round, detail);
  if (detail) {
    press(mesh.positions, mesh.triangles, job, width, depth);
    const slim = decimate({ vertices: mesh.positions, triangles: mesh.triangles }, TRIANGLES);
    mesh = { positions: Float32Array.from(slim.vertices), triangles: Uint32Array.from(slim.triangles) };
  }
  return { ...mesh, width, depth, round: job.round ?? 1, apart: { back: 0, side: 0, ends: 0 } };
}

// a cube as six tetrahedra round its long diagonal (corners numbered by their bits: x, y, z); neighbouring cubes cut their shared face alike
const TETS = [[0, 1, 3, 7], [0, 3, 2, 7], [0, 2, 6, 7], [0, 6, 4, 7], [0, 4, 5, 7], [0, 5, 1, 7]];

/** The closed surface where the field passes 0, positive inside. The field's outermost points must be outside. */
function surface(field: Float32Array, nx: number, ny: number, nz: number, at: (i: number, j: number, k: number) => [number, number, number]): { positions: Float32Array; triangles: Uint32Array } {
  const points: number[] = [], triangles: number[] = [], made = new Map<number, number>(), total = field.length;
  const place = (p: number): [number, number, number] => at(p % nx, Math.floor(p / nx) % ny, Math.floor(p / (nx * ny)));
  const corner = (inside: number, outside: number): number => {
    const key = inside * total + outside;
    let index = made.get(key);
    if (index === undefined) {
      const a = place(inside), b = place(outside), t = Math.min(0.98, Math.max(0.02, field[inside]! / (field[inside]! - field[outside]!)));
      index = points.length / 3;
      points.push(a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]), a[2] + t * (b[2] - a[2]));
      made.set(key, index);
    }
    return index;
  };
  /** A triangle, turned to face from the inside point to the outside one. */
  const add = (a: number, b: number, c: number, inside: number, outside: number): void => {
    const p = (i: number, k: number): number => points[3 * i + k]!;
    const ux = p(b, 0) - p(a, 0), uy = p(b, 1) - p(a, 1), uz = p(b, 2) - p(a, 2), vx = p(c, 0) - p(a, 0), vy = p(c, 1) - p(a, 1), vz = p(c, 2) - p(a, 2);
    const i = place(inside), o = place(outside);
    const facing = (uy * vz - uz * vy) * (o[0] - i[0]) + (uz * vx - ux * vz) * (o[1] - i[1]) + (ux * vy - uy * vx) * (o[2] - i[2]);
    if (facing >= 0) triangles.push(a, b, c); else triangles.push(a, c, b);
  };
  const cube = new Array<number>(8);
  for (let k = 0; k + 1 < nz; k++) for (let j = 0; j + 1 < ny; j++) for (let i = 0; i + 1 < nx; i++) {
    let some = false, all = true;
    for (let c = 0; c < 8; c++) {
      cube[c] = ((k + (c >> 2)) * ny + j + ((c >> 1) & 1)) * nx + i + (c & 1);
      if (field[cube[c]!]! > 0) some = true; else all = false;
    }
    if (!some || all) continue;
    for (const tet of TETS) {
      const ins: number[] = [], outs: number[] = [];
      for (const c of tet) (field[cube[c]!]! > 0 ? ins : outs).push(cube[c]!);
      if (ins.length === 1) add(corner(ins[0]!, outs[0]!), corner(ins[0]!, outs[1]!), corner(ins[0]!, outs[2]!), ins[0]!, outs[0]!);
      else if (outs.length === 1) add(corner(ins[0]!, outs[0]!), corner(ins[1]!, outs[0]!), corner(ins[2]!, outs[0]!), ins[0]!, outs[0]!);
      else if (ins.length === 2) {
        const a = corner(ins[0]!, outs[0]!), b = corner(ins[0]!, outs[1]!), c = corner(ins[1]!, outs[1]!), d = corner(ins[1]!, outs[0]!);
        add(a, b, c, ins[0]!, outs[0]!);
        add(a, c, d, ins[1]!, outs[0]!);
      }
    }
  }
  return { positions: Float32Array.from(points), triangles: Uint32Array.from(triangles) };
}

/** Each picture's Impression surface laid on the face of the block it saw (`project.ts`), and the seams between them smoothed. */
function lay(positions: Float32Array, triangles: Uint32Array, { front, side, back, other, top, bottom, height, flip, deep }: Job, width: number, depth: number): void {
  const looks: Look[] = [];
  const add = (view: View | null, from: number, place: Look["place"], towards: Look["towards"]): void => { if (view?.relief) looks.push({ relief: view.relief, place, towards, from }); };
  // (`along`: how far across the side picture a point at y stands; `near`: which way along X its flank lies)
  const along = (y: number): number => (flip ? (depth - y) / depth : y / depth), near = flip ? -1 : 1, down = (z: number): number => (height - z) / height;
  // (front and back first, down to surfaces well turned from them; a flank only where it is seen squarely, or its picture runs on to the face)
  add(front, 0.35, (x, y, z) => [(x + width / 2) / width, down(z), y], [0, -1, 0]);
  add(back, 0.35, (x, y, z) => [(width / 2 - x) / width, down(z), -y], [0, 1, 0]);
  add(side, 0.6, (x, y, z) => [along(y), down(z), -near * x], [near, 0, 0]);
  add(other ?? side, 0.6, (x, y, z) => [other ? 1 - along(y) : along(y), down(z), near * x], [-near, 0, 0]);
  add(top, 0.6, (x, y, z) => [(x + width / 2) / width, 1 - y / depth, -z], [0, 0, 1]);
  add(bottom, 0.6, (x, y, z) => [(x + width / 2) / width, y / depth, z], [0, 0, -1]);
  relax(positions, triangles, 4, project(positions, triangles, looks, STAND * deep, height));
}

/** The views' surface detail pressed on a turned part: each point moves along its normal by what stands out where it is seen, by how squarely it is seen. */
function press(positions: Float32Array, triangles: Uint32Array, { front, side, back, other, top, bottom, height, flip, deep }: Job, width: number, depth: number): void {
  const normals = new Float32Array(positions.length);
  for (let t = 0; t < triangles.length; t += 3) {
    const [a, b, c] = [3 * triangles[t]!, 3 * triangles[t + 1]!, 3 * triangles[t + 2]!];
    const u = [0, 1, 2].map((k) => positions[b + k]! - positions[a + k]!), v = [0, 1, 2].map((k) => positions[c + k]! - positions[a + k]!);
    const n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
    for (const p of [a, b, c]) for (let k = 0; k < 3; k++) normals[p + k]! += n[k]!;
  }
  const finer = new Map([front, side, back, other, top, bottom].flatMap((view) => (view?.relief ? [[view, finerOf(view.relief)] as const] : [])));
  const read = (view: View | null, u: number, v: number): number => {
    const pressed = view && finer.get(view);
    if (!pressed) return 0;
    const { data, w, h } = pressed, x = Math.min(w - 1.001, Math.max(0, u * (w - 1))), y = Math.min(h - 1.001, Math.max(0, v * (h - 1)));
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, at = y0 * w + x0;
    return (data[at]! * (1 - fx) + data[at + 1]! * fx) * (1 - fy) + (data[at + w]! * (1 - fx) + data[at + w + 1]! * fx) * fy;
  };
  for (let p = 0; p < positions.length; p += 3) {
    const long = Math.hypot(normals[p]!, normals[p + 1]!, normals[p + 2]!) || 1;
    const n = [normals[p]! / long, normals[p + 1]! / long, normals[p + 2]! / long];
    const [x, y, z] = [positions[p]!, positions[p + 1]!, positions[p + 2]!], v = (height - z) / height;
    const u = (x + width / 2) / width, along = flip ? (depth - y) / depth : y / depth;
    // (the side picture shows the flank it was taken from; the other flank takes its own picture, or the side's, mirrored)
    const seen = (flip ? n[0]! < 0 : n[0]! > 0) || !other ? read(side, along, v) : read(other, 1 - along, v);
    const by = deep * (
      Math.max(0, -n[1]!) ** 2 * read(front, u, v) + Math.max(0, n[1]!) ** 2 * read(back, 1 - u, v) + n[0]! ** 2 * seen +
      Math.max(0, n[2]!) ** 2 * read(top, u, 1 - y / depth) + Math.max(0, -n[2]!) ** 2 * read(bottom, u, y / depth));
    for (let k = 0; k < 3; k++) positions[p + k]! += n[k]! * by;
  }
}

/** The triangles without the loose flakes: pieces under a twentieth of the largest (a blend can part a thin strip from the rest). */
function whole(points: number, triangles: Uint32Array): Uint32Array {
  const root = Int32Array.from({ length: points }, (_, i) => i);
  const find = (i: number): number => { while (root[i] !== i) i = root[i] = root[root[i]!]!; return i; };
  for (let t = 0; t < triangles.length; t += 3) for (const k of [1, 2]) root[find(triangles[t + k]!)] = find(triangles[t]!);
  const size = new Int32Array(points);
  for (let t = 0; t < triangles.length; t += 3) { const r = find(triangles[t]!); size[r] = size[r]! + 1; }
  const least = size.reduce((a, b) => Math.max(a, b), 0) / 20;
  return triangles.filter((_, t) => size[find(triangles[t - (t % 3)]!)]! >= least);
}

/** Smoothing that keeps the volume (Taubin's way): the points drawn towards their neighbours, then pushed a little back, `times` over. */
function relax(positions: Float32Array, triangles: Uint32Array, times: number, where?: Float32Array): void {
  const count = positions.length / 3, sum = new Float32Array(positions.length), of = new Float32Array(count);
  for (let n = 0; n < 2 * times; n++) {
    sum.fill(0); of.fill(0);
    for (let t = 0; t < triangles.length; t++) {
      const a = triangles[t]!, b = triangles[t % 3 === 2 ? t - 2 : t + 1]!;
      for (let k = 0; k < 3; k++) { sum[3 * a + k] = sum[3 * a + k]! + positions[3 * b + k]!; sum[3 * b + k] = sum[3 * b + k]! + positions[3 * a + k]!; }
      of[a] = of[a]! + 1; of[b] = of[b]! + 1;
    }
    const by = n % 2 ? -0.64 : 0.62;
    for (let p = 0; p < count; p++) if (of[p]) for (let k = 0; k < 3; k++) positions[3 * p + k] = positions[3 * p + k]! + (where ? where[p]! : 1) * by * (sum[3 * p + k]! / of[p]! - positions[3 * p + k]!);
  }
}

// Traced trim (`dec_traced_trim`): a path drawn on a surface, and the solid a cross-section makes run along it. The section is wrapped onto the surface, so it lies on flat, round and mesh shapes alike. Pure numbers.

export type V3 = [number, number, number];
export type Profile = "round" | "bead" | "ogee" | "dentil" | "rope";
export interface PathPoint { at: V3; n: V3; /** a point put down by hand, where the run turns: mitred */ corner?: boolean }
export interface Path { points: PathPoint[]; closed: boolean }
export interface Trim { profile: Profile; width: number; depth: number; pitch: number; raised: boolean; /** how far across the surface the middle of the trim lies from its path (mm; + outward of a closed one) */ shift?: number; /** over an edge the top is rounded instead of coming to the edge's peak */ rounded?: boolean }
export interface Surface { vertices: ArrayLike<number>; triangles: ArrayLike<number> }

const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a: V3, b: V3): V3 => add(a, b, -1);
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const corner = (s: Surface, i: number): V3 => [s.vertices[3 * i]!, s.vertices[3 * i + 1]!, s.vertices[3 * i + 2]!];

/** Where a ray from `o` along `d` (any length) meets a triangle, as a share of `d`; null when it misses. */
function meets(o: V3, d: V3, a: V3, b: V3, c: V3): number | null {
  const e = sub(b, a), f = sub(c, a), p = cross(d, f), det = dot(e, p);
  if (Math.abs(det) < 1e-12) return null;
  const s = sub(o, a), u = dot(s, p) / det;
  if (u < -1e-9 || u > 1 + 1e-9) return null;
  const q = cross(s, e), v = dot(d, q) / det;
  return v < -1e-9 || u + v > 1 + 1e-9 ? null : dot(f, q) / det;
}

/** The nearest point of the triangles `among` (their first corners' places in `triangles`) that a ray meets, with the way that triangle faces. */
export function rayHit(s: Surface, among: ArrayLike<number>, o: V3, d: V3): PathPoint | null {
  let best = Infinity, on: V3[] | null = null;
  for (let k = 0; k < among.length; k++) {
    const t = among[k]!, abc = [0, 1, 2].map((j) => corner(s, s.triangles[t + j]!));
    const at = meets(o, d, abc[0]!, abc[1]!, abc[2]!);
    if (at !== null && at > 1e-9 && at < best) { best = at; on = abc; }
  }
  return on ? { at: add(o, d, best), n: unit(cross(sub(on[1]!, on[0]!), sub(on[2]!, on[0]!))) } : null;
}

const lengths = (p: readonly PathPoint[]): number[] => p.reduce<number[]>((l, q, i) => (i ? [...l, l[i - 1]! + Math.hypot(...sub(q.at, p[i - 1]!.at))] : [0]), []);

/** The path at even steps of its length. */
function spaced(p: readonly PathPoint[], count: number): PathPoint[] {
  const l = lengths(p), all = l[l.length - 1]!;
  const out: PathPoint[] = [];
  for (let i = 0, j = 0; i <= count; i++) {
    const at = (all * i) / count;
    while (j < p.length - 2 && l[j + 1]! < at) j++;
    const k = Math.max(0, Math.min(1, (at - l[j]!) / (l[j + 1]! - l[j]! || 1))), a = p[j]!, b = p[j + 1]!;
    out.push({ at: add(a.at, sub(b.at, a.at), k), n: unit(add(a.n, sub(b.n, a.n), k)) });
  }
  return out;
}

/** The path a drag over the surface makes: a straight line where it nearly is one on one flat face, else smoothed; closed where it comes back to its start. Null when it is too short for the width. */
export function tracedPath(hits: readonly PathPoint[], width: number): Path | null {
  const p = hits.filter((q, i) => !i || Math.hypot(...sub(q.at, hits[i - 1]!.at)) > 1e-6);
  if (p.length < 2) return null;
  const all = lengths(p)[p.length - 1]!;
  if (all < width / 2) return null;
  const first = p[0]!, last = p[p.length - 1]!, chord = sub(last.at, first.at), way = unit(chord);
  const off = (q: V3): number => { const r = sub(q, first.at); return Math.hypot(...sub(r, add([0, 0, 0], way, dot(r, way)))); };
  if (p.every((q) => dot(q.n, first.n) > 0.996 && off(q.at) < Math.max(width * 0.35, all * 0.02))) return { points: [first, { at: last.at, n: first.n }], closed: false };
  const closed = all > 4 * width && Math.hypot(...chord) < 1.5 * width;
  const count = Math.max(2, Math.min(400, Math.ceil(all / (width / 4))));
  const even = spaced(closed ? [...p, first] : p, count);
  if (closed) even.pop();
  const n = even.length, reach = 3;
  const points = even.map((q, i) => {
    const r = closed ? reach : Math.min(reach, i, n - 1 - i);
    let at: V3 = [0, 0, 0], facing: V3 = [0, 0, 0];
    for (let k = -r; k <= r; k++) at = add(at, even[(i + k + n) % n]!.at, 1 / (2 * r + 1));
    for (let k = -reach; k <= reach; k++) facing = add(facing, even[closed ? (i + k + n) % n : Math.max(0, Math.min(n - 1, i + k))]!.n);
    return { at: r ? at : q.at, n: unit(facing) };
  });
  return { points, closed };
}

export const packPath = (p: Path): string => `${p.closed ? "o" : "l"}:${p.points.map((q) => [...q.at, ...q.n, ...(q.corner ? [1] : [])].map((v) => Math.round(v * 1e4) / 1e4).join(",")).join(";")}`;

export function unpackPath(text: string): Path | null {
  const [head, body] = text.split(":");
  const points = (body ?? "").split(";").map((t) => { const v = t.split(",").map(Number); return { at: [v[0]!, v[1]!, v[2]!] as V3, n: [v[3]!, v[4]!, v[5]!] as V3, ...(v[6] ? { corner: true } : {}) }; });
  return points.length > 1 && points.every((q) => [...q.at, ...q.n].every(Number.isFinite)) ? { points, closed: head === "o" } : null;
}

/** How high the section stands (0 to 1) at `u` across it (-1 to 1), `l` along the path. A cut takes out the same shape. */
export function height(profile: Profile, u: number, l: number, pitch: number, width: number): number {
  const half = (t: number): number => Math.sqrt(Math.max(0, 1 - t * t));
  switch (profile) {
    case "bead": return Math.abs(u) < 0.65 ? Math.max(0.25, half(u / 0.65)) : 0.25;
    case "ogee": return 0.1 + 0.45 * (1 - Math.cos((Math.PI * (u + 1)) / 2));
    case "dentil": return ((l % pitch) + pitch) % pitch < pitch * 0.6 ? 1 : 0;
    case "rope": return half(u) * (0.55 + 0.45 * Math.abs(Math.sin((Math.PI * (l + (u * width) / 2)) / pitch)));
    default: return half(u);
  }
}

/** Triangles by the cube of a grid they reach into, so that a short ray looks at the few near it. */
function grid(s: Surface, cell: number, lo: V3, hi: V3): (a: V3, b: V3) => number[] {
  const cells = new Map<string, number[]>(), at = (v: number): number => Math.floor(v / cell);
  const each = (a: V3, b: V3, f: (key: string) => void): void => {
    for (let x = at(a[0]); x <= at(b[0]); x++) for (let y = at(a[1]); y <= at(b[1]); y++) for (let z = at(a[2]); z <= at(b[2]); z++) f(`${x},${y},${z}`);
  };
  for (let t = 0; t < s.triangles.length; t += 3) {
    const c = [0, 1, 2].map((j) => corner(s, s.triangles[t + j]!));
    const a = [0, 1, 2].map((k) => Math.max(lo[k]!, Math.min(c[0]![k]!, c[1]![k]!, c[2]![k]!))) as V3;
    const b = [0, 1, 2].map((k) => Math.min(hi[k]!, Math.max(c[0]![k]!, c[1]![k]!, c[2]![k]!))) as V3;
    if (a.some((v, k) => v > b[k]!)) continue;
    each(a, b, (key) => { const had = cells.get(key); if (had) had.push(t); else cells.set(key, [t]); });
  }
  return (a, b) => {
    const found = new Set<number>();
    each([0, 1, 2].map((k) => Math.min(a[k]!, b[k]!)) as V3, [0, 1, 2].map((k) => Math.max(a[k]!, b[k]!)) as V3, (key) => { for (const t of cells.get(key) ?? []) found.add(t); });
    return [...found];
  };
}

/** Where a section stands along the path: the way the run goes there, and at a corner the plane the two runs meet in. */
interface Station { at: V3; n: V3; t: V3; l: number; bend?: Bend; /** how far along the path it is past the corner of its bend (less than 0 before it) */ past?: number; /** how far into the room between the solid corner blocks it stands, when a pattern is fitted between corners */ beat?: { s: number; room: number; pitch: number } }
/** A corner: where it is, the plane the two runs meet in, and how far to each side of it the sections lean towards that plane. */
interface Bend { at: V3; mitre: V3; reach: number }

/** A closed path laid along lines before its closing run kept its end: the end is put back, or its tilt would turn all along that run. */
function ended(path: Path): PathPoint[] {
  const first = path.points[0]!, last = path.points[path.points.length - 1]!;
  return path.closed && last.corner && Math.hypot(...sub(last.at, first.at)) > 0.05 ? [...path.points, { at: first.at, n: last.n }] : path.points;
}

/** The sections along the path at about every `step`: at a corner one stands on the corner itself, the run coming in carried on to the plane that halves the turn, so the two runs meet in a mitre however they are tilted. */
function stations(path: Path, step: number, half: number, repeat?: number): Station[] {
  const points = ended(path);
  const p = path.closed ? [...points, points[0]!] : points;
  const l = lengths(p), long = l[l.length - 1]!;
  const at = (x: number): PathPoint => {
    let j = 0;
    while (j < p.length - 2 && l[j + 1]! < x) j++;
    const k = Math.max(0, Math.min(1, (x - l[j]!) / (l[j + 1]! - l[j]! || 1))), a = p[j]!, b = p[j + 1]!;
    return { at: add(a.at, sub(b.at, a.at), k), n: unit(add(a.n, sub(b.n, a.n), k)) };
  };
  const wrap = (x: number): number => (path.closed ? ((x % long) + long) % long : Math.max(0, Math.min(long, x)));
  const apart = (a: number, b: number): number => (path.closed ? Math.min(Math.abs(a - b), long - Math.abs(a - b)) : Math.abs(a - b));
  const corners: { l: number; station: Station; cap: number }[] = [];
  points.forEach((q, i) => {
    const here = l[i]!;
    if (!q.corner || (!path.closed && (here < 1e-6 || here > long - 1e-6)) || corners.some((c) => apart(c.l, here) < 1e-3)) return;
    const look = Math.min(step, long / 4), from = at(wrap(here - look));
    const before = unit(sub(q.at, from.at)), after = unit(sub(at(wrap(here + look)).at, q.at));
    const turn = Math.acos(Math.max(-1, Math.min(1, dot(before, after))));
    if (turn < 0.17 || turn > 2.6) return; // (nearly straight needs none; doubled back cannot be mitred)
    const bend = { at: q.at, mitre: unit(add(before, after)), reach: Math.max(1.4 * half * Math.tan(turn / 2), step) };
    corners.push({ l: here, cap: bend.reach + step, station: { at: q.at, n: from.n, t: before, bend, past: 0, l: here } });
  });
  const count = Math.max(2, Math.min(3000, Math.ceil(long / step)));
  const out: Station[] = corners.map((c) => c.station);
  for (let i = 0; i < (path.closed ? count : count + 1); i++) {
    const x = (long * i) / count;
    if (corners.some((c) => apart(c.l, x) <= step / 4)) continue;
    // (the way of the run is read on this side of any corner near by)
    let lo = x - step, hi = x + step;
    for (const c of corners) for (const y of path.closed ? [c.l - long, c.l, c.l + long] : [c.l]) { if (y < x) lo = Math.max(lo, y); else hi = Math.min(hi, y); }
    const q = at(x);
    const past = (c: number): number => (path.closed ? x - c - long * Math.round((x - c) / long) : x - c);
    const close = corners.filter((c) => apart(c.l, x) < c.station.bend!.reach).sort((a, b) => apart(a.l, x) - apart(b.l, x))[0];
    out.push({ ...q, t: unit(sub(at(wrap(hi)).at, at(wrap(lo)).at)), l: x, ...(close ? { bend: close.station.bend!, past: past(close.l) } : {}) });
  }
  if (repeat && corners.length) {
    // (blocks are fitted between one corner and the next, with a solid one over each corner that takes in the whole mitre, so none is cut aslant)
    const marks = [...corners].sort((a, b) => a.l - b.l);
    for (const q of out) {
      let k = marks.findIndex((m) => (q.bend && !q.past ? m.l >= q.l - 1e-9 : m.l > q.l)); // (the station on a corner ends the run coming in)
      if (k < 0) k = marks.length;
      const before = marks[k - 1] ?? (path.closed ? marks[marks.length - 1] : undefined), after = marks[k] ?? (path.closed ? marks[0] : undefined);
      const from = before ? before.l - (k > 0 ? 0 : long) : 0, to = after ? after.l + (k < marks.length ? 0 : long) : long;
      const start = from + (before?.cap ?? 0), room = to - (after?.cap ?? 0) - start;
      const count = Math.max(0, Math.round(room / repeat - 0.4)), pitch = count ? room / (count + 0.4) : repeat;
      q.beat = { s: q.l - start, room: count ? room : 0, pitch };
    }
  }
  return out.sort((a, b) => a.l - b.l);
}

/** The ways out of the surface's triangles that a point lies on: one on a face, more on an edge. */
function facing(s: Surface, near: (a: V3, b: V3) => number[], p: V3): V3[] {
  const found: V3[] = [], off = 0.15;
  for (const t of near([p[0] - off, p[1] - off, p[2] - off], [p[0] + off, p[1] + off, p[2] + off])) {
    const a = corner(s, s.triangles[t]!), e = sub(corner(s, s.triangles[t + 1]!), a), f = sub(corner(s, s.triangles[t + 2]!), a), raw = cross(e, f), size = Math.hypot(...raw);
    if (size < 1e-12) continue;
    const n = unit(raw), w = sub(p, a);
    if (Math.abs(dot(w, n)) > off) continue;
    const u = dot(cross(w, f), n) / size, v = dot(cross(e, w), n) / size;
    if (u > -0.02 && v > -0.02 && u + v < 1.02 && !found.some((m) => dot(m, n) > 0.95)) found.push(n);
  }
  return found;
}

/** Columns across the section. */
const ACROSS = 16;

/** The solid to put on the surface (raised) or take out of it (cut): the section run along the path, its face wrapped onto the surface. Closed, facing out. Null when the path lies on none of the surface. */
export function trimSolid(path: Path, o: Trim, surface: Surface): { vertices: number[]; triangles: number[] } | null {
  const { width, depth } = o, closed = path.closed;
  const points = ended(path), p = closed ? [...points, points[0]!] : points;
  const long = lengths(p)[p.length - 1]!;
  const patterned = o.profile === "dentil" || o.profile === "rope";
  // (a pattern's repeats are fitted to the path, so a closed one has no broken repeat)
  const pitch = patterned ? long / Math.max(1, Math.round(long / o.pitch)) : o.pitch;
  const step = Math.min(width / 6, patterned ? pitch / 12 : Infinity);
  const even = stations(path, step, width / 2 + Math.abs(o.shift ?? 0) + depth / 2, o.profile === "dentil" ? o.pitch : undefined);
  const over = depth + width / 4 + 0.5, pad = 4 * (width + Math.abs(o.shift ?? 0)) + over; // (a sharp mitre reaches out furthest)
  const lo = [0, 1, 2].map((k) => Math.min(...even.map((q) => q.at[k]!)) - pad) as V3, hi = [0, 1, 2].map((k) => Math.max(...even.map((q) => q.at[k]!)) + pad) as V3;
  const near = grid(surface, Math.max(width, long / 200), lo, hi);
  const n = even.length, row = 2 * (ACROSS + 1);
  const vertices: number[] = [];
  let found = 0;
  even.forEach((q) => {
    const t = q.t, wide = width, l = q.l, shift = o.shift ?? 0;
    // (by a corner the surface is read a little way off along the run, where its faces have not ended)
    const past = q.past ?? 0, off = q.bend ? (past > 0 ? 1 : -1) * Math.max(0, q.bend.reach - Math.abs(past)) : 0;
    const read = add(q.at, t, off);
    const flat = (n: V3): V3 => unit(sub(n, add([0, 0, 0], t, dot(n, t))));
    let up = flat(q.n), at0 = read;
    if (shift) {
      // (on an edge the trim set to one side lies on the face that side goes onto)
      const faces = facing(surface, near, read);
      if (faces.length > 1) {
        const step = Math.sign(shift) * Math.min(Math.abs(shift), width / 4);
        const onto = faces.map(flat).find((n) => facing(surface, near, add(read, cross(t, n), step)).some((m) => dot(flat(m), n) > 0.95));
        if (onto) up = onto;
      }
      at0 = add(read, cross(t, up), shift);
    }
    const side = cross(t, up);
    // (how far the surface lies from the flat across the path at each column, from the middle outward; past an edge it goes on as it was)
    const lift = new Array<number>(ACROSS + 1).fill(0);
    const drop = (j: number, was: number): number => {
      const u = (2 * j) / ACROSS - 1, from = add(add(at0, side, (u * wide) / 2), up, over), to = add(from, up, -2 * over);
      let best: number | null = null;
      for (const tri of near(from, to)) {
        const c = [0, 1, 2].map((k) => corner(surface, surface.triangles[tri + k]!));
        const at = meets(from, sub(to, from), c[0]!, c[1]!, c[2]!);
        if (at === null || at < 0 || at > 1) continue;
        const h = over - 2 * over * at;
        if (best === null || Math.abs(h - was) < Math.abs(best - was)) best = h;
      }
      if (best === null || Math.abs(best - was) > wide / 2) return was;
      found++;
      return best;
    };
    const mid = ACROSS / 2;
    lift[mid] = drop(mid, 0);
    for (let j = mid + 1; j <= ACROSS; j++) lift[j] = drop(j, lift[j - 1]!);
    for (let j = mid - 1; j >= 0; j--) lift[j] = drop(j, lift[j + 1]!);
    // (rounded: the top, or the floor of a cut, goes by the surface with its folds eased over; where it is flat or evenly curved that is the surface itself)
    const eased = o.rounded ? lift.map((h, j) => {
      const r = Math.min(j, ACROSS - j, Math.max(1, Math.round((ACROSS * Math.min(width / 4, depth)) / wide)));
      let sum = 0, weights = 0;
      for (let d = -r; d <= r; d++) { const w = r + 1 - Math.abs(d); sum += w * lift[j + d]!; weights += w; }
      return sum / weights - h;
    }) : null;
    const ease = (j: number, r: number): number => (eased && r > 0.01 ? Math.max(eased[j]!, Math.min(0, 0.05 - r)) : 0);
    const stand = add(at0, t, -off);
    const flush = (j: number, h: number): V3 => add(add(stand, side, (((2 * j) / ACROSS - 1) * wide) / 2), up, lift[j]! + h);
    // (how far a point of the section has to go along the run to lie in the mitre, taken the more the nearer the corner)
    const lean = (v: V3): number => (q.bend ? (-dot(sub(add(v, t, -past), q.bend.at), q.bend.mitre) / dot(t, q.bend.mitre)) * Math.max(0, 1 - Math.abs(past) / q.bend.reach) : 0);
    const at = (j: number, h: number): V3 => { const v = flush(j, h); return add(v, t, lean(v)); };
    // (a pattern is read where the point ends up along the run, so the blocks stay square to it)
    const along = (j: number): number => {
      const b = q.beat;
      if (!b) return l + lean(flush(j, 0));
      const x = b.s + lean(flush(j, 0));
      return x > 0 && x < b.room ? x + 0.6 * b.pitch : 0; // (a gap first and last; outside the room is the corner's block)
    };
    const rise = (j: number): number => depth * height(o.profile, (2 * j) / ACROSS - 1, along(j), q.beat?.pitch ?? pitch, width);
    const sink = Math.min(depth, width / 4) + 0.1;
    // (the lower row, then the upper: where the section has no height the face stays just off the surface, so nothing is left there)
    for (let j = 0; j <= ACROSS; j++) { const r = rise(j); vertices.push(...at(j, o.raised ? -sink : r > 0.01 ? ease(j, r) - r : 0.02)); }
    for (let j = 0; j <= ACROSS; j++) { const r = rise(j); vertices.push(...at(j, o.raised ? (r > 0.01 ? r + ease(j, r) : -0.02) : sink)); }
  });
  if (!found) return null;
  // (round the section: along the lower row, then back along the upper)
  const ring = [...Array.from({ length: ACROSS + 1 }, (_, j) => j), ...Array.from({ length: ACROSS + 1 }, (_, j) => row - 1 - j)];
  const triangles: number[] = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = i * row, b = ((i + 1) % n) * row;
    for (let k = 0; k < row; k++) { const u = ring[k]!, v = ring[(k + 1) % row]!; triangles.push(a + u, b + u, b + v, a + u, b + v, a + v); }
  }
  if (!closed) for (const [base, last] of [[0, false], [(n - 1) * row, true]] as const) for (let j = 0; j < ACROSS; j++) {
    const l0 = base + j, l1 = base + j + 1, u0 = base + ACROSS + 1 + j, u1 = u0 + 1;
    // (each end faces away from the run of the walls)
    if (last) triangles.push(l0, u1, l1, l0, u0, u1); else triangles.push(l0, l1, u1, l0, u1, u0);
  }
  let volume = 0;
  for (let t = 0; t < triangles.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => { const i = triangles[t + k]!; return [vertices[3 * i]!, vertices[3 * i + 1]!, vertices[3 * i + 2]!] as V3; }) as [V3, V3, V3];
    volume += dot(a, cross(b, c));
  }
  if (volume < 0) for (let t = 0; t < triangles.length; t += 3) { const b = triangles[t + 1]!; triangles[t + 1] = triangles[t + 2]!; triangles[t + 2] = b; }
  return { vertices, triangles };
}

/** Whether a point lies on an edge of the surface, between two faces. */
export function onEdge(s: Surface, p: V3): boolean {
  const all = Array.from({ length: s.triangles.length / 3 }, (_, i) => 3 * i);
  return facing(s, () => all, p).length > 1;
}

/** A move, turn or scale of the body since the path was drawn, as the history says it: the path goes with it. */
export interface Place { mode: string; value: number; axis: number; pivot?: V3; dir?: number[]; vec?: number[] }
export function placedPath(path: Path, o: Trim, places: readonly Place[]): { path: Path; trim: Trim } {
  let points = path.points, trim = o;
  for (const p of places) {
    const pivot = p.pivot ?? [0, 0, 0];
    if (p.mode === "move") { const by = (p.vec ?? [0, 1, 2].map((i) => (i === p.axis ? p.value : 0))) as V3; points = points.map((q) => ({ ...q, at: add(q.at, by) })); continue; }
    if (p.mode === "scale") {
      if (!(p.value > 1e-6)) continue;
      points = points.map((q) => ({ ...q, at: add(pivot, sub(q.at, pivot), p.value) }));
      trim = { ...trim, width: trim.width * p.value, depth: trim.depth * p.value, pitch: trim.pitch * p.value, shift: (trim.shift ?? 0) * p.value };
      continue;
    }
    const k = unit((p.dir ?? [0, 1, 2].map((i) => (i === p.axis ? 1 : 0))) as V3), a = (p.value * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
    const turn = (v: V3): V3 => add(add(add([0, 0, 0], v, c), cross(k, v), s), k, dot(k, v) * (1 - c));
    points = points.map((q) => ({ ...q, at: add(pivot, turn(sub(q.at, pivot))), n: turn(q.n) }));
  }
  return { path: { points, closed: path.closed }, trim };
}

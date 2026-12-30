// The arithmetic of Sculpt's one-press clean up (`dec_sculpt`): find the long sharp lines, make thin parts change their thickness gradually, and solve for the skin that bends as evenly as it can while staying
// near where it is, free to break along those lines only. It only says where points go; the mesh that is brushed (`sculptmesh.ts`) does the rest (even triangles, surface tension, Polish) and moves them.
type P3 = [number, number, number];

/** A closed mesh with no gaps in its numbering: points, three corners a triangle, the triangles round each point and the points joined to it. */
export interface Plain { points: P3[]; tris: number[]; around: number[][]; next: number[][] }

const add = (a: P3, b: P3, k = 1): P3 => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: P3, b: P3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: P3): number => Math.hypot(a[0], a[1], a[2]);
const unit = (a: P3): P3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** The lengths below are those that suited a scanned mug about 108 across; a body of another size takes them in proportion. */
export function measure(points: readonly P3[]): number {
  let most = 0;
  for (let k = 0; k < 3; k++) {
    let lo = Infinity, hi = -Infinity;
    for (const p of points) { lo = Math.min(lo, p[k]!); hi = Math.max(hi, p[k]!); }
    most = Math.max(most, hi - lo);
  }
  return most / 108;
}

const cornersOf = (m: Plain, t: number): P3 => [m.tris[3 * t]!, m.tris[3 * t + 1]!, m.tris[3 * t + 2]!];

function faces(m: Plain): { facing: P3[]; area: number[] } {
  const facing: P3[] = [], area: number[] = [];
  for (let t = 0; t < m.tris.length / 3; t++) {
    const [a, b, c] = cornersOf(m, t).map((v) => m.points[v]!), x = cross(sub(b!, a!), sub(c!, a!));
    facing.push(unit(x)); area.push(len(x) / 2);
  }
  return { facing, area };
}
function normals(m: Plain): P3[] {
  const { facing, area } = faces(m);
  return m.points.map((_, v) => unit(m.around[v]!.reduce((s: P3, t) => add(s, facing[t]!, area[t]!), [0, 0, 0])));
}

/** How thick the part is under each point: how far in, against its facing, the other side is met. Infinity where that is further than a thin part is. */
export function thickness(m: Plain, u: number): number[] {
  const most = 20 * u, cell = 3 * u, n = normals(m), { facing } = faces(m), grid = new Map<string, number[]>();
  const key = (x: number, y: number, z: number): string => `${x},${y},${z}`;
  const box = (x: number): number => Math.floor(x / cell);
  for (let t = 0; t < m.tris.length / 3; t++) {
    const [a, b, c] = cornersOf(m, t).map((v) => m.points[v]!);
    const lo = [0, 1, 2].map((k) => box(Math.min(a![k]!, b![k]!, c![k]!))), hi = [0, 1, 2].map((k) => box(Math.max(a![k]!, b![k]!, c![k]!)));
    for (let x = lo[0]!; x <= hi[0]!; x++) for (let y = lo[1]!; y <= hi[1]!; y++) for (let z = lo[2]!; z <= hi[2]!; z++) {
      const k = key(x, y, z), list = grid.get(k);
      if (list) list.push(t); else grid.set(k, [t]);
    }
  }
  return m.points.map((from, v) => {
    const way: P3 = [-n[v]![0], -n[v]![1], -n[v]![2]], tried = new Set<number>();
    let best = Infinity;
    for (let far = 0; far <= most && best === Infinity; far += cell / 2) {
      const at = add(from, way, far);
      for (const t of grid.get(key(box(at[0]), box(at[1]), box(at[2]))) ?? []) {
        if (tried.has(t) || dot(facing[t]!, way) < 0.3) continue; // (the other side faces onward)
        tried.add(t);
        const [a, b, c] = cornersOf(m, t).map((w) => m.points[w]!), e1 = sub(b!, a!), e2 = sub(c!, a!), p = cross(way, e2), det = dot(e1, p);
        if (Math.abs(det) < 1e-12) continue;
        const to = sub(from, a!), s = dot(to, p) / det, q = cross(to, e1), w = dot(way, q) / det, d = dot(e2, q) / det;
        if (s >= -1e-6 && w >= -1e-6 && s + w <= 1 + 1e-6 && d > 0.3 * u && d <= most && d < best) best = d;
      }
    }
    return best;
  });
}

/** The faces' facings with the noise taken out but edges kept: each is averaged with those round it that face nearly the same way. */
function steady(m: Plain): P3[] {
  const { facing, area } = faces(m), width = 1 - Math.cos((25 * Math.PI) / 180);
  const near = facing.map((_, t) => [...new Set(cornersOf(m, t).flatMap((v) => m.around[v]!))]);
  let n = facing;
  for (let r = 0; r < 8; r++) n = n.map((own, t) => unit(near[t]!.reduce((s: P3, o) => add(s, n[o]!, area[o]! * Math.exp(-(((1 - dot(own, n[o]!)) / width) ** 2))), [0, 0, 0])));
  return n;
}

/** The points on long sharp lines: a short sharp place is a nick, a long one is meant. A thin part's edge is left out before the length is asked, since its thickness rounds it. */
function lines(m: Plain, u: number): Set<number> {
  const thick = thickness(m, u), n = steady(m), least = Math.cos((35 * Math.PI) / 180), edges = new Map<string, { a: number; b: number; t: number; other?: number }>();
  for (let t = 0; t < m.tris.length / 3; t++) for (let k = 0; k < 3; k++) {
    const a = m.tris[3 * t + k]!, b = m.tris[3 * t + ((k + 1) % 3)]!, key = a < b ? `${a},${b}` : `${b},${a}`, had = edges.get(key);
    if (had) had.other = t; else edges.set(key, { a, b, t });
  }
  const joined = new Map<number, number[]>();
  for (const { a, b, t, other } of edges.values()) {
    if (other === undefined || thick[a]! < 16 * u || thick[b]! < 16 * u || dot(n[t]!, n[other]!) >= least) continue;
    for (const [x, y] of [[a, b], [b, a]] as const) { const list = joined.get(x); if (list) list.push(y); else joined.set(x, [y]); }
  }
  const out = new Set<number>(), seen = new Set<number>();
  for (const start of joined.keys()) {
    if (seen.has(start)) continue;
    const group = [start];
    seen.add(start);
    for (let k = 0; k < group.length; k++) for (const v of joined.get(group[k]!)!) if (!seen.has(v)) { seen.add(v); group.push(v); }
    // (how far the group reaches, not how much of it there is: a tangle of nicks is large but small across)
    const span = [0, 1, 2].map((k) => { let lo = Infinity, hi = -Infinity; for (const v of group) { lo = Math.min(lo, m.points[v]![k]!); hi = Math.max(hi, m.points[v]![k]!); } return hi - lo; }) as P3;
    if (len(span) >= 45 * u) for (const v of group) out.add(v);
  }
  return out;
}

/** The skin: (bending + hold) d = -bending of where it is, `wave` being the length under which bumps go; no bending is asked about at a sharp line, so it may bend there as it likes. */
function skin(m: Plain, held: ReadonlySet<number>, wave: number, scan: readonly P3[], keep: number): void {
  const n = m.points.length, area = new Float64Array(n), links = m.points.map(() => new Map<number, number>());
  for (let t = 0; t < m.tris.length / 3; t++) {
    const id = cornersOf(m, t), p = id.map((v) => m.points[v]!), twice = len(cross(sub(p[1]!, p[0]!), sub(p[2]!, p[0]!)));
    for (let k = 0; k < 3; k++) {
      const i = (k + 1) % 3, j = (k + 2) % 3, cot = dot(sub(p[i]!, p[k]!), sub(p[j]!, p[k]!)) / Math.max(twice, 1e-9) / 2;
      links[id[i]!]!.set(id[j]!, (links[id[i]!]!.get(id[j]!) ?? 0) + cot); links[id[j]!]!.set(id[i]!, (links[id[j]!]!.get(id[i]!) ?? 0) + cot);
      area[id[k]!] = area[id[k]!]! + twice / 6;
    }
  }
  const start = new Uint32Array(n + 1);
  for (let v = 0; v < n; v++) start[v + 1] = start[v]! + links[v]!.size;
  const to = new Uint32Array(start[n]!), w = new Float64Array(start[n]!), sum = new Float64Array(n);
  links.forEach((list, v) => {
    let k = start[v]!;
    for (const [o, x] of list) { to[k] = o; w[k] = Math.min(5, Math.max(0.1, x)); sum[v] = sum[v]! + w[k]!; k++; }
    area[v] = Math.max(area[v]!, 1e-4);
  });
  const inv = Float64Array.from(area, (a, v) => (held.has(v) ? 0 : 1 / a));
  const lap = (x: Float64Array, y: Float64Array): void => { for (let v = 0; v < n; v++) { let s = sum[v]! * x[v]!; for (let k = start[v]!; k < start[v + 1]!; k++) s -= w[k]! * x[to[k]!]!; y[v] = s; } };
  const one = new Float64Array(n);
  const bent = (x: Float64Array, y: Float64Array): void => { lap(x, one); for (let v = 0; v < n; v++) one[v] = one[v]! * inv[v]!; lap(one, y); };
  const hold = (2 * Math.PI / wave) ** 4, mass = Float64Array.from(area, (a, v) => a * hold * (held.has(v) ? 30 : 1));
  const diag = Float64Array.from(area, (a, v) => sum[v]! ** 2 / a + mass[v]!);
  const out = m.points.map((p): P3 => [...p]), q = new Float64Array(n);
  for (let axis = 0; axis < 3; axis++) {
    const x = Float64Array.from(m.points, (p) => p[axis]!), r = new Float64Array(n);
    bent(x, r);
    for (let v = 0; v < n; v++) r[v] = -r[v]! + mass[v]! * (scan[v]![axis]! - x[v]!);
    const d = new Float64Array(n), z = r.map((v, i) => v / diag[i]!), p = Float64Array.from(z);
    let rz = 0;
    for (let v = 0; v < n; v++) rz += r[v]! * z[v]!;
    for (let it = 0; it < 2500; it++) {
      bent(p, q);
      let pq = 0;
      for (let v = 0; v < n; v++) { q[v] = q[v]! + mass[v]! * p[v]!; pq += p[v]! * q[v]!; }
      if (!(pq > 0)) break;
      const a = rz / pq;
      let left = 0;
      for (let v = 0; v < n; v++) { d[v] = d[v]! + a * p[v]!; r[v] = r[v]! - a * q[v]!; z[v] = r[v]! / diag[v]!; left += r[v]! * z[v]!; }
      for (let v = 0; v < n; v++) p[v] = z[v]! + (left / rz) * p[v]!;
      rz = left;
      if (left < 1e-10) break;
    }
    for (let v = 0; v < n; v++) out[v]![axis] = out[v]![axis]! + d[v]!;
  }
  m.points = near(out, scan, keep);
}

/** Each point brought back to within `keep` of where it was. */
export function near(points: readonly P3[], scan: readonly P3[], keep: number): P3[] {
  return points.map((p, v) => { const gone = sub(p, scan[v]!), far = len(gone); return far > keep ? add(scan[v]!, gone, keep / far) : p; });
}

/** A sharp line drawn smooth along itself, so that it is held clean and not with the scan's raggedness. */
function smoothLines(m: Plain, held: ReadonlySet<number>): void {
  for (let r = 0; r < 30; r++) {
    const moves = [...held].map((v): [number, P3] => {
      const on = m.next[v]!.filter((o) => held.has(o)), p = m.points[v]!;
      if (on.length < 2) return [v, p];
      const middle = on.reduce((s: P3, o) => add(s, m.points[o]!, 1 / on.length), [0, 0, 0]);
      return [v, add(p, sub(middle, p), 0.5)];
    });
    for (const [v, p] of moves) m.points[v] = p;
  }
}

/** Thin parts made to change their thickness gradually: each side gives or takes half of what is missing, evened over the surface so that neighbours are never pushed very differently. */
function evenThickness(m: Plain, held: ReadonlySet<number>, reach: number, u: number): void {
  const thick = thickness(m, u), n = normals(m);
  const edge = len(sub(m.points[m.tris[0]!]!, m.points[m.tris[1]!]!)) || u, rounds = Math.min(80, Math.ceil((reach / edge) ** 2));
  let even = thick;
  for (let r = 0; r < rounds; r++) even = even.map((t, v) => {
    if (!Number.isFinite(t)) return t;
    let sum = t, count = 1;
    for (const o of m.next[v]!) if (Number.isFinite(even[o]!)) { sum += even[o]!; count++; }
    return sum / count;
  });
  // (fading out as the part grows thick, so that a join is not stepped)
  let push = thick.map((t, v) => (!Number.isFinite(t) || held.has(v) ? 0 : Math.max(-1.5 * u, Math.min(1.5 * u, (even[v]! - t) / 2)) * Math.max(0, Math.min(1, (20 * u - t) / (6 * u)))));
  for (let r = 0; r < 12; r++) push = push.map((d, v) => m.next[v]!.reduce((s, o) => s + push[o]!, d) / (m.next[v]!.length + 1));
  m.points = m.points.map((p, v) => (held.has(v) ? p : add(p, n[v]!, push[v]!)));
}

/** Where the points go: lines found, thickness evened, the skin solved for. `clean` 0 (faithful) to 1; `wave` and `keep` are the lengths it gives for the size of the body. */
export function cleanedSkin(m: Plain, clean: number): { points: P3[]; wave: number; keep: number; u: number } {
  const u = measure(m.points), wave = (8 + 20 * clean) * u, keep = (0.5 + 2 * clean) * u, scan = m.points.map((p): P3 => [...p]);
  const work: Plain = { ...m, points: m.points.slice() };
  // (a first quick smoothing, so that the lines and the thickness are not read off the grain)
  skin(work, lines(work, u), wave * 0.5, scan, keep);
  const held = lines(work, u);
  smoothLines(work, held);
  evenThickness(work, held, (3 + 6 * clean) * u, u);
  skin(work, held, wave, work.points.slice(), keep);
  return { points: near(work.points, scan, keep), wave, keep, u };
}

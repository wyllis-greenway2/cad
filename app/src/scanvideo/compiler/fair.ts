// The generic smoothing of a scanned body (`dec_scan_fresh_link`): for any shape, the surface nearest the scan that bends as evenly as asked. It minimises the bending (the squared Laplacian, cotangent weights) against
// the distance from the scan, so bumps narrower than `width` go and wider curves stay. Thin parts (a handle) are smoothed over a width no larger than suits their thickness, flat faces are held exactly flat and may
// bend sharply at their borders, and no corner moves further than `within` along the way the scan faces. Pure: numbers in, numbers out.

export interface FairChoice { /** mm: bumps narrower than about this go */ width: number; /** mm no corner moves further than */ within: number }
export interface Plane { n: readonly [number, number, number]; o: readonly [number, number, number] }
export interface FlatFace { ids: number[]; plane: Plane }

/** A mesh with what the smoothing reads of it: each corner's neighbours end to end with their cotangent weights, and its area. */
export interface Net { n: number; P: Float64Array; T: Uint32Array; start: Int32Array; to: Int32Array; w: Float64Array; sum: Float64Array; area: Float64Array }

export function netOf(vertices: ArrayLike<number>, T: Uint32Array): Net {
  const P = Float64Array.from(vertices), n = P.length / 3, rows: Map<number, number>[] = Array.from({ length: n }, () => new Map()), area = new Float64Array(n);
  for (let t = 0; t < T.length; t += 3) {
    const a = T[t]!, b = T[t + 1]!, c = T[t + 2]!;
    const ux = P[3 * b]! - P[3 * a]!, uy = P[3 * b + 1]! - P[3 * a + 1]!, uz = P[3 * b + 2]! - P[3 * a + 2]!;
    const vx = P[3 * c]! - P[3 * a]!, vy = P[3 * c + 1]! - P[3 * a + 1]!, vz = P[3 * c + 2]! - P[3 * a + 2]!;
    const twice = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    for (let k = 0; k < 3; k++) {
      const o = T[t + k]!, i = T[t + ((k + 1) % 3)]!, j = T[t + ((k + 2) % 3)]!;
      let dot = 0;
      for (let x = 0; x < 3; x++) dot += (P[3 * i + x]! - P[3 * o + x]!) * (P[3 * j + x]! - P[3 * o + x]!);
      // (held within bounds: a sliver's corner would otherwise outweigh everything round it)
      const by = Math.max(0.05, Math.min(5, dot / Math.max(twice, 1e-9))) / 2;
      rows[i]!.set(j, (rows[i]!.get(j) ?? 0) + by); rows[j]!.set(i, (rows[j]!.get(i) ?? 0) + by);
      area[o]! += twice / 6;
    }
  }
  const start = new Int32Array(n + 1);
  for (let v = 0; v < n; v++) start[v + 1] = start[v]! + rows[v]!.size;
  const to = new Int32Array(start[n]!), w = new Float64Array(start[n]!), sum = new Float64Array(n);
  for (let v = 0; v < n; v++) {
    let e = start[v]!;
    for (const [j, by] of rows[v]!) { to[e] = j; w[e++] = by; sum[v]! += by; }
    area[v] = Math.max(area[v]!, 0.05);
  }
  return { n, P, T, start, to, w, sum, area };
}

/** The way each corner faces, of length one. */
export function facing(m: Net, P: Float64Array): Float64Array {
  const N = new Float64Array(3 * m.n), { T } = m;
  for (let t = 0; t < T.length; t += 3) {
    const a = 3 * T[t]!, b = 3 * T[t + 1]!, c = 3 * T[t + 2]!;
    const ux = P[b]! - P[a]!, uy = P[b + 1]! - P[a + 1]!, uz = P[b + 2]! - P[a + 2]!, vx = P[c]! - P[a]!, vy = P[c + 1]! - P[a + 1]!, vz = P[c + 2]! - P[a + 2]!;
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const v of [a, b, c]) { N[v]! += x; N[v + 1]! += y; N[v + 2]! += z; }
  }
  for (let v = 0; v < 3 * m.n; v += 3) { const l = Math.hypot(N[v]!, N[v + 1]!, N[v + 2]!) || 1; N[v]! /= l; N[v + 1]! /= l; N[v + 2]! /= l; }
  return N;
}

/** `x` times the cotangent Laplacian, into `out`; three numbers a corner. */
function laplacian(m: Net, x: Float64Array, out: Float64Array): void {
  const { n, start, to, w, sum } = m;
  for (let v = 0; v < n; v++) {
    const s = sum[v]!;
    let a = s * x[3 * v]!, b = s * x[3 * v + 1]!, c = s * x[3 * v + 2]!;
    for (let e = start[v]!; e < start[v + 1]!; e++) { const j = 3 * to[e]!, by = w[e]!; a -= by * x[j]!; b -= by * x[j + 1]!; c -= by * x[j + 2]!; }
    out[3 * v] = a; out[3 * v + 1] = b; out[3 * v + 2] = c;
  }
}

/** The inverse of each 3 by 3 block of `d`. */
function inverted(d: Float64Array): Float64Array {
  const out = new Float64Array(d.length);
  for (let i = 0; i < d.length; i += 9) {
    const a = d[i]!, b = d[i + 1]!, c = d[i + 2]!, e = d[i + 4]!, f = d[i + 5]!, g = d[i + 8]!;
    const A = e * g - f * f, B = c * f - b * g, C = b * f - c * e, k = 1 / (a * A + b * B + c * C);
    out[i] = A * k; out[i + 1] = out[i + 3] = B * k; out[i + 2] = out[i + 6] = C * k;
    out[i + 4] = (a * g - c * c) * k; out[i + 5] = out[i + 7] = (b * c - a * f) * k; out[i + 8] = (a * e - b * b) * k;
  }
  return out;
}

/**
 * How far each corner moves for the bending against the holding to be least, by conjugate gradients from `u`.
 * `bend`: how much each corner's bending counts; `hold`: how much its staying where the scan has it; `planes`: the flat faces it is to lie on.
 */
function moves(m: Net, bend: Float64Array, hold: Float64Array, planes: readonly FlatFace[], u: Float64Array, most: number): void {
  const { n, P, area } = m, N = 3 * n, block = new Float64Array(9 * n), pull = new Float64Array(N);
  for (let v = 0; v < n; v++) for (let k = 0; k < 3; k++) block[9 * v + 4 * k] = area[v]! * hold[v]!;
  for (const { ids, plane: { n: f, o } } of planes) for (const v of ids) {
    const k = 40 * area[v]!, off = (P[3 * v]! - o[0]) * f[0] + (P[3 * v + 1]! - o[1]) * f[1] + (P[3 * v + 2]! - o[2]) * f[2];
    for (let i = 0; i < 3; i++) { pull[3 * v + i]! -= k * f[i]! * off; for (let j = 0; j < 3; j++) block[9 * v + 3 * i + j]! += k * f[i]! * f[j]!; }
  }
  const half = new Float64Array(N), other = new Float64Array(N);
  const bent = (x: Float64Array, out: Float64Array): void => {
    laplacian(m, x, half);
    for (let v = 0; v < n; v++) { const k = bend[v]! / area[v]!; half[3 * v]! *= k; half[3 * v + 1]! *= k; half[3 * v + 2]! *= k; }
    laplacian(m, half, out);
  };
  const times = (x: Float64Array, out: Float64Array): void => {
    bent(x, out);
    for (let v = 0; v < n; v++) for (let i = 0; i < 3; i++) out[3 * v + i]! += block[9 * v + 3 * i]! * x[3 * v]! + block[9 * v + 3 * i + 1]! * x[3 * v + 1]! + block[9 * v + 3 * i + 2]! * x[3 * v + 2]!;
  };
  // (what the scan as it is asks for: its bending undone, and the pull on to the flat faces)
  const r = new Float64Array(N);
  bent(P, r);
  for (let i = 0; i < N; i++) r[i] = pull[i]! - r[i]!;
  let whole = 0;
  for (let i = 0; i < N; i++) whole += r[i]! * r[i]!;
  // (the 3 by 3 block of each corner, of all that is on its diagonal, to precondition with)
  const diagonal = Float64Array.from(block);
  for (let v = 0; v < n; v++) {
    let d = (m.sum[v]! * m.sum[v]! * bend[v]!) / area[v]!;
    for (let e = m.start[v]!; e < m.start[v + 1]!; e++) { const j = m.to[e]!; d += (m.w[e]! * m.w[e]! * bend[j]!) / area[j]!; }
    for (let k = 0; k < 3; k++) diagonal[9 * v + 4 * k]! += d;
  }
  const inverse = inverted(diagonal);
  const precondition = (x: Float64Array, out: Float64Array): void => {
    for (let v = 0; v < n; v++) for (let i = 0; i < 3; i++) out[3 * v + i] = inverse[9 * v + 3 * i]! * x[3 * v]! + inverse[9 * v + 3 * i + 1]! * x[3 * v + 1]! + inverse[9 * v + 3 * i + 2]! * x[3 * v + 2]!;
  };
  times(u, other);
  for (let i = 0; i < N; i++) r[i]! -= other[i]!;
  const z = new Float64Array(N), p = new Float64Array(N), q = new Float64Array(N);
  precondition(r, z); p.set(z);
  let rz = 0;
  for (let i = 0; i < N; i++) rz += r[i]! * z[i]!;
  for (let it = 0; it < most && whole > 0; it++) {
    times(p, q);
    let pq = 0;
    for (let i = 0; i < N; i++) pq += p[i]! * q[i]!;
    if (!(pq > 0)) break;
    const a = rz / pq;
    let left = 0;
    for (let i = 0; i < N; i++) { u[i]! += a * p[i]!; r[i]! -= a * q[i]!; left += r[i]! * r[i]!; }
    if (left < 1e-6 * whole) break;
    precondition(r, z);
    let next = 0;
    for (let i = 0; i < N; i++) next += r[i]! * z[i]!;
    for (let i = 0; i < N; i++) p[i] = z[i]! + (next / rz) * p[i]!;
    rz = next;
  }
}

/** Smoothed and held: `rounds` times, what went further than `within` is held the harder the next time. */
function smoothed(m: Net, choice: FairChoice, bendOf: Float64Array | null, planes: readonly FlatFace[], rounds: number): { X: Float64Array; u: Float64Array } {
  const lambda = (choice.width / (2 * Math.PI)) ** 4, bend = new Float64Array(m.n), hold = new Float64Array(m.n).fill(1), u = new Float64Array(3 * m.n);
  for (let v = 0; v < m.n; v++) bend[v] = lambda * (bendOf ? bendOf[v]! : 1);
  const N = facing(m, m.P);
  for (let round = 0; round < rounds; round++) {
    moves(m, bend, hold, planes, u, 600);
    for (let v = 0; v < m.n; v++) {
      const d = Math.abs(u[3 * v]! * N[3 * v]! + u[3 * v + 1]! * N[3 * v + 1]! + u[3 * v + 2]! * N[3 * v + 2]!);
      if (d > choice.within) hold[v]! *= (d / choice.within) ** 2;
    }
  }
  const X = new Float64Array(3 * m.n);
  for (let i = 0; i < X.length; i++) X[i] = m.P[i]! + u[i]!;
  return { X, u };
}

/** The scan with only its grain taken off (bumps under `width` mm), for reading what it is made of. */
export const lightly = (m: Net, width: number, within: number): Float64Array => smoothed(m, { width, within }, null, [], 2).X;

/** How thick the body is under each corner (mm, 60 where more than 30): how far in the nearest corner that faces the other way is. */
function thickness(m: Net, P: Float64Array): Float64Array {
  const N = facing(m, P), cell = 6, cells = new Map<number, number[]>(), out = new Float64Array(m.n).fill(60);
  const key = (x: number, y: number, z: number): number => ((x + 4096) * 8192 + y + 4096) * 8192 + z + 4096;
  for (let v = 0; v < m.n; v++) { const k = key(Math.floor(P[3 * v]! / cell), Math.floor(P[3 * v + 1]! / cell), Math.floor(P[3 * v + 2]! / cell)), list = cells.get(k); if (list) list.push(v); else cells.set(k, [v]); }
  for (let v = 0; v < m.n; v++) {
    const seen = new Set<number>();
    for (let s = 0; s <= 30; s += cell) {
      const x = Math.floor((P[3 * v]! - N[3 * v]! * s) / cell), y = Math.floor((P[3 * v + 1]! - N[3 * v + 1]! * s) / cell), z = Math.floor((P[3 * v + 2]! - N[3 * v + 2]! * s) / cell);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
        const at = key(x + i, y + j, z + k);
        if (seen.has(at)) continue;
        seen.add(at);
        for (const u of cells.get(at) ?? []) {
          const dx = P[3 * u]! - P[3 * v]!, dy = P[3 * u + 1]! - P[3 * v + 1]!, dz = P[3 * u + 2]! - P[3 * v + 2]!;
          const deep = -(dx * N[3 * v]! + dy * N[3 * v + 1]! + dz * N[3 * v + 2]!);
          if (deep < 1 || deep > 30 || N[3 * u]! * N[3 * v]! + N[3 * u + 1]! * N[3 * v + 1]! + N[3 * u + 2]! * N[3 * v + 2]! > -0.5) continue;
          const far = Math.hypot(dx, dy, dz);
          if (deep > 0.86 * far && far < out[v]!) out[v] = far;
        }
      }
      if (out[v]! <= s) break;
    }
  }
  return out;
}

/** Each corner's value made the mean of it and its neighbours'. */
function averaged(m: Net, values: Float64Array): Float64Array {
  return values.map((value, v) => {
    let sum = value;
    for (let e = m.start[v]!; e < m.start[v + 1]!; e++) sum += values[m.to[e]!]!;
    return sum / (m.start[v + 1]! - m.start[v]! + 1);
  });
}

/**
 * The way each corner faces once the faces' facings are evened only among those that already all but agree: flat faces
 * come out facing one way up to their edges, and the edges stay.
 */
export function evenFacing(m: Net, P: Float64Array): Float64Array {
  const { T } = m, f = T.length / 3, size = new Float64Array(f);
  let F = new Float64Array(3 * f);
  const of: number[][] = Array.from({ length: m.n }, () => []);
  for (let t = 0; t < f; t++) {
    const a = 3 * T[3 * t]!, b = 3 * T[3 * t + 1]!, c = 3 * T[3 * t + 2]!;
    const ux = P[b]! - P[a]!, uy = P[b + 1]! - P[a + 1]!, uz = P[b + 2]! - P[a + 2]!, vx = P[c]! - P[a]!, vy = P[c + 1]! - P[a + 1]!, vz = P[c + 2]! - P[a + 2]!;
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1e-12;
    size[t] = l; F[3 * t] = x / l; F[3 * t + 1] = y / l; F[3 * t + 2] = z / l;
    for (let k = 0; k < 3; k++) of[T[3 * t + k]!]!.push(t);
  }
  const round: number[][] = Array.from({ length: f }, (_, t) => [...new Set([0, 1, 2].flatMap((k) => of[T[3 * t + k]!]!))]);
  for (let pass = 0; pass < 25; pass++) {
    const G = new Float64Array(3 * f);
    for (let t = 0; t < f; t++) {
      let x = 0, y = 0, z = 0;
      for (const o of round[t]!) {
        const dx = F[3 * o]! - F[3 * t]!, dy = F[3 * o + 1]! - F[3 * t + 1]!, dz = F[3 * o + 2]! - F[3 * t + 2]!, w = size[o]! * Math.exp(-(dx * dx + dy * dy + dz * dz) / 0.1225);
        x += w * F[3 * o]!; y += w * F[3 * o + 1]!; z += w * F[3 * o + 2]!;
      }
      const l = Math.hypot(x, y, z) || 1;
      G[3 * t] = x / l; G[3 * t + 1] = y / l; G[3 * t + 2] = z / l;
    }
    F = G;
  }
  const N = new Float64Array(3 * m.n);
  for (let t = 0; t < f; t++) for (let k = 0; k < 3; k++) { const v = 3 * T[3 * t + k]!; for (let i = 0; i < 3; i++) N[v + i]! += size[t]! * F[3 * t + i]!; }
  for (let v = 0; v < 3 * m.n; v += 3) { const l = Math.hypot(N[v]!, N[v + 1]!, N[v + 2]!) || 1; N[v]! /= l; N[v + 1]! /= l; N[v + 2]! /= l; }
  return N;
}

/**
 * The corners moved: bumps narrower than `choice.width` gone, `flats` flat, none further than `choice.within` along the way the
 * scan (lightly smoothed, `light`) faces.
 */
export function fair(m: Net, light: Float64Array, choice: FairChoice, flats: readonly FlatFace[]): Float64Array {
  const { n, start, to } = m;
  // (a thin part is smoothed over no more than suits it, or it wastes away; `bend` goes by the fourth power of that width)
  const thick = averaged(m, thickness(m, light));
  let local: Float64Array = thick.map((t) => Math.min(choice.width, Math.max(8, 1.6 * t)));
  for (let i = 0; i < 6; i++) local = averaged(m, local);
  const bend = local.map((l) => (l / choice.width) ** 4), border = new Uint8Array(n);
  for (const { ids } of flats) {
    const on = new Set(ids);
    for (const v of ids) for (let e = start[v]!; e < start[v + 1]!; e++) if (!on.has(to[e]!)) { border[v] = 1; break; }
  }
  for (let v = 0; v < n; v++) if (border[v]) bend[v]! *= 1e-3; // (a flat face's border may bend sharply: a rim, a box's edge)
  const { X } = smoothed(m, choice, bend, flats, 4);
  const onto = (): void => {
    for (const { ids, plane: { n: f, o } } of flats) for (const v of ids) {
      const off = (X[3 * v]! - o[0]) * f[0] + (X[3 * v + 1]! - o[1]) * f[1] + (X[3 * v + 2]! - o[2]) * f[2];
      for (let k = 0; k < 3; k++) X[3 * v + k]! -= off * f[k]!;
    }
  };
  // (that border drawn as a smooth line, and the two rings beside it evened out, or it comes out saw toothed)
  const toward = (picked: Uint8Array, among: Uint8Array | null, by: number): void => {
    const next = X.slice();
    for (let v = 0; v < n; v++) {
      if (!picked[v]) continue;
      let x = 0, y = 0, z = 0, count = 0;
      for (let e = start[v]!; e < start[v + 1]!; e++) { const j = to[e]!; if (among && !among[j]) continue; x += X[3 * j]!; y += X[3 * j + 1]!; z += X[3 * j + 2]!; count++; }
      if (count < (among ? 2 : 1)) continue;
      next[3 * v]! += by * (x / count - X[3 * v]!); next[3 * v + 1]! += by * (y / count - X[3 * v + 1]!); next[3 * v + 2]! += by * (z / count - X[3 * v + 2]!);
    }
    X.set(next);
    onto();
  };
  onto();
  for (let i = 0; i < 30; i++) toward(border, border, i % 2 ? -0.52 : 0.5);
  const ring = new Uint8Array(n);
  for (let pass = 0; pass < 2; pass++) {
    const was = ring.slice();
    for (let v = 0; v < n; v++) if (!border[v]) for (let e = start[v]!; e < start[v + 1]!; e++) if (border[to[e]!] || was[to[e]!]) { ring[v] = 1; break; }
  }
  if (flats.length) for (let i = 0; i < 10; i++) toward(ring, null, 0.5);
  const N = facing(m, light);
  for (let v = 0; v < n; v++) {
    let d = 0;
    for (let k = 0; k < 3; k++) d += (X[3 * v + k]! - m.P[3 * v + k]!) * N[3 * v + k]!;
    const over = Math.sign(d) * Math.max(0, Math.abs(d) - choice.within);
    for (let k = 0; k < 3; k++) X[3 * v + k]! -= over * N[3 * v + k]!;
  }
  return X;
}

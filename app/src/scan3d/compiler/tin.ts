// The top of a whole rectangular panel as triangles placed where the shape needs them (`dec_scan3d`). Points of the grid are added one at a
// time where the surface is furthest off (kept Delaunay as it goes), then edges are turned to lie along ridges and grooves. Pure.
// Coordinates are whole numbers, x = i and y = -j, so that a triangle listed anticlockwise faces out of the panel and the tests are exact.

/** A triangle of the net: its three corners (grid point numbers), anticlockwise. */
export interface Net { triangles: number[] }

// the surface is close enough when no point is further off than this share of the depth (less at a high Mesh detail); and a turned edge leaves no sliver thinner than this
export const CLOSE = 0.0015, THIN = 0.03;
// how many times every edge is looked at for turning
const TURNS = 2;

/** How big a triangle may be: `size` cells a side, the surface no further off than `close`; `finer`, -1 to 1 at each grid point, is where the person
 *  asked for more or fewer (each step of 1 is four times). */
export interface Grain { size: number; close: number; finer?: Float32Array | undefined }

export function netOf(height: Float32Array, nx: number, ny: number, limit: number, grain: Grain = { size: Infinity, close: CLOSE }): Net {
  const w = nx + 1;
  const X = (p: number): number => p % w, Y = (p: number): number => -((p / w) | 0);
  const area = (a: number, b: number, c: number): number => (X(b) - X(a)) * (Y(c) - Y(a)) - (Y(b) - Y(a)) * (X(c) - X(a));
  const tri: number[] = [], twin: number[] = [];
  /** for each triangle: the point inside furthest off, how far, and a count of its changes (what was queued before is stale) */
  const worst: number[] = [], version: number[] = [];
  const dirty = new Set<number>();
  const next = (e: number): number => (e % 3 === 2 ? e - 2 : e + 1), prev = (e: number): number => (e % 3 === 0 ? e + 2 : e - 1);
  const set = (t: number, a: number, b: number, c: number): void => { tri[3 * t] = a; tri[3 * t + 1] = b; tri[3 * t + 2] = c; dirty.add(t); };
  const link = (e: number, f: number): void => { twin[e] = f; if (f >= 0) twin[f] = e; };

  // the queue of triangles by how far off they are, furthest first
  const queue: [off: number, t: number, version: number][] = [];
  const push = (item: [number, number, number]): void => {
    let k = queue.push(item) - 1;
    for (; k > 0; k = (k - 1) >> 1) { const up = (k - 1) >> 1; if (queue[up]![0] >= item[0]) break; queue[k] = queue[up]!; queue[up] = item; }
  };
  const pop = (): [number, number, number] => {
    const top = queue[0]!, last = queue.pop()!;
    if (queue.length) {
      let k = 0;
      for (;;) {
        let c = 2 * k + 1;
        if (c >= queue.length) break;
        if (c + 1 < queue.length && queue[c + 1]![0] > queue[c]![0]) c++;
        if (queue[c]![0] <= last[0]) break;
        queue[k] = queue[c]!; k = c;
      }
      queue[k] = last;
    }
    return top;
  };

  /** Every grid point inside or on triangle (a, b, c), with how far the flat triangle is off there. */
  const over = (a: number, b: number, c: number, see: (p: number, off: number) => void): void => {
    const ax = X(a), ay = -Y(a), bx = X(b), by = -Y(b), cx = X(c), cy = -Y(c), whole = area(a, b, c);
    const x0 = Math.min(ax, bx, cx), x1 = Math.max(ax, bx, cx), y0 = Math.min(ay, by, cy), y1 = Math.max(ay, by, cy);
    const ha = height[a]!, hb = height[b]!, hc = height[c]!;
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
      const wa = (bx - i) * (j - cy) - (j - by) * (cx - i), wb = (cx - i) * (j - ay) - (j - cy) * (ax - i), wc = whole - wa - wb;
      if (wa < 0 || wb < 0 || wc < 0) continue;
      const p = j * w + i;
      see(p, height[p]! - (wa * ha + wb * hb + wc * hc) / whole);
    }
  };
  const weight = (p: number): number => (grain.finer ? 4 ** grain.finer[p]! : 1);
  /** A point to split a triangle that is bigger than allowed there, and how many times too big; null: it is small enough, or holds no other point. */
  const tooBig = (a: number, b: number, c: number): [at: number, times: number] | null => {
    const mx = (X(a) + X(b) + X(c)) / 3, my = (Y(a) + Y(b) + Y(c)) / 3;
    const size = grain.size / weight(Math.round(-my) * w + Math.round(mx));
    let long = 0, from = a, to = b;
    for (const [p, q] of [[a, b], [b, c], [c, a]] as const) { const d = Math.hypot(X(p) - X(q), Y(p) - Y(q)); if (d > long) { long = d; from = p; to = q; } }
    if (!(long > 1.5 * Math.max(1, size))) return null; // (a side of one cell has no point to halve it at)
    const times = long / size;
    // (on the panel's edge the long side itself is halved: a point inside would leave it as long as it was)
    if ((X(from) === X(to) && (X(from) === 0 || X(from) === nx)) || (Y(from) === Y(to) && (Y(from) === 0 || Y(from) === -ny))) {
      return [Math.round(-(Y(from) + Y(to)) / 2) * w + Math.round((X(from) + X(to)) / 2), times];
    }
    let near = Infinity, at = -1;
    over(a, b, c, (p) => { const d = Math.hypot(X(p) - mx, Y(p) - my); if (d < near && p !== a && p !== b && p !== c) { near = d; at = p; } });
    return at < 0 ? null : [at, times];
  };
  const look = (): void => {
    for (const t of dirty) {
      const a = tri[3 * t]!, b = tri[3 * t + 1]!, c = tri[3 * t + 2]!;
      version[t] = (version[t] ?? 0) + 1;
      // (the oversized go before any that are merely off: the errors are all far below this)
      const big = tooBig(a, b, c);
      if (big) { worst[t] = big[0]; push([1000 + big[1], t, version[t]!]); continue; }
      let far = grain.close, at = -1;
      over(a, b, c, (p, off) => { const by = Math.abs(off) * weight(p); if (by > far && p !== a && p !== b && p !== c) { far = by; at = p; } });
      worst[t] = at;
      if (at >= 0) push([far, t, version[t]!]);
    }
    dirty.clear();
  };

  /** Is `d` within the circle through a, b and c? */
  const within = (a: number, b: number, c: number, d: number): boolean => {
    const ax = X(a) - X(d), ay = Y(a) - Y(d), bx = X(b) - X(d), by = Y(b) - Y(d), cx = X(c) - X(d), cy = Y(c) - Y(d);
    return (ax * ax + ay * ay) * (bx * cy - cx * by) - (bx * bx + by * by) * (ax * cy - cx * ay) + (cx * cx + cy * cy) * (ax * by - bx * ay) > 0;
  };
  /** The two triangles at edge e (a to b, third corner p; beyond it d) made over to meet along d to p instead. */
  const turn = (e: number): [number, number] => {
    const f = twin[e]!, t = (e / 3) | 0, u = (f / 3) | 0;
    const a = tri[e]!, b = tri[next(e)]!, p = tri[prev(e)]!, d = tri[prev(f)]!;
    const ad = twin[next(f)]!, db = twin[prev(f)]!, bp = twin[next(e)]!, pa = twin[prev(e)]!;
    set(t, a, d, p); set(u, d, b, p);
    link(3 * t, ad); link(3 * t + 2, pa); link(3 * u, db); link(3 * u + 1, bp); link(3 * t + 1, 3 * u + 2);
    return [3 * t, 3 * u];
  };
  const legal = (first: number): void => {
    const stack = [first];
    while (stack.length) {
      const e = stack.pop()!, f = twin[e]!;
      if (f < 0 || !within(tri[e]!, tri[next(e)]!, tri[prev(e)]!, tri[prev(f)]!)) continue;
      stack.push(...turn(e));
    }
  };

  let count = 2, rim = 4;
  set(0, 0, ny * w, ny * w + nx); set(1, 0, ny * w + nx, nx);
  for (let k = 0; k < 6; k++) twin[k] = -1;
  link(2, 3);
  look();
  // (the walls and the back come to three triangles for each point on the rim)
  while (queue.length && count + 3 * rim < limit) {
    const [, t, was] = pop();
    if (was !== version[t]) continue;
    const p = worst[t]!, a = tri[3 * t]!, b = tri[3 * t + 1]!, c = tri[3 * t + 2]!;
    let on = -1;
    if (area(a, b, p) === 0) on = 3 * t; else if (area(b, c, p) === 0) on = 3 * t + 1; else if (area(c, a, p) === 0) on = 3 * t + 2;
    if (on < 0) { // (inside: three for one)
      const ab = twin[3 * t]!, bc = twin[3 * t + 1]!, ca = twin[3 * t + 2]!, r = count, s = count + 1;
      count += 2;
      set(t, a, b, p); set(r, b, c, p); set(s, c, a, p);
      link(3 * t, ab); link(3 * r, bc); link(3 * s, ca);
      link(3 * t + 1, 3 * r + 2); link(3 * r + 1, 3 * s + 2); link(3 * s + 1, 3 * t + 2);
      legal(3 * t); legal(3 * r); legal(3 * s);
    } else { // (on an edge: each triangle beside it becomes two)
      const f = twin[on]!, from = tri[on]!, to = tri[next(on)]!, third = tri[prev(on)]!;
      const toThird = twin[next(on)]!, thirdFrom = twin[prev(on)]!, r = count++;
      let u = -1, v = -1, d = -1, fromD = -1, dTo = -1;
      if (f >= 0) { u = (f / 3) | 0; d = tri[prev(f)]!; fromD = twin[next(f)]!; dTo = twin[prev(f)]!; v = count++; } else rim++;
      set(t, third, from, p); set(r, to, third, p);
      link(3 * t, thirdFrom); link(3 * r, toThird); link(3 * t + 2, 3 * r + 1);
      if (f >= 0) {
        set(u, d, to, p); set(v, from, d, p);
        link(3 * u, dTo); link(3 * v, fromD); link(3 * u + 2, 3 * v + 1);
        link(3 * t + 1, 3 * v + 2); link(3 * u + 1, 3 * r + 2);
        legal(3 * u); legal(3 * v);
      } else { twin[3 * t + 1] = -1; twin[3 * r + 2] = -1; }
      legal(3 * t); legal(3 * r);
    }
    look();
  }

  // edges turned where the other diagonal follows the shape better: along a ridge, not across it
  const squared = (a: number, b: number, c: number): number => { let sum = 0; over(a, b, c, (_, off) => { sum += off * off; }); return sum; };
  const sound = (a: number, b: number, c: number): boolean => {
    const twice = area(a, b, c);
    const long = Math.max((X(a) - X(b)) ** 2 + (Y(a) - Y(b)) ** 2, (X(b) - X(c)) ** 2 + (Y(b) - Y(c)) ** 2, (X(c) - X(a)) ** 2 + (Y(c) - Y(a)) ** 2);
    return twice > 0 && twice / long > THIN;
  };
  const held: number[] = Array.from({ length: count }, (_, t) => squared(tri[3 * t]!, tri[3 * t + 1]!, tri[3 * t + 2]!));
  for (let pass = 0; pass < TURNS; pass++) {
    for (let e = 0; e < 3 * count; e++) {
      const f = twin[e]!;
      if (f < e) continue;
      const t = (e / 3) | 0, u = (f / 3) | 0, before = held[t]! + held[u]!;
      if (before === 0) continue;
      const a = tri[e]!, b = tri[next(e)]!, p = tri[prev(e)]!, d = tri[prev(f)]!;
      if (!sound(a, d, p) || !sound(d, b, p)) continue;
      const one = squared(a, d, p), two = squared(d, b, p);
      if (one + two >= 0.95 * before) continue;
      turn(e);
      held[t] = one; held[u] = two;
    }
  }
  return { triangles: tri };
}

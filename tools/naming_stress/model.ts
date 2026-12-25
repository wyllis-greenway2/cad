// The stress test's own description of the part, and the answers to "where is the face, edge or corner that was meant". It never reads a name the app made: everything comes from the parameters.
// The part is a block with box-shaped pockets, slots, windows and bosses (all standing on z = 0) and round holes through it, so every face is flat (or a hole's wall) and its place is exact.

export type V3 = [number, number, number];
export type Side = "x0" | "x1" | "y0" | "y1" | "z0" | "z1";
export const SIDES: Side[] = ["x0", "x1", "y0", "y1", "z0", "z1"];
export interface BoxF { kind: "base" | "cut" | "boss"; id: string; x: number; y: number; w: number; d: number; h: number }
export interface HoleF { kind: "hole"; id: string; cx: number; cy: number; r: number }
export interface PushF { kind: "push"; id: string; face: string; dist: number }
export type Feature = BoxF | HoleF | PushF;
/** The model: the features in History order. */
export type Model = Feature[];

export const faceId = (f: string, side: Side): string => `${f}:${side}`;
export const axisOf = (side: Side): 0 | 1 | 2 => (side[0] === "x" ? 0 : side[0] === "y" ? 1 : 2);
export const copy = (m: Model): Model => m.map((f) => ({ ...f }));
const lo = (b: BoxF): V3 => [b.x, b.y, 0];
const hi = (b: BoxF): V3 => [b.x + b.w, b.y + b.d, b.h];
const sideCoord = (b: BoxF, s: Side): number => (s[1] === "0" ? lo(b) : hi(b))[axisOf(s)];
/** The way the face of a side looks: out of the material. A cut's wall looks into the cut. */
const sideSign = (b: BoxF, s: Side): 1 | -1 => ((s[1] === "0") !== (b.kind === "cut") ? -1 : 1);

export interface Patch { owner: string; axis: 0 | 1 | 2; sign: 1 | -1; c: number; /** the rectangle in the two other axes, in their order */ lo: [number, number]; hi: [number, number]; /** grid indices */ i: V3 }
export interface Solid { grid: [number[], number[], number[]]; cells: Uint8Array; holes: HoleF[]; patches: Patch[] }
export const others = (a: 0 | 1 | 2): [0 | 1 | 2, 0 | 1 | 2] => (a === 0 ? [1, 2] : a === 1 ? [0, 2] : [0, 1]);
const EPS = 1e-6;
const at = (s: Solid, i: number, j: number, k: number): boolean => {
  const [X, Y, Z] = s.grid;
  if (i < 0 || j < 0 || k < 0 || i >= X.length - 1 || j >= Y.length - 1 || k >= Z.length - 1) return false;
  return s.cells[(i * (Y.length - 1) + j) * (Z.length - 1) + k] === 1;
};

/** Whether the box features before this one had material at the point. */
function solidBefore(done: Model, f: BoxF, p: V3): boolean {
  let v = false;
  for (const b of done) {
    if (b === f) break;
    if (b.kind !== "push" && b.kind !== "hole" && [0, 1, 2].every((a) => p[a]! > lo(b)[a]! && p[a]! < hi(b)[a]!)) v = b.kind !== "cut";
  }
  return v;
}

/** The boundary patches of the cells, each with the feature side it belongs to ("?" two sides lie there, "-" none: a wall a push made). `done` is what has been applied. */
function patchesOf(s: Solid, done: Model, moved: Map<string, number>): Patch[] {
  const out: Patch[] = [];
  const n = s.grid.map((g) => g.length - 1) as V3;
  for (let i = 0; i < n[0]; i++) for (let j = 0; j < n[1]; j++) for (let k = 0; k < n[2]; k++) {
    if (!at(s, i, j, k)) continue;
    for (const axis of [0, 1, 2] as const) for (const sign of [1, -1] as const) {
      const q: V3 = [i, j, k]; q[axis] += sign;
      if (at(s, q[0], q[1], q[2])) continue;
      const idx: V3 = [i, j, k];
      const c = s.grid[axis][idx[axis] + (sign > 0 ? 1 : 0)]!;
      const [u, v] = others(axis);
      const plo: [number, number] = [s.grid[u][idx[u]]!, s.grid[v][idx[v]]!];
      const phi: [number, number] = [s.grid[u][idx[u] + 1]!, s.grid[v][idx[v] + 1]!];
      const mid: V3 = [0, 0, 0]; mid[axis] = c; mid[u] = (plo[0] + phi[0]) / 2; mid[v] = (plo[1] + phi[1]) / 2;
      const found: string[] = [];
      for (const f of done) {
        if (f.kind === "push" || f.kind === "hole") continue;
        for (const side of SIDES) {
          if (axisOf(side) !== axis || sideSign(f, side) !== sign) continue;
          if (f.kind !== "base" && side === "z0") continue; // (no face of its own at the bottom)
          const id = faceId(f.id, side);
          if (Math.abs((moved.get(id) ?? sideCoord(f, side)) - c) > EPS) continue;
          if (mid[u] < lo(f)[u] - EPS || mid[u] > hi(f)[u] + EPS || mid[v] < lo(f)[v] - EPS || mid[v] > hi(f)[v] + EPS) continue;
          // (a boss's side that runs through material already there makes no face: a wall a cut later leaves on that plane is the cut's alone)
          if (f.kind === "boss" && solidBefore(done, f, mid.map((x, a) => (a === axis ? x - sign * 1e-3 : x)) as V3)) continue;
          found.push(id);
        }
      }
      out.push({ owner: found.length === 1 ? found[0]! : found.length ? "?" : "-", axis, sign, c, lo: plo, hi: phi, i: idx });
    }
  }
  // what a push adds to a face beside it, flush with it, is more of that face (the kernel makes one face of the two, and a wall a push carries on keeps its name)
  for (let again = true; again;) {
    again = false;
    for (const p of out) {
      if (p.owner !== "-") continue;
      const next = [...new Set(out.filter((q) => q.owner !== "-" && q.owner !== "?" && q.axis === p.axis && q.sign === p.sign && touching(p, q)).map((q) => q.owner))];
      if (next.length === 1) { p.owner = next[0]!; again = true; }
    }
  }
  return out;
}
/** Two patches that share a stretch of a side, on one plane. */
function touching(a: Patch, b: Patch): boolean {
  if (Math.abs(a.c - b.c) > EPS || a.sign !== b.sign) return false;
  const over = (k: 0 | 1) => Math.min(a.hi[k], b.hi[k]) - Math.max(a.lo[k], b.lo[k]);
  return (over(0) > EPS && over(1) > -EPS) || (over(1) > EPS && over(0) > -EPS);
}

/** The connected pieces of one face (patches that share an edge). */
export function piecesOf(s: Solid, owner: string): Patch[][] {
  const mine = s.patches.filter((p) => p.owner === owner);
  const out: Patch[][] = [];
  const left = new Set(mine);
  for (const p of mine) {
    if (!left.has(p)) continue;
    left.delete(p);
    const piece = [p];
    for (let k = 0; k < piece.length; k++) for (const q of left) if (touching(piece[k]!, q)) { left.delete(q); piece.push(q); }
    out.push(piece);
  }
  return out;
}
/** A face is told apart only when no other face runs into it on the same plane (the kernel would make one face of the two). */
export function mergedFace(s: Solid, owner: string): boolean {
  const mine = s.patches.filter((p) => p.owner === owner);
  return mine.some((a) => s.patches.some((b) => b.owner !== owner && b.axis === a.axis && b.sign === a.sign && Math.abs(a.c - b.c) < EPS &&
    ((Math.min(a.hi[0], b.hi[0]) - Math.max(a.lo[0], b.lo[0]) > EPS && Math.min(a.hi[1], b.hi[1]) - Math.max(a.lo[1], b.lo[1]) > -EPS) ||
      (Math.min(a.hi[1], b.hi[1]) - Math.max(a.lo[1], b.lo[1]) > EPS && Math.min(a.hi[0], b.hi[0]) - Math.max(a.lo[0], b.lo[0]) > -EPS))));
}

/** The solid after all the features, or after those before `stop`. A push is made on the face it means, as the solid is at its place in History. */
export function solidOf(m: Model, stop?: string): Solid {
  const boxes = m.filter((f): f is BoxF => f.kind !== "push" && f.kind !== "hole");
  const grid: [number[], number[], number[]] = [[], [], []];
  for (const b of boxes) for (const a of [0, 1, 2] as const) grid[a].push(lo(b)[a], hi(b)[a]);
  for (const f of m) if (f.kind === "push") {
    const [owner, side] = f.face.split(":") as [string, Side];
    const b = boxes.find((x) => x.id === owner);
    if (!b) continue;
    const a = axisOf(side), sign = sideSign(b, side);
    let c = sideCoord(b, side);
    for (const g of m) { if (g === f) break; if (g.kind === "push" && g.face === f.face) c += sign * g.dist; }
    grid[a].push(c + sign * f.dist);
  }
  for (const a of [0, 1, 2] as const) grid[a] = [...new Set(grid[a].map((v) => Math.round(v * 1e6) / 1e6))].sort((x, y) => x - y);
  const n = grid.map((g) => Math.max(0, g.length - 1)) as V3;
  const s: Solid = { grid, cells: new Uint8Array(n[0] * n[1] * n[2]), holes: [], patches: [] };
  const done: Model = [];
  const moved = new Map<string, number>();
  const each = (fn: (mid: V3, idx: number, ijk: V3) => void) => {
    for (let i = 0; i < n[0]; i++) for (let j = 0; j < n[1]; j++) for (let k = 0; k < n[2]; k++)
      fn([(grid[0][i]! + grid[0][i + 1]!) / 2, (grid[1][j]! + grid[1][j + 1]!) / 2, (grid[2][k]! + grid[2][k + 1]!) / 2], (i * n[1] + j) * n[2] + k, [i, j, k]);
  };
  for (const f of m) {
    if (f.id === stop) break;
    if (f.kind === "hole") s.holes.push(f);
    else if (f.kind === "push") {
      s.patches = patchesOf(s, done, moved);
      const face = s.patches.filter((p) => p.owner === f.face); // (every piece: `dec_split_face_both_pieces`)
      if (face.length) {
        const { axis, sign, c } = face[0]!;
        const to = c + sign * f.dist;
        const [u, v] = others(axis);
        each((mid, idx) => {
          if (mid[axis] <= Math.min(c, to) || mid[axis] >= Math.max(c, to)) return;
          if (face.some((p) => mid[u] > p.lo[0] && mid[u] < p.hi[0] && mid[v] > p.lo[1] && mid[v] < p.hi[1])) s.cells[idx] = f.dist > 0 ? 1 : 0;
        });
        moved.set(f.face, to);
      }
    } else {
      each((mid, idx) => {
        if ([0, 1, 2].every((a) => mid[a]! > lo(f)[a]! && mid[a]! < hi(f)[a]!)) s.cells[idx] = f.kind === "cut" ? 0 : 1;
      });
    }
    done.push(f);
  }
  s.patches = patchesOf(s, done, moved);
  return s;
}

export function inside(s: Solid, p: V3): boolean {
  if (s.holes.some((h) => Math.hypot(p[0] - h.cx, p[1] - h.cy) < h.r)) return false;
  const idx = [0, 1, 2].map((a) => { const g = s.grid[a]!; let i = -1; while (i + 1 < g.length && g[i + 1]! < p[a]!) i++; return i; });
  return at(s, idx[0]!, idx[1]!, idx[2]!);
}
export function volumeOf(s: Solid): number {
  const [X, Y, Z] = s.grid;
  let v = 0;
  for (let i = 0; i < X.length - 1; i++) for (let j = 0; j < Y.length - 1; j++) for (let k = 0; k < Z.length - 1; k++) if (at(s, i, j, k)) v += (X[i + 1]! - X[i]!) * (Y[j + 1]! - Y[j]!) * (Z[k + 1]! - Z[k]!);
  for (const h of s.holes) for (let k = 0; k < Z.length - 1; k++) if (inside({ ...s, holes: [] }, [h.cx, h.cy, (Z[k]! + Z[k + 1]!) / 2])) v -= Math.PI * h.r * h.r * (Z[k + 1]! - Z[k]!);
  return v;
}
/** A hole must cross no wall of the box features, so that its wall is one round face and the volume is exact. */
export function holesClear(m: Model): boolean {
  const boxes = m.filter((f): f is BoxF => f.kind !== "push" && f.kind !== "hole");
  const holes = m.filter((f): f is HoleF => f.kind === "hole");
  return holes.every((h, i) => boxes.every((b) => {
    const k = h.r + 0.4;
    const out = h.cx + k < b.x || h.cx - k > b.x + b.w || h.cy + k < b.y || h.cy - k > b.y + b.d;
    const within = h.cx - k > b.x && h.cx + k < b.x + b.w && h.cy - k > b.y && h.cy + k < b.y + b.d;
    return out || within;
  }) && holes.every((g, j) => i === j || Math.hypot(g.cx - h.cx, g.cy - h.cy) > g.r + h.r + 0.4));
}

/** A point of a patch that no hole is in, or null. */
export function pointIn(s: Solid, p: Patch): V3 | null {
  const [u, v] = others(p.axis);
  for (const [a, b] of [[0.5, 0.5], [0.31, 0.29], [0.73, 0.67], [0.13, 0.83], [0.89, 0.11], [0.07, 0.07]]) {
    const q: V3 = [0, 0, 0];
    q[p.axis] = p.c; q[u] = p.lo[0] + (p.hi[0] - p.lo[0]) * a!; q[v] = p.lo[1] + (p.hi[1] - p.lo[1]) * b!;
    if (p.axis !== 2 || s.holes.every((h) => Math.hypot(q[0] - h.cx, q[1] - h.cy) > h.r + 0.05)) return q;
  }
  return null;
}
export const boundsOf = (ps: Patch[]): { lo: V3; hi: V3 } => {
  const l: V3 = [1e9, 1e9, 1e9], h: V3 = [-1e9, -1e9, -1e9];
  for (const p of ps) {
    const [u, v] = others(p.axis);
    l[p.axis] = Math.min(l[p.axis], p.c); h[p.axis] = Math.max(h[p.axis], p.c);
    l[u] = Math.min(l[u], p.lo[0]); h[u] = Math.max(h[u], p.hi[0]);
    l[v] = Math.min(l[v], p.lo[1]); h[v] = Math.max(h[v], p.hi[1]);
  }
  return { lo: l, hi: h };
};

/** A straight stretch of the edge two faces share: it runs along `axis` from a to b; `na`, `nb` are the faces' outward normals. */
export interface Seg { axis: 0 | 1 | 2; a: V3; b: V3; na: V3; nb: V3; convex: boolean }
const normalOf = (p: Patch): V3 => { const n: V3 = [0, 0, 0]; n[p.axis] = p.sign; return n; };
export function edgeSegs(s: Solid, fa: string, fb: string): Seg[] {
  const A = s.patches.filter((p) => p.owner === fa), B = s.patches.filter((p) => p.owner === fb);
  const raw: Seg[] = [];
  for (const p of A) for (const q of B) {
    if (p.axis === q.axis) continue;
    const run = (3 - p.axis - q.axis) as 0 | 1 | 2;
    const range = (r: Patch, a: 0 | 1 | 2): [number, number] => { if (a === r.axis) return [r.c, r.c]; const k = others(r.axis).indexOf(a); return [r.lo[k]!, r.hi[k]!]; };
    const pq = range(p, q.axis), qp = range(q, p.axis), pr = range(p, run), qr = range(q, run);
    if (q.c < pq[0] - EPS || q.c > pq[1] + EPS || p.c < qp[0] - EPS || p.c > qp[1] + EPS) continue;
    // (the edge must be a side of both patches)
    if (Math.min(Math.abs(q.c - pq[0]), Math.abs(q.c - pq[1])) > EPS || Math.min(Math.abs(p.c - qp[0]), Math.abs(p.c - qp[1])) > EPS) continue;
    const l = Math.max(pr[0], qr[0]), h = Math.min(pr[1], qr[1]);
    if (h - l < EPS) continue;
    const a: V3 = [0, 0, 0], b: V3 = [0, 0, 0];
    a[p.axis] = b[p.axis] = p.c; a[q.axis] = b[q.axis] = q.c; a[run] = l; b[run] = h;
    const qmid = (qp[0] + qp[1]) / 2;
    raw.push({ axis: run, a, b, na: normalOf(p), nb: normalOf(q), convex: (qmid - p.c) * p.sign < 0 });
  }
  const line = (g: Seg) => JSON.stringify([g.axis, g.a.filter((_, i) => i !== g.axis), g.na, g.nb, g.convex]);
  raw.sort((x, y) => (line(x) < line(y) ? -1 : line(x) > line(y) ? 1 : x.a[x.axis] - y.a[y.axis]));
  const out: Seg[] = [];
  for (const g of raw) {
    const last = out[out.length - 1];
    if (last && line(last) === line(g) && g.a[g.axis] <= last.b[last.axis] + EPS) last.b[last.axis] = Math.max(last.b[last.axis], g.b[g.axis]);
    else out.push({ ...g, a: [...g.a], b: [...g.b] });
  }
  return out;
}

// A view of triangles for a drawing (`dec_drawings`, `dec_mesh_bodies`): what `occt/drawingview.mjs` does for exact solids, for a view that has a mesh body or a carving in it. The lines are the creases (a
// mesh body), the edges between faces (an exact body seen beside one) and the outlines, where a surface turns from the eye; a piece behind any triangle of the view is hidden. Runs of straight pieces
// are put back together as lines, arcs and circles, so they can be dimensioned. Pure.
import type { ViewPiece } from "../../../operation/drawing.ts";

type V3 = readonly [number, number, number];
type V2 = [number, number];
export interface ViewMesh {
  vertices: ArrayLike<number>; triangles: ArrayLike<number>;
  /** the faces' ranges in `triangles` (by index), for an exact body: an edge between two of them is drawn; none for a mesh body, whose creases are drawn */
  faces?: readonly { start: number; count: number }[];
}

const CREASE = Math.cos((30 * Math.PI) / 180); // (a mesh body: two triangles that meet more sharply than this make a line; a sculpted surface's own bumps do not)
const BETWEEN_FACES = Math.cos((2 * Math.PI) / 180); // (an exact body: two faces that meet flatter than this are tangent, and are not drawn)
const CORNER = Math.cos((30 * Math.PI) / 180); // (a run of pieces that turns more sharply than this is two curves)
const WELD = 1e4; // (points this near, mm: 1/WELD, are one)
const STEPS = 700; // (a line is looked at this finely: the view's size over this)

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const r6 = (n: number): number => Math.round(n * 1e6) / 1e6;

interface Tri { x: number[]; y: number[]; z: number[]; v: [number, number, number] }
interface Seg { a: number; b: number }

/** `meshes` seen from `n` (a unit vector toward the eye) with `x` running to the right of the view. */
export function viewOfMeshes(meshes: readonly ViewMesh[], n: V3, x: V3): { visible: ViewPiece[]; hidden: ViewPiece[] } {
  const up = cross(n, x);
  const px: number[] = [], py: number[] = [], pz: number[] = []; // (the welded points, in the view's frame; z toward the eye)
  const tris: Tri[] = [], lines: Seg[] = [];
  for (const m of meshes) {
    const at = new Map<string, number>(), world: V3[] = [], index: number[] = [], base = px.length;
    for (let i = 0; i * 3 < m.vertices.length; i++) {
      const p: V3 = [m.vertices[3 * i]!, m.vertices[3 * i + 1]!, m.vertices[3 * i + 2]!];
      const key = `${Math.round(p[0] * WELD)},${Math.round(p[1] * WELD)},${Math.round(p[2] * WELD)}`;
      let k = at.get(key);
      if (k === undefined) { k = world.length; at.set(key, k); world.push(p); px.push(dot(p, x)); py.push(dot(p, up)); pz.push(dot(p, n)); }
      index.push(k);
    }
    const faceOf: number[] = [];
    m.faces?.forEach((f, i) => { for (let k = f.start; k < f.start + f.count; k += 3) faceOf[k / 3] = i; });
    const edges = new Map<string, { a: number; b: number; sides: { normal: V3; face: number }[] }>();
    for (let t = 0; t * 3 + 2 < m.triangles.length; t++) {
      const v = [0, 1, 2].map((j) => index[m.triangles[3 * t + j]!]!) as [number, number, number];
      if (v[0] === v[1] || v[1] === v[2] || v[2] === v[0]) continue;
      const c = cross(sub(world[v[1]]!, world[v[0]]!), sub(world[v[2]]!, world[v[0]]!)), l = Math.hypot(...c);
      if (!(l > 1e-12)) continue;
      const normal: V3 = [c[0] / l, c[1] / l, c[2] / l];
      const g = v.map((i) => base + i) as [number, number, number];
      tris.push({ x: g.map((i) => px[i]!), y: g.map((i) => py[i]!), z: g.map((i) => pz[i]!), v: g });
      for (let j = 0; j < 3; j++) {
        const a = g[j]!, b = g[(j + 1) % 3]!, key = a < b ? `${a},${b}` : `${b},${a}`;
        let e = edges.get(key);
        if (!e) { e = { a, b, sides: [] }; edges.set(key, e); }
        e.sides.push({ normal, face: faceOf[t] ?? 0 });
      }
    }
    for (const e of edges.values()) {
      const [s, o] = e.sides;
      let drawn = !o || e.sides.length > 2;
      if (!drawn) {
        const turn = dot(s!.normal, o!.normal), outline = dot(s!.normal, n) > 1e-6 !== dot(o!.normal, n) > 1e-6;
        drawn = outline || (m.faces ? s!.face !== o!.face && turn < BETWEEN_FACES : turn < CREASE);
      }
      if (drawn) lines.push({ a: e.a, b: e.b });
    }
  }
  if (!tris.length) return { visible: [], hidden: [] };

  // the triangles in squares of the view, so that a point is tested against the few that are over it
  let lo: V2 = [Infinity, Infinity], hi: V2 = [-Infinity, -Infinity], near = -Infinity, far = Infinity;
  for (let i = 0; i < px.length; i++) {
    lo = [Math.min(lo[0], px[i]!), Math.min(lo[1], py[i]!)]; hi = [Math.max(hi[0], px[i]!), Math.max(hi[1], py[i]!)];
    near = Math.max(near, pz[i]!); far = Math.min(far, pz[i]!);
  }
  const size = Math.max(hi[0] - lo[0], hi[1] - lo[1], 1e-6), cells = Math.max(1, Math.min(200, Math.round(Math.sqrt(tris.length / 2)))), cell = size / cells;
  const depthTol = 1e-4 * Math.max(size, near - far) + 1e-4;
  const col = (v: number, from: number): number => Math.max(0, Math.min(cells - 1, Math.floor((v - from) / cell)));
  const grid: Tri[][] = Array.from({ length: cells * cells }, () => []);
  for (const t of tris) {
    const [i0, i1] = [col(Math.min(...t.x), lo[0]), col(Math.max(...t.x), lo[0])], [j0, j1] = [col(Math.min(...t.y), lo[1]), col(Math.max(...t.y), lo[1])];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) grid[j * cells + i]!.push(t);
  }
  const covered = (qx: number, qy: number, qz: number, a: number, b: number): boolean => grid[col(qy, lo[1]) * cells + col(qx, lo[0])]!.some((t) => {
    if (t.v.includes(a) || t.v.includes(b)) return false; // (the triangles the line is an edge of, or touches, do not hide it)
    const [x0, x1, x2] = t.x as [number, number, number], [y0, y1, y2] = t.y as [number, number, number];
    const d = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2);
    if (Math.abs(d) < 1e-12) return false; // (seen edge on)
    const w0 = ((y1 - y2) * (qx - x2) + (x2 - x1) * (qy - y2)) / d, w1 = ((y2 - y0) * (qx - x2) + (x0 - x2) * (qy - y2)) / d, w2 = 1 - w0 - w1;
    return w0 > 1e-6 && w1 > 1e-6 && w2 > 1e-6 && w0 * t.z[0]! + w1 * t.z[1]! + w2 * t.z[2]! > qz + depthTol;
  });

  const seen: [V2, V2][] = [], unseen: [V2, V2][] = [];
  const step = size / STEPS;
  for (const { a, b } of lines) {
    const dx = px[b]! - px[a]!, dy = py[b]! - py[a]!, len = Math.hypot(dx, dy);
    if (len < 1 / WELD) continue; // (seen end on)
    const k = Math.max(1, Math.ceil(len / step));
    const point = (f: number): V2 => [px[a]! + dx * f, py[a]! + dy * f];
    let from = 0, was: boolean | null = null;
    for (let i = 0; i < k; i++) {
      const f = (i + 0.5) / k, q = point(f), is = covered(q[0], q[1], pz[a]! + (pz[b]! - pz[a]!) * f, a, b);
      if (was !== null && is !== was) { (was ? unseen : seen).push([point(from), point(i / k)]); from = i / k; }
      was = is;
    }
    (was ? unseen : seen).push([point(from), point(1)]);
  }
  return { visible: curves(seen), hidden: curves(unseen) };
}

/** The circle through three points, or null when they lie in a line. */
function circleThrough(a: V2, b: V2, c: V2): { c: V2; r: number } | null {
  const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
  if (Math.abs(d) < 1e-9) return null;
  const [a2, b2, c2] = [a[0] ** 2 + a[1] ** 2, b[0] ** 2 + b[1] ** 2, c[0] ** 2 + c[1] ** 2];
  const cx = (a2 * (b[1] - c[1]) + b2 * (c[1] - a[1]) + c2 * (a[1] - b[1])) / d, cy = (a2 * (c[0] - b[0]) + b2 * (a[0] - c[0]) + c2 * (b[0] - a[0])) / d;
  return { c: [cx, cy], r: Math.hypot(a[0] - cx, a[1] - cy) };
}

/** Short straight pieces joined where exactly two meet, cut at corners, and each run read as a line, a circle, an arc, or the points it goes through. */
function curves(segments: readonly [V2, V2][]): ViewPiece[] {
  const ids = new Map<string, number>(), pts: V2[] = [], links: number[][] = [], done = new Set<string>();
  const idOf = (p: V2): number => {
    const key = `${Math.round(p[0] * 1e3)},${Math.round(p[1] * 1e3)}`;
    let i = ids.get(key);
    if (i === undefined) { i = pts.length; ids.set(key, i); pts.push([r6(p[0]), r6(p[1])]); links.push([]); }
    return i;
  };
  for (const [a, b] of segments) {
    const [i, j] = [idOf(a), idOf(b)];
    if (i !== j && !links[i]!.includes(j)) { links[i]!.push(j); links[j]!.push(i); } // (two edges one behind another are one line)
  }
  const key = (i: number, j: number): string => (i < j ? `${i},${j}` : `${j},${i}`);
  const straightOn = (a: V2, b: V2, c: V2): boolean => {
    const u: V2 = [b[0] - a[0], b[1] - a[1]], v: V2 = [c[0] - b[0], c[1] - b[1]];
    return (u[0] * v[0] + u[1] * v[1]) / (Math.hypot(...u) * Math.hypot(...v) || 1) > CORNER;
  };
  const out: ViewPiece[] = [];
  const walk = (start: number, next: number): void => {
    const run = [start];
    let from = start, to = next;
    for (;;) {
      done.add(key(from, to));
      run.push(to);
      const on = links[to]!.filter((k) => k !== from);
      if (links[to]!.length !== 2 || done.has(key(to, on[0]!)) || !straightOn(pts[from]!, pts[to]!, pts[on[0]!]!)) break;
      [from, to] = [to, on[0]!];
    }
    out.push(...piecesOfRun(run.map((i) => pts[i]!), run[0] === run[run.length - 1]));
  };
  // (runs from their ends first, then what is left is rings)
  for (let i = 0; i < pts.length; i++) {
    const ls = links[i]!;
    const end = ls.length !== 2 || !straightOn(pts[ls[0]!]!, pts[i]!, pts[ls[1]!]!);
    if (end) for (const j of ls) if (!done.has(key(i, j))) walk(i, j);
  }
  for (let i = 0; i < pts.length; i++) for (const j of links[i]!) if (!done.has(key(i, j))) walk(i, j);
  return out;
}

function piecesOfRun(run: V2[], closed: boolean): ViewPiece[] {
  const a = run[0]!, b = run[run.length - 1]!;
  if (run.length === 2) return [{ k: "line", a, b }];
  const span = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (!closed && span > 1e-9 && run.every((q) => Math.abs((q[0] - a[0]) * (b[1] - a[1]) - (q[1] - a[1]) * (b[0] - a[0])) / span < 2e-3)) return [{ k: "line", a, b }];
  const last = run.length - (closed ? 2 : 1);
  const round = run.length >= 5 ? circleThrough(a, run[Math.round(last / 3)]!, run[Math.round((2 * last) / 3)]!) ?? circleThrough(a, run[Math.floor(last / 2)]!, b) : null;
  if (round && round.r < 1e5 && run.every((q) => Math.abs(Math.hypot(q[0] - round.c[0], q[1] - round.c[1]) - round.r) < 2e-3 * round.r + 2e-3)) {
    if (closed) return [{ k: "circle", c: [r6(round.c[0]), r6(round.c[1])], r: r6(round.r) }];
    return [{ k: "arc", a, b, mid: run[Math.floor((run.length - 1) / 2)]! }];
  }
  return [{ k: "poly", pts: run }];
}

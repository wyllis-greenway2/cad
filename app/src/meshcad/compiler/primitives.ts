// Mesh to CAD (`dec_mesh_to_cad`): a mesh read as exact surfaces. Planes, cylinders, cones, spheres and rings are fitted to its corners, each grown over the triangles that lie on it, the largest first.
// It reads both a coarse CAD export (few big triangles, corners exactly on their surfaces) and a dense scan (small triangles, every corner off by the grain, sharp edges rounded).
import type { Shape, Patch, Segmentation, V3 } from "./types.ts";
import type { Prepared } from "./prepare.ts";
import { smoothedNormals } from "./prepare.ts";
import { fitPlane, fitSphere, fitCylinder, fitCone, fitTorus, solve, normalAt, projectTo } from "./kit.ts";

type Kind = Shape["type"];
/** One surface under trial or taken: `sign` is 1 when the mesh faces the way the surface does (a pin, a ball), -1 when the other way (a hole, a hollow). A plane's `a` is always turned outward. */
interface Face { shape: Shape; sign: number }
/** The distance of a point from a surface (with its sign), and the cosine between a direction and the way the surface faces there. No lists are made: both are asked millions of times. */
interface Probe { d: (x: number, y: number, z: number) => number; n: (x: number, y: number, z: number, nx: number, ny: number, nz: number) => number }
interface Trial extends Face { seed: number; tris: Int32Array; area: number; rms: number; /** the share of the small and of the wide patch round the seed that it holds */ near: number; wide: number }

const ORDER: Kind[] = ["plane", "cylinder", "cone", "sphere", "torus"]; // (the simplest first: it wins when it does as well. Two circles lie on a cone and on a ball alike: a slanted step is the likelier)
const TRIAL = 400; // (corners a trial is fitted to: enough to tell what it is; what is taken is fitted again to many more)
const PULL = 0.25; // (how much a triangle on a scan leans to the surface of each neighbour, in units of what the grain costs: more keeps the borders where they first fell)
/** The work `segment` may spend on a scan when asked for `few`: after so many seeds tried, the faces taken must hold this share of the skin, or the mesh is no part of few large exact faces and
 * nothing is read in it. After the first twelve the rule holds only when not every seed gave a face of its own (then the faces at the best seeds are all the large faces there are; when each of
 * the twelve gave one, there may be as many again). Measured: parts that are read (a bracket with cross holes, a peg on a disc, a milled shaft, an elbow, a ball on a rod; clean, grainy and as
 * scans) hold 0.79 to 0.99 after twelve seeds and 0.89 to 0.99 after twenty-four; the skins of the video scanner (twelve parts) 0.15 to 0.59 and 0.19 to 0.73. */
const FEW: { seeds: number; share: number; always: boolean }[] = [{ seeds: 12, share: 0.7, always: false }, { seeds: 24, share: 0.8, always: true }, { seeds: 48, share: 0.88, always: true }];
const STEP = Math.cos(0.9); // (two neighbours that turn more than this are not gathered into one patch for a first fit)

function probe(s: Shape, sign: number): Probe {
  const ox = s.o[0], oy = s.o[1], oz = s.o[2];
  if (s.type === "sphere") {
    const r = s.r!;
    return {
      d: (x, y, z) => Math.sqrt((x - ox) ** 2 + (y - oy) ** 2 + (z - oz) ** 2) - r,
      n: (x, y, z, nx, ny, nz) => { const dx = x - ox, dy = y - oy, dz = z - oz, l = Math.sqrt(dx * dx + dy * dy + dz * dz); return l > 0 ? (sign * (dx * nx + dy * ny + dz * nz)) / l : 1; },
    };
  }
  const ax = s.a![0], ay = s.a![1], az = s.a![2];
  if (s.type === "plane") return { d: (x, y, z) => (x - ox) * ax + (y - oy) * ay + (z - oz) * az, n: (_x, _y, _z, nx, ny, nz) => sign * (nx * ax + ny * ay + nz * az) };
  if (s.type === "cylinder") {
    const r = s.r!;
    return {
      d: (x, y, z) => { const dx = x - ox, dy = y - oy, dz = z - oz, h = dx * ax + dy * ay + dz * az; return Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - h * h)) - r; },
      n: (x, y, z, nx, ny, nz) => {
        const dx = x - ox, dy = y - oy, dz = z - oz, h = dx * ax + dy * ay + dz * az, out = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - h * h));
        return out > 1e-12 ? (sign * (dx * nx + dy * ny + dz * nz - h * (ax * nx + ay * ny + az * nz))) / out : 1;
      },
    };
  }
  if (s.type === "cone") {
    const c = Math.cos(s.half!), sn = Math.sin(s.half!);
    return {
      d: (x, y, z) => { const dx = x - ox, dy = y - oy, dz = z - oz, h = dx * ax + dy * ay + dz * az, out = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - h * h)); return h * c + out * sn < 0 ? Math.sqrt(out * out + h * h) : out * c - h * sn; },
      n: (x, y, z, nx, ny, nz) => {
        const dx = x - ox, dy = y - oy, dz = z - oz, h = dx * ax + dy * ay + dz * az, out = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - h * h)), along = ax * nx + ay * ny + az * nz;
        return out > 1e-9 * (1 + Math.abs(h)) ? sign * (((dx * nx + dy * ny + dz * nz - h * along) / out) * c - along * sn) : 1; // (at the tip it faces every way)
      },
    };
  }
  const big = s.r!, small = s.small!;
  return {
    d: (x, y, z) => { const dx = x - ox, dy = y - oy, dz = z - oz, h = dx * ax + dy * ay + dz * az, u = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - h * h)) - big; return Math.sqrt(u * u + h * h) - small; },
    n: (x, y, z, nx, ny, nz) => {
      const dx = x - ox, dy = y - oy, dz = z - oz, h = dx * ax + dy * ay + dz * az, out = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - h * h)), u = out - big, l = Math.sqrt(u * u + h * h), along = ax * nx + ay * ny + az * nz;
      return out > 1e-12 && l > 1e-12 ? (sign * (((dx * nx + dy * ny + dz * nz - h * along) / out) * u + along * h)) / l : 1;
    },
  };
}

/** Whether two surfaces are one: the same kind, directions within `tolAngle`, places and sizes within `tolLen`. A plane's normal and the axis of a cylinder or ring may point either way; a cone's may not (it tells which way the cone opens). */
export function sameShape(a: Shape, b: Shape, tolLen: number, tolAngle: number): boolean {
  if (a.type !== b.type) return false;
  const dx = b.o[0] - a.o[0], dy = b.o[1] - a.o[1], dz = b.o[2] - a.o[2];
  if (a.type === "sphere") return Math.abs(a.r! - b.r!) <= tolLen && Math.sqrt(dx * dx + dy * dy + dz * dz) <= tolLen;
  const p = a.a!, q = b.a!, c = p[0] * q[0] + p[1] * q[1] + p[2] * q[2], cx = p[1] * q[2] - p[2] * q[1], cy = p[2] * q[0] - p[0] * q[2], cz = p[0] * q[1] - p[1] * q[0];
  if (Math.atan2(Math.sqrt(cx * cx + cy * cy + cz * cz), a.type === "cone" ? c : Math.abs(c)) > tolAngle) return false;
  const ha = dx * p[0] + dy * p[1] + dz * p[2], hb = dx * q[0] + dy * q[1] + dz * q[2], d2 = dx * dx + dy * dy + dz * dz;
  if (a.type === "plane") return Math.abs(ha) <= tolLen && Math.abs(hb) <= tolLen; // (each one's point lies in the other)
  if (a.type === "cone") return Math.sqrt(d2) <= tolLen && Math.abs(a.half! - b.half!) <= tolAngle;
  if (a.type === "torus") return Math.sqrt(d2) <= tolLen && Math.abs(a.r! - b.r!) <= tolLen && Math.abs(a.small! - b.small!) <= tolLen;
  return Math.abs(a.r! - b.r!) <= tolLen && Math.sqrt(Math.max(0, d2 - ha * ha)) <= tolLen && Math.sqrt(Math.max(0, d2 - hb * hb)) <= tolLen; // (each one's point lies on the other's axis)
}

/** The mesh read as exact surfaces.
 * - `within`: how far a corner may stand off its surface (two to three times the grain of a scan; a few microns for a CAD export).
 * - `detail`: the smallest size believed. A patch smaller than its square is dropped; on a scan so is a strip narrower than it, and a round of less than 1.5 times it that is not most of a full turn
 *   (that is how a scanner rounds a sharp edge): their triangles go to the faces on either side.
 * - `angle`: how far a triangle may face away from its surface, radians. On a coarse mesh it has to be more than half the turn between two facets of a round (0.4 lets a circle of 8 sides through).
 * - `few`: the caller wants the answer only when the mesh is made of few large surfaces (`FEW`): on a scan that is not, the reading stops after twelve or twenty-four seeds and nothing is
 *   handed back (no patch, `explained` 0) in place of a skin cut into a hundred scraps after ten times the work. A coarse mesh (no grain) is read through as ever.
 * Surfaces of one shape are one patch, also when they do not touch (a plate's top on both sides of a slot). Patches come largest first. */
export function segment(m: Prepared, opts: { within: number; detail: number; angle: number; few?: boolean }): Segmentation {
  const { nt, nv, P, T, ta, tc, adj } = m;
  const within = Math.max(opts.within, 1e-9 * m.size), detail = Math.max(opts.detail, 0), minArea = Math.max(detail * detail, 1e-12 * m.area);
  const scan = m.noise > 0.02 * within; // (a mesh with grain: a corner tells little by itself, many together tell much. `noise` reads nothing on a mesh cut from exact surfaces)
  const edge = Math.sqrt((2.31 * m.area) / Math.max(1, nt)); // (the side of a triangle of the middle size)
  const grain = m.noise;
  // on a scan a triangle's own facing is nearly worthless (grain over side length is a big angle, 50 degrees and more): the facings of all triangles round it are added up, each counted by its area.
  // (Over a patch that sum depends on the patch's rim alone, so the grain inside it cancels. Sharp edges blur by as much as they are rounded anyway. A mean that trusts like-facing neighbours more
  // fails here: it has nothing to go by.) The rougher the mesh, the wider the patch.
  const N: ArrayLike<number> = scan ? smoothedNormals(m, Math.round(Math.min(10, Math.max(3, 2 + (18 * grain) / edge))), 3.1) : m.tn;
  const angle = Math.min(1.2, Math.max(0.05, scan ? Math.max(opts.angle, 0.5) : opts.angle)), cosA = Math.cos(angle), cosSoft = 0.5;
  const soft = scan ? Math.max(2 * within, 0.6 * detail) : within; // (on a scan what is left next to a face joins it up to here: rounded edges, lumps, single corners far out)
  const costD = 1 / (scan ? 0.4 * within : within) ** 2, costA = 2 / (scan ? 0.2 : angle / 2) ** 2;
  const reach1 = Math.max(1.5 * detail, 3 * edge), reach2 = 3 * reach1;

  const label = new Int32Array(nt).fill(-1), strict = new Uint8Array(nt), faces: Face[] = [], probes: Probe[] = [], alive: boolean[] = [];

  // ---------- a triangle against a surface ----------
  const fits = (t: number, pr: Probe, tol: number, cos: number): boolean => {
    const a = 3 * T[3 * t]!, b = 3 * T[3 * t + 1]!, c = 3 * T[3 * t + 2]!;
    if (Math.abs(pr.d(P[a]!, P[a + 1]!, P[a + 2]!)) > tol || Math.abs(pr.d(P[b]!, P[b + 1]!, P[b + 2]!)) > tol || Math.abs(pr.d(P[c]!, P[c + 1]!, P[c + 2]!)) > tol) return false;
    const nx = N[3 * t]!, ny = N[3 * t + 1]!, nz = N[3 * t + 2]!;
    if (scan) return pr.n(tc[3 * t]!, tc[3 * t + 1]!, tc[3 * t + 2]!, nx, ny, nz) >= cos;
    // a big facet: the surface's facing is asked at each corner (at the middle a wrong surface through the corners can face just right)
    return pr.n(P[a]!, P[a + 1]!, P[a + 2]!, nx, ny, nz) >= cos && pr.n(P[b]!, P[b + 1]!, P[b + 2]!, nx, ny, nz) >= cos && pr.n(P[c]!, P[c + 1]!, P[c + 2]!, nx, ny, nz) >= cos;
  };
  /** How badly a triangle sits on a surface: its corners' distances and its facing, each measured in what the grain alone gives. Near where two surfaces run into each other the facing tells them apart, not the distance. */
  const cost = (t: number, pr: Probe): number => {
    const a = 3 * T[3 * t]!, b = 3 * T[3 * t + 1]!, c = 3 * T[3 * t + 2]!;
    const da = pr.d(P[a]!, P[a + 1]!, P[a + 2]!), db = pr.d(P[b]!, P[b + 1]!, P[b + 2]!), dc = pr.d(P[c]!, P[c + 1]!, P[c + 2]!);
    return ((da * da + db * db + dc * dc) / 3) * costD + (1 - pr.n(tc[3 * t]!, tc[3 * t + 1]!, tc[3 * t + 2]!, N[3 * t]!, N[3 * t + 1]!, N[3 * t + 2]!)) * costA;
  };

  // ---------- growing a surface over the mesh ----------
  const seen = new Int32Array(nt), queue = new Int32Array(nt), mark = new Int32Array(nt);
  let stampNow = 0;
  /** The triangles on the surface that hang together with those of `from` that are on it. */
  const grow = (pr: Probe, from: ArrayLike<number>, tol: number): Int32Array => {
    const stamp = ++stampNow;
    let n = 0;
    for (let i = 0; i < from.length; i++) { const t = from[i]!; if (seen[t] !== stamp) { seen[t] = stamp; if (fits(t, pr, tol, cosA)) queue[n++] = t; } }
    for (let h = 0; h < n; h++) {
      const t = queue[h]!;
      for (let k = 0; k < 3; k++) { const u = adj[3 * t + k]!; if (u >= 0 && seen[u] !== stamp) { seen[u] = stamp; if (fits(u, pr, tol, cosA)) queue[n++] = u; } }
    }
    return queue.slice(0, n);
  };
  const areaOf = (tris: ArrayLike<number>): number => { let s = 0; for (let i = 0; i < tris.length; i++) s += ta[tris[i]!]!; return s; };
  /** Corners of the triangles (thinned to about `most`) and the facing at each, for a fit. */
  const pointsOf = (tris: ArrayLike<number>, most: number, only?: Uint8Array): { p: Float64Array; nn: Float64Array } => {
    const step = Math.max(1, Math.floor((3 * tris.length) / most)), p: number[] = [], nn: number[] = [];
    for (let i = 0; i < tris.length; i += step) {
      const t = tris[i]!;
      if (only && !only[t]) continue;
      for (let k = 0; k < 3; k++) { const v = 3 * T[3 * t + k]!; p.push(P[v]!, P[v + 1]!, P[v + 2]!); nn.push(N[3 * t]!, N[3 * t + 1]!, N[3 * t + 2]!); }
    }
    return { p: Float64Array.from(p), nn: Float64Array.from(nn) };
  };
  const sane = (s: Shape): boolean => {
    const ok = (x: number | undefined): boolean => x !== undefined && Number.isFinite(x) && x > 1e-7 * m.size && x < 1e3 * m.size;
    if (!s.o.every(Number.isFinite) || (s.a && !s.a.every(Number.isFinite))) return false;
    if (s.type === "plane") return true;
    if (s.type === "cone") return s.half! > 0.004 && s.half! < 1.5;
    if (s.type === "torus") return ok(s.r) && ok(s.small) && s.small! < s.r!; // (a ring that closes its own hole is not looked for)
    return ok(s.r);
  };
  const fitted = (kind: Kind, p: Float64Array, nn: Float64Array, start: Shape | null, most = 2000, robust = scan): Shape | null => {
    const o = { huber: robust ? 1.5 : 0, most };
    const got = kind === "plane" ? fitPlane(p, null, o) : kind === "sphere" ? fitSphere(p, o) : kind === "cylinder" ? fitCylinder(p, nn, start, o) : kind === "cone" ? fitCone(p, nn, start, o) : fitTorus(p, nn, start, o);
    return got && sane(got.shape) ? got.shape : null;
  };
  /** Which way the mesh faces on the surface: a plane is turned to face with it, the others get a sign. */
  const faced = (shape: Shape, tris: ArrayLike<number>): Face => {
    const pr = probe(shape, 1), step = Math.max(1, Math.floor(tris.length / 400));
    let s = 0;
    for (let i = 0; i < tris.length; i += step) { const t = tris[i]!; s += ta[t]! * pr.n(tc[3 * t]!, tc[3 * t + 1]!, tc[3 * t + 2]!, N[3 * t]!, N[3 * t + 1]!, N[3 * t + 2]!); }
    if (shape.type === "plane") return { shape: s < 0 ? { ...shape, a: [-shape.a![0], -shape.a![1], -shape.a![2]] } : shape, sign: 1 };
    return { shape, sign: s < 0 ? -1 : 1 };
  };
  /** Root mean square and the largest distance of the triangles' corners from the surface. */
  const vmark = new Int32Array(nv);
  let vstamp = 0;
  const spread = (pr: Probe, tris: ArrayLike<number>): { rms: number; worst: number } => {
    const stamp = ++vstamp;
    let sum = 0, worst = 0, n = 0;
    for (let i = 0; i < tris.length; i++) for (let k = 0; k < 3; k++) {
      const v = T[3 * tris[i]! + k]!;
      if (vmark[v] === stamp) continue;
      vmark[v] = stamp;
      const d = Math.abs(pr.d(P[3 * v]!, P[3 * v + 1]!, P[3 * v + 2]!));
      sum += d * d; n++; if (d > worst) worst = d;
    }
    return { rms: Math.sqrt(sum / Math.max(1, n)), worst };
  };

  /** How far the triangles reach on their surface. `turn`: how far their arc about the axis rises over its chord (the radius itself for half a turn and more); `tube`: the same round the tube of a ring;
   * `along`: their length along the axis; `share`: the share of a full turn they cover (round the tube, for a ring). */
  const bins = new Uint8Array(48);
  const reachOf = (s: Shape, tris: ArrayLike<number>): { turn: number; tube: number; along: number; share: number } => {
    const a = s.a!, k: V3 = Math.abs(a[0]) < 0.6 ? [1, 0, 0] : [0, 1, 0], x: V3 = [a[1] * k[2] - a[2] * k[1], a[2] * k[0] - a[0] * k[2], a[0] * k[1] - a[1] * k[0]], lx = Math.hypot(x[0], x[1], x[2]);
    x[0] /= lx; x[1] /= lx; x[2] /= lx;
    const y: V3 = [a[1] * x[2] - a[2] * x[1], a[2] * x[0] - a[0] * x[2], a[0] * x[1] - a[1] * x[0]], big = s.type === "torus" ? s.r! : 0;
    // the middle direction of the arc, then how wide the triangles lie across it
    let mu = 0, mv = 0, mp = 0, mq = 0, lo = Infinity, hi = -Infinity;
    for (let i = 0; i < tris.length; i++) {
      const t = tris[i]!, dx = tc[3 * t]! - s.o[0], dy = tc[3 * t + 1]! - s.o[1], dz = tc[3 * t + 2]! - s.o[2], u = dx * x[0] + dy * x[1] + dz * x[2], v = dx * y[0] + dy * y[1] + dz * y[2], h = dx * a[0] + dy * a[1] + dz * a[2], out = Math.sqrt(u * u + v * v) || 1;
      mu += u / out; mv += v / out;
      if (big) { const p = out - big, l = Math.sqrt(p * p + h * h) || 1; mp += p / l; mq += h / l; }
      if (h < lo) lo = h;
      if (h > hi) hi = h;
    }
    const ml = Math.hypot(mu, mv), full = ml < 0.3 * tris.length, tl = Math.hypot(mp, mq), tfull = tl < 0.3 * tris.length; // (the directions of most of a full turn cancel)
    let s0 = Infinity, s1 = -Infinity, p0 = Infinity, p1 = -Infinity;
    bins.fill(0);
    for (let i = 0; i < tris.length; i++) {
      const t = tris[i]!, dx = tc[3 * t]! - s.o[0], dy = tc[3 * t + 1]! - s.o[1], dz = tc[3 * t + 2]! - s.o[2], u = dx * x[0] + dy * x[1] + dz * x[2], v = dx * y[0] + dy * y[1] + dz * y[2], h = dx * a[0] + dy * a[1] + dz * a[2];
      const across = (v * mu - u * mv) / (ml || 1);
      if (across < s0) s0 = across;
      if (across > s1) s1 = across;
      const p = Math.sqrt(u * u + v * v) - big;
      if (big) { const c = (h * mp - p * mq) / (tl || 1); if (c < p0) p0 = c; if (c > p1) p1 = c; }
      bins[Math.min(47, Math.floor((((big ? Math.atan2(h, p) : Math.atan2(v, u)) + Math.PI) / (2 * Math.PI)) * 48))] = 1;
    }
    const rise = (r: number, w: number, whole: boolean): number => (whole || w >= 2 * r ? r : r - Math.sqrt(r * r - (w * w) / 4));
    let on = 0;
    for (let i = 0; i < 48; i++) on += bins[i]!;
    const r = s.type === "cone" ? Math.max(Math.abs(lo), Math.abs(hi)) * Math.tan(s.half!) : s.r!;
    return { turn: rise(r, s1 - s0, full), tube: big ? rise(s.small!, p1 - p0, tfull) : 0, along: hi - lo, share: on / 48 };
  };
  /** Whether a surface is, over the triangles it holds, no more than a simpler one within what is allowed: a cylinder so wide that its piece is flat, a cone that hardly narrows, a ring that hardly
   * bends or whose tube is hardly round, a ball's cap that hardly rises. The simpler one is to be found then, not this. */
  const needless = (s: Shape, tris: ArrayLike<number>): boolean => {
    if (s.type === "plane") return false;
    if (s.type === "sphere") return areaOf(tris) / (2 * Math.PI * s.r!) < within; // (a cap's area is 2 pi r times its height)
    const q = reachOf(s, tris);
    if (s.type === "cylinder") return q.turn < within;
    // (a cone or a ring seen over less than a fifth of a turn is not told from two flats or a cylinder by a scan)
    if (s.type === "cone") return q.turn < within || q.along * Math.tan(s.half!) < within || q.along < within * Math.tan(s.half!) || (scan && q.share < 0.2);
    return q.turn < within || q.tube < within || (scan && q.share < 0.2);
  };

  // ---------- a surface from a seed ----------
  /** The triangles round `seed` that no surface has yet, not across a sharp turn, up to `reach` away (or two triangles away, on a coarse mesh). */
  const ringOf = new Int32Array(nt);
  const around = (seed: number, reach: number, turn = STEP, rings = 2): Int32Array => {
    const stamp = ++stampNow, sx = tc[3 * seed]!, sy = tc[3 * seed + 1]!, sz = tc[3 * seed + 2]!, r2 = reach * reach;
    let n = 0;
    queue[n++] = seed; seen[seed] = stamp; ringOf[seed] = 0;
    for (let h = 0; h < n && n < 6000; h++) {
      const t = queue[h]!;
      for (let k = 0; k < 3; k++) {
        const u = adj[3 * t + k]!;
        if (u < 0 || seen[u] === stamp || label[u]! >= 0) continue;
        if (N[3 * t]! * N[3 * u]! + N[3 * t + 1]! * N[3 * u + 1]! + N[3 * t + 2]! * N[3 * u + 2]! < turn) continue;
        const d2 = (tc[3 * u]! - sx) ** 2 + (tc[3 * u + 1]! - sy) ** 2 + (tc[3 * u + 2]! - sz) ** 2;
        if (d2 > r2 && ringOf[t]! >= rings) continue;
        seen[u] = stamp; ringOf[u] = ringOf[t]! + 1; queue[n++] = u;
      }
    }
    return queue.slice(0, n);
  };
  /** The patch round a seed that stops at turns clearly larger than those at the seed: its three neighbours' turns, the middle one, is what the seed's own surface turns by. */
  const tight = (seed: number): Int32Array => {
    const turns: number[] = [];
    for (let k = 0; k < 3; k++) { const u = adj[3 * seed + k]!; if (u >= 0) turns.push(N[3 * seed]! * N[3 * u]! + N[3 * seed + 1]! * N[3 * u + 1]! + N[3 * seed + 2]! * N[3 * u + 2]!); }
    turns.sort((a, b) => b - a);
    const own = Math.acos(Math.min(1, turns[Math.min(1, turns.length - 1)] ?? 1));
    return around(seed, 0, Math.cos(Math.min(0.9, 1.6 * own + 0.02)), 3);
  };
  /** The share of the area of `tris` that is marked with `stamp`. */
  const held = (tris: Int32Array, stamp: number): number => { let a = 0, all = 0; for (let i = 0; i < tris.length; i++) { const t = tris[i]!; all += ta[t]!; if (mark[t] === stamp) a += ta[t]!; } return all > 0 ? a / all : 0; };
  /** Whether the facets of a coarse mesh lie on a curved surface the way a CAD program cuts one: at least three flats, each turning about as far from the surface at its corners as the others.
   * Any two flats that meet, and any flat with one facet of the round next to it, lie on some cylinder through their corners; there one flat turns many times further than the other. */
  const group = new Int32Array(nt);
  const evenly = (tris: Int32Array, pr: Probe, stamp: number): boolean => {
    const all = areaOf(tris), g = ++stampNow;
    let flats = 0, least = Infinity, most = 0;
    for (let i = 0; i < tris.length; i++) {
      if (seen[tris[i]!] === g) continue;
      let n = 0, area = 0, turn = 1;
      group[n++] = tris[i]!; seen[tris[i]!] = g;
      for (let h = 0; h < n; h++) {
        const t = group[h]!, nx = N[3 * t]!, ny = N[3 * t + 1]!, nz = N[3 * t + 2]!;
        area += ta[t]!;
        for (let k = 0; k < 3; k++) {
          const v = 3 * T[3 * t + k]!, u = adj[3 * t + k]!;
          turn = Math.min(turn, pr.n(P[v]!, P[v + 1]!, P[v + 2]!, nx, ny, nz));
          if (u >= 0 && mark[u] === stamp && seen[u] !== g && nx * N[3 * u]! + ny * N[3 * u + 1]! + nz * N[3 * u + 2]! > 1 - 1e-10) { seen[u] = g; group[n++] = u; }
        }
      }
      const by = Math.acos(Math.min(1, turn));
      flats++; most = Math.max(most, by);
      if (area >= 0.02 * all) least = Math.min(least, by);
    }
    return flats >= 3 && most <= 3 * least + 0.01;
  };
  /** A surface of the kind fitted to `first`, then in turns grown over the mesh and fitted again to all it holds, until it holds the same. */
  let core: Int32Array = new Int32Array(0); // (the triangles right round the seed under trial)
  const develop = (kind: Kind, first: Int32Array, near: Int32Array, wide: Int32Array, seed: number, from: Shape | null = null): Trial | null => {
    const start = pointsOf(first, TRIAL), shape0 = fitted(kind, start.p, start.nn, from, TRIAL, scan && (kind === "plane" || kind === "cylinder" || kind === "sphere")); // (the dear ones are fitted once, not three times over)
    if (!shape0) return null;
    let face = faced(shape0, first), tris = first, area = -1;
    for (let round = 0; round < 8; round++) {
      // the first fit, from a small patch, may be a little off: the first rounds are let further
      const tol = within * (round === 0 ? 2 : round === 1 ? 1.4 : 1), next = grow(probe(face.shape, face.sign), tris, tol);
      if (next.length === 0) return null;
      if (round === 0 && scan) { const stamp = ++stampNow; for (let i = 0; i < next.length; i++) mark[next[i]!] = stamp; if (held(first, stamp) < 0.5) return null; } // (it does not even hold what it was fitted to: no more is spent on it)
      const a = areaOf(next), same = round >= 2 && Math.abs(a - area) <= (scan ? 0.01 : 1e-9) * a;
      tris = next; area = a;
      if (same) break;
      const pts = pointsOf(tris, TRIAL), again = fitted(kind, pts.p, pts.nn, face.shape, TRIAL, false); // (all of these lie on it already: nothing to guard against)
      if (!again) return null;
      face = faced(again, tris);
      if (round === 7) tris = grow(probe(face.shape, face.sign), tris, within);
    }
    if (tris.length === 0) return null;
    const stamp = ++stampNow;
    for (let i = 0; i < tris.length; i++) mark[tris[i]!] = stamp;
    // on a scan a surface has to hold most of what lies right round its seed: a ball hugging the rounded rim of a small flat end holds more than the flat does, but not its middle
    if (scan && (held(core, stamp) < 0.6 || needless(face.shape, tris))) return null;
    if (!scan && (mark[seed] !== stamp || (kind !== "plane" && !evenly(tris, probe(face.shape, face.sign), stamp)))) return null; // (on a scan the seed itself may be a corner far out; there the patch round it has to be held)
    return { ...face, seed, tris, area: areaOf(tris), rms: spread(probe(face.shape, face.sign), tris).rms, near: scan ? held(near, stamp) : 1, wide: held(wide, stamp) };
  };
  /** Whether the mesh round a flat bends off it: whether a bowl through the corners of `tris` near the flat lies clearly nearer to them than a flat sheet does. */
  const bent = (plane: Shape, tris: Int32Array): boolean => {
    const a = plane.a!, k: V3 = Math.abs(a[0]) < 0.6 ? [1, 0, 0] : [0, 1, 0], x: V3 = [a[1] * k[2] - a[2] * k[1], a[2] * k[0] - a[0] * k[2], a[0] * k[1] - a[1] * k[0]], lx = Math.hypot(x[0], x[1], x[2]);
    x[0] /= lx; x[1] /= lx; x[2] /= lx;
    const y: V3 = [a[1] * x[2] - a[2] * x[1], a[2] * x[0] - a[0] * x[2], a[0] * x[1] - a[1] * x[0]], step = Math.max(1, Math.floor(tris.length / 250));
    const flat: number[][] = [], bowl: number[][] = [], off: number[] = [];
    for (let i = 0; i < tris.length; i += step) for (let c = 0; c < 3; c++) {
      const v = 3 * T[3 * tris[i]! + c]!, dx = P[v]! - plane.o[0], dy = P[v + 1]! - plane.o[1], dz = P[v + 2]! - plane.o[2], d = dx * a[0] + dy * a[1] + dz * a[2];
      if (Math.abs(d) > 2 * within) continue;
      const u = dx * x[0] + dy * x[1] + dz * x[2], w = dx * y[0] + dy * y[1] + dz * y[2];
      flat.push([1, u, w]); bowl.push([1, u, w, u * u, u * w, w * w]); off.push(d);
    }
    if (off.length < 30) return true;
    const left = (rows: number[][]): number => {
      const k = solve(rows, off);
      if (!k) return Infinity;
      let sum = 0;
      for (let i = 0; i < rows.length; i++) { let d = off[i]!; for (let j = 0; j < k.length; j++) d -= k[j]! * rows[i]![j]!; sum += d * d; }
      return Math.sqrt(sum / rows.length);
    };
    return left(bowl) < 0.96 * left(flat);
  };
  /** The best surface through `seed`: of those that hold about the most, the simplest whose corners lie as well as any other's. */
  const trialAt = (seed: number): Trial | null => {
    const near = around(seed, reach1), wide = around(seed, reach2), one = Int32Array.of(seed);
    core = around(seed, reach1 / 2);
    const good = (c: Trial | null): boolean => !!c && c.near >= (scan ? 0.75 : 0.5) && (scan || c.wide >= 0.999) && c.rms <= 1.25 * grain + 0.03 * within;
    const list: Trial[] = [], add = (c: Trial | null): Trial | null => { if (c && c.near >= 0.5) { list.push(c); return c; } return null; };
    if (scan) {
      // a flat is fitted first to the triangles round the seed that face about the way it does: round a seed on a narrow face the patch reaches onto the faces next to it
      const plane = add(develop("plane", near.filter((t) => N[3 * t]! * N[3 * seed]! + N[3 * t + 1]! * N[3 * seed + 1]! + N[3 * t + 2]! * N[3 * seed + 2]! > 0.94), near, wide, seed));
      // a flat that holds the patch round the seed, and off which the mesh does not bend, is not bettered by anything richer. (Its spread is no test: a flat laid across a round of radius 5 has
      // a tenth more spread than the grain gives, and the grain is not known that well.)
      if (!(plane && plane.near >= 0.75 && !bent(plane.shape, wide))) {
        const firsts = wide.length > 1.5 * near.length ? [wide, near] : [wide], deep = depth[seed]! * 0.5 * edge;
        const every = (kind: Kind): Trial | null => { for (const f of firsts) { const c = add(develop(kind, f, near, wide, seed)); if (c) return c; } return null; };
        const cyl = every("cylinder");
        // a cone is dear to fit from nothing, cheap from the cylinder's axis
        const cone = cyl ? add(develop("cone", cyl.tris, near, wide, seed, { type: "cone", o: cyl.shape.o, a: cyl.shape.a, half: 0.2 })) : null;
        // a piece of a cone or of a ring is, over a small stretch, as good as a cylinder lying along it: only a cylinder that closes round its axis is surely one. Cones and rings from nothing
        // are tried where the seed lies inside what is left, not in the scraps between faces
        const closed = !!cyl && reachOf(cyl.shape, cyl.tris).share > 0.8;
        if (!(closed && (good(cyl) || good(cone)))) {
          const ball = every("sphere"), slant = deep >= 0.4 * detail ? every("cone") : null;
          if (!good(ball) && deep >= detail && !(closed && good(slant))) every("torus");
        }
      }
    } else {
      const plane = add(develop("plane", one, near, wide, seed));
      if (!good(plane)) {
        // on a coarse mesh the patch round the seed may reach onto the next surface (a slanted step, a flat next to a round): a patch that stops where the turn is larger than the seed's own is
        // tried first. All kinds are tried: a wrong one can fit the corners as exactly as the right one
        const firsts = [tight(seed), wide];
        const every = (kind: Kind): boolean => { for (const f of firsts) { const c = add(develop(kind, f, near, wide, seed)); if (c) return good(c); } return false; };
        let any = false;
        for (const kind of ["cylinder", "sphere", "cone"] as Kind[]) any = every(kind) || any;
        if (!any) every("torus");
      }
    }
    const plane = list.find((c) => c.shape.type === "plane");
    if (!list.length) return null;
    if (scan) {
      // the simplest kind wins unless a richer one lies clearly nearer to the corners the simple one holds (a flat laid across a round), or, for all but a flat, holds much more and as well
      // (a cylinder laid along a piece of a cone). A flat is not overruled for holding less: a cone can touch two flat faces that meet, along a line on each, and hold more than either.
      // ("nearer" counts the facing too: across a round the facing turns steadily off a flat laid on it, which shows long before the distances do)
      const mean = (pr: Probe, tris: Int32Array): number => { let sum = 0, all = 0; for (let i = 0; i < tris.length; i++) { const t = tris[i]!; sum += ta[t]! * cost(t, pr); all += ta[t]!; } return sum / (all || 1); };
      const nearer = (r: Trial, c: Trial): boolean => mean(probe(r.shape, r.sign), c.tris) < mean(probe(c.shape, c.sign), c.tris) / 1.3;
      for (let k = 0; k < ORDER.length; k++) {
        let best: Trial | null = null;
        for (const c of list) if (c.shape.type === ORDER[k] && (!best || c.area > best.area)) best = c;
        if (!best) continue;
        const c = best;
        if (!list.some((r) => ORDER.indexOf(r.shape.type) > k && (nearer(r, c) || (k > 0 && r.area > c.area / 0.7 && r.rms <= 1.15 * c.rms + 0.03 * within)))) return c;
      }
      return null;
    }
    const most = list.reduce((s, c) => Math.max(s, c.area), 0), top = list.filter((c) => c.area >= 0.9 * most), least = top.reduce((s, c) => Math.min(s, c.rms), Infinity);
    // on a coarse mesh a flat with the first facet of the round on each side lies on some ball or cylinder through all their corners, which then holds a little more than the flat: the flat is believed
    // unless the curved surface holds much more (a facet of a true round is a third of it or less)
    if (plane && plane.area >= 0.4 * most) return plane;
    for (const kind of ORDER) {
      let best: Trial | null = null;
      for (const c of top) if (c.shape.type === kind && c.rms <= 1.15 * least + 0.03 * within && (!best || c.area > best.area)) best = c;
      if (best) return best;
    }
    return null;
  };
  /** The triangles of a trial that become its own: those no surface has, and those of another surface that lie clearly better on this one. */
  const ownOf = (c: Trial): Int32Array => {
    const pr = probe(c.shape, c.sign), out: number[] = [];
    for (let i = 0; i < c.tris.length; i++) { const t = c.tris[i]!, l = label[t]!; if (l < 0 || cost(t, pr) < 0.7 * cost(t, probes[l]!) - 0.3) out.push(t); }
    return Int32Array.from(out);
  };

  /** How far, about, the innermost of the triangles lies from their rim (`inside` tells which triangles belong). A strip's is half its width. The length of the rim is no measure on a scan: it is ragged. */
  const far = new Float32Array(nt), line = new Int32Array(nt);
  const inset = (tris: ArrayLike<number>, count: number, inside: (t: number) => boolean): number => {
    let n = 0, most = 0;
    for (let i = 0; i < count; i++) {
      const t = tris[i]!, a = adj[3 * t]!, b = adj[3 * t + 1]!, c = adj[3 * t + 2]!;
      if (a < 0 || b < 0 || c < 0 || !inside(a) || !inside(b) || !inside(c)) { far[t] = 0.3 * Math.sqrt(ta[t]!); line[n++] = t; } else far[t] = Infinity;
    }
    if (n === 0) return Infinity; // (no rim at all: a closed piece)
    for (let h = 0; h < n; h++) {
      const t = line[h]!;
      if (far[t]! > most) most = far[t]!;
      for (let k = 0; k < 3; k++) {
        const u = adj[3 * t + k]!;
        if (u < 0 || !inside(u) || far[u] !== Infinity) continue;
        far[u] = far[t]! + Math.sqrt((tc[3 * u]! - tc[3 * t]!) ** 2 + (tc[3 * u + 1]! - tc[3 * t + 1]!) ** 2 + (tc[3 * u + 2]! - tc[3 * t + 2]!) ** 2);
        line[n++] = u;
      }
    }
    return most;
  };

  // ---------- the surfaces, the largest first ----------
  const dead = new Uint8Array(nt), depth = new Int32Array(nt), sharpAt = new Uint8Array(nt), covered = new Int32Array(nt);
  const turnMost = scan ? Math.cos(Math.min(0.9, Math.max(0.2, edge / (1.5 * Math.max(detail, 1e-9))))) : STEP;
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) { const u = adj[3 * t + k]!; if (u < 0 || N[3 * t]! * N[3 * u]! + N[3 * t + 1]! * N[3 * u + 1]! + N[3 * t + 2]! * N[3 * u + 2]! < turnMost) sharpAt[t] = 1; }
  /** The triangles no surface has yet, those furthest from an edge or from a taken surface first: a seed in the middle of a face is fitted best. */
  const seeds = (): number[] => {
    let n = 0, deepest = 0;
    depth.fill(-1);
    for (let t = 0; t < nt; t++) {
      if (label[t]! >= 0 || dead[t]) continue;
      let rim = sharpAt[t] === 1;
      for (let k = 0; k < 3 && !rim; k++) { const u = adj[3 * t + k]!; rim = u >= 0 && (label[u]! >= 0 || dead[u]! > 0); }
      if (rim) { depth[t] = 0; queue[n++] = t; }
    }
    for (let h = 0; h < n; h++) {
      const t = queue[h]!;
      for (let k = 0; k < 3; k++) { const u = adj[3 * t + k]!; if (u >= 0 && depth[u]! < 0 && label[u]! < 0 && !dead[u]) { depth[u] = depth[t]! + 1; deepest = depth[u]!; queue[n++] = u; } }
    }
    const list: number[] = [];
    for (let t = 0; t < nt; t++) if (label[t]! < 0 && !dead[t]) { if (depth[t]! < 0) depth[t] = deepest + 1; list.push(t); } // (a smooth closed piece has no rim at all)
    return list.sort((a, b) => depth[b]! - depth[a]! || ta[b]! - ta[a]! || a - b);
  };
  const take = (c: Trial, own: Int32Array): void => {
    const id = faces.push({ shape: c.shape, sign: c.sign }) - 1;
    probes.push(probe(c.shape, c.sign)); alive.push(true);
    for (let i = 0; i < own.length; i++) { const t = own[i]!; label[t] = id; strict[t] = 1; dead[t] = 0; }
    for (let i = 0; i < own.length; i++) for (let k = 0; k < 3; k++) { const u = adj[3 * own[i]! + k]!; if (u >= 0 && dead[u] === 1) dead[u] = 0; } // (what failed next to it may do better now that it is out of the way)
  };
  /** On a scan: what is left between the faces taken, where it is too small or too narrow to be a surface of its own (the rounded edges), is not seeded. */
  const part = new Int32Array(nt);
  const prune = (): void => {
    part.fill(-1);
    for (let s = 0; s < nt; s++) {
      if (part[s]! >= 0 || label[s]! >= 0 || dead[s]) continue;
      let n = 0, area = 0;
      queue[n++] = s; part[s] = s;
      for (let h = 0; h < n; h++) {
        const t = queue[h]!;
        area += ta[t]!;
        for (let k = 0; k < 3; k++) { const u = adj[3 * t + k]!; if (u >= 0 && label[u]! < 0 && !dead[u] && part[u]! < 0) { part[u] = s; queue[n++] = u; } }
      }
      if (area < minArea || 2 * inset(queue, n, (t) => part[t] === s) < detail) for (let h = 0; h < n; h++) dead[queue[h]!] = 2; // (2: it stays so)
    }
  };
  let failed = 0, asked = 0, firstTook = 0;
  for (let batch = 1; batch < 2000; batch++) {
    // the work allowed (`few`, on a scan): counted in seeds tried, never by the clock, so that the same mesh gives the same answer on every machine
    if (scan && opts.few && asked >= FEW[0]!.seeds) {
      const rule = FEW.filter((f) => asked >= f.seeds).pop()!;
      let held = 0;
      for (let t = 0; t < nt; t++) if (label[t]! >= 0) held += ta[t]!;
      const share = held / Math.max(m.area, 1e-300);
      if (share < rule.share && (rule.always || firstTook < FEW[0]!.seeds)) return { label: new Int32Array(nt).fill(-1), patches: [], explained: 0 };
    }
    if (scan) prune();
    const order = seeds();
    if (!order.length) break;
    if (scan && failed >= 12) break; // (on a scan what is left now is scraps between the faces; two batches of the best seeds gave nothing)
    const trials: Trial[] = [];
    let tried = 0;
    for (let i = 0; i < order.length && tried < 12; i++) {
      const s = order[i]!;
      if (covered[s] === batch || dead[s]) continue;
      tried++; asked++;
      const c = trialAt(s), own = c ? ownOf(c) : null;
      if (c && own && own.length >= (scan ? 6 : 1) && areaOf(own) >= minArea) {
        trials.push(c);
        // (with the triangles next to them: on a scan a surface holds its face but for single triangles, and each of those would be the next seed and give the same surface again)
        for (let j = 0; j < c.tris.length; j++) { const t = c.tris[j]!; covered[t] = batch; for (let k = 0; k < 3; k++) { const u = adj[3 * t + k]!; if (u >= 0) covered[u] = batch; } }
      }
      else { failed++; const kill = scan ? around(s, reach1) : Int32Array.of(s); for (let j = 0; j < kill.length; j++) dead[kill[j]!] = 1; }
    }
    // the largest first; one that an earlier one of this batch took most of is left for a later batch
    trials.sort((a, b) => b.area - a.area);
    // on a coarse mesh a lone facet of a round passes for a flat until the faces round it are taken (then the round is found from it): only what holds all of the patch round its seed is taken
    // at once, and when there is none, the largest alone
    const sure = scan ? trials : trials.filter((c) => c.wide >= 0.999);
    let took = 0;
    for (const c of sure.length ? sure : trials.slice(0, 1)) {
      const own = ownOf(c), a = areaOf(own);
      if (own.length >= (scan ? 6 : 1) && a >= minArea && a >= 0.5 * c.area) { take(c, own); took++; failed = 0; }
      else if (scan) { failed++; const kill = around(c.seed, reach1); for (let j = 0; j < kill.length; j++) dead[kill[j]!] = 1; } // (most of it went to a larger one: its seed is not tried again until a face next to it is taken)
    }
    if (batch === 1) firstTook = took;
    if (!took && trials.length) { const kill = around(order[0]!, 0, STEP, 0); for (let j = 0; j < kill.length; j++) dead[kill[j]!] = 1; } // (so that it ends)
  }

  // ---------- setting it right ----------
  const work = new Int32Array(nt), queued = new Uint8Array(nt);
  /** Each triangle to the surface, of its own and its neighbours', that it lies best on; in a scan a triangle among others of one surface leans to that one. Triangles on no surface join a neighbour's
   * when they lie within `reach` of it. Done until nothing changes. */
  const settleLabels = (reach: number): void => {
    let done = 0;
    for (let t = 0; t < nt; t++) { work[t] = t; queued[t] = 1; }
    const pull = scan ? PULL : 0;
    let head = 0, count = nt; // (a ring buffer: a triangle is looked at again when a neighbour changed)
    while (count > 0 && done < 30 * nt) {
      const t = work[head]!; head = (head + 1) % nt; count--; queued[t] = 0; done++;
      const cur = label[t]!, n0 = adj[3 * t]!, n1 = adj[3 * t + 1]!, n2 = adj[3 * t + 2]!, l0 = n0 >= 0 ? label[n0]! : -1, l1 = n1 >= 0 ? label[n1]! : -1, l2 = n2 >= 0 ? label[n2]! : -1;
      if (cur >= 0 && cur === l0 && cur === l1 && cur === l2 && strict[t]) continue;
      let best = -1, bestCost = Infinity, bestStrict = 0;
      for (let i = 0; i < 4; i++) {
        const l = i === 0 ? cur : i === 1 ? l0 : i === 2 ? l1 : l2;
        if (l < 0 || (i > 0 && l === cur) || (i > 1 && l === l0) || (i > 2 && l === l1)) continue;
        const pr = probes[l]!, isStrict = fits(t, pr, within, cosA);
        if (!isStrict) {
          if (reach <= within || bestStrict) continue;
          const a = 3 * T[3 * t]!, b = 3 * T[3 * t + 1]!, c = 3 * T[3 * t + 2]!;
          if (Math.abs(pr.d(P[a]!, P[a + 1]!, P[a + 2]!)) > reach || Math.abs(pr.d(P[b]!, P[b + 1]!, P[b + 2]!)) > reach || Math.abs(pr.d(P[c]!, P[c + 1]!, P[c + 2]!)) > reach) continue;
          if (pr.n(tc[3 * t]!, tc[3 * t + 1]!, tc[3 * t + 2]!, N[3 * t]!, N[3 * t + 1]!, N[3 * t + 2]!) < cosSoft) continue;
        }
        const c = cost(t, pr) - pull * ((l === l0 ? 1 : 0) + (l === l1 ? 1 : 0) + (l === l2 ? 1 : 0));
        if ((isStrict && !bestStrict) || (isStrict === (bestStrict === 1) && c < bestCost)) { best = l; bestCost = c; bestStrict = isStrict ? 1 : 0; }
      }
      strict[t] = bestStrict;
      if (best === cur) continue;
      label[t] = best;
      for (let k = 0; k < 3; k++) { const u = adj[3 * t + k]!; if (u >= 0 && !queued[u]) { queued[u] = 1; work[(head + count) % nt] = u; count++; } }
    }
  };
  const members = (): Int32Array[] => {
    const size = new Int32Array(faces.length);
    for (let t = 0; t < nt; t++) if (label[t]! >= 0) size[label[t]!]!++;
    const lists = Array.from(size, (k) => new Int32Array(k));
    size.fill(0);
    for (let t = 0; t < nt; t++) { const l = label[t]!; if (l >= 0) lists[l]![size[l]!++] = t; }
    return lists;
  };
  const drop = (id: number, lists: Int32Array[]): void => { alive[id] = false; const l = lists[id]!; for (let i = 0; i < l.length; i++) { label[l[i]!] = -1; strict[l[i]!] = 0; } };
  /** Each surface fitted again to the corners of the triangles that lie well on it, and not nearly as well on a surface next to it: where two surfaces run into each other (a round into a flat) the
   * triangles of either lie on both, and would pull each towards the other. */
  const refit = (): void => {
    const lists = members(), next: number[][] = faces.map(() => []), clear = new Uint8Array(nt);
    for (let t = 0; t < nt; t++) { const l = label[t]!; if (l >= 0) for (let k = 0; k < 3; k++) { const u = adj[3 * t + k]!, lu = u >= 0 ? label[u]! : -1; if (lu >= 0 && lu !== l && !next[l]!.includes(lu)) next[l]!.push(lu); } }
    for (let id = 0; id < faces.length; id++) {
      if (!alive[id]) continue;
      const f = faces[id]!, l = lists[id]!;
      let all = 0, kept = 0;
      for (let i = 0; i < l.length; i++) {
        const t = l[i]!;
        if (!strict[t]) continue;
        all++;
        // asked of the spot on this surface under the triangle, not of the triangle: which of its corners stand far out is chance, and choosing by that would bend the fit
        const q = projectTo(f.shape, [tc[3 * t]!, tc[3 * t + 1]!, tc[3 * t + 2]!]), n = normalAt(f.shape, q);
        let ok = true;
        for (const o of next[id]!) { const po = probes[o]!, d = po.d(q[0], q[1], q[2]); if (d * d * costD + (1 - f.sign * po.n(q[0], q[1], q[2], n[0], n[1], n[2])) * costA < 1) { ok = false; break; } }
        if (ok) { clear[t] = 1; kept++; }
      }
      const pts = pointsOf(l, 1500, kept >= 0.3 * all ? clear : strict);
      if (pts.p.length < 18) continue;
      const again = fitted(f.shape.type, pts.p, pts.nn, f.shape);
      if (!again) continue;
      if (again.type === "plane" && again.a![0] * f.shape.a![0] + again.a![1] * f.shape.a![1] + again.a![2] * f.shape.a![2] < 0) again.a = [-again.a![0], -again.a![1], -again.a![2]];
      faces[id] = { shape: again, sign: f.sign }; probes[id] = probe(again, f.sign);
    }
  };
  /** Surfaces of one shape made one: two that are about alike are fitted as one, and stay one when the corners of each lie as well on that as they did on their own. */
  const merge = (): void => {
    const tolLen = scan ? 3 * within : 4 * within, tolAngle = scan ? 0.1 : (4 * within) / m.size + 1e-7;
    for (let again = true; again; ) {
      again = false;
      const lists = members();
      for (let i = 0; i < faces.length && !again; i++) for (let j = i + 1; j < faces.length && !again; j++) {
        if (!alive[i] || !alive[j] || !lists[i]!.length || !lists[j]!.length) continue;
        const a = faces[i]!, b = faces[j]!;
        if (a.sign !== b.sign || !sameShape(a.shape, b.shape, tolLen + (scan ? 0.03 * (a.shape.r ?? 0) : 0), tolAngle)) continue;
        if (a.shape.type === "plane" && a.shape.a![0] * b.shape.a![0] + a.shape.a![1] * b.shape.a![1] + a.shape.a![2] * b.shape.a![2] < 0) continue; // (the two sides of a thin sheet)
        const big = lists[i]!.length >= lists[j]!.length ? a : b, both = new Int32Array(lists[i]!.length + lists[j]!.length);
        both.set(lists[i]!); both.set(lists[j]!, lists[i]!.length);
        const pts = pointsOf(both, 1500, strict), one = pts.p.length >= 18 ? fitted(big.shape.type, pts.p, pts.nn, big.shape) : null;
        if (!one) continue;
        if (one.type === "plane" && one.a![0] * big.shape.a![0] + one.a![1] * big.shape.a![1] + one.a![2] * big.shape.a![2] < 0) one.a = [-one.a![0], -one.a![1], -one.a![2]];
        const pr = probe(one, big.sign), slack = 0.1 * within;
        if (spread(pr, lists[i]!).rms > 1.2 * spread(probes[i]!, lists[i]!).rms + slack || spread(pr, lists[j]!).rms > 1.2 * spread(probes[j]!, lists[j]!).rms + slack) continue;
        faces[i] = { shape: one, sign: big.sign }; probes[i] = pr; alive[j] = false;
        for (let k = 0; k < lists[j]!.length; k++) label[lists[j]![k]!] = i;
        again = true;
      }
    }
  };
  /** What is too small to believe is given up; its triangles are free for the faces next to it. */
  const weed = (): boolean => {
    const lists = members();
    let any = false;
    for (let id = 0; id < faces.length; id++) {
      if (!alive[id]) continue;
      const l = lists[id]!, s = faces[id]!.shape;
      let gone = l.length === 0 || areaOf(l) < minArea;
      if (!gone && scan) {
        const r = s.type === "torus" ? s.small! : s.type === "cone" ? Infinity : s.type === "plane" ? Infinity : s.r!;
        gone = 2 * inset(l, l.length, (t) => label[t] === id) < detail || (r < 1.5 * detail && (s.type === "sphere" ? areaOf(l) / (4 * Math.PI * r * r) : reachOf(s, l).share) < 0.6);
      }
      if (gone) { drop(id, lists); any = true; }
    }
    return any;
  };
  /** A surface that has become, over what it holds, no more than a simpler one (see `needless`) is made that one, if the simpler one lies as well on its corners. */
  const plainer = (): void => {
    const lists = members();
    for (let id = 0; id < faces.length; id++) {
      if (!alive[id] || !lists[id]!.length) continue;
      const f = faces[id]!, l = lists[id]!;
      if (!needless(f.shape, l)) continue;
      const pts = pointsOf(l, 1500, strict), had = spread(probes[id]!, l).rms;
      for (const kind of (f.shape.type === "torus" ? ["cylinder", "sphere"] : f.shape.type === "cone" ? ["cylinder", "plane"] : ["plane"]) as Kind[]) {
        const s = pts.p.length >= 18 ? fitted(kind, pts.p, pts.nn, null) : null;
        if (!s || needless(s, l)) continue;
        const g = faced(s, l), pr = probe(g.shape, g.sign);
        if (spread(pr, l).rms > 1.1 * had + 0.05 * within) continue;
        faces[id] = g; probes[id] = pr;
        break;
      }
    }
  };
  /** A surface that lies on a larger one next to it is given to that one: pieces of a ring first taken for cylinders along its tube, before the ring was known well enough to reach them. */
  const swallow = (): void => {
    const lists = members(), next: number[][] = faces.map(() => []), areas = lists.map((l) => areaOf(l));
    for (let t = 0; t < nt; t++) { const l = label[t]!; if (l >= 0) for (let k = 0; k < 3; k++) { const u = adj[3 * t + k]!, lu = u >= 0 ? label[u]! : -1; if (lu >= 0 && lu !== l && !next[l]!.includes(lu)) next[l]!.push(lu); } }
    const order = faces.map((_, i) => i).filter((i) => alive[i] && lists[i]!.length > 0).sort((a, b) => areas[a]! - areas[b]!);
    for (const id of order) {
      const l = lists[id]!, own = probes[id]!, had = spread(own, l).rms;
      let mine = 0;
      for (let i = 0; i < l.length; i++) if (fits(l[i]!, own, within, cosA)) mine++;
      for (const o of next[id]!.sort((a, b) => areas[b]! - areas[a]!)) {
        if (!alive[o] || areas[o]! <= areas[id]!) continue;
        const pr = probes[o]!;
        let theirs = 0;
        for (let i = 0; i < l.length; i++) if (fits(l[i]!, pr, within, cosA)) theirs++;
        if (theirs < 0.9 * mine || spread(pr, l).rms > 1.15 * had + 0.05 * within) continue;
        for (let i = 0; i < l.length; i++) label[l[i]!] = o;
        alive[id] = false; areas[o] = areas[o]! + areas[id]!;
        break;
      }
    }
  };
  merge();
  for (let round = 0; round < 3; round++) { settleLabels(soft); refit(); if (scan) { plainer(); swallow(); } }
  merge();
  for (let round = 0; round < 3; round++) {
    settleLabels(soft);
    if (!weed()) break;
  }
  refit(); merge(); settleLabels(soft);

  // ---------- the answer ----------
  const lists = members(), order: number[] = [];
  for (let id = 0; id < faces.length; id++) if (alive[id] && lists[id]!.length) order.push(id);
  const areas = lists.map((l) => areaOf(l));
  order.sort((a, b) => areas[b]! - areas[a]! || a - b);
  const to = new Int32Array(faces.length).fill(-1), patches: Patch[] = [];
  let explained = 0;
  order.forEach((id, k) => {
    to[id] = k;
    const sp = spread(probes[id]!, lists[id]!);
    patches.push({ shape: faces[id]!.shape, triangles: Array.from(lists[id]!), area: areas[id]!, rms: sp.rms, worst: sp.worst });
    explained += areas[id]!;
  });
  const out = new Int32Array(nt);
  for (let t = 0; t < nt; t++) out[t] = label[t]! >= 0 ? to[label[t]!]! : -1;
  return { label: out, patches, explained: m.area > 0 ? explained / m.area : 0 };
}

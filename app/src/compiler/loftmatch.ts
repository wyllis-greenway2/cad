// Matching the sketches of a loft (`dec_loft_sketches`, `in_431`, `in_432`): a loft joins the outlines of the sketches side to side, so they must have the same number of parts. Where they do not, a
// sketch with fewer parts is split to match (a straight side cut in two at its middle, a circle turned into the same number of arcs: the shape does not change), when the step says so; else it is refused,
// with the reason. The point each outline starts at, and its direction, are the person's (`shift`, `rev`): the match goes from start to start. Pure: it reads and writes the kernel's sketch ops.
import type { KernelOp } from "./kernel/adapter.ts";

type P = [number, number];
const mid2 = (a: P, b: P): P => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const polygonOf = (op: KernelOp): { pts: P[]; mids: (P | null)[] } | null => op.shape === "polygon" ? { pts: (op.points as P[]).map((p) => [p[0], p[1]] as P), mids: ((op.mids as (P | null)[] | undefined) ?? (op.points as P[]).map(() => null)).map((m) => (m ? ([m[0], m[1]] as P) : null)) } : null;

/** How many parts a sketch has (a circle is one). */
export const partsOf = (op: KernelOp): number => (op.shape === "circle" ? 1 : ((op.points as P[] | undefined)?.length ?? 0));

/** The sketch as a polygon (a circle becomes `n` arcs through points round it: the same circle). Its shape is drawn about its own origin and then moved by `at`, which is folded in. */
function asPolygon(op: KernelOp, n: number): KernelOp {
  if (op.shape !== "circle") return op;
  const r = op.radius as number;
  const [cx, cy] = (op.at as P | undefined) ?? [0, 0];
  const pts: P[] = [], mids: P[] = [];
  for (let k = 0; k < n; k++) {
    const [t0, t1] = [(2 * Math.PI * k) / n, (2 * Math.PI * (k + 0.5)) / n];
    pts.push([cx + r * Math.cos(t0), cy + r * Math.sin(t0)]);
    mids.push([cx + r * Math.cos(t1), cy + r * Math.sin(t1)]);
  }
  const { radius: _r, at: _a, ...rest } = op;
  const id0 = (op.sides as string[] | undefined)?.[0];
  return { ...rest, shape: "polygon", points: pts, mids, ...(id0 ? { sides: pts.map((_, k) => `${id0}.${k}`) } : {}) }; // (each arc of a circle turned into arcs is named for the circle and its place)
}

/** A straight side cut in two at its middle: the longest one, until the sketch has `n` parts. Null where there is no straight side left to cut. */
function split(op: KernelOp, n: number): KernelOp | null {
  const poly = polygonOf(op);
  if (!poly) return op;
  const { pts, mids } = poly;
  const at = (op.at as P | undefined) ?? [0, 0];
  const sides = (op.sides as string[] | undefined) ? [...(op.sides as string[])] : null;
  while (pts.length < n) {
    let best = -1, len = 0;
    for (let i = 0; i < pts.length; i++) {
      if (mids[i]) continue;
      const l = Math.hypot(pts[(i + 1) % pts.length]![0] - pts[i]![0], pts[(i + 1) % pts.length]![1] - pts[i]![1]);
      if (l > len) { best = i; len = l; }
    }
    if (best < 0) return null;
    pts.splice(best + 1, 0, mid2(pts[best]!, pts[(best + 1) % pts.length]!));
    mids.splice(best + 1, 0, null);
    if (sides) sides.splice(best + 1, 0, `${sides[best]}+`); // (the second half of a side cut in two is the side's name and a +)
  }
  void at;
  return { ...op, points: pts, mids: mids.some((m) => m) ? mids : undefined, ...(sides ? { sides } : {}) };
}

/** The sketch with its outline going the other way, and then starting `shift` parts further on. */
function reorder(op: KernelOp, shift: number, rev: boolean): KernelOp {
  const poly = polygonOf(op);
  if (!poly || (!shift && !rev)) return op;
  let { pts, mids } = poly;
  let sides = (op.sides as string[] | undefined) ? [...(op.sides as string[])] : null;
  const n = pts.length;
  if (rev) {
    pts = pts.map((_, j) => pts[(n - j) % n]!);
    mids = mids.map((_, j) => mids[(n - j - 1 + n) % n] ?? null);
    if (sides) { const was = sides; sides = sides.map((_, j) => was[(n - j - 1 + n) % n]!); }
  }
  const s = ((shift % n) + n) % n;
  const out = { pts: pts.map((_, j) => pts[(j + s) % n]!), mids: mids.map((_, j) => mids[(j + s) % n] ?? null) };
  if (sides) { const was = sides; sides = sides.map((_, j) => was[(j + s) % n]!); }
  return { ...op, points: out.pts, mids: out.mids.some((m) => m) ? out.mids : undefined, ...(sides ? { sides } : {}) };
}

// ---- lining the outlines up, where a start point or a direction was chosen ----
// The kernel, left to itself, turns and starts the outlines to twist least, and would undo the choice; told not to (`asGiven`), it joins them as drawn, and two drawn opposite ways round, or from different corners,
// would twist. So they are lined up here first, each on the one before it, and the person's start and direction are counted from there: none chosen is what the kernel does on its own.
type Q = [number, number, number];
const minus = (a: Q, b: Q): Q => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Q, b: Q): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Q, b: Q): Q => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Q): Q => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mean = (pts: readonly Q[]): Q => pts.reduce((s, p) => [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length, s[2] + p[2] / pts.length] as Q, [0, 0, 0] as Q);

/** The outline's corners, and the middles of its arcs, in space; null for a sketch that has no frame or is not a polygon */
function inSpace(op: KernelOp): { corners: Q[]; all: Q[] } | null {
  const poly = polygonOf(op), fr = op.frame as { origin: Q; xDir: Q; normal: Q } | undefined;
  if (!poly || !fr) return null;
  const y = unit(cross(fr.normal, fr.xDir)), x = unit(fr.xDir);
  const put = (p: P): Q => [fr.origin[0] + x[0] * p[0] + y[0] * p[1], fr.origin[1] + x[1] * p[0] + y[1] * p[1], fr.origin[2] + x[2] * p[0] + y[2] * p[1]];
  return { corners: poly.pts.map(put), all: poly.pts.flatMap((p, i) => (poly.mids[i] ? [put(p), put(poly.mids[i]!)] : [put(p)])) };
}
/** The way the outline goes round: square to it, to the side it is seen going anticlockwise from */
const turning = (pts: readonly Q[]): Q => unit(pts.reduce((s, p, i) => { const c = cross(p, pts[(i + 1) % pts.length]!); return [s[0] + c[0], s[1] + c[1], s[2] + c[2]] as Q; }, [0, 0, 0] as Q));

function lineUp(sketches: readonly KernelOp[]): KernelOp[] {
  const centres = sketches.map((s) => mean(inSpace(s)?.corners ?? []));
  const along = (i: number): Q => unit(minus(centres[Math.min(i + 1, centres.length - 1)]!, centres[Math.max(i - 1, 0)]!));
  const out: KernelOp[] = [...sketches];
  for (let i = 1; i < out.length; i++) {
    const before = inSpace(out[i - 1]!);
    let here = inSpace(out[i]!);
    if (!before || !here || before.corners.length !== here.corners.length) continue;
    const n0 = turning(before.all);
    let n1 = turning(here.all);
    const [s0, s1] = [dot(n0, along(i - 1)), dot(n1, along(i))];
    // (the same way round along the loft; where the loft runs in the outlines' own plane, the same way round as seen)
    if (Math.abs(s0) > 0.1 && Math.abs(s1) > 0.1 ? s0 * s1 < 0 : dot(n0, n1) < 0) {
      out[i] = reorder(out[i]!, 0, true);
      here = inSpace(out[i]!)!;
      n1 = turning(here.all);
    }
    // the start nearest the one before: its corners about its middle, turned as far as the plane is turned from the one before, against this one's
    const v = cross(n0, n1), c = dot(n0, n1), k = 1 / (1 + c || 1);
    const turned = (p: Q): Q => { const a = cross(v, p), b = cross(v, a); return [p[0] + a[0] + b[0] * k, p[1] + a[1] + b[1] * k, p[2] + a[2] + b[2] * k]; };
    const was = before.corners.map((p) => turned(minus(p, centres[i - 1]!))), is = here.corners.map((p) => minus(p, centres[i]!)), n = is.length;
    let best = 0, least = Infinity;
    for (let s = 0; s < n; s++) {
      const off = was.reduce((sum, p, j) => sum + Math.hypot(...minus(is[(j + s) % n]!, p)) ** 2, 0);
      if (off < least - 1e-9) { least = off; best = s; }
    }
    out[i] = reorder(out[i]!, best, false);
  }
  return out;
}

/**
 * The sketches ready to loft, or why not. `sketches` are the outlines in order; `shift` and `rev` are one per sketch; `splitToMatch` allows cutting the ones with fewer parts.
 */
export function matchSections(sketches: readonly KernelOp[], opts: { shift?: readonly number[]; rev?: readonly boolean[]; splitToMatch?: boolean }): { ok: true; sketches: KernelOp[]; /** a start or a direction was chosen: the outlines are lined up here and the kernel is to join them as they are */ asGiven?: true } | { ok: false; why: string } {
  const counts = sketches.map(partsOf);
  const allCircles = sketches.every((s) => s.shape === "circle");
  let out = [...sketches];
  if (!allCircles) {
    const N = Math.max(...counts.map((c, i) => (sketches[i]!.shape === "circle" ? 0 : c)));
    const alike = counts.every((c, i) => c === N && sketches[i]!.shape !== "circle");
    if (!alike) {
      const said = counts.map((c, i) => (sketches[i]!.shape === "circle" ? "a circle" : `${c} sides`)).join(", ");
      if (!opts.splitToMatch) return { ok: false, why: `the sketches have different numbers of parts (${said}): turn on Split to match, or draw them with the same number of sides` };
      const target = Math.max(N, 3);
      const next: KernelOp[] = [];
      for (const s of out) {
        const poly = asPolygon(s, target);
        const cut = partsOf(poly) < target ? split(poly, target) : poly;
        if (!cut) return { ok: false, why: `a sketch has curved sides only, which cannot be split to match the others (${said}): draw them with the same number of sides` };
        next.push(cut);
      }
      out = next;
    }
  }
  const chosen = out.some((s, i) => s.shape === "polygon" && (!!opts.shift?.[i] || !!opts.rev?.[i])); // (a circle has no start to choose)
  if (!chosen) return { ok: true, sketches: out };
  return { ok: true, asGiven: true, sketches: lineUp(out).map((s, i) => reorder(s, opts.shift?.[i] ?? 0, !!opts.rev?.[i])) };
}

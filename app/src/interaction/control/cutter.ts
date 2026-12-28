// The Part cutter (`dec_part_cutter`): the sketcher's own Line tool, kept in hand while it goes from face to face of a part, and the
// lines drawn then cut the part. The drawing, snapping, typed lengths, constraints and dragging are the sketcher's; what is here is the
// going from one face's plane to the next, and the lines made into a cut.
import type { AppState, Env } from "./state.ts";
import { pickOpts } from "./state.ts";
import type { Intent } from "../../shared/input.ts";
import type { Vec3 } from "../../math/vec.ts";
import { sub, dot, dist, scale, add, cross, normalize } from "../../math/vec.ts";
import { armTool, planeForDrawing, finish } from "../tools.ts";
import { drawnRef } from "../../shared/ref.ts";
import { typedLength } from "../../shared/units.ts";
import type { Session } from "../session.ts";
import { projector } from "../camera.ts";
import { settings } from "../../shared/settings.ts";
import { EXPLODE_ID, goingBack } from "./assembly.ts";
import { candidatesAt } from "../picking.ts";
import { edgeNear, roundAt, snapped, surfaceHit, normalAt, surfacePath, thinned, type Mesh, type Spot } from "../cutmesh.ts";
import { planeOf } from "../objects.ts";
import { linePoints, moldingAlong } from "../molding.ts";
import { spanLoop, hullCut, merged, onSheet, runsTo, toSide, trimmed, across as acrossBox, planeThrough, folded, roundBox, boxFaces } from "../cutsurface.ts";
import { sheetHandles, startDrag, dragTo, hitHandle, type Gizmo } from "../gizmo.ts";
import { aboutDir } from "../../math/rotation.ts";
import { scene as sceneOf, run, clearSelection, refresh } from "../session.ts";
import { nextId, lookup } from "../../operation/scene.ts";
import { SPLIT_JOINTS } from "../connect.ts";
import type { Scene } from "../../operation/scene.ts";
import { curvePoints, segmentOf, normalOfPlane } from "../../operation/part.ts";
import type { Line, Plane } from "../../operation/part.ts";
import type { Ref } from "../../shared/ref.ts";
import { isCutSketch, CUT_SKETCH } from "../../operation/sketchnames.ts";

const SAY = {
  start: "draw on the part, then press Enter to cut",
  face: "click on the part",
  edge: "click the shared edge first, then go on round the next face",
  pick: "select the body to split",
  made: "drag the lines to move the cuts, then press Enter to see the pieces",
  held: "drag or constrain the lines; Enter cuts, Escape gives up",
  open: "the cut is open: draw, or drag the dots; Enter cuts",
  closed: "the loop is closed: press Enter to cut",
  none: "draw a line on the part first",
  last: "at least one cut plane stays in",
  join: "the lines must join into one line",
  miss: "that cut does not cross the part",
  trim: "draw the trim's lines, then press Enter",
};

const same = (a: Vec3, b: Vec3): boolean => dist(a, b) < 1e-3;
const say = (s: AppState, message: string): AppState => ({ ...s, session: { ...s.session, message } });

/** The lines drawn since the cutter was taken up that are still there (Undo takes them back). */
const drawn = (sc: Scene, refs: readonly Ref[]): Line[] => refs.flatMap((r) => { const p = sc.parts[r]; return p?.kind === "line" ? [p] : []; });
function pointsOf(sc: Scene, l: Line): Vec3[] | null {
  const get = lookup(sc);
  return curvePoints(get, l) ?? segmentOf(get, l.ref);
}

const meshOf = (s: AppState): Mesh | null => s.session.outcome.kernel?.mesh ?? null;
/** The way a line goes over a surface, or null for a line on a flat face; one whose dots were moved off its way goes straight. */
export function surfaceRun(sc: Scene, l: Line): { pts: Vec3[]; normals: Vec3[] } | null {
  const way = l.plane ? (sc.parts[l.plane] as Plane | undefined)?.surface : undefined, ends = way && pointsOf(sc, l);
  if (!way || !ends) return null;
  const a = ends[0]!, b = ends[ends.length - 1]!, path = way.path, first = path[0]!, last = path[path.length - 1]!;
  if (dist(a, first) < 0.01 && dist(b, last) < 0.01) return { pts: [a, ...path.slice(1, -1), b], normals: way.normals };
  if (dist(a, last) < 0.01 && dist(b, first) < 0.01) return { pts: [a, ...path.slice(1, -1).reverse(), b], normals: [...way.normals].reverse() };
  return { pts: [a, b], normals: [way.normals[0]!, way.normals[way.normals.length - 1]!] };
}

/** The last line and all that join on to it end to end: their points in order, and which of the runs they are. Lines drawn and left apart from them are not of the cut. */
function chain(runs: Vec3[][]): { pts: Vec3[]; used: number[] } {
  const left = runs.map((_, k) => k).slice(0, -1), used = [runs.length - 1];
  let got = runs[runs.length - 1]!;
  for (;;) {
    const head = got[0]!, tail = got[got.length - 1]!;
    const n = left.findIndex((k) => [runs[k]![0]!, runs[k]![runs[k]!.length - 1]!].some((e) => same(e, head) || same(e, tail)));
    if (n < 0) return { pts: got, used };
    const k = left.splice(n, 1)[0]!, r = runs[k]!, a = r[0]!, b = r[r.length - 1]!;
    used.push(k);
    got = same(a, tail) ? [...got, ...r.slice(1)] : same(b, tail) ? [...got, ...r.slice(0, -1).reverse()] : same(b, head) ? [...r.slice(0, -1), ...got] : [...r.slice(1).reverse(), ...got];
  }
}
const isClosed = (pts: readonly Vec3[]): boolean => pts.length > 3 && same(pts[0]!, pts[pts.length - 1]!);

/** Where the next segment starts: the end of the last line drawn since the pen was taken up, unless the lines have come round to their start. */
function penAt(sc: Scene, cut: NonNullable<AppState["partCut"]>): Vec3 | null {
  const lines = drawn(sc, cut.lines.slice(cut.from)), last = lines[lines.length - 1];
  if (!last) return null;
  const runs = drawn(sc, cut.lines).flatMap((l) => { const p = pointsOf(sc, l); return p ? [p] : []; });
  return isClosed(chain(runs).pts) ? null : pointsOf(sc, last)?.at(-1) ?? null;
}

/** The cut the lines make, and its seam: the sheets it would be made along, run out past the part. It is always a whole cut, however little is drawn. */
interface Plan { strokes: Record<string, unknown>[]; body: string; sheets: Vec3[][]; into: Vec3; /** each run of joined lines, with its own sheets */ seams: Seam[] }
/** A cut plane: the lines that make it (the first names it), and where it is shown. */
export interface Seam { key: Ref; lines: Ref[]; sheets: Vec3[][] }

/** How far past the point where lines of one seam meet each of them is run on. */
const MEET = 0.01;

/** A click lands a millionth of a millimetre off the face, and a surface that stops that short of it cuts nothing: a number that close to a round one is the round one. */
const clean = (x: number): number => { const r = Math.round(x * 1000) / 1000; return Math.abs(x - r) < 1e-5 ? r : x; };

/** The plan of the cut, or why there is none. Lines that join end to end are one seam; a seam that ends on an earlier one cuts only the pieces its lines are on. */
export function planCut(s: AppState): Plan | string {
  if (s.partCut?.trim) return SAY.none; // (its lines cut nothing)
  const off = new Set(s.partCut?.off ?? []), sc = sceneOf(s.session), all = drawn(sc, s.partCut?.lines ?? []).filter((l) => !off.has(l.ref)); // (a plane left out takes no part)
  if (!all.length) return SAY.none;
  const over = all.map((l) => surfaceRun(sc, l));
  const every = all.map((l, k) => over[k]?.pts ?? pointsOf(sc, l));
  if (every.some((r) => !r)) return SAY.join;
  const planes = all.map((l) => (l.plane ? (sc.parts[l.plane] as Plane | undefined) : undefined));
  if (planes.some((p) => !p)) return SAY.join;
  // the body the lines are on: the smallest whose box holds them all (a plane drawn on before an earlier cut still names the body it was on then)
  const size = (b: { bbox?: { min: readonly number[]; max: readonly number[] } }): number => [0, 1, 2].reduce((v, i) => v * (b.bbox!.max[i]! - b.bbox!.min[i]! + 0.01), 1);
  const points = (every as Vec3[][]).flat();
  const moved = planes.find((p) => p!.through)?.body; // (a sheet moved by its handles knows its body: its lines may stand off it now)
  const body = Object.values(sc.parts).flatMap((p) => (p.kind === "body" && p.bbox ? [p] : [])).filter((b) => (moved !== undefined ? b.id === moved : points.every((p) => [0, 1, 2].every((i) => p[i]! >= b.bbox!.min[i]! - 0.05 && p[i]! <= b.bbox!.max[i]! + 0.05)))).sort((a, b) => size(a) - size(b))[0];
  if (!body?.id) return SAY.face;
  const low = body.bbox!.min, high = body.bbox!.max, near = (p: Vec3): Vec3 => [clean(p[0] - low[0]!), clean(p[1] - low[1]!), clean(p[2] - low[2]!)];
  const across = Math.hypot(...[0, 1, 2].map((a) => high[a]! - low[a]!)), margin = Math.max(2, across * 0.08);
  const plan: Plan = { strokes: [], body: body.id, sheets: [], seams: [], into: scale(over[0]?.normals[0] ?? normalOfPlane(planes[0]!), -1) };
  const ends = (k: number): Vec3[] => [every[k]![0]!, every[k]![every[k]!.length - 1]!];
  const touch = (a: number, b: number): boolean => ends(a).some((p) => ends(b).some((q) => same(p, q)));
  const box = { low: low as unknown as Vec3, high: high as unknown as Vec3 };
  const wide = { low: box.low.map((v) => v - margin) as unknown as Vec3, high: box.high.map((v) => v + margin) as unknown as Vec3 };
  // the lines that join, end to end or where several meet: one seam
  const seams: number[][] = [];
  let left = all.map((_, k) => k);
  while (left.length) {
    const used = [left[0]!];
    for (let n = 0; n < used.length; n++) used.push(...left.filter((k) => !used.includes(k) && touch(k, used[n]!)));
    left = left.filter((k) => !used.includes(k));
    seams.push(used);
  }
  // each line as it is drawn, taken through the part: what another cut's end can stand on
  const drawnSheets = seams.map((used) => used.flatMap((k): Vec3[][] => {
    const way = over[k];
    if (way) return way.pts.slice(1).flatMap((q, i) => { // (over a surface: the strip through it, in triangles)
      const p = way.pts[i]!, n = way.normals[i]!, m = way.normals[i + 1]!, a = add(p, scale(n, margin)), b = add(q, scale(m, margin)), c = add(q, scale(m, -across)), e = add(p, scale(n, -across));
      return [[a, b, c], [a, c, e]];
    });
    const into1 = scale(normalOfPlane(planes[k]!), -1), deep = [0, 1, 2].reduce((v, a) => v + Math.abs(into1[a]!) * (high[a]! - low[a]!), 0), line = every[k]!;
    return line.slice(1).map((q, i): Vec3[] => [add(line[i]!, scale(into1, -margin)), add(q, scale(into1, -margin)), add(q, scale(into1, deep + margin)), add(line[i]!, scale(into1, deep + margin))]);
  }));
  // the ends of a seam's lines that no other of its lines goes on from, each with the point before it
  const freeEnds = (used: number[]): [Vec3, Vec3][] => used.flatMap((k): [Vec3, Vec3][] => { const r = every[k]!; return [[r[0]!, r[1]!], [r[r.length - 1]!, r[r.length - 2]!]]; }).filter(([e]) => used.filter((j) => ends(j).some((q) => same(q, e))).length === 1);
  const stands = (a: number, b: number): boolean => freeEnds(seams[a]!).some(([e]) => drawnSheets[b]!.some((q) => onSheet(e, q)));
  // a seam that ends on another comes after it, whichever was drawn first
  const order: number[] = [];
  for (let rest = seams.map((_, n) => n); rest.length;) {
    const next = rest.find((a) => !rest.some((b) => b !== a && stands(a, b) && !stands(b, a))) ?? rest[0]!;
    order.push(next);
    rest = rest.filter((n) => n !== next);
  }
  const made: { seam: number; sheets: Vec3[][] }[] = []; // (the surfaces of the seams planned so far)
  for (const [turn, at] of order.entries()) {
    const used = seams[at]!, from = plan.sheets.length, first = plan.strokes.length;
    // the earlier cuts it ends on, or points at: it goes only as far as them
    const through = used.some((k) => planes[k]!.through);
    const stops = through ? [] : made.filter((m) => freeEnds(used).some(([end, next]) => drawnSheets[m.seam]!.some((q) => onSheet(end, q)) || runsTo(end, normalize(sub(end, next)), m.sheets, box)));
    const close = (rim: Vec3[][] = []): void => { // (`rim`: shown round the cut and nothing else)
      if (stops.length) {
        // points along the lines drawn: the kernel cuts the pieces these are on, and no other, however the earlier cut lies
        const along = used.flatMap((k) => every[k]!.slice(1).flatMap((q, i) => [0.125, 0.375, 0.625, 0.875].map((f) => add(every[k]![i]!, scale(sub(q, every[k]![i]!), f)))));
        for (const stroke of plan.strokes.slice(first)) Object.assign(stroke, { g: turn, on: along.map(near) });
        let shown = plan.sheets.splice(from);
        for (const m of stops) {
          const clear = along.filter((p) => !m.sheets.some((q) => onSheet(p, q))), mid = scale(clear.reduce((a, p) => add(a, p), [0, 0, 0] as Vec3), 1 / (clear.length || 1));
          if (clear.length) shown = shown.flatMap((q) => trimmed(q, m.sheets, mid));
        }
        plan.sheets.push(...shown);
      }
      made.push({ seam: at, sheets: plan.sheets.slice(from) });
      plan.sheets.push(...rim);
      const mine = used.map((k) => all[k]!.ref);
      plan.seams.push({ key: mine[0]!, lines: mine, sheets: plan.sheets.slice(from) });
    };
    const on = used.map((k) => planes[k]!), out = normalOfPlane(on[0]!), into = scale(out, -1);
    const flats = on.map((p) => ({ at: p.at, n: normalOfPlane(p) }));
    const flat = flats.every((f) => Math.abs(dot(f.n, out)) > 1 - 1e-6 && Math.abs(dot(sub(f.at, on[0]!.at), out)) < 1e-4);
    const branched = used.some((k) => ends(k).some((p) => used.filter((j) => ends(j).some((q) => same(p, q))).length > 2));
    const sheet = (pts: readonly Vec3[]): void => { plan.sheets.push([...pts]); };
    if (through) {
      const done = throughSeam(used, every as Vec3[][], on, { box, wide, margin, branched });
      if (typeof done === "string") return done;
      done.sheets.forEach(sheet);
      plan.strokes.push(...done.strokes.map((x) => ({ ...x, p: x.p.map(near), ...(x.faces ? { faces: x.faces.map((f) => f.map(near)) } : {}) })));
      close();
      continue;
    }
    // (lines over one flat face only, bent or not: they go straight through from it, as lines sketched on it do; spanned on their points they would lie on the face and cut nothing)
    if (used.some((k) => over[k]) && chain(used.map((k) => every[k]!)).pts.length > 2 && wayOff(used.flatMap((k) => every[k]!), on)) {
      const done = throughSeam(used, every as Vec3[][], on, { box, wide, margin, branched });
      if (typeof done === "string") return done;
      done.sheets.forEach(sheet);
      plan.strokes.push(...done.strokes.map((x) => ({ ...x, p: x.p.map(near), ...(x.faces ? { faces: x.faces.map((f) => f.map(near)) } : {}) })));
      close();
      continue;
    }
    if (used.some((k) => over[k])) {
      const done = surfaceSeam(s, used, every as Vec3[][], over, on, { box: wide, margin });
      if (typeof done === "string") return done;
      done.sheets.forEach(sheet);
      plan.strokes.push({ d: scale(done.out, -1), p: done.pts.map(near), faces: done.faces.map((f) => f.map(near)) });
      close(done.rim);
      continue;
    }
    if (branched && !flat) {
      // more than one ring: the flat faces that join all the points
      const faces = hullCut(used.flatMap((k) => every[k]!), used.map((k) => every[k]![Math.floor((every[k]!.length - 1) / 2)]!).map((p, n) => (every[used[n]!]!.length === 2 ? scale(add(p, every[used[n]!]![1]!), 0.5) : p)), flats);
      if (!faces?.length) return SAY.join;
      faces.forEach(sheet);
      const all2 = faces.flat();
      plan.strokes.push({ d: into, p: all2.slice(0, 2).map(near), faces: faces.map((f) => f.map(near)) });
      close();
      continue;
    }
    const got = chain(used.map((k) => every[k]!));
    let pts = got.pts;
    const closed = isClosed(pts);
    if (closed) pts = pts.slice(0, -1);
    // lines round from face to face that do not close, and not all in one plane: the loop is completed the straightest way over the part from their end back to their start, and cut as a closed one
    const way = !flat && !closed && !stops.length && !planeThrough(pts) ? roundBox(pts[pts.length - 1]!, pts[0]!, box, flats) : null;
    if (way) pts = [...pts, ...way];
    if (!flat && !closed && !way) {
      // in one plane: the whole of it. Ending on an earlier cut, or off the part's sides: two half planes folded on a line, or closed straight across, below
      const one = planeThrough(pts), faces = one ? [acrossBox(one.at, one.n, wide)] : folded(pts, wide);
      if (faces) {
        faces.forEach(sheet);
        plan.strokes.push({ d: into, p: pts.map(near), faces: faces.map((f) => f.map(near)) });
        close();
        continue;
      }
    }
    const middle = scale(pts.reduce((a, p) => add(a, p), [0, 0, 0] as Vec3), 1 / pts.length);
    if (flat) {
      // straight through from that face; an open line's ends run on out of the part
      const deep = [0, 1, 2].reduce((v, a) => v + Math.abs(into[a]!) * (high[a]! - low[a]!), 0);
      const runs = branched ? used.map((k) => ({ pts: every[k]!, closed: false })) : [{ pts, closed }];
      for (const run1 of runs) {
        const line = run1.pts, shut = run1.closed, last = line.length - 1;
        /** an end: how far the cut is run on, and how far it is shown run on */
        const ran = (end: Vec3, next: Vec3): [number, number] => {
          if (branched && used.filter((k) => ends(k).some((q) => same(q, end))).length > 1) return [MEET, MEET]; // (where the lines meet)
          return [across, toSide(end, normalize(sub(end, next)), box) + margin];
        };
        const [e0, s0] = shut ? [0, 0] : ran(line[0]!, line[1]!), [e1, s1] = shut ? [0, 0] : ran(line[last]!, line[last - 1]!);
        const run2 = shut ? line : line.map((p, k) => (k === 0 ? add(p, scale(normalize(sub(p, line[1]!)), s0)) : k === last ? add(p, scale(normalize(sub(p, line[k - 1]!)), s1)) : p));
        for (let k = 0; k < run2.length - (shut ? 0 : 1); k++) {
          const p = run2[k]!, q = run2[(k + 1) % run2.length]!;
          plan.sheets.push([add(p, scale(into, -margin)), add(q, scale(into, -margin)), add(q, scale(into, deep + margin)), add(p, scale(into, deep + margin))]);
        }
        plan.strokes.push({ d: into, p: line.map(near), ...(shut ? { c: true } : { e: [e0, e1] }) });
      }
      close();
      continue;
    }
    // round the part: flat triangles between the points drawn, and a hem out past the faces so that the cut goes clean through them
    const sides = boxFaces(box);
    const loop = pts.map((p) => {
      const faces: Vec3[] = [];
      used.forEach((k) => { const f = normalOfPlane(planes[k]!); if (every[k]!.some((q) => same(p, q)) && !faces.some((g) => dot(g, f) > 0.99)) faces.push(f); });
      if (way) sides.forEach((s) => { if (Math.abs(dot(sub(p, s.at), s.n)) < 0.05 && !faces.some((g) => dot(g, s.n) > 0.99)) faces.push(s.n); }); // (the completed way has no lines: the part's sides there)
      return faces.reduce((q, f) => add(q, scale(f, 0.6)), p); // (out of every face that meets there)
    });
    const n = normalize(loop.reduce((a, p, i) => add(a, cross(sub(p, middle), sub(loop[(i + 1) % loop.length]!, middle))), [0, 0, 0] as Vec3));
    const plain = pts.every((p) => Math.abs(dot(sub(p, middle), n)) < 0.05);
    // a loop's surface is inside the part, where it is not seen: it is shown standing out of the faces all the way round
    const rim = pts.flatMap((p, k): Vec3[][] => {
      const m = (k + 1) % pts.length, q = pts[m]!, out = (j: number): Vec3 => add(pts[j]!, scale(sub(loop[j]!, pts[j]!), margin / 0.6));
      const a = out(k), b = out(m), up = normalize(cross(sub(q, p), sub(a, p)));
      return Math.abs(dot(sub(b, p), up)) < 0.05 ? [[p, q, b, a]] : [[p, q, b], [p, b, a]];
    });
    if (plain) {
      sheet(pts);
      plan.strokes.push({ d: into, p: pts.map(near), c: true, loop: loop.map(near), n });
      close(rim);
      continue;
    }
    const spanned = spanLoop(pts, way ? [...flats, ...sides] : flats);
    merged(spanned).forEach(sheet);
    const hem = pts.flatMap((p, k) => { const m = (k + 1) % pts.length; return [[p, pts[m]!, loop[m]!], [p, loop[m]!, loop[k]!]]; }).filter((t) => Math.hypot(...cross(sub(t[1]!, t[0]!), sub(t[2]!, t[0]!))) > 1e-3);
    plan.strokes.push({ d: into, p: pts.map(near), c: true, faces: [...spanned, ...hem].map((f) => f.map(near)) });
    close(rim);
  }
  return plan;
}

/**
 * A seam moved or turned by its handles: it cuts right through the body wherever it stands. One flat plane: the whole of it across the part. Lines drawn on one face that bend: through the part both ways,
 * their open ends run on out of it. Faceted: the surface spanned on its points, with a skirt run outward past the part.
 */
function throughSeam(used: number[], every: Vec3[][], on: Plane[], fit: { box: { low: Vec3; high: Vec3 }; wide: { low: Vec3; high: Vec3 }; margin: number; branched: boolean }): { sheets: Vec3[][]; strokes: { d: Vec3; p: Vec3[]; faces?: Vec3[][]; c?: true; e?: number[] }[] } | string {
  const { box, wide, margin } = fit, size = Math.hypot(...sub(box.high, box.low)), mid = scale(add(box.low, box.high), 0.5);
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => [0, 1, 2].map((i) => (k & (1 << i) ? box.high[i]! : box.low[i]!)) as unknown as Vec3);
  let pts = chain(used.map((k) => every[k]!)).pts;
  const closed = isClosed(pts);
  if (closed) pts = pts.slice(0, -1);
  const face = wayOff(pts, on) ?? on[0]!.surface?.normals[0] ?? normalOfPlane(on[0]!), into = scale(face, -1); // (the face the lines are drawn on)
  const whole = (at: Vec3, n: Vec3): ReturnType<typeof throughSeam> => {
    const sides = corners.map((c) => dot(sub(c, at), n));
    if (Math.max(...sides) < 0.05 || Math.min(...sides) > -0.05) return SAY.miss;
    const face = acrossBox(at, n, wide);
    return { sheets: [face], strokes: [{ d: into, p: pts, faces: [face] }] };
  };
  const first = pts[0]!, last = pts[pts.length - 1]!;
  // (one straight line: the whole plane it stands on; lines that all lie on one face, bent or not, go straight through from it)
  const along = normalize(sub(last, first)), flat = onOneFace(pts, face);
  if (!closed && !fit.branched && pts.every((p) => Math.hypot(...cross(sub(p, first), along)) < 1e-3)) return whole(first, normalize(cross(along, face)));
  if (flat) {
    const runs = fit.branched ? used.map((k) => ({ line: every[k]!, shut: false })) : [{ line: pts, shut: closed }];
    const sheets: Vec3[][] = [], strokes = runs.map(({ line, shut }) => {
      const n = line.length - 1, far = (p: Vec3): number => 2 * size + dist(p, mid);
      const run1 = shut ? line : line.map((p, k) => (k === 0 ? add(p, scale(normalize(sub(p, line[1]!)), size)) : k === n ? add(p, scale(normalize(sub(p, line[n - 1]!)), size)) : p));
      for (let k = 0; k < run1.length - (shut ? 0 : 1); k++) {
        const p = run1[k]!, q = run1[(k + 1) % run1.length]!, deep = corners.map((c) => dot(sub(c, p), into)), a = Math.min(...deep) - margin, b = Math.max(...deep) + margin;
        sheets.push([add(p, scale(into, a)), add(q, scale(into, a)), add(q, scale(into, b)), add(p, scale(into, b))]);
      }
      return { d: into, p: line, ...(shut ? { c: true as const } : { e: [far(line[0]!), far(line[n]!)] }) };
    });
    return { sheets, strokes };
  }
  const one = planeThrough(pts);
  if (one) return whole(one.at, one.n);
  const halves = closed ? null : folded(pts, wide);
  if (halves) return { sheets: halves, strokes: [{ d: into, p: pts, faces: halves }] };
  const spanned = spanLoop(pts, on.map((p) => ({ at: p.at, n: normalOfPlane(p) }))), middle = scale(pts.reduce((a, p) => add(a, p), [0, 0, 0] as Vec3), 1 / pts.length);
  const past = pts.map((p) => add(p, scale(normalize(sub(p, middle)), 2 * size)));
  const skirt = pts.flatMap((p, k): Vec3[][] => { const m = (k + 1) % pts.length; return [[p, pts[m]!, past[m]!], [p, past[m]!, past[k]!]]; }).filter((f) => Math.hypot(...cross(sub(f[1]!, f[0]!), sub(f[2]!, f[0]!))) > 1e-3);
  return { sheets: [...merged(spanned), ...skirt], strokes: [{ d: into, p: pts, faces: [...spanned, ...skirt] }] };
}

const onOneFace = (pts: readonly Vec3[], face: Vec3): boolean => pts.every((p) => Math.abs(dot(sub(p, pts[0]!), face)) < 1e-3);
/** The way out of the one flat face all these points lie on, or null. A line over the surface knows the surface's ways out along it (slanted at an edge); a sketched one its plane's. */
const wayOff = (pts: readonly Vec3[], on: readonly Plane[]): Vec3 | null => on.flatMap((p) => p.surface?.normals ?? [normalOfPlane(p)]).find((f) => onOneFace(pts, f)) ?? null;
/** The points of these lines of the cut. */
const ofLines = (sc: Scene, refs: readonly Ref[]): Vec3[] => drawn(sc, refs).flatMap((l) => surfaceRun(sc, l)?.pts ?? pointsOf(sc, l) ?? []);
const middleOf = (pts: readonly Vec3[]): Vec3 => [0, 1, 2].map((i) => (Math.min(...pts.map((p) => p[i]!)) + Math.max(...pts.map((p) => p[i]!))) / 2) as unknown as Vec3;
/** The handles of the sheet picked, at the middle of its lines. */
export function cutGizmo(s: AppState): Gizmo | null {
  const cut = s.partCut;
  if (!cut || cut.trim || cut.preview || s.op || !(cut.picked || cut.grab)) return null;
  const seam = cut.picked ? cutPlanes(s).find((x) => x.key === cut.picked) : undefined;
  const pts = seam ? ofLines(sceneOf(s.session), seam.lines) : [];
  return pts.length ? sheetHandles(middleOf(pts), s.cam) : null;
}

/** The lines of a sheet put somewhere else: made anew on planes of their own, the old ones taken away, as one change. `at` moves a point, `way` turns a direction. */
function replaced(s: AppState, base: Session, refs: readonly Ref[], at: (p: Vec3) => Vec3, way: (d: Vec3) => Vec3, copy?: { from: Session; body: string }): { session: Session; lines: Ref[] } | null {
  const sc = sceneOf(copy?.from ?? base), lines = drawn(sc, refs), plan = planCut({ ...s, session: base }); // (`copy`: a second sheet, the first left as it is)
  const body = copy ? copy.body : typeof plan === "string" ? lines.map((l) => (l.plane ? (sc.parts[l.plane] as Plane | undefined)?.body : undefined)).find((x) => x !== undefined) : plan.body;
  const commands: Parameters<typeof run>[1][] = copy ? [] : [{ type: "deleteParts", refs: lines.map((l) => l.ref) }];
  let session: Session = { ...base, cutSketch: s.partCut!.id };
  if (!copy) session = run(session, commands[0]!);
  const planes = new Map<Ref, Ref>(), made: Ref[] = [];
  const add1 = (command: Parameters<typeof run>[1]): boolean => { const next = run(session, command); if (next.message) return false; session = next; commands.push(command); return true; };
  for (const l of lines) {
    const old = l.plane ? (sc.parts[l.plane] as Plane | undefined) : undefined, run1 = surfaceRun(sc, l), pts = pointsOf(sc, l);
    if (!old || !pts || !l.plane) return null;
    let plane = planes.get(l.plane);
    if (!plane || run1) {
      plane = drawnRef(nextId(sceneOf(session), "p"));
      if (!add1({ type: "addPart", part: { ref: plane, kind: "plane", origin: "drawn", plane: null, movable: false, at: at(old.at), u: way(old.u), v: way(old.v), through: true, ...(body !== undefined ? { body } : {}), ...(old.surface ? { surface: { path: old.surface.path.map(at), normals: old.surface.normals.map(way) } } : {}) } })) return null;
      planes.set(l.plane, plane);
    }
    const [a, b] = [at(pts[0]!), at(pts[pts.length - 1]!)], before = sceneOf(session), fin = finish(before, { ...armTool("line"), plane, points: [a, b], cursor: b });
    if (!fin || !add1(fin.command)) return null;
    made.push(...Object.values(sceneOf(session).parts).filter((p) => p.kind === "line" && p.origin === "drawn" && !p.derived && !(p.ref in before.parts) && !made.includes(p.ref)).map((p) => p.ref));
  }
  const out = run({ ...base, cutSketch: s.partCut!.id }, { type: "batch", commands });
  return out.message || !made.length ? null : { session: out, lines: made };
}

/** The picked sheet taken to where its handle has been dragged; a place where it would miss the body is not taken. */
function dragged(s: AppState, x: number, y: number, env: Env): AppState {
  const cut = s.partCut!, grab = cut.grab!, got = dragTo(grab.drag, projector(s.cam, env.w, env.h).ray(x, y), [x, y]);
  if (!got) return s;
  const c = grab.centre;
  let at: (p: Vec3) => Vec3, way = (d: Vec3): Vec3 => d;
  if (grab.drag.kind === "ring" && "value" in got) {
    const m = aboutDir(grab.drag.dir, got.value);
    way = (d) => [m[0] * d[0] + m[1] * d[1] + m[2] * d[2], m[3] * d[0] + m[4] * d[1] + m[5] * d[2], m[6] * d[0] + m[7] * d[1] + m[8] * d[2]];
    at = (p) => add(c, way(sub(p, c)));
  } else {
    const by = "pivot" in got ? sub(got.pivot, c) : scale(grab.drag.dir, got.value);
    at = (p) => add(p, by);
  }
  const put = replaced(s, grab.base, grab.lines, at, way);
  if (!put) return s;
  // (the old lines stay listed: Undo brings them back, and what is not there is passed over)
  const lines = [...new Set([...cut.lines, ...put.lines])];
  const next: AppState = { ...s, session: { ...clearSelection(put.session), message: null }, partCut: { ...cut, lines, from: lines.length, preset: false, surf: null, way: null, picked: put.lines[0]!, over: null, mark: null } };
  return typeof planCut(next) === "string" ? s : next;
}

/** The handles of the picked sheet: taken hold of, dragged, let go. Null when this is not for them. */
function onHandles(s: AppState, i: Intent, env: Env): AppState | null {
  const cut = s.partCut!;
  if (cut.grab) {
    if (i.type === "orbit" && i.cont) return dragged(s, i.x, i.y, env);
    if (i.type === "dragEnd") return { ...s, gizmoHover: null, partCut: { ...cut, grab: undefined } };
    s = { ...s, partCut: { ...cut, grab: undefined } };
  }
  if (i.type !== "orbit" && i.type !== "hover" && i.type !== "click") return null;
  if (i.type === "orbit" && (i.cont || i.view)) return null;
  const g = cutGizmo(s);
  if (!g) return null;
  const view = projector(s.cam, env.w, env.h), [x, y] = i.type === "orbit" ? [i.x - i.dx, i.y - i.dy] : [i.x, i.y], h = hitHandle(g, view.project, x, y);
  if (!h) return null;
  if (i.type === "hover") return { ...s, gizmoHover: h.id, partCut: { ...s.partCut!, over: null, way: null } };
  if (i.type === "click") return s;
  const drag = startDrag(g, h, view.ray(x, y), s.cam), seam = cutPlanes(s).find((q) => q.key === s.partCut!.picked);
  if (!drag || !seam) return s;
  return dragged({ ...s, gizmoHover: h.id, partCut: { ...s.partCut!, grab: { drag, base: s.session, lines: seam.lines, centre: g.centre } } }, i.x, i.y, env);
}

/**
 * A seam with a line over a surface: all in one plane, that plane whole; else the loop through its points, completed over the surface from the last to the first, spanned by triangles and stood out past the surface.
 */
function surfaceSeam(s: AppState, used: number[], every: Vec3[][], over: ({ pts: Vec3[]; normals: Vec3[] } | null)[], on: Plane[], fit: { box: { low: Vec3; high: Vec3 }; margin: number }): { pts: Vec3[]; faces: Vec3[][]; sheets: Vec3[][]; rim: Vec3[][]; out: Vec3 } | string {
  if (used.some((k) => ends2(every[k]!).some((p) => used.filter((j) => ends2(every[j]!).some((q) => same(p, q))).length > 2))) return SAY.join;
  const known: Spot[] = used.flatMap((k) => every[k]!.map((at, i) => ({ at, n: over[k]?.normals[i] ?? normalOfPlane(on[used.indexOf(k)]!) })));
  const normal = (p: Vec3): Vec3 => known.reduce((best, x) => (dist(x.at, p) < dist(best.at, p) ? x : best)).n;
  let pts = chain(used.map((k) => every[k]!)).pts;
  const closed = pts.length > 2 && same(pts[0]!, pts[pts.length - 1]!);
  if (closed) pts = pts.slice(0, -1);
  const out = normal(pts[0]!), one = planeThrough(pts) ?? round(used.flatMap((k) => ends2(every[k]!)), pts, normal, Math.hypot(...sub(fit.box.high, fit.box.low)) * 0.03) ?? (pts.length === 2 ? { at: pts[0]!, n: normalOfPlane(on[0]!) } : null);
  if (one) {
    const face = acrossBox(one.at, one.n, fit.box);
    return { pts, faces: [face], sheets: [face], rim: [], out };
  }
  if (!closed) {
    const mesh = meshOf(s), a = pts[pts.length - 1]!, b = pts[0]!, way = mesh && surfacePath(mesh, { at: a, n: normal(a) }, { at: b, n: normal(b) });
    if (way) {
      for (const at of way.slice(1, -1)) known.push({ at, n: normalAt(mesh!, at) ?? normal(at) });
      pts = [...pts, ...way.slice(1, -1)];
    }
  }
  // (the triangles over a loop are worked out from every three of its points: kept to a number that is quick)
  for (let off = 0.1; pts.length > 48; off *= 2) pts = thinned([...pts, pts[0]!], off).slice(0, -1);
  const lift = pts.map((p) => add(p, scale(normal(p), fit.margin))); // (out past the surface, further than the straight pieces cut under it)
  // (two flat halves, unless one of them lies on a face of the part: that one would cut nothing)
  const split = twoPlanes(pts, Math.max(0.5, Math.hypot(...sub(fit.box.high, fit.box.low)) * 0.02)), lain = split?.some((half) => known.some((f) => half.every((p) => Math.abs(dot(sub(p, f.at), f.n)) < 0.05)));
  const spanned = (split && !lain ? split : [pts]).flatMap((half) => spanLoop(half, known)); // (in triangles: points put on a round face are a little off one plane; none laid flat on a face of the part where another way spans them, or it would cut nothing)
  const rim = pts.flatMap((p, k): Vec3[][] => { const m = (k + 1) % pts.length; return [[p, pts[m]!, lift[m]!], [p, lift[m]!, lift[k]!]]; }).filter((t) => Math.hypot(...cross(sub(t[1]!, t[0]!), sub(t[2]!, t[0]!))) > 1e-3);
  return { pts, faces: [...spanned, ...rim], sheets: merged(spanned), rim, out };
}
const ends2 = (r: Vec3[]): Vec3[] => [r[0]!, r[r.length - 1]!];
/** How far the points stand off a plane through three of them that are well apart. */
function lean(pts: Vec3[]): number {
  const a = pts[0]!, far = pts.reduce((m, p) => (dist(p, a) > dist(m, a) ? p : m));
  const side = (p: Vec3): number => Math.hypot(...cross(sub(far, a), sub(p, a))), third = pts.reduce((m, p) => (side(p) > side(m) ? p : m));
  if (side(third) < 1e-6) return Infinity;
  const n = normalize(cross(sub(far, a), sub(third, a)));
  return Math.max(...pts.map((p) => Math.abs(dot(sub(p, a), n))));
}
/** A loop that lies in two nearly flat planes (a pie wedge: the radii and the sides, hinged on the axis, which is not drawn): the two pieces. The shortest hinge, where more than one does. */
function twoPlanes(pts: Vec3[], near: number): Vec3[][] | null {
  let best: Vec3[][] | null = null, short = Infinity;
  for (let i = 0; i < pts.length; i++) for (let j = i + 2; j < pts.length; j++) {
    const a = pts.slice(i, j + 1), b = [...pts.slice(j), ...pts.slice(0, i + 1)], hinge = dist(pts[i]!, pts[j]!);
    if (b.length >= 3 && hinge < short && lean(a) < near && lean(b) < near) { best = [a, b]; short = hinge; }
  }
  return best;
}
/** The plane of lines that go round the part (a ring on a cylinder): the points clicked are in one plane, the ways between them stay near it, and it crosses the surface there, not lies along it. */
function round(clicked: Vec3[], pts: Vec3[], normal: (p: Vec3) => Vec3, near: number): { at: Vec3; n: Vec3 } | null {
  const plane = planeThrough(clicked);
  return plane && pts.every((p) => Math.abs(dot(sub(p, plane.at), plane.n)) < near) && clicked.every((p) => Math.abs(dot(normal(p), plane.n)) < 0.5) ? plane : null;
}

/** The cut planes to show: those that cut, and those left out (`off`), each where it would stand by itself. */
export function cutPlanes(s: AppState): (Seam & { off: boolean })[] {
  if (!s.partCut) return [];
  const base: AppState = s.partCut.preview ? { ...s, session: s.partCut.preview.session } : s, off = new Set(s.partCut.off ?? []);
  const on = planCut(base), every = off.size ? planCut({ ...base, partCut: { ...base.partCut!, off: [] } }) : on;
  return [...(typeof on === "string" ? [] : on.seams.map((x) => ({ ...x, off: false }))), ...(typeof every === "string" || !off.size ? [] : every.seams.filter((x) => x.lines.every((l) => off.has(l))).map((x) => ({ ...x, off: true })))];
}
/** How near the pointer is to a cut plane's edge to be on it, in pixels. */
const EDGE = 8;
function planeAt(s: AppState, x: number, y: number, env: Env): (Seam & { off: boolean }) | null {
  const view = projector(s.cam, env.w, env.h);
  let best: (Seam & { off: boolean }) | null = null, near = EDGE;
  for (const seam of cutPlanes(s)) for (const sheet of seam.sheets) {
    const q = sheet.map((p) => view.project(p));
    for (let i = 0, j = q.length - 1; i < q.length; j = i++) {
      const [ax, ay] = q[j]!, [bx, by] = q[i]!, t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1)));
      const d = Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay));
      if (d < near) { near = d; best = seam; }
    }
  }
  return best;
}
/** Split part's size or joint chosen with the preview up: the pieces are shown anew, apart as they were. */
function shownAgain(s: AppState): AppState {
  const out = s.partCut?.lines.length ? cutterEnter(s) : s;
  return out.partCut?.preview ? { ...out, explodeIn: null } : out;
}
/** A plane of the preview clicked: left out of the cut, or put back, and the pieces shown again. */
function toggled(s: AppState, seam: Seam & { off: boolean }): AppState {
  const held = s.partCut!.preview!, was = s.partCut!.off ?? [];
  const off = seam.off ? was.filter((l) => !seam.lines.includes(l)) : [...was, ...seam.lines];
  if (!seam.off && cutPlanes(s).filter((x) => !x.off).length < 2) return say(s, SAY.last);
  const again = cutterEnter({ ...s, session: held.session, exploded: null, explodeKept: held.kept, explodePicks: [], partCut: { ...s.partCut!, off, preview: null } });
  return again.partCut?.preview ? { ...again, explodeIn: null /* (they are apart already) */ } : say(s, again.session.message!);
}

const boxes = (sc: Scene) => Object.values(sc.parts).flatMap((p) => (p.kind === "body" && p.bbox ? [{ ref: p.ref, box: p.bbox }] : []));

/** The cut shown before it is kept: made, the sketches it was drawn in hidden, and the pieces drawn apart. */
/** The Part cutter's pen taken up for a traced trim: the same drawing and snaps; what was drawn goes when the trim is laid. */
export const startTrimDrawing = (s: AppState): AppState => { const started = startCutting(s); return say({ ...started, partCut: { ...started.partCut!, trim: true, editing: started.session } }, SAY.trim); };

/** The trim laid along the lines drawn, on the model as it was before them. */
export function layDrawnTrim(s: AppState): AppState {
  const sc = sceneOf(s.session), answer = s.session.outcome.kernel, before = s.partCut!.editing!;
  const out: AppState = { ...s, partCut: null, tool: null, menu: null, sketchOn: null, sketchBack: null };
  const lines = s.partCut!.lines.flatMap((r) => { const p = linePoints(sc, r); return p ? [p] : []; });
  if (!lines.length || !answer) return { ...out, session: { ...before, message: null } };
  const made = moldingAlong(sceneOf(before), answer, lines, false);
  if (!made.ok) return say(s, made.why);
  let session = before;
  for (const command of made.commands) session = run(session, command, { watchAll: true });
  return { ...out, session: { ...clearSelection(session), message: null } };
}

export function cutterEnter(s: AppState): AppState {
  if (s.partCut?.trim) return layDrawnTrim(s);
  const plan = planCut(s);
  if (typeof plan === "string") return plan === SAY.none ? { ...s, partCut: null, tool: null, menu: null, session: { ...(s.partCut?.editing ?? s.session), message: plan } } : say(s, plan);
  const sc = sceneOf(s.session);
  const params = { xs: "", ys: "", zs: "", shape: "draw", inplace: 1, cuts: JSON.stringify(plan.strokes), fbody: plan.body, cutsketch: s.partCut!.id, ...(s.partCut!.off?.length ? { cutoff: s.partCut!.off.join(",") } : {}) };
  let session = run(s.session, { type: "addStep", step: { id: nextId(sc, "s"), type: "split", parts: [], params } });
  if (session.message) return say(s, session.message);
  // (kept with no eye of its own, so the step puts its lines away; the look before cutting hides them by name, the step or not)
  const shownByHand = sceneOf(session).sketchEyes?.[s.partCut!.id] !== undefined;
  const cleared = shownByHand ? run(session, { type: "sketchEyes", set: { [s.partCut!.id]: null } }) : session;
  const applied = cleared.message ? session : cleared;
  const hid = run(session, { type: "sketchEyes", set: { [s.partCut!.id]: false } });
  if (!hid.message) session = hid;
  // a piece cut out of the middle stands where the rest does, and drawing apart would not show it: the smallest piece is drawn out the way the cut was drawn
  const before = boxes(sc), made = boxes(sceneOf(session)).filter((b) => !before.some((a) => a.ref === b.ref && dist(a.box.min as Vec3, b.box.min as Vec3) < 1e-6 && dist(a.box.max as Vec3, b.box.max as Vec3) < 1e-6));
  const vol = (b: (typeof made)[number]): number => [0, 1, 2].reduce((v, i) => v * (b.box.max[i]! - b.box.min[i]! + 0.01), 1), mid = (b: (typeof made)[number]): Vec3 => [0, 1, 2].map((i) => (b.box.min[i]! + b.box.max[i]!) / 2) as unknown as Vec3;
  const amount = settings.assembly.explodeMax / 2, sorted = [...made].sort((a, b) => vol(a) - vol(b)), small = sorted[0], big = sorted[sorted.length - 1];
  const across = big ? dist(big.box.min as Vec3, big.box.max as Vec3) : 0;
  const moves = small && big && small !== big && dist(mid(small), mid(big)) < across * 0.1 ? { [small.ref]: scale(plan.into, -(across * 0.8) / amount) } : {};
  return ({ ...s, session: { ...clearSelection(session), message: null }, tool: null, menu: null, exploded: amount, explodeIn: { t0: -1, k: 0 } /* (the pieces come apart as in the exploded view, `doExplode`) */, explodeOut: null, explodeKept: { amount, moves }, partCut: { ...s.partCut!, preview: { session: s.session, applied, kept: s.explodeKept } }, jointsDue: s.partCut!.auto?.joint ? { step: sceneOf(session).steps.at(-1)!.id, kind: s.partCut!.auto.joint, shown: true } : null });
}

/** The model with the previewed cut kept, and its joints: those shown on the pieces, or (not yet worked out) put on once the kernel has made the pieces. */
function keptCut(s: AppState): Pick<AppState, "session" | "jointsDue"> {
  const held = s.partCut!.preview!, joint = s.partCut!.auto?.joint;
  let session = refresh(held.applied); // (the kernel's answers that came while it was looked at; kept from before them it stayed "Working")
  const jointsDue = joint && !held.joints ? { step: sceneOf(held.applied).steps.at(-1)!.id, kind: joint } : null;
  if (held.joints?.length) session = run(session, { type: "batch", commands: held.joints }, { watchAll: true });
  return { session: { ...clearSelection(session), message: null }, jointsDue };
}

/** While the cut is shown: Enter keeps it, Escape takes it back to the lines, the view is free, and anything else takes it back first. */
function previewing(s: AppState, i: Intent, env: Env, inner: (s: AppState, i: Intent, env: Env) => AppState): AppState {
  const held = s.partCut!.preview!;
  if ((i.type === "typed" && i.key === "Enter") || (i.type === "runAction" && (i.id === "tool:cutter" || i.id === "cutter:apply"))) return { ...s, partCut: null, ...keptCut(s), exploded: null, explodeIn: null, explodeOut: goingBack(s), explodeKept: held.kept, explodePicks: [], menu: null, sketchHid: { step: null, sketch: s.partCut!.id, after: null, said: null, centre: null } };
  const back: AppState = { ...s, session: refresh(held.session), tool: armTool("line"), exploded: null, explodeIn: null, explodeKept: held.kept, explodePicks: [], partCut: { ...s.partCut!, preview: null, over: null } }; // (the pen is in hand again, as before the look)
  if (i.type === "runAction" && i.id === EXPLODE_ID) return { ...back, session: { ...back.session, message: null } }; // (the bar's way out of an exploded view: back to the lines)
  if (i.type === "escape" || (i.type === "runAction" && i.id === "cutter:more")) return { ...back, session: { ...back.session, message: null } };
  if (i.type === "runAction" && (i.id.startsWith("cutter:max:") || i.id.startsWith("cutter:joint:"))) return shownAgain(step({ ...back, tool: null }, i, env, inner));
  if (i.type === "menu" && !i.button) return s; // (a right click does not leave the preview, nor the tool)
  if (i.type === "hover") { const next = inner(s, i, env); return next.partCut ? { ...next, partCut: { ...next.partCut, over: planeAt(s, i.x, i.y, env)?.key ?? null } } : next; }
  if (i.type === "click") { const seam = planeAt(s, i.x, i.y, env); return seam ? toggled(s, seam) : s; }
  if (VIEWING.has(i.type) && !(i.type === "orbit" && s.explodeDrag)) return inner(s, i, env);
  return step(back, i, env, inner);
}
const VIEWING = new Set<string>(["orbit", "pan", "zoom", "turn", "look", "standardView", "home", "fitAll", "hover", "hoverEnd", "dragEnd", "explodeAt", "explodeReset", "fieldFocus"]);

/** Whether a line is being drawn and has not closed: the cut's icon is kept away then, as it can stand where the next point is to go and take the click. */
const underWay = (s: AppState): boolean => !!s.tool && (!!s.partCut!.surf || !!s.tool.points.length || !!penAt(sceneOf(s.session), s.partCut!));

/** How near the pointer is to the cut's icon to be on it, in pixels. */
const MARK = 18;
/** Where the cut's icon stands: at a far corner of the picked sheet, else of the sheet the pointer is on or beside, out past the part so that it is never where a line would be started; it stays while the pointer goes to it. */
function markAt(s: AppState, x: number, y: number, env: Env): Vec3 | null {
  const plan = planCut(s);
  if (typeof plan === "string") return null;
  const view = projector(s.cam, env.w, env.h), was = s.partCut!.mark;
  if (was) { const [px, py] = view.project(was); if (Math.hypot(px - x, py - y) < MARK * 2.5) return was; }
  if (underWay(s) && pointed(s, x, y, env)) return null; // (a line is going on over the part)
  for (const sheet of plan.sheets) {
    const q = sheet.map((p) => view.project(p));
    let inside = false, near = false;
    for (let i = 0, j = q.length - 1; i < q.length; j = i++) {
      const [ax, ay] = q[j]!, [bx, by] = q[i]!, t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1)));
      if (Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)) < 10) near = true;
      if ((by > y) !== (ay > y) && x < ((ax - bx) * (y - by)) / (ay - by) + bx) inside = !inside;
    }
    if (inside || near) return topCorner(sheet, view);
  }
  return null;
}
/** The corner of a sheet highest on the screen: it stands out past the part, where a low one is hidden behind it. */
const topCorner = (sheet: readonly Vec3[], view: ReturnType<typeof projector>): Vec3 => sheet.reduce((a, b) => (view.project(b)[1] < view.project(a)[1] ? b : a));
/** The point the icon stands on: the picked sheet's all the while it is picked, else the hovered one's. */
function markPoint(s: AppState, w: number, h: number): Vec3 | null {
  const cut = s.partCut;
  if (!cut || cut.preview || cut.trim) return null;
  const sheet = cut.picked ? cutPlanes(s).find((x) => x.key === cut.picked)?.sheets[0] : undefined;
  return sheet ? topCorner(sheet, projector(s.cam, w, h)) : cut.mark ?? null;
}
/** Where the icon is drawn, or null. */
export function cutMarkAt(s: AppState, w: number, h: number): [number, number] | null {
  const at = markPoint(s, w, h);
  if (!at) return null;
  const [x, y] = projector(s.cam, w, h).project(at);
  return [x, y];
}

/** The flat face of a body under the pointer that `on` lies on (any, with no `on`). On an edge or a dot the faces beside it are looked for a few pixels round. */
function faceUnder(s: AppState, x: number, y: number, env: Env, on: Vec3 | null): Plane | null {
  const sc = sceneOf(s.session), view = projector(s.cam, env.w, env.h), get = lookup(sc), only = { ...pickOpts(s), pointTol: 0, lineTol: 0 };
  for (const [dx, dy] of [[0, 0], [5, 0], [-5, 0], [0, 5], [0, -5], [4, 4], [-4, -4], [4, -4], [-4, 4]] as const) {
    for (const c of candidatesAt(sc, view.view(x + dx, y + dy), only)) {
      const pl = planeOf(get, c.ref);
      if (pl && (pl.origin === "body" || pl.body !== undefined) && (!on || Math.abs(dot(sub(on, pl.at), normalOfPlane(pl))) < 1e-4)) return pl;
    }
  }
  return null;
}

/** Puts the Line tool on the face the pointer is over that the segment's first point lies on: the end of the last line, or the point just put. */
function onFace(s: AppState, x: number, y: number, env: Env, click: boolean): AppState {
  const sc = sceneOf(s.session), own = s.partCut!.preset ? undefined : s.tool!.points[0];
  const last = own ?? penAt(sc, s.partCut!);
  const bare: AppState = own ? s : { ...s, sketchOn: null, sketchBack: null, partCut: { ...s.partCut!, preset: false }, tool: { ...s.tool!, points: [], plane: null, cursor: null }, session: clearSelection(s.session) };
  const face = faceUnder(bare, x, y, env, last);
  if (!face) return bare;
  if (!click && !last) return { ...bare, tool: { ...bare.tool!, plane: face.ref } };
  const made = click ? planeForDrawing(sc, face.ref) : { plane: face.ref, command: null };
  const session = made.command ? run(bare.session, made.command) : bare.session;
  return { ...bare, session, partCut: { ...bare.partCut!, preset: !own && !!last }, tool: { ...bare.tool!, plane: made.plane, ...(own ? {} : { points: last ? [last] : [], cursor: last }) } };
}

/** The flat face that the point of the surface under the pointer is on. */
function flatUnder(s: AppState, x: number, y: number, env: Env, hit: Spot): Plane | null {
  const face = faceUnder(s, x, y, env, hit.at);
  return face && Math.abs(dot(hit.n, normalOfPlane(face))) > 0.999 ? face : null;
}
/** A point waiting off its flat face, with the pointer back on that face: it is the flat face's line again. */
function backToFace(s: AppState, x: number, y: number, env: Env): AppState {
  const mesh = meshOf(s), surf = s.partCut!.surf;
  if (!mesh || !surf) return s;
  const ray = projector(s.cam, env.w, env.h).ray(x, y), raw = surfaceHit(mesh, ray.o, ray.d), face = raw && flatUnder(s, x, y, env, raw);
  if (!face || Math.abs(dot(sub(surf.at, face.at), normalOfPlane(face))) >= 1e-4) return s;
  return { ...s, partCut: { ...s.partCut!, surf: null, way: null, preset: false }, tool: { ...s.tool!, points: [surf.at], plane: face.ref, cursor: surf.at } };
}

/** How near the pointer is to a dot of the cut to take it, in pixels. */
const SNAP = 10;
/**
 * A click or a move of the pen over a surface with no flat plane: the point is put on the surface, and a second one makes the line between them, which goes over the surface. Null where the flat faces' way takes it.
 */
function onSurface(s: AppState, x: number, y: number, env: Env, click: boolean): AppState | null {
  const mesh = meshOf(s), cut = s.partCut!;
  if (!mesh) return null;
  const sc = sceneOf(s.session), view = projector(s.cam, env.w, env.h), ray = view.ray(x, y);
  const raw = surfaceHit(mesh, ray.o, ray.d);
  let hit = raw;
  const own = cut.preset ? undefined : s.tool!.points[0], last = cut.surf ? undefined : own ?? penAt(sc, cut) ?? undefined;
  const lines = drawn(sc, cut.lines), dots = lines.flatMap((l) => pointsOf(sc, l) ?? []);
  let onDot = false;
  for (const p of dots.concat(cut.surf ? [cut.surf.at] : [])) { // (a dot of the cut under the pointer is that dot)
    const [px, py] = view.project(p), n = Math.hypot(px - x, py - y) < SNAP ? normalAt(mesh, p) : null;
    if (n) { hit = { at: p, n }; onDot = true; break; }
  }
  // the rim of a round face near the pointer is taken even from just off the part. A point there, or on a dot there, is put exactly by the cutter: the flat face's sketching has snaps of its own, which would
  // carry it off the rim. A box's edges and faces stay the flat faces' way
  const near = onDot ? null : edgeNear(mesh, view, x, y, [], SNAP), edge = near && roundAt(mesh, near) ? near : null;
  const rim = !!edge || (onDot && roundAt(mesh, hit!.at));
  const face = raw ? flatUnder(s, x, y, env, raw) : null;
  const flatHere = !cut.surf && !rim && !!face && (!last || Math.abs(dot(sub(last, face.at), normalOfPlane(face))) < 1e-4);
  if (!hit && edge && !flatHere) hit = { at: edge, n: normalAt(mesh, edge) ?? [0, 0, 1] };
  if (!hit || flatHere) return cut.surf ? { ...s, partCut: { ...cut, way: null } } : null;
  if (!onDot) hit = snapped(mesh, view, hit, x, y, cut.surf?.at ?? last ?? null, dots, SNAP);
  const from: Spot | null = cut.surf ?? (last ? { at: last, n: normalAt(mesh, last) ?? hit.n } : null);
  const way = from && surfacePath(mesh, from, hit);
  const bare: AppState = { ...s, sketchOn: null, sketchBack: null, tool: { ...s.tool!, points: [], plane: null, cursor: null }, session: clearSelection(s.session) };
  // (a point put on a flat face and not yet a line is kept while the pointer is off that face)
  if (!click) return { ...bare, partCut: { ...cut, preset: false, way: way ?? [hit.at], ...(own && !cut.surf ? { surf: from } : {}) } };
  if (!from) return { ...bare, partCut: { ...cut, preset: false, surf: hit, way: null } };
  if (!way) return say(s, SAY.join);
  // the line: straight between its ends, on a plane that holds both and the way out between them, which keeps the way over the surface
  const u = normalize(sub(hit.at, from.at)), lean = add(from.n, hit.n), flat = sub(lean, scale(u, dot(lean, u)));
  const v = normalize(Math.hypot(...flat) > 1e-6 ? flat : cross(u, Math.abs(u[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
  const body = Object.values(sc.parts).find((p) => p.kind === "body" && p.bbox && [from.at, hit!.at].every((q) => [0, 1, 2].every((i) => q[i]! >= p.bbox!.min[i]! - 0.05 && q[i]! <= p.bbox!.max[i]! + 0.05)));
  const plane = drawnRef(nextId(sc, "p"));
  let session = run({ ...s.session, cutSketch: cut.id }, { type: "addPart", part: { ref: plane, kind: "plane", origin: "drawn", plane: null, movable: false, at: from.at, u, v, surface: { path: way, normals: way.map((p) => normalAt(mesh, p) ?? from.n) }, ...(body?.kind === "body" && body.id ? { body: body.id } : {}) } });
  if (session.message) return say(s, session.message);
  const before = sceneOf(session), fin = finish(before, { ...armTool("line"), plane, points: [from.at, hit.at], cursor: hit.at });
  if (!fin) return say(s, SAY.join);
  session = run(session, fin.command);
  const made = Object.values(sceneOf(session).parts).filter((p) => p.kind === "line" && p.origin === "drawn" && !p.derived && !(p.ref in before.parts)).map((p) => p.ref);
  return { ...bare, session: { ...clearSelection(session), message: null }, tool: armTool("line"), partCut: { ...cut, preset: false, surf: null, way: null, lines: [...cut.lines, ...made] } };
}

/** Whether the pen is over the part, or by the rim of a round face. */
const pointed = (s: AppState, x: number, y: number, env: Env): boolean => { const mesh = meshOf(s), ray = projector(s.cam, env.w, env.h).ray(x, y); if (faceUnder(s, x, y, env, null) || (mesh && surfaceHit(mesh, ray.o, ray.d))) return true;
  const rim = mesh && edgeNear(mesh, projector(s.cam, env.w, env.h), x, y, [], SNAP);
  return !!rim && roundAt(mesh!, rim); };

/** Each thing done while the Part cutter is up: the sketcher does it, with the Line tool put on the right face and kept in hand. */
export function cutting(s: AppState, i: Intent, env: Env, inner: (s: AppState, i: Intent, env: Env) => AppState): AppState {
  const out = step(s, i, env, inner), id = out.partCut?.id;
  if (out.session.cutSketch === id) return out;
  // what is drawn while the cutter is up is of its cut; once it is put away, the next drawing is a sketch of its own
  return { ...out, session: { ...out.session, cutSketch: id, ...(id ? {} : { sketchNow: null }) } };
}
function step(s: AppState, i: Intent, env: Env, inner: (s: AppState, i: Intent, env: Env) => AppState): AppState {
  if (!s.partCut) {
    const next = inner(s, i, env);
    return next.partCut ? { ...next, sketchOn: null } : next;
  }
  if (s.partCut.preview) return previewing(s, i, env, inner);
  // the cut's icon: it stands while the pointer is on the cut's surface or line, and a click on it shows the cut
  if (i.type === "exitSketch") return exitCut(s); // (the bar's Exit and the cross by the cut's name)
  if (i.type === "runAction" && i.id === "cutter:show") return cutterEnter(s);
  if (i.type === "runAction" && i.id === "cutter:apply" && s.partCut.auto) { const shown = cutterEnter(s); return shown.partCut?.preview ? previewing(shown, i, env, inner) : shown; }
  if (i.type === "runAction" && i.id === "cutter:drop" && s.partCut.auto?.before) { const was = s.partCut.auto.before; return { ...s, session: { ...was.session, message: null }, tool: armTool("line"), jointsDue: null, partCut: { ...s.partCut, auto: null, lines: was.lines, from: was.lines.length, picked: null, over: null, mark: null } }; }
  if (i.type === "runAction" && i.id === "cutter:drop") return { ...s, partCut: null, tool: null, session: { ...(s.partCut.editing ?? s.session), message: null } };
  if (i.type === "runAction" && i.id.startsWith("cutter:max:")) return remade(s, i.id.slice(11));
  if (i.type === "runAction" && i.id.startsWith("cutter:joint:")) return s.partCut.auto ? { ...s, partCut: { ...s.partCut, auto: { ...s.partCut.auto, joint: SPLIT_JOINTS.find((k) => k === i.id.slice(13)) ?? null } } } : s;
  // (a sheet that Undo has taken away is picked no longer)
  if (s.partCut.picked && !s.partCut.preview && !drawn(sceneOf(s.session), [s.partCut.picked]).length) s = { ...s, partCut: { ...s.partCut, picked: null } };
  if (!s.partCut!.trim) {
    // (a right click ends the line being drawn and keeps the pen: it does not put the cutter's tool away)
    if (i.type === "menu" && !i.button) return { ...s, menu: null, tool: armTool("line"), partCut: { ...s.partCut!, from: s.partCut!.lines.length, preset: false, surf: null, way: null, grab: undefined } };
    if (i.type === "runAction" && i.id === "cutter:plane") return addPlane(s);
    if (i.type === "runAction" && i.id === "cutter:auto" && !s.partCut!.auto) return autoCut(s);
    if (i.type === "runAction" && (i.id === "op:copy" || i.id === "clipboard:copy") && s.partCut!.picked) return copied(s);
    if (i.type === "runAction" && i.id === "clipboard:paste" && s.sheetClip) return pasted(s);
  }
  const held1 = s.menu ? null : onHandles(s, i, env);
  if (held1) return held1;
  if (s.partCut!.grab) s = { ...s, partCut: { ...s.partCut!, grab: undefined } };
  const icon = i.type === "click" && !s.menu ? markPoint(s, env.w, env.h) : null;
  if (i.type === "click" && icon) { const [x, y] = projector(s.cam, env.w, env.h).project(icon); if (Math.hypot(x - i.x, y - i.y) < MARK) return cutterEnter(s); }
  if (i.type === "hover") s = { ...s, partCut: { ...s.partCut!, mark: markAt(s, i.x, i.y, env), over: !s.tool || !pointed(s, i.x, i.y, env) ? planeAt(s, i.x, i.y, env)?.key ?? null : null } };
  const picked = s.partCut!.picked ? cutPlanes(s).find((x) => x.key === s.partCut!.picked) : undefined;
  if (i.type === "delete" && picked) return { ...s, session: run(clearSelection(s.session), { type: "deleteParts", refs: picked.lines }), partCut: { ...s.partCut!, lines: s.partCut!.lines.filter((l) => !picked.lines.includes(l)), off: (s.partCut!.off ?? []).filter((l) => !picked.lines.includes(l)), picked: null, over: null, mark: null, from: 0, preset: false }, tool: armTool("line") };
  if (i.type === "escape" && !s.menu && picked) return { ...s, partCut: { ...s.partCut!, picked: null } };
  if (i.type === "click" && !s.menu) {
    // (with the pen over the part a click is for drawing; off it, a sheet's edge is picked)
    const free = !s.tool || !pointed(s, i.x, i.y, env);
    const seam = free ? planeAt(s, i.x, i.y, env) : null;
    if (seam) return { ...s, partCut: { ...s.partCut!, picked: s.partCut!.picked === seam.key ? null : seam.key } };
    if (s.partCut!.picked) s = { ...s, partCut: { ...s.partCut!, picked: null } };
  }
  let at = s;
  const tool = s.tool?.kind === "line" ? s.tool : null;
  if (tool && s.partCut!.preset && (i.type === "undo" || i.type === "redo" || i.type === "escape")) at = { ...s, partCut: { ...s.partCut!, preset: false }, tool: { ...tool, points: [], plane: null, cursor: null, typed: ["", ""] } };
  if (i.type === "escape" && !s.menu && !selectionOfState(s).length) {
    // once: the pen is put down, and the lines can be taken hold of; again: the cutter is given up (the lines stay, a sketch)
    return tool && drawn(sceneOf(at.session), at.partCut!.lines).length ? say({ ...at, tool: null }, at.partCut!.trim ? SAY.trim : SAY.held) : { ...at, partCut: null, tool: null, session: { ...(at.partCut!.editing ?? at.session), message: null } };
  }
  // a point waiting on a surface is given up first
  if (s.partCut!.surf && (i.type === "escape" || i.type === "undo")) return { ...s, partCut: { ...s.partCut!, surf: null, way: null } };
  if (tool && (i.type === "hover" || i.type === "click") && !at.menu) {
    at = backToFace(at, i.x, i.y, env);
    const over = onSurface(at, i.x, i.y, env, i.type === "click");
    if (over) return over;
    if (at.partCut!.way) at = { ...at, partCut: { ...at.partCut!, way: null } };
    at = onFace(at, i.x, i.y, env, i.type === "click");
    if (i.type === "click" && !at.tool!.points.length && !faceUnder(at, i.x, i.y, env, null)) return say(at, SAY.face);
    if (i.type === "click" && !at.tool!.points.length && penAt(sceneOf(at.session), at.partCut!)) return say(at, SAY.edge);
  }
  // a typed size makes the line with no click: the face's own drawing plane is made for it first (the hover only looks at the face)
  if (tool && i.type !== "hover" && i.type !== "click" && at.tool?.plane && at.tool.points.length) {
    const made = planeForDrawing(sceneOf(at.session), at.tool.plane);
    at = { ...at, session: made.command ? run(at.session, made.command) : at.session, tool: { ...at.tool, plane: made.plane } };
  }
  // a drag that begins on a dot of the lines moves it, as with no tool in hand
  let held: AppState["tool"] = null;
  if (tool && i.type === "orbit" && !i.cont && !i.view) {
    const sc = sceneOf(at.session), view = projector(at.cam, env.w, env.h);
    const dots = drawn(sc, at.partCut!.lines).flatMap((l) => { const p = pointsOf(sc, l); return p ? [p[0]!, p[p.length - 1]!] : []; });
    if (dots.some((d) => { const [x, y] = view.project(d); return Math.hypot(x - (i.x - i.dx), y - (i.y - i.dy)) < 11; })) { held = at.tool; at = { ...at, tool: null }; }
  }
  const before = sceneOf(at.session);
  const base = i.type === "dragEnd" && at.drag && "base" in at.drag ? (at.drag as { base: Session }).base : null;
  let next = inner(at, i, env);
  if (base && next.partCut) next = { ...next, session: together(sceneOf(base), next.session, next.partCut.id) };
  if (!next.partCut) return next;
  const sc = sceneOf(next.session);
  let lines = next.partCut.lines;
  if (sc !== before) {
    const made = Object.values(sc.parts).filter((p) => p.kind === "line" && p.origin === "drawn" && !p.derived && !(p.ref in before.parts) && !lines.includes(p.ref)).map((p) => p.ref);
    if (made.length && i.type !== "redo") lines = [...lines, ...made];
  }
  // another tool or an operation taken up puts the cutter away
  if (next.op || (next.tool && next.tool.kind !== "line")) return { ...next, partCut: null, session: next.partCut.editing ?? next.session };
  const drew = lines.length > next.partCut.lines.length;
  // the Line tool picked again after it was put away: the pen is free, to begin anywhere
  if (!at.tool && !held && !next.partCut.rearm && next.tool) next = { ...next, partCut: { ...next.partCut, from: lines.length, preset: false } };
  next = { ...next, partCut: { ...next.partCut!, lines, ...(drew ? { preset: false } : {}) }, sketchOn: null, sketchBack: null };
  // the Line tool is taken back when the drag is over
  if (held || next.partCut!.rearm) next = next.drag ? { ...next, partCut: { ...next.partCut!, rearm: true } } : { ...next, partCut: { ...next.partCut!, rearm: false }, tool: next.tool ?? held ?? armTool("line") };
  // a segment just made: the pen stays in hand for the next, wherever on the part that is
  if (drew && tool) {
    next = { ...next, tool: armTool("line") };
    if (!penAt(sc, next.partCut!)) next = say(next, next.partCut!.trim ? SAY.trim : SAY.closed);
  }
  return next;
}
/** A dot of the cut that was moved takes with it the dots of the cut's other faces that were at its place, where they can go there and stay on their face. */
function together(before: Scene, session: Session, id: string): Session {
  const sc = sceneOf(session), mine = Object.values(sc.parts).flatMap((p) => (p.kind === "corner" && p.sketch === id && p.plane ? [p] : []));
  let out = session;
  for (const c of mine) {
    const was = before.parts[c.ref];
    if (was?.kind !== "corner" || same(was.at, c.at)) continue;
    for (const other of mine) {
      const stood = before.parts[other.ref], pl = sc.parts[other.plane!] as Plane | undefined;
      if (stood?.kind !== "corner" || !pl || !same(stood.at, was.at) || !same(other.at, stood.at) || Math.abs(dot(sub(c.at, pl.at), normalOfPlane(pl))) > 1e-3) continue;
      const moved = run(out, { type: "movePart", ref: other.ref, to: c.at });
      if (!moved.message) out = moved;
    }
  }
  return out;
}
const selectionOfState = (s: AppState): readonly Ref[] => s.session.click.selection;
/** The next cut's id: the highest there is, looked for after the point the model is gone back to as well, and one more. */
function newCut(s: AppState): string {
  const h = s.session.history, end = h.cursor < h.commands.length ? h.snapshots[h.commands.length] : undefined;
  const top = [...Object.values(h.scene.parts), ...Object.values(end?.parts ?? {})].reduce((n, p) => (p.sketch && isCutSketch(p.sketch) ? Math.max(n, Number(p.sketch.slice(CUT_SKETCH.length)) || 0) : n), 0);
  return `${CUT_SKETCH}${String(top + 1).padStart(3, "0")}`;
}
export const startCutting = (s: AppState): AppState => say({ ...s, partCut: { id: newCut(s), lines: [], from: 0, preset: false }, tool: armTool("line"), op: null, menu: null, sketchOn: null, sketchBack: null, session: clearSelection(s.session) }, SAY.start);

/** A cut opened again by its pencil: the model whole again, its lines shown and the pen in hand, as it was while it was being cut. */
export function reopenCut(s: AppState, id: string): AppState {
  if (s.partCut?.id === id) return { ...s, menu: null, tool: s.tool ?? armTool("line") };
  // another cut that is open is left first, with what was done to it kept
  if (s.partCut) { const left = exitCut(s); if (left.partCut) return left; s = left; }
  let session = s.session;
  const made = sceneOf(session).steps.find((x) => x.params.cutsketch === id);
  if (made) { session = run(session, { type: "removeStep", id: made.id }); if (session.message) return { ...s, menu: null, session }; }
  const eye = run(session, { type: "sketchEyes", set: { [id]: true } });
  if (!eye.message) session = eye;
  const lines = Object.values(sceneOf(session).parts).filter((p) => p.kind === "line" && p.origin === "drawn" && !p.derived && p.sketch === id).map((p) => p.ref);
  return say({ ...s, menu: null, op: null, sketchOn: null, sketchBack: null, partCut: { id, lines, from: lines.length, preset: false, editing: made ? s.session : null, off: String(made?.params.cutoff ?? "").split(",").filter(Boolean) as Ref[] }, tool: armTool("line"), session: clearSelection(session) }, SAY.open);
}
/** Exit: the cutter is put away and what was drawn is kept. A cut that was opened again is cut as its lines now stand. */
export function exitCut(s: AppState): AppState {
  if (s.partCut?.trim) return layDrawnTrim(s);
  const held = s.partCut!, out: AppState = { ...s, partCut: null, tool: null, menu: null };
  const was = held.editing ? sceneOf(held.editing).steps.find((x) => x.params.cutsketch === held.id) : undefined;
  if (!was) return { ...out, session: { ...s.session, message: null } };
  const plan = planCut(s);
  if (plan === SAY.none) return { ...out, session: { ...held.editing!, message: plan } };
  if (typeof plan === "string") return say(s, plan);
  if (was.params.cuts === JSON.stringify(plan.strokes) && was.params.fbody === plan.body) {
    // nothing that changes the cut: put back where it stood, with its name as it is now
    let back = held.editing!;
    const name = sceneOf(s.session).names?.[held.id];
    if (name && name !== sceneOf(back).names?.[held.id]) back = run(back, { type: "rename", id: held.id, name });
    return { ...out, session: { ...back, message: null } };
  }
  const shown = cutterEnter(s);
  return shown.partCut?.preview ? { ...shown, partCut: null, exploded: null, explodeIn: null, explodeKept: s.explodeKept, session: { ...clearSelection(shown.partCut.preview.applied), message: null } } : shown;
}

/** The largest piece to start with, mm: a common printer's room. */
const USUAL_MAX = 220;
/** Where one side is cut: evenly, so that no piece is longer than `max`, and once in the middle at least (a part brought here is to be taken apart), but not across a side too short to halve. */
function places(size: number, max: number): number[] {
  const n = Math.max(size >= 20 ? 1 : 0, Math.ceil(size / max - 1e-9) - 1);
  return Array.from({ length: n }, (_, k) => ((k + 1) * size) / (n + 1));
}

/** The cutter's lines for a part cut to pieces no longer than `max`: a line on the top of the part's box for each cut across X or Y, and on its front for each across Z. */
function linesFor(s: AppState, body: string, max: number, own: readonly Ref[] = []): AppState {
  const b = Object.values(sceneOf(s.session).parts).find((p) => p.kind === "body" && p.id === body);
  if (b?.kind !== "body" || !b.bbox) return s;
  const [x0, y0, z0] = b.bbox.min as unknown as [number, number, number], [x1, y1, z1] = b.bbox.max as unknown as [number, number, number];
  // (the person's own planes that lie square to an axis are cuts already: only what they leave too long is cut again, and no side is halved for its own sake)
  const given: number[][] = [[], [], []];
  for (const seam of own.length ? cutPlanes({ ...s, partCut: { ...s.partCut!, lines: [...own] } }) : []) {
    const l = drawn(sceneOf(s.session), seam.lines)[0], p = l?.plane ? (sceneOf(s.session).parts[l.plane] as Plane | undefined) : undefined, ends = l && pointsOf(sceneOf(s.session), l);
    if (!p || !ends || seam.lines.length !== 1 || surfaceRun(sceneOf(s.session), l)) continue;
    const n = normalize(cross(sub(ends[ends.length - 1]!, ends[0]!), normalOfPlane(p))), k = [0, 1, 2].findIndex((i) => Math.abs(n[i]!) > 1 - 1e-6);
    if (k >= 0) given[k]!.push(ends[0]![k]!);
  }
  const cuts = (k: number, lo: number, hi: number): number[] => {
    if (!own.length) return places(hi - lo, max).map((c) => lo + c);
    const at = [lo, ...given[k]!.filter((c) => c > lo && c < hi).sort((p, q) => p - q), hi];
    return at.slice(1).flatMap((end, i) => { const n = Math.max(0, Math.ceil((end - at[i]!) / max - 1e-9) - 1); return Array.from({ length: n }, (_, j) => at[i]! + ((j + 1) * (end - at[i]!)) / (n + 1)); });
  };
  const lines: LineSpec[] = [...cuts(0, x0, x1).map((c) => across(0, c, b.bbox!)), ...cuts(1, y0, y1).map((c) => across(1, c, b.bbox!)), ...cuts(2, z0, z1).map((c) => across(2, c, b.bbox!))];
  const made = addLines(s, body, lines);
  return { ...made.state, partCut: { ...made.state.partCut!, lines: [...own, ...made.added], from: own.length + made.added.length, auto: made.state.partCut!.auto && { ...made.state.partCut!.auto, made: made.added } } };
}

/** A line to be made: its plane (corner, u and v), then its two ends. */
type LineSpec = [Vec3, Vec3, Vec3, Vec3, Vec3];
/** The line that cuts across axis `k` at `c`: on the top of the box for X and Y, on its front for Z. */
function across(k: number, c: number, box: { min: readonly number[]; max: readonly number[] }): LineSpec {
  const [x0, y0, z0] = box.min as [number, number, number], [x1, y1, z1] = box.max as [number, number, number];
  return k === 0 ? [[x0, y0, z1], [1, 0, 0], [0, 1, 0], [c, y0, z1], [c, y1, z1]] : k === 1 ? [[x0, y0, z1], [1, 0, 0], [0, 1, 0], [x0, c, z1], [x1, c, z1]] : [[x0, y0, z0], [1, 0, 0], [0, 0, 1], [x0, y0, c], [x1, y0, c]];
}
/** The lines added to the cut, those on one plane sharing it; `through`: each cuts right through, as a sheet that has been moved does. */
function addLines(s: AppState, body: string, lines: readonly LineSpec[], through?: true): { state: AppState; added: Ref[] } {
  let session: Session = { ...s.session, cutSketch: s.partCut!.id };
  const planes = new Map<string, Ref>(), added: Ref[] = [];
  for (const [at, u, v, from, to] of lines) {
    const key = `${at}|${v}`;
    let plane = planes.get(key);
    if (!plane) {
      plane = drawnRef(nextId(sceneOf(session), "p"));
      session = run(session, { type: "addPart", part: { ref: plane, kind: "plane", origin: "drawn", plane: null, movable: false, at, u, v, body, ...(through ? { through } : {}) } });
      planes.set(key, plane);
    }
    const before = sceneOf(session), fin = finish(before, { ...armTool("line"), plane, points: [from, to], cursor: to });
    if (!fin) continue;
    session = run(session, fin.command);
    added.push(...Object.values(sceneOf(session).parts).filter((p) => p.kind === "line" && p.origin === "drawn" && !p.derived && !(p.ref in before.parts) && !added.includes(p.ref)).map((p) => p.ref));
  }
  return { state: { ...s, session: { ...clearSelection(session), message: null } }, added };
}

/** Split part: the body selected (or the only one) gets the cutter's lines for it and is shown cut, to be applied, or gone back from to drag and add lines. */
export function splitPart(s: AppState): AppState {
  const sc = sceneOf(s.session), own = Object.values(sc.parts).flatMap((p) => (p.kind === "body" && p.bbox ? [p] : []));
  const picked = new Set(s.session.click.selection.flatMap((r) => { const p = sc.parts[r]; return p?.kind === "body" ? [p.ref] : []; }));
  const bodies = picked.size ? own.filter((p) => picked.has(p.ref)) : own, b = bodies.length === 1 ? bodies[0]! : null;
  if (!b?.id) return { ...say(s, SAY.pick), menu: null };
  const started = { ...startCutting(s), tool: null };
  const lined = say(linesFor({ ...started, partCut: { ...started.partCut!, editing: s.session, auto: { body: b.id, max: USUAL_MAX, joint: "pegs" } } }, b.id, USUAL_MAX), SAY.made);
  return lined.partCut!.lines.length ? cutterEnter(lined) : lined; // (it opens on the pieces, `dec_split_screen`)
}
/** The largest piece typed again: the lines are made afresh for it. */
function remade(s: AppState, text: string): AppState {
  const auto = s.partCut?.auto, max = typedLength(text);
  if (!auto || max === null || !(max >= 1)) return s;
  // (the size's own lines are taken away and made again; planes added or moved since stay)
  const sc = sceneOf(s.session), old = drawn(sc, auto.made ?? []).map((l) => l.ref), own = drawn(sc, s.partCut!.lines).map((l) => l.ref).filter((r) => !old.includes(r));
  const session = old.length ? run(s.session, { type: "deleteParts", refs: old }) : s.session;
  return say(linesFor({ ...s, tool: null, session, partCut: { ...s.partCut!, auto: { ...auto, max }, mark: null, picked: null } }, auto.body, max, own), SAY.made);
}

type Body = Extract<Scene["parts"][string], { kind: "body" }>;
/** The body a button of the cut works on: the one its lines are on, else the one selected, else the biggest. */
function bodyFor(s: AppState): Body | null {
  const sc = sceneOf(s.session), all = Object.values(sc.parts).flatMap((p) => (p.kind === "body" && p.bbox && p.id ? [p] : [])), plan = planCut(s);
  const size = (b: Body): number => [0, 1, 2].reduce((v, i) => v * (b.bbox!.max[i]! - b.bbox!.min[i]! + 0.01), 1);
  return (typeof plan === "string" ? undefined : all.find((b) => b.id === plan.body)) ?? all.find((b) => s.session.click.selection.includes(b.ref)) ?? all.sort((a, b) => size(b) - size(a))[0] ?? null;
}
const keptWith = (s: AppState, added: readonly Ref[]): AppState => { const lines = [...new Set([...s.partCut!.lines, ...added])]; return { ...s, session: { ...s.session, message: null }, partCut: { ...s.partCut!, lines, from: lines.length, preset: false, surf: null, way: null, picked: added[0]!, over: null, mark: null } }; };

/** "+ Cut plane": a flat plane across the middle of the part's longest side, picked so that its handles are there. */
function addPlane(s: AppState): AppState {
  const b = bodyFor(s);
  if (!b) return say(s, SAY.pick);
  const box = b.bbox!, size = [0, 1, 2].map((i) => box.max[i]! - box.min[i]!), k = size.indexOf(Math.max(...size));
  let c = (box.min[k]! + box.max[k]!) / 2;
  const taken = ofLines(sceneOf(s.session), s.partCut!.lines);
  while (taken.filter((p) => Math.abs(p[k]! - c) < 0.5).length > 1 && c + size[k]! / 8 < box.max[k]!) c += size[k]! / 8; // (not on top of a cut already there)
  const made = addLines(s, b.id!, [across(k, c, box)], true);
  return made.added.length ? keptWith(made.state, made.added) : s;
}
/** "Auto cut": Split part taken up in the cut being made; the planes already there are kept, and cancelling goes back to them. */
function autoCut(s: AppState): AppState {
  const b = bodyFor(s);
  if (!b) return say(s, SAY.pick);
  const own = drawn(sceneOf(s.session), s.partCut!.lines).map((l) => l.ref);
  const at: AppState = { ...s, tool: null, partCut: { ...s.partCut!, auto: { body: b.id!, max: USUAL_MAX, joint: "pegs", before: { session: s.session, lines: own } }, picked: null, over: null, mark: null, surf: null, way: null } };
  const lined = linesFor(at, b.id!, USUAL_MAX, own);
  return lined.partCut!.lines.length ? cutterEnter(lined) : say(lined, SAY.made);
}
/** The picked cut plane copied, or the copied one put down beside where it was. */
function copied(s: AppState): AppState {
  const seam = cutPlanes(s).find((x) => x.key === s.partCut!.picked);
  return seam ? { ...s, clipboard: null /* (Ctrl+V is now this plane's) */, sheetClip: { session: s.session, lines: seam.lines }, session: { ...s.session, message: null } } : s;
}
function pasted(s: AppState): AppState {
  const clip = s.sheetClip!, b = bodyFor(s), sc = sceneOf(clip.session), l = drawn(sc, clip.lines)[0], p = l?.plane ? (sc.parts[l.plane] as Plane | undefined) : undefined;
  const pts = ofLines(sc, clip.lines);
  if (!b || !l || !p || pts.length < 2) return s;
  // (beside it: across the line on a face, or off the plane the whole shape stands on)
  const face = p.surface?.normals[0] ?? normalOfPlane(p), span = dist(pts[pts.length - 1]!, pts[0]!) > 1e-3 ? sub(pts[pts.length - 1]!, pts[0]!) : sub(pts[1]!, pts[0]!);
  const n = (onOneFace(pts, face) ? undefined : planeThrough(pts)?.n) ?? normalize(cross(span, face));
  const step = Math.hypot(...[0, 1, 2].map((i) => b.bbox!.max[i]! - b.bbox!.min[i]!)) * 0.1;
  for (const by of [step, -step]) {
    const put = replaced(s, s.session, clip.lines, (q) => add(q, scale(n, by)), (d) => d, { from: clip.session, body: b.id! });
    if (!put) continue;
    const out = keptWith({ ...s, session: { ...clearSelection(put.session), message: null } }, put.lines);
    if (typeof planCut(out) !== "string") return { ...out, sheetClip: { session: out.session, lines: put.lines } }; // (the next one goes on from this one)
  }
  return say(s, SAY.miss);
}

/** The Part cutter picked: with its pen in hand and lines drawn it cuts; put away before, the pen is taken up again, free to begin anywhere. */
export function takeCutter(s: AppState): AppState {
  const held = s.partCut;
  if (!held || !drawn(sceneOf(s.session), held.lines).length) return startCutting(s);
  return s.tool ? cutterEnter(s) : { ...startCutting(s), partCut: { ...held, from: held.lines.length, preset: false } };
}

// The Part cutter (`dec_part_cutter`): the sketcher's own Line tool, kept in hand while it goes from face to face of a part, and the
// lines drawn then cut the part. The drawing, snapping, typed lengths, constraints and dragging are the sketcher's; what is here is the
// going from one face's plane to the next, and the lines made into a cut.
import type { AppState, Env } from "./state.ts";
import { pickOpts } from "./state.ts";
import type { Intent } from "../../shared/input.ts";
import type { Vec3 } from "../../math/vec.ts";
import { sub, dot, dist, scale, add, cross, normalize } from "../../math/vec.ts";
import { armTool, planeForDrawing } from "../tools.ts";
import { projector } from "../camera.ts";
import { candidatesAt } from "../picking.ts";
import { planeOf } from "../objects.ts";
import { scene as sceneOf, run, clearSelection } from "../session.ts";
import { nextId, lookup } from "../../operation/scene.ts";
import type { Scene } from "../../operation/scene.ts";
import { curvePoints, segmentOf, normalOfPlane } from "../../operation/part.ts";
import type { Line, Plane } from "../../operation/part.ts";
import type { Ref } from "../../shared/ref.ts";

const SAY = {
  start: "draw on the flat faces of the part, then press Enter to cut",
  face: "draw on a flat face of the part",
  edge: "click the shared edge first, then go on round the next face",
  held: "drag or constrain the lines; Enter cuts, Escape gives up",
  closed: "the loop is closed: press Enter to cut",
  none: "draw a line on the part first",
  join: "the lines must join into one line",
  round: "lines on more than one face must close into a loop",
};

const same = (a: Vec3, b: Vec3): boolean => dist(a, b) < 1e-3;
const say = (s: AppState, message: string): AppState => ({ ...s, session: { ...s.session, message } });

/** The lines drawn since the cutter was taken up that are still there (Undo takes them back). */
const drawn = (sc: Scene, refs: readonly Ref[]): Line[] => refs.flatMap((r) => { const p = sc.parts[r]; return p?.kind === "line" ? [p] : []; });
function pointsOf(sc: Scene, l: Line): Vec3[] | null {
  const get = lookup(sc);
  return curvePoints(get, l) ?? segmentOf(get, l.ref);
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

/** The cut made of the lines: one step, and the sketches it was drawn in are hidden. */
export function cutterEnter(s: AppState): AppState {
  const sc = sceneOf(s.session), all = drawn(sc, s.partCut?.lines ?? []);
  const done = (next: AppState): AppState => ({ ...next, partCut: null, tool: null, menu: null });
  if (!all.length) return done(say(s, SAY.none));
  const every = all.map((l) => pointsOf(sc, l));
  if (every.some((r) => !r)) return say(s, SAY.join);
  const got = chain(every as Vec3[][]);
  const lines = got.used.map((k) => all[k]!), runs = got.used.map((k) => every[k]!), planes = lines.map((l) => (l.plane ? (sc.parts[l.plane] as Plane | undefined) : undefined));
  if (planes.some((p) => !p)) return say(s, SAY.join);
  let pts = got.pts;
  const closed = isClosed(pts);
  if (closed) pts = pts.slice(0, -1);
  const out = normalOfPlane(planes[0]!), into = scale(out, -1);
  const flat = planes.every((p) => Math.abs(dot(normalOfPlane(p!), out)) > 1 - 1e-6 && Math.abs(dot(sub(p!.at, planes[0]!.at), out)) < 1e-4);
  if (!flat && !closed) return say(s, SAY.round);
  // the body the lines are on: the smallest whose box holds them all (a plane drawn on before an earlier cut still names the body it was on then)
  const size = (b: { bbox?: { min: readonly number[]; max: readonly number[] } }): number => [0, 1, 2].reduce((v, i) => v * (b.bbox!.max[i]! - b.bbox!.min[i]! + 0.01), 1);
  const bodies = Object.values(sc.parts).flatMap((p) => (p.kind === "body" && p.bbox ? [p] : []));
  const body = bodies.filter((b) => pts.every((p) => [0, 1, 2].every((i) => p[i]! >= b.bbox!.min[i]! - 0.05 && p[i]! <= b.bbox!.max[i]! + 0.05))).sort((a, b) => size(a) - size(b))[0];
  if (!body?.id) return say(s, SAY.face);
  const low = body.bbox!.min, near = (p: Vec3): Vec3 => [p[0] - low[0]!, p[1] - low[1]!, p[2] - low[2]!];
  let stroke: Record<string, unknown>;
  if (flat) {
    // straight through from that face; an open line's ends run on past the part
    const over = Math.hypot(...[0, 1, 2].map((a) => body.bbox!.max[a]! - low[a]!));
    stroke = { d: into, p: pts.map(near), ...(closed ? { c: true } : { e: [over, over] }) };
  } else {
    // round the part: the loop is taken a hair outside the faces, so that the cut goes clean through them
    const mid = scale(pts.reduce((a, p) => add(a, p), [0, 0, 0] as Vec3), 1 / pts.length);
    const loop = pts.map((p) => {
      const faces: Vec3[] = [];
      runs.forEach((r, k) => { const f = normalOfPlane(planes[k]!); if (r.some((q) => same(p, q)) && !faces.some((g) => dot(g, f) > 0.99)) faces.push(f); });
      return faces.reduce((q, f) => add(q, scale(f, 0.6)), p); // (out of every face that meets there)
    });
    const n = normalize(loop.reduce((a, p, i) => add(a, cross(sub(p, mid), sub(loop[(i + 1) % loop.length]!, mid))), [0, 0, 0] as Vec3));
    const plain = pts.every((p) => Math.abs(dot(sub(p, mid), n)) < 0.05);
    stroke = { d: into, p: pts.map(near), c: true, loop: loop.map(near), ...(plain ? { n } : {}) };
  }
  const params = { xs: "", ys: "", zs: "", shape: "draw", inplace: 1, cuts: JSON.stringify([stroke]), fbody: body.id };
  let session = run(s.session, { type: "addStep", step: { id: nextId(sc, "s"), type: "split", parts: [], params } });
  if (session.message) return say(s, session.message);
  const sketches = [...new Set(lines.flatMap((l) => (l.sketch ? [l.sketch] : [])))];
  if (sketches.length) { const hid = run(session, { type: "sketchEyes", set: Object.fromEntries(sketches.map((id) => [id, false])) }); if (!hid.message) session = hid; }
  return done({ ...s, session: clearSelection(session) });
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

/** Each thing done while the Part cutter is up: the sketcher does it, with the Line tool put on the right face and kept in hand. */
export function cutting(s: AppState, i: Intent, env: Env, inner: (s: AppState, i: Intent, env: Env) => AppState): AppState {
  if (!s.partCut) {
    const next = inner(s, i, env);
    return next.partCut ? { ...next, sketchOn: null } : next;
  }
  let at = s;
  const tool = s.tool?.kind === "line" ? s.tool : null;
  if (tool && s.partCut.preset && (i.type === "undo" || i.type === "redo" || i.type === "escape")) at = { ...s, partCut: { ...s.partCut, preset: false }, tool: { ...tool, points: [], plane: null, cursor: null, typed: ["", ""] } };
  if (i.type === "escape" && !s.menu && !selectionOfState(s).length) {
    // once: the pen is put down, and the lines can be taken hold of; again: the cutter is given up (the lines stay, a sketch)
    return tool && drawn(sceneOf(at.session), at.partCut!.lines).length ? say({ ...at, tool: null }, SAY.held) : { ...at, partCut: null, tool: null, session: { ...at.session, message: null } };
  }
  if (tool && (i.type === "hover" || i.type === "click") && !at.menu) {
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
  let next = inner(at, i, env);
  if (!next.partCut) return next;
  const sc = sceneOf(next.session);
  let lines = next.partCut.lines;
  if (sc !== before) {
    const made = Object.values(sc.parts).filter((p) => p.kind === "line" && p.origin === "drawn" && !p.derived && !(p.ref in before.parts) && !lines.includes(p.ref)).map((p) => p.ref);
    if (made.length && i.type !== "redo") lines = [...lines, ...made];
  }
  // another tool or an operation taken up puts the cutter away
  if (next.op || (next.tool && next.tool.kind !== "line")) return { ...next, partCut: null };
  const drew = lines.length > next.partCut.lines.length;
  // the Line tool picked again after it was put away: the pen is free, to begin anywhere
  if (!at.tool && !held && !next.partCut.rearm && next.tool) next = { ...next, partCut: { ...next.partCut, from: lines.length, preset: false } };
  next = { ...next, partCut: { ...next.partCut!, lines, ...(drew ? { preset: false } : {}) }, sketchOn: null, sketchBack: null };
  // the Line tool is taken back when the drag is over
  if (held || next.partCut!.rearm) next = next.drag ? { ...next, partCut: { ...next.partCut!, rearm: true } } : { ...next, partCut: { ...next.partCut!, rearm: false }, tool: next.tool ?? held ?? armTool("line") };
  // a segment just made: the pen stays in hand for the next, wherever on the part that is
  if (drew && tool) {
    next = { ...next, tool: armTool("line") };
    if (!penAt(sc, next.partCut!)) next = say(next, SAY.closed);
  }
  return next;
}
const selectionOfState = (s: AppState): readonly Ref[] => s.session.click.selection;
export const startCutting = (s: AppState): AppState => say({ ...s, partCut: { lines: [], from: 0, preset: false }, tool: armTool("line"), op: null, menu: null, sketchOn: null, sketchBack: null, session: clearSelection(s.session) }, SAY.start);
/** The Part cutter picked: with its pen in hand and lines drawn it cuts; put away before, the pen is taken up again, free to begin anywhere. */
export function takeCutter(s: AppState): AppState {
  const held = s.partCut;
  if (!held || !drawn(sceneOf(s.session), held.lines).length) return startCutting(s);
  return s.tool ? cutterEnter(s) : { ...startCutting(s), partCut: { lines: held.lines, from: held.lines.length, preset: false } };
}

// The Part cutter (`dec_part_cutter`): a line drawn dot to dot on a body, snapped and lined up, its dots dragged, and the body cut straight through along it. The drawing is `drawcut.ts`, which the splitter uses too.
import type { AppState } from "./state.ts";
import type { Env } from "./state.ts";
import type { Intent } from "../../shared/input.ts";
import type { Vec3 } from "../../math/vec.ts";
import { armTool } from "../tools.ts";
import type { Tool } from "../tools.ts";
import { projector, basis } from "../camera.ts";
import { scene as sceneOf, run } from "../session.ts";
import { nextId } from "../../operation/scene.ts";
import type { Scene } from "../../operation/scene.ts";
import { snapAt, penClick, penEnd, penBack, dotAt, strokeOf, inkOf, runsAway, wayOf, seenFrom } from "../drawcut.ts";
import type { Picture, Line, Penned, Pen } from "../drawcut.ts";
import type { SplitShape } from "../splitscreen.ts";

export const cutting = (s: AppState): boolean => s.tool?.kind === "cutter";

const bodiesNamed = (sc: Scene) => Object.values(sc.parts).flatMap((p) => (p.kind === "body" && typeof p.id === "string" ? [p] : []));

interface Body { id: string | null; min: readonly number[]; max: readonly number[] }
const bodies = (s: AppState): Body[] => bodiesNamed(sceneOf(s.session)).flatMap((b) => (b.bbox ? [{ id: b.id!, min: b.bbox.min, max: b.bbox.max }] : []));
/** The body the line is on (the one its first dot was put on), or all of them together before there is one. */
function pictureOf(s: AppState, body: string | null): Picture | null {
  const k = s.session.outcome.kernel, all = bodies(s), one = all.find((b) => b.id === body);
  if (!k?.mesh || !all.length) return null;
  const box = one ?? { min: [0, 1, 2].map((i) => Math.min(...all.map((b) => b.min[i]!))), max: [0, 1, 2].map((i) => Math.max(...all.map((b) => b.max[i]!))) };
  return { mesh: k.mesh, edges: (k.edges ?? []).map((e) => e.pts), box };
}
/** The smallest body whose box the point is in. */
function bodyAt(s: AppState, p: Vec3): string | null {
  const size = (b: Body): number => [0, 1, 2].reduce((v, i) => v * (b.max[i]! - b.min[i]! + 0.01), 1);
  return bodies(s).filter((b) => [0, 1, 2].every((i) => p[i]! >= b.min[i]! - 0.05 && p[i]! <= b.max[i]! + 0.05)).sort((a, b) => size(a) - size(b))[0]?.id ?? null;
}

const state = (t: Tool): NonNullable<Tool["cutter"]> => t.cutter ?? { body: null, d: null, snap: null, drag: null };
const say = (s: AppState, message: string): AppState => ({ ...s, session: { ...s.session, message } });
const hold = (s: AppState, points: Vec3[], part: Partial<NonNullable<Tool["cutter"]>>): AppState => ({ ...s, tool: { ...s.tool!, points, cutter: { ...state(s.tool!), ...part } } });

/** The body cut along the line, as one step; the cutter stays in hand. */
function cut(s: AppState, line: Line): AppState {
  const t = s.tool!, c = state(t), pic = pictureOf(s, c.body);
  if (!pic || !c.body) return say(hold(s, [], { body: null, d: null }), "there is no body to cut");
  const stroke = strokeOf(pic, line);
  if (!stroke) return say(s, "the line cannot follow the surface there");
  const params = { xs: "", ys: "", zs: "", shape: "draw", inplace: 1, cuts: JSON.stringify([stroke]), fbody: c.body };
  const session = run(s.session, { type: "addStep", step: { id: nextId(sceneOf(s.session), "s"), type: "split", parts: [], params } });
  return { ...s, session, tool: { ...armTool("cutter"), made: (t.made ?? 0) + 1 } };
}
function take(s: AppState, got: Penned): AppState {
  if (got.done) return cut(s, got.done);
  const next = hold(s, got.pen?.pts ?? [], { d: got.pen?.d ?? null, ds: got.pen?.ds ?? [], ...(got.pen ? {} : { body: null }) });
  return got.refused ? say(next, got.refused) : next;
}
const pen = (t: Tool): Pen | null => (t.points.length ? { pts: t.points, d: state(t).d, ds: state(t).ds ?? [] } : null);

export function cutterHover(s: AppState, x: number, y: number, env: Env): AppState {
  const t = s.tool!, pic = pictureOf(s, state(t).body);
  if (!pic) return s;
  const snap = snapAt(pic, projector(s.cam, env.w, env.h), x, y, t.points, t.points.at(-1) ?? null, t.points.at(-2) ?? null);
  return { ...s, tool: { ...t, cursor: snap?.at ?? null, cutter: { ...state(t), snap } } };
}
export function cutterClick(s: AppState, i: Extract<Intent, { type: "click" }>, env: Env): AppState {
  if (!pictureOf(s, null)) return say(s, "there is no body to cut");
  const at = cutterHover(s, i.x, i.y, env), t = at.tool!, c = state(t), snap = c.snap;
  const got = penClick(pen(t), snap, basis(s.cam).forward, i.count);
  if (!t.points.length && snap) return take(hold(at, [], { body: bodyAt(at, snap.at) }), got);
  return take(at, got);
}
/** Enter or the check: the line ended and cut; with nothing drawn the cutter is put away. */
export function cutterEnter(s: AppState): AppState {
  const got = penEnd(pen(s.tool!));
  return got.done ? cut(s, got.done) : got.refused ? say(s, got.refused) : { ...s, tool: null, menu: null };
}
export function cutterBack(s: AppState): AppState {
  const held = pen(s.tool!);
  if (!held) return s;
  const left = penBack(held);
  return hold(s, left?.pts ?? [], { d: left?.d ?? null, ds: left?.ds ?? [], drag: null, ...(left ? {} : { body: null }) });
}
/** A drag that began on a dot moves it; null where the drag is not the cutter's (the view turns). */
export function cutterDrag(s: AppState, i: Extract<Intent, { type: "orbit" }>, env: Env): AppState | null {
  const t = s.tool!, c = state(t), view = projector(s.cam, env.w, env.h);
  let k = c.drag;
  if (k === null) {
    if (i.cont || i.view) return null;
    const pic0 = pictureOf(s, c.body);
    if (!pic0) return null;
    const shown = t.points.filter(seenFrom(pic0, view)); // (a dot round the back is not taken hold of)
    const hit = dotAt(view, shown, i.x - i.dx, i.y - i.dy);
    if (hit < 0) return null;
    k = t.points.indexOf(shown[hit]!);
  }
  const pic = pictureOf(s, c.body);
  if (!pic) return s;
  const others = t.points.filter((_, j) => j !== k), by = t.points[k - 1] ?? t.points[k + 1] ?? null;
  const snap = snapAt(pic, view, i.x, i.y, others, by);
  const way = c.ds?.[Math.max(0, k - 1)] ?? c.d;
  const moved = snap && !(way && by && runsAway(by, snap.at, way)) ? t.points.map((p, j) => (j === k ? snap.at : p)) : t.points;
  return { ...s, menu: null, tool: { ...t, points: moved, cursor: null, cutter: { ...c, drag: k, snap: null } } };
}
export const cutterDrop = (s: AppState): AppState => (s.tool && state(s.tool).drag !== null ? { ...s, tool: { ...s.tool, cutter: { ...state(s.tool), drag: null } } } : s);

export function cutterInk(s: AppState, w: number, h: number): SplitShape[] {
  const t = s.tool!, c = state(t), pic = pictureOf(s, c.body);
  if (!pic) return [];
  const held = pen(t);
  return [{ key: "ink", colour: 3, points: [], grip: null, ...inkOf(pic, [], held, c.snap, held?.d ?? wayOf(basis(s.cam).forward), projector(s.cam, w, h)) }];
}

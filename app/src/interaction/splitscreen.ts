// The Split and key part screen (`dec_split_screen`): a mode of its own, as a drawing is (`dec_drawings`). The part is shown whole with flat cut planes that are dragged, none letting a piece grow past the largest size
// given; Cut shows the pieces. The work is kept beside the model (`Scene.splits`), never as a step of it, and is cut from the model as it was when last updated, shown from a session of its own that nothing saves.
import { strokesOf, snapAt, runsAway, oversize, penClick, penEnd, penBack, dotAt, seenFrom, strokeOf, lineOf, inkOf } from "./drawcut.ts";
import type { Picture, Snap, Stroke, Pen, Penned } from "./drawcut.ts";
import { outlineOf, slicesFit, fittingTurn, planSlices } from "./slicefit.ts";
import type { Outline } from "./slicefit.ts";
import { plainError } from "./stepwords.ts";
import type { AppState, Env } from "./control/state.ts";
import { animateTo } from "./control/state.ts";
import { basis, frame, projector } from "./camera.ts";
import { run, scene as sceneOf, type Session } from "./session.ts";
import { initialClick } from "./selection.ts";
import { graphOf } from "./engine.ts";
import { newHistory } from "../operation/history.ts";
import { nextId, toJSON, fromJSON } from "../operation/scene.ts";
import type { Scene, SplitRecord } from "../operation/scene.ts";
import type { Ref } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import { typedLength, lengthSetText } from "../shared/units.ts";
import type { Intent } from "../shared/input.ts";

export interface SplitScreen {
  id: string; panel: boolean;
  /** the model the pieces are cut from, with the split made on it while the pieces are shown */ view: Session;
  /** the id of that step in the view; null while the planes are shown on the whole part */ step: string | null;
  /** the line being drawn on the part, and the way the cut goes once its second point is down */ pen?: Pen; /** a dot being dragged: of which line (-1 the one being drawn) */ dot?: { line: number; k: number; pts: Vec3[] }; /** where a click would put the next point */ hover?: Snap | null;
  /** what is being dragged (`c:axis:index` a flat plane, `t:index` the slices turned), and where it stands now */ drag?: { grip: string; at: number };
}

const USUAL_MAX = 220, DOWEL = { dia: 5, len: 6, clearance: 0.2 };
const KEYS = ["xs", "ys", "zs"] as const;
type Axis = 0 | 1 | 2;

const list = (v: number | string | undefined): number[] => String(v ?? "").split(";").filter(Boolean).map(Number).filter(Number.isFinite);
const written = (cuts: readonly number[]): string => cuts.map((v) => Math.round(v * 1000) / 1000).join(";");
const even = (size: number, n: number): number[] => Array.from({ length: n }, (_, k) => ((k + 1) * size) / (n + 1));
/** The fewest cuts across one side that keep every piece within `max`. */
const fewest = (size: number, max: number): number => Math.max(0, Math.ceil(size / max - 1e-9) - 1);
/** To start with: at least one cut in the middle of each side (eight pieces: a part brought here is to be taken apart), but none across a side too short to halve. */
const planned = (size: number, max: number): number[] => even(size, Math.max(size >= 20 ? 1 : 0, fewest(size, max)));
/** Cuts that still fit the side and the largest size, else planned again. */
function fitted(cuts: number[], size: number, max: number): number[] {
  const edges = [0, ...cuts, size];
  return edges.every((v, k) => !k || (v > edges[k - 1]! && v - edges[k - 1]! <= max + 0.01)) ? cuts : planned(size, max);
}
/** How far apart the pieces stand: a tenth of the part, and room for a dowel. */
const spreadOf = (size: Vec3): number => Math.max(20, Math.round(Math.max(...size) / 10));
const drawn = (r: SplitRecord): boolean => r.params.shape === "draw";
function pictureOf(sp: SplitScreen, r: SplitRecord): Picture | null {
  const k = sp.view.outcome.kernel, box = boxOf(sp, r);
  return k?.mesh && box ? { mesh: k.mesh, edges: (k.edges ?? []).map((e) => e.pts), box } : null;
}
const kept = (s: AppState, r: SplitRecord, lines: readonly Stroke[]): Session => run(s.session, { type: "setSplit", id: r.id, params: { cuts: JSON.stringify(lines) } });
/** A line the pen ended or a point it took: an ended one is kept with the split's others. */
function penned(s: AppState, sp: SplitScreen, r: SplitRecord, got: Penned): AppState {
  const next: AppState = { ...s, splitScreen: { ...sp, pen: got.pen ?? undefined, ...(got.done ? { hover: null } : {}) } };
  const pic = got.done && pictureOf(sp, r);
  if (pic) {
    const stroke = strokeOf(pic, got.done!);
    return stroke ? { ...next, session: kept(s, r, [...strokesOf(r.params.cuts), stroke]) } : { ...s, session: { ...s.session, message: "the line cannot follow the surface there" } };
  }
  return got.refused ? { ...next, session: { ...next.session, message: got.refused } } : next;
}
const finish = (s: AppState, sp: SplitScreen, r: SplitRecord): AppState => penned(s, sp, r, penEnd(sp.pen ?? null));

/** A click, a move or a drag of the pointer while lines are drawn on the part; null where it is not one of those (a drag that began on no dot turns the view). */
function drawing(s: AppState, sp: SplitScreen, r: SplitRecord, i: Intent, env: Env): AppState | null {
  const keep = (part: Partial<SplitScreen>): AppState => ({ ...s, splitScreen: { ...sp, ...part } });
  if (i.type === "hoverEnd") return keep({ hover: null });
  if (i.type === "escape") return keep({ pen: undefined, hover: null });
  if (i.type === "typed") return i.key === "Enter" ? finish(s, sp, r) : i.key === "Backspace" ? doSplitScreen(s, { type: "splitScreen", do: "removeLast" }, env) : s;
  if (i.type === "dragEnd") {
    const held = sp.dot, pic = held && pictureOf(sp, r);
    if (!held) return null;
    if (held.line < 0 || !pic) return keep({ dot: undefined });
    const lines = strokesOf(r.params.cuts).map((k, n) => (n === held.line ? strokeOf(pic, { ...lineOf(k, pic.box.min), pts: held.pts }) ?? k : k));
    return { ...keep({ dot: undefined }), session: kept(s, r, lines) };
  }
  if (i.type !== "hover" && i.type !== "click" && i.type !== "orbit") return null;
  const pic = pictureOf(sp, r);
  if (!pic) return i.type === "orbit" ? null : s;
  const view = projector(s.cam, env.w, env.h), pts = sp.pen?.pts ?? [], lines = strokesOf(r.params.cuts).map((k) => lineOf(k, pic.box.min));
  if (i.type === "orbit") {
    let held = sp.dot;
    if (!held) {
      if (i.cont || i.view) return null;
      const all = [...lines.flatMap((l, n) => l.pts.map((_, k) => ({ line: n, k }))), ...pts.map((_, k) => ({ line: -1, k }))];
      const every = [...lines.flatMap((l) => l.pts), ...pts], seen = seenFrom(pic, view), shown = every.flatMap((p, n) => (seen(p) ? [n] : [])); // (a dot round the back is not taken hold of)
      const hit = dotAt(view, shown.map((n) => every[n]!), i.x - i.dx, i.y - i.dy);
      if (hit < 0) return null;
      const at = shown[hit]!;
      const { line, k } = all[at]!;
      held = { line, k, pts: line < 0 ? pts : lines[line]!.pts };
    }
    const own = held.pts, by = own[held.k - 1] ?? own[held.k + 1] ?? null, d = (held.line < 0 ? sp.pen!.ds : lines[held.line]!.ds)?.[Math.max(0, held.k - 1)] ?? (held.line < 0 ? sp.pen!.d : lines[held.line]!.d);
    const others = [...lines.flatMap((l, n) => (n === held!.line ? [] : l.pts)), ...own.filter((_, j) => j !== held!.k)];
    const snap = snapAt(pic, view, i.x, i.y, others, by);
    const moved = snap && !(d && by && runsAway(by, snap.at, d)) ? own.map((p, j) => (j === held!.k ? snap.at : p)) : own;
    return keep({ dot: { ...held, pts: moved }, hover: null, ...(held.line < 0 ? { pen: { ...sp.pen!, pts: moved } } : {}) });
  }
  const snap = snapAt(pic, view, i.x, i.y, [...lines.flatMap((l) => l.pts), ...pts], pts.at(-1) ?? null, pts.at(-2) ?? null);
  if (i.type === "hover") return keep({ hover: snap });
  return penned(s, { ...sp, hover: snap }, r, penClick(sp.pen ?? null, snap, basis(s.cam).forward, i.count));
}

/** What is drawn over the whole part while lines are drawn. */
function drawnOn(s: AppState, sp: SplitScreen, r: SplitRecord, size: { w: number; h: number }): SplitShape[] {
  const pic = pictureOf(sp, r);
  if (!pic) return [];
  const lines = strokesOf(r.params.cuts).map((k) => lineOf(k, pic.box.min));
  if (sp.dot && sp.dot.line >= 0 && lines[sp.dot.line]) lines[sp.dot.line] = { ...lines[sp.dot.line]!, pts: sp.dot.pts };
  return [{ key: "ink", colour: 3, points: [], grip: null, ...inkOf(pic, lines, sp.pen ?? null, sp.hover ?? null, basis(s.cam).forward, projector(s.cam, size.w, size.h)) }];
}

const sliced = (r: SplitRecord): boolean => r.params.shape === "slices";
const axisOf = (r: SplitRecord): Axis => Number(r.params.axis ?? 2) as Axis;

/** How far the body reaches from the axis through its middle: from the corners of its triangles, else from its box. */
function radiusOf(sp: SplitScreen, b: { min: readonly number[]; max: readonly number[] }, axis: Axis): number {
  const u = (axis + 1) % 3, v = (axis + 2) % 3, cu = (b.min[u]! + b.max[u]!) / 2, cv = (b.min[v]! + b.max[v]!) / 2;
  const points = sp.view.outcome.kernel?.mesh?.vertices ?? [];
  let far = 0;
  for (let i = 0; i + 2 < points.length; i += 3) {
    if ([0, 1, 2].some((k) => points[i + k]! < b.min[k]! - 0.01 || points[i + k]! > b.max[k]! + 0.01)) continue; // (of another body)
    far = Math.max(far, Math.hypot(points[i + u]! - cu, points[i + v]! - cv));
  }
  return far || Math.hypot(b.max[u]! - b.min[u]!, b.max[v]! - b.min[v]!) / 2;
}
/** What each number of a dowel may be, in mm, and what is said of one outside it. */
const DOWEL_LIMITS = {
  dia: { least: 1, most: 50, say: "a dowel is 1 to 50 mm wide" },
  len: { least: 1, most: 100, say: "a dowel goes 1 to 100 mm in" },
  clearance: { least: 0, most: 2, say: "a hole clearance is 0 to 2 mm" },
};
/** The part's outline seen along an axis, the same one for as long as the picture it is read from is the same. */
const outlines = new WeakMap<object, Map<string, Outline>>();
function outline(sp: SplitScreen, b: { min: readonly number[]; max: readonly number[] }, axis: Axis): Outline {
  const mesh = sp.view.outcome.kernel?.mesh;
  if (!mesh) return outlineOf(null, b, axis);
  let mine = outlines.get(mesh);
  if (!mine) outlines.set(mesh, (mine = new Map()));
  const key = `${axis}:${b.min.join()}:${b.max.join()}`;
  let o = mine.get(key);
  if (!o) mine.set(key, (o = outlineOf(mesh, b, axis)));
  return o;
}
/** To start with four slices or more; where no number fits (the panel says so), four. */
const startSlices = (o: Outline, core: number, max: number): { n: number; turn: number } => planSlices(o, 4, core, max) ?? { n: 4, turn: 0 };
/** Whether the slices as they are set stay within the largest piece. */
const fitsNow = (sp: SplitScreen, r: SplitRecord, b: { min: readonly number[]; max: readonly number[] }): boolean => slicesFit(outline(sp, b, axisOf(r)), Number(r.params.n), Number(r.params.turn), Number(r.params.core) / 2, maxOf(r));
const TOO_LONG = "slices too long: add a middle core, or use flat planes";
const maxOf = (r: SplitRecord): number => Number(r.params.max ?? r.params.w ?? USUAL_MAX);

const bodiesNamed = (sc: Scene) => Object.values(sc.parts).flatMap((p) => (p.kind === "body" && typeof p.id === "string" ? [p] : []));
const madeBy = (id: string, step: string): boolean => id === `x_${step}` || id.startsWith(`x_${step}.`);
const sizeOf = (b: { min: readonly number[]; max: readonly number[] }): Vec3 => [b.max[0]! - b.min[0]!, b.max[1]! - b.min[1]!, b.max[2]! - b.min[2]!];
const recordOf = (s: AppState, id: string): SplitRecord | undefined => sceneOf(s.session).splits?.find((r) => r.id === id);
const boxOf = (sp: SplitScreen, r: SplitRecord) => bodiesNamed(sceneOf(sp.view)).find((p) => p.id === r.body)?.bbox;

const stamps = new WeakMap<Scene, string>();
/** What the model is, in a few letters: the same model gives the same ones. */
function stampOf(sc: Scene): string {
  let v = stamps.get(sc);
  if (v === undefined) {
    const text = JSON.stringify(graphOf(sc));
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    stamps.set(sc, (v = `${text.length}:${h >>> 0}`));
  }
  return v;
}
const snapshotOf = (sc: Scene): string => { const { splits: _s, drawings: _d, ...model } = sc; return JSON.stringify(toJSON(model)); };

/**
 * The record's model in a session of its own; with `cut`, the split made on it. The step is part of the history from the start and not run on it as a command: a command is refused while the kernel is still working on the
 * model, and the cut was then dropped for good.
 */
function viewOf(session: Session, r: SplitRecord, cut: boolean): { view: Session; step: string | null } {
  const model = fromJSON(JSON.parse(r.from)), step = cut ? nextId(model, "s") : null;
  const box = bodiesNamed(sceneOf(session)).find((p) => p.id === r.body)?.bbox; // (only for the gap: the model as it is will do)
  const params = { ...r.params, spread: box ? spreadOf(sizeOf(box)) : 20, fbody: r.body };
  const history = newHistory(step ? { ...model, steps: [...model.steps, { id: step, type: "split", parts: [], params }] } : model, session.history.derive);
  return { step, view: { history, click: initialClick(), hover: undefined, outcome: session.outcomeOf(history), message: null, outcomeOf: session.outcomeOf, lagging: session.lagging, conflict: null } };
}

/** The view comes to the part, or to where the pieces stand. */
function lookAt(s: AppState, now: number): AppState {
  const sp = s.splitScreen;
  const r = sp && recordOf(s, sp.id), b = sp && r && boxOf(sp, r);
  if (!sp || !r || !b) return s;
  const size = sizeOf(b);
  if (sp.step && drawn(r)) return animateTo(s, frame(s.cam, [(b.min[0]! + b.max[0]!) / 2 + size[0] * 1.3 + 20, (b.min[1]! + b.max[1]!) / 2, (b.min[2]! + b.max[2]!) / 2], Math.hypot(...size) * 0.7), now);
  if (sp.step && sliced(r)) {
    const out = spreadOf(size) / (2 * Math.sin(Math.PI / Number(r.params.n)));
    return animateTo(s, frame(s.cam, [(b.min[0]! + b.max[0]!) / 2 + size[0] + 20 + out, (b.min[1]! + b.max[1]!) / 2, (b.min[2]! + b.max[2]!) / 2], Math.hypot(...size) / 2 + out), now);
  }
  const grown = size.map((v, i) => (sp.step ? v + list(r.params[KEYS[i]!]).length * spreadOf(size) : v));
  const centre: Vec3 = [b.min[0]! + (sp.step ? size[0] + 20 + grown[0]! / 2 : size[0] / 2), (b.min[1]! + b.max[1]!) / 2, (b.min[2]! + b.max[2]!) / 2];
  return animateTo(s, frame(s.cam, centre, Math.hypot(...grown) / 2), now);
}

const show = (s: AppState, id: string, cut: boolean, panel = true): AppState => {
  const r = recordOf(s, id);
  return r ? { ...s, splitScreen: { id, ...viewOf(s.session, r, cut), panel } } : { ...s, splitScreen: null };
};

/** Open the screen on the body selected (or the one there is): its split as it was left, or a new one. It opens on the planes. */
export function openSplitScreen(s: AppState, now: number): AppState {
  const sc = sceneOf(s.session), say = (message: string): AppState => ({ ...s, menu: null, session: { ...s.session, message } });
  const own = bodiesNamed(sc);
  const picked = new Set(s.session.click.selection.flatMap((r) => { const p = sc.parts[r]; return p?.kind === "body" ? [p.ref] : p?.kind === "plane" && p.origin === "body" && own.length === 1 ? [own[0]!.ref] : []; }));
  const bodies = picked.size ? own.filter((p) => picked.has(p.ref)) : own;
  const b = bodies.length === 1 ? bodies[0]! : null;
  if (!b?.bbox) return say("select the body to split");
  let session: Session = { ...s.session, click: { ...s.session.click, selection: [] }, hover: undefined, message: null };
  const size = sizeOf(b.bbox);
  const kept = sc.splits?.find((r) => r.body === b.id);
  let id = kept?.id;
  if (kept && !KEYS.some((k) => list(kept.params[k]).length)) { // (one left with no cut at all starts again)
    session = run(session, { type: "setSplit", id: kept.id, params: Object.fromEntries(KEYS.map((k, i) => [k, written(planned(size[i]!, maxOf(kept)))])) });
  }
  if (!id) {
    let n = 1;
    while (sc.splits?.some((r) => r.id === `split${n}`)) n++;
    id = `split${n}`;
    const [xs, ys, zs] = size.map((v) => written(planned(v, USUAL_MAX)));
    session = run(session, { type: "addSplit", split: { id, body: b.id!, params: { xs: xs!, ys: ys!, zs: zs!, max: USUAL_MAX, keys: 1, ...DOWEL }, from: snapshotOf(sc), stamp: stampOf(sc) } });
  }
  return lookAt(show({ ...s, session, menu: null, op: null, tool: null, repeat: null, picking: null, awaiting: null, panel: null, drag: null, sketchOn: null, stepSel: null, stepEdit: null, gizmoHover: null, hoverPoint: null }, id, false), now);
}

/** Undo and Redo on the screen: the split's own steps only, the model's are undone in 3D modeling. */
export function splitCanStep(s: AppState): { undo: boolean; redo: boolean } {
  const h = s.session.history, own = (type: string | undefined): boolean => type === "addSplit" || type === "setSplit" || type === "updateSplit";
  return { undo: !!s.splitScreen?.pen || (h.cursor > 0 && own(h.commands[h.cursor - 1]!.type)), redo: own((h.cursor < h.commands.length ? h.commands[h.cursor] : h.undone?.at(-1)?.c)?.type) };
}

/** The kernel has answered: the screen's own model is made from the answer too (as for Pick again, `repickAnswered`). */
export function splitAnswered(s: AppState): AppState {
  const sp = s.splitScreen;
  if (!sp) return s;
  const at = sp.view.history.derive(sp.view.history.scene);
  const history = { ...sp.view.history, scene: at, snapshots: [at] };
  return { ...s, splitScreen: { ...sp, view: { ...sp.view, history, outcome: sp.view.outcomeOf(history) } } };
}

/** Looking about: done on the screen's own model, so the view turns about what is seen. */
const CAMERA = new Set<Intent["type"]>(["orbit", "dragEnd", "pan", "walk", "swivel", "turn", "zoom", "look", "standardView"]);

/** Everything that comes in while the screen is open: nothing of the model is picked or changed from here. */
export function whileSplitting(s: AppState, i: Intent, env: Env, reduce: (s: AppState, i: Intent, env: Env) => AppState): AppState {
  const sp = s.splitScreen!;
  const r = recordOf(s, sp.id);
  // (the drawing is asked first: a drag that began on a dot moves it, where the camera took every drag)
  if (r && drawn(r) && !sp.step) { const next = drawing(s, sp, r, i, env); if (next) return next; }
  if (CAMERA.has(i.type)) { const next = reduce({ ...s, splitScreen: null, session: sp.view }, i, env); return { ...next, session: s.session, splitScreen: { ...sp, view: next.session } }; }
  if (i.type === "fitAll" || i.type === "home" || i.type === "resetView") return lookAt(s, env.now);
  if (sp.pen && (i.type === "undo" || (i.type === "runAction" && i.id === "undo"))) return r ? doSplitScreen(s, { type: "splitScreen", do: "removeLast" }, env) : s;
  if (i.type === "undo" || i.type === "redo" || (i.type === "runAction" && (i.id === "undo" || i.id === "redo"))) {
    const which = i.type === "runAction" ? (i.id as "undo" | "redo") : i.type;
    if (!splitCanStep(s)[which]) return s;
    return show(reduce({ ...s, splitScreen: null }, i, env), sp.id, !!sp.step, sp.panel);
  }
  if (i.type === "save" || i.type === "open" || i.type === "cancelWork" || i.type === "fieldFocus") return { ...reduce({ ...s, splitScreen: null }, i, env), splitScreen: sp };
  return s;
}

/** What Export writes while the screen is open: the pieces and dowels, once they are cut. */
export const splitExport = (sp: SplitScreen): Session => ({ ...sp.view, click: { ...sp.view.click, selection: bodiesNamed(sceneOf(sp.view)).filter((p) => sp.step && madeBy(p.id!, sp.step)).map((p) => p.ref) } });

/** A grip dragged by `dx`, `dy` pixels: a flat plane along its axis, no further than lets a piece on either side stay within the largest size; a slice's face round the axis, which turns all the slices. */
function dragged(s: AppState, sp: SplitScreen, r: SplitRecord, i: { grip: string; dx: number; dy: number }, env: Env): AppState {
  const b = boxOf(sp, r);
  if (!b || sp.step) return s;
  const view = projector(s.cam, env.w, env.h);
  const [kind, one, two] = i.grip.split(":");
  const held = sp.drag?.grip === i.grip ? sp.drag.at : null;
  /** how far the pointer went, in steps of what moves the grip from `from` to `to` */
  const gone = (from: Vec3, to: Vec3): number | null => {
    const p = view.project(from), q = view.project(to);
    if (!p || !q) return null;
    const [ux, uy] = [q[0] - p[0], q[1] - p[1]], long = ux * ux + uy * uy;
    return long < 1e-4 ? null : (i.dx * ux + i.dy * uy) / long; // (looked at along the way it goes: a drag says nothing about it)
  };
  const keep = (at: number): AppState => ({ ...s, splitScreen: { ...sp, drag: { grip: i.grip, at } } });
  if (kind === "t") {
    const turn = held ?? Number(r.params.turn), n = Number(r.params.n), axis = axisOf(r);
    const g = sliceGeometry(sp, r, b), angle = ((turn + (Number(one) * 360) / n) * Math.PI) / 180, step = 0.01;
    const by = gone(g.point(angle, g.rim, b.max[axis]! + g.margin), g.point(angle + step, g.rim, b.max[axis]! + g.margin));
    if (by === null) return s;
    const next = Math.round((turn + (by * step * 180) / Math.PI) * 100) / 100;
    const o = outline(sp, b, axis), fits = (t: number): boolean => slicesFit(o, n, t, Number(r.params.core) / 2, maxOf(r));
    return fits(turn) && !fits(next) ? keep(turn) : keep(next); // (it stops short of making a slice too big, as a plane does)
  }
  const axis = Number(one) as Axis, index = Number(two), cuts = list(r.params[KEYS[axis]]), size = sizeOf(b)[axis], max = maxOf(r);
  const at = held ?? cuts[index];
  if (at === undefined) return s;
  const centre = [0, 1, 2].map((k) => (b.min[k]! + b.max[k]!) / 2) as [number, number, number];
  centre[axis] = b.min[axis]! + at;
  const on = [...centre] as [number, number, number];
  on[axis] += 1;
  const by = gone(centre, on);
  if (by === null) return s;
  const before = index ? cuts[index - 1]! : 0, after = cuts[index + 1] ?? size;
  return keep(Math.min(Math.min(after - 1, before + max), Math.max(Math.max(before + 1, after - max), at + by)));
}

/** Where the slices' faces stand on the whole part: the rim they are drawn to, and a point round the axis. */
function sliceGeometry(sp: SplitScreen, r: SplitRecord, b: { min: readonly number[]; max: readonly number[] }) {
  const axis = axisOf(r), u = (axis + 1) % 3, v = (axis + 2) % 3, radius = radiusOf(sp, b, axis), margin = 0.08 * Math.max(...sizeOf(b));
  const point = (angle: number, out: number, h: number): Vec3 => {
    const p: [number, number, number] = [0, 0, 0];
    p[axis] = h; p[u] = (b.min[u]! + b.max[u]!) / 2 + out * Math.cos(angle); p[v] = (b.min[v]! + b.max[v]!) / 2 + out * Math.sin(angle);
    return p;
  };
  return { axis, radius, rim: radius + margin, margin, point };
}

/** The faces that are drawn over the whole part, each with the grip it is dragged by, if it has one. */
function shapesOf(sp: SplitScreen, r: SplitRecord, b: { min: readonly number[]; max: readonly number[] }, cuts: number[][]): SplitShape[] {
  const margin = 0.08 * Math.max(...sizeOf(b)), out: SplitShape[] = [];
  for (const a of (sliced(r) ? [axisOf(r)] : [0, 1, 2]) as Axis[]) cuts[a]!.forEach((c, index) => {
    const u = (a + 1) % 3, w = (a + 2) % 3;
    const at = (fu: number, fw: number): Vec3 => { const p: [number, number, number] = [0, 0, 0]; p[a] = b.min[a]! + c; p[u] = fu ? b.max[u]! + margin : b.min[u]! - margin; p[w] = fw ? b.max[w]! + margin : b.min[w]! - margin; return p; };
    // (the grip stands on an edge from the box's low corner, a different one for each way of cutting)
    const grip: [number, number, number] = [b.min[0]! - margin, b.min[1]! - margin, b.min[2]! - margin];
    grip[a] = b.min[a]! + c;
    out.push({ key: `c:${a}:${index}`, colour: a, points: [at(0, 0), at(1, 0), at(1, 1), at(0, 1)], grip });
  });
  if (!sliced(r)) return out;
  const g = sliceGeometry(sp, r, b), n = Number(r.params.n), core = Number(r.params.core) / 2;
  const turn = sp.drag?.grip.startsWith("t:") ? sp.drag.at : Number(r.params.turn);
  const [lo, hi] = [b.min[g.axis]! - g.margin, b.max[g.axis]! + g.margin];
  for (let i = 0; i < n; i++) {
    const angle = ((turn + (i * 360) / n) * Math.PI) / 180;
    out.push({ key: `t:${i}`, colour: 3, points: [g.point(angle, core, lo), g.point(angle, g.rim, lo), g.point(angle, g.rim, hi), g.point(angle, core, hi)], grip: g.point(angle, g.rim, hi) });
  }
  if (core > 0) for (const [k, h] of [lo, hi].entries()) out.push({ key: `core:${k}`, colour: 3, points: Array.from({ length: 48 }, (_, i) => g.point((i * Math.PI) / 24, core, h)), grip: null });
  return out;
}

/** What is typed, pressed or dragged in the screen. */
export function doSplitScreen(s: AppState, i: Extract<Intent, { type: "splitScreen" }>, env: Env): AppState {
  const sp = s.splitScreen;
  if (!sp) return s;
  if (i.do === "back") return { ...s, splitScreen: null, session: { ...s.session, message: null } };
  if (i.do === "panel" || i.do === "hide") return { ...s, splitScreen: { ...sp, panel: i.do === "panel" && !sp.panel } };
  const r = recordOf(s, sp.id);
  if (!r) return { ...s, splitScreen: null };
  const say = (message: string): AppState => ({ ...s, session: { ...s.session, message } });
  if (i.do === "move") return dragged(s, sp, r, i, env);
  if (i.do === "finish") return finish(s, sp, r);
  if (i.do === "removeLast") {
    if (sp.pen) return { ...s, splitScreen: { ...sp, pen: penBack(sp.pen) ?? undefined } };
    const lines = strokesOf(r.params.cuts);
    return lines.length ? { ...s, session: run(s.session, { type: "setSplit", id: r.id, params: { cuts: JSON.stringify(lines.slice(0, -1)) } }) } : s;
  }
  const write = (session: Session, cut: boolean): AppState => show({ ...s, session }, sp.id, cut, sp.panel);
  const change = (params: Record<string, number | string>, cut = !!sp.step): AppState => write(run(s.session, { type: "setSplit", id: r.id, params }), cut);
  if (i.do === "drop") {
    if (!sp.drag) return s;
    const [kind, one, two] = sp.drag.grip.split(":");
    if (kind === "t") { const slice = 360 / Number(r.params.n); return change({ turn: Math.round((((sp.drag.at % slice) + slice) % slice) * 100) / 100 }); }
    const key = KEYS[Number(one) as Axis], cuts = list(r.params[key]);
    cuts[Number(two)] = sp.drag.at;
    return change({ [key]: written(cuts) });
  }
  if (i.do === "cut" && i.on && drawn(r)) {
    const done = finish(s, sp, r), now = recordOf(done, sp.id)!;
    if (done.splitScreen?.pen) return done; // (a line round the part that is not closed yet)
    if (!strokesOf(now.params.cuts).length) return { ...done, session: { ...done.session, message: "draw a line on the part first" } };
    return lookAt(show(done, sp.id, true, sp.panel), env.now);
  }
  if (i.do === "cut") {
    const whole = boxOf(sp, r);
    if (i.on && sliced(r) && whole && !fitsNow(sp, r, whole)) return say(TOO_LONG);
    return lookAt(show(s, sp.id, i.on, sp.panel), env.now);
  }
  if (i.do === "keys") return change({ keys: i.on ? 1 : 0 });
  if (i.do === "dowel") {
    const v = i.text.trim() === "" ? null : typedLength(i.text), { least, most, say: why } = DOWEL_LIMITS[i.which];
    if (v === null || !(v >= least && v <= most)) return say(why);
    return change({ [i.which]: v });
  }
  const b = boxOf(sp, r);
  if (i.do === "update") {
    const sc = sceneOf(s.session), now = bodiesNamed(sc).find((p) => p.id === r.body)?.bbox;
    if (!now) return say("that body is not there any more");
    const size = sizeOf(now);
    const params: Record<string, number | string> = Object.fromEntries(KEYS.map((k, a) => [k, written(fitted(list(r.params[k]), size[a]!, maxOf(r)))]));
    const session = run(run(s.session, { type: "updateSplit", id: r.id, from: snapshotOf(sc), stamp: stampOf(sc) }), { type: "setSplit", id: r.id, params });
    const next = write(session, false), again = next.splitScreen && recordOf(next, r.id), box = next.splitScreen && again && boxOf(next.splitScreen, again);
    if (next.splitScreen && again && box && sliced(again) && !fitsNow(next.splitScreen, again, box)) { // (the part grew: more slices, where more help)
      const more = planSlices(outline(next.splitScreen, box, axisOf(again)), Number(again.params.n), Number(again.params.core) / 2, maxOf(again));
      if (more) return lookAt(write(run(next.session, { type: "setSplit", id: r.id, params: more }), false), env.now);
    }
    return lookAt(next, env.now);
  }
  if (!b) return s;
  const size = sizeOf(b), max = maxOf(r), core = Number(r.params.core ?? 0) / 2;
  const radius = radiusOf(sp, b, axisOf(r));
  const replanned = (a: Axis, limit: number): Record<string, string> => ({ [KEYS[a]]: written(planned(size[a], limit)) });
  const plan = (params: Record<string, number | string>): AppState => lookAt(change(params, false), env.now);
  if (i.do === "shape") {
    if (i.to === "draw") return plan({ shape: "draw" });
    if (i.to === "grid") return plan({ shape: "grid" });
    const axis = axisOf(r), o = outline(sp, b, axis), n = Number(r.params.n ?? 0);
    const kept = n && slicesFit(o, n, Number(r.params.turn), core, max) ? { n, turn: Number(r.params.turn) } : startSlices(o, core, max);
    return plan({ shape: "slices", axis, core: core * 2, ...kept });
  }
  if (i.do === "axis") {
    const a = i.axis as Axis;
    return plan({ axis: a, ...startSlices(outline(sp, b, a), core, max), ...replanned(a, max) });
  }
  if (i.do === "core") {
    const d = i.text.trim() === "" ? 0 : typedLength(i.text);
    if (d === null || !(d >= 0)) return s;
    if (d > max) return say("the core is bigger than the largest piece");
    if (d / 2 >= radius - 1) return say("the core is as wide as the part");
    const o = outline(sp, b, axisOf(r)), n = Number(r.params.n), turn = Number(r.params.turn);
    return plan({ core: d, ...(slicesFit(o, n, turn, d / 2, max) ? {} : startSlices(o, d / 2, max)) });
  }
  if (i.do === "max") {
    const limit = typedLength(i.text);
    if (limit === null || !(limit >= 10)) return say("a piece size is at least 10 mm");
    const params: Record<string, number | string> = { max: limit, ...Object.assign({}, ...([0, 1, 2] as const).map((a) => replanned(a, limit))) };
    if (sliced(r)) { const c = Math.min(core * 2, limit); Object.assign(params, { core: c }, startSlices(outline(sp, b, axisOf(r)), c / 2, limit)); }
    return plan(params);
  }
  if (i.do !== "count") return s;
  if (i.axis === 3) { // (the number of slices)
    const n = Number(r.params.n) + i.by;
    if (n < 2 || n > 48) return s;
    const turn = fittingTurn(outline(sp, b, axisOf(r)), n, core, max);
    if (turn === null && i.by < 0 && fitsNow(sp, r, b)) return say("fewer cuts would make the pieces too big");
    return plan({ n, turn: turn ?? 0 });
  }
  const axis = i.axis as Axis, n = list(r.params[KEYS[axis]]).length + i.by;
  if (n < 0 || n > 30) return s;
  if (n < fewest(size[axis], max)) return say("fewer cuts would make the pieces too big");
  return plan({ [KEYS[axis]]: written(even(size[axis], n)) });
}

export interface SplitPanel { max: string; slices: boolean; draw: boolean; lines: number; pen: number; axis: number; n: number; core: string; counts: [number, number, number]; keys: boolean; dia: string; depth: string; clearance: string; cut: boolean; pieces: number; dowels: number; error: string | null }
export interface SplitShape { key: string; colour: number; points: Vec3[]; grip: Vec3 | null; /** drawn cuts: lines on the surface (pairs of points), the points put down, and where the next would go */ segments?: Vec3[]; dots?: Vec3[]; mark?: { at: Vec3; kind: string; tag?: string } | null; guides?: Vec3[] }
const overs = new WeakMap<object, number>();
/** Said of drawn pieces too big to go in the largest size; the planes and slices are never let get there. */
function tooBig(sp: SplitScreen, r: SplitRecord, pieces: readonly { bbox?: { min: readonly number[]; max: readonly number[] } }[]): string | null {
  const mesh = sp.view.outcome.kernel?.mesh;
  if (!sp.step || !drawn(r) || !mesh) return null;
  let n = overs.get(mesh);
  if (n === undefined) overs.set(mesh, (n = oversize(mesh, pieces.flatMap((p) => (p.bbox ? [p.bbox] : [])), maxOf(r))));
  return n ? `pieces over the largest size: ${n}` : null;
}

/** What the screen shows: the panel, the faces over the part (while it is whole), the bodies out of view, and whether the model has changed since. */
export function splitView(s: AppState, size: { w: number; h: number }): { panel: SplitPanel; planes: SplitShape[] | null; hidden: Ref[]; stale: boolean } | null {
  const sp = s.splitScreen;
  if (!sp) return null;
  const r = recordOf(s, sp.id);
  if (!r) return null;
  const sc = sceneOf(sp.view), p = r.params;
  const cuts = KEYS.map((k) => list(p[k]));
  if (sp.drag?.grip.startsWith("c:")) { const [, a, index] = sp.drag.grip.split(":"); cuts[Number(a)]![Number(index)] = sp.drag.at; }
  const made = sp.step ? bodiesNamed(sc).filter((x) => madeBy(x.id!, sp.step!)) : [];
  const b = boxOf(sp, r);
  const long = !sp.step && sliced(r) && b && !fitsNow(sp, r, b) ? TOO_LONG : null;
  const said = sp.step ? sp.view.outcome.notes?.[sp.step] ?? "" : "";
  const none = /joints with no dowel: (\d+)/.exec(said), loose = /lines that cut nothing: (\d+)/.exec(said);
  const unkeyed = loose ? `lines that cut nothing: ${loose[1]}` : none ? `joints with no dowel: ${none[1]}` : null;
  const len = Number(p.len), dia = Number(p.dia);
  // (a dowel is told by the room it takes: one of the two sizes)
  const dowelled = [Math.PI * (dia / 2) ** 2 * 2 * len, Math.PI * (dia * 0.3) ** 2 * 2 * len * 0.67];
  const pieces = made.filter((x) => !dowelled.some((v) => Math.abs((x.volume ?? 0) - v) < v * 0.01)).length;
  const levels = cuts[axisOf(r)]!.length + 1, core = Number(p.core ?? 0);
  const whole = sliced(r) ? (Number(p.n) + (core > 0 ? 1 : 0)) * levels : cuts.reduce((n, c) => n * (c.length + 1), 1);
  return {
    panel: {
      max: lengthSetText(maxOf(r)), slices: sliced(r), draw: drawn(r), lines: strokesOf(p.cuts).length, pen: sp.pen?.pts.length ?? 0, axis: axisOf(r), n: Number(p.n ?? 4), core: lengthSetText(core), counts: cuts.map((c) => c.length) as SplitPanel["counts"], keys: Number(p.keys) === 1, dia: lengthSetText(dia), depth: lengthSetText(len), clearance: lengthSetText(Number(p.clearance)), cut: !!sp.step,
      pieces: sp.step ? pieces : drawn(r) ? 0 : whole, dowels: made.length - pieces, error: (sp.step ? plainError(sp.view.outcome.errors[sp.step], sp.view.history.scene) : null) ?? unkeyed ?? tooBig(sp, r, made.filter((x) => !dowelled.some((v) => Math.abs((x.volume ?? 0) - v) < v * 0.01))) ?? long,
    },
    planes: !sp.step && b ? (drawn(r) ? drawnOn(s, sp, r, size) : shapesOf(sp, r, b, cuts)) : null,
    hidden: bodiesNamed(sc).filter((x) => (sp.step ? !madeBy(x.id!, sp.step) : x.id !== r.body)).map((x) => x.ref),
    stale: stampOf(sceneOf(s.session)) !== r.stamp,
  };
}

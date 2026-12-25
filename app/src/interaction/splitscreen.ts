// The Split and key part screen (`dec_split_screen`): a mode of its own, as a drawing is (`dec_drawings`). The part is shown whole with flat cut planes that are dragged, none letting a piece grow past the largest size
// given; Cut shows the pieces. The work is kept beside the model (`Scene.splits`), never as a step of it, and is cut from the model as it was when last updated, shown from a session of its own that nothing saves.
import type { AppState, Env } from "./control/state.ts";
import { animateTo } from "./control/state.ts";
import { frame, projector } from "./camera.ts";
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
  /** a plane being dragged: where it stands now */ drag?: { axis: number; index: number; at: number };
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
  return { undo: h.cursor > 0 && own(h.commands[h.cursor - 1]!.type), redo: own((h.cursor < h.commands.length ? h.commands[h.cursor] : h.undone?.at(-1)?.c)?.type) };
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
  if (CAMERA.has(i.type)) { const next = reduce({ ...s, splitScreen: null, session: sp.view }, i, env); return { ...next, session: s.session, splitScreen: { ...sp, view: next.session } }; }
  if (i.type === "fitAll" || i.type === "home" || i.type === "resetView") return lookAt(s, env.now);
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

/** A plane dragged by `dx`, `dy` pixels: along its axis as the view shows it, and no further than lets a piece on either side stay within the largest size. */
function dragged(s: AppState, sp: SplitScreen, r: SplitRecord, i: { axis: number; index: number; dx: number; dy: number }, env: Env): AppState {
  const b = boxOf(sp, r);
  if (!b || sp.step) return s;
  const axis = i.axis as Axis, cuts = list(r.params[KEYS[axis]]), size = sizeOf(b)[axis], max = maxOf(r);
  const at = sp.drag?.axis === axis && sp.drag.index === i.index ? sp.drag.at : cuts[i.index];
  if (at === undefined) return s;
  const view = projector(s.cam, env.w, env.h);
  const centre = [0, 1, 2].map((k) => (b.min[k]! + b.max[k]!) / 2) as [number, number, number];
  centre[axis] = b.min[axis]! + at;
  const on = [...centre] as [number, number, number];
  on[axis] += 1;
  const p = view.project(centre), q = view.project(on);
  if (!p || !q) return s;
  const [ux, uy] = [q[0] - p[0], q[1] - p[1]], long = ux * ux + uy * uy;
  if (long < 1e-4) return s; // (looked at along the axis: a drag says nothing about it)
  const before = i.index ? cuts[i.index - 1]! : 0, after = cuts[i.index + 1] ?? size;
  const lo = Math.max(before + 1, after - max), hi = Math.min(after - 1, before + max);
  const to = Math.min(hi, Math.max(lo, at + (i.dx * ux + i.dy * uy) / long));
  return { ...s, splitScreen: { ...sp, drag: { axis, index: i.index, at: to } } };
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
  const write = (session: Session, cut: boolean): AppState => show({ ...s, session }, sp.id, cut, sp.panel);
  const change = (params: Record<string, number | string>, cut = !!sp.step): AppState => write(run(s.session, { type: "setSplit", id: r.id, params }), cut);
  if (i.do === "drop") {
    if (!sp.drag) return s;
    const cuts = list(r.params[KEYS[sp.drag.axis as Axis]]);
    cuts[sp.drag.index] = sp.drag.at;
    return change({ [KEYS[sp.drag.axis as Axis]]: written(cuts) });
  }
  if (i.do === "cut") return lookAt(show(s, sp.id, i.on, sp.panel), env.now);
  if (i.do === "keys") return change({ keys: i.on ? 1 : 0 });
  const b = boxOf(sp, r);
  if (i.do === "update") {
    const sc = sceneOf(s.session), now = bodiesNamed(sc).find((p) => p.id === r.body)?.bbox;
    if (!now) return say("that body is not there any more");
    const size = sizeOf(now);
    const session = run(run(s.session, { type: "updateSplit", id: r.id, from: snapshotOf(sc), stamp: stampOf(sc) }), { type: "setSplit", id: r.id, params: Object.fromEntries(KEYS.map((k, a) => [k, written(fitted(list(r.params[k]), size[a]!, maxOf(r)))])) });
    return lookAt(write(session, false), env.now);
  }
  if (!b) return s;
  const size = sizeOf(b);
  if (i.do === "max") {
    const max = typedLength(i.text);
    if (max === null || !(max >= 10)) return say("a piece size is at least 10 mm");
    return lookAt(change({ max, ...Object.fromEntries(KEYS.map((k, a) => [k, written(planned(size[a]!, max))])) }, false), env.now);
  }
  if (i.do !== "count") return s;
  const axis = i.axis as Axis, n = list(r.params[KEYS[axis]]).length + i.by;
  if (n < 0 || n > 30) return s;
  if (n < fewest(size[axis], maxOf(r))) return say("fewer cuts would make the pieces too big");
  return lookAt(change({ [KEYS[axis]]: written(even(size[axis], n)) }, false), env.now);
}

export interface SplitPanel { max: string; counts: [number, number, number]; keys: boolean; cut: boolean; pieces: number; dowels: number; error: string | null }
/** The planes over the whole part: its box, and where each cut is from the box's low side. */
export interface SplitPlanes { min: Vec3; max: Vec3; cuts: [number[], number[], number[]] }
/** What the screen shows: the panel, the planes (while the part is whole), the bodies out of view, and whether the model has changed since. */
export function splitView(s: AppState): { panel: SplitPanel; planes: SplitPlanes | null; hidden: Ref[]; stale: boolean } | null {
  const sp = s.splitScreen;
  if (!sp) return null;
  const r = recordOf(s, sp.id);
  if (!r) return null;
  const sc = sceneOf(sp.view), p = r.params;
  const cuts = KEYS.map((k) => list(p[k])) as SplitPlanes["cuts"];
  if (sp.drag) cuts[sp.drag.axis as Axis][sp.drag.index] = sp.drag.at;
  const made = sp.step ? bodiesNamed(sc).filter((x) => madeBy(x.id!, sp.step!)) : [];
  const len = Number(p.len), dia = Number(p.dia);
  // (a dowel is told by its size: two sides the width of one of the two dowels, the third its length)
  const isDowel = (size: Vec3): boolean => [[dia, 2 * len], [dia * 0.6, 2 * len * 0.67]].some(([d, l]) => { const got = [...size].sort((a, c) => a - c), want = [d!, d!, l!].sort((a, c) => a - c); return got.every((v, k) => Math.abs(v - want[k]!) < 0.1); });
  const pieces = made.filter((x) => x.bbox && !isDowel(sizeOf(x.bbox))).length;
  const b = boxOf(sp, r);
  return {
    panel: {
      max: lengthSetText(maxOf(r)), counts: cuts.map((c) => c.length) as SplitPanel["counts"], keys: Number(p.keys) === 1, cut: !!sp.step,
      pieces: sp.step ? pieces : cuts.reduce((n, c) => n * (c.length + 1), 1), dowels: made.length - pieces, error: sp.step ? sp.view.outcome.errors[sp.step] ?? null : null,
    },
    planes: !sp.step && b ? { min: [b.min[0]!, b.min[1]!, b.min[2]!], max: [b.max[0]!, b.max[1]!, b.max[2]!], cuts } : null,
    hidden: bodiesNamed(sc).filter((x) => (sp.step ? !madeBy(x.id!, sp.step) : x.id !== r.body)).map((x) => x.ref),
    stale: stampOf(sceneOf(s.session)) !== r.stamp,
  };
}

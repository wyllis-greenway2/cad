// The Split and key part screen (`dec_split_screen`): a mode of its own, as a drawing is (`dec_drawings`). Its work is kept beside the model (`Scene.splits`), never as a step of it. The pieces are cut from the model as
// it was when last updated, shown from a session of its own that nothing saves; when the model has changed since, the screen offers to update. The cuts are planned when asked and never chosen again by a rebuild.
import { plainError } from "./stepwords.ts";
import type { AppState, Env } from "./control/state.ts";
import { animateTo } from "./control/state.ts";
import { frame } from "./camera.ts";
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

export interface SplitScreen { id: string; /** the model the pieces are cut from, with the split made on it */ view: Session; /** the id of that step in the view */ step: string; panel: boolean }

/** Printer bed sizes to start from, mm: width, depth, height. */
const USUAL_SIZE: Vec3 = [220, 220, 250];
const SPREAD_MM = 20, DOWEL = { dia: 5, len: 6, clearance: 0.2 };

/** Even cuts so that no piece is longer than `limit` along each axis, and at least one in the middle of each (eight pieces to start with: a part brought here is to be taken apart), but none across a side too short to halve. */
function planCuts(size: Vec3, limit: Vec3): [string, string, string] {
  return [0, 1, 2].map((i) => {
    const n = Math.max(size[i]! >= 20 ? 2 : 1, Math.ceil(size[i]! / limit[i]! - 1e-9));
    return Array.from({ length: n - 1 }, (_, k) => Math.round(((k + 1) * size[i]! * 1000) / n) / 1000).join(";");
  }) as [string, string, string];
}
const list = (v: number | string | undefined): number[] => String(v ?? "").split(";").filter(Boolean).map(Number).filter(Number.isFinite);
const bodiesNamed = (sc: Scene) => Object.values(sc.parts).flatMap((p) => (p.kind === "body" && typeof p.id === "string" ? [p] : []));
const madeBy = (id: string, step: string): boolean => id === `x_${step}` || id.startsWith(`x_${step}.`);
const sizeOf = (b: { min: readonly number[]; max: readonly number[] }): Vec3 => [b.max[0]! - b.min[0]!, b.max[1]! - b.min[1]!, b.max[2]! - b.min[2]!];
const recordOf = (s: AppState, id: string): SplitRecord | undefined => sceneOf(s.session).splits?.find((r) => r.id === id);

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

/** The record's model with its split made on it, in a session of its own. */
function viewOf(session: Session, r: SplitRecord): { view: Session; step: string } {
  const history = newHistory(fromJSON(JSON.parse(r.from)), session.history.derive);
  const base: Session = { history, click: initialClick(), hover: undefined, outcome: session.outcomeOf(history), message: null, outcomeOf: session.outcomeOf, lagging: session.lagging, conflict: null };
  const step = nextId(history.scene, "s");
  return { step, view: run(base, { type: "addStep", step: { id: step, type: "split", parts: [], params: { ...r.params, fbody: r.body } } }) };
}

/** The view comes to where the pieces stand: worked out from the body and the record, not waited for from the kernel. */
function lookAtPieces(s: AppState, now: number): AppState {
  const sp = s.splitScreen;
  const r = sp && recordOf(s, sp.id), b = sp && bodiesNamed(sceneOf(sp.view)).find((p) => p.id === r?.body)?.bbox;
  if (!r || !b) return s;
  const size = sizeOf(b), spread = Number(r.params.spread);
  const grown = [r.params.xs, r.params.ys, r.params.zs].map((v, i) => size[i]! + list(v).length * spread);
  const centre: Vec3 = [b.min[0]! + size[0] + 20 + grown[0]! / 2, (b.min[1]! + b.max[1]!) / 2, (b.min[2]! + b.max[2]!) / 2];
  return animateTo(s, frame(s.cam, centre, Math.hypot(...grown) / 2), now);
}

const show = (s: AppState, id: string, panel = true): AppState => {
  const r = recordOf(s, id);
  return r ? { ...s, splitScreen: { id, ...viewOf(s.session, r), panel } } : { ...s, splitScreen: null };
};

/** Open the screen on the body selected (or the one there is): its split as it was left, or a new one with cuts planned for the usual bed. */
export function openSplitScreen(s: AppState, now: number): AppState {
  const sc = sceneOf(s.session), say = (message: string): AppState => ({ ...s, menu: null, session: { ...s.session, message } });
  const own = bodiesNamed(sc);
  const picked = new Set(s.session.click.selection.flatMap((r) => { const p = sc.parts[r]; return p?.kind === "body" ? [p.ref] : p?.kind === "plane" && p.origin === "body" && own.length === 1 ? [own[0]!.ref] : []; }));
  const bodies = picked.size ? own.filter((p) => picked.has(p.ref)) : own;
  const b = bodies.length === 1 ? bodies[0]! : null;
  if (!b?.bbox) return say("select the body to split");
  let session: Session = { ...s.session, click: { ...s.session.click, selection: [] }, hover: undefined, message: null };
  const kept = sc.splits?.find((r) => r.body === b.id);
  let id = kept?.id;
  if (kept && !list(kept.params.xs).length && !list(kept.params.ys).length && !list(kept.params.zs).length) { // (one left with no cut at all starts again)
    const [xs, ys, zs] = planCuts(sizeOf(b.bbox), [Number(kept.params.w), Number(kept.params.d), Number(kept.params.h)]);
    session = run(session, { type: "setSplit", id: kept.id, params: { xs, ys, zs } });
  }
  if (!id) {
    let n = 1;
    while (sc.splits?.some((r) => r.id === `split${n}`)) n++;
    id = `split${n}`;
    const [xs, ys, zs] = planCuts(sizeOf(b.bbox), USUAL_SIZE);
    session = run(session, { type: "addSplit", split: { id, body: b.id!, params: { xs, ys, zs, w: USUAL_SIZE[0], d: USUAL_SIZE[1], h: USUAL_SIZE[2], spread: SPREAD_MM, keys: 1, ...DOWEL }, from: snapshotOf(sc), stamp: stampOf(sc) } });
  }
  return lookAtPieces(show({ ...s, session, menu: null, op: null, tool: null, repeat: null, picking: null, awaiting: null, panel: null, drag: null, sketchOn: null, stepSel: null, stepEdit: null, gizmoHover: null, hoverPoint: null }, id), now);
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
  const history = { ...sp.view.history, scene: at, snapshots: sp.view.history.snapshots.map((x, i) => (i === sp.view.history.cursor ? at : x)) };
  return { ...s, splitScreen: { ...sp, view: { ...sp.view, history, outcome: sp.view.outcomeOf(history) } } };
}

/** Looking about: done on the screen's own model, so the view turns about what is seen. */
const CAMERA = new Set<Intent["type"]>(["orbit", "dragEnd", "pan", "walk", "swivel", "turn", "zoom", "look", "standardView"]);

/** Everything that comes in while the screen is open: nothing of the model is picked or changed from here. */
export function whileSplitting(s: AppState, i: Intent, env: Env, reduce: (s: AppState, i: Intent, env: Env) => AppState): AppState {
  const sp = s.splitScreen!;
  if (CAMERA.has(i.type)) { const next = reduce({ ...s, splitScreen: null, session: sp.view }, i, env); return { ...next, session: s.session, splitScreen: { ...sp, view: next.session } }; }
  if (i.type === "fitAll" || i.type === "home" || i.type === "resetView") return lookAtPieces(s, env.now);
  if (i.type === "undo" || i.type === "redo" || (i.type === "runAction" && (i.id === "undo" || i.id === "redo"))) {
    const which = i.type === "runAction" ? (i.id as "undo" | "redo") : i.type;
    if (!splitCanStep(s)[which]) return s;
    return show(reduce({ ...s, splitScreen: null }, i, env), sp.id, sp.panel);
  }
  if (i.type === "save" || i.type === "open" || i.type === "cancelWork" || i.type === "fieldFocus") return { ...reduce({ ...s, splitScreen: null }, i, env), splitScreen: sp };
  return s;
}

const pieceRefs = (sc: Scene, step: string): Ref[] => bodiesNamed(sc).filter((p) => madeBy(p.id!, step)).map((p) => p.ref);
/** What Export writes while the screen is open: the pieces and dowels. */
export const splitExport = (sp: SplitScreen): Session => ({ ...sp.view, click: { ...sp.view.click, selection: pieceRefs(sceneOf(sp.view), sp.step) } });

/** What is typed or pressed in the screen. */
export function doSplitScreen(s: AppState, i: Extract<Intent, { type: "splitScreen" }>, now: number): AppState {
  const sp = s.splitScreen;
  if (!sp) return s;
  if (i.do === "back") return { ...s, splitScreen: null, session: { ...s.session, message: null } };
  if (i.do === "panel" || i.do === "hide") return { ...s, splitScreen: { ...sp, panel: i.do === "panel" && !sp.panel } };
  const r = recordOf(s, sp.id);
  if (!r) return { ...s, splitScreen: null };
  const say = (message: string): AppState => ({ ...s, session: { ...s.session, message } });
  const apply = (session: Session): AppState => lookAtPieces(show({ ...s, session }, sp.id, sp.panel), now);
  if (i.do === "update") {
    const sc = sceneOf(s.session);
    if (!bodiesNamed(sc).some((p) => p.id === r.body)) return say("that body is not there any more");
    return apply(run(s.session, { type: "updateSplit", id: r.id, from: snapshotOf(sc), stamp: stampOf(sc) }));
  }
  const change = (params: Record<string, number | string>): AppState => apply(run(s.session, { type: "setSplit", id: r.id, params }));
  const b = bodiesNamed(sceneOf(sp.view)).find((p) => p.id === r.body)?.bbox;
  if (!b) return s;
  const size = sizeOf(b), limit: [number, number, number] = [Number(r.params.w), Number(r.params.d), Number(r.params.h)];
  if (i.do === "replan") { const [xs, ys, zs] = planCuts(size, limit); return change({ xs, ys, zs }); }
  if (i.do !== "apply") return s;
  // what was typed, all at once: a size that changed plans its axis again, unless its cuts were typed too
  const params: Record<string, number | string> = { keys: i.keys ? 1 : 0 };
  if (i.spread !== null) { const v = typedLength(i.spread); if (v !== null && v >= 0) params.spread = v; }
  for (const [axis, text] of i.size.entries()) {
    if (text === null) continue;
    const v = typedLength(text);
    if (v === null || !(v >= 10)) return say("a piece size is at least 10 mm");
    limit[axis as 0 | 1 | 2] = v;
  }
  const planned = planCuts(size, limit);
  for (const [axis, key] of (["xs", "ys", "zs"] as const).entries()) {
    const typed = i.cuts[axis] ?? null;
    if (typed === null) { if (i.size[axis] != null) params[key] = planned[axis]!; continue; }
    const at = typed.split(/[;,]?\s+|;|,\s*/).filter(Boolean).map(typedLength);
    if (at.some((v) => v === null)) return say("type the places of the cuts, with spaces between");
    params[key] = (at as number[]).join(";");
  }
  return change({ ...params, w: limit[0], d: limit[1], h: limit[2] });
}

export interface SplitPanel {
  size: [string, string, string]; cuts: [string, string, string]; spread: string; keys: boolean;
  pieces: number; dowels: number; tooBig: number; error: string | null;
}
/** What the screen's panel says, the bodies out of view (all but the pieces and dowels), and whether the model has changed since the pieces were cut. */
export function splitView(s: AppState): { panel: SplitPanel; hidden: Ref[]; stale: boolean } | null {
  const sp = s.splitScreen;
  if (!sp) return null;
  const r = recordOf(s, sp.id);
  if (!r) return null;
  const sc = sceneOf(sp.view), p = r.params;
  const limit = [Number(p.w), Number(p.d), Number(p.h)];
  const made = bodiesNamed(sc).filter((x) => madeBy(x.id!, sp.step));
  const len = Number(p.len), dia = Number(p.dia);
  // (a dowel is told by its size: two sides the width of one of the two dowels, the third its length)
  const isDowel = (size: Vec3): boolean => [[dia, 2 * len], [dia * 0.6, 2 * len * 0.67]].some(([d, l]) => { const got = [...size].sort((a, c) => a - c), want = [d!, d!, l!].sort((a, c) => a - c); return got.every((v, k) => Math.abs(v - want[k]!) < 0.1); });
  const pieces = made.filter((x) => x.bbox && !isDowel(sizeOf(x.bbox)));
  const cuts = [p.xs, p.ys, p.zs].map((v) => list(v).map(lengthSetText).join(" ")) as SplitPanel["cuts"];
  return {
    panel: {
      size: limit.map(lengthSetText) as SplitPanel["size"], cuts, spread: lengthSetText(Number(p.spread)), keys: Number(p.keys) === 1,
      pieces: pieces.length, dowels: made.length - pieces.length, tooBig: pieces.filter((x) => sizeOf(x.bbox!).some((v, i) => v > limit[i]! + 0.01)).length,
      error: plainError(sp.view.outcome.errors[sp.step]) ?? null,
    },
    hidden: bodiesNamed(sc).filter((x) => !madeBy(x.id!, sp.step)).map((x) => x.ref),
    stale: stampOf(sceneOf(s.session)) !== r.stamp,
  };
}

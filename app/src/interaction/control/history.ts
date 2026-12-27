// The History panel's own actions (`dec_history_navigation`, `in_489`, `in_498`): go to a step, open the numbers of a step, change one of them.
import { scene as sceneOf, run, goToCursor, clearSelection, toggleInserting } from "../session.ts";
import type { AppState } from "./state.ts";
import { withSession } from "./state.ts";
import { sketchesOfStep, sourcesOf } from "../../operation/ownership.ts";
import { figureRefs, splitRefs, stepWay, againstWay, formulaGoesWithStep } from "../../operation/scene.ts";
import type { Ref } from "../../shared/ref.ts";
import { movesSteps, cursorOfList, standsAsList } from "../../operation/history.ts";
import { stepLabel, panelOf, cutMates } from "../panels.ts";
import { ZERO_DISTANCE } from "../operations.ts";

/** No point of the history shows the list down to this step: a step was moved across that place later (`dec_feature_history_rows`). */
const NOT_A_PLACE = -2;
/**
 * The cursor of the history for a step: after it was made and after everything done since that made no other step. -1 when there is no such step.
 * In a history in which steps were moved in the list (`moveSteps`, `dec_feature_history_rows`, after review) the order of the list is no longer the order of the commands, and the bar is put where the list
 * says: at the point at which the model is made of the steps down to this row, in the list's order, and nothing else (`cursorOfList`). Where the model never stood so (the row was moved across later, or a row
 * was moved across it) there is no such point, `NOT_A_PLACE`: it is said, and nothing else is shown in its place. A history with no move in it is gone through as it always was.
 */
function cursorOfStep(s: AppState, id: string, before = false): number {
  const h = s.session.history;
  const k = h.commands.some(movesSteps) ? (h.snapshots[h.commands.length] ?? h.scene).steps.findIndex((x) => x.id === id) : -1; // (a step that is not in the list at the end, taken out later, is found as before)
  if (k >= 0) {
    if (!before) { const at = cursorOfList(h, k + cutMates(h.snapshots[h.commands.length] ?? h.scene, id).length /* (the row of a Cut of the Fastener tool is all its steps) */); return at < 0 ? NOT_A_PLACE : at; }
    // just before the step: the point before the command that made it, when the model there is the rows above this one (its sketch is there); else the latest point with just the rows above it
    const first = h.snapshots.findIndex((sc) => sc.steps.some((x) => x.id === id));
    if (first > 0 && (h.snapshots[first - 1] ?? h.base).steps.length === k && standsAsList(h, first - 1)) return first - 1;
    const at = cursorOfList(h, k);
    return at < 0 ? NOT_A_PLACE : at;
  }
  const makesStep = (c: { type: string; commands?: unknown[] }): boolean => c.type === "addStep" || (c.type === "batch" && (c.commands as { type: string }[]).some((x) => makesStep(x)));
  for (let i = 0; i <= h.commands.length; i++) if ((h.snapshots[i] ?? h.base).steps.some((x) => x.id === id)) {
    // the step as it is now, with what was changed about it since (its numbers set again, a constraint added): up to where the next step is made (`in_1993`: gone to at the point it was first made, the last step
    // lost the change of its numbers and stood as an earlier step for good)
    if (before) return Math.max(0, i - 1); // (just before the command that makes it: what it is made from is there, the step is not)
    let at = i;
    while (at < h.commands.length && !makesStep(h.commands[at] as never)) at++;
    return at;
  }
  return -1;
}

/**
 * Whether a step is opened at the end and not at the point it was made. That is so for a step no point of the history shows the list down to (steps were moved since, `NOT_A_PLACE`), and for one that was
 * changed again after later steps were made (`in_2021`, `in_2022`): a number of it set at the end, a formula tied to it, a face of its body pulled. Those are later commands: gone to at the
 * point it was made, the step would stand without them, and a change made there would be undone by them when the later steps are made again. Such a step is opened at the end instead, as it is now.
 */
export function stepChangedLater(s: AppState, id: string): boolean {
  const h = s.session.history;
  const at = cursorOfStep(s, id);
  if (at === NOT_A_PLACE) return true; // (steps were moved in the list and no point of the history shows it down to this step: it is opened at the end, on the model as it is now, as a step changed later is, `dec_feature_history_rows`)
  if (at < 0) return false;
  // (and the sketches the step is made from, `in_2689`, `sw-rolled-back-edit-shows-old-length`: a dimension of its sketch set after later steps were made is a later command too, so the step gone back to stood at the old
  // length while its sketch said the new one. Only the step's own figure counts: the ends, centres and radii of the lines and circles it is made of, to a thousandth of a micron, and the value and lock of the constraints
  // that were on them when the step was made. A circle, a line or a constraint added elsewhere in the same sketch since is no change of this step: it is gone back to as before, `dec_history_navigation`.)
  const round = (_k: string, v: unknown): unknown => (typeof v === "number" ? Math.round(v * 1e6) / 1e6 : v);
  const pick = (i: number) => {
    const sc = h.snapshots[i] ?? h.base, st = sc.steps.find((x) => x.id === id);
    if (!st) return null;
    const ks = new Set(sketchesOfStep(sc, st));
    // the drawn curves of the step's figures: a side itself, the curve a piece was cut from (its name says, there or not), the sides of a face; and the curves its own copies were cut from (`params.used`)
    const curves = new Set<Ref>();
    const take = (r: Ref, deep = 0): void => {
      const src = r.includes("@") ? sourcesOf(sc, r) : [];
      if (src.length) { for (const q of src) if (q !== r && deep < 4) take(q, deep + 1); else curves.add(q); return; }
      const p = sc.parts[r];
      if (p?.kind === "face") { if (deep < 4) for (const q of p.disk ? [p.disk] : p.loop) if (q !== r) take(q, deep + 1); return; }
      if (p && (p.kind === "line" || p.kind === "circle") && p.origin === "drawn" && !p.derived && !!p.sketch && ks.has(p.sketch)) curves.add(r);
    };
    if (ks.size) for (const r of [...figureRefs(st), ...(typeof st.params.used === "string" ? (splitRefs(st.params.used) as Ref[]) : [])]) take(r);
    const at = (r: Ref | undefined): unknown => { const c = r ? sc.parts[r] : undefined; return c?.kind === "corner" ? c.at : null; };
    const touch = new Set<string>(), shape: unknown[] = [];
    for (const r of [...curves].sort()) {
      const p = sc.parts[r];
      if (p?.kind === "line") { for (const q of [p.a, p.b, p.center]) if (q) touch.add(q); shape.push([r, at(p.a), at(p.b), at(p.center)]); }
      else if (p?.kind === "circle") { touch.add(p.center); shape.push([r, at(p.center), p.radius]); }
      else continue;
      touch.add(r);
    }
    return { sc, touch, own: JSON.stringify([st.params, st.parts, st.links ?? null, shape], round) };
  };
  const [then, now] = [pick(at), pick(h.commands.length)];
  if (then === null || now === null) return false;
  if (then.own !== now.own) return true;
  // (the constraints that were on the figure then and are still there: one added since moved the figure or changed nothing of it, one taken away since let it stand where it was)
  const ids = new Set(then.sc.relations.filter((r) => r.parts.some((q) => then.touch.has(q))).map((r) => r.id));
  const held = (sc: typeof then.sc, both: Set<string>): string => JSON.stringify(sc.relations.filter((r) => both.has(r.id)).map((r) => [r.id, r.value ?? null, r.locked ?? null]).sort((x, y) => String(x[0]).localeCompare(String(y[0]))), round);
  const both = new Set(now.sc.relations.filter((r) => ids.has(r.id)).map((r) => r.id));
  return held(then.sc, both) !== held(now.sc, both);
}
/** What is said when the bar of the History list cannot be put at a step because steps were moved in the list since (`dec_feature_history_rows`, after review). */
export const notAPlace = (name: string): string => `the model cannot be shown as it was down to ${name}: steps were moved in the list since, and it never stood in this order that far. The pencil of a step opens it on the model as it is now`;
/** Back to the end of the history: the model as it is, and what is made is added there. */
export function doStepEnd(s: AppState): AppState {
  const h = s.session.history;
  if (h.cursor >= h.commands.length) return s;
  const gone = goToCursor(s.session, h.commands.length);
  return withSession({ ...s, menu: null, op: null, tool: null, drag: null, stepEdit: null }, { ...clearSelection(gone.history.inserting ? toggleInserting(gone) : gone), message: gone.message }); // (what the return has to say, `looksSaid`, stays)
}

/** Go to a step: the model is shown as it was when the step had been made; the steps after it stay (faded in the list) and can be gone back to. */
export function doStepGo(s: AppState, id: string, before = false, start = false): AppState {
  if (s.repeat) return { ...s, menu: null, session: { ...s.session, message: "apply or cancel the repeat that is open first" } };
  const at = start ? 0 : cursorOfStep(s, id, before);
  if (at === NOT_A_PLACE) { // (said, and the model stays as it is shown: no other point is shown in its place)
    const end = s.session.history.snapshots[s.session.history.commands.length] ?? sceneOf(s.session), st = end.steps.find((x) => x.id === id);
    // (named as its row of the list names it, "Body 1 · Extrude 10 mm" for a step that made one body: the message is read beside the list, and another name there is another step to the reader, `in_2740`)
    const row = panelOf("history", sceneOf(s.session), [], {}, null, s.session.history, null)?.rows.find((r) => r.id === id && !r.child);
    return { ...s, menu: null, session: { ...s.session, message: notAPlace(row?.label ?? (st ? end.names?.[st.id] ?? stepLabel(st) : "this step")) } };
  }
  if (at < 0) return s;
  // (gone to an earlier step from the list: what is made there is put in at that point and the later steps are made again, `in_1989`; there is no Insert here button to ask for it)
  const gone = goToCursor(s.session, at);
  const moved = clearSelection(gone.history.cursor < gone.history.commands.length && !gone.history.inserting ? toggleInserting(gone) : gone);
  return withSession({ ...s, menu: null, op: null, tool: null, drag: null, stepEdit: null }, moved);
}

/** Change one number of a step: the command `setStepParams`; the model is made again from there and one undo takes it back. At the last step, or at an earlier step gone to from the list (`in_1992`): there the change goes in at that point and the later steps are made again on it. */
export function doStepSet(s: AppState, id: string, key: string, value: number): AppState {
  const h = s.session.history;
  if (h.cursor < h.commands.length && !h.inserting) return { ...s, session: { ...s.session, message: "steps are undone: redo, or go to a step, to change numbers" } }; // (at a step gone to from the list the change goes in there and the later steps are made again, `in_1992`)
  if (!Number.isFinite(value)) return s;
  const step = sceneOf(s.session).steps.find((x) => x.id === id);
  const kept = step ? value * stepWay(step, key) : value; // (the box shows the number as the row does, without the way it goes: a pocket's depth typed deeper stays a pocket, `in_3017`)
  if (!step || (Number(step.params[key]) === kept && !step.links?.[key])) return s;
  if (key === "depth" && (step.type === "extrude" || step.type === "pushPull") && Math.abs(value) < 1e-9) return { ...s, session: { ...s.session, message: `nothing is made: ${ZERO_DISTANCE}` } }; // (refused as the same 0 typed at the arrow is: an extrusion whose sketch was deleted has only this box)
  return withSession({ ...s, menu: null }, run(s.session, { type: "setStepParams", id, params: { [key]: kept } }, { typed: [key] }));
}
export { againstWay };

/** Tie one number of a step to a formula of named parameters (`dec_named_parameters`): the command `linkParam`, at the last step only. */
export function doStepLink(s: AppState, id: string, key: string, expr: string): AppState {
  const h = s.session.history;
  if (h.cursor < h.commands.length && !h.inserting) return { ...s, session: { ...s.session, message: "steps are undone: redo, or go to a step, to change numbers" } }; // (at a step gone to from the list the change goes in there and the later steps are made again, `in_1992`)
  // (a name typed in a box that shows the number without the way it goes is that number the same way, as a plain number typed there is, `doStepSet`: the formula is kept with its sign, and shown so)
  const st = sceneOf(s.session).steps.find((x) => x.id === id);
  if (st && formulaGoesWithStep(st, key)) expr = againstWay(expr); // (the box shows the formula without the way too, `formulaShown`: the second name typed there is taken as the first was)
  const made = run(s.session, { type: "linkParam", id, key, expr });
  if (!made.message || h.cursor >= h.commands.length) return withSession({ ...s, menu: null }, made);
  // (at an earlier step gone to, a parameter added since is not there yet and the name was refused: all steps see the parameters as they are now, `dec_named_parameters`, so the link is put on at the end of the history, after
  // the command that made the parameter, `in_2689`, `f360-param-made-after-step-refused`; a name the end does not have either is refused as it was)
  const end = run(goToCursor(s.session, h.commands.length), { type: "linkParam", id, key, expr });
  return withSession({ ...s, menu: null }, end.message ? made : { ...end, click: s.session.click });
}
/** Give a parameter a formula (or make it), or take it away (`dec_named_parameters`). */
export function doParamSet(s: AppState, name: string, expr: string, as?: "in" | "length"): AppState {
  const h = s.session.history;
  if (h.cursor < h.commands.length) return { ...s, session: { ...s.session, message: "go to the last step to change parameters" } };
  const was = sceneOf(s.session);
  if (was.parameters?.[name] === expr.trim().replace(/^=/, "") && (as === undefined || (as === "in") === !!was.paramInches?.includes(name))) return s;
  // (a dimension of a sketch that follows a parameter: the steps made from that sketch are watched, and a size they cannot take is refused, as the same number typed into the dimension's bubble is, `dec_named_parameters`
  // Built point 3; review: the change was kept and the step after left in error. A step's own tied number is as its pencil: the change stays and the step that cannot be made says so.)
  const sketchFollows = sceneOf(s.session).relations.some((r) => r.link !== undefined);
  return withSession({ ...s, menu: null }, run(s.session, { type: "setParameter", name, expr, ...(as ? { as } : {}) }, sketchFollows ? { watchAll: true } : {}));
}
export function doParamRemove(s: AppState, name: string): AppState {
  const h = s.session.history;
  if (h.cursor < h.commands.length) return { ...s, session: { ...s.session, message: "go to the last step to change parameters" } };
  return withSession({ ...s, menu: null }, run(s.session, { type: "removeParameter", name }));
}

/** Insert here, on or off (`dec_insert_step`): what is made while it is on goes in at the step the cursor is at, and the steps after it are made again. Only before the last step. */
export function doStepInsert(s: AppState): AppState {
  const h = s.session.history;
  if (h.cursor >= h.commands.length) return { ...s, session: { ...s.session, message: "go to an earlier step first: a step made at the end is added there" } };
  if (s.repeat || s.op || s.tool) return { ...s, session: { ...s.session, message: "finish what is open first" } };
  return withSession({ ...s, menu: null }, toggleInserting(s.session));
}

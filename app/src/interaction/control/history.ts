// The History panel's own actions (`dec_history_navigation`, `in_489`, `in_498`): go to a step, open the numbers of a step, change one of them.
import { scene as sceneOf, run, goToCursor, clearSelection, toggleInserting } from "../session.ts";
import type { AppState } from "./state.ts";
import { withSession } from "./state.ts";
import { sketchesOfStep } from "../../operation/ownership.ts";

/** The cursor of the history for a step: after it was made and after everything done since that made no other step. -1 when there is no such step. */
function cursorOfStep(s: AppState, id: string, before = false): number {
  const h = s.session.history;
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
 * Whether a step was changed again after later steps were made (`in_2021`, `in_2022`): a number of it set at the end, a formula tied to it, a face of its body pulled. Those are later commands: gone to at the
 * point it was made, the step would stand without them, and a change made there would be undone by them when the later steps are made again. Such a step is opened at the end instead, as it is now.
 */
export function stepChangedLater(s: AppState, id: string): boolean {
  const h = s.session.history;
  const at = cursorOfStep(s, id);
  if (at < 0) return false;
  // (and the sketches the step is made from, `in_2689`, `sw-rolled-back-edit-shows-old-length`: a dimension of its sketch set after later steps were made is a later command too, so the step gone back to stood at the old
  // length while its sketch said the new one. What is drawn in them, to a thousandth of a micron, and the constraints on it.)
  const round = (_k: string, v: unknown): unknown => (typeof v === "number" ? Math.round(v * 1e6) / 1e6 : v);
  const pick = (i: number) => {
    const sc = h.snapshots[i] ?? h.base, st = sc.steps.find((x) => x.id === id);
    if (!st) return null;
    const ks = new Set(sketchesOfStep(sc, st));
    const drawn = ks.size ? Object.values(sc.parts).filter((p) => p.origin === "drawn" && p.kind !== "plane" && !!(p as { sketch?: string }).sketch && ks.has((p as { sketch?: string }).sketch!)) : [];
    const refs = new Set<string>(drawn.map((p) => p.ref));
    const shape = drawn.filter((p) => (p.kind === "corner" || p.kind === "circle") && !p.derived).map((p) => [p.ref, p.kind === "corner" ? p.at : p.kind === "circle" ? p.radius : null]);
    const held = sc.relations.filter((r) => r.parts.some((q) => refs.has(q))).map((r) => [r.id, r.kind, r.value ?? null, r.locked ?? null]);
    return JSON.stringify([st.params, st.parts, st.links ?? null, shape, held], round);
  };
  const [then, now] = [pick(at), pick(h.commands.length)];
  return then !== null && now !== null && then !== now;
}
/** Back to the end of the history: the model as it is, and what is made is added there. */
export function doStepEnd(s: AppState): AppState {
  const h = s.session.history;
  if (h.cursor >= h.commands.length) return s;
  const gone = goToCursor(s.session, h.commands.length);
  return withSession({ ...s, menu: null, op: null, tool: null, drag: null, stepEdit: null }, clearSelection(gone.history.inserting ? toggleInserting(gone) : gone));
}

/** Go to a step: the model is shown as it was when the step had been made; the steps after it stay (faded in the list) and can be gone back to. */
export function doStepGo(s: AppState, id: string, before = false, start = false): AppState {
  if (s.repeat) return { ...s, menu: null, session: { ...s.session, message: "apply or cancel the repeat that is open first" } };
  const at = start ? 0 : cursorOfStep(s, id, before);
  if (at < 0) return s;
  // (gone to an earlier step from the list: what is made there is put in at that point and the later steps are made again, `in_1989`; there is no Insert here button to ask for it)
  const gone = goToCursor(s.session, at);
  const moved = clearSelection(gone.history.cursor < gone.history.commands.length && !gone.history.inserting ? toggleInserting(gone) : gone);
  return withSession({ ...s, menu: null, op: null, tool: null, drag: null, stepEdit: null }, moved);
}

/** Open the numbers of a step, or close them. */
export const doStepEdit = (s: AppState, id: string | null): AppState => ({ ...s, stepEdit: id === s.stepEdit ? null : id });

/** Change one number of a step: the command `setStepParams`; the model is made again from there and one undo takes it back. At the last step, or at an earlier step gone to from the list (`in_1992`): there the change goes in at that point and the later steps are made again on it. */
export function doStepSet(s: AppState, id: string, key: string, value: number): AppState {
  const h = s.session.history;
  if (h.cursor < h.commands.length && !h.inserting) return { ...s, session: { ...s.session, message: "these steps were undone: redo, or go to a step in the list, to change numbers" } }; // (at a step gone to from the list the change goes in there and the later steps are made again, `in_1992`)
  if (!Number.isFinite(value)) return s;
  const step = sceneOf(s.session).steps.find((x) => x.id === id);
  if (!step || (Number(step.params[key]) === value && !step.links?.[key])) return s;
  return withSession({ ...s, menu: null }, run(s.session, { type: "setStepParams", id, params: { [key]: value } }));
}

/** Tie one number of a step to a formula of named parameters (`dec_named_parameters`): the command `linkParam`, at the last step only. */
export function doStepLink(s: AppState, id: string, key: string, expr: string): AppState {
  const h = s.session.history;
  if (h.cursor < h.commands.length && !h.inserting) return { ...s, session: { ...s.session, message: "these steps were undone: redo, or go to a step in the list, to change numbers" } }; // (at a step gone to from the list the change goes in there and the later steps are made again, `in_1992`)
  const made = run(s.session, { type: "linkParam", id, key, expr });
  if (!made.message || h.cursor >= h.commands.length) return withSession({ ...s, menu: null }, made);
  // (at an earlier step gone to, a parameter added since is not there yet and the name was refused: all steps see the parameters as they are now, `dec_named_parameters`, so the link is put on at the end of the history, after
  // the command that made the parameter, `in_2689`, `f360-param-made-after-step-refused`; a name the end does not have either is refused as it was)
  const end = run(goToCursor(s.session, h.commands.length), { type: "linkParam", id, key, expr });
  return withSession({ ...s, menu: null }, end.message ? made : { ...end, click: s.session.click });
}
/** Give a parameter a formula (or make it), or take it away (`dec_named_parameters`). */
export function doParamSet(s: AppState, name: string, expr: string): AppState {
  const h = s.session.history;
  if (h.cursor < h.commands.length) return { ...s, session: { ...s.session, message: "go to the last step to change parameters" } };
  if (sceneOf(s.session).parameters?.[name] === expr.trim().replace(/^=/, "")) return s;
  return withSession({ ...s, menu: null }, run(s.session, { type: "setParameter", name, expr }));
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

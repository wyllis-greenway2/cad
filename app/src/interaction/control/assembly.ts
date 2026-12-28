// The assembly aids of the alignment menu (`dec_feature_assembly_aids`, `in_2704`: "lets build any assembly stuff we need but not overlapp, it should probably just extend alignment/assembly tool menu we already
// have"): the list of mates, Isolate, the exploded view and a screw put into its hole. Isolate and the exploded view are chosen in the ring's View group (`in_3093`), the rest in Move beside Align; none does anything until it is chosen.
import { hiddenRefsOf } from "../../operation/commands.ts";
import type { Ref } from "../../shared/ref.ts";
import { add, scale, sub } from "../../math/vec.ts";
import type { Intent } from "../../shared/input.ts";
import { settings } from "../../shared/settings.ts";
import { hoverOn, run, scene as sceneOf, selection as selectionOf } from "../session.ts";
import { refusal } from "../actions.ts";
import { bodyUnder, drawnApart, drawnMiddle, explodeMoves, whyNoExplode } from "../explode.ts";
import type { ExplodeKept, Moves } from "../explode.ts";
import { dragTo, hitHandle, placeHandles, startDrag } from "../gizmo.ts";
import { projector } from "../camera.ts";
import type { Env } from "./state.ts";
import { screwInCommand } from "../screwin.ts";
import { explodeCommand, reassembleCommand } from "../explosion.ts";
import { movedAlone, openExplosion } from "../../operation/explosion.ts";
import type { Command } from "../../operation/commands.ts";
import type { Notice } from "../notice.ts";
import type { AppState } from "./state.ts";
import { withSession } from "./state.ts";
import { bodyRefs, doHideBodies, selectedBodies } from "./bodies.ts";

export const REASSEMBLE_ID = "assembly:reassemble", ROOM_ID = "assembly:room";
export const MATES_ID = "assembly:mates", ISOLATE_ID = "assembly:isolate", EXPLODE_ID = "assembly:explode", SCREW_ID = "assembly:screw", INSERT_ID = "assembly:insert";

/** The bodies Isolate hid that are still hidden: while there are any, the model is isolated and the same button shows them again. (One shown again by its eye, or by an undo, is no longer of them.) */
export const isolatedNow = (s: AppState): Ref[] => { const hidden = hiddenRefsOf(sceneOf(s.session)); return s.isolated.filter((r) => hidden.includes(r)); };

/** The bodies in view that are not of the selection: the ones Isolate hides. */
const othersOf = (sc: ReturnType<typeof sceneOf>, sel: readonly Ref[]): Ref[] => { const keep = selectedBodies(sc, sel), hidden = hiddenRefsOf(sc); return bodyRefs(sc).filter((r) => !keep.includes(r) && !hidden.includes(r)); };
/** Why Isolate has nothing to do, or null: it needs a body selected (or a face or an edge of one) and another body in view to hide. */
export const whyNoIsolate = (sc: ReturnType<typeof sceneOf>, sel: readonly Ref[]): string | null => (othersOf(sc, []).length < 2 ? "there is no other body in view to hide" : !selectedBodies(sc, sel).length ? "select the bodies to keep in view" : !othersOf(sc, sel).length ? "there is no other body in view to hide" : null);
/**
 * Isolate (`dec_hidden_bodies` applied to every body but the selection): the bodies selected, or the bodies their selected faces and edges are of, stay in view and every other body that is shown is hidden, by
 * the one hiding the app has (so the eye of each row, and View, Show hidden bodies, still work). Chosen again it shows exactly the bodies it hid: a body that was hidden before stays hidden.
 */
export function doIsolate(s: AppState): AppState {
  const back = isolatedNow(s);
  if (back.length) return { ...doHideBodies(s.op?.made ? { ...s, op: null, drag: null } : s, back, false), isolated: [] }; // (a step an open operation has already made is kept and the operation put away: it would take back the showing, not its step, at its next change)
  const sc = sceneOf(s.session);
  const why = whyNoIsolate(sc, selectionOf(s.session));
  if (why) return { ...s, menu: null, session: { ...s.session, message: why } };
  const others = othersOf(sc, selectionOf(s.session));
  const done = doHideBodies(s, others, true);
  return { ...done, isolated: others, session: { ...done.session, message: others.length === 1 ? "isolated: 1 other body is hidden. Exit isolate, where Isolate was, shows it again" : `isolated: ${others.length} other bodies are hidden. Exit isolate, where Isolate was, shows them again` } };
}

/** How the view was left, or how it opens when it never was. */
const keptOf = (s: AppState): ExplodeKept => s.explodeKept ?? { amount: settings.assembly.explodeStart, moves: {} };

/** The exploded view switched on (as it was left) or off. It is a state of the view: the model is not changed, and nothing is selected while it is on. */
/** The bodies on their way back from how `s` draws them apart (null when it does not). */
export const goingBack = (s: AppState): AppState["explodeOut"] => (s.exploded === null ? null : { amount: s.exploded, moves: explodeMoves(s.explodeKept), from: s.explodeIn?.k ?? 1, t0: -1, k: 0 });

export function doExplode(s: AppState): AppState {
  const off = { menu: null, explodePicks: [], explodeSteps: { back: [], forth: [] }, explodeDrag: null, explodeIn: null, gizmoHover: null };
  if (s.exploded !== null) return { ...s, ...off, exploded: null, explodeOut: goingBack(s), session: { ...s.session, message: null } };
  const why = s.op || s.tool || s.repeat || s.sketchOn || s.motion ? "finish what is open first: the exploded view is for looking at the model as it is" : whyNoExplode(sceneOf(s.session));
  if (why) return { ...s, menu: null, session: { ...s.session, message: why } };
  return { ...s, ...off, exploded: keptOf(s).amount, explodeIn: { t0: -1, k: 0 }, explodeOut: null, awaiting: null, session: { ...hoverOn(s.session, undefined), click: { ...s.session.click, selection: [] }, message: "exploded view (the model is unchanged): click a body to move it, Esc closes it" } };
}

/** The slider of the exploded view. */
export function doExplodeAt(s: AppState, amount: number): AppState {
  if (s.exploded === null) return s;
  const at = Math.min(settings.assembly.explodeMax, Math.max(0, Number.isFinite(amount) ? amount : 0));
  return { ...s, exploded: at, explodeIn: null /* (the slider is followed at once) */, explodeKept: { ...keptOf(s), amount: at } };
}

/** Apply on the bar (`in_3890`): the bodies are really moved to where they are drawn, by one step of the History, and the view is left. `explosion.ts`. */
export function doExplodeApply(s: AppState): AppState {
  if (s.exploded === null) return s;
  const say = (message: string): AppState => ({ ...s, menu: null, session: { ...s.session, message } });
  const sc = sceneOf(s.session);
  if (openExplosion(sc)) return say("reassemble first: the bodies are already apart");
  const command = explodeCommand(sc, drawnApart(sc, s.session.outcome, s.exploded, explodeMoves(s.explodeKept)));
  if (!command) return say("slide the bodies apart first");
  const done = run(s.session, command);
  if (sceneOf(done).steps.length === sc.steps.length) return withSession({ ...s, menu: null }, done); // (refused: what `run` said is said)
  return withSession({ ...s, menu: null, exploded: null, explodeIn: null, explodeOut: null, explodePicks: [], explodeSteps: { back: [], forth: [] }, explodeDrag: null, gizmoHover: null }, { ...done, message: done.message ?? "the bodies are now really apart: Reassemble puts them back" });
}

/** Reassemble: the bodies of the open explosion are moved back by as much as they were moved apart. */
export function doReassemble(s: AppState): AppState {
  const say = (message: string): AppState => ({ ...s, menu: null, session: { ...s.session, message } });
  if (s.op || s.tool || s.repeat || s.sketchOn || s.motion) return say("finish what is open first, then reassemble");
  const sc = sceneOf(s.session), made = reassembleCommand(sc);
  if (!made) return say("nothing is apart to reassemble");
  const done = run(s.session, made.command);
  if (sceneOf(done).steps.length === sc.steps.length) return withSession({ ...s, menu: null }, done);
  const left = made.left.length ? "reassembled: bodies made while apart that belong to no other body stayed where they are" : "reassembled";
  return withSession({ ...s, menu: null }, { ...done, message: done.message ?? left });
}

/** The steps of the command last done. */
const lastSteps = (s: AppState): string[] => {
  const of = (c: Command): string[] => (c.type === "addStep" ? [c.step.id] : c.type === "batch" ? c.commands.flatMap(of) : []);
  const h = s.session.history, last = h.commands[h.cursor - 1];
  return last ? of(last) : [];
};
/** What the bottom line says when a body of an explosion was just moved or turned on its own: it will not be where it was after Reassemble. A move can be counted as part of the explosion; a turn cannot. */
export function apartNote(s: AppState): Notice | null {
  if (s.tool || s.drag) return null; // (the Move tool may still be up: it is said at once)
  const moved = movedAlone(sceneOf(s.session), lastSteps(s));
  if (!moved.length) return null;
  const text = "Moved on its own while apart: after Reassemble it will be off by this move";
  return moved.every((st) => st.type === "move") ? { kind: "status", text, action: { bar: true, label: "Just making room", title: "Reassemble takes this move back too", intent: { type: "runAction", id: ROOM_ID } } } : { kind: "status", text };
}
/** The move just made is counted as part of the explosion. */
export function doMakingRoom(s: AppState): AppState {
  const sc = sceneOf(s.session), open = openExplosion(sc), moved = movedAlone(sc, lastSteps(s)).filter((st) => st.type === "move");
  if (!open || !moved.length) return s;
  const done = run(s.session, { type: "batch", commands: moved.map((st): Command => ({ type: "setStepParams", id: st.id, params: { room: open } })) });
  return withSession({ ...s, menu: null }, { ...done, message: done.message ?? "Reassemble takes this move back too" });
}

/** Reset on the bar: what was dragged goes back to where the exploded view itself puts it. */
export const doExplodeReset = (s: AppState): AppState => (s.exploded === null ? s : { ...stepped(s, keptOf(s).moves), explodeKept: { ...keptOf(s), moves: {} }, explodeDrag: null });
/** The moves as they were before this change, kept for Undo. */
const stepped = (s: AppState, before: Moves): AppState => (Object.keys(before).length === 0 && Object.keys(keptOf(s).moves).length === 0 ? s : { ...s, explodeSteps: { back: [...s.explodeSteps.back, before], forth: [] } });
/** Undo and Redo while the view is exploded: they step through the moves of the bodies; the model's steps are not touched. */
function stepExploded(s: AppState, which: "undo" | "redo"): AppState {
  const { back, forth } = s.explodeSteps, from = which === "undo" ? back : forth, moves = from.at(-1);
  if (!moves) return { ...s, menu: null, session: { ...s.session, message: which === "undo" ? "nothing more to undo" : "nothing to redo" } };
  const kept = keptOf(s), rest = from.slice(0, -1);
  return { ...s, menu: null, explodeDrag: null, explodeKept: { ...kept, moves }, explodeSteps: which === "undo" ? { back: rest, forth: [...forth, kept.moves] } : { back: [...back, kept.moves], forth: rest }, session: { ...s.session, message: null } };
}

/** The pointer's ray in the picture. */
const rayAt = (s: AppState, env: Env, x: number, y: number) => projector(s.cam, env.w, env.h).ray(x, y);
/** The Move handles on the picked bodies, where it is drawn; null with none picked. */
export function explodeHandles(s: AppState) {
  if (s.exploded === null || !s.explodePicks.length) return null;
  const sc = sceneOf(s.session), mids = drawnApart(sc, s.session.outcome, s.exploded, explodeMoves(s.explodeKept)).filter((b) => s.explodePicks.includes(b.body)).flatMap((b) => { const m = drawnMiddle(sc, b.body, b.shift); return m ? [m] : []; });
  return mids.length ? placeHandles(scale(mids.reduce(add), 1 / mids.length), s.cam) : null; // (several: the handles stand at the middle of them)
}
const handleAt = (s: AppState, env: Env, x: number, y: number) => { const g = explodeHandles(s), h = g && hitHandle(g, projector(s.cam, env.w, env.h).project, x, y); return g && h ? { g, h } : null; };

/** A drag in the exploded view: one that begins on a handle moves the picked body in the picture, any other turns the view (null). */
function dragExploded(s: AppState, i: Extract<Intent, { type: "orbit" }>, env: Env): AppState | null {
  let held = s.explodeDrag;
  if (!held) {
    if (i.view || i.cont || s.drag || s.box) return null;
    const [x, y] = [i.x - i.dx, i.y - i.dy], hit = handleAt(s, env, x, y), d = hit && startDrag(hit.g, hit.h, rayAt(s, env, x, y), s.cam);
    if (!hit || !d) return null;
    held = { handle: d, from: Object.fromEntries(s.explodePicks.map((r) => [r, explodeMoves(s.explodeKept)[r] ?? [0, 0, 0]])), centre: hit.g.centre, before: keptOf(s).moves };
  }
  const amount = s.exploded!, began = { ...s, explodeDrag: held, gizmoHover: held.handle.id };
  if (amount < settings.assembly.dragFromAmount) return { ...began, session: { ...s.session, message: "slide the bodies apart before placing one" } };
  const to = dragTo(held.handle, rayAt(s, env, i.x, i.y), [i.x, i.y]);
  if (!to) return began;
  const gone = "value" in to ? scale(held.handle.dir, to.value) : sub(to.pivot, held.centre); // (an arrow goes along its line, the ball across the screen)
  const kept = keptOf(s);
  return { ...began, explodeKept: { ...kept, moves: { ...kept.moves, ...Object.fromEntries(Object.entries(held.from).map(([r, at]) => [r, add(at, scale(gone, 1 / amount))])) } } };
}

/** What is said when something that selects or changes is asked for while the model is drawn exploded. */
export const EXPLODED_SAYS = "the exploded view only arranges bodies: close it to change the model";
/** What only looks, and so goes on while the model is drawn exploded (the bodies are not where they are drawn: nothing of the model is picked or changed there). */
const LOOKS = new Set<Intent["type"]>(["orbit", "dragEnd", "pan", "resetView", "walk", "swivel", "turn", "zoom", "look", "standardView", "home", "fitAll", "hoverEnd", "menu", "menuTurn", "panel", "fieldFocus", "save", "open", "explodeAt", "explodeReset", "explodeApply", "holdFlash", "learnRestart", "learnHold", "cancelWork"]); // (not Undo and Redo: they change the model)
const LOOK_ACTIONS = /^(view:wireframe|view:triangles|view:detailed|view:constraints|view:applied|view:cuts|world:toggle|assembly:explode|say:.*)$/;
/**
 * An input while the exploded view is on: null when it goes on as it is (it only looks, or it is the view's own), else what it does instead. A click picks a body where it is drawn (with Shift, several), which puts the Move handles
 * on it; a drag of a handle moves it in the picture only, and any other drag turns the view. Esc goes back to the assembled view, and anything that would change the model says that the view is to be closed first.
 */
export function whileExploded(s: AppState, i: Intent, env: Env): { state: AppState } | { intent: Intent } | null {
  if (s.exploded === null) return null;
  if (i.type === "runAction" && i.id === ISOLATE_ID && isolatedNow(s).length) return { intent: i }; // (Exit Isolation is there whatever is on, `in_3093`)
  if (i.type === "escape") return s.menu ? null : { state: doExplode(s) };
  if (i.type === "hover") return { state: { ...s, session: s.session.hover === undefined ? s.session : hoverOn(s.session, undefined), hoverPoint: null, gizmoHover: handleAt(s, env, i.x, i.y)?.h.id ?? null } };
  if (i.type === "click") {
    if (handleAt(s, env, i.x, i.y)) return { state: s }; // (a click on a handle keeps what is picked)
    const hit = bodyUnder(sceneOf(s.session), s.session.outcome, s.exploded, explodeMoves(s.explodeKept), rayAt(s, env, i.x, i.y))?.body;
    const more = i.shift || s.keys.shift || s.keys.ctrl; // (Shift adds a body or takes it out; a click on nothing with it keeps them, `in_3114`)
    const explodePicks = !more ? (hit ? [hit] : []) : !hit ? s.explodePicks : s.explodePicks.includes(hit) ? s.explodePicks.filter((r) => r !== hit) : [...s.explodePicks, hit];
    return { state: { ...s, menu: null, gizmoHover: null, explodePicks } };
  }
  if (i.type === "hold") return { state: s }; // (no rectangle: a press held still on a handle goes on to drag it)
  if (i.type === "orbit") {
    const placed = dragExploded(s, i, env);
    return placed ? { state: placed } : i.view || s.drag ? null : { intent: { ...i, view: true } };
  }
  if (i.type === "dragEnd" && s.explodeDrag) { const moved = keptOf(s).moves !== s.explodeDrag.before; return { state: { ...(moved ? stepped(s, s.explodeDrag.before) : s), explodeDrag: null, gizmoHover: null } }; }
  if (i.type === "undo" || i.type === "redo") return { state: stepExploded(s, i.type) };
  if (i.type === "runAction" && (i.id === "undo" || i.id === "redo")) return { state: stepExploded(s, i.id) };
  if (LOOKS.has(i.type) || (i.type === "runAction" && LOOK_ACTIONS.test(i.id))) return null;
  if (i.type === "typed" || i.type === "tapAim" || i.type === "movePoint") return { state: s };
  return { state: { ...s, menu: null, session: { ...s.session, message: EXPLODED_SAYS } } };
}

/** The selected screw put into the selected hole (`screwin.ts`); what cannot be is said, and where hard bodies stopped it their hardness can be taken away and it is made as asked, as for an alignment. */
export function doScrewIn(s: AppState): AppState {
  const sc = sceneOf(s.session), sel = selectionOf(s.session);
  const r = screwInCommand(sc, sel);
  const done = run(s.session, "command" in r ? r.command : refusal(sc, r, () => screwInCommand(sc, sel, true)));
  return withSession({ ...s, menu: null }, "command" in r && !done.message ? { ...done, message: r.said } : done);
}

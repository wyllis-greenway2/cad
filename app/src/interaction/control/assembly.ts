// The assembly aids of the alignment menu (`dec_feature_assembly_aids`, `in_2704`: "lets build any assembly stuff we need but not overlapp, it should probably just extend alignment/assembly tool menu we already
// have"): the list of mates, Isolate, the exploded view and a screw put into its hole. Isolate and the exploded view are chosen in the ring's View group (`in_3093`), the rest in Move beside Align; none does anything until it is chosen.
import { hiddenRefsOf } from "../../operation/commands.ts";
import type { Ref } from "../../shared/ref.ts";
import { add, dot, scale, sub } from "../../math/vec.ts";
import type { Intent } from "../../shared/input.ts";
import { settings } from "../../shared/settings.ts";
import { hoverOn, run, scene as sceneOf, selection as selectionOf } from "../session.ts";
import { refusal } from "../actions.ts";
import { bodyUnder, explodeMoves, firstBook, viewName, whyNoExplode, withView } from "../explode.ts";
import type { ExplodeBook } from "../explode.ts";
import { projector } from "../camera.ts";
import type { Env } from "./state.ts";
import { screwInCommand } from "../screwin.ts";
import type { AppState } from "./state.ts";
import { withSession } from "./state.ts";
import { bodyRefs, doHideBodies, selectedBodies } from "./bodies.ts";

export const MATES_ID = "assembly:mates", ISOLATE_ID = "assembly:isolate", EXPLODE_ID = "assembly:explode", SCREW_ID = "assembly:screw", INSERT_ID = "assembly:insert";

/** The bodies Isolate hid that are still hidden: while there are any, the model is isolated and the same button shows them again. (One shown again by its eye, or by an undo, is no longer of them.) */
export const isolatedNow = (s: AppState): Ref[] => { const hidden = hiddenRefsOf(sceneOf(s.session)); return s.isolated.filter((r) => hidden.includes(r)); };

/** The bodies in view that are not of the selection: the ones Isolate hides. */
const othersOf = (sc: ReturnType<typeof sceneOf>, sel: readonly Ref[]): Ref[] => { const keep = selectedBodies(sc, sel), hidden = hiddenRefsOf(sc); return bodyRefs(sc).filter((r) => !keep.includes(r) && !hidden.includes(r)); };
/** Why Isolate has nothing to do, or null: it needs a body selected (or a face or an edge of one) and another body in view to hide. */
export const whyNoIsolate = (sc: ReturnType<typeof sceneOf>, sel: readonly Ref[]): string | null => (!selectedBodies(sc, sel).length ? "select the bodies to keep in view" : !othersOf(sc, sel).length ? "there is no other body in view to hide" : null);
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
  return { ...done, isolated: others, session: { ...done.session, message: `isolated: ${others.length} other ${others.length === 1 ? "body is" : "bodies are"} hidden. Exit isolate, where Isolate was, shows ${others.length === 1 ? "it" : "them"} again` } };
}

/** The book of exploded views, made when there is none yet. */
const bookOf = (s: AppState): ExplodeBook => s.explodeBook ?? firstBook(settings.assembly.explodeStart);
/** The exploded view switched on (the view that was up last, `in_3104`) or off. It is a state of the view: the model is not changed, and nothing is selected while it is on. */
export function doExplode(s: AppState): AppState {
  const off = { menu: null, explodePick: null, explodeDrag: null };
  if (s.exploded !== null) return { ...s, ...off, exploded: null, session: { ...s.session, message: null } };
  const why = s.op || s.tool || s.repeat || s.sketchOn || s.motion ? "finish what is open first: the exploded view is for looking at the model as it is" : whyNoExplode(sceneOf(s.session));
  if (why) return { ...s, menu: null, session: { ...s.session, message: why } };
  const book = bookOf(s);
  return { ...s, ...off, exploded: book.views[book.at]!.amount, awaiting: null, session: { ...hoverOn(s.session, undefined), click: { ...s.session.click, selection: [] }, message: "exploded view (the model is unchanged): drag a body to place it, Esc closes it" } };
}

/** The slider of the exploded view. */
export function doExplodeAt(s: AppState, amount: number): AppState {
  if (s.exploded === null) return s;
  const at = Math.min(settings.assembly.explodeMax, Math.max(0, Number.isFinite(amount) ? amount : 0));
  return { ...s, exploded: at, explodeBook: withView(bookOf(s), { amount: at }) };
}

/** The saved views on the bar (`in_3104`): another one brought up, a copy of this one made, this one taken away, or its dragged bodies put back. */
export function doExplodeView(s: AppState, i: Extract<Intent, { type: "explodeView" }>): AppState {
  if (s.exploded === null) return s;
  const book = bookOf(s), views = book.views;
  const next: ExplodeBook =
    i.act === "new" ? { views: [...views, { ...views[book.at]!, name: viewName(views) }], at: views.length }
    : i.act === "delete" ? (views.length < 2 ? firstBook(settings.assembly.explodeStart) : { views: views.filter((_, k) => k !== book.at), at: Math.max(0, book.at - 1) })
    : i.act === "reset" ? withView(book, { moves: {} })
    : { ...book, at: views[i.index ?? -1] ? i.index! : book.at };
  return { ...s, explodeBook: next, exploded: next.views[next.at]!.amount, explodeDrag: null };
}

/** The pointer's ray in the picture. */
const rayAt = (s: AppState, env: Env, x: number, y: number) => projector(s.cam, env.w, env.h).ray(x, y);

/** A drag in the exploded view: a press on a body places it (in the plane that faces the eye), any other press turns the view. Null: the view is to be turned. */
function dragExploded(s: AppState, i: Extract<Intent, { type: "orbit" }>, env: Env): AppState | null {
  let held = s.explodeDrag;
  if (!held) {
    if (i.view || i.cont || s.drag || s.box) return null;
    const hit = bodyUnder(sceneOf(s.session), s.session.outcome, s.exploded!, explodeMoves(s.explodeBook), rayAt(s, env, i.x - i.dx, i.y - i.dy));
    if (!hit) return null;
    held = { body: hit.body, at: hit.at };
  }
  const amount = s.exploded!;
  if (amount < settings.assembly.dragFromAmount) return { ...s, explodeDrag: held, session: { ...s.session, message: "slide the bodies apart before placing one" } };
  // where the two rays cross the plane through the point taken hold of, square to the middle of the view
  const n = rayAt(s, env, env.w / 2, env.h / 2).d;
  const on = (x: number, y: number) => { const r = rayAt(s, env, x, y), den = dot(r.d, n); return Math.abs(den) < 1e-9 ? null : add(r.o, scale(r.d, dot(sub(held!.at, r.o), n) / den)); };
  const from = on(i.x - i.dx, i.y - i.dy), to = on(i.x, i.y);
  if (!from || !to) return { ...s, explodeDrag: held };
  const book = bookOf(s), moves = book.views[book.at]!.moves;
  const by = add(moves[held.body] ?? [0, 0, 0], scale(sub(to, from), 1 / amount));
  return { ...s, explodeDrag: { body: held.body, at: add(held.at, sub(to, from)) }, explodePick: held.body, explodeBook: withView(book, { moves: { ...moves, [held.body]: by } }) };
}

/** What is said when something that selects or changes is asked for while the model is drawn exploded. */
export const EXPLODED_SAYS = "the exploded view only arranges bodies: close it to change the model";
/** What only looks, and so goes on while the model is drawn exploded (the bodies are not where they are drawn: nothing of the model is picked or changed there). */
const LOOKS = new Set<Intent["type"]>(["orbit", "dragEnd", "pan", "resetView", "walk", "swivel", "turn", "zoom", "look", "standardView", "home", "fitAll", "hoverEnd", "menu", "menuTurn", "panel", "fieldFocus", "save", "open", "explodeAt", "explodeView", "holdFlash", "learnRestart", "learnHold", "cancelWork"]); // (not Undo and Redo: they change the model)
const LOOK_ACTIONS = /^(view:wireframe|view:detailed|view:constraints|view:cuts|world:toggle|assembly:explode|say:.*)$/;
/**
 * An input while the exploded view is on: null when it goes on as it is (it only looks, or it is the view's own), else what it does instead. A click picks a body where it is drawn and a drag of a body places
 * it (`in_3104`); any other drag turns the view. Esc goes back to the assembled view, and anything that would change the model says that the exploded view is to be closed first.
 */
export function whileExploded(s: AppState, i: Intent, env: Env): { state: AppState } | { intent: Intent } | null {
  if (s.exploded === null) return null;
  if (i.type === "runAction" && i.id === ISOLATE_ID && isolatedNow(s).length) return { intent: i }; // (Exit Isolation is there whatever is on, `in_3093`)
  if (i.type === "escape") return s.menu ? null : { state: doExplode(s) };
  if (i.type === "hover") return { state: s.session.hover === undefined ? s : { ...s, session: hoverOn(s.session, undefined), hoverPoint: null } };
  if (i.type === "click") return { state: { ...s, menu: null, explodePick: bodyUnder(sceneOf(s.session), s.session.outcome, s.exploded, explodeMoves(s.explodeBook), rayAt(s, env, i.x, i.y))?.body ?? null } };
  if (i.type === "hold") return { state: s }; // (no rectangle: a press held still on a body goes on to drag it)
  if (i.type === "orbit") {
    const placed = dragExploded(s, i, env);
    return placed ? { state: placed } : i.view || s.drag ? null : { intent: { ...i, view: true } };
  }
  if (i.type === "dragEnd" && s.explodeDrag) return { state: { ...s, explodeDrag: null } };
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

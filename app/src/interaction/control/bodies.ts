// Hiding and showing bodies, and the Bodies list's own actions (`dec_hidden_bodies`, `in_489`, `in_497`): the eye on a body or on a row, select all and none, hide all and show all, delete a body.
import { isCutSketch } from "../../operation/sketchnames.ts";
import { isBodyHidden, apply } from "../../operation/commands.ts";
import type { Ref } from "../../shared/ref.ts";
import { scene as sceneOf, selection as selectionOf, run } from "../session.ts";
import { actionsFor } from "../actions.ts";
import { inHiddenBody } from "../objects.ts";
import type { AppState } from "./state.ts";
import { withSession } from "./state.ts";
import { sketchesOfStep } from "../../operation/ownership.ts";
import { frozenOf } from "../../operation/scene.ts";
import { stepLabel } from "../panels.ts";
import { doUnglue } from "./motion.ts";

/** The refs of the bodies of the scene, in the order the Bodies list has them. */
export const bodyRefs = (sc: ReturnType<typeof sceneOf>): Ref[] => Object.values(sc.parts).filter((p) => p.kind === "body").map((p) => p.ref);

/** Hide bodies or show them again: the command is made, and what is selected of a body that is now hidden is taken out of the selection (it cannot be reached). */
export function doHideBodies(s: AppState, refs: readonly Ref[], hidden: boolean): AppState {
  const real = refs.filter((r) => sceneOf(s.session).parts[r]?.kind === "body");
  if (!real.length) return s;
  const session = run(s.session, { type: "hideBodies", refs: [...real], hidden });
  const sc = sceneOf(session);
  const keep = selectionOf(session).filter((r) => { const p = sc.parts[r]; return !p || !inHiddenBody(sc, p); });
  const trimmed = keep.length === selectionOf(session).length ? session : { ...session, click: { ...session.click, selection: keep } };
  return withSession({ ...s, menu: null }, { ...trimmed, message: hidden && !trimmed.message ? "hidden: the eye in the Bodies list, or View, Show hidden, brings it back" : null });
}

/** The eye of one body: hidden bodies are shown, shown ones hidden. */
export function doBodyEye(s: AppState, ref: Ref): AppState {
  const hidden = isBodyHidden(sceneOf(s.session), ref);
  return doHideBodies(s, [ref], !hidden);
}

/** The Bodies list's own buttons: select all (the bodies that are not hidden), select none, hide all, show all. */
export function doBodiesAction(s: AppState, id: string): AppState {
  const sc = sceneOf(s.session);
  const all = bodyRefs(sc);
  if (id === "bodies:all") return withSession(s, { ...s.session, click: { ...s.session.click, selection: all.filter((r) => !isBodyHidden(sc, r)) }, message: null });
  if (id === "bodies:none") return withSession(s, { ...s.session, click: { ...s.session.click, selection: [] }, message: null });
  if (id === "bodies:hide") return doHideBodies(s, all, true);
  if (id === "bodies:show") return doHideBodies(s, all, false);
  if (id === "motion:unglue") return doUnglue(s); // (the list's Unglue, `in_2691` question 19 a, `dec_glue`)
  return s;
}

/** The cross of a row of the Bodies list: the body goes with its steps (its sketches stay), as when it is selected and Delete is pressed (`dec_sketch_follows_body`). */
export function doDeleteBody(s: AppState, ref: Ref): AppState {
  if (s.tool || s.op || s.repeat) return s;
  const sc = sceneOf(s.session);
  if (sc.parts[ref]?.kind !== "body") return s;
  const a = actionsFor(sc, [ref]).find((x) => x.id === "delete");
  if (!a) return s;
  if (!a.enabled && a.why) return { ...s, session: { ...s.session, message: a.why } };
  const session = run({ ...s.session, click: { ...s.session.click, selection: [ref] } }, a.run());
  return withSession({ ...s, menu: null }, { ...session, click: { ...session.click, selection: [] } });
}

/** The cross of a sketch's row (`in_2251`): what is drawn in the sketch is deleted, with the steps that took it, as when it is selected and Delete is pressed. */
export function doDeleteSketch(s: AppState, key: string): AppState {
  if (s.tool || s.op || s.repeat) return s;
  const sc = sceneOf(s.session);
  const parts = Object.values(sc.parts).filter((p) => p.origin === "drawn" && (p as { sketch?: string }).sketch === key && p.kind !== "plane").map((p) => p.ref);
  if (!parts.length) return { ...s, session: { ...s.session, message: "nothing is drawn in that sketch" } };
  const a = actionsFor(sc, parts).find((x) => x.id === "delete");
  if (!a) return { ...s, session: { ...s.session, message: "that sketch cannot be deleted" } };
  // steps are made from this sketch: its cross asks once, as a step's cross does when later steps use it (`in_2689`, `change-delete-first-sketch-no-warning`: the sketch the whole part stands on went with one click and no word)
  const made = sc.steps.filter((st) => sketchesOfStep(sc, st).includes(key));
  if (made.length && s.deleteAsk !== `sk:${key}`) {
    // (a step that kept its figures, an unlinked extrusion, stays and its body with it; one made from the sketch as it is, a linked one or any other kind of step, cannot be made without it; the words said it "cannot be made without it" of both, `history-4`)
    const after = apply(sc, a.run()), stays = after.ok && made.every((st) => after.value.steps.some((x) => x.id === st.id && !!frozenOf(x)));
    const one = made.length === 1 ? sc.names?.[made[0]!.id] ?? stepLabel(made[0]!) : "", n = made.length; // (four whole sentences, so each can be translated, `dec_languages`)
    const message = stays
      ? (one ? `${one} is made from this sketch: what it made stays, but can no longer be linked to it. Press delete again to delete the sketch anyway` : `${n} steps are made from this sketch: what they made stays, but can no longer be linked to it. Press delete again to delete the sketch anyway`)
      : (one ? `${one} is made from this sketch and cannot be made without it. Press delete again to delete the sketch anyway` : `${n} steps are made from this sketch and cannot be made without it. Press delete again to delete the sketch anyway`);
    return { ...s, menu: null, deleteAsk: `sk:${key}`, session: { ...s.session, message } };
  }
  const session = run({ ...s.session, click: { ...s.session.click, selection: parts } }, a.run());
  const open = s.sketchOn?.edit?.id === key || s.session.sketchNow?.id === key; // (the sketch that is open is the one deleted: sketch mode ends with it, `sketch-delete-open-sketch`)
  const done = withSession({ ...s, menu: null, deleteAsk: null }, { ...session, click: { ...session.click, selection: [] }, ...(session.message ? {} : { message: isCutSketch(key) ? "the cut is deleted: Ctrl+Z brings it back" : "the sketch is deleted: Ctrl+Z brings it back" }) });
  return open ? { ...done, sketchOn: null, tool: null, resume: null } : done;
}

/** The bodies a selection is, or its faces, edges and corners are in (the ones Hide body hides): a part says its body, or, with one body only, it is that one's (`in_697`). */
export function selectedBodies(sc: ReturnType<typeof sceneOf>, sel: readonly Ref[]): Ref[] {
  const all = bodyRefs(sc);
  return [...new Set(sel.flatMap((r) => { const p = sc.parts[r]; return !p ? [] : p.kind === "body" ? [r] : p.origin === "body" ? (p.of && sc.parts[p.of] ? [p.of] : all.length === 1 ? all : []) : []; }))];
}

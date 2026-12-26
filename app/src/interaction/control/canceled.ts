// A canceled operation can be had back (`dec_cancel_undo`): what was in hand is kept when Esc (or a tool's cross, or a right click that puts a half drawn figure away) lets it go, and Undo, by Ctrl+Z or the
// button of the words "Operation canceled", puts it back as it was. It is kept until something else is begun or the model changes.
import type { AppState } from "./state.ts";
import type { Intent } from "../../shared/input.ts";

export interface Canceled {
  /** the model as the cancel left it: once it is another, there is nothing to go back to */ scene: AppState["session"]["history"]["scene"];
  /** what to go back to; null for a tool of the page's own (`page`) */ back: AppState | null;
  page?: "sculpt" | "slash";
  /** the words are up, and since when */ note: boolean; said?: number;
}
export const canceledNow = (s: AppState, back: AppState | null, page?: Canceled["page"]): Canceled => ({ scene: s.session.history.scene, back, ...(page ? { page } : {}), note: true });

const typedIn = (t: NonNullable<AppState["tool"]>): boolean => [t.typed, t.gear?.typed, t.cam?.typed, t.model?.typed, t.solid?.typed].some((list) => !!list?.some((x) => !!x));
const begun = (t: AppState["tool"]): boolean => !!t && (t.points.length > 0 || typedIn(t));

/** Whether this intent let go of something in hand that there was work in. */
function letGo(s: AppState, i: Intent, next: AppState): boolean {
  const rightClick = i.type === "menu" && !i.button;
  if (i.type !== "escape" && !rightClick) return false;
  if (begun(s.tool) && !begun(next.tool) && next.session.history.scene === s.session.history.scene) return true;
  if (rightClick) return false; // (a right click applies an operation: nothing is lost)
  return (!!s.op && !next.op) || (!!s.repeat && !next.repeat) || (!!s.cut && !next.cut) || (!!s.partCut && !next.partCut);
}

const busy = (s: AppState): boolean => !!s.op || begun(s.tool) || !!s.repeat || !!s.cut || !!s.partCut;
const isUndo = (i: Intent): boolean => i.type === "undo" || (i.type === "runAction" && i.id === "undo");

/** `run` (the reducer), with a canceled operation kept and given back. */
export function withCanceled(s: AppState, i: Intent, run: (s: AppState, i: Intent) => AppState): AppState {
  const held = s.canceled;
  if (held?.back && isUndo(i) && held.scene === s.session.history.scene && !busy(s)) return { ...held.back, cam: s.cam, anim: null, mixT0: s.mixT0, keys: s.keys, canceled: null, drag: null, menu: null }; // (the view stays as it is now)
  const next = run(s, i);
  if (letGo(s, i, next)) return { ...next, canceled: canceledNow(next, { ...s, menu: null, canceled: null }) };
  if (next.canceled && (next.canceled.scene !== next.session.history.scene || busy(next))) return { ...next, canceled: null };
  return next;
}

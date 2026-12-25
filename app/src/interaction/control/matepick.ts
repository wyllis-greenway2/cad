// "Pick again" and "Keep it" of a mate's row (`dec_keep_unsure_choice`): the person picks the face a lost or unsure side is on, or says the one shown is right. Each is one change (one undo).
import type { Ref } from "../../shared/ref.ts";
import type { AppState } from "./state.ts";
import { withSession } from "./state.ts";
import { run, scene as sceneOf } from "../session.ts";
import { featureOf, mateStatus, isPartMode } from "../../operation/mates.ts";
import { repickedMate, keptMate } from "../mate.ts";

/** Why neither can be done now, or null (as for a step's "Keep it"). */
function notNow(s: AppState): string | null {
  if (s.session.outcome.kernel?.stale) return "the model is still being worked out: try again in a moment";
  const h = s.session.history;
  return h.cursor < h.commands.length && !h.inserting ? "steps are undone: redo, or go to a step, first" : null;
}
const say = (s: AppState, message: string): AppState => ({ ...s, session: { ...s.session, message } });
const prompt = (mode: Parameters<typeof isPartMode>[0], side: 0 | 1): string =>
  isPartMode(mode)
    ? side === 0 ? "click the part on the body that moves" : "click the part on the other body"
    : side === 0 ? "click the face on the body that moves" : "click the face on the other body";

export function doMateKeep(s: AppState, id: string): AppState {
  const why = notNow(s);
  if (why) return say(s, why);
  const c = keptMate(sceneOf(s.session), id);
  return c ? withSession(s, run(s.session, c)) : s;
}
export function startMatePick(s: AppState, id: string): AppState {
  const why = notNow(s);
  if (why) return say(s, why);
  const m = mateStatus(sceneOf(s.session)).find((x) => x.id === id);
  if (!m?.pick?.length) return s;
  return { ...s, menu: null, picking: null, tool: null, focus: null, awaiting: { id: `mate:pick:${id}`, label: "Pick again", icon: `mate:${m.mode}`, why: prompt(m.mode, m.pick[0]!), mate: { id, sides: m.pick, picks: {}, panel: s.panel } }, panel: null, /* (the list covers the model on a phone) */ session: { ...s.session, click: { ...s.session.click, selection: [] }, message: null } };
}
/** A click while a mate's face is asked for: `under`, what is under the pointer. A click on nothing gives it up. */
export function pickMate(s: AppState, under: readonly Ref[]): AppState {
  const a = s.awaiting!, want = a.mate!, sc = sceneOf(s.session);
  const m = mateStatus(sc).find((x) => x.id === want.id);
  if (!m || !under.length) return { ...s, awaiting: null, panel: want.panel, session: { ...s.session, message: null } };
  const side = want.sides.find((i) => !want.picks[i])!;
  const top = under.find((r) => sc.parts[r]?.origin !== "world" && featureOf(sc, r, m.mode, side));
  if (!top) return say(s, "that cannot be used here: click another");
  const picks = { ...want.picks, [side]: top };
  const next = want.sides.find((i) => !picks[i]);
  if (next !== undefined) return { ...s, awaiting: { ...a, why: prompt(m.mode, next), mate: { ...want, picks } } };
  const r = repickedMate(sc, want.id, picks);
  if (!("command" in r)) return say({ ...s, awaiting: { ...a, why: prompt(m.mode, want.sides[0]!), mate: { ...want, picks: {} } } }, r.why);
  const made = run(s.session, r.command);
  const bodiesOf = (q: typeof sc) => q.relations.find((x) => x.id === want.id)?.parts.join(" ");
  const moved = bodiesOf(sceneOf(made)) !== bodiesOf(sc); // (the click was on a third body: allowed, as a face may have gone to another body, and said)
  return withSession({ ...s, awaiting: null, panel: want.panel }, { ...made, message: made.message ?? (moved ? "the mate now joins another body" : "the mate was picked again") });
}

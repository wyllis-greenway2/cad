// The end of a drag select (`in_235`): the rectangle is let go, what is in it is selected (Shift adds it to what is selected; Ctrl adds it, or takes it out when all of it is selected already, as a Ctrl click does); a hold that never moved picks nothing.
import { scene as sceneOf, selection as selectionOf } from "../session.ts";
import { projector } from "../camera.ts";
import { settings } from "../../shared/settings.ts";
import { boxSelect } from "../boxselect.ts";
import { withGroups } from "../groupsel.ts";
import { pickOf, type AppState, type Env } from "./state.ts";

export function finishBox(s: AppState, env: Env): AppState {
  const b = s.box;
  if (!b) return s;
  // (a brush held in one place still takes what is under it; a rectangle or a loop hardly drawn takes nothing)
  if (b.shape !== "round" && Math.hypot(b.x - b.x0, b.y - b.y0) < settings.view.clickMovePx && (b.path?.length ?? 0) < 4) return { ...s, box: null };
  const pr = projector(s.cam, env.w, env.h);
  const found = withGroups(sceneOf(s.session), boxSelect(sceneOf(s.session), b, pr.project, pr.view, pickOf(s)));  // (a group in the rectangle comes whole, `in_257`)
  const now = selectionOf(s.session);
  const all = found.length > 0 && found.every((r) => now.includes(r));
  const sel = b.remove && all ? now.filter((r) => !found.includes(r)) : b.shift || b.remove ? [...now, ...found.filter((r) => !now.includes(r))] : found; // (`remove` is Ctrl held)
  return { ...s, box: null, menu: null, spread: null, session: { ...s.session, hover: undefined, click: { ...s.session.click, selection: sel }, message: null } };
}

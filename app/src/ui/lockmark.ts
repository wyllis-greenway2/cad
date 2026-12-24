// The little padlock of a number's bubble, drawn one way for every bubble that has one (`in_2913`: the body's number and the sketch's dimension look and work the same): a closed lock in the held ink when the
// number is locked, an open one a little faded when it is only a measurement; the hand shows when it can be pressed. The sketch's dimension bubbles (`bubbles.ts`) and the value bubble of an operation (`chip.ts`)
// both draw it here, so the two cannot drift apart.
import { iconSvg } from "./icons.ts";
import { settings } from "../shared/settings.ts";
import { SPACE } from "../shared/style.ts";

/** Put the padlock's look on `lock` for a locked or measured number; `pressable` is whether a press changes it. Returns it, so a caller can go on with the element. */
export function paintLock(lock: HTMLElement, locked: boolean, pressable: boolean): HTMLElement {
  const key = locked ? "lock" : "unlock";
  if (lock.dataset.k !== key) { lock.dataset.k = key; lock.innerHTML = iconSvg(key); }
  lock.style.cssText = `display:inline-flex;padding:${SPACE.hair};cursor:${pressable ? "pointer" : "default"};opacity:${locked ? 1 : 0.8};color:${locked ? settings.theme.sketch.bubbleHeld : "inherit"}`;
  return lock;
}

/** What the padlock says when pointed at, for a number that can be pressed: the same words in a sketch's bubble and in the value bubble of an operation. */
export const lockTitle = (locked: boolean): string => (locked ? "Locked: click to unlock (keep it as a measurement)" : "Measurement only: click to lock at this number");

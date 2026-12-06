// The lines of sketches that have just gone out of view while still in the model (`in_1997`, `in_2001`): a step was made from them, or their eye was closed. Found from the scene that was drawn and the one
// drawn now, at the moment the lines leave the screen; the view keeps them drawn while the pull that took them is still held, and fades them when it is let go (`in_2003`). Pure: no three.js.
import type { Scene } from "../../operation/scene.ts";
import type { Ref } from "../../shared/ref.ts";
import { consumed } from "../../interaction/api.ts";
import { linePairs } from "../../interaction/linepairs.ts";

const seenMemo = new WeakMap<Scene, Set<string>>();
/** The sketches of a scene that have a line or a circle in view. */
export function inView(s: Scene): Set<string> {
  let out = seenMemo.get(s);
  if (!out) {
    out = new Set();
    const used = consumed(s);
    for (const p of Object.values(s.parts)) if (p.origin === "drawn" && p.sketch && (p.kind === "line" || p.kind === "circle") && !used.has(p.ref)) out.add(p.sketch);
    seenMemo.set(s, out);
  }
  return out;
}
/** The lines (flat pairs of points, as they stood in `was`) of the sketches that were in view in `was`, are still in the model in `now`, and have nothing in view there. Empty when there are none. */
export function putAway(was: Scene, now: Scene): { pairs: number[]; sketches: string[] } {
  const before = inView(was);
  if (!before.size) return { pairs: [], sketches: [] };
  const after = inView(now);
  const still = new Set<string>();
  for (const p of Object.values(now.parts)) if (p.origin === "drawn" && p.sketch) still.add(p.sketch);
  const gone = [...before].filter((k) => !after.has(k) && still.has(k));
  if (!gone.length) return { pairs: [], sketches: [] };
  const used = consumed(was);
  const skip = new Set<Ref>();
  for (const p of Object.values(was.parts)) if (p.origin !== "drawn" || !p.sketch || !gone.includes(p.sketch) || used.has(p.ref)) skip.add(p.ref);
  return { pairs: linePairs(was, skip), sketches: gone };
}

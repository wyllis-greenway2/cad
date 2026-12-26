// The icon that stands on the Part cutter's cut while the pointer is on it (`dec_part_cutter`): the cross section's knife. It takes no
// presses of its own: a click goes through to the view, which knows where it stands.
import { roundButton } from "./look.ts";

export function createCutMark(host: HTMLElement): { update: (at: readonly [number, number] | null) => void } {
  const el = roundButton({ icon: "section" }); // (the look of every round button, `dec_control_styles`)
  el.className = "cut-mark";
  el.style.position = "fixed";
  el.style.display = "none";
  el.style.pointerEvents = "none";
  el.style.zIndex = "6";
  el.style.transform = "translate(-50%,-50%)";
  host.appendChild(el);
  return { update: (at) => { el.style.display = at ? "inline-flex" : "none"; if (at) { el.style.left = `${at[0]}px`; el.style.top = `${at[1]}px`; } } };
}

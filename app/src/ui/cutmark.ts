// The icon that stands on the Part cutter's cut while the pointer is on it (`dec_part_cutter`): the cross section's knife. It takes no
// presses of its own: a click goes through to the view, which knows where it stands.
import { iconSvg } from "./icons.ts";

export function createCutMark(host: HTMLElement): { update: (at: readonly [number, number] | null) => void } {
  const el = document.createElement("div");
  el.className = "cut-mark";
  el.style.cssText = "position:fixed;display:none;pointer-events:none;z-index:6;width:32px;height:32px;border-radius:50%;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.25);align-items:center;justify-content:center;transform:translate(-50%,-50%)";
  el.innerHTML = iconSvg("section");
  el.querySelector("svg")?.setAttribute("width", "22");
  el.querySelector("svg")?.setAttribute("height", "22");
  host.appendChild(el);
  return { update: (at) => { el.style.display = at ? "flex" : "none"; if (at) { el.style.left = `${at[0]}px`; el.style.top = `${at[1]}px`; } } };
}

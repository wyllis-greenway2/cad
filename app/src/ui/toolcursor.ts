// A little copy of the sketching tool's icon that follows the mouse pointer while the tool is on (`in_198`), so it is plain that you are in that mode. It only draws (the pointer goes through it);
// a finger has no pointer to follow (the touch cursor and the pill at the top say it there).
import { iconSvg } from "./icons.ts";
import { C, SHADOW, LAYER, halfOf, lineOf, SPACE } from "../shared/style.ts";

export function createToolCursor(host: HTMLElement) {
  const el = document.createElement("div"); // (under every panel and menu: the badge lay over the field and the button of the gear panel, `advanced-12`)
  el.style.cssText = `position:fixed;left:0;top:0;display:none;width:22px;height:22px;box-sizing:border-box;padding:${SPACE.hair};border-radius:${halfOf(22)};background:${C.paper};color:${C.ink};border:${lineOf(C.line)};pointer-events:none;z-index:${LAYER.control};box-shadow:${SHADOW.knob}`;
  host.appendChild(el);
  let on = false;
  let at: [number, number] | null = null;
  const place = () => {
    el.style.display = on && at ? "block" : "none";
    if (at) el.style.transform = `translate(${Math.round(at[0] + 14)}px, ${Math.round(at[1] + 14)}px)`;
  };
  window.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" || e.pointerType === "pen") { at = [e.clientX, e.clientY]; place(); } });
  document.addEventListener("pointerleave", () => { at = null; place(); });
  let shown = "";
  return {
    /** The box of the badge while it is shown (what the hint marks give way to, `in_2682`). */
    rect(): DOMRect | null { return el.style.display === "none" ? null : el.getBoundingClientRect(); },
    /** The tool that is on (its icon key), or null. */
    update(kind: string | null) {
      on = !!kind;
      if (kind && kind !== shown) { shown = kind; el.innerHTML = iconSvg(kind); const svg = el.firstElementChild as SVGElement | null; if (svg) { svg.setAttribute("width", "16"); svg.setAttribute("height", "16"); } }
      place();
    },
  };
}

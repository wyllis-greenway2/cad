// The orb at the junction of the world axes (`in_463`): a little dot there; a click puts the axes and the little panes away, another brings them back; pointing at it shows what a click does, an eye (show) or a crossed eye (put away).
import { iconSvg } from "./icons.ts";
import { C, LAYER, RADIUS, lineOf, SHADOW } from "../shared/style.ts";

export function createWorldOrb(host: HTMLElement, toggle: () => void, onMenu: (x: number, y: number) => void = () => {}) {
  const el = document.createElement("div");
  el.style.cssText = `position:fixed;left:0;top:0;width:12px;height:12px;margin:-6px 0 0 -6px;border-radius:${RADIUS.circle};box-sizing:border-box;background:${C.inkVeil};border:${lineOf(C.paperVeil)};z-index:${LAYER.onModel};display:none;align-items:center;justify-content:center;cursor:pointer;color:${C.ink};transition:width .12s,height .12s,margin .12s,background .12s`;
  el.dataset.worldOrb = "";
  host.appendChild(el);
  let hovering = false;
  let hiddenNow = false;
  const draw = (): void => {
    if (hovering) {
      el.style.cssText += `;width:26px;height:26px;margin:-13px 0 0 -13px;background:${C.paper};border-color:${C.faded};box-shadow:${SHADOW.knob}`;
      el.innerHTML = iconSvg(hiddenNow ? "eye" : "eyeOff"); // (what a click does: show, or put away)
      el.title = hiddenNow ? "Show the axes and the planes" : "Hide the axes and the planes";
    } else {
      el.style.cssText += `;width:12px;height:12px;margin:-6px 0 0 -6px;background:${C.inkVeil};border-color:${C.paperVeil};box-shadow:none`;
      el.innerHTML = "";
    }
  };
  el.addEventListener("pointerenter", () => { hovering = true; draw(); });
  el.addEventListener("pointerleave", () => { hovering = false; draw(); });
  el.addEventListener("pointerdown", (e) => e.stopPropagation());
  el.addEventListener("click", (e) => { e.stopPropagation(); toggle(); });
  // a right click on the dot opens the right-click menu, as it does anywhere else on the page; a left click still hides the axes (`in_2698`, question 30a; `in_2689`, `sw-first-right-click-on-origin`: on an empty page the dot is dead centre, and the first right click showed only the eye)
  el.addEventListener("pointerup", (e) => { if (e.button !== 2) return; e.stopPropagation(); onMenu(e.clientX, e.clientY); });
  // Shift or Ctrl held: the click is one that adds to the selection, so it goes through the dot to the view, where the origin is a point to add (`in_2689`, `onshape-dimension-two-things-typed-value-ignored`). A plain left
  // click on the dot hides the axes whatever is selected (`in_463`, `in_2698` question 30a).
  let forced = false, adding = false, latch = false; // (`latch`: a phone's Shift or Ctrl key is on, `in_2815`; the pointer events above set `adding` from the real keys and would let it go)
  const through = (): void => { const on = forced || adding || latch; el.style.pointerEvents = on ? "none" : ""; if (on && hovering) { hovering = false; draw(); } };
  const held = (e: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }): void => { const on = e.shiftKey || e.ctrlKey || e.metaKey; if (on !== adding) { adding = on; through(); } };
  addEventListener("keydown", held, { capture: true, passive: true });
  addEventListener("keyup", held, { capture: true, passive: true });
  addEventListener("pointermove", held, { capture: true, passive: true });
  addEventListener("pointerdown", held, { capture: true, passive: true });
  addEventListener("blur", () => { if (adding) { adding = false; through(); } });
  return {
    /** `at`: the page position of the origin, or null when it is not in view. */
    /** A drawing tool or an operation is on: the dot lets the click through to the view, where it is the point or the choice (`solids-origin-click-hides-axes`). */
    passive(on: boolean): void { forced = on; through(); },
    /** A phone's latched Shift or Ctrl key is on: a tap goes through the dot to the view like a held key's (`in_2815`). */
    latched(on: boolean): void { if (on !== latch) { latch = on; through(); } },
    update(at: [number, number] | null, hidden: boolean, behind = false): void {
      if (!at || (behind && !hovering)) { el.style.display = "none"; return; } // (behind the model it is not shown through it, `in_1194`)
      el.style.display = "flex";
      el.style.left = `${Math.round(at[0])}px`;
      el.style.top = `${Math.round(at[1])}px`;
      if (hidden !== hiddenNow) { hiddenNow = hidden; draw(); }
    },
  };
}

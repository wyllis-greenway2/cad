// The boolean tool (`dec_boolean_cut`): each body taken in has a round control with its mark, + (it adds) or − (it cuts). The tool's switches are on the bar.
// It only draws and reports clicks; which bodies there are and how they are marked is the interaction layer's.
import { C, CONTROL, LAYER, LEADING, SPACE, TEXT_SIZE, fontOf, SPACE_PX } from "../shared/style.ts";
import { pillShape } from "./look.ts";
export function createCutParts(host: HTMLElement, toggle: (mask: number) => void) {
  const root = document.createElement("div");
  root.style.cssText = `position:fixed;left:0;top:0;width:0;height:0;z-index:${LAYER.control};font:${fontOf("body", "strong")}`;
  host.appendChild(root);
  const els = new Map<number, HTMLElement>();
  return {
    /** `parts`: where each control stands (page pixels), its letters and whether it is kept; null hides all. */
    update(parts: { mask: number; at: [number, number]; label: string; tip: string; kept: boolean; title?: string }[] | null) {
      if (!parts) { root.style.display = "none"; return; }
      root.style.display = "block";
      for (const p of parts) {
        let el = els.get(p.mask);
        if (!el) {
          el = document.createElement("div");
          // (the round pill with a 2 px edge of the paper: 34 and its edge, as high as before)
          el.style.cssText = pillShape({ height: CONTROL.normal + 4, pad: SPACE_PX.loose, bold: true, edge: C.paper, shadow: true }, `position:fixed;left:0;top:0;gap:${SPACE.close};cursor:pointer;user-select:none;-webkit-user-select:none;touch-action:manipulation`);
          el.addEventListener("pointerdown", (e) => e.stopPropagation());
          el.addEventListener("click", (e) => { e.stopPropagation(); toggle(p.mask); });
          root.appendChild(el);
          el.dataset.guidePart = `cut${p.mask}`; // (the guide points at it, `dec_mini_lessons`)
          els.set(p.mask, el);
        }
        el.title = p.title ?? p.tip;
        el.style.background = p.kept ? C.teal : C.faded;
        el.style.color = p.kept ? C.ink : C.paper; // (words on teal are the ink; on the grey of a tossed piece, the paper)
        el.innerHTML = `<span style="font-size:${TEXT_SIZE.sign};line-height:${LEADING.single}">${p.kept ? "+" : "\u2212"}</span>${p.label ? `<span>${p.label}</span>` : ""}`;
        el.style.transform = `translate(${Math.round(p.at[0] - 30)}px, ${Math.round(p.at[1] - 17)}px)`;
        el.style.display = "flex";
      }
      for (const [mask, el] of els) if (!parts.some((p) => p.mask === mask)) el.style.display = "none";
    },
  };
}

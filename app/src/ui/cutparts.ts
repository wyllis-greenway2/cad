// Cut (`in_294`): each part the selected bodies make has a round control with a plus (kept) or a minus (tossed) and its letter. Whether what is kept is joined or separate is a switch of the operation bar now (`in_595`).
// Subtract and Intersect ask about whole bodies with the same control (`in_2705`, `dec_boolean_cut`): a plus or a minus alone, with the words the interaction layer gives it (`title`).
// It only draws and reports clicks; which parts there are and what is kept is the interaction layer's.
import { C, CONTROL, LAYER, LEADING, SPACE, TEXT_SIZE, fontOf, SPACE_PX } from "../shared/style.ts";
import { pillShape } from "./look.ts";
export function createCutParts(host: HTMLElement, toggle: (mask: number) => void, swap: () => void) {
  const root = document.createElement("div");
  root.style.cssText = `position:fixed;left:0;top:0;width:0;height:0;z-index:${LAYER.control};font:${fontOf("body", "strong")}`;
  host.appendChild(root);
  const els = new Map<number, HTMLElement>();
  return {
    /** `parts`: where each control stands (page pixels), its letters and whether it is kept; null hides all. */
    update(parts: { mask: number; at: [number, number]; label: string; tip: string; kept: boolean; title?: string; swap?: boolean }[] | null) {
      if (!parts) { root.style.display = "none"; return; }
      root.style.display = "block";
      for (const p of parts) {
        let el = els.get(p.mask);
        if (!el) {
          el = document.createElement("div");
          // (the round pill with a 2 px edge of the paper: 34 and its edge, as high as before)
          el.style.cssText = pillShape({ height: CONTROL.normal + 4, pad: SPACE_PX.loose, bold: true, edge: C.paper, shadow: true }, `position:fixed;left:0;top:0;gap:${SPACE.close};cursor:pointer;user-select:none;-webkit-user-select:none;touch-action:manipulation`);
          el.addEventListener("pointerdown", (e) => e.stopPropagation());
          el.addEventListener("click", (e) => { e.stopPropagation(); if (el!.dataset.swap) swap(); else toggle(p.mask); });
          root.appendChild(el);
          el.dataset.guidePart = `cut${p.mask}`; // (the guide points at it, `dec_mini_lessons`)
          els.set(p.mask, el);
        }
        if (p.swap) el.dataset.swap = "1"; else delete el.dataset.swap;
        el.title = p.title ?? `${p.tip}: ${p.kept ? "kept (tap to toss it)" : "tossed (tap to keep it)"}`;
        el.style.background = p.swap ? C.paper : p.kept ? C.teal : C.faded;
        el.style.color = p.swap ? C.ink : p.kept ? C.ink : C.paper; // (words on teal are the ink; on the grey of a tossed piece, the paper)
        el.innerHTML = `<span style="font-size:${TEXT_SIZE.sign};line-height:${LEADING.single}">${p.swap ? "\u21c4" : p.kept ? "+" : "\u2212"}</span>${p.label ? `<span>${p.label}</span>` : ""}`;
        el.style.transform = `translate(${Math.round(p.at[0] - 30)}px, ${Math.round(p.at[1] - 17)}px)`;
        el.style.display = "flex";
      }
      for (const [mask, el] of els) if (!parts.some((p) => p.mask === mask)) el.style.display = "none";
    },
  };
}

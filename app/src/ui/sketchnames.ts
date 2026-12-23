// The sketches' names lying on their planes (`interaction/sketchnames.ts` says where): a press on one asks for its name to be typed.
import type { SketchNamePlaced } from "../interaction/sketchnames.ts";
import { C, fontOf } from "../shared/style.ts";

export function createSketchNames(host: HTMLElement, press: (id: string, name: string) => void) {
  const box = document.createElement("div");
  box.style.cssText = "position:absolute;inset:0;overflow:hidden;pointer-events:none";
  host.appendChild(box);
  const made = new Map<string, HTMLDivElement>();
  return {
    update(list: readonly SketchNamePlaced[]): void {
      const seen = new Set(list.map((n) => n.id));
      for (const [id, el] of made) if (!seen.has(id)) { el.remove(); made.delete(id); }
      for (const n of list) {
        let el = made.get(n.id);
        if (!el) {
          el = document.createElement("div");
          el.dataset.sketchName = n.id;
          el.title = "Rename this sketch";
          el.style.cssText = `position:absolute;left:0;top:0;transform-origin:0 0;white-space:nowrap;padding:2px 4px;cursor:text;pointer-events:auto;user-select:none;-webkit-user-select:none;font:${fontOf("body", "strong")}`;
          // the press is the name's own: nothing of the model under it is picked or drawn on
          for (const type of ["pointerdown", "pointerup", "mousedown", "mouseup", "dblclick"]) el.addEventListener(type, (e) => e.stopPropagation());
          el.addEventListener("click", (e) => { e.stopPropagation(); press(n.id, el!.dataset.name ?? ""); });
          box.appendChild(el);
          made.set(n.id, el);
        }
        if (el.dataset.name !== n.name) { el.dataset.name = n.name; el.textContent = n.name; } // (written only when it changes: the page's translator words the app's own names)
        el.style.color = n.grey ? C.textMuted : C.tealInk;
        el.style.opacity = n.grey ? "0.6" : "1";
        el.style.transform = `matrix(${n.matrix.map((x) => x.toFixed(3)).join(",")}) translateX(-50%)`;
      }
    },
  };
}

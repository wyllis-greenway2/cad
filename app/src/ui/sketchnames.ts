// The sketches' names lying on their planes (`interaction/sketchnames.ts` says where): a press on a name chooses its sketch and types over the name where it stands; beside it a pencil opens the sketch, a cross closes the open one.
import type { SketchNamePlaced } from "../interaction/sketchnames.ts";
import { plainField } from "./plainfield.ts";
import { iconSvg } from "./icons.ts";
import { C, fontOf, lineOf, RADIUS } from "../shared/style.ts";

export interface SketchNameActs {
  /** the sketch is chosen, as by a press on its lines */
  choose(id: string): void;
  rename(id: string, name: string): void;
  /** `open`: the sketch is the open one, to be closed; else it is opened */
  turn(id: string, open: boolean): void;
}
export function createSketchNames(host: HTMLElement, acts: SketchNameActs) {
  const box = document.createElement("div");
  box.style.cssText = "position:absolute;inset:0;overflow:hidden;pointer-events:none";
  host.appendChild(box);
  type Made = { el: HTMLDivElement; words: HTMLSpanElement; icon: HTMLButtonElement; open: boolean; name: string; input: HTMLInputElement | null };
  const made = new Map<string, Made>();
  // a press here is the label's own: nothing of the model under it is picked or drawn on
  const own = (el: HTMLElement): void => { for (const type of ["pointerdown", "pointerup", "mousedown", "mouseup", "click", "dblclick", "contextmenu"]) el.addEventListener(type, (e) => e.stopPropagation()); };
  const type = (id: string, m: Made): void => {
    if (m.input) return;
    const input = plainField(document.createElement("input"), "name", { keypad: false });
    input.maxLength = 60; input.value = m.name; input.size = Math.max(6, m.name.length + 1);
    input.style.cssText = `box-sizing:content-box;padding:2px 6px;border:${lineOf(C.teal, "bold")};border-radius:${RADIUS.row};background:${C.paper};color:${C.ink};font:${fontOf("large", "strong")};user-select:text;-webkit-user-select:text`;
    let done = false;
    const finish = (keep: boolean): void => {
      if (done) return;
      done = true; m.input = null; window.removeEventListener("pointerdown", away, true); input.replaceWith(m.words);
      const v = input.value.trim();
      if (keep && v && v !== m.name) acts.rename(id, v);
    };
    // (a press on the model keeps the focus where it was, so it is heard here: the name is kept and the box goes)
    const away = (e: Event): void => { if (e.target !== input) finish(true); };
    window.addEventListener("pointerdown", away, true);
    input.addEventListener("keydown", (k) => { k.stopPropagation(); if (k.key === "Enter") finish(true); else if (k.key === "Escape") finish(false); });
    input.addEventListener("blur", () => finish(true));
    m.input = input;
    m.words.replaceWith(input);
    input.focus(); input.select();
  };
  const make = (id: string): Made => {
    const el = document.createElement("div"), words = document.createElement("span"), icon = document.createElement("button");
    el.dataset.sketchName = id;
    el.style.cssText = `position:absolute;left:0;top:0;transform-origin:0 0;white-space:nowrap;display:flex;align-items:center;gap:4px;pointer-events:auto;user-select:none;-webkit-user-select:none;font:${fontOf("large", "strong")}`;
    words.style.cssText = "cursor:text;padding:2px 4px";
    words.title = "Rename this sketch";
    icon.type = "button";
    icon.style.cssText = `display:flex;align-items:center;justify-content:center;width:28px;height:28px;padding:0;border:${lineOf(C.line)};border-radius:${RADIUS.circle};background:${C.paper};color:inherit;cursor:pointer`;
    const m: Made = { el, words, icon, open: false, name: "", input: null };
    own(el);
    words.addEventListener("click", () => { acts.choose(id); type(id, m); });
    icon.addEventListener("click", () => acts.turn(id, m.open));
    el.append(words, icon);
    box.appendChild(el);
    made.set(id, m);
    return m;
  };
  return {
    update(list: readonly (SketchNamePlaced & { open: boolean })[]): void {
      const seen = new Set(list.map((n) => n.id));
      for (const [id, m] of made) if (!seen.has(id)) { made.delete(id); m.el.remove(); }
      for (const n of list) {
        const m = made.get(n.id) ?? make(n.id);
        if (m.name !== n.name) { m.name = n.name; m.words.textContent = n.name; } // (written only when it changes: the page's translator words the app's own names)
        if (m.open !== n.open || !m.icon.title) {
          m.open = n.open;
          m.icon.innerHTML = iconSvg(n.open ? "cross" : "pencil"); // i18n:ok markup
          m.icon.title = n.open ? "Close this sketch" : "Edit this sketch";
          m.icon.setAttribute("aria-label", m.icon.title);
        }
        m.el.style.color = n.grey ? C.textMuted : C.tealInk;
        m.el.style.opacity = n.grey && !m.input ? "0.6" : "1";
        // (while it is typed over it stands upright where it is, to be read and typed in)
        const matrix = m.input ? [1, 0, 0, 1, n.matrix[4], n.matrix[5]] : n.matrix;
        m.el.style.transform = `matrix(${matrix.map((x) => x.toFixed(3)).join(",")}) translateX(-50%)`;
      }
    },
  };
}

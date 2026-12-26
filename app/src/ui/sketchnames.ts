// The sketches' names lying on their planes (`interaction/sketchnames.ts` says where), each with a little arrow to its sketch: a press on a name chooses its sketch and types over the name where it stands. Beside the open
// sketch's name stands a cross that closes it; beside another's, a pencil that opens it and an eye that hides it, there while the pointer is on the name and a moment after (with no pointer to hover: while it is chosen).
import { clearOfNumbers, type Box, type SketchNamePlaced } from "../interaction/sketchnames.ts";
import { plainField } from "./plainfield.ts";
import { iconSvg } from "./icons.ts";
import { pillShape } from "./look.ts";
import { C, CONTROL, SPACE, fontOf, lineOf, RADIUS, PAD } from "../shared/style.ts";

export interface SketchNameActs {
  /** the sketch is chosen, as by a press on its lines */
  choose(id: string): void;
  rename(id: string, name: string): void;
  /** `open`: the sketch is the open one, to be closed; else it is opened */
  turn(id: string, open: boolean): void;
  hide(id: string): void;
  /** the sketch whose name or icons the pointer is on (null: none), to be lit whole in the view */
  hover(id: string | null): void;
}
const LINGER_MS = 1200; // (how long the pencil and the eye stay after the pointer has left)
export function createSketchNames(host: HTMLElement, acts: SketchNameActs) {
  const box = document.createElement("div");
  box.style.cssText = "position:absolute;inset:0;overflow:hidden;pointer-events:none";
  host.appendChild(box);
  type Made = { el: HTMLDivElement; words: HTMLSpanElement; icon: HTMLButtonElement; eye: HTMLButtonElement; acts: HTMLSpanElement; open: boolean; picked: boolean; over: boolean; grey: boolean; until: number; name: string; input: HTMLInputElement | null };
  const made = new Map<string, Made>();
  // a press here is the label's own: nothing of the model under it is picked or drawn on
  const own = (el: HTMLElement): void => { for (const type of ["pointerdown", "pointerup", "mousedown", "mouseup", "click", "dblclick", "contextmenu"]) el.addEventListener(type, (e) => e.stopPropagation()); };
  const type = (id: string, m: Made): void => {
    if (m.input) return;
    const input = plainField(document.createElement("input"), "name", { keypad: false });
    input.maxLength = 60; input.value = m.name; input.size = Math.max(6, m.name.length + 1);
    input.style.cssText = `box-sizing:content-box;padding:${PAD.label};border:${lineOf(C.teal, "bold")};border-radius:${RADIUS.small};background:${C.paper};color:${C.ink};font:${fontOf("large", "strong")};user-select:text;-webkit-user-select:text`;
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
  const noHover = window.matchMedia("(hover: none)"); // i18n:ok a media query
  const showActs = (m: Made): void => {
    const on = m.open || m.over || performance.now() < m.until || (noHover.matches && m.picked);
    m.acts.style.visibility = on ? "visible" : "hidden";
  };
  // teal under the pointer and while chosen, as other things that are (`in_3244`): the name, its arrow and its icons
  const paint = (m: Made): void => {
    const lit = !m.grey || m.over || !!m.input;
    m.el.style.color = lit ? C.tealStrong : C.faded;
    m.el.style.opacity = lit ? "1" : "0.8";
  };
  const round = (): HTMLButtonElement => {
    const b = document.createElement("button");
    b.type = "button";
    b.style.cssText = pillShape({ circle: true, height: CONTROL.small, ink: "inherit" }, "cursor:pointer");
    // (the one under the pointer or a finger is ringed and filled teal as well)
    const light = (on: boolean): void => { b.style.borderColor = on ? C.teal : C.line; b.style.background = on ? C.tealHover : C.paper; b.style.color = on ? C.tealStrong : "inherit"; };
    b.addEventListener("pointerenter", () => light(true));
    b.addEventListener("pointerdown", () => light(true));
    b.addEventListener("pointerleave", () => light(false));
    b.addEventListener("pointercancel", () => light(false));
    b.addEventListener("pointerup", (e) => { if (e.pointerType === "touch") light(false); });
    b.addEventListener("focus", () => { if (b.matches(":focus-visible")) light(true); });
    b.addEventListener("blur", () => light(false));
    return b;
  };
  const words = (b: HTMLButtonElement, icon: string, title: string): void => {
    b.innerHTML = iconSvg(icon); // i18n:ok markup
    b.title = title;
    b.setAttribute("aria-label", title);
  };
  const make = (id: string): Made => {
    const el = document.createElement("div"), text = document.createElement("span"), acting = document.createElement("span"), icon = round(), eye = round(), arrow = document.createElement("span");
    el.dataset.sketchName = id;
    el.style.cssText = `position:absolute;left:0;top:0;transform-origin:0 0;white-space:nowrap;display:flex;align-items:center;pointer-events:auto;user-select:none;-webkit-user-select:none;font:${fontOf("page", "strong")}`;
    text.style.cssText = `cursor:text;padding:${PAD.label}`;
    text.title = "Rename this sketch";
    // the arrow up to the sketch: a short stem and its head, in the name's own colour
    arrow.style.cssText = "position:absolute;left:50%;bottom:100%;width:10px;height:14px;margin-left:-5px;pointer-events:none";
    arrow.innerHTML = '<svg width="10" height="14" viewBox="0 0 10 14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 13V2M1.5 5.5 5 2l3.5 3.5"/></svg>'; // i18n:ok markup
    // (beside the name and out of its width, so the name stays under its arrow whether they show or not; no gap to the name, for the pointer to cross)
    acting.style.cssText = `position:absolute;left:100%;top:50%;transform:translateY(-50%);display:flex;gap:${SPACE.tight};padding-left:${SPACE.tight}`;
    words(eye, "eye", "Hide this sketch");
    const m: Made = { el, words: text, icon, eye, acts: acting, open: false, picked: false, over: false, grey: true, until: 0, name: "", input: null };
    own(el);
    el.addEventListener("pointerenter", (e) => { if (e.pointerType === "touch") return; m.over = true; showActs(m); paint(m); acts.hover(id); });
    el.addEventListener("pointerleave", (e) => { if (e.pointerType === "touch") return; m.over = false; paint(m); acts.hover(null); m.until = performance.now() + LINGER_MS; setTimeout(() => showActs(m), LINGER_MS + 20); });
    text.addEventListener("click", () => { acts.choose(id); type(id, m); });
    icon.addEventListener("click", () => acts.turn(id, m.open));
    eye.addEventListener("click", () => acts.hide(id));
    acting.append(icon, eye);
    el.append(arrow, text, acting);
    box.appendChild(el);
    made.set(id, m);
    return m;
  };
  return {
    /** whether this name is being typed over (it then stays, whatever stands before it) */
    typing: (id: string): boolean => !!made.get(id)?.input,
    /** `avoid`: the boxes on the page of the numbers that are shown; a name that would lie on one moves off it. */
    update(list: readonly (SketchNamePlaced & { open: boolean; picked: boolean; cut: boolean })[], avoid: readonly Box[] = []): void {
      const seen = new Set(list.map((n) => n.id));
      for (const [id, m] of made) if (!seen.has(id)) { made.delete(id); m.el.remove(); if (m.over) acts.hover(null); } // (a name that goes from under the pointer, hidden by its eye, hears no leave)
      for (const n of list) {
        const m = made.get(n.id) ?? make(n.id);
        if (m.name !== n.name) { m.name = n.name; m.words.textContent = n.name; } // (written only when it changes: the page's translator words the app's own names)
        if (m.open !== n.open || !m.icon.title) {
          m.open = n.open;
          words(m.icon, n.open ? "cross" : "pencil", n.cut ? (n.open ? "Exit this cut" : "Edit this cut") : n.open ? "Close this sketch" : "Edit this sketch");
          if (n.cut) { m.words.title = "Rename this cut"; words(m.eye, "eye", "Hide this cut"); }
          m.eye.style.display = n.open ? "none" : "flex";
        }
        m.picked = n.picked;
        showActs(m);
        m.grey = n.grey;
        paint(m);
        // (while it is typed over it stands upright where it is, to be read and typed in)
        const matrix = m.input ? [1, 0, 0, 1, n.matrix[4], n.matrix[5]] : n.matrix;
        const place = (dx: number, dy: number): void => { m.el.style.transform = `matrix(${[...matrix.slice(0, 4), matrix[4]! + dx, matrix[5]! + dy].map((x) => x!.toFixed(3)).join(",")}) translateX(-50%)`; };
        place(0, 0);
        if (m.input || !avoid.length) continue;
        const a = m.words.getBoundingClientRect(), b = m.acts.style.visibility === "visible" ? m.acts.getBoundingClientRect() : a; // (the name and the icons beside it)
        const [dx, dy] = clearOfNumbers([Math.min(a.left, b.left), Math.min(a.top, b.top), Math.max(a.right, b.right), Math.max(a.bottom, b.bottom)], avoid);
        if (dx || dy) place(dx, dy);
      }
    },
  };
}

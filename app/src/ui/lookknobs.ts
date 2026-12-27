// The knobs of the light and the picture (`dec_look_controls`): they stand beside the column the XYZ button opens. A knob is turned by dragging round it, up and down, or with the arrow keys; a double click gives it its usual place.
import { textButton } from "./look.ts";
import { C, LAYER, RADIUS, SHADOW, SPACE, TEXT_SIZE, lineOf, fontOf } from "../shared/style.ts";
import { t } from "../shared/i18n.ts";

export interface Knob {
  label: string;
  /** the knob's places: whole numbers from `min` to `max` */
  min: number; max: number; step: number; usual: number;
  /** goes all the way round, past the last place to the first */
  round?: boolean;
  now(): number; set(v: number): void;
  words(v: number): string;
}

export function createLookKnobs(host: HTMLElement, knobs: Knob[], reset: () => void) {
  const card = document.createElement("div");
  card.style.cssText = `position:fixed;display:none;grid-template-columns:repeat(3,64px);gap:${SPACE.close};padding:${SPACE.close};background:${C.paper};border:${lineOf(C.line)};border-radius:${RADIUS.card};box-shadow:${SHADOW.knob};z-index:${LAYER.topButton};font:${fontOf("note")};user-select:none;-webkit-user-select:none;touch-action:none;box-sizing:border-box`;
  for (const type of ["pointerdown", "pointerup", "wheel", "click", "dblclick", "contextmenu"]) card.addEventListener(type, (e) => { e.stopPropagation(); if (type === "contextmenu") e.preventDefault(); });
  const draws = knobs.map((k) => {
    const box = document.createElement("div");
    box.style.cssText = "display:flex;flex-direction:column;align-items:center;gap:2px;text-align:center";
    const name = document.createElement("div");
    name.textContent = t(k.label);
    name.style.cssText = `font-size:${TEXT_SIZE.small};line-height:1.2`;
    const dial = document.createElement("div");
    dial.tabIndex = 0;
    dial.setAttribute("role", "slider");
    dial.setAttribute("aria-label", t(k.label));
    dial.style.cssText = `width:44px;height:44px;border-radius:50%;border:${lineOf(C.ink, "bold")};position:relative;cursor:grab;box-sizing:border-box;flex:none`;
    const hand = document.createElement("span");
    hand.style.cssText = `position:absolute;left:50%;top:50%;width:3px;height:17px;margin:-17px 0 0 -1.5px;background:${C.teal};border-radius:2px;transform-origin:50% 100%`;
    dial.appendChild(hand);
    const said = document.createElement("div");
    said.style.cssText = `font-size:${TEXT_SIZE.small};color:${C.faded};line-height:1.2`;
    box.append(name, dial, said);
    card.appendChild(box);
    const span = k.max - k.min;
    // (a knob that goes round points where its value is, the light's own way; the others sweep from lower left to lower right)
    const turnOf = (v: number): number => (k.round ? 90 - v : -135 + ((v - k.min) / span) * 270);
    let last = "";
    const draw = (): void => {
      const v = k.now(), words = k.words(v), key = `${v}|${words}`;
      if (key === last) return;
      last = key;
      hand.style.transform = `rotate(${turnOf(v)}deg)`;
      said.textContent = t(words);
      dial.setAttribute("aria-valuenow", String(v)); dial.setAttribute("aria-valuetext", t(words));
    };
    const to = (v: number): void => {
      const stepped = Math.round(v / k.step) * k.step;
      k.set(k.round ? ((stepped % (span + 1)) + span + 1) % (span + 1) : Math.min(k.max, Math.max(k.min, stepped)));
      draw();
    };
    let drag: { x: number; y: number; from: number } | null = null;
    dial.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: e.clientY, from: k.now() }; dial.setPointerCapture(e.pointerId); });
    dial.addEventListener("pointermove", (e) => {
      if (!drag) return;
      if (k.round) { // (turned by where the pointer is round its middle; near the middle that says nothing)
        const r = dial.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
        if (Math.hypot(dx, dy) > 5) to((Math.atan2(-dy, dx) * 180) / Math.PI);
      } else to(drag.from + ((e.clientX - drag.x - (e.clientY - drag.y)) / 150) * span);
    });
    for (const type of ["pointerup", "pointercancel"]) dial.addEventListener(type, () => { drag = null; });
    dial.addEventListener("dblclick", () => to(k.usual));
    dial.addEventListener("keydown", (e) => {
      const by = e.key === "ArrowUp" || e.key === "ArrowRight" ? 1 : e.key === "ArrowDown" || e.key === "ArrowLeft" ? -1 : 0;
      if (!by) return;
      e.preventDefault(); e.stopPropagation();
      to(k.now() + by * (k.round ? 5 : Math.max(k.step, span / 20)));
    });
    return draw;
  });
  const usual = textButton("Usual light", { click: () => { reset(); for (const d of draws) d(); } });
  usual.style.gridColumn = "1 / -1";
  card.appendChild(usual);
  host.appendChild(card);
  return {
    /** `beside`: the box of the XYZ column while it is open, or null. */
    update(beside: { left: number; bottom: number } | null): void {
      card.style.display = beside ? "grid" : "none";
      if (!beside) return;
      card.style.right = `${Math.max(8, window.innerWidth - beside.left + 8)}px`;
      card.style.bottom = `${window.innerHeight - beside.bottom}px`;
      for (const d of draws) d();
    },
  };
}

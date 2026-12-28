// The select tool's choices in the bottom bar: how it selects (the first thing seen or through all), what, in which shape and how wide the round brush is. There while the tool is on, and while Ctrl is held.
import { onPress, pillCss } from "./look.ts";
import { C, SPACE } from "../shared/style.ts";
import { t } from "../shared/i18n.ts";
import { SHAPES, WHATS, SHAPE_WORDS, WHAT_WORDS, RADIUS_LEAST, RADIUS_MOST, type PickSet } from "../interaction/pickarea.ts";

export function createSelectBar(host: HTMLElement, on: { set(change: Partial<PickSet>): void; done(): void }) {
  let now: PickSet | null = null;
  const button = (press: () => void): HTMLButtonElement => {
    const b = document.createElement("button");
    b.type = "button";
    b.style.cssText = `${pillCss()};flex:none;align-self:center;display:none`;
    onPress(b, press);
    host.appendChild(b);
    return b;
  };
  const after = <T,>(list: readonly T[], x: T): T => list[(list.indexOf(x) + 1) % list.length]!;
  const reach = button(() => now && on.set({ through: !now.through }));
  const what = button(() => now && on.set({ what: after(WHATS, now.what) }));
  const shape = button(() => now && on.set({ shape: after(SHAPES, now.shape) }));
  const size = document.createElement("label"), words = document.createElement("span"), slider = document.createElement("input");
  size.style.cssText = `display:none;flex:none;align-self:center;align-items:center;gap:${SPACE.row};white-space:nowrap;color:${C.ink};font:inherit`;
  slider.type = "range"; slider.min = String(RADIUS_LEAST); slider.max = String(RADIUS_MOST); slider.step = "1";
  slider.style.cssText = `width:100px;accent-color:${C.teal};touch-action:pan-y`;
  slider.addEventListener("input", () => on.set({ radius: Number(slider.value) }));
  size.append(words, slider);
  host.appendChild(size);
  const done = button(() => on.done());
  const all = [reach, what, shape, size, done];
  let last = "";
  return {
    els: all as readonly HTMLElement[],
    /** null: not there. `tool`: the select tool is on, so it has a button that puts it away. */
    update(of: { set: PickSet; tool: boolean } | null): void {
      const key = of ? JSON.stringify(of) : "";
      if (key === last) return;
      last = key;
      now = of?.set ?? null;
      for (const el of all) { el.style.display = "none"; delete el.dataset.on; }
      if (!of) return;
      const show = (el: HTMLElement, text?: string): void => { el.style.display = "inline-flex"; el.dataset.on = "1"; if (text !== undefined) el.textContent = t(text); };
      show(reach, of.set.through ? "Select through all" : "Select first");
      show(what, WHAT_WORDS[of.set.what]);
      show(shape, SHAPE_WORDS[of.set.shape]);
      if (of.set.shape === "round") { show(size); words.textContent = t("Circle size"); slider.setAttribute("aria-label", t("Circle size")); slider.value = String(Math.round(of.set.radius)); }
      if (of.tool) show(done, "Done");
    },
  };
}

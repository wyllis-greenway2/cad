// The bar of the exploded view (`dec_feature_assembly_aids`, `in_2704`): its name, one slider for how far apart the bodies are drawn, and a cross that goes back to the assembled view. It only shows what the
// frame says and says what the person did; it stands where the motion bar stands (the two are never up together: the exploded view is not begun while a joint is played).
import { pillCss, WHITE_PILL } from "./look.ts";
import type { Frame } from "../interaction/frame.ts";
import { C, SPACE } from "../shared/style.ts";
import { settings } from "../shared/settings.ts";

export function createExplodeBar(host: HTMLElement, at: (amount: number) => void, close: () => void, view: (act: "pick" | "new" | "delete" | "reset", index?: number) => void) {
  const a = settings.assembly;
  const bar = document.createElement("div");
  bar.style.cssText = WHITE_PILL + `;bottom:calc(${a.barLiftPx}px + var(--bar-h, 0px));left:50%;transform:translateX(-50%);pointer-events:auto;gap:${SPACE.loose};flex-wrap:wrap;justify-content:center;width:max-content;max-width:94vw`;
  bar.setAttribute("data-explode-bar", "");
  const name = document.createElement("span");
  name.textContent = "Exploded view";
  name.title = "The bodies are drawn apart to show how they go together. The model is not changed";
  const slider = document.createElement("input");
  slider.type = "range"; slider.min = "0"; slider.step = "any";
  slider.style.cssText = `width:min(${a.explodeSliderVw}vw,${a.explodeSliderPx}px);accent-color:${C.go}`;
  slider.title = "How far apart the bodies are drawn (at the left: the assembly as it is)";
  const x = document.createElement("span");
  x.textContent = "✕"; x.title = "Back to the assembled view (Esc)"; x.style.cssText = `cursor:pointer;padding:0 ${SPACE.tight};user-select:none`;
  const views = document.createElement("select");
  views.title = "The saved exploded views";
  views.addEventListener("change", () => { view("pick", views.selectedIndex); views.blur(); });
  const button = (label: string, title: string, act: "new" | "delete" | "reset") => {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = label; b.title = title;
    b.style.cssText = `${pillCss("light", "bar")};flex:none;cursor:pointer`;
    b.addEventListener("click", () => { view(act); b.blur(); });
    return b;
  };
  const reset = button("Reset", "Put the dragged bodies back", "reset");
  bar.append(name, views, button("New view", "Save a copy to change", "new"), reset, button("Delete view", "Delete this exploded view", "delete"), slider, x);
  let listed = "";
  host.appendChild(bar);
  slider.addEventListener("input", () => at(Number(slider.value)));
  slider.addEventListener("pointerup", () => slider.blur()); // (keys go to the page again: Esc goes back to the assembled view)
  x.addEventListener("pointerup", (e) => { e.stopPropagation(); close(); });
  for (const ev of ["pointerdown", "pointerup", "pointermove", "wheel"]) bar.addEventListener(ev, (e) => e.stopPropagation()); // (the page behind does not take them)
  let shown = false;
  return {
    update(v: Frame["explodeBar"]) {
      if (!v) { if (shown) { bar.style.display = "none"; shown = false; } return; }
      if (!shown) { bar.style.display = "flex"; shown = true; }
      slider.max = String(v.max);
      const names = JSON.stringify(v.views);
      if (names !== listed) { listed = names; views.replaceChildren(...v.views.map((n) => new Option(n))); }
      views.selectedIndex = v.at;
      reset.disabled = !v.moved;
      if (document.activeElement !== slider) slider.value = String(v.amount);
    },
  };
}

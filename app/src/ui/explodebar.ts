// The bar of the exploded view (`dec_feature_assembly_aids`, `in_2704`): its name, one slider for how far apart the bodies are drawn, and a cross that goes back to the assembled view. It only shows what the
// frame says and says what the person did; it stands where the motion bar stands (the two are never up together: the exploded view is not begun while a joint is played).
import { pillCss, WHITE_PILL } from "./look.ts";
import type { Frame } from "../interaction/frame.ts";
import { C, SPACE } from "../shared/style.ts";
import { settings } from "../shared/settings.ts";

export function createExplodeBar(host: HTMLElement, at: (amount: number) => void, close: () => void, reset: () => void) {
  const a = settings.assembly;
  const bar = document.createElement("div");
  bar.style.cssText = WHITE_PILL + `;bottom:calc(var(--row-h, calc(${a.barLiftPx}px + var(--bar-h, 0px))) + ${SPACE.loose});left:50%;transform:translateX(-50%);pointer-events:auto;gap:${SPACE.loose};flex-wrap:wrap;justify-content:center;width:max-content;max-width:94vw`;
  bar.setAttribute("data-explode-bar", "");
  const name = document.createElement("span");
  name.textContent = "Exploded view";
  name.title = "The bodies are drawn apart to show how they go together. The model is not changed";
  const slider = document.createElement("input");
  slider.type = "range"; slider.min = "0"; slider.step = "any";
  slider.style.cssText = `width:min(${a.explodeSliderVw}vw,${a.explodeSliderPx}px);accent-color:${C.teal}`;
  slider.title = "How far apart the bodies are drawn (at the left: the assembly as it is)";
  slider.dataset.guidePart = "explodeSlider"; // (the guide points at it, `dec_mini_lessons`)
  const x = document.createElement("span");
  x.textContent = "✕"; x.title = "Back to the assembled view (Esc)"; x.style.cssText = `cursor:pointer;padding:0 ${SPACE.tight};user-select:none`;
  const back = document.createElement("button");
  back.type = "button"; back.textContent = "Reset"; back.title = "Put the dragged bodies back";
  back.style.cssText = `${pillCss("light", "bar")};flex:none;cursor:pointer`;
  back.addEventListener("click", () => { reset(); back.blur(); });
  bar.append(name, back, slider, x);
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
      back.disabled = !v.moved;
      if (document.activeElement !== slider) slider.value = String(v.amount);
    },
  };
}

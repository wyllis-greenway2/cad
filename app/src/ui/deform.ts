// What the Deform cage tool shows (`dec_deform_cage`): the points to drag, over the view, and in the bar how much of the warp is taken out and how many points there are.
import { textButton, onPress } from "./look.ts";
import { C, LAYER } from "../shared/style.ts";
import { t } from "../shared/i18n.ts";

export function createDeformUi(host: HTMLElement, on: { flatten(amount: number): void; points(): void }) {
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.style.cssText = `position:fixed;inset:0;width:100%;height:100%;pointer-events:none;display:none;z-index:${LAYER.window}`;
  host.append(svg);
  const flat = document.createElement("label");
  flat.style.cssText = `display:none;flex:none;align-items:center;gap:8px;white-space:nowrap;color:${C.ink};font:inherit`;
  const words = document.createElement("span"), slider = document.createElement("input");
  slider.type = "range"; slider.min = "0"; slider.max = "100"; slider.step = "5"; slider.style.cssText = `width:110px;accent-color:${C.teal}`;
  flat.append(words, slider);
  // (the points are made again when the slider is let go, not at every step of the way: a large mesh takes a moment)
  slider.addEventListener("change", () => on.flatten(Number(slider.value) / 100));
  const points = textButton("Cage points", {});
  points.style.display = "none"; points.style.flex = "none"; points.style.whiteSpace = "nowrap";
  onPress(points, () => on.points());
  const dots: SVGCircleElement[] = [];
  return {
    els: [flat, points] as readonly HTMLElement[],
    show(of: { flat: number; points: number }): void {
      flat.style.display = "inline-flex"; points.style.display = "inline-flex"; svg.style.display = "block";
      words.textContent = t("Flatten");
      slider.value = String(Math.round(of.flat * 100));
      points.textContent = `${t("Cage points")}: ${of.points}`;
    },
    /** the points on the screen; one is in hand */
    draw(at: readonly (readonly [number, number])[], held: number | null): void {
      while (dots.length < at.length) {
        const c = document.createElementNS(NS, "circle");
        c.style.cssText = `stroke:${C.teal};stroke-width:2`;
        svg.append(c); dots.push(c);
      }
      dots.forEach((c, i) => {
        const p = at[i];
        c.style.display = p ? "" : "none";
        if (!p) return;
        c.setAttribute("cx", String(p[0])); c.setAttribute("cy", String(p[1])); c.setAttribute("r", i === held ? "8" : "6");
        c.style.fill = i === held ? C.teal : "#fff";
      });
    },
    hide(): void { flat.style.display = "none"; points.style.display = "none"; svg.style.display = "none"; },
  };
}

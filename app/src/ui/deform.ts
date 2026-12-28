// What the Deform cage tool shows (`dec_deform_cage`): the points to drag, over the view, and in the bar how much of the warp is taken out and how many points there are.
import { textButton, onPress, numberBoxCss } from "./look.ts";
import { plainField } from "./plainfield.ts";
import { lengthBoxText, typedLength, unitName } from "../shared/units.ts";
import { C, LAYER } from "../shared/style.ts";
import { t } from "../shared/i18n.ts";

/** An arrow of the mover on the picked points: its letter, where it starts and ends on the page. */
export interface Arrow { axis: 0 | 1 | 2; from: readonly [number, number]; to: readonly [number, number] }

export function createDeformUi(host: HTMLElement, on: { flatten(amount: number): void; points(): void; /** the picked points stand `mm` along `axis` from where the cage had them */ offset(axis: 0 | 1 | 2, mm: number): void }) {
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
  const area = document.createElementNS(NS, "rect"); // (a drag select's rectangle)
  area.style.cssText = `display:none;fill:${C.teal};fill-opacity:.12;stroke:${C.teal};stroke-width:1.5;stroke-dasharray:5 4`;
  svg.append(area);
  const arrows = [0, 1, 2].map((k) => {
    const g = document.createElementNS(NS, "g"), line = document.createElementNS(NS, "line"), head = document.createElementNS(NS, "polygon"), name = document.createElementNS(NS, "text");
    line.style.cssText = `stroke:${C.teal};stroke-width:3`; head.style.fill = C.teal;
    name.style.cssText = `fill:${C.ink};font:bold 13px sans-serif;text-anchor:middle;dominant-baseline:middle`;
    name.textContent = "XYZ"[k]!;
    g.append(line, head, name); svg.append(g);
    return { g, line, head, name };
  });
  // how far the picked points have gone along each way: typed in for an exact move
  const move = document.createElement("span");
  move.style.cssText = `display:none;flex:none;align-items:center;gap:6px;white-space:nowrap;color:${C.ink};font:inherit`;
  const last = ["", "", ""];
  const boxes = ([0, 1, 2] as const).map((k) => {
    const label = document.createElement("label"), input = document.createElement("input");
    label.style.cssText = "display:inline-flex;align-items:center;gap:3px";
    label.append("XYZ"[k]!, input);
    plainField(input, "signed");
    input.setAttribute("aria-label", "XYZ"[k]!);
    input.style.cssText = numberBoxCss({ width: 58 });
    const commit = (): void => {
      if (input.value === last[k]) return;
      const mm = typedLength(input.value);
      if (mm === null) input.value = last[k]!; else on.offset(k, mm);
    };
    input.addEventListener("focus", () => input.select());
    input.addEventListener("change", commit);
    // (Enter and Escape are the box's own while it is typed in: they do not put the tool down)
    input.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") { commit(); input.blur(); } else if (e.key === "Escape") { input.value = last[k]!; input.blur(); } });
    move.append(label);
    return input;
  });
  const unit = document.createElement("span");
  move.append(unit);
  return {
    els: [flat, points, move] as readonly HTMLElement[],
    show(of: { flat: number; points: number }): void {
      flat.style.display = "inline-flex"; points.style.display = "inline-flex"; svg.style.display = "block";
      words.textContent = t("Flatten");
      slider.value = String(Math.round(of.flat * 100));
      points.textContent = `${t("Cage points")}: ${of.points}`;
    },
    /** the points on the screen, the picked ones filled; the mover's arrows on them, and how far they have gone (null: none is picked) */
    draw(at: readonly (readonly [number, number])[], picked: ReadonlySet<number>, mover: readonly Arrow[], gone: readonly number[] | null): void {
      move.style.display = gone ? "inline-flex" : "none";
      unit.textContent = unitName("mm");
      if (gone) boxes.forEach((input, k) => {
        const text = lengthBoxText(gone[k]!);
        if (document.activeElement === input && text === last[k]) return; // (being typed in)
        last[k] = text; input.value = text;
      });
      arrows.forEach((a, k) => {
        const m = mover.find((x) => x.axis === k);
        a.g.style.display = m ? "" : "none";
        if (!m) return;
        const [fx, fy] = m.from, [tx, ty] = m.to, long = Math.hypot(tx - fx, ty - fy) || 1, ux = (tx - fx) / long, uy = (ty - fy) / long;
        a.line.setAttribute("x1", String(fx)); a.line.setAttribute("y1", String(fy)); a.line.setAttribute("x2", String(tx)); a.line.setAttribute("y2", String(ty));
        a.head.setAttribute("points", `${tx + ux * 10},${ty + uy * 10} ${tx - uy * 5},${ty + ux * 5} ${tx + uy * 5},${ty - ux * 5}`);
        a.name.setAttribute("x", String(tx + ux * 20)); a.name.setAttribute("y", String(ty + uy * 20));
      });
      while (dots.length < at.length) { // (the points are drawn over the arrows)
        const c = document.createElementNS(NS, "circle");
        c.style.cssText = `stroke:${C.teal};stroke-width:2`;
        svg.append(c); dots.push(c);
      }
      dots.forEach((c, i) => {
        const p = at[i];
        c.style.display = p ? "" : "none";
        if (!p) return;
        c.setAttribute("cx", String(p[0])); c.setAttribute("cy", String(p[1])); c.setAttribute("r", picked.has(i) ? "8" : "6");
        c.style.fill = picked.has(i) ? C.teal : "#fff";
      });
    },
    /** the rectangle being dragged, two corners on the page; null: none */
    box(of: readonly [number, number, number, number] | null): void {
      area.style.display = of ? "" : "none";
      if (!of) return;
      const [x0, y0, x1, y1] = of;
      area.setAttribute("x", String(Math.min(x0, x1))); area.setAttribute("y", String(Math.min(y0, y1))); area.setAttribute("width", String(Math.abs(x1 - x0))); area.setAttribute("height", String(Math.abs(y1 - y0)));
    },
    hide(): void { area.style.display = "none"; move.style.display = "none"; flat.style.display = "none"; points.style.display = "none"; svg.style.display = "none"; },
  };
}

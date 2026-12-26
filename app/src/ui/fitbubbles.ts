// The mark on a face that has a clearance (`dec_clearance_tool`): a bubble of the clearance surface's size, with an arrow to that surface from the side away from the original one, along the surface's direction.
// The original surface has its usual pull arrow and number (tagged Original) and nothing more. A press on this bubble opens the clearance list, and it can be dragged off (`in_3471`). It only draws.
import { bubbleCss } from "./look.ts";
import { C, LAYER, SPACE, WEIGHT } from "../shared/style.ts";
import { dragByHand } from "./bubbledrag.ts";

type At = [number, number];
/** An arrow's length on the screen, px. */
const LENGTH = 44;
const HEAD = 9;

export interface FitArrow { tip: At; tail: At }
/** The arrow to the clearance surface, from the two surface points on the screen and `toward`, a point a little further from the original surface away from the clearance one (it gives the direction, however small the gap). */
export function fitArrow(original: At, clearance: At, toward: At): FitArrow {
  const l = Math.hypot(toward[0] - original[0], toward[1] - original[1]);
  const d: At = l > 1e-6 ? [(toward[0] - original[0]) / l, (toward[1] - original[1]) / l] : [0, -1]; // (seen head on: from below)
  return { tip: clearance, tail: [clearance[0] - d[0] * LENGTH, clearance[1] - d[1] * LENGTH] };
}

export function createFitBubbles(host: HTMLElement, open: () => void) {
  const NS = "http://www.w3.org/2000/svg";
  const lines = document.createElementNS(NS, "svg");
  lines.style.cssText = `position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none;z-index:${LAYER.window};display:none`;
  const arrow = () => {
    const shaft = document.createElementNS(NS, "polyline"), head = document.createElementNS(NS, "polygon");
    shaft.style.stroke = C.faded; shaft.setAttribute("fill", "none"); shaft.setAttribute("stroke-width", "1.5");
    head.style.fill = C.faded;
    lines.append(shaft, head);
    /** from the bubble's middle, by the tail, into the tip: the last run is along the surface's direction */
    return (from: At, tail: At, tip: At): void => {
      const l = Math.hypot(tip[0] - tail[0], tip[1] - tail[1]) || 1, u: At = [(tip[0] - tail[0]) / l, (tip[1] - tail[1]) / l];
      const base: At = [tip[0] - u[0] * HEAD, tip[1] - u[1] * HEAD];
      shaft.setAttribute("points", [from, tail, base].map((p) => p.join(",")).join(" "));
      head.setAttribute("points", [tip, [base[0] - u[1] * HEAD / 2.5, base[1] + u[0] * HEAD / 2.5], [base[0] + u[1] * HEAD / 2.5, base[1] - u[0] * HEAD / 2.5]].map((p) => p.join(",")).join(" "));
    };
  };
  const toClearance = arrow();
  const el = document.createElement("div");
  el.style.cssText = bubbleCss(C.line, `position:fixed;left:0;top:0;display:none;z-index:${LAYER.window};cursor:pointer;gap:${SPACE.close}`);
  const tag = document.createElement("span");
  tag.textContent = "Clearance";
  tag.style.cssText = "opacity:.6";
  const value = document.createElement("span");
  value.style.cssText = `font-weight:${WEIGHT.strong}`;
  const originalTag = document.createElement("span");
  originalTag.textContent = "Original";
  originalTag.style.cssText = "opacity:.6";
  const original = document.createElement("span");
  original.style.cssText = `font-weight:${WEIGHT.strong}`;
  el.append(originalTag, original, tag, value);
  el.addEventListener("click", (e) => { e.stopPropagation(); open(); });
  el.addEventListener("pointerdown", (e) => e.stopPropagation());
  host.append(lines, el);
  let held: At | null = null, spot: At = [0, 0]; // (where the clearance bubble was dragged to, from the tip of its arrow)
  let last: [(FitArrow & { value: string; original?: string }) | null, DOMRect | null] = [null, null];
  const middle = (box: DOMRect): At => [box.left + box.width / 2, box.top + box.height / 2];
  /** `number`: where the face pull's own bubble stands, which this one keeps off */
  const draw = (marks: (FitArrow & { value: string; original?: string }) | null, number: DOMRect | null): void => {
      lines.style.display = el.style.display = "none";
      last = [marks, number];
      if (!marks) { held = null; return; }
      lines.style.display = "block";
      el.style.display = "flex";
      value.textContent = marks.value;
      originalTag.style.display = original.style.display = marks.original === undefined ? "none" : "";
      original.textContent = marks.original ?? "";
      // past its arrow's tail, clear of it
      const { tip, tail } = marks;
      const u: At = [(tail[0] - tip[0]) / LENGTH, (tail[1] - tip[1]) / LENGTH];
      const reach = (Math.abs(u[0]) * el.offsetWidth + Math.abs(u[1]) * el.offsetHeight) / 2 + 2;
      spot = tip;
      el.style.left = `${Math.max(4, held ? tip[0] + held[0] : tail[0] + u[0] * reach - el.offsetWidth / 2)}px`;
      el.style.top = `${Math.max(4, held ? tip[1] + held[1] : tail[1] + u[1] * reach - el.offsetHeight / 2)}px`;
      let box = el.getBoundingClientRect();
      if (!held && number && box.left < number.right && box.right > number.left && box.top < number.bottom && box.bottom > number.top) { // (over the number's bubble: above or below it, whichever is nearer)
        el.style.top = `${Math.max(4, box.top + box.height / 2 < number.top + number.height / 2 ? number.top - box.height - 6 : number.bottom + 6)}px`;
        box = el.getBoundingClientRect();
      }
      toClearance(middle(box), tail, tip);
  };
  dragByHand(el, (left, top) => { held = [left - spot[0], top - spot[1]]; draw(...last); });
  return {
    update: draw,
  };
}

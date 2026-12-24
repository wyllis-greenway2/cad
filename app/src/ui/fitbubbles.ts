// The two marks on a face that has a clearance (`dec_clearance_tool`): a dashed line from the face pull's number (tagged Reference) to the true surface, and a bubble of the clearance surface's size with its own
// dashed line. A press on that one opens the clearance list; it can be dragged off (`in_3468`). It only draws.
import { bubbleCss } from "./look.ts";
import { C, LAYER, SPACE, WEIGHT } from "../shared/style.ts";
import { dragByHand } from "./bubbledrag.ts";

export interface FitMarks { reference: [number, number]; clearance: [number, number]; value: string }

export function createFitBubbles(host: HTMLElement, open: () => void) {
  const NS = "http://www.w3.org/2000/svg";
  const lines = document.createElementNS(NS, "svg");
  lines.style.cssText = `position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none;z-index:${LAYER.window};display:none`;
  const leader = (): SVGLineElement => { const l = document.createElementNS(NS, "line"); l.style.stroke = C.faded; l.setAttribute("stroke-width", "1.2"); l.setAttribute("stroke-dasharray", "4 3"); lines.appendChild(l); return l; };
  const toReference = leader(), toClearance = leader();
  const el = document.createElement("div");
  el.style.cssText = bubbleCss(C.line, `position:fixed;left:0;top:0;display:none;z-index:${LAYER.window};cursor:pointer;gap:${SPACE.close}`);
  const tag = document.createElement("span");
  tag.textContent = "Clearance";
  tag.style.cssText = "opacity:.6";
  const value = document.createElement("span");
  value.style.cssText = `font-weight:${WEIGHT.strong}`;
  el.append(tag, value);
  el.addEventListener("click", (e) => { e.stopPropagation(); open(); });
  el.addEventListener("pointerdown", (e) => e.stopPropagation());
  host.append(lines, el);
  let held: [number, number] | null = null, spot: [number, number] = [0, 0], last: [FitMarks, DOMRect | null] | null = null; // (where it was dragged to, from its spot)
  const join = (l: SVGLineElement, box: DOMRect, to: readonly [number, number]): void => {
    for (const [k, v] of [["x1", box.left + box.width / 2], ["y1", box.top + box.height / 2], ["x2", to[0]], ["y2", to[1]]] as const) l.setAttribute(k, String(v));
  };
  const draw = (marks: FitMarks | null, number: DOMRect | null): void => {
      lines.style.display = el.style.display = "none";
      last = marks ? [marks, number] : null;
      if (!marks) { held = null; return; }
      lines.style.display = "block";
      el.style.display = "flex";
      value.textContent = marks.value;
      const [x, y] = marks.clearance;
      // up and to the left of its spot; where the number's bubble stands there, down and to the right
      const place = (dx: number, dy: number): DOMRect => { el.style.left = `${Math.max(4, x + dx)}px`; el.style.top = `${Math.max(4, y + dy)}px`; return el.getBoundingClientRect(); };
      spot = [x, y];
      let box = held ? place(held[0], held[1]) : place(-el.offsetWidth - 40, -el.offsetHeight - 40);
      if (!held && number && box.left < number.right && box.right > number.left && box.top < number.bottom && box.bottom > number.top) box = place(40, 40);
      join(toClearance, box, marks.clearance);
      toReference.style.display = number ? "" : "none";
      if (number) join(toReference, number, marks.reference);
  };
  dragByHand(el, (left, top) => { held = [left - spot[0], top - spot[1]]; if (last) draw(...last); });
  return {
    /** `number`: where the face pull's own bubble stands. */
    update: draw,
  };
}

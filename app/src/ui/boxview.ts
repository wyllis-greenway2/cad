// The rectangle of a drag select (`in_230`): a thin teal outline with a light fill; dashed when it also picks what it only touches (dragged from the right). It only draws; the pointer goes to the page as usual.
import { C, LAYER, lineOf } from "../shared/style.ts";
export function createBoxView(host: HTMLElement) {
  const el = document.createElement("div");
  el.style.cssText = `position:fixed;left:0;top:0;display:none;box-sizing:border-box;pointer-events:none;z-index:${LAYER.control};background:${C.tealVeil};border:${lineOf(C.teal, "fine")}`;
  host.appendChild(el);
  // the round brush and a loop drawn free
  const NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg"), trail = document.createElementNS(NS, "path"), brush = document.createElementNS(NS, "circle");
  svg.style.cssText = `position:fixed;inset:0;width:100%;height:100%;display:none;pointer-events:none;z-index:${LAYER.control}`;
  brush.style.cssText = `fill:${C.tealVeil};stroke:${C.teal};stroke-width:1.5`;
  svg.append(trail, brush);
  host.appendChild(svg);
  return {
    /** `box`: page pixels (null: hide). */
    update(box: { x0: number; y0: number; x: number; y: number; touching: boolean; shape?: "box" | "round" | "free"; path?: readonly (readonly [number, number])[]; radius?: number } | null, left = 0, top = 0) {
      const shaped = !!box && !!box.shape && box.shape !== "box";
      svg.style.display = shaped ? "block" : "none";
      if (!box || shaped) el.style.display = "none";
      if (!box) return;
      if (shaped) {
        const round = box.shape === "round", radius = box.radius ?? 30;
        const line = (box.path ?? []).map((p, i) => `${i ? "L" : "M"}${p[0] + left} ${p[1] + top}`).join("");
        trail.setAttribute("d", round ? line : `${line}Z`);
        // (the brush's trail is as wide as the brush; the loop is a thin line round a light fill)
        trail.style.cssText = round ? `fill:none;stroke:${C.teal};stroke-opacity:.2;stroke-width:${2 * radius};stroke-linecap:round;stroke-linejoin:round` : `fill:${C.tealVeil};stroke:${C.teal};stroke-width:1.5`;
        brush.style.display = round ? "" : "none";
        brush.setAttribute("cx", String(box.x + left)); brush.setAttribute("cy", String(box.y + top)); brush.setAttribute("r", String(radius));
        return;
      }
      el.style.display = "block";
      el.style.borderStyle = box.touching ? "dashed" : "solid";
      el.style.transform = `translate(${Math.round(Math.min(box.x0, box.x) + left)}px, ${Math.round(Math.min(box.y0, box.y) + top)}px)`;
      el.style.width = `${Math.abs(box.x - box.x0)}px`;
      el.style.height = `${Math.abs(box.y - box.y0)}px`;
    },
  };
}

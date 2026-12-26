// The cut planes of the Split and key part screen (`dec_split_screen`), drawn over the view, each with a round grip that is dragged. It draws what the frame says and reports the drag in pixels; what a drag means, and
// how far a plane may go, is `interaction/splitscreen.ts`'s.
import type { SplitShape } from "../interaction/api.ts";
import type { Intent } from "../shared/input.ts";
import { LAYER, V as LOOK } from "../shared/style.ts";

type V = [number, number, number];
const COLOURS = [LOOK.cutX, LOOK.cutY, LOOK.cutZ, LOOK.cutSlice];
const NS = "http://www.w3.org/2000/svg";

export function createSplitPlanes(host: HTMLElement, say: (i: Extract<Intent, { type: "splitScreen" }>) => void) {
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("data-split-planes", "");
  svg.style.cssText = `position:fixed;inset:0;width:100%;height:100%;pointer-events:none;display:none;z-index:calc(${LAYER.control} - 1)`;
  host.appendChild(svg);
  const made = new Map<string, { plane: SVGPolygonElement; grip: SVGCircleElement }>();
  let held: { key: string; x: number; y: number } | null = null;
  const make = (key: string, colour: number) => {
    const plane = document.createElementNS(NS, "polygon"), grip = document.createElementNS(NS, "circle");
    plane.setAttribute("fill", COLOURS[colour]!); plane.setAttribute("fill-opacity", "0.16"); plane.setAttribute("stroke", COLOURS[colour]!); plane.setAttribute("stroke-width", "1.5");
    grip.setAttribute("r", "11"); grip.setAttribute("fill", COLOURS[colour]!); grip.setAttribute("stroke", LOOK.white); grip.setAttribute("stroke-width", "2");
    grip.setAttribute("data-grip", key);
    grip.style.cssText = "pointer-events:auto;cursor:grab;touch-action:none";
    grip.addEventListener("pointerdown", (e) => { e.stopPropagation(); e.preventDefault(); grip.setPointerCapture(e.pointerId); held = { key, x: e.clientX, y: e.clientY }; });
    grip.addEventListener("pointermove", (e) => {
      e.stopPropagation();
      if (held?.key !== key) return;
      const dx = e.clientX - held.x, dy = e.clientY - held.y;
      held = { key, x: e.clientX, y: e.clientY };
      say({ type: "splitScreen", do: "move", grip: key, dx, dy });
    });
    const drop = (e: Event): void => { e.stopPropagation(); if (held?.key !== key) return; held = null; say({ type: "splitScreen", do: "drop" }); };
    grip.addEventListener("pointerup", drop);
    grip.addEventListener("pointercancel", drop);
    svg.append(plane, grip);
    const one = { plane, grip };
    made.set(key, one);
    return one;
  };
  return {
    update(v: SplitShape[] | null, project: (p: V) => [number, number] | null): void {
      if (!v) { svg.style.display = "none"; return; }
      svg.style.display = "block";
      const seen = new Set<string>();
      for (const shape of v) {
        const corners = shape.points.map((p) => project(p as V)), g = shape.grip ? project(shape.grip as V) : null;
        const one = made.get(shape.key) ?? make(shape.key, shape.colour);
        seen.add(shape.key);
        const ok = corners.every((c) => c);
        one.plane.style.display = ok ? "" : "none";
        one.grip.style.display = ok && g ? "" : "none";
        if (ok) one.plane.setAttribute("points", corners.map((c) => `${c![0]},${c![1]}`).join(" "));
        if (g) { one.grip.setAttribute("cx", String(g[0])); one.grip.setAttribute("cy", String(g[1])); }
      }
      for (const [key, one] of made) if (!seen.has(key)) one.plane.style.display = one.grip.style.display = "none";
    },
  };
}

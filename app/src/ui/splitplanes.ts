// The cut planes of the Split and key part screen (`dec_split_screen`), drawn over the view, each with a round grip that is dragged. It draws what the frame says and reports the drag in pixels; what a drag means, and
// how far a plane may go, is `interaction/splitscreen.ts`'s.
import type { SplitPlanes } from "../interaction/api.ts";
import type { Intent } from "../shared/input.ts";
import { LAYER } from "../shared/style.ts";

type V = [number, number, number];
const COLOURS = ["#e5484d", "#30a46c", "#3b82f6"];
const NS = "http://www.w3.org/2000/svg";

export function createSplitPlanes(host: HTMLElement, say: (i: Extract<Intent, { type: "splitScreen" }>) => void) {
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("data-split-planes", "");
  svg.style.cssText = `position:fixed;inset:0;width:100%;height:100%;pointer-events:none;display:none;z-index:calc(${LAYER.control} - 1)`;
  host.appendChild(svg);
  const made = new Map<string, { plane: SVGPolygonElement; grip: SVGCircleElement }>();
  let held: { key: string; x: number; y: number } | null = null;
  const make = (axis: number, index: number) => {
    const plane = document.createElementNS(NS, "polygon"), grip = document.createElementNS(NS, "circle"), key = `${axis}:${index}`;
    plane.setAttribute("fill", COLOURS[axis]!); plane.setAttribute("fill-opacity", "0.16"); plane.setAttribute("stroke", COLOURS[axis]!); plane.setAttribute("stroke-width", "1.5");
    grip.setAttribute("r", "11"); grip.setAttribute("fill", COLOURS[axis]!); grip.setAttribute("stroke", "#fff"); grip.setAttribute("stroke-width", "2");
    grip.setAttribute("data-grip", key);
    grip.style.cssText = "pointer-events:auto;cursor:grab;touch-action:none";
    grip.addEventListener("pointerdown", (e) => { e.stopPropagation(); e.preventDefault(); grip.setPointerCapture(e.pointerId); held = { key, x: e.clientX, y: e.clientY }; });
    grip.addEventListener("pointermove", (e) => {
      e.stopPropagation();
      if (held?.key !== key) return;
      const dx = e.clientX - held.x, dy = e.clientY - held.y;
      held = { key, x: e.clientX, y: e.clientY };
      say({ type: "splitScreen", do: "move", axis, index, dx, dy });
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
    update(v: SplitPlanes | null, project: (p: V) => [number, number] | null): void {
      if (!v) { svg.style.display = "none"; return; }
      svg.style.display = "block";
      const margin = 0.08 * Math.max(...v.max.map((x, k) => x - v.min[k]!));
      const seen = new Set<string>();
      v.cuts.forEach((cuts, a) => cuts.forEach((cut, index) => {
        const key = `${a}:${index}`, u = (a + 1) % 3, w = (a + 2) % 3;
        const at = (fu: number, fw: number): V => {
          const p: V = [0, 0, 0];
          p[a] = v.min[a]! + cut;
          p[u] = fu ? v.max[u]! + margin : v.min[u]! - margin;
          p[w] = fw ? v.max[w]! + margin : v.min[w]! - margin;
          return p;
        };
        const corners = [at(0, 0), at(1, 0), at(1, 1), at(0, 1)].map(project);
        // the grip stands on an edge from the box's low corner, a different one for each way of cutting
        const grip: V = [v.min[0]! - margin, v.min[1]! - margin, v.min[2]! - margin];
        grip[a] = v.min[a]! + cut;
        const g = project(grip), one = made.get(key) ?? make(a, index);
        seen.add(key);
        const ok = !!g && corners.every((c) => c);
        one.plane.style.display = one.grip.style.display = ok ? "" : "none";
        if (!ok) return;
        one.plane.setAttribute("points", corners.map((c) => `${c![0]},${c![1]}`).join(" "));
        one.grip.setAttribute("cx", String(g![0])); one.grip.setAttribute("cy", String(g![1]));
      }));
      for (const [key, one] of made) if (!seen.has(key)) one.plane.style.display = one.grip.style.display = "none";
    },
  };
}

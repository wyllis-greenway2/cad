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
  const ink = document.createElementNS(NS, "path"), mark = document.createElementNS(NS, "path"), tag = document.createElementNS(NS, "text");
  tag.setAttribute("fill", LOOK.cutSlice); tag.setAttribute("font-size", "14"); tag.setAttribute("font-weight", "700"); tag.setAttribute("paint-order", "stroke"); tag.setAttribute("stroke", LOOK.white); tag.setAttribute("stroke-width", "3");
  ink.setAttribute("fill", "none"); ink.setAttribute("stroke", LOOK.cutSlice); ink.setAttribute("stroke-width", "2.5"); ink.setAttribute("stroke-linecap", "round");
  mark.setAttribute("stroke", LOOK.cutSlice); mark.setAttribute("stroke-width", "2");
  const dots: SVGCircleElement[] = [];
  const lined = document.createElementNS(NS, "path"); // (what a dot is lined up with, dashed)
  lined.setAttribute("fill", "none"); lined.setAttribute("stroke", LOOK.cutSlice); lined.setAttribute("stroke-width", "1"); lined.setAttribute("stroke-dasharray", "5 4");
  svg.append(lined, ink, mark, tag);
  const pen = (shape: SplitShape | undefined, project: (p: V) => [number, number] | null): void => {
    const path = (list: readonly unknown[]): string => {
      let d = "";
      for (let i = 0; i + 1 < list.length; i += 2) { const a = project(list[i] as V), b = project(list[i + 1] as V); if (a && b) d += `M${a[0]} ${a[1]}L${b[0]} ${b[1]}`; }
      return d;
    };
    ink.setAttribute("d", path(shape?.segments ?? []));
    lined.setAttribute("d", path(shape?.guides ?? []));
    const points = (shape?.dots ?? []).map((p) => project(p as V));
    while (dots.length < points.length) { const c = document.createElementNS(NS, "circle"); c.setAttribute("r", "6"); c.setAttribute("fill", LOOK.cutSlice); c.setAttribute("stroke", LOOK.white); svg.appendChild(c); dots.push(c); }
    dots.forEach((c, i) => { const p = points[i]; c.style.display = p ? "" : "none"; if (p) { c.setAttribute("cx", String(p[0])); c.setAttribute("cy", String(p[1])); } });
    const at = shape?.mark ? project(shape.mark.at as V) : null;
    mark.style.display = tag.style.display = at ? "" : "none";
    if (!at) return;
    // what it has snapped to is shown by the shape: a square on a point or a corner, a triangle on a middle, a cross on an edge, a ring on a direction
    const [px, py] = at, kind = shape!.mark!.kind;
    mark.setAttribute("d", kind === "point" || kind === "corner" ? `M${px - 8} ${py - 8}h16v16h-16Z` : kind === "mid" ? `M${px} ${py - 10}l9 16h-18Z` : kind === "edge" ? `M${px - 7} ${py - 7}l14 14M${px + 7} ${py - 7}l-14 14`
      : kind === "angle" ? `M${px - 8} ${py}a8 8 0 1 0 16 0a8 8 0 1 0-16 0` : `M${px - 3} ${py}a3 3 0 1 0 6 0a3 3 0 1 0-6 0`);
    mark.setAttribute("fill", kind === "free" ? LOOK.cutSlice : "none");
    tag.textContent = shape!.mark!.tag ?? "";
    tag.setAttribute("x", String(px + 12)); tag.setAttribute("y", String(py - 10));
  };
  return {
    update(v: SplitShape[] | null, project: (p: V) => [number, number] | null): void {
      if (!v) { svg.style.display = "none"; return; }
      svg.style.display = "block";
      const seen = new Set<string>();
      pen(v.find((s) => s.segments), project);
      for (const shape of v.filter((s) => !s.segments)) {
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

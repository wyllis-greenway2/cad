// The photo's strokes drawn over the panel in the world view (`dec_scan3d`): they follow it as it turns, and each is dragged up to pull it out of the
// carving or down to push it in. Only a stroke takes the pointer: elsewhere the view is turned as usual.
import { C, LAYER } from "../../shared/style.ts";

type Point = [number, number];
type Place = [number, number, number];
export interface Drawn {
  /** each stroke's points on the panel's surface, millimetres; null: taken away. `out`: the way a pull moves it (the panel faces the front) */
  strokes: ({ places: Place[]; changed: boolean; out?: Place } | null)[];
  chosen: number;
  /** what a pull of `by` (a share of the panel's depth) is in millimetres, and the words for it */
  mm(by: number): number; words(mm: number): string;
  choose(stroke: number): void;
  /** a stroke was let go, pulled `by` a share of the panel's depth */
  pulled(stroke: number, by: number): void;
}

// a share of the depth for each pixel dragged, and the most one drag does
const PER_PIXEL = 0.002, MOST = 0.5;

export function createLineMarks(host: HTMLElement, project: (p: Place) => Point) {
  const NS = "http://www.w3.org/2000/svg";
  const make = <K extends keyof SVGElementTagNameMap>(name: K, css: string, into: Element): SVGElementTagNameMap[K] => {
    const el = document.createElementNS(NS, name);
    el.setAttribute("style", css);
    into.appendChild(el);
    return el;
  };
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("style", `position:fixed;left:0;top:0;width:100%;height:100%;display:none;pointer-events:none;z-index:${LAYER.onModel}`);
  host.appendChild(svg);
  const under = make("g", "", svg), words = make("text", `font:600 14px sans-serif;fill:${C.paper};stroke:${C.ink};stroke-width:4;paint-order:stroke`, svg);
  let drawn: Drawn | null = null, next: Drawn | null = null, frame = 0, seen = "";
  let drag: { stroke: number; y: number; by: number } | null = null;
  let paths: { hit: SVGPathElement; dark: SVGPathElement; line: SVGPathElement }[] = [];

  function path(stroke: number): string {
    const s = drawn!.strokes[stroke]!, lift = drag?.stroke === stroke ? drawn!.mm(drag.by) : 0;
    // (the panel faces the front: out of it is towards -y)
    const [a, b, c] = s.out ?? [0, -1, 0];
    return `M${s.places.map(([x, y, z]) => project([x + a * lift, y + b * lift, z + c * lift]).join(",")).join("L")}`;
  }
  function trace(stroke: number): void {
    const p = paths[stroke];
    if (!p) return;
    const d = path(stroke);
    for (const el of [p.hit, p.dark, p.line]) el.setAttribute("d", d);
  }
  function draw(): void {
    if (!drawn) return;
    frame = requestAnimationFrame(draw);
    // (redrawn only when the view has moved: three places tell)
    const key = [[0, 0, 0], [100, 0, 0], [0, 100, 50]].map((p) => project(p as Place).join()).join();
    if (key === seen) return;
    seen = key;
    paths.forEach((_, i) => trace(i));
  }
  function build(data: Drawn): void {
    drawn = data; seen = "";
    under.replaceChildren();
    words.textContent = "";
    paths = [];
    data.strokes.forEach((s, i) => {
      if (!s) return;
      const g = make("g", "", under);
      const look = (colour: string, wide: number): SVGPathElement => make("path", `fill:none;stroke:${colour};stroke-width:${wide};stroke-linecap:round;stroke-linejoin:round`, g);
      const chosen = i === data.chosen;
      const dark = look(C.ink, chosen ? 4 : 1.8), line = look(chosen || s.changed ? C.teal : C.paper, chosen ? 2 : 0.7), hit = look("transparent", 10);
      hit.style.pointerEvents = "stroke"; hit.style.cursor = "ns-resize"; hit.style.touchAction = "none";
      hit.addEventListener("pointerdown", (e) => {
        e.stopPropagation(); e.preventDefault();
        drag = { stroke: i, y: e.clientY, by: 0 };
        hit.setPointerCapture(e.pointerId);
        dark.style.strokeWidth = "4"; line.style.stroke = C.teal; line.style.strokeWidth = "2";
      });
      hit.addEventListener("pointermove", (e) => {
        if (drag?.stroke !== i || !drawn) return;
        drag.by = Math.min(MOST, Math.max(-MOST, (drag.y - e.clientY) * PER_PIXEL));
        trace(i);
        words.setAttribute("x", String(e.clientX + 14)); words.setAttribute("y", String(e.clientY - 10));
        words.textContent = drawn.words(drawn.mm(drag.by));
      });
      const done = (e: PointerEvent): void => {
        if (drag?.stroke !== i) return;
        const { by } = drag;
        drag = null;
        words.textContent = "";
        const after = next;
        next = null;
        if (after) build(after);
        // (a press without a drag only chooses it)
        if (e.type === "pointerup" && Math.abs(by) > 3 * PER_PIXEL) data.pulled(i, by);
        else data.choose(i);
      };
      hit.addEventListener("pointerup", done);
      hit.addEventListener("pointercancel", done);
      paths[i] = { hit, dark, line };
    });
  }
  return {
    show(data: Drawn): void {
      svg.style.display = "block";
      // (a stroke being dragged is not rebuilt under the pointer)
      if (drag) { next = data; return; }
      cancelAnimationFrame(frame);
      build(data);
      draw();
    },
    hide(): void {
      drawn = null; drag = null; next = null;
      cancelAnimationFrame(frame);
      under.replaceChildren();
      paths = [];
      words.textContent = "";
      svg.style.display = "none";
    },
  };
}

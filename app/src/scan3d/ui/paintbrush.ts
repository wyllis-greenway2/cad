// The brush's ring over the panel in the world view, and the pointer that paints with it (`dec_scan3d`). A press on the carving paints; anywhere else
// it goes on to the view, which turns as usual.
import { C, LAYER } from "../../shared/style.ts";

type Point = [number, number];
export interface Painting<Spot> {
  /** the place on the carving under a point of the page; null: not on it */ at(x: number, y: number): Spot | null;
  /** the brush's rim round a place, on the page */ rim(spot: Spot): Point[];
  /** the way the tool has gone, on the page, to be drawn while it is used */ trail(): Point[];
  begin(): void; dab(spot: Spot): void; end(): void;
}

export function createPaintBrush<Spot>(host: HTMLElement, inView: (el: EventTarget | null) => boolean, say: Painting<Spot>) {
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("style", `position:fixed;left:0;top:0;width:100%;height:100%;display:none;pointer-events:none;z-index:${LAYER.onModel}`);
  const [dark, light] = [[C.ink, 3], [C.paper, 1.2]].map(([colour, wide]) => {
    const p = document.createElementNS(NS, "path");
    p.setAttribute("style", `fill:none;stroke:${colour};stroke-width:${wide}`);
    svg.appendChild(p);
    return p;
  });
  const way = document.createElementNS(NS, "path");
  way.setAttribute("style", `fill:none;stroke:${C.teal};stroke-width:2;stroke-linecap:round;stroke-linejoin:round`);
  svg.appendChild(way);
  const trail = (): void => { const points = say.trail(); way.setAttribute("d", points.length ? `M${points.map((p) => p.join(",")).join("L")}` : ""); };
  host.appendChild(svg);
  let on = false, painting: number | null = null;
  const ring = (spot: Spot | null): void => {
    const d = spot ? `M${say.rim(spot).map((p) => p.join(",")).join("L")}Z` : "";
    dark!.setAttribute("d", d); light!.setAttribute("d", d);
  };
  const take = (e: Event): void => { e.stopPropagation(); e.preventDefault(); };
  function done(e: PointerEvent): void {
    if (e.pointerId !== painting) return;
    take(e);
    painting = null;
    say.end();
    trail();
  }
  // (heard before the view, which must not turn under a stroke)
  window.addEventListener("pointerdown", (e) => {
    if (!on || painting !== null || e.button !== 0 || !e.isPrimary || e.ctrlKey || e.metaKey || e.shiftKey || !inView(e.target)) return;
    const spot = say.at(e.clientX, e.clientY);
    if (!spot) return;
    take(e);
    painting = e.pointerId;
    say.begin();
    say.dab(spot);
    ring(spot);
    trail();
  }, true);
  window.addEventListener("pointermove", (e) => {
    if (!on) return;
    if (painting !== null && e.pointerId !== painting) return;
    const spot = painting !== null || (!e.buttons && inView(e.target)) ? say.at(e.clientX, e.clientY) : null;
    ring(spot);
    if (painting === null) return;
    take(e);
    if (spot) say.dab(spot);
    trail();
  }, true);
  window.addEventListener("pointerup", done, true);
  window.addEventListener("pointercancel", done, true);
  return {
    set(to: boolean): void {
      if (to === on) return;
      on = to;
      painting = null;
      svg.style.display = to ? "block" : "none";
      ring(null);
      way.setAttribute("d", "");
    },
    get painting(): boolean { return painting !== null; },
  };
}

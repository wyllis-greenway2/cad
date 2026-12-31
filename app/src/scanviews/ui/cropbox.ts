// The frame round what is kept of a picture as it stands in the world (`dec_scan_views`): drawn over the view, follows it, and is dragged by its corners.
import { C, LAYER } from "../../shared/style.ts";
import { placeOn, onStand, type Crop, type Stand } from "../compiler/setup.ts";

export interface Seen {
  /** where on the page a point of the world is */ project(p: [number, number, number]): [number, number];
  /** the line of sight under a place on the page */ ray(x: number, y: number): { o: readonly [number, number, number]; d: readonly [number, number, number] };
}
export interface Framed { stand: Stand; crop: Crop; /** a corner was let go */ set(crop: Crop): void }

export function createCropBox(host: HTMLElement, seen: Seen) {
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
  const gone = make("path", `fill:${C.ink};opacity:.55;fill-rule:evenodd`, svg);
  // (dark under light, so the lines show on any picture)
  const lines = [make("polygon", `fill:none;stroke:${C.ink};stroke-width:4`, svg), make("polygon", `fill:none;stroke:${C.paper};stroke-width:2`, svg)];
  let framed: Framed | null = null, crop: Crop = [0, 0, 1, 1], frame = 0, dragged = -1, drawn = "";
  // corners from the top left, clockwise: which of the crop's numbers each moves
  const moved: [number, number][] = [[0, 1], [2, 1], [2, 3], [0, 3]];
  const marks = moved.map(([a, b], n) => {
    const g = make("g", "pointer-events:auto;cursor:grab;touch-action:none", svg);
    make("circle", "fill:transparent;r:22px", g);
    make("circle", `fill:none;stroke:${C.ink};stroke-width:5;r:10px`, g);
    make("circle", `fill:none;stroke:${C.paper};stroke-width:2;r:10px`, g);
    g.addEventListener("pointerdown", (e) => { e.stopPropagation(); e.preventDefault(); dragged = n; g.setPointerCapture(e.pointerId); });
    g.addEventListener("pointermove", (e) => {
      if (dragged !== n || !framed) return;
      const at = onStand(framed.stand, seen.ray(e.clientX, e.clientY));
      if (!at) return;
      // (never past the other side: a sliver is always left)
      const place = (i: number, v: number): void => { crop[i] = i < 2 ? Math.min(crop[i + 2]! - 0.05, Math.max(0, v)) : Math.max(crop[i - 2]! + 0.05, Math.min(1, v)); };
      place(a, at[0]); place(b, at[1]);
    });
    for (const type of ["pointerup", "pointercancel"] as const) g.addEventListener(type, () => { if (dragged < 0) return; dragged = -1; framed?.set([...crop]); });
    return g;
  });
  function draw(): void {
    if (!framed) return;
    frame = requestAnimationFrame(draw);
    const at = (a: number, b: number): [number, number] => seen.project(placeOn(framed!.stand, a, b));
    const [l, t, r, b] = crop, kept = [at(l, t), at(r, t), at(r, b), at(l, b)], whole = [at(0, 0), at(1, 0), at(1, 1), at(0, 1)], key = `${kept} ${whole}`;
    if (key === drawn) return;
    drawn = key;
    for (const line of lines) line.setAttribute("points", kept.map((p) => p.join(",")).join(" "));
    kept.forEach(([x, y], i) => marks[i]!.setAttribute("transform", `translate(${x} ${y})`));
    gone.setAttribute("d", [whole, kept].map((ring) => `M${ring.map((p) => p.join(",")).join("L")}Z`).join(""));
  }
  return {
    show(next: Framed): void {
      framed = next; drawn = "";
      if (dragged < 0) crop = [...next.crop];
      svg.style.display = "block";
      cancelAnimationFrame(frame);
      draw();
    },
    hide(): void {
      framed = null; dragged = -1;
      cancelAnimationFrame(frame);
      svg.style.display = "none";
    },
  };
}

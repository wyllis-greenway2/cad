// The points of the cage on the screen (`dec_spray_paint`): drawn over the view, pressed through it (the tool finds which one was pressed).
import { C, LAYER } from "../../shared/style.ts";

export function createHandles(host: HTMLElement) {
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.style.cssText = `position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;display:none;z-index:${LAYER.window}`; // (added before the palette's window, so that stands over it)
  svg.setAttribute("data-paint-handles", "");
  host.prepend(svg); // (first of the page's own, so the windows stand over it)
  const make = (name: string, set: Record<string, string>): Element => { const e = document.createElementNS(NS, name); for (const [k, v] of Object.entries(set)) e.setAttribute(k, v); return e; };
  return {
    /** `net`: rows of page places (null: that point is not to be had); `movable`: which may be pulled */
    show(net: ([number, number] | null)[], n: number, movable: (i: number, j: number) => boolean): void {
      const lines: Element[] = [], dots: Element[] = [];
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const a = net[j * n + i];
        if (!a) continue;
        for (const b of [i + 1 < n ? net[j * n + i + 1] : null, j + 1 < n ? net[(j + 1) * n + i] : null]) if (b) lines.push(make("line", { x1: String(a[0]), y1: String(a[1]), x2: String(b[0]), y2: String(b[1]), stroke: C.teal, "stroke-width": "1", opacity: "0.6" }));
        if (movable(i, j)) dots.push(make("circle", { cx: String(a[0]), cy: String(a[1]), r: "6", fill: "#fff", stroke: C.teal, "stroke-width": "2" }));
      }
      svg.replaceChildren(...lines, ...dots);
      svg.style.display = "block";
    },
    hide(): void { svg.style.display = "none"; svg.replaceChildren(); },
  };
}

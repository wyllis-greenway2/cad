// The four corner marks on the photo as it lies in the world view (`dec_scan3d`): they are drawn over the view, follow it as it turns, and are dragged to the part wanted.
import { C, LAYER } from "../../shared/style.ts";

type Point = [number, number];
/** Four places in the photo, in its pixels: top left, top right, bottom right, bottom left. */
type Corners = [Point, Point, Point, Point];
/** How the view and the page meet. */
export interface Seen { /** where on the page a point of the world is */ project(p: [number, number, number]): Point; /** the x and z of the point of the upright plane at `at` along y under a place on the page */ onWall(x: number, y: number, at: number): Point | null }
export interface Lying {
  /** the photo's size in its pixels, and in the world: it stands from the origin, upright at `y` */
  photo: Point; size: Point; y: number;
  corners: Corners;
  /** what would be taken away, as four-cornered patches in the photo's pixels */
  patches: Point[][];
  /** a mark was taken hold of */
  grabbed(): void;
  moved(corners: Corners): void;
  /** a mark was let go */
  set(): void;
}

export function createCropMarks(host: HTMLElement, seen: Seen) {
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
  const gone = make("path", `fill:${C.ink};opacity:.65`, svg);
  // (dark under light, so the lines show on any picture)
  const lines = [make("polygon", `fill:none;stroke:${C.ink};stroke-width:4`, svg), make("polygon", `fill:none;stroke:${C.paper};stroke-width:2`, svg)];
  let lying: Lying | null = null, frame = 0, dragged = -1, drawn = "";
  const marks = [0, 1, 2, 3].map((n) => {
    const g = make("g", "pointer-events:auto;cursor:grab;touch-action:none", svg);
    make("circle", "fill:transparent;r:22px", g);
    make("circle", `fill:none;stroke:${C.ink};stroke-width:5;r:10px`, g);
    make("circle", `fill:none;stroke:${C.paper};stroke-width:2;r:10px`, g);
    g.addEventListener("pointerdown", (e) => { e.stopPropagation(); e.preventDefault(); dragged = n; lying?.grabbed(); g.setPointerCapture(e.pointerId); });
    g.addEventListener("pointermove", (e) => {
      if (dragged !== n || !lying) return;
      const at = seen.onWall(e.clientX, e.clientY, lying.y);
      if (!at) return;
      const { photo: [pw, ph], size: [w, h] } = lying;
      lying.corners[n] = [Math.min(pw - 1, Math.max(0, (at[0] / w) * (pw - 1))), Math.min(ph - 1, Math.max(0, (1 - at[1] / h) * (ph - 1)))];
      lying.patches = [];
      lying.moved(lying.corners);
    });
    for (const type of ["pointerup", "pointercancel"] as const) g.addEventListener(type, () => { if (dragged < 0) return; dragged = -1; lying?.set(); });
    return g;
  });
  function draw(): void {
    if (!lying) return;
    frame = requestAnimationFrame(draw);
    const { photo: [pw, ph], size: [w, h], y: wall, corners, patches } = lying;
    const at = ([x, y]: Point): Point => seen.project([(x / (pw - 1)) * w, wall, (1 - y / (ph - 1)) * h]);
    const four = corners.map(at), key = `${four.join(" ")}|${patches.length}`;
    if (key === drawn) return;
    drawn = key;
    for (const line of lines) line.setAttribute("points", four.map((p) => p.join(",")).join(" "));
    four.forEach(([x, y], i) => marks[i]!.setAttribute("transform", `translate(${x} ${y})`));
    gone.setAttribute("d", patches.map((patch) => `M${patch.map((p) => at(p).join(",")).join("L")}Z`).join(""));
  }
  return {
    show(next: Lying): void {
      lying = next; drawn = "";
      svg.style.display = "block";
      cancelAnimationFrame(frame);
      draw();
    },
    patches(patches: Point[][]): void { if (lying) { lying.patches = patches; drawn = ""; } },
    hide(): void {
      lying = null; dragged = -1;
      cancelAnimationFrame(frame);
      svg.style.display = "none";
    },
  };
}

// THE BLOCKS OF THE VIEWS in the panel of a drawing (`dec_drawings`): a small picture of each view, the model's outline from there (`outline`), or with no model to look at the side of a box seen from the front
// (`cube`). It knows nothing of how a view is made.
import type { ViewDir } from "../interaction/drawings.ts";
import { C } from "../shared/style.ts";

const SVG = "http://www.w3.org/2000/svg";
// a box seen a little from the front and above: its front face A B C D, the back one behind it and up to the right
const A = [6, 14], B = [26, 14], Cc = [26, 34], D = [6, 34], O: [number, number] = [9, -9];
const back = (p: number[]): number[] => [p[0]! + O[0], p[1]! + O[1]];
const pts = (...ps: number[][]): string => ps.map((p) => p.join(",")).join(" ");
/** The face of the box that a view looks at (the faces are named for the direction one looks from). */
const FACES: Record<Exclude<ViewDir, "iso">, number[][]> = {
  front: [A, B, Cc, D],
  top: [A, B, back(B), back(A)],
  right: [B, Cc, back(Cc), back(B)],
  back: [back(A), back(B), back(Cc), back(D)],
  left: [A, D, back(D), back(A)],
  bottom: [D, Cc, back(Cc), back(D)],
};
/** The model's outline in a block: the ink is a mask over the words' own colour, so it follows the theme. */
export function outline(ink: Uint8Array, w: number, h: number): HTMLElement {
  let url = urls.get(ink);
  if (!url) {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const g = c.getContext("2d")!, img = g.createImageData(w, h);
    for (let i = 0; i < ink.length; i++) img.data[4 * i + 3] = ink[i]!;
    g.putImageData(img, 0, 0);
    urls.set(ink, (url = c.toDataURL()));
  }
  const el = document.createElement("div");
  el.style.cssText = `width:${w / 2}px;height:${h / 2}px;background:currentColor;-webkit-mask:url(${url}) center/contain no-repeat;mask:url(${url}) center/contain no-repeat`;
  return el;
}
const urls = new WeakMap<Uint8Array, string>();
export function cube(dir: ViewDir): SVGSVGElement {
  const s = document.createElementNS(SVG, "svg");
  s.setAttribute("viewBox", "0 0 44 48");
  s.setAttribute("width", "44");
  s.setAttribute("height", "48");
  const add = (tag: string, attrs: Record<string, string>): void => { const e = document.createElementNS(SVG, tag); for (const k in attrs) e.setAttribute(k, attrs[k]!); s.appendChild(e); };
  const edge = { fill: "none", stroke: "currentColor", "stroke-width": "1.4", "stroke-linejoin": "round" };
  if (dir === "iso") { // the box seen from a corner: the three faces that show, all lit
    const c: number[] = [22, 24], t: number[] = [22, 6], tr = [38, 15], br = [38, 33], b = [22, 42], bl = [6, 33], tl = [6, 15];
    add("polygon", { points: pts(t, tr, c, tl), fill: C.tealChoiceFill, stroke: "currentColor", "stroke-width": "1.4", "stroke-linejoin": "round" });
    add("polygon", { points: pts(tl, c, b, bl), fill: C.tealChoiceFill, stroke: "currentColor", "stroke-width": "1.4", "stroke-linejoin": "round" });
    add("polygon", { points: pts(c, tr, br, b), fill: C.tealChoiceFill, stroke: "currentColor", "stroke-width": "1.4", "stroke-linejoin": "round" });
    return s;
  }
  // the edges that are behind, dashed, then the box, then the face looked at
  const hidden = [[back(A), back(B)], [back(B), back(Cc)], [back(Cc), back(D)], [back(D), back(A)], [back(A), A], [back(B), B], [back(Cc), Cc], [back(D), D]];
  add("polygon", { points: pts(...FACES[dir]), fill: C.tealChoiceFill, stroke: "none" });
  for (const [p, q] of hidden) add("line", { x1: String(p![0]), y1: String(p![1]), x2: String(q![0]), y2: String(q![1]), stroke: "currentColor", "stroke-width": "1", "stroke-dasharray": "2 2", opacity: "0.5" });
  add("polygon", { points: pts(A, B, Cc, D), ...edge });
  add("polyline", { points: pts(A, back(A), back(B), B), ...edge });
  add("polyline", { points: pts(B, back(B), back(Cc), Cc), ...edge });
  add("polygon", { points: pts(...FACES[dir]), fill: "none", stroke: C.tealInk, "stroke-width": "2", "stroke-linejoin": "round" });
  return s;
}

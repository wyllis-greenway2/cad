// The sign to turn the sheet, drawn on the sheet as the camera sees it (`dec_scan_flow`): a ring lying flat on the paper, and a finger that
// presses on its near side, drags it round and lifts. It is on the page only: the camera's own film, which is what is recorded, has none of it.
import { C } from "../../shared/style.ts";

/** The sheet's corners in the camera picture's small copy (`w` by `h`), and which way to turn: 1 drags the near side to the right. */
export interface Cue { w: number; h: number; corners: [number, number][]; way: 1 | -1 }

type Point = [number, number];
/** how long one drag takes, the finger down for the first part of it */
const ONCE = 2200, DOWN = 0.75;

/** The unit square laid on the four corners in perspective. */
export function laid(c: Point[]): (u: number, v: number) => Point {
  const [p0, p1, p2, p3] = c as [Point, Point, Point, Point];
  const dx1 = p1[0] - p2[0], dx2 = p3[0] - p2[0], dx3 = p0[0] - p1[0] + p2[0] - p3[0];
  const dy1 = p1[1] - p2[1], dy2 = p3[1] - p2[1], dy3 = p0[1] - p1[1] + p2[1] - p3[1];
  const under = dx1 * dy2 - dx2 * dy1 || 1e-9;
  const g = (dx3 * dy2 - dx2 * dy3) / under, h = (dx1 * dy3 - dx3 * dy1) / under;
  const a = p1[0] - p0[0] + g * p1[0], b = p3[0] - p0[0] + h * p3[0], d = p1[1] - p0[1] + g * p1[1], e = p3[1] - p0[1] + h * p3[1];
  return (u, v) => { const k = g * u + h * v + 1; return [(a * u + b * v + p0[0]) / k, (d * u + e * v + p0[1]) / k]; };
}

export function createTurnCue(): { el: SVGSVGElement; set(cue: Cue | null): void } {
  const make = <K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string>): SVGElementTagNameMap[K] => {
    const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attributes)) el.setAttribute(k, v);
    return el;
  };
  const el = make("svg", { width: "100%", height: "100%", "aria-hidden": "true" });
  el.style.cssText = "position:absolute;inset:0;pointer-events:none;display:none";
  const line = { fill: "none", "stroke-linecap": "round", "stroke-linejoin": "round" };
  const under = make("path", { ...line, "stroke-width": "8" }), ring = make("path", { ...line, "stroke-width": "4", "stroke-dasharray": "14 9" });
  const head = make("path", { ...line, "stroke-width": "5" });
  under.style.stroke = C.paper; ring.style.stroke = C.teal; head.style.stroke = C.teal;
  const hand = make("g", {}), shape = make("path", { d: "M0 0q-7-2-6-9l2-16q1-5 5-4t4 6l-1 9 5-2q4-1 5 2 4-2 6 2 4-1 5 3l-2 12q-2 8-11 8t-12-11Z", "stroke-width": "2", "stroke-linejoin": "round" });
  shape.style.fill = C.paper; shape.style.stroke = C.ink;
  hand.appendChild(shape);
  el.append(under, ring, head, hand);

  let points: Point[] = [], corners: Point[] = [], size = 1, frame = 0;
  const along = (t: number): Point => {
    const at = t * (points.length - 1), i = Math.min(points.length - 2, Math.floor(at)), f = at - i;
    return [points[i]![0] + f * (points[i + 1]![0] - points[i]![0]), points[i]![1] + f * (points[i + 1]![1] - points[i]![1])];
  };
  const move = (now: number): void => {
    frame = requestAnimationFrame(move);
    const t = (now % ONCE) / ONCE, drag = Math.min(1, t / DOWN), lifted = Math.max(0, (t - DOWN) / (1 - DOWN));
    const [x, y] = along(drag);
    // (the fingertip is at the shape's (0, -27); lifting, it rises off the sheet and fades)
    hand.setAttribute("transform", `translate(${x.toFixed(1)} ${(y - 30 * size * lifted).toFixed(1)}) scale(${size.toFixed(2)}) translate(0 27)`);
    hand.style.opacity = String(Math.min(1, t * 8) * (1 - lifted));
    ring.setAttribute("stroke-dashoffset", String(-(now / 40) % 23));
  };

  return {
    el,
    set(cue) {
      if (!cue) {
        cancelAnimationFrame(frame); frame = 0; corners = [];
        el.style.display = "none";
        return;
      }
      // (moved a little: followed smoothly; moved far, or its corners counted from another one: taken as it is)
      const near = corners.length === 4 && cue.corners.every((c, i) => Math.hypot(c[0] - corners[i]![0], c[1] - corners[i]![1]) < 0.08 * cue.w);
      corners = near ? corners.map((c, i) => [(c[0] + cue.corners[i]![0]) / 2, (c[1] + cue.corners[i]![1]) / 2]) : cue.corners;
      const on = laid(corners), round = (a: number): Point => on(0.5 + 0.4 * Math.cos(a), 0.5 + 0.4 * Math.sin(a));
      // the near side is where the ring comes lowest in the picture
      let nearest = 0;
      for (let i = 1; i < 72; i++) if (round(i / 72 * 2 * Math.PI)[1] > round(nearest)[1]) nearest = i / 72 * 2 * Math.PI;
      points = Array.from({ length: 25 }, (_, i) => round(nearest - 1 + i / 12));
      if ((points[24]![0] - points[0]![0]) * cue.way < 0) points.reverse();
      const d = `M${points.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join("L")}`;
      under.setAttribute("d", d); ring.setAttribute("d", d);
      const [ex, ey] = points[24]!, [bx, by] = points[22]!, turn = Math.atan2(ey - by, ex - bx);
      const barb = (side: number): string => `${(ex - 13 * Math.cos(turn + side)).toFixed(1)} ${(ey - 13 * Math.sin(turn + side)).toFixed(1)}`;
      head.setAttribute("d", `M${barb(0.6)}L${ex.toFixed(1)} ${ey.toFixed(1)}L${barb(-0.6)}`);
      size = Math.max(0.9, Math.min(2.2, Math.hypot(points[24]![0] - points[0]![0], points[24]![1] - points[0]![1]) / 90));
      el.setAttribute("viewBox", `0 0 ${cue.w} ${cue.h}`);
      el.style.display = "";
      if (!frame) frame = requestAnimationFrame(move);
    },
  };
}

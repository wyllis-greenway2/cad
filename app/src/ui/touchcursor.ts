// The helper of a touch screen (`in_160`, `in_283`, `in_286`, `in_287`, `in_288`): a finger has no hover and cannot press, drag and let go on small things, so a round icon with a finger-drag drawing stands by each point of a
// figure being drawn (the ones set and the one held), or by the arrow or ring of an operation that was tapped; a finger dragging one does what a mouse's hover or drag would. Each icon is joined by a dotted line to what it moves:
// for a figure a vertex (a ring with a dot) stands at the point, so it is plain what is being dragged. There is no check: a tap elsewhere is what sets the point or applies (a right click does).
// It only draws; the touches go to the page's input as usual (it lets them through).
import { iconSvg } from "./icons.ts";
import { pillShape } from "./look.ts";
import { C, CONTROL, LAYER, SHADOW } from "../shared/style.ts";

interface Mark { icon: [number, number]; target: [number, number]; vertex: boolean; /** what it helps with: an arrow of an operation (`handle`) or a point of a figure (`figure`), and which of the points */ kind?: string; index?: number; /** more tips the one icon is joined to (arrows held together, `in_2999`) */ also?: [number, number][] }

/** Half the width of the drag icon (a finger's size): its middle from its corner, and where its dotted line ends. */
const HALF = CONTROL.touch / 2;

export function createTouchCursor(host: HTMLElement) {
  const NS = "http://www.w3.org/2000/svg";
  const layer = document.createElementNS(NS, "svg");
  layer.setAttribute("style", `position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none;z-index:${LAYER.onModel};display:none;overflow:visible`);
  host.appendChild(layer);
  const drags: HTMLElement[] = [];
  const extras: SVGLineElement[] = [];
  const parts: { line: SVGLineElement; ring: SVGCircleElement; dot: SVGCircleElement }[] = [];
  const make = () => {
    const line = document.createElementNS(NS, "line");
    line.setAttribute("stroke", C.teal); line.setAttribute("stroke-width", "2.5"); line.setAttribute("stroke-dasharray", "2 5"); line.setAttribute("stroke-linecap", "round");
    const ring = document.createElementNS(NS, "circle");
    ring.setAttribute("r", "11"); ring.setAttribute("fill", C.paperVeil); ring.setAttribute("stroke", C.teal); ring.setAttribute("stroke-width", "3");
    const dot = document.createElementNS(NS, "circle");
    dot.setAttribute("r", "4"); dot.setAttribute("fill", C.teal);
    layer.append(line, ring, dot);
    parts.push({ line, ring, dot });
    const drag = document.createElement("div");
    drag.innerHTML = iconSvg("fingerdrag");
    drag.style.cssText = pillShape({ height: CONTROL.touch, circle: true, tone: "mark", ink: C.tealStrong, bold: true }, `position:fixed;left:0;top:0;display:none;box-shadow:${SHADOW.knob};z-index:${LAYER.hint};pointer-events:none`); // (the round pill, teal edge and icon; the knob's shadow, deeper than a button's, for it stands on the model)
    (drag.firstElementChild as SVGElement).setAttribute("width", "24");
    (drag.firstElementChild as SVGElement).setAttribute("height", "24");
    host.appendChild(drag);
    drags.push(drag);
  };
  return {
    /** The drag icons (page positions of their centres), each with what it moves joined to it by a dotted line; `vertex`: a point of a figure stands there as a ring and a dot. No marks: all hidden. */
    update(marks: Mark[]) {
      while (drags.length < marks.length) make();
      layer.style.display = marks.length ? "block" : "none";
      let used = 0;
      const extraLine = (m: Mark, to: [number, number]) => {
        if (used >= extras.length) { const l = document.createElementNS(NS, "line"); l.setAttribute("stroke", C.teal); l.setAttribute("stroke-width", "2.5"); l.setAttribute("stroke-dasharray", "2 5"); l.setAttribute("stroke-linecap", "round"); layer.appendChild(l); extras.push(l); }
        const l = extras[used++]!;
        const [dx, dy] = [m.icon[0] - to[0], m.icon[1] - to[1]];
        const len = Math.hypot(dx, dy) || 1;
        l.style.display = len < 30 ? "none" : "";
        l.setAttribute("x1", String(to[0])); l.setAttribute("y1", String(to[1]));
        l.setAttribute("x2", String(m.icon[0] - (dx / len) * HALF)); l.setAttribute("y2", String(m.icon[1] - (dy / len) * HALF));
      };
      drags.forEach((drag, k) => {
        const m = marks[k];
        const p = parts[k]!;
        if (!m) { drag.style.display = "none"; for (const e of [p.line, p.ring, p.dot]) e.style.display = "none"; return; }
        drag.style.display = "flex";
        drag.dataset.guidePart = "pullTab"; // (the guide points at it, `dec_learn_guide`: where the anchor is, so it knows which way the tab is pulled)
        drag.dataset.guideKind = m.kind ?? "";
        drag.dataset.guideIndex = String(m.index ?? k);
        drag.dataset.guideLast = k === marks.length - 1 ? "1" : "0";
        drag.dataset.guideAx = String(Math.round(m.target[0]));
        drag.dataset.guideAy = String(Math.round(m.target[1]));
        drag.style.transform = `translate(${Math.round(m.icon[0] - HALF)}px, ${Math.round(m.icon[1] - HALF)}px)`;
        const [dx, dy] = [m.icon[0] - m.target[0], m.icon[1] - m.target[1]];
        const len = Math.hypot(dx, dy) || 1;
        const from = m.vertex ? 11 : 0; // (the line starts at the edge of the ring)
        p.line.style.display = len < 30 ? "none" : ""; // (a pad that stands on its arrow's tip needs no line)
        p.line.setAttribute("x1", String(m.target[0] + (dx / len) * from));
        p.line.setAttribute("y1", String(m.target[1] + (dy / len) * from));
        p.line.setAttribute("x2", String(m.icon[0] - (dx / len) * HALF));
        p.line.setAttribute("y2", String(m.icon[1] - (dy / len) * HALF));
        for (const o of m.also ?? []) extraLine(m, o);
        for (const c of [p.ring, p.dot]) { c.setAttribute("cx", String(m.target[0])); c.setAttribute("cy", String(m.target[1])); c.style.display = m.vertex ? "" : "none"; }
      });
      for (let k = used; k < extras.length; k++) extras[k]!.style.display = "none"; // (the lines of tips no longer held)
    },
  };
}

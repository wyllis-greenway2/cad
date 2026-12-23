// The mini lessons of the Sketch group (`dec_mini_lessons`): shapes, lines and curves, trim and friends, project, text, offset plane.
// The drawing lessons start on an empty floor seen from above; the others on a small model built from fixed numbers.
import { applyStep, block, fromRing, inBar, XY, type Chapter, type Course, type Step } from "./kit.ts";
import type { Facts } from "../facts.ts";
import { drawChain, drawRectangle } from "../../../operation/build.ts";
import { run, scene, type Session } from "../../session.ts";
import type { Vec3 } from "../../../math/vec.ts";

type P = readonly [number, number, number];
const spot = (...p: readonly P[]) => [{ spot: p }] as const;
const at = (x: number, y: number, z = 0): P => [x, y, z];
/** a click while the tool has this many points set */
const click = (id: string, kind: string, points: number, title: string, say: string, p: P, how: "click" | "dblclick" = "click"): Step => ({ id, title, say, how, stay: true, when: (f) => inBar(f, kind) && f.toolPoints === points, target: spot(p) });
const anytime = (): boolean => true;

/** a drawing tool: its figure is clicked out on the empty floor */
function drawing(id: string, name: string, kind: string, item: string, itemName: string, clicks: Step[]): Chapter {
  return { id, name, ops: [kind], view: "top", build: (s) => s, done: [`used:${kind}`], steps: [...clicks, ...fromRing(anytime, "sketch", "Sketch", item, itemName, [kind])] };
}

const RECT = drawing("rectangle", "Rectangle", "rect", "tool:rect", "Rectangle", [
  click("first", "rect", 0, "First corner", "Click here to set one corner.", at(-20, -12)),
  click("second", "rect", 1, "Other corner", "Click here to set the other corner.", at(20, 12)),
]);
const CIRCLE = drawing("circle", "Circle", "circle", "tool:circle", "Circle", [
  click("centre", "circle", 0, "Centre", "Click here to set the centre.", at(0, 0)),
  click("edge", "circle", 1, "Size", "Click here to set the size.", at(18, 0)),
]);
const POLYGON = drawing("polygon", "Polygon", "polygon", "tool:polygon", "Polygon", [
  click("centre", "polygon", 0, "Centre", "Click here to set the centre.", at(0, 0)),
  click("corner", "polygon", 1, "Corner", "Click here to set one corner.", at(18, 0)),
]);
const LINE = drawing("line", "Line", "line", "tool:line", "Line", [
  click("start", "line", 0, "Start", "Click here to start the line.", at(-20, -8)),
  click("end", "line", 1, "End", "Click here to end the line.", at(20, 8)),
]);
const ARC = drawing("arc", "Curve", "arc", "tool:arc", "Curve", [
  click("start", "arc", 0, "One end", "Click here to set one end.", at(-20, 0)),
  click("end", "arc", 1, "Other end", "Click here to set the other end.", at(20, 0)),
  click("bow", "arc", 2, "Bow", "Click here to set how far it bows.", at(0, 14)),
]);
const SPLINE = drawing("spline", "Spline", "spline", "tool:spline", "Spline", [
  click("one", "spline", 0, "First point", "Click here to start the spline.", at(-24, -6)),
  click("two", "spline", 1, "Next point", "Click here for the next point.", at(-8, 10)),
  click("three", "spline", 2, "One more", "Click here for the next point.", at(8, -8)),
  { ...click("last", "spline", 3, "Finish", "Double-click here to end the curve.", at(24, 8), "dblclick"), when: (f) => inBar(f, "spline") && f.toolPoints >= 3 }, // (a single click there adds a point: the step stays)
]);

/** a model with lines on the floor */
const lines = (s: Session, pairs: readonly (readonly [Vec3, Vec3])[]): Session => pairs.reduce((b, [a, c]) => run(b, drawChain(scene(b), XY, [a, c]).command), s);
const outline = (s: Session): Session => run(s, drawRectangle(scene(s), XY, [-20, -12, 0], [20, 12, 0], [1, 0, 0], [0, 1, 0]).command);

const TRIM: Chapter = {
  id: "trim",
  name: "Trim",
  ops: ["trim"],
  view: "top",
  build: (s) => lines(s, [[[-24, -8, 0], [24, -8, 0]], [[8, -18, 0], [8, 12, 0]]]),
  done: ["used:trim"],
  steps: [
    { id: "cut", title: "Cut a piece off", say: "Click the short end right of the crossing.", how: "click", stay: true, when: (f) => inBar(f, "trim"), target: spot(at(17, -8)) },
    ...fromRing(anytime, "sketch", "Sketch", "tool:trim", "Trim", ["trim"]),
  ],
};
const CONSTRUCTION: Chapter = {
  id: "construction",
  name: "Construction",
  ops: ["construction"],
  view: "top",
  build: outline,
  done: ["used:construction"],
  steps: [
    { id: "switch", title: "Make a construction line", say: "Click the top line. It becomes a dashed guide.", how: "click", stay: true, when: (f) => inBar(f, "construction"), target: spot(at(6, 12)) },
    ...fromRing(anytime, "sketch", "Sketch", "tool:construction", "Construction", ["construction"]),
  ],
};
const OFFSET: Chapter = {
  id: "offset",
  name: "Offset",
  ops: ["offset"],
  view: "top",
  build: outline,
  done: ["used:offset"],
  steps: [
    applyStep(["offset"]),
    { id: "pull", title: "Set the distance", say: "Drag the arrow away from the shape.", how: "pull", stay: true, when: (f) => inBar(f, "offset") && f.arrow, target: [{ tab: "handle" }, { arrow: true }] },
    { id: "pick", title: "Pick the shape", say: "Click inside the shape.", how: "click", stay: true, when: (f) => inBar(f, "offset") && !f.arrow, target: spot(at(5, 3)) },
    ...fromRing(anytime, "sketch", "Sketch", "op:offset", "Offset", ["offset"]),
  ],
};

// ---- project ----
const TOP = spot(at(9, -5, 10));
const noSketch = (f: Facts): boolean => !f.sketching && !inBar(f, "project");
const PROJECT: Chapter = {
  id: "project",
  name: "Project",
  ops: ["project"],
  build: (s) => block(s, 40, 30, 10),
  done: ["used:project"],
  steps: [
    { id: "apply", title: "Make the lines", say: "Click the pulsing button in the bottom bar.", how: "click", stay: true, when: (f) => inBar(f, "project") && f.picked > 0 && f.linesChosen, target: [{ dom: ['#bottombar [data-guide-part="barCheck"]', '[data-guide-part="barCheck"]'] }] },
    { id: "kind", title: "Choose the lines", say: "The face is picked. Click Construction in the bottom bar.", how: "click", when: (f) => inBar(f, "project") && f.picked > 0 && !f.linesChosen, target: [{ dom: ['[data-guide-choice$=":project:kind:construction"]'] }] },
    { id: "body", title: "Pick the body", say: "Click the top of the block.", how: "click", stay: true, when: (f) => inBar(f, "project") && f.picked === 0, target: TOP },
    { id: "item", title: "Pick Project", say: "Click Project in the menu.", how: "ring", when: (f) => f.ring.open && f.ring.level === "sketch", target: [{ ringItem: "tool:project" }] },
    { id: "group", title: "Open Sketch", say: "Click Sketch in the menu.", how: "ring", when: (f) => f.ring.open && f.ring.level === "root", target: [{ ringItem: "sketch" }] },
    { id: "sketching", title: "Open the circle menu", say: "Right-click an empty spot.", how: "rightclick", when: (f) => f.sketching && !f.ring.open && !inBar(f, "project") },
    { id: "face", title: "Sketch on the top", say: "Right-click the top of the block.", how: "rightclick", when: (f) => noSketch(f) && !f.ring.open, target: TOP },
  ],
};

// ---- text ----
const TEXT: Chapter = {
  id: "text",
  name: "Text",
  ops: ["text"],
  view: "top",
  build: (s) => s,
  done: ["used:text"],
  steps: [
    { id: "place", title: "Place it", say: "Click here to set where the text starts.", how: "click", stay: true, when: (f) => inBar(f, "text"), target: spot(at(-20, 0)) },
    { id: "words", title: "Type the words", say: "Type a word, then press Enter.", how: "type", stay: true, when: (f) => f.asking, target: [{ dom: ['[data-veil="1"] input'] }] },
    ...fromRing(anytime, "sketch", "Sketch", "tool:text", "Text", ["text"]),
  ],
};

// ---- offset plane ----
const OFFSET_PLANE: Chapter = {
  id: "offsetplane",
  name: "Offset plane",
  ops: ["offsetplane"],
  build: (s) => block(s, 40, 30, 10),
  done: ["plane.offset"],
  steps: [
    applyStep(["offsetplane"]),
    { id: "pull", title: "Set the distance", say: "Drag the arrow up, away from the block.", how: "pull", stay: true, when: (f) => inBar(f, "offsetplane") && f.arrow, target: [{ tab: "handle" }, { arrow: true }] },
    { id: "item", title: "Pick Offset plane", say: "Click Offset plane in the menu.", how: "ring", when: (f) => f.ring.open && f.ring.level === "sketch", target: [{ ringItem: "op:offsetplane" }] },
    { id: "group", title: "Open Sketch", say: "Click Sketch in the menu.", how: "ring", when: (f) => f.ring.open && f.ring.level === "root", target: [{ ringItem: "sketch" }] },
    { id: "face", title: "Pick the top face", say: "Right-click the top of the block.", how: "rightclick", when: (f) => !inBar(f, "offsetplane") && !f.ring.open, target: TOP },
  ],
};

const course = (id: string, name: string, chapters: readonly Chapter[]): Course => ({ id, name, group: "Sketch", chapters });
export const SKETCH: readonly Course[] = [
  course("shapes", "Shapes", [RECT, CIRCLE, POLYGON]),
  course("lines", "Lines and curves", [LINE, ARC, SPLINE]),
  course("trim", "Trim and offset", [TRIM, CONSTRUCTION, OFFSET]),
  course("project", "Project edges", [PROJECT]),
  course("text", "Text", [TEXT]),
  course("offsetplane", "Offset plane", [OFFSET_PLANE]),
];

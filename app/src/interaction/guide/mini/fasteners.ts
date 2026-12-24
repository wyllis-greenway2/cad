// The Fastener holes and screws mini lesson (`dec_mini_lessons`, `in_3251`): every kind of hole the Fastener tool cuts, its sizes (the standard's and typed ones), where the holes go (rows, a line, picked places, one by
// a click, moved by hand, points, a round face), the hardware put in, and Screw in. The face is picked first, then the tool. A chapter ends when its cut is taken back, so the holes stay to be looked at.
import { typedLength } from "../../../shared/units.ts";
import { block, column, inBar, lastStep, onRing, XY, type Chapter, type Course, type Step } from "./kit.ts";
import type { Facts } from "../facts.ts";
import { drawChain, drawCircle } from "../../../operation/build.ts";
import { type Scene } from "../../../operation/scene.ts";
import type { Command } from "../../../operation/commands.ts";
import { makeSocketHead, receiverSteps } from "../../../operation/fasteners.ts";
import { drawnRef, type Ref } from "../../../shared/ref.ts";
import { run, scene, type Session } from "../../session.ts";
import type { Vec3 } from "../../../math/vec.ts";

const H = 20;
// ---- the practice models ----
// (`watchAll`: a step is taken though the kernel is still working on the one before; a practice model is made all at once)
const add = (s: Session, f: (sc: Scene) => Command): Session => run(s, f(scene(s)), { watchAll: true });
const plate = (s: Session): Session => block(s, 60, 40, H);
const tall = (s: Session): Session => block(s, 60, 40, 30);
const post = (s: Session): Session => column(s, 15, 40);
/** a sketch plane on top of the block, to draw on */
function onTop(s: Session): { s: Session; plane: Ref } {
  const plane = drawnRef("lesson-top");
  return { s: add(plate(s), () => ({ type: "addPart", part: { ref: plane, kind: "plane", origin: "drawn", plane: null, movable: true, at: [0, 0, H], u: [1, 0, 0], v: [0, 1, 0] } }) as Command), plane };
}
const lined = (s: Session): Session => {
  const t = onTop(s);
  return add(t.s, (sc) => drawChain(sc, t.plane, [[-22, 8, H], [22, -8, H]], false).command);
};
const ringed = (s: Session): Session => {
  const t = onTop(s);
  const one = add(t.s, (sc) => drawCircle(sc, t.plane, [-18, 8, H], 4).command);
  return add(one, (sc) => drawCircle(sc, t.plane, [16, -8, H], 4).command);
};
const holeAndScrew = (s: Session): Session => {
  let out = block(s, 40, 40, H, [-30, 0, 0]); // (behind the screw as the view stands, so the screw is seen)
  const spot = { plane: XY, centre: [-30, 0, H] as [number, number, number], u: [1, 0, 0] as [number, number, number], v: [0, 1, 0] as [number, number, number] };
  for (const step of receiverSteps("counterbore", "M5", "medium", H, spot)) out = add(out, step);
  const screw = makeSocketHead("M5", 12);
  if (screw.ok) for (const step of screw.value) out = add(out, step);
  return out;
};

// ---- places on them (mm; the home view looks from +X +Y) ----
const TOP: readonly Vec3[] = [[0, 0, H]];
const TALL: readonly Vec3[] = [[0, 0, 30]];
const WALL: readonly Vec3[] = [[10.6, 10.6, 20]];
const FRONT: readonly Vec3[] = [[-30, 20, H], [30, 20, H]];
const LINE: readonly Vec3[] = [[-22, 8, H], [22, -8, H]];
const CIRCLE1: readonly Vec3[] = [[-14, 8, H]];
const CIRCLE2: readonly Vec3[] = [[20, -8, H]];
const CLICKED: readonly Vec3[] = [[12, 7, H]];
const CORNER: readonly Vec3[] = [[20, 10, H]];

// ---- the steps ----
type Test = (f: Facts) => boolean;
const cut: Test = (f) => f.steps.some((s) => s.kind === "revolve");
/** the panel is open and nothing is cut yet */
const open: Test = (f) => !!f.holesOpen && !cut(f);
/** nothing is cut and the tool is not open */
const before: Test = (f) => !f.holesOpen && !cut(f) && f.bar === null;
const val = (f: Facts, name: string): string => f.form?.[`hole.${name}`] ?? "";
const field = (name: string): string => `[data-slot-window="holes"] [data-hole-field="${name}"]`; // i18n:ok a selector
const part = (name: string): string => `[data-guide-part="${name}"]`; // i18n:ok a selector
const keys = (...k: string[]): Pick<Step, "demo" | "world"> => ({ demo: { track: [[0, 120, 66], [1, 120, 66]], scene: { kind: "keys", keys: k } }, world: { kind: "keys", keys: k } });

/** a list or a switch of the panel set to the choice `value` */
const set = (name: string, value: string, title: string, say: string, when: Test = () => true): Step => ({ id: `set-${name}`, title, say, how: "click", stay: true, when: (f) => open(f) && when(f) && val(f, name) !== value, target: [{ dom: [field(name)] }] });
/** a number typed in a box of the panel; a box of a length holds it in the number system in use (and the lesson has it typed with its unit, `said.ts`) */
const LENGTHS: ReadonlySet<string> = new Set(["length", "depth", "drill", "pitch", "boreDepth", "holeDia", "threadDia", "boreDia", "sinkDia", "offset", "rowGap", "shift", "one0", "one1"]);
const type = (name: string, value: number, title: string, say: string, when: Test = () => true): Step => {
  const length = LENGTHS.has(name) || (name === "value" && say.includes("Every")),
    done = (text: string): boolean => (length ? Math.abs((typedLength(text) ?? Infinity) - value) < 0.02 : Number(text) === value);
  return { id: `type-${name}`, title, say, how: "type", ...keys(...String(value)), ...(length ? { mm: [value] } : {}), stay: true, when: (f) => open(f) && when(f) && (val(f, name).trim() === "" || !done(val(f, name))), target: [{ dom: [field(name)] }] };
};
const press = (id: string, title: string, say: string, button: string, when: Test): Step => ({ id, title, say, how: "click", stay: true, when, target: [{ dom: [part(button)] }] });
const cutIt = (): Step => press("cut", "Cut the holes", "Click Cut in the panel.", "holesCut", open);
const close = press("close", "Close the panel", "Click Close in the panel.", "holesClose", (f) => !!f.holesOpen && cut(f));
const look = (say: string): Step => ({ id: "undo", title: "Take it back", say, shows: [...say.matchAll(/(\d+) mm\b/g)].map((m) => Number(m[1])), how: "type", ...keys("Ctrl", "Z"), stay: true, when: (f) => cut(f) && !f.holesOpen, target: [{ dom: ['[data-guide-part="undo"]'] }] });
/** the panel is open with no face picked */
const again = (say: string, spot: readonly Vec3[]): Step => ({ id: "again", title: "Pick a face", say, how: "click", when: (f) => open(f) && f.pick.faces === 0, target: [{ spot }] });
/** the menu: Shape, Fabricate and the tool, once what it works on is picked */
function menu(ready: Test): Step[] {
  const away: Test = (f) => before(f) && ready(f);
  return [
    { id: "item", title: "Pick Fastener tool", say: "Click Fastener tool in the menu.", how: "ring", when: (f) => away(f) && onRing(f, "fabricate"), target: [{ ringItem: "tool:fasteners" }] },
    { id: "fabricate", title: "Open Fabricate", say: "Click Fabricate in the menu.", how: "ring", when: (f) => away(f) && onRing(f, "shape"), target: [{ ringItem: "fabricate" }] },
    { id: "shape", title: "Open Shape", say: "Click Shape in the menu.", how: "ring", when: (f) => away(f) && onRing(f, "root"), target: [{ ringItem: "shape" }] },
    { id: "ring", title: "Open the circle menu", say: "Right-click an empty spot.", how: "menu", when: (f) => away(f) && !f.ring.open },
  ];
}
const pickFace = (say = "Click the top of the block.", spot: readonly Vec3[] = TOP): Step => ({ id: "face", title: "Pick a face", say, how: "click", when: (f) => before(f) && !f.ring.open && f.pick.faces === 0, target: [{ spot }] });
/** a face, then the menu: the usual way in */
const tool = (say?: string, spot?: readonly Vec3[]): Step[] => [...menu((f) => f.pick.faces >= 1), pickFace(say, spot)];

/** a chapter: what is to be set in the panel (in the order asked for), the way in, then Cut, Close and Ctrl+Z */
const chapter = (id: string, name: string, build: Chapter["build"], settings: readonly Step[], undo: string, way: readonly Step[] = tool(), top: readonly Vec3[] = TOP): Chapter => ({
  id,
  name,
  ops: ["fastener"],
  build,
  done: ["undone:holes"],
  steps: [look(undo), close, again("Click the top of the block.", top), ...settings, cutIt(), ...way],
});

const clearance = set("kind", "clearance", "Choose the hole", "Set Type to Clearance hole.");
const outline = set("rows", "outline", "Choose the line", "Set Line to edges stepped in.");
const screws = set("insert", "screw", "Put the screws in", "Set Insert to yes.");

const CHAPTERS: readonly Chapter[] = [
  chapter("hole", "Clearance holes", plate, [clearance, set("size", "M5", "Choose the size", "Set Size to M5.")], "Screws pass through these. Press Ctrl+Z."),
  chapter("sunk", "Countersunk screws put in", plate, [set("size", "M4", "Choose the size", "Set Size to M4."), screws], "The heads sit flush. Press Ctrl+Z."),
  chapter("bore", "Counterbore and washer", plate, [set("kind", "counterbore", "Choose the hole", "Set Type to Counterbored."), screws, set("washer", "yes", "Add washers", "Set Washer to flat washer.")], "Washers and screws are in. Press Ctrl+Z."),
  chapter("length", "Choose the screw length", tall, [set("kind", "counterbore", "Choose the hole", "Set Type to Counterbored."), screws, type("length", 16, "Type the length", "Type 16 in the Length box.")], "Each screw is 16 mm long. Press Ctrl+Z.", tool("Click the top of the block.", TALL), TALL),
  chapter("tapped", "Holes to tap", plate, [set("kind", "tapped", "Choose the hole", "Set Type to Hole to tap."), type("depth", 10, "Set the depth", "Type 10 in the Depth box. Empty goes right through.")], "Blind holes, ready for a tap. Press Ctrl+Z."),
  chapter("drill", "Clearance, then thread", tall, [set("kind", "drillTap", "Choose the hole", "Set Type to Drill + tap."), type("depth", 22, "Set the depth", "Type 22 in the Depth box."), type("drill", 10, "Set the clearance", "Type 10 in the Drill to box.")], "Wide to 10 mm, then narrower. Press Ctrl+Z.", tool("Click the top of the block.", TALL), TALL),
  chapter("nut", "Nut pockets", plate, [set("kind", "nutPocket", "Choose the hole", "Set Type to Nut pocket."), set("size", "M4", "Choose the size", "Set Size to M4."), screws], "A nut sits in each pocket. Press Ctrl+Z."),
  chapter("farnut", "A nut on the far side", plate, [clearance, set("far", "nut", "Add nut pockets", "Set Nut to pocket on the other side."), screws], "Screws above, nuts below. Press Ctrl+Z."),
  chapter("fit", "Fit and your own size", plate, [
    clearance,
    set("fit", "coarse", "Choose the fit", "Set Fit to loose.", (f) => val(f, "std") !== "1"),
    type("holeDia", 7, "Type a diameter", "Type 7 in the Hole diameter box.", (f) => val(f, "std") !== "1"),
    press("standard", "Back to the standard", "Click Use standard to empty the typed boxes.", "holesStandard", (f) => open(f) && val(f, "std") !== "1"),
  ], "Loose standard holes. Press Ctrl+Z."),
  chapter("thread", "Your own thread", plate, [set("kind", "tapped", "Choose the hole", "Set Type to Hole to tap."), type("threadDia", 6, "Type a thread", "Type 6 in the Thread diameter box."), type("pitch", 1, "Type the pitch", "Type 1 in the Pitch box. The tap drill follows.")], "Drilled for your thread. Press Ctrl+Z."),
  chapter("ownbore", "Your own counterbore", plate, [set("kind", "counterbore", "Choose the hole", "Set Type to Counterbored."), type("boreDia", 9, "Type the width", "Type 9 in the Counterbore diameter box."), type("boreDepth", 6, "Type the depth", "Type 6 in the Counterbore depth box.")], "Deeper, wider recesses. Press Ctrl+Z."),
  chapter("ownsink", "Your own countersink", plate, [type("sinkDia", 9, "Type the width", "Type 9 in the Countersink diameter box."), type("sinkAngle", 82, "Type the angle", "Type 82 in the Countersink angle box.")], "An 82 degree countersink. Press Ctrl+Z."),
  chapter("count", "Count and inset the holes", plate, [
    clearance, outline,
    set("by", "count", "Count the holes", "Set Spacing to by number."),
    type("value", 6, "Type the number", "Type 6 in the Number box."),
    type("offset", 7, "Set the inset", "Type 7 in the Inset box: the distance from the edge."),
    set("corners", "ignore", "Corners", "Set Corners to none."),
  ], "Six holes, spaced evenly. Press Ctrl+Z."),
  chapter("rows", "Two rows and spacing", plate, [
    clearance,
    set("rows", "midline", "Choose the line", "Set Line to one edge, centred."),
    type("value", 14, "Set the spacing", "Type 14 in the Every box."),
    set("ends", "centre", "Set the ends", "Set Ends to centre."),
    type("rowCount", 2, "Add a row", "Type 2 in the Rows box."),
    type("rowGap", 14, "Space the rows", "Type 14 in the Row spacing box."),
    type("shift", 4, "Shift them", "Type 4 in the Shift along box."),
  ], "Two shifted rows. Press Ctrl+Z."),
  chapter("ends", "Leave the rest at one end", plate, [
    clearance,
    set("rows", "midline", "Choose the line", "Set Line to one edge, centred."),
    type("value", 14, "Set the spacing", "Type 14 in the Every box."),
    set("ends", "remainder", "Set the ends", "Set Ends to leave the rest."),
  ], "The spare length is at one end. Press Ctrl+Z."),
  chapter("corners", "Space from the corners", plate, [
    clearance, outline,
    set("corners", "inward", "Corners", "Set Corners to from the corners."),
  ], "Each row starts at a corner. Press Ctrl+Z."),
  chapter("edge", "Follow one edge", plate, [clearance], "The holes run along that edge. Press Ctrl+Z.", [
    ...menu((f) => f.pick.faces >= 1 && f.pick.edges >= 1),
    { id: "edge", title: "Add an edge", say: "Hold Shift and click the front edge.", how: "click", when: (f) => before(f) && !f.ring.open && f.pick.faces === 1 && f.pick.edges === 0, target: [{ spot: FRONT }] },
    pickFace(),
  ]),
  chapter("line", "Holes along a drawn line", lined, [clearance, type("value", 12, "Set the spacing", "Type 12 in the Every box.")], "The holes follow the line. Press Ctrl+Z.", [
    ...menu((f) => f.pick.faces >= 1 && f.curvesPicked >= 1),
    { id: "line", title: "Add the line", say: "Hold Shift and click the drawn line.", how: "click", when: (f) => before(f) && !f.ring.open && f.pick.faces === 1 && f.curvesPicked === 0, target: [{ spot: LINE }] },
    pickFace("Click the top of the block.", [[-12, -10, H]]),
  ]),
  chapter("places", "Holes where circles are", ringed, [clearance], "One hole at each circle. Press Ctrl+Z.", [
    ...menu((f) => f.pick.faces >= 1 && f.circlesPicked >= 2),
    { id: "second", title: "Add the other", say: "Hold Shift and click the other circle too.", how: "click", when: (f) => before(f) && !f.ring.open && f.pick.faces === 1 && f.circlesPicked === 1, target: [{ spot: CIRCLE2 }] },
    { id: "first", title: "Add a circle", say: "Hold Shift and click a drawn circle.", how: "click", when: (f) => before(f) && !f.ring.open && f.pick.faces === 1 && f.circlesPicked === 0, target: [{ spot: CIRCLE1 }] },
    pickFace(),
  ]),
  chapter("one", "One hole by a click", plate, [
    clearance,
    set("one", "yes", "Place one only", "Set Holes to one, by a click."),
    { id: "place", title: "Place it", say: "Click the face where the hole goes.", how: "click", stay: true, when: (f) => open(f) && Number(val(f, "one0")) === 20 && Number(val(f, "one1")) === 30, target: [{ spot: CLICKED }] },
    type("one0", 15, "Type a distance", "Type 15 in the first distance box."),
    type("one1", 12, "Type the other", "Type 12 in the second distance box."),
  ], "One hole, at your distances. Press Ctrl+Z."),
  chapter("move", "Move and remove holes", plate, [
    clearance, outline,
    { id: "drag", title: "Move a hole", say: "Drag this hole to move it.", how: "drag", stay: true, when: (f) => open(f) && val(f, "count") === "6" && val(f, "picked") !== "1", target: [{ spot: CORNER }] },
    press("back", "Put it back", "Click Put it back to undo the move.", "holesPutBack", (f) => open(f) && val(f, "moved") === "1"),
    { id: "delete", title: "Remove a hole", say: "The hole is still picked. Press Delete to take it out.", how: "type", ...keys("Delete"), stay: true, when: (f) => open(f) && val(f, "count") === "6" },
  ], "Five holes were cut. Press Ctrl+Z."),
  chapter("points", "Make points of the holes", plate, [
    clearance, outline,
    press("points", "Make points", "Click Make points. Points can be moved like any part.", "holesPoints", (f) => open(f) && f.picked < 3),
  ], "The holes followed the points. Press Ctrl+Z."),
  chapter("round", "Holes in a round face", post, [clearance, type("depth", 8, "Set the depth", "Type 8 in the Depth box.")], "Holes round the post. Press Ctrl+Z.", tool("Click the side of the post.", WALL)),
  {
    id: "screw",
    name: "Screw in",
    ops: ["screwin"],
    must: { ok: (f) => { const m = lastStep(f, "move"); return !!m?.params && m.params.into !== undefined; }, say: "That only moved it. Try again with Screw in." },
    build: holeAndScrew,
    done: ["added:move"],
    steps: [
      { id: "item", title: "Pick Screw in", say: "Click Screw in in the menu.", how: "ring", when: (f) => !inBar(f, "screwin") && onRing(f, "place"), target: [{ ringItem: "assembly:screw" }] },
      { id: "place", title: "Open Move", say: "Click Move in the menu.", how: "ring", when: (f) => onRing(f, "root") && f.pick.whole && f.pick.faces >= 1, target: [{ ringItem: "place" }] },
      { id: "ring", title: "Open the circle menu", say: "Right-click an empty spot.", how: "menu", when: (f) => !f.ring.open && f.pick.whole && f.pick.faces >= 1 },
      { id: "wall", title: "Pick the hole", say: "Hold Shift and click inside the hole.", how: "click", when: (f) => !f.ring.open && f.pick.whole && f.pick.faces === 0, target: [{ spot: [[-33.4, -3.4, H - 2]] }] },
      { id: "screw", title: "Pick the screw", say: "Double-click the screw.", how: "dblclick", when: (f) => !f.ring.open && !f.pick.whole, target: [{ spot: [[0, 0, -2]] }] },
    ],
  },
];

export const FASTENERS: Course = { id: "fasteners", name: "Fastener holes and screws", group: "Shape", chapters: CHAPTERS };

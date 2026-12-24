// The Boolean tools mini lesson (`dec_mini_lessons`, `in_3251`): Add, Subtract (things picked first; the sides swapped, a cutter kept, several cutters, several bodies cut, picking after the tool, the step changed later), Intersect and Parts, each on bodies made to show it.
// What is worked on is picked first (double-click a body, Shift for more), then the tool is pressed. A chapter ends when its result is taken back, so it stays to be looked at.
import { block, inBar, lastStep, onRing, type Chapter, type Course, type Step } from "./kit.ts";
import type { Facts } from "../facts.ts";
import { drawCircle, drawRectangle } from "../../../operation/build.ts";
import { nextId } from "../../../operation/scene.ts";
import type { Command } from "../../../operation/commands.ts";
import { drawnRef, type Ref } from "../../../shared/ref.ts";
import { run, scene, type Session } from "../../session.ts";
import type { Vec3 } from "../../../math/vec.ts";

// ---- the practice models ----
// (a body of its own: drawn on a sketch plane of its own at height z, so its outline does not cut another's, and pulled as a new body; `watchAll`: made all at once, before the kernel has answered)
function solid(s: Session, plane: string, z: number, h: number, draw: (sc: ReturnType<typeof scene>, plane: Ref) => { command: Command; lines: Ref[] }): Session {
  const ref = drawnRef(plane);
  let out = run(s, { type: "addPart", part: { ref, kind: "plane", origin: "drawn", plane: null, movable: true, at: [0, 0, z], u: [1, 0, 0], v: [0, 1, 0] } } as Command, { watchAll: true });
  const fig = draw(scene(out), ref);
  out = run(out, fig.command, { watchAll: true });
  return run(out, { type: "addStep", step: { id: nextId(scene(out), "s"), type: "extrude", parts: fig.lines, params: { depth: h, mode: "new" } } }, { watchAll: true });
}
const bar = (s: Session, plane: string, at: Vec3, w: number, d: number, h: number): Session =>
  solid(s, plane, at[2], h, (sc, p) => drawRectangle(sc, p, [at[0] - w / 2, at[1] - d / 2, at[2]], [at[0] + w / 2, at[1] + d / 2, at[2]], [1, 0, 0], [0, 1, 0]));
const pin = (s: Session, plane: string, at: Vec3, r: number, h: number): Session =>
  solid(s, plane, at[2], h, (sc, p) => { const c = drawCircle(sc, p, at, r); return { command: c.command, lines: [c.circle] }; });

/** a low block and a tall one standing into it */
const two = (s: Session): Session => bar(block(s, 40, 40, 20, [-12, 0, 0]), "lesson-b2", [14, 0, 4], 30, 24, 30);
/** the same, with a third block standing apart behind */
const three = (s: Session): Session => bar(two(s), "lesson-b3", [-12, -40, 0], 20, 16, 20);
/** a plate with two pins standing through it */
const pins = (s: Session): Session => pin(pin(block(s, 60, 40, 12), "lesson-p1", [-16, 0, 4], 7, 18), "lesson-p2", [16, 0, 4], 7, 18);
/** two blocks side by side, and one bar across both */
const across = (s: Session): Session => bar(bar(bar(s, "lesson-a1", [-18, 0, 0], 22, 34, 20), "lesson-a2", [18, 0, 0], 22, 34, 20), "lesson-a3", [0, 0, 10], 70, 10, 16);
/** `two` with the tall block already taken out of the low one, to be changed */
function cut(s: Session): Session {
  const out = two(s);
  // (the bodies are not there until the kernel has answered, so they are named as the app names them: by the step that made each)
  const bodies = scene(out).steps.filter((x) => x.type === "extrude").map((x) => `b/x_${x.id}/o` as Ref);
  return run(out, { type: "addStep", step: { id: nextId(scene(out), "s"), type: "combine", parts: bodies, params: { mode: "subtract" } } }, { watchAll: true });
}

// ---- places on them (mm; the home view looks from +X +Y) ----
const LEFT: readonly Vec3[] = [[-24, 0, 20]];
const RIGHT: readonly Vec3[] = [[20, 0, 34]];
const PLATE: readonly Vec3[] = [[0, 12, 12]];
const PIN1: readonly Vec3[] = [[-16, 0, 22]];
const PIN2: readonly Vec3[] = [[16, 0, 22]];
const BLOCK1: readonly Vec3[] = [[-18, 12, 20]];
const BLOCK2: readonly Vec3[] = [[18, 12, 20]];
const BAR: readonly Vec3[] = [[0, 0, 26]];

// ---- the steps ----
type Test = (f: Facts) => boolean;
const made: Test = (f) => f.steps.some((s) => s.kind === "combine");
const keys = (...k: string[]): Pick<Step, "demo" | "world"> => ({ demo: { track: [[0, 120, 66], [1, 120, 66]], scene: { kind: "keys", keys: k } }, world: { kind: "keys", keys: k } });
/** the result stays on screen until the person takes it back (the next chapter's model would replace it at once) */
const look = (say: string, when: Test = made): Step => ({ id: "undo", title: "Take it back", say, how: "type", ...keys("Ctrl", "Z"), stay: true, when: (f) => when(f) && f.bar === null, target: [{ dom: ['[data-guide-part="undo"]'] }] });
/** the menu: Shape, Boolean and the tool, once what it works on is picked */
function menu(item: string, itemName: string, ready: Test): Step[] {
  const away: Test = (f) => f.bar === null && !made(f) && ready(f);
  return [
    { id: "item", title: `Pick ${itemName}`, say: `Click ${itemName} in the menu.`, how: "ring", when: (f) => away(f) && onRing(f, "boolean"), target: [{ ringItem: item }] },
    { id: "boolean", title: "Open Boolean", say: "Click Boolean in the menu.", how: "ring", when: (f) => away(f) && onRing(f, "shape"), target: [{ ringItem: "boolean" }] },
    { id: "shape", title: "Open Shape", say: "Click Shape in the menu.", how: "ring", when: (f) => away(f) && onRing(f, "root"), target: [{ ringItem: "shape" }] },
    { id: "ring", title: "Open the circle menu", say: "Right-click an empty spot.", how: "rightclick", when: (f) => away(f) && !f.ring.open },
  ];
}
/** picking whole bodies, in this order, before the tool */
const first = (title: string, say: string, spot: readonly Vec3[]): Step => ({ id: "one", title, say, how: "dblclick", when: (f) => f.bar === null && !made(f) && !f.ring.open && f.bodiesPicked === 0, target: [{ spot }] });
const more = (id: string, title: string, say: string, spot: readonly Vec3[], count: number): Step => ({ id, title, say, how: "dblclick", when: (f) => f.bar === null && !made(f) && !f.ring.open && f.bodiesPicked === count, target: [{ spot }] });
const confirm = (title: string, say: string, when: Test): Step => ({ id: "apply", title, say, how: "rightclick", when });
// Subtract: the first body picked is the one cut; the others cut it. The bubbles on the bodies (and the bar) swap the two sides and keep or remove each cutter.
const cutting = (f: Facts): boolean => inBar(f, "subtract") && !!f.cutting;
const make = (when: Test = () => true): Step => confirm("Make the cut", "Right-click an empty spot to make the cut.", (f) => cutting(f) && when(f));
const swap = (say: string, when: Test): Step => ({ id: "swap", title: "Swap the two sides", say, how: "click", when: (f) => cutting(f) && when(f), target: [{ dom: ['[data-guide-part="cut1"]'] }] }); // i18n:ok a selector
/** the body to cut, then the cutter, on the two blocks */
const lowThenTall = (): Step[] => [
  ...menu("combine:subtract", "Subtract", (f) => f.bodiesPicked === 2),
  more("two", "Add the cutter", "Hold Shift and double-click the tall block.", RIGHT, 1),
  first("Pick the body to cut", "Double-click the low block: the one to cut.", LEFT),
];
const ask = (id: string, say: string, spot: readonly Vec3[], count: number): Step => ({ id, title: "Pick a body", say, how: "click", when: (f) => !!f.asksBodies && f.bodiesPicked === count, target: [{ spot }] });

const chapter = (id: string, name: string, ops: readonly string[], build: Chapter["build"], done: Chapter["done"], steps: readonly Step[]): Chapter => ({ id, name, ops, build, done, steps });

/** what each chapter's boolean is (`interaction/cut.ts`: the mode of the step), and the words for another one made: the chapters end when the result is taken back, so it is looked at while it stands */
const ASKED = {
  union: ["add", "That was another boolean. Try again: click Add."],
  subtract: ["subtract", "That was another boolean. Try again: click Subtract."],
  intersect: ["intersect", "That was another boolean. Try again: click Intersect."],
  parts: ["regions", "That was another boolean. Try again: click Parts."],
} as const;
const asked = (c: Chapter): Chapter => {
  const [mode, say] = ASKED[c.ops[0] as keyof typeof ASKED];
  return { ...c, astray: { when: (f) => f.steps.some((s) => s.kind === "combine" && s.params?.mode !== mode), say } };
};
/** "Cut one body with another": the low block is the one cut, not the tall one */
const lowCut = (c: Chapter): Chapter => ({ ...c, astray: { when: (f) => { const s = lastStep(f, "combine"); return !!s && (s.params?.mode !== "subtract" || !s.made?.[0]?.includes(f.steps[0]!.id)); }, say: "That was not it. Try again: cut the low block with the tall one." } });

const CHAPTERS: readonly Chapter[] = [
  chapter("add", "Join all bodies", ["union"], two, ["undone:combine"], [
    look("One body now. Press Ctrl+Z to undo it."),
    ...menu("combine:add", "Add", (f) => f.bodiesPicked === 0),
  ]),
  chapter("some", "Join only some", ["union"], three, ["undone:combine"], [
    look("Only the picked bodies joined. Press Ctrl+Z."),
    ...menu("combine:add", "Add", (f) => f.bodiesPicked === 2),
    more("two", "Add the tall block", "Hold Shift and double-click the tall block.", RIGHT, 1),
    first("Pick a body", "Double-click the low block to pick it.", LEFT),
  ]),
  chapter("subtract", "Cut one body with another", ["subtract"], two, ["undone:combine"], [
    look("The tall block cut its shape out. Press Ctrl+Z."),
    make(),
    ...lowThenTall(),
  ]),
  chapter("swap", "Swap which body is cut", ["subtract"], two, ["undone:combine"], [
    look("Now the tall block was cut. Press Ctrl+Z."),
    make((f) => !!f.cutSwapped),
    swap("Click the arrows on the low block to cut the tall one instead.", (f) => !f.cutSwapped),
    ...lowThenTall(),
  ]),
  chapter("keeptool", "Keep the cutter", ["subtract"], two, ["undone:combine"], [
    look("The tall block stayed too. Press Ctrl+Z."),
    make((f) => f.partsKept === 1),
    { id: "keep", title: "Keep the cutter", say: "Click the minus on the tall block so it stays.", how: "click", when: (f) => cutting(f) && !f.partsKept, target: [{ dom: ['[data-guide-part="cut2"]'] }] }, // i18n:ok a selector
    ...lowThenTall(),
  ]),
  chapter("cutters", "Several cutters at once", ["subtract"], pins, ["undone:combine"], [
    look("Both pins cut a hole. Press Ctrl+Z."),
    make(),
    ...menu("combine:subtract", "Subtract", (f) => f.bodiesPicked === 3),
    more("three", "Add the other pin", "Hold Shift and double-click the other pin.", PIN2, 2),
    more("two", "Add a pin", "Hold Shift and double-click a pin.", PIN1, 1),
    first("Pick the plate", "Double-click the plate: it will be cut.", PLATE),
  ]),
  chapter("targets", "Cut several bodies", ["subtract"], across, ["undone:combine"], [
    look("One bar cut both blocks. Press Ctrl+Z."),
    make((f) => f.cutTargets === 2),
    swap("The bar is being cut. Click its arrows to swap sides.", (f) => f.cutTargets !== 2),
    ...menu("combine:subtract", "Subtract", (f) => f.bodiesPicked === 3),
    more("three", "Add the other block", "Hold Shift and double-click the other block.", BLOCK2, 2),
    more("two", "Add a block", "Hold Shift and double-click this block.", BLOCK1, 1),
    first("Pick the cutter first", "Double-click the long bar. It will do the cutting.", BAR),
  ]),
  chapter("twoonly", "Two bodies need no picking", ["subtract"], two, ["undone:combine"], [
    look("The first body was cut. Press Ctrl+Z."),
    make(),
    ...menu("combine:subtract", "Subtract", (f) => f.bodiesPicked === 0),
  ]),
  chapter("askafter", "Pick after the tool", ["subtract"], three, ["undone:combine"], [
    look("Cut without picking first. Press Ctrl+Z."),
    make(),
    confirm("Go on", "Right-click an empty spot to go on.", (f) => !!f.asksBodies && f.bodiesPicked === 2),
    ask("cutter", "Click the tall block: it does the cutting.", RIGHT, 1),
    ask("cut", "Click the low block: the one to cut.", LEFT, 0),
    ...menu("combine:subtract", "Subtract", (f) => f.bodiesPicked === 0),
  ]),
  chapter("edit", "Change a cut later", ["subtract"], cut, ["undone:keep"], [
    { id: "undo", title: "Take it back", say: "The cutter is back. Press Ctrl+Z to remove it again.", how: "type", ...keys("Ctrl", "Z"), stay: true, when: (f) => f.bar === null && !!f.things?.includes("keptbody"), target: [{ dom: ['[data-guide-part="undo"]'] }] },
    confirm("Save the change", "Right-click an empty spot to save the change.", (f) => cutting(f) && f.partsKept === 1),
    { id: "keep", title: "Keep the cutter", say: "Click the cutter's button at the bottom to keep it.", how: "click", when: (f) => cutting(f) && !f.partsKept, target: [{ dom: ['[data-guide-choice="Subtract:cut:2"]'] }] }, // i18n:ok a selector
    { id: "pencil", title: "Open the cut again", say: "Click the pencil next to Subtract bodies.", how: "click", when: (f) => f.bar === null && f.history, target: [{ dom: ['[data-step-kind="subtract"] [data-guide-part="numbers"]'] }] }, // i18n:ok a selector
    { id: "history", title: "Open the History", say: "Click the History button.", how: "click", when: (f) => f.bar === null && !f.history, target: [{ dom: ['[data-guide-part="history"]'] }] },
  ]),
  chapter("intersect", "Keep the overlap", ["intersect"], two, ["undone:combine"], [
    look("Only the shared part is left. Press Ctrl+Z."),
    confirm("Make it", "Right-click an empty spot to make it.", (f) => inBar(f, "intersect")),
    ...menu("combine:intersect", "Intersect", (f) => f.bodiesPicked === 0),
  ]),
  chapter("overlapkeep", "Overlap, and keep a body", ["intersect"], two, ["undone:combine"], [
    look("The overlap, and the tall block too. Press Ctrl+Z."),
    confirm("Make it", "Right-click an empty spot to make it.", (f) => inBar(f, "intersect") && f.partsKept === 1),
    { id: "keep", title: "Keep the tall block", say: "Click the minus on the tall block so it stays.", how: "click", when: (f) => inBar(f, "intersect") && !f.partsKept, target: [{ dom: ['[data-guide-part="cut2"]'] }] }, // i18n:ok a selector
    ...menu("combine:intersect", "Intersect", (f) => f.bodiesPicked === 2),
    more("two", "Add the tall block", "Hold Shift and double-click the tall block.", RIGHT, 1),
    first("Pick the bodies", "Double-click the low block to pick it.", LEFT),
  ]),
  chapter("parts", "Keep chosen parts", ["parts"], two, ["undone:combine"], [
    look("The tall block's own part is gone. Press Ctrl+Z."),
    confirm("Make it", "Right-click an empty spot to make it.", (f) => inBar(f, "subtract") && f.partsKept === 2),
    { id: "drop", title: "Drop a part", say: "Each round button is a part. Click B to drop it.", how: "click", when: (f) => inBar(f, "subtract") && f.partsKept === 3, target: [{ dom: ['[data-guide-part="cut2"]'] }] }, // i18n:ok a selector
    ...menu("combine:parts", "Parts", (f) => f.bodiesPicked === 2),
    more("two", "Add the tall block", "Hold Shift and double-click the tall block.", RIGHT, 1),
    first("Pick the bodies", "Double-click the low block to pick it.", LEFT),
  ]),
  chapter("separate", "Parts as separate bodies", ["parts"], two, ["undone:combine"], [
    look("The two parts are separate bodies. Press Ctrl+Z."),
    confirm("Make it", "Right-click an empty spot to make it.", (f) => inBar(f, "subtract") && f.partsKept === 2 && !f.options?.includes("cut:join")),
    { id: "join", title: "Keep them apart", say: "Click Joined to make the parts separate bodies.", how: "click", when: (f) => inBar(f, "subtract") && f.partsKept === 2 && !!f.options?.includes("cut:join"), target: [{ dom: ['[data-guide-choice="Cut:cut:join"]'] }] }, // i18n:ok a selector
    { id: "drop", title: "Drop the overlap", say: "Click the button where the bodies overlap, to drop it.", how: "click", when: (f) => inBar(f, "subtract") && f.partsKept === 3, target: [{ dom: ['[data-guide-part="cut3"]'] }] }, // i18n:ok a selector
    ...menu("combine:parts", "Parts", (f) => f.bodiesPicked === 2),
    more("two", "Add the tall block", "Hold Shift and double-click the tall block.", RIGHT, 1),
    first("Pick the bodies", "Double-click the low block to pick it.", LEFT),
  ]),
];

export const BOOLEANS: Course = { id: "boolean", name: "Boolean tools", group: "Shape", chapters: CHAPTERS.map((c) => (c.id === "subtract" ? lowCut(c) : asked(c))) };

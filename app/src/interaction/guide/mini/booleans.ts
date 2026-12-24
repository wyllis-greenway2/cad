// The Boolean tools mini lesson (`dec_mini_lessons`, `in_3251`): Add, Subtract (things picked first; marks turned over, a cutter kept, several cutters, several bodies cut, the switches Fuse positive and Cut at intersections, a body taken out again, picking after the tool, the step changed later), Intersect and Parts, each on bodies made to show it.
// What is worked on is picked first (double-click a body, Shift for more), then the tool is pressed. A chapter ends when its result is taken back, so it stays to be looked at.
import { block, lastStep, onRing, type Chapter, type Course, type Step } from "./kit.ts";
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
/** `two` with a pin standing through the low block */
const pinned = (s: Session): Session => pin(two(s), "lesson-p1", [-22, 0, 4], 6, 30);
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
const FAR: readonly Vec3[] = [[-12, -40, 20]];
const LOW: readonly Vec3[] = [[-10, 14, 20]]; // (the low block clear of the pin)
const PINTOP: readonly Vec3[] = [[-22, 0, 34]];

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
    { id: "ring", title: "Open the circle menu", say: "Right-click an empty spot.", how: "menu", when: (f) => away(f) && !f.ring.open },
  ];
}
/** picking whole bodies, in this order, before the tool */
const first = (title: string, say: string, spot: readonly Vec3[]): Step => ({ id: "one", title, say, how: "dblclick", when: (f) => f.bar === null && !made(f) && !f.ring.open && f.bodiesPicked === 0, target: [{ spot }] });
const more = (id: string, title: string, say: string, spot: readonly Vec3[], count: number): Step => ({ id, title, say, how: "dblclick", when: (f) => f.bar === null && !made(f) && !f.ring.open && f.bodiesPicked === count, target: [{ spot }] });
const confirm = (title: string, say: string, when: Test): Step => ({ id: "apply", title, say, how: "rightclick", when });
// The boolean tool (`dec_boolean_cut`): each body taken in is + or −; in a Subtract the first picked is + and the others −. The bubbles on the bodies (and the bar) turn a mark over; the bar has the switches.
const cutting = (f: Facts): boolean => f.cutting === "subtract";
/** which of the bodies taken in are −, as one word ("2", "13") */
const minus = (f: Facts): string => (f.cutMinus ?? []).join("");
/** Delete negative is turned off */
const kept = (f: Facts): boolean => !f.options?.includes("cut:discard");
const make = (when: Test = () => true): Step => confirm("Make the cut", "Right-click an empty spot to make the cut.", (f) => cutting(f) && when(f));
const flip = (id: string, title: string, say: string, mask: number, when: Test): Step => ({ id, title, say, how: "click", when: (f) => cutting(f) && when(f), target: [{ dom: [`[data-guide-part="cut${mask}"]`] }] }); // i18n:ok a selector
const keepTool = (group: string, when: Test, title = "Keep the cutter", say = "Turn off Delete negative so the cutter stays."): Step => ({ id: "keep", title, say, how: "click", when: (f) => when(f) && !kept(f), target: [{ dom: [`[data-guide-choice="${group}:cut:discard"]`] }] }); // i18n:ok a selector
/** one of the tool's switches is turned on, on its bar */
const turnOn = (id: "fuse" | "split", title: string, say: string, when: Test): Step => ({ id, title, say, how: "click", when: (f) => cutting(f) && !f.options?.includes(`cut:${id}`) && when(f), target: [{ dom: [`[data-guide-choice="Subtract:cut:${id}"]`] }] }); // i18n:ok a selector
/** the body to cut, then the cutter, on the two blocks */
const lowThenTall = (): Step[] => [
  ...menu("combine:subtract", "Subtract", (f) => f.bodiesPicked === 2),
  more("two", "Add the cutter", "Hold Shift and double-click the tall block.", RIGHT, 1),
  first("Pick the body to cut", "Double-click the low block: the one to cut.", LEFT),
];
const ask = (id: string, say: string, spot: readonly Vec3[], count: number): Step => ({ id, title: "Pick a body", say, how: "click", when: (f) => cutting(f) && f.bodiesPicked === count, target: [{ spot }] });

/** Add asks too: the bodies it was opened on are shown, and a right click makes it */
const join: Step = confirm("Make it", "Right-click an empty spot to make it.", (f) => f.cutting === "add" && (f.bodiesPicked ?? 0) >= 2);

const chapter = (id: string, name: string, ops: readonly string[], build: Chapter["build"], done: Chapter["done"], steps: readonly Step[]): Chapter => ({ id, name, ops, build, done, steps });

/** what each chapter's boolean is (`interaction/cut.ts`: the mode of the step), and the words for another one made: the chapters end when the result is taken back, so it is looked at while it stands */
const ASKED = {
  union: ["add", "That was another boolean. Try again: click Add."],
  subtract: ["subtract", "That was another boolean. Try again: click Subtract."],
  intersect: ["intersect", "That was another boolean. Try again: click Intersect."],
  parts: ["marks", "That was another boolean. Try again: click Parts."],
} as const;
const asked = (c: Chapter): Chapter => {
  const [mode, say] = ASKED[c.ops[0] as keyof typeof ASKED];
  return { ...c, astray: { when: (f) => f.steps.some((s) => s.kind === "combine" && s.params?.mode !== mode), say } };
};
/** a Subtract whose switches are part of what is asked: it is written as a step of its own kind (`cut.ts`, `marks`) */
const marked = (c: Chapter, key: "fuse" | "split", say: string): Chapter => ({ ...c, astray: { when: (f) => { const s = lastStep(f, "combine"); return !!s && (s.params?.mode !== "marks" || Number(s.params?.[key]) !== 1); }, say } });
/** "Cut one body with another": the low block is the one cut, not the tall one */
const lowCut = (c: Chapter): Chapter => ({ ...c, astray: { when: (f) => { const s = lastStep(f, "combine"); return !!s && (s.params?.mode !== "subtract" || !s.made?.[0]?.includes(f.steps[0]!.id)); }, say: "That was not it. Try again: cut the low block with the tall one." } });

const CHAPTERS: readonly Chapter[] = [
  chapter("add", "Join all bodies", ["union"], two, ["undone:combine"], [
    look("One body now. Press Ctrl+Z to undo it."),
    join,
    ...menu("combine:add", "Add", (f) => f.bodiesPicked === 2),
    more("two", "Add the tall block", "Hold Shift and double-click the tall block.", RIGHT, 1),
    first("Pick the bodies", "Double-click the low block to pick it.", LEFT),
  ]),
  chapter("some", "Join only some", ["union"], three, ["undone:combine"], [
    look("Only the picked bodies joined. Press Ctrl+Z."),
    join,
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
    make((f) => minus(f) === "1"),
    flip("flip2", "Turn the other mark", "Click the minus on the tall block so it adds.", 2, (f) => minus(f) === "12"),
    flip("flip1", "Turn a mark over", "Click the plus on the low block so it cuts.", 1, (f) => minus(f) === "2"),
    ...lowThenTall(),
  ]),
  chapter("keeptool", "Keep the cutter", ["subtract"], two, ["undone:combine"], [
    look("The tall block stayed too. Press Ctrl+Z."),
    make(kept),
    keepTool("Subtract", cutting),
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
    make((f) => minus(f) === "3"),
    flip("flip2", "Turn a mark over", "Click the minus on the second block so it is cut too.", 2, (f) => minus(f) === "23"),
    ...menu("combine:subtract", "Subtract", (f) => f.bodiesPicked === 3),
    more("three", "Add the bar", "Hold Shift and double-click the long bar.", BAR, 2),
    more("two", "Add a block", "Hold Shift and double-click the other block.", BLOCK2, 1),
    first("Pick the bodies", "Double-click this block: it will be cut.", BLOCK1),
  ]),
  chapter("fuse", "Join while cutting", ["subtract", "union"], pinned, ["undone:combine"], [
    look("Both blocks are one, with the hole. Press Ctrl+Z."),
    make((f) => minus(f) === "3" && !!f.options?.includes("cut:fuse")),
    turnOn("fuse", "Join the + bodies", "Turn on Fuse positive to join the + bodies.", (f) => minus(f) === "3"),
    flip("flip2", "Turn a mark over", "Click the minus on the tall block so it adds.", 2, (f) => minus(f) === "23"),
    ...menu("combine:subtract", "Subtract", (f) => f.bodiesPicked === 3),
    more("three", "Add the pin", "Hold Shift and double-click the pin.", PINTOP, 2),
    more("two", "Add the tall block", "Hold Shift and double-click the tall block.", RIGHT, 1),
    first("Pick the bodies", "Double-click the low block to pick it.", LOW),
  ]),
  chapter("split", "Split where bodies cross", ["subtract", "parts"], two, ["undone:combine"], [
    look("Every piece is its own body. Press Ctrl+Z."),
    confirm("Make it", "Right-click an empty spot to make it.", (f) => cutting(f) && kept(f) && !!f.options?.includes("cut:split")),
    keepTool("Subtract", (f) => cutting(f) && !!f.options?.includes("cut:split"), "Keep every piece", "Turn off Delete negative to keep every piece."),
    turnOn("split", "Split the bodies", "Turn on Cut at intersections.", () => true),
    ...lowThenTall(),
  ]),
  chapter("takeout", "Take a body out again", ["subtract"], three, ["undone:combine"], [
    look("The far block was left alone. Press Ctrl+Z."),
    make((f) => f.bodiesPicked === 2),
    { id: "out", title: "Take one out", say: "Point where the far block was, then click its outline.", how: "click", when: (f) => cutting(f) && f.bodiesPicked === 3, target: [{ spot: FAR }] },
    ...menu("combine:subtract", "Subtract", (f) => f.bodiesPicked === 3),
    more("three", "Add the far block", "Hold Shift and double-click the far block.", FAR, 2),
    more("two", "Add the tall block", "Hold Shift and double-click the tall block.", RIGHT, 1),
    first("Pick the body to cut", "Double-click the low block: the one to cut.", LEFT),
  ]),
  chapter("askafter", "Pick after the tool", ["subtract"], three, ["undone:combine"], [
    look("Cut without picking first. Press Ctrl+Z."),
    make((f) => f.bodiesPicked === 2),
    ask("cutter", "Click the tall block: it does the cutting.", RIGHT, 1),
    ask("cut", "Click the low block: the one to cut.", LEFT, 0),
    ...menu("combine:subtract", "Subtract", (f) => f.bodiesPicked === 0),
  ]),
  chapter("edit", "Change a cut later", ["subtract"], cut, ["undone:keep"], [
    { id: "undo", title: "Take it back", say: "The cutter is back. Press Ctrl+Z to remove it again.", how: "type", ...keys("Ctrl", "Z"), stay: true, when: (f) => f.bar === null && !!f.things?.includes("keptbody"), target: [{ dom: ['[data-guide-part="undo"]'] }] },
    confirm("Save the change", "Right-click an empty spot to save the change.", (f) => cutting(f) && kept(f)),
    keepTool("Subtract", cutting),
    { id: "pencil", title: "Open the cut again", say: "Click the pencil next to Subtract bodies.", how: "click", when: (f) => f.bar === null && f.history, target: [{ dom: ['[data-step-kind="subtract"] [data-guide-part="numbers"]'] }] }, // i18n:ok a selector
    { id: "history", title: "Open the History", say: "Click the History button.", how: "click", when: (f) => f.bar === null && !f.history, target: [{ dom: ['[data-guide-part="history"]'] }] },
  ]),
  chapter("intersect", "Keep the overlap", ["intersect"], two, ["undone:combine"], [
    look("Only the shared part is left. Press Ctrl+Z."),
    confirm("Make it", "Right-click an empty spot to make it.", (f) => f.cutting === "intersect" && f.bodiesPicked === 2),
    ...menu("combine:intersect", "Intersect", (f) => f.bodiesPicked === 2),
    more("two", "Add the tall block", "Hold Shift and double-click the tall block.", RIGHT, 1),
    first("Pick the bodies", "Double-click the low block to pick it.", LEFT),
  ]),
  chapter("overlapkeep", "Overlap, and keep the bodies", ["intersect"], two, ["undone:combine"], [
    look("The overlap, and both blocks too. Press Ctrl+Z."),
    confirm("Make it", "Right-click an empty spot to make it.", (f) => f.cutting === "intersect" && kept(f)),
    keepTool("Intersect", (f) => f.cutting === "intersect", "Keep the blocks", "Turn off Delete negative so the blocks stay."),
    ...menu("combine:intersect", "Intersect", (f) => f.bodiesPicked === 2),
    more("two", "Add the tall block", "Hold Shift and double-click the tall block.", RIGHT, 1),
    first("Pick the bodies", "Double-click the low block to pick it.", LEFT),
  ]),
  chapter("parts", "Parts as separate bodies", ["parts"], two, ["undone:combine"], [
    look("Every piece is its own body. Press Ctrl+Z."),
    confirm("Make it", "Right-click an empty spot to make it.", (f) => f.cutting === "parts" && f.bodiesPicked === 2),
    ...menu("combine:parts", "Parts", (f) => f.bodiesPicked === 2),
    more("two", "Add the tall block", "Hold Shift and double-click the tall block.", RIGHT, 1),
    first("Pick the bodies", "Double-click the low block to pick it.", LEFT),
  ]),
];

export const BOOLEANS: Course = { id: "boolean", name: "Boolean tools", group: "Shape", chapters: CHAPTERS.map((c) => (c.id === "subtract" ? lowCut(c) : c.id === "fuse" ? marked(c, "fuse", "That was not it. Try again: turn on Fuse positive.") : c.id === "split" ? marked(c, "split", "That was not it. Try again: turn on Cut at intersections.") : asked(c))) };

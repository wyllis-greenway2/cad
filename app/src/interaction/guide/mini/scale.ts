// The Scale mini lesson (`dec_mini_lessons`, `in_3251`: "an exhaustive set of things that operation can do"): one chapter for each, each on a model made to show it. What is scaled is picked first, then Scale
// is pressed in the menu. Scale stays open and makes its step when the arrow is let go or Enter is pressed (`used:scale`).
import { block, inBar, onRing, stepNum, XY, type Chapter, type Course, type Step, mm } from "./kit.ts";
import type { Demo, Target, WorldAnim } from "../lessons.ts";
import type { Facts } from "../facts.ts";
import { drawCircle } from "../../../operation/build.ts";
import { nextId } from "../../../operation/scene.ts";
import type { Command } from "../../../operation/commands.ts";
import { run, scene, type Session } from "../../session.ts";
import type { Ref } from "../../../shared/ref.ts";
import type { Vec3 } from "../../../math/vec.ts";

// ---- the practice models ----
const add = (s: Session, c: Command): Session => run(s, c, { watchAll: true }); // (`watchAll`: a model is made all at once, before the kernel has answered)
const box = (s: Session): Session => block(s, 30, 30, 20);
/** a block and a post beside it, two bodies */
const pair = (s: Session): Session => {
  const out = block(s, 24, 24, 20, [-18, 0, 0]);
  const fig = drawCircle(scene(out), XY, [20, 0, 0], 10);
  const a = add(out, fig.command);
  return add(a, { type: "addStep", step: { id: nextId(scene(a), "s"), type: "extrude", parts: [fig.circle], params: { depth: 30, mode: "new" } } });
};
const flat = (s: Session): Session => add(s, drawCircle(scene(s), XY, [0, 0, 0], 16).command);
/** the block, scaled once already */
const scaled = (s: Session): Session => {
  return add(box(s), { type: "addStep", step: { id: "s_900", type: "scale", parts: ["b/body" as Ref], params: { axis: 0, value: 1.5 } } });
};

// ---- places in them (the home view looks from +X +Y) ----
const TOP: readonly Vec3[] = [[0, 0, 20]];
const CORNER: readonly Vec3[] = [[15, 15, 20]];
const LEFT: readonly Vec3[] = [[-18, 4, 20]];
const RIGHT: readonly Vec3[] = [[20, 4, 30]];
const REGION: readonly Vec3[] = [[6, -5, 0]];

// ---- the steps ----
const open = (f: Facts): boolean => inBar(f, "scale");
/** the menu, once what is to be scaled is picked */
const tool = (ready: (f: Facts) => boolean): Step[] => [
  { id: "item", title: "Pick Scale", say: "Click Scale in the menu.", how: "ring", when: (f) => !open(f) && onRing(f, "shape"), target: [{ ringItem: "op:scale" }] },
  { id: "group", title: "Open Shape", say: "Click Shape in the menu.", how: "ring", when: (f) => !open(f) && onRing(f, "root"), target: [{ ringItem: "shape" }] },
  { id: "ring", title: "Open the circle menu", say: "Right-click an empty spot.", how: "menu", when: (f) => !open(f) && !f.ring.open && ready(f) },
];
const body = (spot: readonly Vec3[], say = "Double-click the block."): Step => ({ id: "body", title: "Pick the body", say, how: "dblclick", when: (f) => !open(f) && !f.pick.whole && !f.ring.open, target: [{ spot }] });
const whole = tool((f) => f.pick.whole);
const arrow = (h: string): readonly Target[] => [{ handle: h }];
const drag = (id: string, title: string, say: string, h: string, when: (f: Facts) => boolean = () => true): Step => ({ id, title, say, how: "pull", stay: true, when: (f) => open(f) && !f.dragging && when(f), target: arrow(h) });
const keys = (...k: string[]): { demo: Demo; world: WorldAnim } => ({ demo: { track: [[0, 120, 66], [1, 120, 66]], scene: { kind: "keys", keys: k } }, world: { kind: "keys", keys: k } });
const number = (id: string, title: string, say: string, k: string, index: number, when: (f: Facts) => boolean = () => true): Step => ({ id, title, say, how: "type", ...keys(k, "Enter"), stay: true, when: (f) => open(f) && when(f), target: [{ dom: [`input[data-chip-index="${index}"]`] }] }); // i18n:ok a selector
/** the arrows changed one way only: not all the same */
const stretched = (f: Facts): boolean => !!f.factors && new Set(f.factors.map((x) => Math.round(x * 100))).size > 1;
const PICKED = '[data-guide-choice="Scale about:scale:point"]'; // i18n:ok a selector

const chapter = (id: string, name: string, build: Chapter["build"], steps: readonly Step[], done: Chapter["done"] = ["used:scale"]): Chapter => ({ id, name, ops: ["scale"], build, done, steps });

export const SCALE: Course = {
  id: "scale",
  name: "Scale",
  group: "Shape",
  chapters: [
    { ...chapter("grow", "Every way at once", box, [
      drag("drag", "Make it bigger", "Drag the slanted arrow away from the block.", "scale"),
      ...whole,
      body(TOP),
    ]), must: { ok: (f) => stepNum(f, "scale", "value") > 1 || (!!f.stretched && f.stretched.every((k) => k > 0.999) && f.stretched.some((k) => k > 1.001)), say: "That made it smaller. Try again: drag an arrow away from the block." } },

    chapter("factor", "Type how many times", box, [
      number("factor", "Type the factor", "Type 1.5, then press Enter.", "1", 0),
      ...whole,
      body(TOP),
    ]),

    chapter("size", "Type the size you want", box, [
      { mm: [45], id: "size", title: "Type the new width", say: "Press Tab, then type 45 and press Enter.", how: "type", ...keys("Tab", "4", "5", "Enter"), stay: true, when: (f) => open(f) },
      ...whole,
      body(TOP),
    ]),

    chapter("axis", "One way only", box, [
      drag("drag", "Stretch it", "Drag the arrow along X away from the block.", "scale:x"),
      ...whole,
      body(TOP),
    ]),

    chapter("two", "Two ways together", box, [
      drag("drag", "Stretch both", "Drag the arrow along Y away from the block.", "scale:y", (f) => (f.axesHeld ?? 0) >= 2),
      { id: "second", title: "Add an arrow", say: "Hold Shift and click the Y arrow.", how: "click", stay: true, when: (f) => open(f) && f.axesHeld === 1, target: arrow("scale:y") },
      { id: "first", title: "Choose an arrow", say: "Hold Shift and click the X arrow.", how: "click", stay: true, when: (f) => open(f) && !f.axesHeld, target: arrow("scale:x") },
      ...whole,
      body(TOP),
    ]),

    chapter("axissize", "Set one width", box, [
      mm(number("size", "Type the width", "Click the Size box, type 50, press Enter.", "5", 3, stretched), [50]),
      drag("drag", "Stretch it a little", "Drag the arrow along X away from the block.", "scale:x"),
      ...whole,
      body(TOP),
    ], ["kept:scale"]),

    chapter("point", "Keep a corner still", box, [
      drag("drag", "Make it bigger", "Drag the slanted arrow. The corner stays.", "scale", (f) => !f.placing && !!f.offMiddle),
      { id: "placed", title: "Keep the point", say: "Click Picked point at the bottom again.", how: "click", stay: true, when: (f) => open(f) && !!f.placing && !!f.offMiddle, target: [{ dom: [PICKED] }] },
      { id: "corner", title: "Pick the point", say: "Click the top corner of the block.", how: "click", stay: true, when: (f) => open(f) && !!f.placing && !f.offMiddle, target: [{ spot: CORNER }] },
      { id: "point", title: "Choose the point", say: "Click Picked point at the bottom.", how: "click", stay: true, when: (f) => open(f) && !f.placing && !f.offMiddle, target: [{ dom: [PICKED] }] },
      ...whole,
      body(TOP),
    ]),

    chapter("bodies", "Two bodies together", pair, [
      drag("drag", "Make them bigger", "Drag the slanted arrow away from the bodies.", "scale"),
      ...tool((f) => f.bodiesPicked >= 2),
      { id: "second", title: "Add the post", say: "Hold Shift and double-click the post.", how: "dblclick", when: (f) => !open(f) && !f.ring.open && f.bodiesPicked === 1, target: [{ spot: RIGHT }] },
      body(LEFT),
    ]),

    chapter("sketch", "Scale a sketch", flat, [
      drag("drag", "Make it bigger", "Drag the slanted arrow away from the circle.", "scale"),
      ...tool((f) => f.region),
      { id: "region", title: "Pick the circle", say: "Click inside the circle.", how: "click", when: (f) => !open(f) && !f.region && !f.ring.open, target: [{ spot: REGION }] },
    ]),

    chapter("later", "Change it from the History", scaled, [
      { id: "pencil", title: "Change the factor", say: "Click the pencil by Scale, type 2, press Enter.", how: "click", stay: true, when: (f) => !open(f) && f.panel === "history", target: [{ dom: ['[data-step-kind="scale"] [data-guide-part="numbers"]'] }] }, // i18n:ok a selector
      { id: "history", title: "Open the History", say: "Click the History button.", how: "click", when: (f) => !open(f) && f.panel !== "history", target: [{ dom: ['[data-guide-part="history"]'] }] }, // i18n:ok a selector
    ], ["history.number"]),
  ],
};

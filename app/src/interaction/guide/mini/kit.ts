// The kit a mini lesson is written with (`dec_mini_lessons`): a lesson is a few chapters, each with a practice model of its own, built from fixed numbers, and steps in the form the beginner course has (`lessons.ts`).
// The helpers make a step's two pictures from how it is done, so a chapter says only what to do, when, and where. Pure: no page.
import type { ActionId, Facts } from "../facts.ts";
import { ringDemo, type Demo, type Lesson, type Target, type WorldAnim } from "../lessons.ts";
import { drawCircle, drawRectangle } from "../../../operation/build.ts";
import { nextId } from "../../../operation/scene.ts";
import { run, scene, type Session } from "../../session.ts";
import type { Ref } from "../../../shared/ref.ts";
import type { Vec3 } from "../../../math/vec.ts";

export interface Chapter {
  id: string;
  name: string;
  /** the icons the bottom bar shows for the operations this chapter teaches: a Teach me button there opens this chapter */
  ops: readonly string[];
  /** the practice model, on a new empty session */
  build(base: Session): Session;
  /** the view the chapter starts from (the home view when left out) */
  view?: "top";
  /** any of these finishes the chapter */
  done: readonly ActionId[];
  /** done the wrong way: the model is made again and this is said */
  wrong?: { action: ActionId; say: string; mm?: readonly (number | string)[] };
  /**
   * What the finished part must be for one of `done` to count: the thing asked for, not any use of the tool. Looked at once the operation is applied and no drag is going on. A part that does not fit is made again
   * and `say` is said; without `say` it is only not counted, where the model can still be finished from where it stands.
   */
  must?: Must;
  /** the page shows something the steps cannot go on from (a point put elsewhere than its spot): the model is made again and this is said */
  astray?: { when: (f: Facts) => boolean; say: string };
  /** in the order they are asked for: the first whose `when` holds is shown */
  steps: readonly Step[];
}
export interface Must { ok: (f: Facts) => boolean; say?: string; /** the lengths `say` writes, in mm (`said.ts`) */ mm?: readonly (number | string)[] }

export interface Course {
  id: string;
  name: string;
  /** the heading it stands under in the lesson list */
  group: string;
  chapters: readonly Chapter[];
}

/** how a step is done: it decides the pictures */
export type How = "click" | "rightclick" | /** a right click that opens the circle menu: the pictures open it and pick the item the next step asks for */ "menu" | "ring" | "pull" | "drag" | "orbit" | "dblclick" | "space" | "type";
export interface Step {
  id: string;
  title: string;
  say: string;
  when: (f: Facts) => boolean;
  how: How;
  /** the numbers of `say` that are lengths, in mm: to be typed, and read off the page or told (`said.ts`) */ mm?: readonly (number | string)[];
  shows?: readonly number[];
  /** what it points at: a selector of the page (`dom`), an item of the open ring (`ringItem`), a place in the practice model (`spot`), the pull arrow (`arrow`) and so on (`lessons.ts`, `Target`) */
  target?: readonly Target[];
  /** what finishes this step when it is not the chapter's own `done` */
  done?: readonly ActionId[];
  /** shown even while what it points at is not on the page */
  stay?: true;
  /** pictures of this step's own, where the gesture's usual ones show something else */
  demo?: Demo;
  world?: WorldAnim;
}

const press = (x: number, y: number, button: "left" | "right" = "left"): Demo => ({ track: [[0, 80, 100], [0.45, x, y], [1, x, y]], hold: [{ from: 0.5, to: 0.6, button }], scene: { kind: "circle", fill: true } });
const PICTURE: Record<How, { demo: Demo; world?: WorldAnim }> = {
  click: { demo: press(120, 66), world: { kind: "click" } },
  space: { demo: press(40, 100), world: { kind: "click", free: true } },
  rightclick: { demo: press(120, 66, "right"), world: { kind: "rightclick" } },
  menu: { demo: ringDemo(), world: { kind: "ring" } },
  ring: { demo: { track: [[0, 120, 100], [0.45, 150, 44], [1, 150, 44]], hold: [{ from: 0.5, to: 0.6, button: "left" }], scene: { kind: "ring", level: "root", open: 0 } }, world: { kind: "click" } },
  pull: { demo: { track: [[0, 120, 100], [0.2, 120, 100], [0.7, 120, 50], [1, 120, 50]], hold: [{ from: 0.2, to: 0.7, button: "left" }], scene: { kind: "pull", what: "extrude" } }, world: { kind: "pull" } },
  drag: { demo: { track: [[0, 80, 80], [0.15, 80, 80], [0.75, 150, 50], [1, 150, 50]], hold: [{ from: 0.15, to: 0.75, button: "left" }], scene: { kind: "circle" } } },
  orbit: { demo: { track: [[0, 80, 80], [0.15, 80, 80], [0.75, 150, 50], [1, 150, 50]], hold: [{ from: 0.15, to: 0.75, button: "left" }], scene: { kind: "cube", move: "orbit" } }, world: { kind: "orbit" } },
  dblclick: { demo: { track: [[0, 120, 66], [1, 120, 66]], hold: [{ from: 0.2, to: 0.3, button: "left" }, { from: 0.45, to: 0.55, button: "left" }], scene: { kind: "circle", fill: true } }, world: { kind: "dblclick" } },
  type: { demo: { track: [[0, 120, 66], [1, 120, 66]], scene: { kind: "keys", keys: ["Enter"] } }, world: { kind: "keys", keys: ["Enter"] } },
};
/** the general pictures a chapter's own takes the place of */
const OWN_PICTURE: readonly string[] = ["circle", "pull", "rim"];
/** the pictures of an arrow dragged in, not out (a push, a wall) */
export const INWARD: { demo: Demo; world: WorldAnim } = { demo: { track: [[0, 120, 50], [0.2, 120, 50], [0.7, 120, 100], [1, 120, 100]], hold: [{ from: 0.2, to: 0.7, button: "left" }], scene: { kind: "pull", what: "push" } }, world: { kind: "pull", way: "in" } };
/** a step of a chapter as the engine takes it */
export function lessonOf(c: Chapter, seq: string, s: Step): Lesson {
  const p = { ...PICTURE[s.how], ...(s.demo ? { demo: s.demo } : {}), ...(s.world ? { world: s.world } : {}) };
  // a card shows the chapter's own picture (`ui/lessonpics.ts`) wherever a gesture's usual one says nothing of the lesson; the ring, the keys to press and the turning of the view say what to do, and stay
  const act = OWN_PICTURE.includes(p.demo.scene.kind) ? (s.how === "rightclick" ? "menu" : s.how === "space" ? "apply" : s.how === "pull" || s.how === "drag" ? "drag" : s.how === "dblclick" ? "dblclick" : "click") : null;
  if (act) p.demo = { ...p.demo, scene: { kind: "lesson", pic: seq, act } };
  if (s.how === "click" && !s.target) delete p.world; // (nothing to click: "Wait a moment" showed a click in the middle of the model)
  return { id: `${seq}.${s.id}`, seq, name: c.name, title: s.title, say: s.say, done: s.done ?? c.done, when: s.when, demo: p.demo, ...(p.world ? { world: p.world } : {}), ...(s.target ? { target: s.target } : {}), ...(s.stay ? { stay: true as const } : {}), ...(s.mm ? { mm: s.mm } : {}), ...(s.shows ? { shows: s.shows } : {}) };
}

/** a step, a `must` or a `wrong` with the numbers of its sentence that are lengths: `typed` in mm (a sum written whole), `shows` those read off the page or told (`said.ts`) */
export const mm = <T extends object>(x: T, typed?: readonly (number | string)[], shows?: readonly number[]): T & { mm?: readonly (number | string)[]; shows?: readonly number[] } => ({ ...x, ...(typed ? { mm: typed } : {}), ...(shows ? { shows } : {}) });

// ---- what a finished part is ----
/** the newest step of a kind (`facts.ts` `StepFact.kind`) */
export const lastStep = (f: Facts, kind: string) => [...f.steps].reverse().find((s) => s.kind === kind);
/** a number of the newest step of a kind (NaN when there is none) */
export const stepNum = (f: Facts, kind: string, key: string): number => Number(lastStep(f, kind)?.params?.[key] ?? NaN);
/** the drawn points, as they are told in the facts (`Facts.draw.at`), and the radii of the drawn circles */
export const points = (f: Facts): [number, number, number][] => (f.draw?.at ?? "").split(";").filter((s) => s && !s.startsWith("r")).map((s) => s.split(",").map(Number) as [number, number, number]);
export const radii = (f: Facts): number[] => (f.draw?.at ?? "").split(";").filter((s) => s.startsWith("r")).map((s) => Number(s.slice(1)));

// ---- what the page shows, said shortly ----
/** nothing is open: no operation or tool in the bottom bar, no ring */
export const free = (f: Facts): boolean => f.bar === null && !f.ring.open;
/** the ring is open and shows this group (`root`: the first ring) */
export const onRing = (f: Facts, level: string): boolean => f.ring.open && f.ring.level === level;
/** the operation or tool with this icon is open in the bottom bar */
export const inBar = (f: Facts, ...kinds: string[]): boolean => f.bar !== null && kinds.includes(f.bar);

/** the three steps that take an item from the ring: open the menu (when `ready`), open its group, press the item */
export function fromRing(ready: (f: Facts) => boolean, group: string, groupName: string, item: string, itemName: string, kinds: readonly string[]): Step[] {
  const away = (f: Facts): boolean => !inBar(f, ...kinds);
  return [
    { id: `${item}.item`, title: `Pick ${itemName}`, say: `Click ${itemName} in the menu.`, how: "ring", when: (f) => away(f) && onRing(f, group), target: [{ ringItem: item }] },
    { id: `${item}.group`, title: `Open ${groupName}`, say: `Click ${groupName} in the menu.`, how: "ring", when: (f) => away(f) && onRing(f, "root"), target: [{ ringItem: group }] },
    { id: `${item}.ring`, title: "Open the circle menu", say: "Right-click an empty spot.", how: "menu", when: (f) => away(f) && !f.ring.open && ready(f) },
  ];
}
/** the step that applies an open operation */
export const applyStep = (kinds: readonly string[], when: (f: Facts) => boolean = (f) => f.pending): Step => ({ id: `apply.${kinds[0]}`, title: "Apply it", say: "Click an empty spot.", how: "space", when: (f) => inBar(f, ...kinds) && when(f) && !f.dragging });

// ---- practice models, from fixed numbers ----
export const XY = "w/XY" as Ref;
/** a block from the middle of the floor: `w` wide (x), `d` deep (y), `h` high, all in mm */
export function block(base: Session, w: number, d: number, h: number, at: Vec3 = [0, 0, 0]): Session {
  const fig = drawRectangle(scene(base), XY, [at[0] - w / 2, at[1] - d / 2, 0], [at[0] + w / 2, at[1] + d / 2, 0], [1, 0, 0], [0, 1, 0]);
  const s = run(base, fig.command);
  return run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "extrude", parts: fig.lines, params: { depth: h } } });
}
/** a round column from the floor */
export function column(base: Session, radius: number, h: number, at: Vec3 = [0, 0, 0]): Session {
  const fig = drawCircle(scene(base), XY, at, radius);
  const s = run(base, fig.command);
  return run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "extrude", parts: [fig.circle], params: { depth: h } } });
}

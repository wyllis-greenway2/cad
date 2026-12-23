// The Revolve lesson (`dec_mini_lessons`, `in_3251`): short chapters, each on a practice model made to show one thing the operation can do: full and part turns, the axis (a line picked first or clicked after,
// a corner, a world axis, the orb moved and held), a spiral, a twist, holes, several sketches at once, a cut, and changing it later.
import { fromRing, inBar, block, column, type Chapter, type Course, type Step } from "./kit.ts";
import type { Facts } from "../facts.ts";
import { drawArc, drawChain, drawCircle, drawRectangle } from "../../../operation/build.ts";
import { nextId, type Scene } from "../../../operation/scene.ts";
import type { Command } from "../../../operation/commands.ts";
import { worldRef } from "../../../shared/ref.ts";
import { run, scene, type Session } from "../../session.ts";

// (`watchAll`: a step is taken though the kernel is still working on the one before)
const add = (s: Session, f: (sc: Scene) => Command): Session => run(s, f(scene(s)), { watchAll: true });
const XZ = worldRef("XZ");
type P = readonly [number, number];
const at = (p: P): [number, number, number] => [p[0], 0, p[1]];
const line = (s: Session, a: P, b: P): Session => add(s, (sc) => drawChain(sc, XZ, [at(a), at(b)], false, { reuse: true }).command);
const arc = (s: Session, a: P, m: P, b: P): Session => add(s, (sc) => drawArc(sc, XZ, at(a), at(m), at(b), [0, -1, 0])!.command);
const rect = (s: Session, a: P, b: P): Session => add(s, (sc) => drawRectangle(sc, XZ, at(a), at(b), [1, 0, 0], [0, 0, 1]).command);
const ring = (s: Session, c: P, r: number): Session => add(s, (sc) => drawCircle(sc, XZ, at(c), r).command);

/** the half section of a turned peg: three straight edges and a turned side with an ogee curve */
const peg = (base: Session): Session => {
  let s = line(base, [0, 0], [16, 0]);
  s = line(s, [16, 0], [16, 8]);
  s = arc(s, [16, 8], [9.5, 16], [9, 27]);
  s = arc(s, [9, 27], [14, 36], [14, 46]);
  s = line(s, [14, 46], [9, 60]);
  s = line(s, [9, 60], [0, 60]);
  return line(s, [0, 60], [0, 0]);
};
/** an upright line at the world's Z axis, to turn about (and to widen the view, so the axis is in the picture) */
const post = (s: Session): Session => line(s, [0, 0], [0, 30]);
const wire = (s: Session): Session => post(ring(s, [14, 12], 4));
const square = (s: Session): Session => rect(s, [-12, -12], [12, 12]);
const hollowRing = (s: Session): Session => post(ring(rect(s, [10, 0], [26, 24]), [18, 12], 5));
const two = (s: Session): Session => post(ring(rect(s, [10, 0], [18, 8]), [15, 24], 4));
const grooved = (s: Session): Session => line(ring(column(s, 15, 40), [15, 20], 5), [0, 40], [0, 50]);
const collared = (s: Session): Session => line(rect(column(s, 15, 40), [9, 40], [19, 46]), [0, 46], [0, 56]);
const post_block = (s: Session): Session => wire(block(s, 10, 10, 8, [-14, 0, 0]));
const turned = (s: Session): Session => {
  const out = peg(s);
  const lines = Object.values(scene(out).parts).filter((p) => p.kind === "line" && p.origin === "drawn").map((p) => p.ref);
  return add(out, (sc) => ({ type: "addStep", step: { id: nextId(sc, "s"), type: "revolve", parts: lines, params: { angle: 270, advance: 0, ax: 0, ay: 0, az: 30, dx: 0, dy: 0, dz: 1 } } }));
};

// ---- what the open revolve shows ----
const rev = (f: Facts) => (inBar(f, "revolve") ? f.rev : undefined);
const out = (f: Facts): boolean => !inBar(f, "revolve");
const near = (f: Facts, x: number, y: number, z: number): boolean => { const r = rev(f); return !!r && Math.hypot(r.at[0] - x, r.at[1] - y, r.at[2] - z) < 1.5; };
/** the orb is on the world's upright axis, its axis upright */
const upright = (f: Facts): boolean => { const r = rev(f); return !!r && Math.hypot(r.at[0], r.at[1]) < 0.5 && Math.abs(r.dir[2]) > 0.99; };
/** the orb is on the world's Y axis, square to the XZ plane: a turn about it twists */
const through = (f: Facts): boolean => { const r = rev(f); return !!r && Math.hypot(r.at[0], r.at[2]) < 0.5 && Math.abs(r.dir[1]) > 0.99; };
const angleIs = (f: Facts, a: number): boolean => Math.abs((rev(f)?.angle ?? NaN) - a) < 0.01;

// ---- steps ----
/** take the figure, then Revolve from the menu (the steps after the open one come before these in a chapter) */
const open = (spot: readonly [number, number, number], say = "Click inside the shape."): Step[] => [
  ...fromRing((f) => f.region, "shape", "Shape", "op:revolve", "Revolve", ["revolve"]),
  { id: "shape", title: "Pick the shape", say, how: "click", when: (f) => out(f) && !f.region && !f.ring.open, target: [{ spot: [spot] }] },
];
const keys = (k: string): Pick<Step, "demo" | "world"> => ({ demo: { track: [[0, 120, 66], [1, 120, 66]], scene: { kind: "keys", keys: [k] } }, world: { kind: "keys", keys: [k] } });
const typed = (id: string, title: string, say: string, when: (f: Facts) => boolean): Step => ({ id, title, say, how: "type", stay: true, when: (f) => !!rev(f) && when(f), ...(say.includes("Tab") ? keys("Tab") : {}) });
const enter = (when: (f: Facts) => boolean, say = "Press Enter to make it."): Step => typed("enter", "Make it", say, when);
/** digits were typed that are not on the way to `goal`: how to rub them out (and, when Tab has taken the keys to the other number, how to get back) */
const slip = (goal: string, key: "typed" | "advTyped" = "typed"): Step[] => {
  const bad = (f: Facts) => { const t = rev(f)?.[key]; return !!t && !goal.startsWith(t); };
  const on = (f: Facts) => rev(f)?.field === (key === "typed" ? 0 : 1);
  return [
    { id: `slip.${key}`, title: "Rub it out", say: "Press Backspace to rub out the number.", how: "type", stay: true, when: (f) => bad(f) && on(f), ...keys("⌫") },
    { id: `back.${key}`, title: "Go back", say: "Press Tab to go back to the wrong number.", how: "type", stay: true, when: (f) => bad(f) && !on(f), ...keys("Tab") },
  ];
};
/** the second number: Tab takes the keys to it; once they are there, only the digits are asked for */
const second = (id: string, title: string, bare: string, tab: string, when: (f: Facts) => boolean): Step[] => [
  typed(`${id}.in`, title, bare, (f) => rev(f)!.field === 1 && when(f)),
  typed(id, title, tab, when),
];
const full = (when: (f: Facts) => boolean = () => true): Step => typed("full", "Turn all the way", "Type 360, then press Enter.", when);
/** a click on the world's Z axis, at a height that the chapter's view shows */
const axisClick = (z: number, say = "Click the upright Z axis."): Step => ({ id: "zaxis", title: "Pick the axis", say, how: "click", stay: true, when: (f) => !!rev(f) && !upright(f), target: [{ spot: [[0, 0, z]] }] });
const chapter = (id: string, name: string, build: Chapter["build"], steps: readonly Step[], done: Chapter["done"] = ["added:revolve"]): Chapter => ({ id, name, ops: ["revolve"], build, done, steps });

const PEG: readonly [number, number, number] = [5, 0, 40];
const WIRE: readonly [number, number, number] = [15, 0, 13];
const POST = "Click the upright line.";
const pencil = '[data-step] [data-guide-part="numbers"]';

export const REVOLVE: Course = {
  id: "revolve",
  name: "Revolve",
  group: "Shape",
  chapters: [
    chapter("turn", "Turn a shape", peg, [full(), ...open(PEG)]),
    chapter("angle", "Part of a turn", peg, [
      ...slip("-120"),
      enter((f) => angleIs(f, -120)),
      typed("minus", "Turn the other way", "Type -120. A minus turns the other way.", (f) => !angleIs(f, 90)),
      { id: "drag", title: "Drag the angle", say: "Drag the ring round the axis.", how: "drag", stay: true, when: (f) => !!rev(f), target: [{ handle: "rev:turn:x" }] },
      ...open(PEG),
    ]),
    chapter("lines", "Move the axis by clicking", peg, [
      full((f) => near(f, 11.5, 0, 53)),
      { id: "slant", title: "Tilt the axis", say: "Click the slanted edge at the top.", how: "click", stay: true, when: (f) => near(f, 9, 0, 27), target: [{ spot: [[11.5, 0, 53]] }] },
      { id: "corner", title: "Click a corner", say: "Click this corner. The orb moves there.", how: "click", stay: true, when: (f) => near(f, 8, 0, 0), target: [{ spot: [[9, 0, 27]] }] },
      { id: "bottom", title: "Change the axis", say: "Click the bottom edge. It is the new axis.", how: "click", stay: true, when: (f) => !!rev(f), target: [{ spot: [[8, 0, 0]] }] },
      ...open(PEG),
    ]),
    chapter("rings", "Pick a ring", peg, [
      full((f) => Math.abs(rev(f)!.dir[2]) < 0.1),
      { id: "ring", title: "Turn another way", say: "Click this ring. The shape turns about it.", how: "click", stay: true, when: (f) => !!rev(f), target: [{ handle: "rev:turn:y" }] },
      ...open(PEG),
    ]),
    chapter("first", "Pick the axis first", peg, [
      full(),
      ...fromRing((f) => f.region && f.curvesPicked > 0, "shape", "Shape", "op:revolve", "Revolve", ["revolve"]),
      { id: "axis", title: "Add the axis", say: "Hold Shift and click the bottom edge.", how: "click", when: (f) => out(f) && f.region && f.curvesPicked === 0 && !f.ring.open, target: [{ spot: [[8, 0, 0]] }] },
      { id: "shape", title: "Pick the shape", say: "Click inside the shape.", how: "click", when: (f) => out(f) && !f.region && !f.ring.open, target: [{ spot: [PEG] }] },
    ]),
    chapter("orb", "Move and hold the orb", peg, [
      full((f) => !!rev(f)!.relative && Math.abs(rev(f)!.at[0]) > 0.5),
      { id: "relative", title: "Count from here", say: "Click Absolute. Numbers count from here.", how: "click", stay: true, when: (f) => !!rev(f) && Math.abs(Math.abs(rev(f)!.at[0]) - 10) < 0.01, target: [{ dom: ['[data-guide-choice="Orb:orb:ref"]'] }] },
      { ...typed("place", "Type the place", "Click the Y box, type -10, press Tab.", (f) => Math.abs(rev(f)!.at[0]) > 0.5 && rev(f)!.sel === "piv:y"), target: [{ dom: ['input[data-chip-label^="The orb"]'] }] }, // i18n:ok a CSS selector
      { id: "again", title: "Take the arrow", say: "Click the arrow to see its number.", how: "click", stay: true, when: (f) => !!rev(f) && Math.abs(rev(f)!.at[0]) > 0.5, target: [{ handle: "piv:y" }] },
      { id: "hold", title: "Hold the orb", say: "Click the orb. Your clicks will not move it.", how: "click", stay: true, when: (f) => !!rev(f) && !rev(f)!.pinned, target: [{ handle: "pivot" }] },
      { id: "arrow", title: "Drag the orb", say: "Drag this arrow to move the orb.", how: "drag", stay: true, when: (f) => !!rev(f), target: [{ handle: "piv:y" }] },
      ...open(PEG),
    ]),
    chapter("away", "An axis beside the shape", wire, [full(upright), axisClick(15, POST), ...open(WIRE, "Click inside the circle.")]),
    chapter("spiral", "Make a spring", wire, [
      ...slip("12", "advTyped"),
      ...slip("1440"),
      enter((f) => upright(f) && angleIs(f, 1440) && Math.abs(rev(f)!.advance - 12) < 0.01),
      ...second("pitch", "Set the pitch", "Type 12: the rise per turn.", "Press Tab, then type 12: the rise per turn.", (f) => upright(f) && angleIs(f, 1440)),
      typed("turns", "Four turns", "Type 1440, which is four turns.", upright),
      axisClick(15, POST),
      ...open(WIRE, "Click inside the circle."),
    ]),
    chapter("pull", "Drag the spiral", wire, [
      ...slip("1080"),
      enter((f) => upright(f) && angleIs(f, 1080) && Math.abs(rev(f)!.advance) > 8),
      { id: "rise", title: "Drag the rise", say: "Drag the small arrow up until turns part.", how: "drag", stay: true, when: (f) => upright(f) && angleIs(f, 1080), target: [{ handle: "rev:adv:x" }] },
      typed("turns", "Three turns", "Type 1080, which is three turns.", upright),
      axisClick(15, POST),
      ...open(WIRE, "Click inside the circle."),
    ]),
    chapter("twist", "Twist a shape", square, [
      ...slip("45", "advTyped"),
      enter((f) => through(f) && Math.abs(rev(f)!.advance - 45) < 0.01),
      ...second("lift", "Set the length", "Type 45: the length.", "Press Tab, then type 45: the length.", through),
      { id: "yaxis", title: "Turn round the middle", say: "Click the Y axis, through the square.", how: "click", stay: true, when: (f) => !!rev(f) && !through(f), target: [{ spot: [[0, 22, 0]] }] },
      ...open([-8, 0, 8], "Click inside the square."),
    ]),
    chapter("holes", "A shape with a hole", hollowRing, [
      ...slip("270"),
      enter((f) => upright(f) && angleIs(f, 270)),
      typed("part", "Leave a gap", "Type 270 to see inside.", upright),
      axisClick(15, POST),
      ...open([11.5, 0, 4], "Click the shape, outside the circle."),
    ]),
    chapter("several", "Two shapes at once", two, [
      full(upright),
      axisClick(15, POST),
      ...fromRing((f) => f.region && f.picked >= 2, "shape", "Shape", "op:revolve", "Revolve", ["revolve"]),
      { id: "second", title: "Add the circle", say: "Hold Shift and click inside the circle.", how: "click", when: (f) => out(f) && f.region && f.picked < 2 && !f.ring.open, target: [{ spot: [[17, 0, 24]] }] },
      { id: "shape", title: "Pick the square", say: "Click inside the square.", how: "click", when: (f) => out(f) && !f.region && !f.ring.open, target: [{ spot: [[14, 0, 4]] }] },
    ]),
    chapter("groove", "Cut a groove", grooved, [
      full(upright),
      axisClick(45, "Click the line above the column."),
      ...open([18, 0, 20], "Click the half circle that sticks out."),
    ]),
    chapter("face", "Turn a face of a body", (s) => post(block(s, 30, 20, 12, [25, 0, 0])), [
      ...slip("90"),
      typed("part", "Turn it", "Type 90, then press Enter.", (f) => near(f, 10, 0, 12)),
      { id: "edge", title: "Pick the axis", say: "Click this short edge of the block.", how: "click", stay: true, when: (f) => !!rev(f), target: [{ spot: [[10, 0, 12]] }] },
      ...fromRing((f) => f.pick.faces >= 1, "shape", "Shape", "op:revolve", "Revolve", ["revolve"]),
      { id: "face", title: "Pick a face", say: "Click the top of the block.", how: "click", when: (f) => out(f) && f.pick.faces === 0 && !f.ring.open, target: [{ spot: [[25, 0, 12]] }] },
    ]),
    chapter("zero", "Count from a point", peg, [
      full((f) => (rev(f)!.fromRef ?? 9) < 0.01 && Math.abs(rev(f)!.at[0]) > 0.5),
      { id: "zero", title: "Start at 0 again", say: "Click 0 here. The orb now reads 0.", how: "click", stay: true, when: (f) => (rev(f)?.fromRef ?? 0) > 0.5, target: [{ dom: ['[data-guide-choice="Orb:orb:zero"]'] }] },
      { id: "arrow", title: "Drag the orb", say: "Drag this arrow to move the orb.", how: "drag", stay: true, when: (f) => !!rev(f) && rev(f)!.relative && Math.abs(rev(f)!.at[0]) < 0.5, target: [{ handle: "piv:y" }] },
      { id: "relative", title: "Count from here", say: "Click Absolute. Numbers count from here.", how: "click", stay: true, when: (f) => !!rev(f) && !rev(f)!.relative, target: [{ dom: ['[data-guide-choice="Orb:orb:ref"]'] }] },
      ...open(PEG),
    ]),
    chapter("onface", "An axis from a face", post_block, [
      full((f) => rev(f)!.at[0] < -10 && Math.abs(rev(f)!.dir[2]) > 0.99),
      { id: "facepick", title: "Click a face", say: "Click the top of the block. The axis goes there.", how: "click", stay: true, when: (f) => !!rev(f), target: [{ spot: [[-14, 0, 8]] }] },
      ...open(WIRE, "Click inside the circle."),
    ]),
    chapter("down", "A spiral going down", wire, [
      enter((f) => upright(f) && angleIs(f, 720) && Math.abs(rev(f)!.advance + 12) < 0.01),
      ...slip("-12", "advTyped"),
      ...slip("720"),
      ...second("pitch", "Go down", "Type -12: a minus goes down.", "Press Tab, then type -12: a minus goes down.", (f) => upright(f) && angleIs(f, 720)),
      typed("turns", "Two turns", "Type 720, which is two turns.", upright),
      axisClick(15, POST),
      ...open(WIRE, "Click inside the circle."),
    ]),
    chapter("join", "Add a collar", collared, [
      full(upright),
      axisClick(52, "Click the line above the column."),
      ...open([14, 0, 43], "Click inside the flat rectangle."),
    ]),
    chapter("change", "Change it later", turned, [
      ...slip("180"),
      typed("number", "Type a new angle", "Type 180, then press Enter.", () => true),
      { id: "pencil", title: "Open the step", say: "Click the pencil by the revolve.", how: "click", stay: true, when: (f) => out(f) && f.history, target: [{ dom: [pencil] }] },
      { id: "history", title: "Open History", say: "Click the History button.", how: "click", when: (f) => out(f) && !f.history, target: [{ dom: ['[data-guide-part="history"]'] }] },
    ], ["used:revolve"]),
  ],
};

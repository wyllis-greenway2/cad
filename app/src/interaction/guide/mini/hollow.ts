// The Hollow mini lesson (`dec_mini_lessons`, `in_3251`): every way Hollow can be used, on a thick-walled pipe (a column with a hole through it) whose bottom inner edge is rounded.
import { applyStep, block, inBar, INWARD, onRing, XY, type Chapter, type Course, type Must, type Step, mm } from "./kit.ts";
import type { Demo, WorldAnim } from "../lessons.ts";
import type { Facts } from "../facts.ts";
import { drawCircle } from "../../../operation/build.ts";
import { nextId } from "../../../operation/scene.ts";
import { opCommand, startOp } from "../../operations.ts";
import { run, scene, type Session } from "../../session.ts";

const R = 25, HOLE = 12, H = 40, ROUND = 5;

/** a column R wide and H high, a hole through its middle, the bottom edge of the hole rounded */
function pipe(base: Session): Session {
  const add = (s: Session, c: Parameters<typeof run>[1]): Session => run(s, c, { watchAll: true }); // (`watchAll`: made all at once, before the kernel has answered)
  let fig = drawCircle(scene(base), XY, [0, 0, 0], R);
  let s = add(base, fig.command);
  s = add(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "extrude", parts: [fig.circle], params: { depth: H } } });
  fig = drawCircle(scene(s), XY, [0, 0, 0], HOLE);
  s = add(s, fig.command);
  s = add(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "extrude", parts: [fig.circle], params: { depth: H, mode: "cut" } } });
  const edge = Object.values(scene(s).parts).find((p) => p.kind === "line" && p.origin === "body" && !!p.circle && Math.abs(p.circle.radius - HOLE) < 1e-6 && Math.abs(p.circle.center[2]) < 1e-6);
  const r = edge ? startOp(scene(s), [edge.ref], "edge") : null;
  const c = r?.ok ? opCommand(scene(s), { ...r.op, value: ROUND, auto: false }) : null;
  return c ? add(s, c) : s;
}
/** the pipe with its top ring hollowed open already, for the chapter that changes a hollow afterwards */
function bucket(base: Session): Session {
  const s = pipe(base);
  // (the rounded pipe's faces are not there until the kernel has answered, so the open face is named as the app names it: by where it looks, the pipe being the first body)
  return run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "hollow", parts: [], params: { thickness: 3, mode: "open", faces: "0,0,1,40,0,0,40,x_s_002:end", fbody: "x_s_002" } } }, { watchAll: true });
}

// ---- places on the models (mm) ----
const RING = [[0, 18.5, H]] as const; // (the flat ring on top: the side nearest the eye)
const WALL = [[17.7, 17.7, 20]] as const; // (the outer wall, facing the eye)
const BOX_TOP = [[0, 0, 20]] as const;
const BOX_FRONT = [[0, 20, 10]] as const;

// ---- shared steps ----
const notHollow = (f: Facts): boolean => !inBar(f, "hollow");
const hasHollow = (f: Facts): boolean => f.steps.some((s) => s.kind === "hollow");
type Test = (f: Facts) => boolean;
/** what is picked for each chapter, before Hollow is pressed: a wrong pick is not led on */
const oneRing: Test = (f) => !f.pick.whole && f.pick.faces === 1 && f.pick.flat === 1;
const ringAndWall: Test = (f) => !f.pick.whole && f.pick.faces === 2 && f.pick.flat === 1 && f.pick.side === 1;
const topAndFront: Test = (f) => !f.pick.whole && f.pick.faces === 2 && f.pick.flat === 2;
const wholePipe: Test = (f) => f.pick.whole;
const menu: readonly (readonly [string, string])[] = [["shape", "Shape"]];
/** the steps that open the ring, each group and press the item (only with the right things picked); the first whose `when` holds is shown */
function path(ready: Test, groups: readonly (readonly [string, string])[], item: string, itemName: string, away: Test): Step[] {
  const out: Step[] = [{ id: `${item}.item`, title: `Pick ${itemName}`, say: `Click ${itemName} in the menu.`, how: "ring", when: (f) => away(f) && ready(f) && onRing(f, groups[groups.length - 1]![0]), target: [{ ringItem: item }] }];
  for (let i = groups.length - 1; i >= 0; i--) {
    const [id, name] = groups[i]!;
    out.push({ id: `${item}.${id}`, title: `Open ${name}`, say: `Click ${name} in the menu.`, how: "ring", when: (f) => away(f) && ready(f) && onRing(f, i ? groups[i - 1]![0] : "root"), target: [{ ringItem: id }] });
  }
  out.push({ id: `${item}.ring`, title: "Open the circle menu", say: "Right-click an empty spot.", how: "menu", when: (f) => away(f) && !f.ring.open && ready(f) });
  return out;
}
const hollowMenu = (ready: Test): Step[] => path(ready, menu, "op:hollow", "Hollow", notHollow);
/** something else is picked, or the menu was opened with nothing picked: back to an empty page (`part` is a pick on the way to `ready`, left alone) */
const clear = (ready: Test, part: Test = () => false): Step => ({ id: "clear", title: "Start again", say: "Click an empty spot.", how: "space", when: (f) => notHollow(f) && !ready(f) && (f.ring.open || ((f.pick.whole || f.pick.faces > 0) && !part(f))) });
const keys = (...k: string[]): { demo: Demo; world: WorldAnim } => ({ demo: { track: [[0, 120, 66], [1, 120, 66]], scene: { kind: "keys", keys: k } }, world: { kind: "keys", keys: k } });
/** Hollow is open on something this chapter does not ask for */
const escape = (when: Test): Step => ({ id: "escape", title: "Start again", say: "Press Esc.", how: "type", ...keys("Esc"), stay: true, when: (f) => inBar(f, "hollow") && !!f.hollowMode && when(f) });
const type = (mm: string, say = `Type ${mm}, then press Enter.`, when: Test = () => true): Step => ({ id: "type", title: "Type the wall", say, how: "type", stay: true, mm: [mm], when: (f) => inBar(f, "hollow") && !!f.hollowMode && when(f) });
// a result stays on screen until the person takes it back (the next chapter's model would replace it at once)
const look = (say: string, when: Test = hasHollow): Step => ({ id: "undo", title: "Take it back", say, how: "type", ...keys("Ctrl", "Z"), stay: true, when: (f) => when(f) && notHollow(f), target: [{ dom: ['[data-guide-part="undo"]'] }] });
/** the flat ring clicked: from an empty pick, or with Hollow pressed first (it then waits for a face) */
const ringStep: Step = { id: "ring", title: "Pick the open face", say: "Click the flat ring on top.", how: "click", when: (f) => !f.ring.open && !f.pick.whole && (notHollow(f) ? f.pick.faces === 0 : !f.hollowMode), target: [{ spot: RING }] };
const addWall: Step = { id: "wall", title: "Add the outer wall", say: "Hold Shift and click the outer wall.", how: "click", when: (f) => !f.ring.open && oneRing(f) && (notHollow(f) || !!f.hollowMode), target: [{ spot: WALL }] };
// (the arrow of a hollow points into the body: the pointer in the world goes along it for a wall inside, back along it for one outside)
const DOWN: { demo: Demo; world: WorldAnim } = { demo: INWARD.demo, world: { kind: "pull" } };
const UP: { demo: Demo; world: WorldAnim } = { demo: { track: [[0, 120, 100], [0.2, 120, 100], [0.7, 120, 50], [1, 120, 50]], hold: [{ from: 0.2, to: 0.7, button: "left" }], scene: { kind: "pull", what: "extrude" } }, world: INWARD.world };
const drag = (say: string, inward: boolean): Step => ({ id: "drag", title: "Set the wall", say, how: "pull", stay: true, when: (f) => inBar(f, "hollow") && !!f.hollowMode && f.arrow && !f.pending, target: [{ tab: "handle" }, { arrow: true }], ...(inward ? DOWN : UP) });
const OUTSIDE = { action: "added:hollowout" as const, say: "That put the wall outside. Try again." };

const CHAPTERS: readonly Chapter[] = [
  {
    id: "one",
    name: "One open face",
    ops: ["hollow"],
    build: pipe,
    done: ["undone:hollow"],
    wrong: OUTSIDE,
    steps: [
      look("A bucket. Press Ctrl+Z to undo it."),
      escape((f) => !oneRing(f)),
      type("3"),
      ...hollowMenu(oneRing),
      clear(oneRing),
      ringStep,
    ],
  },
  {
    id: "two",
    name: "Two open faces",
    ops: ["hollow"],
    build: pipe,
    done: ["undone:hollow"],
    wrong: OUTSIDE,
    steps: [
      look("A pipe with a flange. Press Ctrl+Z."),
      addWall,
      escape((f) => !ringAndWall(f)),
      applyStep(["hollow"]),
      drag("Drag the arrow down into the pipe.", true),
      ...hollowMenu(ringAndWall),
      clear(ringAndWall, oneRing),
      ringStep,
    ],
  },
  {
    id: "out",
    name: "Wall on the outside",
    ops: ["hollow"],
    build: pipe,
    done: ["undone:hollow"],
    wrong: { action: "added:hollowin", say: "That put the wall inside. Try again: drag the arrow up, out of the pipe." },
    steps: [
      look("The wall grew outward. Press Ctrl+Z."),
      escape((f) => !oneRing(f)),
      applyStep(["hollow"]),
      mm(drag("Drag the arrow up, out of the pipe. Or type -3.", false), [-3]),
      ...hollowMenu(oneRing),
      clear(oneRing),
      ringStep,
    ],
  },
  {
    id: "keep",
    name: "Pick the walls",
    ops: ["hollow"],
    build: (s) => block(s, 60, 40, 20),
    done: ["undone:hollow"],
    wrong: { action: "added:hollowopen", say: "Click the round switch before typing the wall. Try again." },
    steps: [
      look("Only the picked walls stay. Press Ctrl+Z."),
      { id: "front", title: "Add the front", say: "Hold Shift and click the front face.", how: "click", when: (f) => !f.ring.open && oneRing(f) && (notHollow(f) || !!f.hollowMode), target: [{ spot: BOX_FRONT }] },
      escape((f) => !topAndFront(f)),
      type("3", undefined, (f) => f.hollowMode === "keep"),
      { id: "switch", title: "Swap open and walls", say: "Click the round switch by the arrow.", how: "click", when: (f) => inBar(f, "hollow") && f.hollowMode === "open", target: [{ dom: ['[data-guide-part="modeSwitch"]'] }] },
      ...hollowMenu(topAndFront),
      clear(topAndFront, oneRing),
      { id: "top", title: "Pick the walls to keep", say: "Click the top of the block.", how: "click", when: (f) => !f.ring.open && !f.pick.whole && (notHollow(f) ? f.pick.faces === 0 : !f.hollowMode), target: [{ spot: BOX_TOP }] },
    ],
  },
  {
    id: "edit",
    name: "Change the wall later",
    ops: ["hollow"],
    build: bucket,
    done: ["undone:hollowedit"],
    steps: [
      mm(look("The wall is 5 mm now. Press Ctrl+Z.", (f) => f.steps.some((s) => s.kind === "hollow" && s.wall === 5)), undefined, [5]),
      mm(type("10/2", "Type 10/2, then press Enter. A sum works too."), ["10/2"]),
      { id: "redo", title: "Bring it back", say: "Press Ctrl+Y to bring the hollow back.", how: "type", ...keys("Ctrl", "Y"), stay: true, when: (f) => notHollow(f) && !hasHollow(f) && !!f.redoable, target: [{ dom: ['[data-guide-part="redo"]'] }] },
      { id: "pencil", title: "Open the hollow again", say: "Click the pencil next to Hollow.", how: "click", when: (f) => notHollow(f) && hasHollow(f) && f.history, target: [{ dom: ['[data-step-kind="hollow"] [data-guide-part="numbers"]'] }] },
      { id: "history", title: "Open the History", say: "Click the History button.", how: "click", when: (f) => notHollow(f) && hasHollow(f) && !f.history, target: [{ dom: ['[data-guide-part="history"]'] }] },
    ],
  },
  {
    id: "closed",
    name: "No open face",
    ops: ["hollow"],
    build: pipe,
    done: ["removed:section"],
    steps: [
      { id: "away", title: "Look inside", say: "Drag the view to see inside. Then press Ctrl+Z.", how: "type", ...keys("Ctrl", "Z"), stay: true, when: (f) => hasHollow(f) && !!f.things?.includes("section") },
      ...path(hasHollow, [["view", "View"]], "view:eye", "Cross section", (f) => notHollow(f) && !f.things?.includes("section")),
      escape((f) => f.hollowMode !== "closed"),
      type("3"),
      ...path((f) => wholePipe(f) && !hasHollow(f), menu, "op:hollow", "Hollow", notHollow),
      { id: "clear", title: "Start again", say: "Click an empty spot.", how: "space", when: (f) => notHollow(f) && f.ring.open && !hasHollow(f) },
      { id: "body", title: "Pick the whole pipe", say: "Double-click the pipe.", how: "dblclick", when: (f) => !f.ring.open && !f.pick.whole && (notHollow(f) ? !hasHollow(f) : !f.hollowMode), target: [{ spot: RING }] },
    ],
  },
];

// ---- what each hollow must be before it is taken back ----
const hollow = (f: Facts) => [...f.steps].reverse().find((s) => s.kind === "hollow");
/** how many faces the hollow leaves open, or keeps (`params.faces`, one entry each) */
const picked = (f: Facts): number => String(hollow(f)?.params?.faces ?? "").split(";").filter(Boolean).length;
const MUST: Readonly<Record<string, Must>> = {
  one: { ok: (f) => picked(f) === 1, say: "That had another number of open faces. Try again: one." },
  two: { ok: (f) => picked(f) === 2, say: "That had another number of open faces. Try again: two." },
  out: { ok: (f) => picked(f) === 1 && (hollow(f)?.wall ?? 0) < 0, say: "That was not it. Try again: one open face, wall outside." },
  keep: { ok: (f) => !!hollow(f)?.keep, say: "Click the round switch before typing the wall. Try again." },
  edit: { ok: (f) => (hollow(f)?.wall ?? 3) !== 3 },
  closed: { ok: (f) => hollow(f)?.params?.mode === "closed", say: "That hollow had an open face. Try again: pick the whole pipe." },
};

export const HOLLOW: Course = { id: "hollow", name: "Hollow", group: "Shape", chapters: CHAPTERS.map((c) => (MUST[c.id] ? { ...c, must: MUST[c.id]! } : c)) };

// Fillet and chamfer (`dec_mini_lessons`, `in_3251`: "an exhaustive set of things that operation can do"): one chapter for each, each on a model made to show it. What is rounded is picked first (click, or
// Shift-click for several), then the tool is pressed in the menu. A pull makes its step at once, so a chapter is finished only when the operation is closed and kept (`kept:...`, `facts.ts`).
import { applyStep, block, column, free, lastStep, onRing, stepNum, XY, type Chapter, type Course, type Must, type Step, mm } from "./kit.ts";
import type { Demo, Target } from "../lessons.ts";
import type { Facts } from "../facts.ts";
import { drawChain, drawCircle, drawRectangle } from "../../../operation/build.ts";
import { nextId } from "../../../operation/scene.ts";
import { run, scene, type Session } from "../../session.ts";
import type { Ref } from "../../../shared/ref.ts";
import type { Vec3 } from "../../../math/vec.ts";

// ---- the practice models ----
const box = (s: Session): Session => block(s, 60, 40, 20);
// (the body's edges and faces are not there until the kernel has answered, so the steps made on them name them as the app does: an edge by its ends and middle, a face by where it looks; the block is the first thing in the model)
const step3 = (s: Session, type: "edgeMod" | "hollow", parts: readonly string[], params: Record<string, string | number>): Session => run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type, parts: parts as Ref[], params } }, { watchAll: true });
/** the block with its front top edge rounded already, to be changed */
const rounded = (s: Session): Session => step3(box(s), "edgeMod", ["b/body/e@30,20,20~-30,20,20~0,20,20"], { mode: "fillet", value: 6 });
/** an open box: its top face is the opening */
const tray = (s: Session): Session => step3(box(s), "hollow", [], { thickness: 5, mode: "open", faces: "0,0,1,20,0,0,20,x_s_002:end", fbody: "x_s_002" });
/** a bar with round ends: its top edges run on into each other with no corner */
const slot = (s: Session): Session => {
  const fig = drawChain(scene(s), XY, [[-18, -15, 0], [18, -15, 0], [18, 15, 0], [-18, 15, 0]], true, { bulges: [0, -0.5, 0, -0.5] });
  const out = run(s, fig.command);
  return run(out, { type: "addStep", step: { id: nextId(scene(out), "s"), type: "extrude", parts: fig.lines, params: { depth: 16 } } });
};

/** an L-shaped block: one upright edge of it is an inside corner */
const ell = (s: Session): Session => {
  const fig = drawChain(scene(s), XY, [[-30, -20, 0], [30, -20, 0], [30, 0, 0], [0, 0, 0], [0, 20, 0], [-30, 20, 0]], true);
  const out = run(s, fig.command);
  return run(out, { type: "addStep", step: { id: nextId(scene(out), "s"), type: "extrude", parts: fig.lines, params: { depth: 20 } } });
};
/** a plate with a round hole through it */
const holed = (s: Session): Session => {
  const rect = drawRectangle(scene(s), XY, [-30, -20, 0], [30, 20, 0], [1, 0, 0], [0, 1, 0]);
  const a = run(s, rect.command);
  const hole = drawCircle(scene(a), XY, [0, 0, 0], 11);
  const b = run(a, hole.command);
  return run(b, { type: "addStep", step: { id: nextId(scene(b), "s"), type: "extrude", parts: rect.lines, params: { depth: 14, holes: hole.circle } } });
};

// ---- places in them (the home view looks from +X +Y) ----
const FRONT: readonly Vec3[] = [[-30, 20, 20], [30, 20, 20]];
const SIDE: readonly Vec3[] = [[30, -20, 20], [30, 20, 20]];
const UPRIGHT: readonly Vec3[] = [[30, 20, 0], [30, 20, 20]];
const TOP: readonly Vec3[] = [[0, 0, 20]];
const SLOT: readonly Vec3[] = [[-18, 15, 16], [18, 15, 16]];
const RIM: readonly Vec3[] = [[12.73, 12.73, 30]];
const ROUND: readonly Vec3[] = [[0, 18.24, 18.24]];

// ---- the cards' pictures ----
const PICK: Demo = { track: [[0, 150, 40], [0.1, 150, 40], [0.45, 120, 60], [1, 120, 60]], hold: [{ from: 0.4, to: 0.5, button: "left" }], scene: { kind: "rim", way: "pick" } };
const pull = (way: "in" | "out"): Demo => ({ track: [[0, 150, 40], [1, 120, 60]], hold: [{ from: 0.1, to: 0.9, button: "left" }], scene: { kind: "rim", way } });
const apply = (way: "in" | "out"): Demo => ({ track: [[0, 140, 60], [0.45, 40, 30], [1, 40, 30]], hold: [{ from: 0.5, to: 0.6, button: "left" }], scene: { kind: "rim", way, done: true } });

// ---- the steps ----
const opened = (f: Facts): boolean => !!f.edge?.opened;
/** the open operation, and what more it must be */
const e = (more: (x: NonNullable<Facts["edge"]>, f: Facts) => boolean) => (f: Facts): boolean => !!f.edge?.opened && more(f.edge, f);
const on = (f: Facts, id: string): boolean => !!f.options?.includes(id);
/** a round's face is picked: its arrow is up, or a number is being typed for it (which the app takes as its size) */
const roundPicked = (f: Facts): boolean => !!f.edge?.again || f.bar === "pushpull";

const pick = (id: string, title: string, say: string, spot: readonly Vec3[], when: (f: Facts) => boolean): Step => ({ id, title, say, how: "click", when: (f) => !opened(f) && !f.ring.open && when(f), target: [{ spot }], demo: PICK });
const pickFront = pick("edge", "Pick an edge", "Click the front edge of the top.", FRONT, (f) => f.pick.edges === 0);
/** the menu, once what is to be rounded is picked */
const tool = (ready: (f: Facts) => boolean): Step[] => [
  { id: "item", title: "Pick Fillet chamfer", say: "Click Fillet chamfer in the menu.", how: "ring", when: (f) => !opened(f) && onRing(f, "shape"), target: [{ ringItem: "op:edge" }] },
  { id: "group", title: "Open Shape", say: "Click Shape in the menu.", how: "ring", when: (f) => !opened(f) && onRing(f, "root"), target: [{ ringItem: "shape" }] },
  { id: "ring", title: "Open the circle menu", say: "Right-click an empty spot.", how: "menu", when: (f) => !opened(f) && !f.ring.open && ready(f) },
];
const oneEdge = tool((f) => f.pick.edges >= 1);
/** a step inside the open operation */
const step = (id: string, title: string, say: string, how: Step["how"], when: (f: Facts) => boolean, target: readonly Target[], more: Partial<Step> = {}): Step => ({ id, title, say, how, stay: true, when: (f) => when(f) && !f.dragging, target, ...more });
const ARROW: readonly Target[] = [{ tab: "handle" }, { arrow: true }];
const drag = (say: string, when: (f: Facts) => boolean, way: "in" | "out", title: string, id = "pull"): Step => ({ id, title, say, how: "pull", stay: true, when, target: ARROW, demo: pull(way), world: { kind: "pull", ...(way === "in" ? { way: "in" as const } : {}) } });
const handle = (id: string, title: string, say: string, h: string, when: (f: Facts) => boolean): Step => step(id, title, say, "pull", when, [{ handle: h }], { demo: pull("out") });
const choice = (id: string, title: string, say: string, option: string, when: (f: Facts) => boolean): Step => step(id, title, say, "click", when, [{ dom: [`[data-guide-choice="Size:${option}"]`] }]);
const number = (id: string, title: string, say: string, when: (f: Facts) => boolean, index = 0): Step => step(id, title, say, "type", when, [{ dom: [`input[data-chip-index="${index}"]`] }]);
const done = (way: "in" | "out", when: (f: Facts) => boolean = () => true): Step => ({ ...applyStep(["edge"], (f) => opened(f) && f.edge!.size > 0 && when(f)), demo: apply(way) });

const chapter = (id: string, name: string, build: Chapter["build"], finish: Chapter["done"], steps: readonly Step[], wrong?: Chapter["wrong"]): Chapter => ({
  id,
  name,
  ops: ["edge"],
  build,
  done: finish,
  ...(wrong ? { wrong } : {}),
  steps: [...steps, { id: "again", title: "Put this away first", say: "Press Esc.", how: "type", when: (f) => !opened(f) && !free(f) && f.bar !== "edge" && f.bar !== "pushpull" }],
});

// ---- what each round must come out as, beyond a round or a chamfer (`wrong`) ----
const made = (f: Facts): readonly string[] => lastStep(f, "round")?.made ?? [];
const size = (f: Facts): number => stepNum(f, "round", "value");
const MUST: Readonly<Record<string, Must>> = {
  chamfer: { ok: (f) => f.rim.chamfer, say: "That was not dragged back. Try again: drag past the edge." },
  type: { mm: [8], ok: (f) => Math.abs(size(f) - 8) < 1.5, say: "That was another size. Try again: type 8." },
  minus: { mm: [-6], ok: (f) => Math.abs(size(f) - 6) < 0.01, say: "That was another size. Try again: type -6." },
  edges: { ok: (f) => made(f).length >= 3, say: "Not all three edges were rounded. Try again with Shift." },
  face: { ok: (f) => made(f).length >= 4, say: "That was one edge. Try again: click the top face." },
  inside: { ok: (f) => made(f).some((r) => /e@0,0,/.test(r)), say: "That was another edge. Try again: the one in the corner." },
  hole: { ok: (f) => made(f).some((r) => !/e@-?30,|e@-?[\d.]+,-?20,/.test(r)), say: "That was another edge. Try again: the edge of the hole." },
  resize: { ok: (f) => size(f) > 6.05, say: "That made it smaller. Try again: drag the arrow further out." },
  history: { ok: (f) => Math.abs(size(f) - 6) > 0.01 },
};

export const FILLET: Course = {
  id: "fillet",
  name: "Fillet and chamfer",
  group: "Shape",
  chapters: ([
    chapter("fillet", "Round an edge", box, ["kept:fillet"], [
      done("out", (f) => f.round === "fillet"),
      drag("Drag the arrow away from the block.", opened, "out", "Round the edge"),
      ...oneEdge,
      pickFront,
    ], { action: "kept:chamfer", say: "That made a chamfer. Try again: drag the arrow away from the block." }),

    chapter("chamfer", "Pull back for a chamfer", box, ["kept:chamfer"], [
      done("in", (f) => f.round === "chamfer"),
      drag("Now drag it back, past the edge.", e((x, f) => x.size > 0 && f.round === "fillet"), "in", "Make it a chamfer", "back"),
      drag("Drag the arrow away from the block.", opened, "out", "Round it first"),
      ...oneEdge,
      pickFront,
    ], { action: "kept:fillet", say: "That kept a round. Try again, and drag back past the edge." }),

    chapter("icon", "Switch with the corner icon", box, ["kept:chamfer"], [
      done("in", (f) => f.round === "chamfer"),
      step("swap", "Switch to a chamfer", "Click the corner icon by the number.", "click", e((x, f) => x.size > 0 && f.round === "fillet"), [{ dom: ["[data-swap]"] }]),
      drag("Drag the arrow away from the block.", opened, "out", "Round the edge"),
      ...oneEdge,
      pickFront,
    ], { action: "kept:fillet", say: "That kept a round. Try again, and click the corner icon." }),

    chapter("type", "Type the size", box, ["kept:fillet"], [
      number("enter", "Keep it", "Press Enter.", e((x) => x.size > 8.05)),
      number("nudge", "Nudge the size", "Press the Up arrow key.", e((x) => x.typed && Math.abs(x.size - 8) < 0.01)),
      mm(number("size", "Type a size", "Type 8.", opened), [8]),
      ...oneEdge,
      pickFront,
    ], { mm: [8], action: "kept:chamfer", say: "That made a chamfer. Try again: type 8." }),

    chapter("minus", "A minus is a chamfer", box, ["kept:chamfer"], [
      mm(number("size", "Type a chamfer", "Type -6, then press Enter.", opened), [-6]),
      ...oneEdge,
      pickFront,
    ], { action: "kept:fillet", say: "That made a round. Try again: type the minus first." }),

    chapter("edges", "Several edges at once", box, ["kept:fillet"], [
      done("out"),
      drag("Drag the arrow away from the block.", opened, "out", "Round all three"),
      ...tool((f) => f.pick.edges >= 3),
      pick("third", "And a third", "Hold Shift and click the upright edge.", UPRIGHT, (f) => f.pick.edges === 2),
      pick("second", "Add an edge", "Hold Shift and click the other top edge.", SIDE, (f) => f.pick.edges === 1),
      pickFront,
    ], { action: "kept:chamfer", say: "That made a chamfer. Try again: drag the arrow away from the block." }),

    chapter("face", "All the edges of a face", box, ["kept:fillet"], [
      done("out"),
      drag("Drag the arrow away from the block.", opened, "out", "Round the whole top"),
      ...tool((f) => f.pick.faces >= 1),
      pick("face", "Pick a face", "Click the top of the block.", TOP, (f) => f.pick.faces === 0),
    ], { action: "kept:chamfer", say: "That made a chamfer. Try again: drag the arrow away from the block." }),

    chapter("tangent", "Edges that run on", slot, ["kept:fillet"], [
      done("out"),
      drag("Drag the arrow. The whole loop follows.", opened, "out", "Round it"),
      ...oneEdge,
      pick("edge", "Pick one edge", "Click the straight edge in front.", SLOT, (f) => f.pick.edges === 0),
    ], { action: "kept:chamfer", say: "That made a chamfer. Try again: drag the arrow away from the body." }),

    chapter("rim", "Round a rim", (s) => column(s, 18, 30), ["kept:fillet"], [
      done("out"),
      drag("Drag the arrow away from the post.", opened, "out", "Round the rim"),
      ...oneEdge,
      pick("edge", "Pick a rim", "Click the round edge of the top.", RIM, (f) => f.pick.edges === 0),
    ], { action: "kept:chamfer", say: "That made a chamfer. Try again: drag the arrow away from the post." }),

    chapter("inside", "An inside corner", ell, ["kept:fillet"], [
      done("out"),
      drag("Drag the arrow down, into the open corner.", opened, "out", "Round it"),
      ...oneEdge,
      pick("edge", "Pick the inside edge", "Click the edge in the corner.", [[0, 0, 0], [0, 0, 20]], (f) => f.pick.edges === 0),
    ], { action: "kept:chamfer", say: "That made a chamfer. Try again: drag the arrow down, into the corner." }),

    chapter("hole", "Chamfer a hole", holed, ["kept:chamfer"], [
      done("in"),
      drag("Drag the arrow back a little, past the edge.", opened, "in", "Bevel the mouth"),
      ...oneEdge,
      pick("edge", "Pick the hole", "Click the edge of the hole.", [[7.8, 7.8, 14]], (f) => f.pick.edges === 0),
    ], { action: "kept:fillet", say: "That made a round. Try again, and drag back past the edge." }),

    chapter("variable", "A size that changes", box, ["kept:variable"], [
      mm(number("start", "Type one of them", "Click this number, type 3, press Enter.", e((x, f) => on(f, "variable") && x.sections >= 3 && x.stops)), [3]),
      handle("middle", "Set the middle", "Drag this middle arrow a little.", "edge:cut:0", e((x, f) => on(f, "variable") && x.end && x.sections >= 3)),
      choice("sections", "Add a section", "Click Sections at the bottom.", "sections", e((x, f) => on(f, "variable") && x.end)),
      handle("end", "Set the far end", "Drag the far arrow a little further out.", "edge:end", e((x, f) => on(f, "variable") && x.size > 0)),
      choice("variable", "Let it change", "Click Variable at the bottom.", "variable", e((x, f) => x.size > 0 && !on(f, "variable"))),
      drag("Drag the arrow away from the block.", opened, "out", "Round the edge"),
      ...oneEdge,
      pickFront,
    ], { action: "kept:plain", say: "That was one size all along. Try again, and click Variable." }),

    chapter("varchamfer", "A chamfer that changes", box, ["kept:variable"], [
      done("in", (f) => on(f, "variable") && f.edge!.end),
      choice("back", "Keep it a chamfer", "Click Chamfer at the bottom.", "chamfer", e((_, f) => on(f, "variable") && on(f, "fillet"))),
      handle("end", "Set the far end", "Drag the far arrow a little.", "edge:end", e((x, f) => on(f, "variable") && x.size > 0)),
      handle("start", "Set the near end", "Drag the near arrow a little way out.", "edge:0", e((_, f) => on(f, "variable"))),
      choice("variable", "Let it change", "Click Variable at the bottom.", "variable", e((_, f) => on(f, "chamfer") && !on(f, "variable"))),
      choice("chamfer", "Ask for a chamfer", "Click Chamfer at the bottom.", "chamfer", opened),
      ...oneEdge,
      pickFront,
    ], { action: "kept:plain", say: "That was one size all along. Try again, and click Variable." }),

    chapter("varrim", "A rim that changes", holed, ["kept:variable"], [
      mm(number("half", "Type the half way size", "Click this number, type 6, press Enter.", e((_, f) => on(f, "variable")), 2), [6]),
      choice("variable", "Let it change", "Click Variable at the bottom.", "variable", e((x, f) => x.size > 0 && !on(f, "variable"))),
      drag("Drag the arrow a little away from the hole.", opened, "out", "Round the mouth"),
      ...oneEdge,
      pick("edge", "Pick the hole", "Click the edge of the hole.", [[7.8, 7.8, 14]], (f) => f.pick.edges === 0),
    ], { action: "kept:plain", say: "That was one size all along. Try again, and click Variable." }),

    chapter("two", "A chamfer with two distances", box, ["kept:two"], [
      done("in", (f) => f.edge!.end && f.edge!.face === 1),
      choice("swap", "Swap the two", "Click Swap faces at the bottom.", "swap", e((x, f) => on(f, "twoDistances") && x.end && x.size > 0)),
      handle("other", "The other distance", "Drag the other arrow.", "edge:d1", e((x, f) => on(f, "twoDistances") && x.size > 0)),
      handle("one", "One distance", "Drag this arrow along the face.", "edge:d0", e((_, f) => on(f, "twoDistances"))),
      choice("twod", "Two distances", "Click Two distances at the bottom.", "twoDistances", opened),
      ...oneEdge,
      pickFront,
    ], { action: "kept:plain", say: "That had one distance. Try again, and click Two distances." }),

    chapter("size", "Change a round later", rounded, ["kept:resized"], [
      mm(step("type", "Type the new size", "Type 10, then press Enter.", "type", roundPicked, []), [10]),
      pick("round", "Pick the round", "Click the round face.", ROUND, (f) => !roundPicked(f)),
    ]),

    chapter("resize", "Drag a round bigger", rounded, ["kept:fillet"], [
      done("out", (f) => f.edge!.again && Math.abs(f.edge!.size - 6) > 0.05),
      drag("Drag the arrow a little further out.", (f) => !!f.edge?.again, "out", "Drag it", "size"),
      pick("round", "Pick the round", "Click the round face.", ROUND, (f) => !f.edge),
    ], { action: "kept:chamfer", say: "That made a chamfer. Try again: drag the arrow a little outwards." }),

    chapter("turn", "Turn a round into a chamfer", rounded, ["kept:chamfer"], [
      done("in", (f) => f.round === "chamfer"),
      choice("chamfer", "Make it a chamfer", "Click Chamfer at the bottom.", "chamfer", (f) => !!f.edge?.again && on(f, "fillet")),
      pick("round", "Pick the round", "Click the round face.", ROUND, (f) => !f.edge),
    ]),

    chapter("history", "Change it from the History", rounded, ["kept:fillet"], [
      mm(step("type", "Type the new size", "Type 3, then press Enter.", "type", e((x) => x.again), [{ dom: ["input[data-chip-index=\"0\"]"] }]), [3]),
      step("pencil", "Open the round again", "Click the pencil of the round.", "click", (f) => f.panel === "history" && !opened(f), [{ dom: ['[data-step-kind="fillet"] [data-guide-part="numbers"]'] }]),
      step("open", "Open the History", "Click the History button.", "click", (f) => f.panel !== "history" && !opened(f), [{ dom: ['[data-guide-part="history"]'] }]),
    ], { mm: [3], action: "kept:chamfer", say: "That made a chamfer. Try again: type 3." }),

    chapter("remove", "Take a round away", rounded, ["removed:round"], [
      step("zero", "Make it nothing", "Type 0, then press Enter.", "type", roundPicked, []),
      pick("round", "Pick the round", "Click the round face.", ROUND, (f) => !roundPicked(f)),
    ]),

    chapter("even", "On a hollow body", tray, ["kept:uneven"], [
      done("out", (f) => !on(f, "evenWall")),
      choice("even", "Leave the inside sharp", "Click Even wall to switch it off.", "evenWall", e((x, f) => x.size > 0 && on(f, "evenWall"))),
      drag("Drag the arrow away. The inside follows.", opened, "out", "Round the edge"),
      ...oneEdge,
      pick("edge", "Pick an outer edge", "Click the upright edge in front.", UPRIGHT, (f) => f.pick.edges === 0),
    ], { action: "kept:even", say: "The inside was rounded too. Try again, and switch Even wall off." }),
  ] as readonly Chapter[]).map((c) => (MUST[c.id] ? { ...c, must: MUST[c.id]! } : c)),
};

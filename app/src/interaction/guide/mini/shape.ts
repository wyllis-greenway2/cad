// The mini lessons of the Shape group (`dec_mini_lessons`): push pull, hollow, revolve, loft and sweep, scale, booleans, material, fastener hole and screw. Fillet and chamfer are in `fillet.ts`.
import { applyStep, block, inBar, INWARD, onRing, XY, type Chapter, type Course, type Step } from "./kit.ts";
import type { Facts } from "../facts.ts";
import { drawArc, drawCircle, drawRectangle } from "../../../operation/build.ts";
import { nextId, type Scene } from "../../../operation/scene.ts";
import { makeSocketHead, receiverSteps } from "../../../operation/fasteners.ts";
import type { Command } from "../../../operation/commands.ts";
import { drawnRef, worldRef, type Ref } from "../../../shared/ref.ts";
import { run, scene, type Session } from "../../session.ts";

const TOP_Z = 20;
const top = [[0, 0, TOP_Z]] as const;
// (`watchAll`: a step is taken though the kernel is still working on the one before; a practice model is made all at once, so without it a second solid is refused)
const add = (s: Session, f: (sc: Scene) => Command): Session => run(s, f(scene(s)), { watchAll: true });
const circle = (s: Session, plane: Ref, x: number, y: number, z: number, r: number): Session => add(s, (sc) => drawCircle(sc, plane, [x, y, z], r).command);

/** the steps that open the ring, then each group on the way, then press the item (any depth of groups) */
function path(ready: (f: Facts) => boolean, groups: readonly (readonly [string, string])[], item: string, itemName: string, away: (f: Facts) => boolean = (f) => f.bar === null): Step[] {
  const out: Step[] = [{ id: `${item}.item`, title: `Pick ${itemName}`, say: `Click ${itemName} in the menu.`, how: "ring", when: (f) => away(f) && onRing(f, groups[groups.length - 1]![0]), target: [{ ringItem: item }] }];
  for (let i = groups.length - 1; i >= 0; i--) {
    const [id, name] = groups[i]!;
    out.push({ id: `${item}.${id}`, title: `Open ${name}`, say: `Click ${name} in the menu.`, how: "ring", when: (f) => away(f) && onRing(f, i ? groups[i - 1]![0] : "root"), target: [{ ringItem: id }] });
  }
  out.push({ id: `${item}.ring`, title: "Open the circle menu", say: "Right-click an empty spot.", how: "rightclick", when: (f) => away(f) && !f.ring.open && ready(f) });
  return out;
}
const SHAPE_GROUP = [["shape", "Shape"]] as const;
const BOOL_GROUP = [["shape", "Shape"], ["boolean", "Boolean"]] as const;
const FAB_GROUP = [["shape", "Shape"], ["fabricate", "Fabricate"]] as const;

// ---- push pull ----
const pull = (id: string, name: string, ops: readonly string[], build: (s: Session) => Session, done: Chapter["done"], pick: Step, drag: { title: string; say: string }, wrong?: Chapter["wrong"], inward?: true): Chapter => ({
  id,
  name,
  ops,
  build,
  done,
  ...(wrong ? { wrong } : {}),
  steps: [
    applyStep(["extrude", "pushpull"]),
    { id: "drag", title: drag.title, say: drag.say, how: "pull", stay: true, when: (f) => f.arrow, target: [{ tab: "handle" }, { arrow: true }], ...(inward ? INWARD : {}) },
    pick,
  ],
});
const pickTop: Step = { id: "face", title: "Pick a face", say: "Click the top of the block.", how: "click", when: (f) => !f.arrow, target: [{ spot: top }] };
const PUSH_PULL: Course = {
  id: "push-pull",
  name: "Push pull",
  group: "Shape",
  chapters: [
    pull("sketch", "Pull a sketch", ["extrude"], (s) => circle(s, XY, 0, 0, 0, 20), ["added:extrude"], { id: "region", title: "Pick the circle", say: "Click inside the circle.", how: "click", when: (f) => !f.arrow, target: [{ spot: [[8, -6, 0]] }] }, { title: "Pull it up", say: "Drag the arrow away from the circle." }),
    pull("face", "Pull a face", ["pushpull"], (s) => block(s, 60, 40, TOP_Z), ["added:pushout"], pickTop, { title: "Pull the face", say: "Drag the arrow away from the block." }, { action: "added:pushin", say: "That pushed it in. Try again: drag the arrow away from the block." }),
    pull("push", "Push a face in", ["pushpull"], (s) => block(s, 60, 40, TOP_Z), ["added:pushin"], pickTop, { title: "Push the face", say: "Drag the arrow in, past the face." }, { action: "added:pushout", say: "That pulled it out. Try again: drag the arrow in, past the face." }, true),
  ],
};

// ---- hollow ----
const HOLLOW: Course = {
  id: "hollow",
  name: "Hollow",
  group: "Shape",
  chapters: [
    {
      id: "open",
      name: "Hollow a box",
      ops: ["hollow"],
      build: (s) => block(s, 60, 40, TOP_Z),
      done: ["added:hollowin"],
      wrong: { action: "added:hollowout", say: "That put the wall outside. Try again: drag the arrow in, past the face." },
      steps: [
        applyStep(["hollow"]),
        { id: "drag", title: "Set the wall", say: "Drag the arrow in, past the face.", how: "pull", stay: true, when: (f) => inBar(f, "hollow") && f.arrow, target: [{ tab: "handle" }, { arrow: true }], ...INWARD },
        ...path((f) => f.pick.faces >= 1, SHAPE_GROUP, "op:hollow", "Hollow", (f) => !inBar(f, "hollow")),
        { id: "face", title: "Pick the open face", say: "Click the top of the block.", how: "click", when: (f) => !inBar(f, "hollow") && f.pick.faces === 0 && !f.ring.open, target: [{ spot: top }] },
      ],
    },
  ],
};

// ---- revolve ----
const profile = (s: Session): Session => add(s, (sc) => drawRectangle(sc, worldRef("XZ"), [10, 0, 0], [25, 0, 30], [1, 0, 0], [0, 0, 1]).command);
const REVOLVE: Course = {
  id: "revolve",
  name: "Revolve",
  group: "Shape",
  chapters: [
    {
      id: "turn",
      name: "Turn a shape",
      ops: ["revolve"],
      build: profile,
      done: ["added:revolve"],
      steps: [
        { id: "full", title: "Make a full turn", say: "Type 360, then press Enter.", how: "type", stay: true, when: (f) => inBar(f, "revolve") },
        ...path((f) => f.region, SHAPE_GROUP, "op:revolve", "Revolve", (f) => !inBar(f, "revolve")),
        { id: "region", title: "Pick the shape", say: "Click inside the rectangle.", how: "click", when: (f) => !inBar(f, "revolve") && !f.region && !f.ring.open, target: [{ spot: [[17.5, 0, 15]] }] },
      ],
    },
  ],
};

// ---- loft and sweep ----
const UP: Ref = drawnRef("lessonplane");
const twoSketches = (s: Session): Session => {
  let out = circle(s, XY, 0, 0, 0, 20);
  out = run(out, { type: "addPart", part: { ref: UP, kind: "plane", origin: "drawn", plane: null, movable: true, at: [0, 0, 40], u: [1, 0, 0], v: [0, 1, 0] } } as Command);
  return circle(out, UP, 0, 0, 40, 8);
};
const pathSketch = (s: Session): Session => {
  const out = circle(s, worldRef("YZ"), 0, 0, 0, 5);
  return add(out, (sc) => drawArc(sc, XY, [0, 0, 0], [21.21, 8.79, 0], [30, 30, 0], [0, 0, 1])!.command);
};
const joinStep = (kind: string): Step => ({ id: "make", title: "Make it", say: "Click an empty spot twice.", how: "space", when: (f) => inBar(f, kind) && f.picked >= 2 });
const LOFT: Course = {
  id: "loft-sweep",
  name: "Loft and sweep",
  group: "Shape",
  chapters: [
    {
      id: "loft",
      name: "Loft two shapes",
      ops: ["loft"],
      build: twoSketches,
      done: ["added:loft"],
      steps: [
        { id: "second", title: "Pick the second shape", say: "Click inside the small circle.", how: "click", when: (f) => inBar(f, "loft") && f.picked === 1, target: [{ spot: [[4, -2, 40]] }] },
        joinStep("loft"),
        { id: "first", title: "Pick the first shape", say: "Click inside the big circle.", how: "click", when: (f) => inBar(f, "loft") && f.picked === 0, target: [{ spot: [[14, -8, 0]] }] },
        ...path(() => true, SHAPE_GROUP, "op:loft", "Loft", (f) => !inBar(f, "loft")),
      ],
    },
    {
      id: "sweep",
      name: "Sweep along a path",
      ops: ["sweep"],
      build: pathSketch,
      done: ["added:sweep"],
      steps: [
        { id: "path", title: "Pick the path", say: "Click the curved line.", how: "click", when: (f) => inBar(f, "sweep") && f.picked === 1, target: [{ spot: [[21.21, 8.79, 0]] }] },
        joinStep("sweep"),
        { id: "shape", title: "Pick the shape", say: "Click inside the circle.", how: "click", when: (f) => inBar(f, "sweep") && f.picked === 0, target: [{ spot: [[0, 2.5, -1.5]] }] },
        ...path(() => true, SHAPE_GROUP, "op:sweep", "Sweep", (f) => !inBar(f, "sweep")),
      ],
    },
  ],
};

// ---- scale ----
const SCALE: Course = {
  id: "scale",
  name: "Scale",
  group: "Shape",
  chapters: [
    {
      id: "grow",
      name: "Stretch a body",
      ops: ["scale"],
      build: (s) => block(s, 30, 30, TOP_Z),
      done: ["added:scale", "used:scale"],
      steps: [
        applyStep(["scale"]),
        { id: "drag", title: "Change the size", say: "Drag an arrow away from the block.", how: "pull", stay: true, when: (f) => inBar(f, "scale") && f.arrow, target: [{ tab: "handle" }, { arrow: true }] },
        ...path((f) => f.pick.whole, SHAPE_GROUP, "op:scale", "Scale", (f) => !inBar(f, "scale")),
        { id: "body", title: "Pick the body", say: "Double-click the block.", how: "dblclick", when: (f) => !inBar(f, "scale") && !f.pick.whole && !f.ring.open, target: [{ spot: top }] },
      ],
    },
  ],
};

// ---- booleans ----
const SECOND: Ref = drawnRef("lessonplane2"); // (a sketch plane of its own, so the two outlines do not cut each other)
const two = (s: Session): Session => {
  let out = run(block(s, 40, 40, TOP_Z, [-12, 0, 0]), { type: "addPart", part: { ref: SECOND, kind: "plane", origin: "drawn", plane: null, movable: true, at: [0, 0, 4], u: [1, 0, 0], v: [0, 1, 0] } } as Command);
  const fig = drawRectangle(scene(out), SECOND, [-1, -12, 4], [29, 12, 4], [1, 0, 0], [0, 1, 0]);
  out = run(out, fig.command);
  return add(out, (sc) => ({ type: "addStep", step: { id: nextId(sc, "s"), type: "extrude", parts: fig.lines, params: { depth: 30, mode: "new" } } }));
};
const LEFT = [[-24, 0, TOP_Z]] as const;
const RIGHT = [[20, 0, 34]] as const;
const BOOL = "Boolean tools";
const BOOLEANS: Course = {
  id: "boolean",
  name: BOOL,
  group: "Shape",
  chapters: [
    {
      id: "add",
      name: "Add two bodies",
      ops: ["union"],
      build: two,
      done: ["added:combine"],
      steps: path(() => true, BOOL_GROUP, "combine:add", "Add"),
    },
    {
      id: "subtract",
      name: "Subtract one body",
      ops: ["subtract"],
      build: two,
      done: ["added:combine"],
      steps: [
        { id: "make", title: "Make the cut", say: "Right-click an empty spot.", how: "rightclick", when: (f) => inBar(f, "subtract") && !!f.targetsChosen && f.bodiesPicked === 2 },
        { id: "cutter", title: "Pick the cutting body", say: "Click the tall block.", how: "click", when: (f) => inBar(f, "subtract") && !!f.targetsChosen, target: [{ spot: RIGHT }] },
        { id: "confirm", title: "Confirm the first body", say: "Right-click an empty spot.", how: "rightclick", when: (f) => inBar(f, "subtract") && !f.targetsChosen },
        ...path((f) => f.pick.whole, BOOL_GROUP, "combine:subtract", "Subtract", (f) => !inBar(f, "subtract")),
        { id: "keep", title: "Pick the body to cut", say: "Double-click the low block.", how: "dblclick", when: (f) => !inBar(f, "subtract") && !f.pick.whole && !f.ring.open, target: [{ spot: LEFT }] },
      ],
    },
    {
      id: "intersect",
      name: "Keep the overlap",
      ops: ["intersect"],
      build: two,
      done: ["added:combine"],
      steps: [
        { id: "make", title: "Make it", say: "Right-click an empty spot.", how: "rightclick", when: (f) => inBar(f, "intersect") },
        ...path(() => true, BOOL_GROUP, "combine:intersect", "Intersect", (f) => !inBar(f, "intersect")),
      ],
    },
    {
      id: "parts",
      name: "Keep chosen parts",
      ops: ["parts"],
      build: two,
      done: ["added:combine"],
      steps: [
        { id: "make", title: "Make it", say: "Right-click an empty spot.", how: "rightclick", when: (f) => inBar(f, "subtract") && (f.partsKept ?? 0) < 3 },
        { id: "drop", title: "Drop a part", say: "Click the round button marked B.", how: "click", when: (f) => inBar(f, "subtract") && f.partsKept === 3, target: [{ dom: ['[data-guide-part="cut2"]'] }] },
        ...path((f) => f.bodiesPicked >= 2, BOOL_GROUP, "combine:parts", "Parts", (f) => !inBar(f, "subtract")),
        { id: "other", title: "Add the second body", say: "Hold Shift and double-click the tall block.", how: "dblclick", when: (f) => !inBar(f, "subtract") && f.bodiesPicked === 1 && !f.ring.open, target: [{ spot: RIGHT }] },
        { id: "one", title: "Pick a body", say: "Double-click the low block.", how: "dblclick", when: (f) => !inBar(f, "subtract") && f.bodiesPicked === 0 && !f.ring.open, target: [{ spot: LEFT }] },
      ],
    },
  ],
};

// ---- material ----
const MATERIAL: Course = {
  id: "material",
  name: "Material",
  group: "Shape",
  chapters: [
    {
      id: "set",
      name: "Say what it is made of",
      ops: ["models"],
      build: (s) => block(s, 60, 40, TOP_Z),
      done: ["added:material"],
      steps: [
        { id: "type", title: "Name the material", say: "Type PLA, then press Enter.", how: "type", when: (f) => f.asking, target: [{ dom: ['input[data-field="material"]'] }] },
        ...path((f) => f.pick.whole, FAB_GROUP, "fab:material", "Material", (f) => !f.asking),
        { id: "body", title: "Pick the body", say: "Double-click the block.", how: "dblclick", when: (f) => !f.asking && !f.pick.whole && !f.ring.open, target: [{ spot: top }] },
      ],
    },
  ],
};

// ---- fastener hole, screw in ----
const holeSpot = { plane: XY, centre: [-30, 0, TOP_Z] as [number, number, number], u: [1, 0, 0] as [number, number, number], v: [0, 1, 0] as [number, number, number] };
const holeAndScrew = (s: Session): Session => {
  let out = block(s, 40, 40, TOP_Z, [-30, 0, 0]); // (behind the screw as the view stands, so the screw is seen)
  for (const step of receiverSteps("counterbore", "M5", "medium", TOP_Z, holeSpot)) out = add(out, step);
  const screw = makeSocketHead("M5", 12);
  if (screw.ok) for (const step of screw.value) out = add(out, step);
  return out;
};
const FASTENERS: Course = {
  id: "fasteners",
  name: "Fastener holes and screws",
  group: "Shape",
  chapters: [
    {
      id: "hole",
      name: "Cut fastener holes",
      ops: ["fastener"],
      build: (s) => block(s, 60, 40, TOP_Z),
      done: ["added:revolve"],
      steps: [
        { id: "cut", title: "Cut the holes", say: "Click Cut in the panel.", how: "click", when: (f) => !!f.holesOpen, target: [{ dom: ['[data-slot-window="holes"] > div:last-child button:last-child'] }] },
        ...path((f) => f.pick.faces >= 1, FAB_GROUP, "tool:fasteners", "Fastener tool", (f) => !f.holesOpen),
        { id: "face", title: "Pick a face", say: "Click the top of the block.", how: "click", when: (f) => !f.holesOpen && f.pick.faces === 0 && !f.ring.open, target: [{ spot: top }] },
      ],
    },
    {
      id: "screw",
      name: "Screw in",
      ops: ["screwin"],
      build: holeAndScrew,
      done: ["added:move"],
      steps: [
        ...path((f) => f.pick.whole && f.pick.faces >= 1, [["place", "Move"]], "assembly:screw", "Screw in", (f) => !f.holesOpen),
        { id: "wall", title: "Pick the hole", say: "Hold Shift and click inside the hole.", how: "click", when: (f) => !f.holesOpen && f.pick.whole && f.pick.faces === 0 && !f.ring.open, target: [{ spot: [[-33.4, -3.4, TOP_Z - 2]] }] },
        { id: "screw", title: "Pick the screw", say: "Double-click the screw.", how: "dblclick", when: (f) => !f.holesOpen && !f.pick.whole && !f.ring.open, target: [{ spot: [[0, 0, -2]] }] },
        { id: "close", title: "Close the panel", say: "Click Close in the panel.", how: "click", when: (f) => !!f.holesOpen, target: [{ dom: ['[data-slot-window="holes"] > div:last-child button:first-child'] }] },
      ],
    },
  ],
};

export const SHAPE: readonly Course[] = [PUSH_PULL, HOLLOW, REVOLVE, LOFT, SCALE, BOOLEANS, MATERIAL, FASTENERS];

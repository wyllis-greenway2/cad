// The mini lessons of the Shape group (`dec_mini_lessons`): push pull, hollow, revolve, loft and sweep, scale, booleans, fastener hole and screw. Fillet and chamfer are in `fillet.ts`.
import { LOFT_SWEEP } from "./loftsweep.ts";
import { HOLLOW } from "./hollow.ts";
import { applyStep, block, inBar, INWARD, lastStep, onRing, stepNum, XY, type Chapter, type Course, type Must, type Step } from "./kit.ts";
import type { Facts } from "../facts.ts";
import { drawCircle, drawRectangle } from "../../../operation/build.ts";
import { nextId, type Scene } from "../../../operation/scene.ts";
import { REVOLVE } from "./revolve.ts";
import { makeSocketHead, receiverSteps } from "../../../operation/fasteners.ts";
import type { Command } from "../../../operation/commands.ts";
import { drawnRef, type Ref } from "../../../shared/ref.ts";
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
      must: { ok: (f) => stepNum(f, "scale", "value") > 1 || (!!f.stretched && f.stretched.every((k) => k > 0.999) && f.stretched.some((k) => k > 1.001)), say: "That made it smaller. Try again: drag an arrow away from the block." },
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
/** the boolean asked for, and no other (`interaction/cut.ts`: the mode of the step) */
const combined = (mode: string, say: string): Must => ({ ok: (f) => lastStep(f, "combine")?.params?.mode === mode, say });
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
      must: combined("add", "That was another boolean. Try again: click Add."),
      steps: path(() => true, BOOL_GROUP, "combine:add", "Add"),
    },
    {
      id: "subtract",
      name: "Subtract one body",
      ops: ["subtract"],
      build: two,
      done: ["added:combine"],
      must: { ok: (f) => { const s = lastStep(f, "combine"); return s?.params?.mode === "subtract" && !!s.made?.[0]?.includes(f.steps[0]!.id); }, say: "That was not it. Try again: cut the low block with the tall one." },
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
      must: combined("intersect", "That was another boolean. Try again: click Intersect."),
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
      must: combined("regions", "That was another boolean. Try again: click Parts."),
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
      must: { ok: (f) => { const m = lastStep(f, "move"); return !!m?.params && m.params.into !== undefined; }, say: "That only moved it. Try again with Screw in." },
      steps: [
        ...path((f) => f.pick.whole && f.pick.faces >= 1, [["place", "Move"]], "assembly:screw", "Screw in", (f) => !f.holesOpen),
        { id: "wall", title: "Pick the hole", say: "Hold Shift and click inside the hole.", how: "click", when: (f) => !f.holesOpen && f.pick.whole && f.pick.faces === 0 && !f.ring.open, target: [{ spot: [[-33.4, -3.4, TOP_Z - 2]] }] },
        { id: "screw", title: "Pick the screw", say: "Double-click the screw.", how: "dblclick", when: (f) => !f.holesOpen && !f.pick.whole && !f.ring.open, target: [{ spot: [[0, 0, -2]] }] },
        { id: "close", title: "Close the panel", say: "Click Close in the panel.", how: "click", when: (f) => !!f.holesOpen, target: [{ dom: ['[data-slot-window="holes"] > div:last-child button:first-child'] }] },
      ],
    },
  ],
};

export const SHAPE: readonly Course[] = [PUSH_PULL, HOLLOW, REVOLVE, LOFT_SWEEP, SCALE, BOOLEANS, FASTENERS];

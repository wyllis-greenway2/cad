// The mini lessons of the Constraints group (`dec_mini_lessons`, `in_3251`): every constraint and dimension there is, offered or chosen from the menu, typed, locked, removed and mended.
// What is needed is picked first (a click, then Shift-clicks), then the constraint is pressed.
import { block, inBar, onRing, XY, type Chapter, type Course, type Step } from "./kit.ts";
import type { ActionId, Facts } from "../facts.ts";
import type { Demo, Target, WorldAnim } from "../lessons.ts";
import { drawArc, drawChain, drawCircle, drawRectangle } from "../../../operation/build.ts";
import { nextId } from "../../../operation/scene.ts";
import type { Command } from "../../../operation/commands.ts";
import type { Relation } from "../../../operation/scene.ts";
import type { Ref } from "../../../shared/ref.ts";
import { run, scene, type Session } from "../../session.ts";

type P = readonly [number, number];
type Test = (f: Facts) => boolean;
const at = ([x, y]: P): [number, number, number] => [x, y, 0];
/** places on the floor, in mm: one is pointed at, more are a line pointed at in its middle */
const on = (...p: P[]): Target => ({ spot: p.map(at) });

// ---- practice models ----
/** what a chapter's model is made of: chains of straight lines, circles, arcs (start, a point on it, end) and the constraints it starts with (`lines`: every straight piece, in the order drawn) */
interface Model { chains?: readonly (readonly P[])[]; circles?: readonly (readonly [P, number])[]; arcs?: readonly (readonly [P, P, P])[]; held?: (lines: readonly Ref[]) => readonly (readonly [Relation["kind"], readonly Ref[], number?])[] }
const made = (m: Model) => (base: Session): Session => {
  let s = base;
  const lines: Ref[] = [];
  for (const c of m.chains ?? []) { const fig = drawChain(scene(s), XY, c.map(at)); s = run(s, fig.command); lines.push(...fig.lines); }
  for (const [c, r] of m.circles ?? []) s = run(s, drawCircle(scene(s), XY, at(c), r).command);
  for (const [a, mid, b] of m.arcs ?? []) { const fig = drawArc(scene(s), XY, at(a), at(mid), at(b), [0, 0, 1]); if (fig) s = run(s, fig.command); }
  for (const [kind, parts, value] of m.held?.(lines) ?? []) s = run(s, { type: "addRelation", relation: { id: nextId(scene(s), "r"), kind, parts: [...parts], ...(value === undefined ? {} : { value, locked: true }) } });
  return s;
};

// ---- the steps ----
/** nothing but these are picked: `n` parts, `c` of them lines or circles (the rest are points) */
const picked = (n: number, c?: number): Test => (f) => f.picked === n && (c === undefined || f.curvesPicked === c);
/** pick the first (`k` 0), or add one with Shift */
const pick = (k: number, title: string, say: string, spot: Target, when: Test = () => true): Step => ({ id: `pick${k}`, title, say, how: "click", when: (f) => !f.ring.open && f.picked === k && when(f), target: [spot] });
/** open the menu, its Constraints group, and press the item (only with the right things picked); with the menu open on the wrong things, start again */
const ring = (item: string, name: string, ready: Test): Step[] => [
  { id: `${item}.item`, title: `Pick ${name}`, say: `Click ${name} in the menu.`, how: "ring", when: (f) => ready(f) && onRing(f, "constraints"), target: [{ ringItem: item }] },
  { id: `${item}.group`, title: "Open Constraints", say: "Click Constraints in the menu.", how: "ring", when: (f) => ready(f) && onRing(f, "root"), target: [{ ringItem: "constraints" }] },
  { id: `${item}.ring`, title: "Open the circle menu", say: "Right-click an empty spot.", how: "rightclick", when: (f) => ready(f) && !f.ring.open },
];
/** too much or the wrong kind is picked: back to an empty page */
const clear = (wrong: Test): Step => ({ id: "clear", title: "Start again", say: "Click an empty spot.", how: "space", when: wrong });
const keys = (...k: string[]): { demo: Demo; world: WorldAnim } => ({ demo: { track: [[0, 120, 66], [1, 120, 66]], scene: { kind: "keys", keys: k } }, world: { kind: "keys", keys: k } });
// (with a number to click first, the picture is the click: the keys drawn over the number would hide it)
const type = (id: string, title: string, say: string, when: Test, target?: Target): Step => ({ id, title, say, how: target ? "click" : "type", stay: true, when, ...(target ? { target: [target] } : {}) });
const has = (f: Facts, entry: string): boolean => !!f.dims?.includes(entry);
const bubble = (kind: string, part = ""): Target => ({ dom: [`[data-guide-rel="${kind}"]${part}`] }); // i18n:ok
const offer = (id: string): Target => ({ dom: [`[data-guide-offer="${id}"]`] }); // i18n:ok
const NUMBER = " [data-guide-number]"; // i18n:ok
const LOCK = ' [data-guide-part="dimLock"]'; // i18n:ok
const CROSS = " [data-x]"; // i18n:ok

const chapter = (id: string, name: string, icon: string, build: (s: Session) => Session, done: ActionId, steps: readonly Step[], view: "top" | undefined = "top"): Chapter => ({ id, name, ops: [icon], build, done: [done], steps, ...(view ? { view } : {}) });

/** two parts picked, then the constraint */
const two = (id: string, name: string, icon: string, item: string, model: Model, done: ActionId, first: readonly [string, string, Target], second: readonly [string, string, Target], curves: number, itemName = name): Chapter =>
  chapter(id, name, icon, made(model), done, [
    clear((f) => f.picked > 2 || (f.picked === 2 && f.curvesPicked !== curves)),
    pick(0, ...first),
    pick(1, ...second),
    ...ring(item, itemName, picked(2, curves)),
  ]);

// ---- straight and aligned ----
const level = chapter("horizontal", "Horizontal", "horizontal", made({ chains: [[[-36, 14], [-12, 22]], [[-10, -4], [16, 10]], [[14, -24], [38, -12]]] }), "rel:horizontal", [
  clear((f) => f.picked > 3 || f.picked !== f.curvesPicked),
  pick(0, "Pick a line", "Click the top line.", on([-30, 16])),
  pick(1, "Add the next", "Hold Shift and click the middle line.", on([-3.5, -0.5])),
  pick(2, "Add the last", "Hold Shift and click the bottom line.", on([20, -21])),
  ...ring("c:horizontal", "Horizontal", picked(3, 3)),
]);
const levelPoints = two("levelpoints", "Level two points", "horizontal", "c:horizontal", { chains: [[[-36, -12], [-12, -2]], [[10, 12], [34, 2]]] }, "rel:sameHeight",
  ["Pick a point", "Click the right end of the left line.", on([-12, -2])],
  ["Add a point", "Hold Shift and click the left end of the right line.", on([10, 12])], 0, "Horizontal");
const upright = chapter("vertical", "Vertical, offered", "vertical", made({ chains: [[[-14, -22], [-12, 22]], [[10, -20], [26, 18]]] }), "rel:vertical", [
  { id: "offer", title: "Take the offer", say: "Click the lit bubble to make it upright.", how: "click", stay: true, when: (f) => !f.ring.open && picked(1, 1)(f), target: [offer("vertical")] },
  clear((f) => f.picked > 1),
  pick(0, "Pick a line", "Click the line that is nearly upright.", on([-13.5, -11])),
]);
const more = chapter("more", "More that fit", "vertical", made({ chains: [[[-16, -22], [14, 20]]] }), "rel:vertical", [
  { id: "offer", title: "Choose Vertical", say: "Click the upright bubble that came out.", how: "click", stay: true, when: (f) => !f.ring.open && picked(1, 1)(f) && !!f.offered?.includes("vertical"), target: [offer("vertical")] },
  { id: "all", title: "See what fits", say: "Click the three dots to see all that fit.", how: "click", stay: true, when: (f) => !f.ring.open && picked(1, 1)(f), target: [offer("offers:all")] },
  clear((f) => f.picked > 1),
  pick(0, "Pick the line", "Click the slanted line.", on([-8.5, -11.5])),
]);
const acrossPoints = two("uprightpoints", "Line up two points", "vertical", "c:vertical", { chains: [[[-30, 12], [-4, 20]], [[8, -18], [32, -8]]] }, "rel:sameAcross",
  ["Pick a point", "Click the right end of the top line.", on([-4, 20])],
  ["Add a point", "Hold Shift and click the left end of the bottom line.", on([8, -18])], 0, "Vertical");
const parallel = two("parallel", "Parallel", "parallel", "c:parallel", { chains: [[[-32, -16], [30, -16]], [[-30, 2], [28, 22]]] }, "rel:parallel",
  ["Pick the mover", "Click the slanted line. The first one picked turns.", on([-15.5, 7])],
  ["Pick the other", "Hold Shift and click the bottom line.", on([-14, -16])], 2);
const square = two("perpendicular", "Perpendicular", "perpendicular", "c:perpendicular", { chains: [[[-32, -16], [30, -16]], [[-14, -2], [8, 24]]] }, "rel:perpendicular",
  ["Pick the mover", "Click the slanted line. It will turn square.", on([-8.5, 4.5])],
  ["Pick the other", "Hold Shift and click the bottom line.", on([-20, -16])], 2);
const inLine = two("collinear", "Collinear", "collinear", "c:collinear", { chains: [[[-36, -12], [-8, -10]], [[8, 8], [36, 16]]] }, "rel:onLine",
  ["Pick the mover", "Click the upper line. It will join the other.", on([15, 10])],
  ["Pick the other", "Hold Shift and click the lower line.", on([-29, -11.5])], 2);

// ---- join and touch ----
const coincident = two("coincident", "Coincident", "coincident", "c:coincident", { chains: [[[-32, -12], [-6, 2]], [[8, 8], [34, -12]]] }, "rel:coincident",
  ["Pick an end", "Click the upper end of the left line.", on([-6, 2])],
  ["Add the other", "Hold Shift and click the upper end of the right line.", on([8, 8])], 0);
const onLine = two("online", "Point on a line", "coincident", "c:coincident", { chains: [[[-34, -14], [30, -14]], [[-6, 2], [14, 22]]] }, "rel:onLine",
  ["Pick a point", "Click the lower end of the short line.", on([-6, 2])],
  ["Add the line", "Hold Shift and click the long line.", on([-20, -14])], 1, "Coincident");
const onCircle = two("oncircle", "Point on a circle", "coincident", "c:coincident", { circles: [[[-16, -2], 14]], chains: [[[10, 8], [34, 20]]] }, "rel:onCircle",
  ["Pick a point", "Click the lower end of the line.", on([10, 8])],
  ["Add the circle", "Hold Shift and click the edge of the circle.", on([-25.9, -11.9])], 1, "Coincident");
const midpoint = two("midpoint", "Midpoint", "midpoint", "c:midpoint", { chains: [[[-32, -14], [30, -14]], [[10, 4], [26, 20]]] }, "rel:midpoint",
  ["Pick a point", "Click the lower end of the short line.", on([10, 4])],
  ["Add the line", "Hold Shift and click the long line.", on([-18, -14])], 1);
const tangent = two("tangent", "Tangent", "tangent", "c:tangent", { chains: [[[-32, 16], [32, 24]]], circles: [[[0, -6], 14]] }, "rel:tangent",
  ["Pick the circle", "Click the edge of the circle. It will move.", on([-9.9, -15.9])],
  ["Add the line", "Hold Shift and click the line.", on([16, 22])], 2);
const touching = two("tangentcircles", "Circles that touch", "tangent", "c:tangent", { circles: [[[-20, -2], 14], [[18, 6], 10]] }, "rel:tangent",
  ["Pick a circle", "Click the edge of the small circle.", on([25.1, -1.1])],
  ["Add the other", "Hold Shift and click the edge of the big circle.", on([-29.9, -11.9])], 2, "Tangent");
const concentric = two("concentric", "Concentric", "concentric", "c:concentric", { circles: [[[18, 6], 8], [[-18, -2], 16]] }, "rel:concentric",
  ["Pick the mover", "Click the edge of the small circle.", on([23.7, 0.3])],
  ["Add the other", "Hold Shift and click the edge of the big circle.", on([-29.3, -13.3])], 2);
const symmetric = chapter("symmetric", "Symmetric", "symmetric", made({ chains: [[[0, -24], [0, 24]], [[-30, -14], [-14, 10]], [[28, 14], [38, -10]]] }), "rel:symmetric", [
  clear((f) => f.picked > 3 || (f.picked === 3 && f.curvesPicked !== 1)),
  pick(0, "Pick a point", "Click the top end of the left line.", on([-14, 10])),
  pick(1, "Add its partner", "Hold Shift and click the top end of the right line.", on([28, 14])),
  pick(2, "Add the mirror", "Hold Shift and click the middle line.", on([0, -15])),
  ...ring("c:symmetric", "Symmetric", picked(3, 1)),
]);

// ---- the faces of bodies ----
/** two blocks side by side, not equally high. The page's kernel answers later and refuses a second solid meanwhile (`session.ts` `run`), so the second is run with `watchAll` */
const blocks = (base: Session): Session => {
  const one = block(base, 24, 24, 10, [-24, 0, 0]);
  const fig = drawRectangle(scene(one), XY, [10, -12, 0], [34, 12, 0], [1, 0, 0], [0, 1, 0]);
  const drawn = run(one, fig.command, { watchAll: true });
  return run(drawn, { type: "addStep", step: { id: nextId(scene(drawn), "s"), type: "extrude", parts: fig.lines, params: { depth: 18, mode: "new" } } }, { watchAll: true });
};
const faces = chapter("faces", "Faces of two bodies", "coincident", blocks, "rel:mate", [
  clear((f) => f.pick.whole || f.picked > 2),
  pick(0, "Pick a face", "Click the top of the low block.", { spot: [[-24, 0, 10]] }),
  pick(1, "Add a face", "Hold Shift and click the top of the tall block.", { spot: [[22, 0, 18]] }),
  ...ring("c:coincident", "Coincident", (f) => f.pick.faces === 2 && !f.pick.whole),
], undefined);

/** a thin post and a thick one, two bodies, their round sides to be put on one axis */
const posts = (base: Session): Session => {
  const put = (s: Session, x: number, r: number, depth: number): Session => {
    const fig = drawCircle(scene(s), XY, [x, 0, 0], r);
    const drawn = run(s, fig.command, { watchAll: true });
    return run(drawn, { type: "addStep", step: { id: nextId(scene(drawn), "s"), type: "extrude", parts: [fig.circle], params: { depth, mode: "new" } } }, { watchAll: true });
  };
  return put(put(base, -24, 8, 24), 22, 13, 10);
};
const { view: _axesTop, ...axes } = chapter("axes", "Round faces of two bodies", "concentric", posts, "rel:mate", [
  clear((f) => f.pick.whole || f.picked > 2),
  pick(0, "Pick a round face", "Click the side of the thin post.", { spot: [[-18.3, 5.7, 14]] }),
  pick(1, "Add the other", "Hold Shift and click the side of the thick post.", { spot: [[31.2, 9.2, 5]] }),
  ...ring("c:concentric", "Concentric", (f) => f.pick.faces === 2 && !f.pick.whole),
]); // (the sides are seen from the home view, not from above)

// ---- dimensions ----
const length = chapter("length", "Length", "distance", made({ chains: [[[-28, -8], [28, 6]]] }), "kept:dim:length=40L", [
  type("type", "Type the length", "Type 40, then press Enter.", picked(1, 1)),
  clear((f) => f.picked > 1),
  pick(0, "Pick the line", "Click the line.", on([-14, -4.5])),
]);
const diameter = chapter("diameter", "Diameter", "distance", made({ circles: [[[0, 0], 18]] }), "kept:dim:diameter=24L", [
  type("type", "Type the size", "Type 24, then press Enter.", (f) => f.picked === 1 && f.curvesPicked === 1),
  clear((f) => f.picked > 1),
  pick(0, "Pick the circle", "Click the edge of the circle.", on([-12.7, -12.7])),
]);
const radius = chapter("radius", "Radius of an arc", "distance", made({ arcs: [[[20, -12], [0, 8], [-20, -12]]] }), "kept:dim:radius=24L", [
  type("type", "Type the radius", "Type 24, then press Enter.", picked(1, 1)),
  clear((f) => f.picked > 1),
  pick(0, "Pick the arc", "Click the arc.", on([14.1, 2.1])),
]);
const between = chapter("between", "Between two points", "distance", made({ chains: [[[-36, -12], [-14, -12]], [[12, 10], [36, 10]]] }), "rel:vdistance", [
  { id: "up", title: "Measure up", say: "Click the arrow icon again to measure up.", how: "click", when: (f) => f.relations.includes("hdistance"), target: [bubble("hdistance", ' [data-guide-part="dimAxis"]')] }, // i18n:ok
  { id: "across", title: "Measure across", say: "Click the icon on the bubble to measure across.", how: "click", when: (f) => f.relations.includes("distance"), target: [bubble("distance", ' [data-guide-part="dimAxis"]')] }, // i18n:ok
  type("type", "Type the distance", "Type 40, then press Enter.", picked(2, 0)),
  clear((f) => f.picked > 2 || (f.picked === 2 && f.curvesPicked > 0)),
  pick(0, "Pick a point", "Click the right end of the left line.", on([-14, -12])),
  pick(1, "Add a point", "Hold Shift and click the left end of the right line.", on([12, 10])),
]);
const toLine = chapter("toline", "Point to a line", "distance", made({ chains: [[[-32, -14], [32, -14]], [[-4, 8], [20, 22]]] }), "kept:dim:distance=30L", [
  type("type", "Type the distance", "Type 30, then press Enter.", picked(2, 1)),
  clear((f) => f.picked > 2 || (f.picked === 2 && f.curvesPicked !== 1)),
  pick(0, "Pick a point", "Click the lower end of the short line.", on([-4, 8])),
  pick(1, "Add the line", "Hold Shift and click the long line.", on([-20, -14])),
]);
const angle = chapter("angle", "Angle", "angle", made({ chains: [[[30, -14], [-20, -14], [10, 20]]] }), "kept:dim:angle=60L", [
  type("type", "Type the angle", "Type 60, then press Enter.", picked(2, 2)),
  clear((f) => f.picked > 2 || (f.picked === 2 && f.curvesPicked !== 2)),
  pick(0, "Pick a line", "Click the bottom line.", on([16, -14])),
  pick(1, "Add the other", "Hold Shift and click the slanted line.", on([-8, -0.4])),
]);
const tool = chapter("tool", "The Dimension tool", "distance", made({ chains: [[[-34, -14], [-10, -14]], [[8, 10], [34, 18]]] }), "rel:distance", [
  { id: "second", title: "To the second", say: "Click the left end of the right line.", how: "click", when: (f) => inBar(f, "distance") && f.picked === 1, target: [on([8, 10])] },
  { id: "first", title: "Measure from", say: "Click the right end of the left line.", how: "click", when: (f) => inBar(f, "distance") && f.picked === 0, target: [on([-10, -14])] },
  ...ring("c:dimension", "Dimension", (f) => !inBar(f, "distance") && f.picked === 0),
  clear((f) => !inBar(f, "distance") && f.picked > 0),
]);
const lock = chapter("lock", "Lock and unlock", "distance", made({ chains: [[[-28, -6], [28, -6]]], held: ([a]) => [["length", [a!], 56]] }), "kept:dim:length=56L", [
  { id: "again", title: "Lock it again", say: "Click the open padlock to hold it again.", how: "click", when: (f) => has(f, "length=56"), target: [bubble("length", LOCK)] },
  { id: "open", title: "Let it go", say: "Click the padlock. The number only measures.", how: "click", when: (f) => has(f, "length=56L") && f.picked === 1, target: [bubble("length", LOCK)] },
  clear((f) => f.picked > 1),
  pick(0, "Pick the line", "Click the line.", on([-14, -6])),
]);
const retype = chapter("retype", "Sums and units", "distance", made({ chains: [[[-28, -6], [28, -6]]], held: ([a]) => [["length", [a!], 56]] }), "kept:dim:length=50.8L", [
  type("unit", "Type a unit", "Click the number, type 2in, then press Enter.", (f) => has(f, "length=40L"), bubble("length", NUMBER)),
  type("sum", "Type a sum", "Click the number, type 80/2, then press Enter.", (f) => has(f, "length=56L") && f.picked === 1, bubble("length", NUMBER)),
  clear((f) => f.picked > 1),
  pick(0, "Pick the line", "Click the line.", on([-14, -6])),
]);
/** a line 44 mm long whose length is held, and a parameter `width` of 40 */
const named = (base: Session): Session => {
  const s = made({ chains: [[[-22, -6], [22, -6]]], held: ([a]) => [["length", [a!], 44]] })(base);
  return run(s, { type: "setParameter", name: "width", expr: "40" } as Command);
};
const formula = chapter("formula", "Follow a parameter", "distance", named, "kept:dim:length=20L@width/2", [
  type("type", "Type a name", "Click the number, type width/2, then press Enter.", picked(1, 1), bubble("length", NUMBER)),
  clear((f) => f.picked > 1),
  pick(0, "Pick the line", "Click the line.", on([-11, -6])),
]);

// ---- equal sizes ----
const equal = two("equal", "Equal lengths", "equalLength", "c:equal", { chains: [[[-32, -14], [30, -14]], [[-18, 12], [10, 12]]] }, "rel:equalLength",
  ["Pick the mover", "Click the short line. It takes the other's size.", on([-11, 12])],
  ["Add the other", "Hold Shift and click the long line.", on([-16, -14])], 2, "Equal");
const equalCircles = two("equalcircles", "Equal circles", "equalLength", "c:equal", { circles: [[[18, 4], 8], [[-18, -2], 16]] }, "rel:equalRadius",
  ["Pick the mover", "Click the edge of the small circle.", on([23.7, -1.7])],
  ["Add the other", "Hold Shift and click the edge of the big circle.", on([-29.3, -13.3])], 2, "Equal");

// ---- fix, remove and mend ----
const fix = chapter("fix", "Fix points", "fixed", made({ chains: [[[-30, -10], [-6, 8]], [[8, -8], [32, 10]]] }), "rel:fixed", [
  clear((f) => f.picked > 2 || (f.picked === 2 && f.curvesPicked > 0)),
  pick(0, "Pick a point", "Click the upper end of the left line.", on([-6, 8])),
  pick(1, "Add another", "Hold Shift and click the upper end of the right line.", on([32, 10])),
  ...ring("c:fixed", "Fix", picked(2, 0)),
]);
const remove = chapter("remove", "Delete a constraint", "horizontal", made({ chains: [[[-28, -6], [28, -6]]], held: ([a]) => [["horizontal", [a!]]] }), "removed:rel:horizontal", [
  { id: "cross", title: "Delete it", say: "Click the cross on the bubble.", how: "click", stay: true, when: (f) => picked(1, 1)(f) && !!f.focus, target: [bubble("horizontal", CROSS)] },
  { id: "open", title: "Open the bubble", say: "Click the level bubble on the line.", how: "click", when: (f) => picked(1, 1)(f) && !f.focus, target: [bubble("horizontal")] },
  clear((f) => f.picked > 1),
  pick(0, "Pick the line", "Click the line to see what holds it.", on([-14, -6])),
]);
const clash = chapter("clash", "Mend a clash", "equalLength", made({ chains: [[[-32, -14], [-2, -14]], [[-20, 12], [20, 12]]], held: ([a, b]) => [["length", [a!], 30], ["length", [b!], 40]] }), "rel:equalLength", [
  { id: "override", title: "Delete the blocker", say: "Click Delete constraint to proceed.", how: "click", stay: true, when: (f) => !!f.refused, target: [{ dom: ['[data-guide-part="refusal"] [data-guide-choice="go"]'] }] }, // i18n:ok
  clear((f) => !f.refused && (f.picked > 2 || (f.picked === 2 && f.curvesPicked !== 2))),
  pick(0, "Pick a line", "Click the top line. Both lengths are locked.", on([-10, 12]), (f) => !f.refused),
  pick(1, "Add the other", "Hold Shift and click the bottom line.", on([-24, -14]), (f) => !f.refused),
  ...ring("c:equal", "Equal", (f) => !f.refused && picked(2, 2)(f)),
]);
/** a slanted line that was once held level and has been let go, as happens when the body made from a sketch is moved */
const letGo = (base: Session): Session => {
  const s = made({ chains: [[[-28, -10], [28, 8]]], held: ([a]) => [["horizontal", [a!]]] })(base);
  const tilted = Object.values(scene(s).parts).find((p) => p.kind === "corner" && p.origin === "drawn");
  const rel = scene(s).relations.find((r) => r.kind === "horizontal");
  if (!tilted || !rel || tilted.kind !== "corner") return s;
  const loose = run(s, { type: "lapseRelations", ids: [rel.id] } as Command);
  return run(loose, { type: "movePart", ref: tilted.ref, to: [tilted.at[0], tilted.at[1] - 12, tilted.at[2]] });
};
const restore = chapter("restore", "Restore a let-go one", "horizontal", letGo, "kept:restored", [
  { id: "red", title: "Put it back", say: "Click the red bubble to hold it again.", how: "click", stay: true, when: picked(1, 1), target: [bubble("horizontal")] },
  clear((f) => f.picked > 1),
  pick(0, "Pick the line", "Click the line. Its bubble is red.", on([0, -7.5])),
]);
const all = chapter("all", "See every constraint", "fixed", made({ chains: [[[-32, -14], [8, -14]], [[14, -10], [14, 22]]], circles: [[[-18, 8], 8]], held: ([a, b]) => [["horizontal", [a!]], ["length", [a!], 40], ["vertical", [b!]]] }), "removed:allcons", [
  { id: "hide", title: "Hide them", say: "Click Hide constraints in the View menu.", how: "ring", when: (f) => !!f.things?.includes("allcons") && onRing(f, "view"), target: [{ ringItem: "view:constraints" }] },
  { id: "hideview", title: "Open View", say: "Click View in the menu.", how: "ring", when: (f) => !!f.things?.includes("allcons") && onRing(f, "root"), target: [{ ringItem: "view" }] },
  { id: "hidering", title: "Now hide them", say: "All of them show. Right-click an empty spot.", how: "rightclick", when: (f) => !!f.things?.includes("allcons") && !f.ring.open },
  { id: "show", title: "Show them all", say: "Click All constraints in the menu.", how: "ring", when: (f) => !f.things?.includes("allcons") && onRing(f, "view"), target: [{ ringItem: "view:constraints" }] },
  { id: "showview", title: "Open View", say: "Click View in the menu.", how: "ring", when: (f) => !f.things?.includes("allcons") && onRing(f, "root"), target: [{ ringItem: "view" }] },
  { id: "showring", title: "Open the circle menu", say: "Right-click an empty spot.", how: "rightclick", when: (f) => !f.things?.includes("allcons") && !f.ring.open },
]);

// ---- bodies: collide and fix ----
const wholeLeft: Step = { id: "body", title: "Pick a block", say: "Double-click the left block.", how: "dblclick", when: (f) => !f.ring.open && f.bodiesPicked === 0, target: [{ spot: [[-24, 0, 10]] }] };
const wholeBoth: Step = { id: "body2", title: "Add the other", say: "Hold Shift and double-click the right block.", how: "dblclick", when: (f) => !f.ring.open && f.bodiesPicked === 1, target: [{ spot: [[22, 0, 18]] }] };
const hardOn = (f: Facts): boolean => !!f.things?.includes("hard");
const moved = (f: Facts): boolean => f.steps.some((s) => s.kind === "move");
const collide: Chapter = {
  id: "collide", name: "Collide", ops: ["hard"], build: blocks, view: "top", done: ["removed:hard"],
  steps: [
    // (moved against the other: the block is let be picked again where it stands now, and the colliding is stopped)
    ...ring("body:hard", "Stop colliding", (f) => hardOn(f) && moved(f) && f.bodiesPicked === 1),
    { id: "again", title: "Pick it again", say: "It stopped there. Double-click the moved block.", how: "dblclick", when: (f) => hardOn(f) && moved(f) && !f.ring.open && f.bodiesPicked === 0, target: [{ spot: [[-4, 0, 10]] }] },
    { id: "drag", title: "Push into the other", say: "Drag the arrow right, into the other block.", how: "pull", stay: true, when: (f) => hardOn(f) && !moved(f) && f.bodiesPicked === 1, target: [{ mover: "arrows" }] },
    { ...wholeLeft, id: "one", when: (f) => hardOn(f) && !moved(f) && !f.ring.open && f.bodiesPicked === 0 },
    clear((f) => hardOn(f) && !moved(f) && f.bodiesPicked === 2),
    ...ring("body:hard", "Collide", (f) => !hardOn(f) && f.bodiesPicked === 2),
    { ...wholeBoth, when: (f) => !hardOn(f) && !f.ring.open && f.bodiesPicked === 1 },
    { ...wholeLeft, when: (f) => !hardOn(f) && !f.ring.open && f.bodiesPicked === 0 },
  ],
};
const fixed = (f: Facts): boolean => !!f.things?.includes("fixed");
const fixBody: Chapter = {
  id: "fixbody", name: "Fix a body", ops: ["fixed"], build: blocks, view: "top", done: ["removed:fixed"],
  steps: [
    ...ring("c:fixed", "Free", (f) => fixed(f) && f.bodiesPicked === 1),
    ...ring("c:fixed", "Fix", (f) => !fixed(f) && f.bodiesPicked === 1),
    wholeLeft,
  ],
};

export const CONSTRAINTS: readonly Course[] = [
  { id: "straight", name: "Straight and aligned", group: "Constraints", chapters: [level, levelPoints, upright, more, acrossPoints, parallel, square, inLine] },
  { id: "join", name: "Join and touch", group: "Constraints", chapters: [coincident, onLine, onCircle, midpoint, tangent, touching, concentric, symmetric, faces, axes] },
  { id: "sizes", name: "Sizes and matching", group: "Constraints", chapters: [length, diameter, radius, between, toLine, angle, tool, lock, retype, formula, equal, equalCircles] },
  { id: "fixcollide", name: "Fix, mend and collide", group: "Constraints", chapters: [fix, remove, clash, restore, all, collide, fixBody] },
];

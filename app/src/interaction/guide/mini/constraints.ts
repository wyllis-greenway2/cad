// The mini lessons of the Constraints group (`dec_mini_lessons`). Each chapter takes the constraint from the ring first and then clicks what it ties, one part after another.
import { fromRing, inBar, block, XY, type Chapter, type Course, type Step } from "./kit.ts";
import type { ActionId } from "../facts.ts";
import { drawChain, drawCircle, drawRectangle } from "../../../operation/build.ts";
import { nextId } from "../../../operation/scene.ts";
import { run, scene, type Session } from "../../session.ts";

type P = readonly [number, number];
const at = ([x, y]: P): [number, number, number] => [x, y, 0];

/** straight lines and circles on the floor, one after another */
const sketch = (lines: readonly (readonly [P, P])[], circles: readonly (readonly [P, number])[] = []) => (base: Session): Session => {
  let s = base;
  for (const [a, b] of lines) s = run(s, drawChain(scene(s), XY, [at(a), at(b)]).command);
  for (const [c, r] of circles) s = run(s, drawCircle(scene(s), XY, at(c), r).command);
  return s;
};

/** two lines that share a corner (an angle needs one) */
const corner = (a: P, b: P, c: P) => (base: Session): Session => run(base, drawChain(scene(base), XY, [at(a), at(b), at(c)]).command);

/** one thing to click: what the tag says, and where it is (mm) */
interface Pick { title: string; say: string; spot: readonly P[] }
const pick = (title: string, say: string, ...spot: P[]): Pick => ({ title, say, spot });

/** a chapter: the ring item `item` (its icon `icon`), then the picks in order */
function take(id: string, name: string, item: string, icon: string, build: (s: Session) => Session, done: ActionId, picks: readonly Pick[], more: readonly Step[] = []): Chapter {
  const steps: Step[] = picks.map((p, k) => ({ id: `pick${k}`, title: p.title, say: p.say, how: "click", when: (f) => inBar(f, icon) && f.picked === k, target: [{ spot: p.spot.map(at) }] }));
  return { id, name, ops: [icon], build, view: "top", done: [done], steps: [...more, ...steps, ...fromRing(() => true, "constraints", "Constraints", item, name, [icon])] };
}

const level = take("horizontal", "Horizontal", "c:horizontal", "horizontal", sketch([[[-28, -8], [28, 8]]]), "rel:horizontal", [
  pick("Pick the line", "Click the slanted line.", [14, 4]),
]);
const upright = take("vertical", "Vertical", "c:vertical", "vertical", sketch([[[-8, -24], [8, 24]]]), "rel:vertical", [
  pick("Pick the line", "Click the slanted line.", [4, 12]),
]);
const parallel = take("parallel", "Parallel", "c:parallel", "parallel", sketch([[[-28, -14], [28, -14]], [[-28, 6], [28, 20]]]), "rel:parallel", [
  pick("Pick one line", "Click the bottom line.", [-14, -14]),
  pick("Pick the other", "Click the top line.", [-14, 9.5]),
]);
const square = take("perpendicular", "Perpendicular", "c:perpendicular", "perpendicular", sketch([[[-28, -16], [28, -16]], [[-10, -4], [6, 24]]]), "rel:perpendicular", [
  pick("Pick one line", "Click the bottom line.", [-18, -16]),
  pick("Pick the other", "Click the slanted line.", [-10, -4], [6, 24]),
]);
const inLine = take("collinear", "Collinear", "c:collinear", "collinear", sketch([[[-32, -6], [-6, -6]], [[6, 6], [32, 10]]]), "rel:onLine", [
  pick("Pick one line", "Click the left line.", [-32, -6], [-6, -6]),
  pick("Pick the other", "Click the right line.", [6, 6], [32, 10]),
]);

const coincident = take("coincident", "Coincident", "c:coincident", "coincident", sketch([[[-30, -12], [-5, 0]], [[6, 5], [30, -12]]]), "rel:coincident", [
  pick("Pick an end", "Click the upper end of the left line.", [-5, 0]),
  pick("Pick the other", "Click the upper end of the right line.", [6, 5]),
]);
const midpoint = take("midpoint", "Midpoint", "c:midpoint", "midpoint", sketch([[[-28, -12], [28, -12]], [[10, 6], [24, 22]]]), "rel:midpoint", [
  pick("Pick a point", "Click the lower end of the short line.", [10, 6]),
  pick("Pick the line", "Click the long line.", [-14, -12]),
]);
const tangent = take("tangent", "Tangent", "c:tangent", "tangent", sketch([[[-30, 16], [30, 22]]], [[[0, -6], 14]]), "rel:tangent", [
  pick("Pick the circle", "Click the edge of the circle.", [-9.9, -15.9]),
  pick("Pick the line", "Click the line.", [15, 20.5]),
]);
const concentric = take("concentric", "Concentric", "c:concentric", "concentric", sketch([], [[[-18, 0], 14], [[20, 6], 8]]), "rel:concentric", [
  pick("Pick a circle", "Click the edge of the big circle.", [-18, -14]),
  pick("Pick the other", "Click the edge of the small circle.", [20, -2]),
]);
const symmetric = take("symmetric", "Symmetric", "c:symmetric", "symmetric", sketch([[[6, -22], [6, 22]], [[-24, -14], [-10, 8]], [[26, 14], [36, -10]]]), "rel:symmetric", [
  pick("Pick a point", "Click the top end of the left line.", [-10, 8]),
  pick("Pick its partner", "Click the top end of the right line.", [26, 14]),
  pick("Pick the mirror", "Click the middle line.", [6, -11]),
]);

const dimension = take("dimension", "Dimension", "c:dimension", "distance", sketch([[[-28, -10], [28, -10]]]), "rel:length", [
  pick("Pick the line", "Click the line.", [-14, -10]),
], [{ id: "set", title: "Set its length", say: "Press Enter.", how: "type", when: (f) => inBar(f, "distance") && f.picked === 1 }]);
const angle = take("angle", "Angle", "c:angle", "angle", corner([28, -12], [-22, -12], [6, 22]), "rel:angle", [
  pick("Pick one line", "Click the bottom line.", [16, -12]),
  pick("Pick the other", "Click the slanted line.", [-8, 5]),
]);
const equal = take("equal", "Equal", "c:equal", "equalLength", sketch([[[-28, -10], [28, -10]], [[-14, 12], [14, 12]]]), "rel:equalLength", [
  pick("Pick one line", "Click the long line.", [-14, -10]),
  pick("Pick the other", "Click the short line.", [-7, 12]),
]);

const fix = take("fix", "Fix", "c:fixed", "fixed", sketch([[[-24, -8], [24, 10]]]), "rel:fixed", [
  pick("Pick a point", "Click the right end of the line.", [24, 10]),
]);
/** two blocks side by side. The page's kernel answers later and refuses a second solid meanwhile (`session.ts` `run`), so the second step is run with `watchAll` */
const pairOfBlocks = (base: Session): Session => {
  const one = block(base, 24, 24, 16, [-22, 0, 0]);
  const fig = drawRectangle(scene(one), XY, [10, -12, 0], [34, 12, 0], [1, 0, 0], [0, 1, 0]);
  const drawn = run(one, fig.command, { watchAll: true });
  return run(drawn, { type: "addStep", step: { id: nextId(scene(drawn), "s"), type: "extrude", parts: fig.lines, params: { depth: 16, mode: "new" } } }, { watchAll: true });
};
/** a click picks a face, a second one the whole body */
const collide: Chapter = {
  id: "collide",
  name: "Collide",
  ops: ["hard"],
  build: pairOfBlocks,
  view: "top",
  done: ["used:hard", "added:hard"], // (with the block picked first, Collide applies at once, with nothing in the bar)
  steps: [
    { id: "body", title: "Pick a block", say: "Double-click the left block.", how: "dblclick", when: (f) => inBar(f, "hard") && f.bodiesPicked === 0, target: [{ spot: [[-22, 0, 16]] }] },
    ...fromRing(() => true, "constraints", "Constraints", "body:hard", "Collide", ["hard"]),
  ],
};

export const CONSTRAINTS: readonly Course[] = [
  { id: "straight", name: "Straight and aligned", group: "Constraints", chapters: [level, upright, parallel, square, inLine] },
  { id: "join", name: "Join and touch", group: "Constraints", chapters: [coincident, midpoint, tangent, concentric, symmetric] },
  { id: "sizes", name: "Sizes and matching", group: "Constraints", chapters: [dimension, angle, equal] },
  { id: "fixcollide", name: "Fix and collide", group: "Constraints", chapters: [fix, collide] },
];

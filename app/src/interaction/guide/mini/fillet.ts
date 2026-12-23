// Fillet and chamfer: the pilot mini lesson (`dec_mini_lessons`). A block 60 x 40 x 20 mm; an edge of its top is picked and its arrow pulled, out for a round, in for a chamfer.
import { applyStep, block, free, inBar, type Chapter, type Course } from "./kit.ts";
import type { Demo } from "../lessons.ts";

const FRONT = [[-30, 20, 20], [30, 20, 20]] as const; // (the home view looks from +X +Y: this is the edge nearest the eye along the top)
// the cards' pictures: the click on the edge, the pull the way this part asks for, and the click on an empty spot with the edge as it then is
const PICK: Demo = { track: [[0, 150, 40], [0.1, 150, 40], [0.45, 120, 60], [1, 120, 60]], hold: [{ from: 0.4, to: 0.5, button: "left" }], scene: { kind: "rim", way: "pick" } };
const pull = (way: "in" | "out"): Demo => ({ track: [[0, 150, 40], [1, 120, 60]], hold: [{ from: 0.1, to: 0.9, button: "left" }], scene: { kind: "rim", way } });
const apply = (way: "in" | "out"): Demo => ({ track: [[0, 140, 60], [0.45, 40, 30], [1, 40, 30]], hold: [{ from: 0.5, to: 0.6, button: "left" }], scene: { kind: "rim", way, done: true } });
const way = (id: "fillet" | "chamfer", name: string, title: string, say: string, wrong: string): Chapter => {
  const dir = id === "chamfer" ? "in" : "out";
  return {
    id,
    name,
    ops: ["edge"],
    build: (s) => block(s, 60, 40, 20),
    done: [`added:${id}`],
    wrong: { action: id === "fillet" ? "added:chamfer" : "added:fillet", say: wrong },
    steps: [
      { ...applyStep(["edge"], (f) => f.pending && f.round === id), demo: apply(dir) },
      { id: "pull", title, say, how: "pull", stay: true, when: (f) => f.arrow && f.pick.edges >= 1, target: [{ tab: "handle" }, { arrow: true }], demo: pull(dir), world: { kind: "pull", ...(dir === "in" ? { way: "in" as const } : {}) } },
      { id: "edge", title: "Pick an edge", say: "Click the front edge of the top.", how: "click", when: (f) => free(f) && f.pick.edges === 0, target: [{ spot: FRONT }], demo: PICK },
      { id: "again", title: "Put this away first", say: "Press Esc, then click the front edge of the top.", how: "type", when: (f) => !inBar(f, "edge") && !free(f) },
    ],
  };
};

export const FILLET: Course = {
  id: "fillet",
  name: "Fillet and chamfer",
  group: "Shape",
  chapters: [
    way("fillet", "Round an edge", "Round the edge", "Drag the arrow away from the block.", "That made a chamfer. Try again: drag the arrow away from the block."),
    way("chamfer", "Chamfer an edge", "Chamfer the edge", "Drag the arrow in, past the edge.", "That made a round. Try again: drag the arrow in, past the edge."),
  ],
};

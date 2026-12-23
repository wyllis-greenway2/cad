// Fillet and chamfer: the pilot mini lesson (`dec_mini_lessons`). A block 60 x 40 x 20 mm; an edge of its top is picked and its arrow pulled, out for a round, in for a chamfer.
import { applyStep, block, free, inBar, type Chapter, type Course } from "./kit.ts";

// (the home view looks from +x +y: the front edges of the top are the ones at y = +20 and x = +30)
const FRONT = [[-30, 20, 20], [30, 20, 20]] as const;
const way = (id: string, name: string, title: string, say: string): Chapter => ({
  id,
  name,
  ops: ["edge"],
  build: (s) => block(s, 60, 40, 20),
  done: ["added:round"],
  steps: [
    applyStep(["edge"]),
    { id: "pull", title, say, how: "pull", stay: true, when: (f) => f.arrow && f.pick.edges >= 1, target: [{ tab: "handle" }, { arrow: true }] },
    { id: "edge", title: "Pick an edge", say: "Click the front edge of the top.", how: "click", when: (f) => free(f) && f.pick.edges === 0, target: [{ spot: FRONT }] },
    { id: "again", title: "Put this away first", say: "Press Esc, then click the front edge of the top.", how: "type", when: (f) => !inBar(f, "edge") && !free(f) },
  ],
});

export const FILLET: Course = {
  id: "fillet",
  name: "Fillet and chamfer",
  group: "Shape",
  chapters: [
    way("fillet", "Round an edge", "Round the edge", "Drag the arrow away from the block."),
    way("chamfer", "Chamfer an edge", "Chamfer the edge", "Drag the arrow in, past the edge."),
  ],
};

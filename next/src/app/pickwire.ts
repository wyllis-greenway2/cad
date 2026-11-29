// What is under the pointer: ONE ordered list of everything that can be picked (`interaction/candidates.ts`), whatever it is a part of, and what a click with no tool takes from it.
import type { createBodySelect } from "../controllers/bodyselect.ts";
import { chooseCandidate, orderCandidates, type Ranked } from "../interaction/candidates.ts";
import type { Hit as BodyHit } from "../interaction/pick.ts";
import type { createSelection } from "../controllers/selection.ts";
import type { createSketch, SketchItem } from "../sketching/control.ts";

export type Item = SketchItem | { from: "body"; hit: BodyHit };

export function createPicking(p: {
  bodies: ReturnType<typeof createBodySelect>;
  sk: ReturnType<typeof createSketch>;
  selection: ReturnType<typeof createSelection>;
  say(text: string): void;
}) {
  const { bodies, sk, selection, say } = p;
  const candidatesAt = (x: number, y: number): { list: Ranked<Item>[]; hits: BodyHit[] } => {
    const hits = bodies.candidates(x, y);
    return {
      hits,
      list: orderCandidates<Item>([
        ...hits.map((hit): Ranked<Item> => ({
          rank: hit.kind === "vertex" ? 0 : hit.kind === "edge" ? 1 : 2,
          px: hit.kind === "face" ? 0 : (hit.near ?? 0),
          depth: hit.depth,
          item: { from: "body", hit },
        })),
        ...sk.candidates(x, y),
      ]),
    };
  };
  let cycleAt: { x: number; y: number; i: number } | null = null; // (where the last click was and which of what was under it it took: a click again on the same place takes the next, `MD-3`)
  /** A click with no tool: what is picked is the first candidate, or the next after the one taken by the click before on the same place. A double or triple click is the bodies' (the first body candidate). Nothing under it: the pick is put away. Returns whether the click was used. */
  const selectAt = (x: number, y: number, shift: boolean, count: number): boolean => {
    const { list, hits } = candidatesAt(x, y);
    if (!list.length) {
      cycleAt = null;
      return selection.clear();
    }
    let i = cycleAt?.i ?? 0;
    if (count === 1) {
      i = chooseCandidate(
        list.length,
        cycleAt && Math.hypot(x - cycleAt.x, y - cycleAt.y) < 4 ? cycleAt.i : null,
        cycleAt !== null && Math.hypot(x - cycleAt.x, y - cycleAt.y) < 4,
      );
      cycleAt = { x, y, i };
      if (list.length > 1) say(`${i + 1} of ${list.length} here`);
    }
    let item = list[Math.min(i, list.length - 1)]!.item;
    if (count >= 2) item = list.find((r) => r.item.from === "body")?.item ?? item;
    return item.from === "body" ? bodies.apply(item.hit, hits, shift, count) : sk.pickItem(item, shift);
  };
  return { candidatesAt, selectAt };
}

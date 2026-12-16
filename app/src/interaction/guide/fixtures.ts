// The practice part of the guide (`dec_learn_guide`, `in_2623`): what each sequence of the course needs to stand on, how to tell from the facts whether the model is at that start (`exact`), and the model itself, made from fixed numbers, so a step can be set up whatever the person did or skipped. Pure: no page.
import type { Facts } from "./facts.ts";
import { drawCircle } from "../../operation/build.ts";
import { nextId } from "../../operation/scene.ts";
import { run, scene } from "../session.ts";
import type { Session } from "../session.ts";
import type { Ref } from "../../shared/ref.ts";

/** `empty`: nothing drawn; `circle`: one circle on the XY plane; `body`: that circle pulled into a solid; `pair`: the solid, and a smaller circle on the same centre in its sketch, held concentric */
export type Fixture = "empty" | "circle" | "body" | "pair";
export interface Need {
  fixture: Fixture;
  /** the sketch is opened again, as the Edit pencil does (the lessons from there on are taught inside it) */ reopen?: true;
  /** what the sequence stands on, in words (said when it is gone) */ what: string;
}
/** the sequences of the course that stand on a model, by id */
export const NEEDS: Record<string, Need> = {
  circle: { fixture: "empty", what: "an empty model" },
  solid: { fixture: "circle", what: "a circle you have drawn" },
  history: { fixture: "body", what: "the solid you made" },
  coaxial: { fixture: "body", reopen: true, what: "the solid you made, with its sketch opened" },
  dimension: { fixture: "pair", reopen: true, what: "the solid and a smaller circle on the same centre" },
  finish: { fixture: "pair", reopen: true, what: "the solid and a smaller circle on the same centre" },
  side: { fixture: "body", what: "the solid you made" },
  edge: { fixture: "body", what: "the solid you made" },
  sideSketch: { fixture: "body", what: "the solid you made" },
};

/**
 * the model stands exactly where the sequence begins. `strict`: also with nothing done to it beyond what the practice part has (a solid with a round or a move on it is not the solid the sequence begins with), as when the bar is dragged back to a step
 * and the model has to go with it (`in_2897`: dragged back to the chamfer step it left the chamfer on the solid)
 */
export function exact(fx: Fixture, f: Facts, strict = false): boolean {
  const base = fx === "empty" ? f.circles === 0 && f.bodies === 0 : fx === "circle" ? f.circles === 1 && f.bodies === 0 : fx === "body" ? f.bodies >= 1 && f.circles <= 1 : f.bodies >= 1 && f.circles === 2;
  return base && (!strict || f.steps.length <= (fx === "body" || fx === "pair" ? 1 : 0));
}

const XY = "w/XY" as Ref;
/** The practice part made on a new session: a 40 mm circle at the middle of the XY plane, a solid 20 mm high from it, a 20 mm circle on the same centre in its sketch. Fixed numbers: where and how big is known. */
export function practiceSession(base: Session, fx: Fixture): Session {
  if (fx === "empty") return base;
  let s = base;
  const big = drawCircle(scene(s), XY, [0, 0, 0], 20);
  s = run(s, big.command);
  if (fx === "pair") {
    const small = drawCircle(scene(s), XY, [0, 0, 0], 10);
    s = run(s, small.command);
    s = run(s, { type: "addRelation", relation: { id: nextId(scene(s), "r"), kind: "concentric", parts: [small.circle, big.circle] } });
  }
  if (fx === "body" || fx === "pair") s = run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "extrude", parts: [big.circle], params: { depth: 20 } } });
  return s;
}

/**
 * What a sequence stands on. One with no entry of its own (the lessons that come before the first drawing: the view, the ring) stands where the next one that has an entry begins (an empty model, for those before the circle), and one after the last
 * stands where the last did, so the bar dragged anywhere sets the model up (`in_2640`: dragged to the very beginning it left the model built).
 */
export function needOf(order: readonly string[], id: string): Need | undefined {
  if (NEEDS[id]) return NEEDS[id];
  const at = order.indexOf(id);
  if (at < 0) return undefined;
  for (let i = at + 1; i < order.length; i++) if (NEEDS[order[i]!]) return NEEDS[order[i]!];
  for (let i = at - 1; i >= 0; i--) if (NEEDS[order[i]!]) return NEEDS[order[i]!];
  return undefined;
}

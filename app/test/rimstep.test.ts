// The edge lesson when the body already has a round (`in_2907`): a square edge to pick when there is none yet, and the round itself to click when there is one and nothing is picked.
import test from "node:test";
import assert from "node:assert/strict";
import { lessonsFor } from "../src/interaction/guide/lessons.ts";
import type { Facts } from "../src/interaction/guide/facts.ts";

const body = (round: number, pick = { whole: false, faces: 0, edges: 0 }): Facts =>
  ({ ring: { open: false, level: "root" }, straight: false, sketching: false, tool: null, circles: 0, faceCircles: 0, facePlanes: 0, region: false, arrow: false, pick, circlesPicked: 0,
    steps: [{ kind: "extrude" }, ...Array.from({ length: round }, () => ({ kind: "round" }))], bodies: 1, history: false, pending: false, panel: null, editing: false, cut: false, shown: false, tabs: 0, eyes: 0, offers: 0, hiddenBodies: 0, bodyEyes: 0, bar: null, picked: 0, toolPoints: 0, linesChosen: false, asking: false, curvesPicked: 0, bodiesPicked: 0, relations: [], pass: { sketchSeen: false, sketchPutAway: false, bodyShownAgain: false }, cursor: 0, wallPull: false, faceSketching: false, redoable: false, pulled: false, offsets: 0, coaxial: false, pickedCircle: false, joined: false, diameters: 0, locked: 0, busy: false, dragging: false, typing: false, flatPull: false,
    rim: { fillet: false, chamfer: false }, sizes: 0, mover: "none", game: { on: false, held: false, looked: false, flew: false } }) as unknown as Facts;

test("[in_2907] the edge lesson asks for the square edge on a body with no round, and for the round itself on a body that has one", () => {
  for (const env of ["mouse", "trackpad", "touch", "pen"] as const) {
    const on = (f: Facts) => lessonsFor(env).filter((l) => l.seq === "edge" && l.when(f)).map((l) => l.id);
    assert.deepEqual(on(body(0)), ["rimPick"], env);
    assert.deepEqual(on(body(1)), ["roundPick"], env);
  }
});

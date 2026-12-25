// A projected curve whose source went away stays as it was. What comes to take its name later is the same curve only when it is exactly as that one was.
import test from "node:test";
import assert from "node:assert/strict";
import { withProjected } from "../src/operation/projection.ts";

const hole = (x: number) => ({ kind: "circle" as const, centre: [x, 0, 0] as [number, number, number], n: [0, 0, 1] as [number, number, number], radius: 2 });
const after = (x: number, gone: number[]) => withProjected({ parts: {}, relations: [], steps: [], projections: [{ id: "j", plane: "p", curves: [hole(0)], ...(gone.length ? { gone, lost: "x" } : {}) }] } as never, [{ id: "j", curves: [hole(x)], approx: 0 }]).projections![0]!;

test("a gone curve back where it was is quiet, one found elsewhere is marked", () => {
  assert.equal(after(0, [0]).unsure, undefined);
  assert.deepEqual(after(60, [0]).unsure, [0]);
  assert.equal(after(60, []).unsure, undefined); // (moved in one edit: the one there is)
});

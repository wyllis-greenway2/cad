// When an extrusion of a figure cuts and when it adds (`dec_extrude_cut_or_add_rule`, `in_2291`, `in_2292`): a figure that interacts with a body is a cut, whichever way the plane it stands on faces; the mode is read when the
// operation is applied: `runOp` takes the step made by the last drag back and makes it again with the total value (`doDragEnd`, `commitOp`), so the mode is the one of the value that is applied.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { kernel } from "../src/compiler/kernel/index.ts";
import { openSession, run, scene } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { drawCircle } from "../src/operation/build.ts";
import { startOp } from "../src/interaction/operations.ts";
import type { Op } from "../src/interaction/operations.ts";
import { runOp } from "../src/interaction/runop.ts";

await kernel.init();
// model_64: a hole whose end is a D-shaped face on the plane x = 30.93 (a plane copied from the wall, facing +x); behind the end, toward +x, is the notch's fillet, a thin skin of material
const open = (): Session => { const o = openSession(kernel, readFileSync(new URL("./fixtures/hole-end-d-in_2292.cad.json", import.meta.url), "utf8")); assert.ok(o.ok); return o.ok ? o.value : (undefined as never); };
const volume = (s: Session): number => s.outcome.kernel!.volume!;
const lastStep = (s: Session) => scene(s).steps[scene(s).steps.length - 1]!;
/** the region a drawn circle makes, as the page offers it */
const regionOf = (s: Session, circle: string): string => { const f = Object.values(scene(s).parts).find((p) => p.kind === "face" && (p.ref.includes(circle.slice(2)) || ((p as { loop?: string[] }).loop ?? []).includes(circle))); assert.ok(f, "the circle makes a region"); return f!.ref; };
/** the figure drawn on the plane of the wall, over the end of the hole, extruded by `depth` (a positive depth goes +x, into the fillet's skin and out into the air) */
const pull = (s: Session, depth: number): Session => {
  const c = drawCircle(scene(s), "d/p_011" as never, [30.93, 23.19, 11.8], 1.5);
  const s2 = run(s, c.command);
  const made = startOp(scene(s2), [regionOf(s2, c.circle) as never], "extrude") as { ok: true; op: Op };
  assert.ok(made.ok, made.ok ? "" : (made as unknown as { why: string }).why);
  return runOp(s2, { ...made.op, value: depth })!.session;
};

test("[dec_extrude_cut_or_add_rule] a figure on the plane of a body face, pulled out along the plane's normal into material that is there, is a cut (model_64)", () => {
  const before = open();
  const base = run(before, { type: "removeStep", id: "s_015" } as never);
  const done = pull(base, 4);
  assert.deepEqual(done.outcome.errors, {});
  assert.equal(lastStep(done).params.mode, "cut", "it took the fillet's skin away, so it cut; it did not grow a boss in the air");
  assert.ok(volume(done) < volume(base) - 1e-6, "the volume went down");
  assert.ok(done.outcome.kernel!.bbox!.max[0]! <= 35.44, "nothing stands out of the body on the +x side");
});

test("[dec_extrude_cut_or_add_rule] a figure that meets no material is not a cut: it stands apart as a piece", () => {
  const base = run(open(), { type: "removeStep", id: "s_015" } as never);
  const c = drawCircle(scene(base), "d/p_003" as never, [33.2, 23.19, 20], 1.5); // on the top plane, over the notch: nothing of the body is under it or above it
  const s2 = run(base, c.command);
  const made = startOp(scene(s2), [regionOf(s2, c.circle) as never], "extrude") as { ok: true; op: Op };
  const done = runOp(s2, { ...made.op, value: 3 })!.session;
  assert.notEqual(lastStep(done).params.mode, "cut");
  assert.ok(volume(done) > volume(base), "a piece of its own: the volume went up");
});

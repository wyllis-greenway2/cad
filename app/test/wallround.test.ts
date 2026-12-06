// A round wall pulled keeps the round at its end (`in_2055`, `in_2057`): a cap made by an extrude, a fillet of its top edge and an open hollow of 2 mm (model_35); the inner wall pulled in leaves no slot under
// the ceiling, and the rounded inner corner is made again at the wall's new place (or left square, and said, when the kernel cannot).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { kernel } from "../src/compiler/kernel/index.ts";
import { openSession, scene } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { run } from "../src/interaction/session.ts";
import type { Command } from "../src/operation/commands.ts";

await kernel.init();
const text = readFileSync(new URL("./fixtures/wall-round-in_2055.cad.json", import.meta.url), "utf8");
const fixture = JSON.parse(text) as { commands: Command[]; cursor: number };
const upTo = (n: number): Session => (openSession(kernel, JSON.stringify({ ...fixture, commands: fixture.commands.slice(0, n), cursor: n })) as unknown as { value: Session }).value;
const R = 20.6158, RB = 1.7, CEILING = 18; // (the hollow's inner wall, the round it leaves under the ceiling: 3.7 - 2, and the ceiling: 20 - 2)
const volume = (s: Session): number => s.outcome.kernel!.volume!;

/** The wall pulled in by `by`: the step of the file, with another distance. */
const pulled = (by: number): Session => {
  const cmd = fixture.commands[4]! as Extract<Command, { type: "addStep" }>;
  return run(upTo(4), { ...cmd, step: { ...cmd.step, params: { ...cmd.step.params, depth: by } } }) as Session;
};
/** What the cavity loses when its wall comes in from R to R2 across the whole height, the rounded corner made again: a ring 18 high, less the corner's own material that is a smaller ring now. */
const ring = (R2: number): number => Math.PI * (R * R - R2 * R2) * CEILING - 2 * Math.PI * RB * RB * (1 - Math.PI / 4) * (R - R2);

test("the file's pull: the wall comes in to the ceiling, with the round made again, and no slot is left under it", () => {
  const before = upTo(4);
  assert.deepEqual(before.outcome.errors, {}, "the cap is made");
  const after = upTo(5);
  assert.deepEqual(after.outcome.errors, {}, "so is the pull");
  const R2 = R - 4.06;
  assert.ok(Math.abs(volume(after) - (volume(before) + ring(R2))) < 10, `the volume gained is the ring with its round (${volume(after) - volume(before)} against ${ring(R2)}); the slot would leave 1.7 mm of it out`);
  assert.equal(after.outcome.notes?.["s_005"], undefined, "the round was made again: nothing is said");
});

test("pulled less (the round only partly eaten) and more: the same, and a wall pulled in too far for its round is left square and said, never a slot", () => {
  const before = upTo(4);
  for (const by of [1, 2.5, 8]) {
    const s = pulled(by);
    assert.deepEqual(s.outcome.errors, {}, `${by}: made`);
    const gain = volume(s) - volume(before);
    assert.ok(Math.abs(gain - ring(R - by)) < 10, `${by}: ${gain} against ${ring(R - by)}`);
  }
  const deep = pulled(19.5); // (the wall at 1.1 mm from the axis: a round of 1.7 does not fit on it)
  assert.deepEqual(deep.outcome.errors, {}, "made");
  const gain = volume(deep) - volume(before);
  const corner = 2 * Math.PI * (R - 0.2234 * RB) * RB * RB * (1 - Math.PI / 4); // (the old round's material, which the square corner has not)
  const square = Math.PI * (R * R - (R - 19.5) ** 2) * CEILING - corner;
  assert.ok(Math.abs(gain - square) < 10, `left square: ${gain} against ${square}`);
  assert.match(deep.outcome.notes?.["s_005"] ?? "", /square/, "the square corner is said");
});

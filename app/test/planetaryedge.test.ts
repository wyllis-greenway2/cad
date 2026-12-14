// A planetary set with a small planet and an edge chamfer larger than its ring's shortened tips (`dec_planetary_gears`, found in review of `in_2745`): the ring of such a set was refused ("the tip circle would be outside the pitch circle"),
// so the set could not be made, edited, moved or rotated. With the kernel, in a file of its own (the bodies of `planetary.test.ts` leave the kernel no memory for these); the outlines themselves are checked there.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { worldRef } from "../src/shared/ref.ts";
import { createSession, run, scene } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import type { PlanetarySpec } from "../src/operation/planetary.ts";
import { startOp, opCommand } from "../src/interaction/operations.ts";
import type { Op } from "../src/interaction/operations.ts";
import { gearRefs } from "../src/operation/gearscene.ts";
import { loopFaceRef } from "../src/operation/loops.ts";

await kernel.init();
// 16 / 12 teeth at module 2: the ring's tips are 1.2 mm high (0.6 of a module), the edge chamfer 1.3 mm
const SET: PlanetarySpec = { sun: 16, planet: 12, planets: 3, spacing: 1, module: 2, width: 6 };
const make = (spec: PlanetarySpec) => run(createSession(kernel), { type: "planetary", id: "q_001", plane: worldRef("XY"), at: [0, 0, 0], spec });
const bodies = (s: Session) => Object.values(scene(s).parts).filter((p) => p.kind === "body") as unknown as { volume: number }[];
const volume = (s: Session) => bodies(s).reduce((a, b) => a + b.volume, 0);
function opOn(s: Session, id: string, kind: "move" | "rotate", axis: 0 | 1 | 2, value: number) {
  const o = startOp(scene(s), [loopFaceRef(gearRefs(scene(s).gears!.find((g) => g.id === id)!).lines) as never], kind);
  assert.ok(o.ok, o.ok ? "" : o.why);
  return opCommand(scene(s), { ...(o as { op: Op }).op, axis, value })!;
}
const fine = (s: Session, what: string) => { assert.equal(s.message, null, what); assert.deepEqual(s.outcome.errors, {}, what); assert.equal(bodies(s).length, 5, `${what}: a sun, three planets and the ring`); };

test("a set whose edge chamfer is larger than its ring's shortened tips is made, with a body for every gear and less material than the set without the chamfer; and it is edited, moved and rotated", () => {
  const [plain, s] = [make(SET), make({ ...SET, edge: 1.3 })];
  fine(plain, "no chamfer");
  fine(s, "made");
  assert.ok(scene(s).gears!.find((g) => g.id === "q_001r")!.spec.tipHeight! * 2 < 1.3, "the chamfer is larger than the ring's tips");
  assert.ok(volume(s) < volume(plain) - 100 && volume(s) > volume(plain) * 0.8, `${volume(s)} mm3 against ${volume(plain)} without the chamfer`);
  const edited = run(s, { type: "setPlanetary", id: "q_001", spec: { ...SET, edge: 1.3, backlash: 0.05 } });
  fine(edited, "edited");
  const moved = run(s, opOn(s, "q_001p2", "move", 0, 30));
  fine(moved, "moved");
  assert.deepEqual(scene(moved).planetaries![0]!.at.map((x) => Math.round(x * 1e6) / 1e6), [30, 0, 0]);
  assert.ok(Math.abs(volume(moved) - volume(s)) < 1e-3, "the same bodies, moved");
  const turned = run(s, opOn(s, "q_001s", "rotate", 2, 90));
  fine(turned, "rotated");
  assert.ok(Math.abs(volume(turned) - volume(s)) < 1e-3, "the same bodies, turned");
});

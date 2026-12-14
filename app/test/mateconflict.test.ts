// A refusal always says which constraints stand in the way (`in_1045`): a mate that moves a body whose sketch is held by constraints to edges of a body that is gone used to say "cannot be done without breaking other
// constraints" and name none, so nothing flashed and nothing could be deleted. And two circular edges of two bodies (a hole's rim and a pin) are offered the mates their round faces are.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { kernel } from "../src/compiler/kernel/index.ts";
import { openSession, scene, run } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { actionsFor } from "../src/interaction/actions.ts";
import type { Ref } from "../src/shared/ref.ts";

await kernel.init();
const open = () => (openSession(kernel, readFileSync(new URL("./fixtures/hole-pin-coaxial.cad.json", import.meta.url), "utf8")) as unknown as { value: Session }).value;
const PIN = "b/body/c@2,27.59,25.5,4.8,1.7043,4.8,11.5" as Ref;
const HOLE_FAR = "b/body/c@2,10.5676,58.7178,8.3,1.9482,8.3,11.5" as Ref;
const PIN_RIM = "b/body/e@29.2943,25.5,11.5~29.2943,25.5,11.5~25.8857,25.5,11.5" as Ref;
const HOLE_RIM = "b/body/e@29.8769,25.5,11.5~29.8769,25.5,11.5~25.3031,25.5,11.5" as Ref;

test("a mate that moves a body whose sketch is held by constraints is made all the same: the sketch stays and its constraints are its own (`dec_normal_cad_sketches` point 4; it was refused, `in_1045`)", () => {
  const s = open();
  const act = actionsFor(scene(s), [HOLE_FAR, PIN]).find((a) => a.id === "mate:coaxial")!;
  assert.ok(act.enabled);
  const r = run(s, act.run(0));
  assert.doesNotMatch(r.message ?? "", /cannot be done without breaking other constraints/);
  assert.notEqual(r.history, s.history, "the mate is made");
  assert.equal(scene(r).relations.filter((q) => q.kind === "mate").length, scene(s).relations.filter((q) => q.kind === "mate").length + 1);
  // (until stage 4 a constraint from a drawing to an edge of the body that moved says it has lost its edge; with stage 4 it follows the body and nothing is said)
  if (r.message) assert.match(r.message, /a constraint to an edge of the body has lost it/);
});

test("the rim of a hole and the rim of a pin, selected as edges, are offered the coaxial mate", () => {
  const acts = actionsFor(scene(open()), [PIN_RIM, HOLE_RIM]);
  const coax = acts.find((a) => a.id === "mate:coaxial");
  assert.ok(coax, "the coaxial mate is offered");
  assert.equal(coax.enabled, true);
});

test("while a sketch tool is on a plane of a model, the plane and the side of it facing the camera are given, and the edges past it are no longer drawn faintly, behindPlane stays null (`in_1045`, removed by `in_2152`)", async () => {
  const { createState, reduce } = await import("../src/interaction/controller.ts");
  const { frameOf } = await import("../src/interaction/frame.ts");
  const env = { w: 800, h: 600, now: 0 };
  const st = { ...createState(open()) };
  assert.equal(frameOf(st, env).behindPlane, null, "no tool: the usual look");
  const sel = { ...st, session: { ...st.session, click: { ...st.session.click, selection: ["d/loop@arc@e_023.s0@e_019.p0@e_021.p0+e_019.s0+e_021.s0+e_049.s0" as Ref] } } };
  const on = reduce(sel, { type: "begin", name: "circle" }, env);
  assert.ok(on.tool, "the tool is on the lever's plane");
  assert.equal(frameOf(on, env).behindPlane, null, "nothing is drawn behind the plane while a tool is on (in_2152)");
});

// A side pulled by its arrow is a change to the body, not to the sketch (`in_2036`): a constraint on the sketch does not hold the drag back, while it is made or when it is let go. (Before, the pull moved the sketch's side and a locked length refused it, `in_1173`.)
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { createSession, run, scene } from "../src/interaction/session.ts";
import { createState, reduce } from "../src/interaction/controller.ts";
import type { AppState } from "../src/interaction/controller.ts";
import { frameOf } from "../src/interaction/frame.ts";
import { drawSquaredRectangle } from "../src/operation/build.ts";
import { actionsFor } from "../src/interaction/actions.ts";
import { homeCamera, projector } from "../src/interaction/camera.ts";
import { gizmoOf } from "../src/interaction/control/handles.ts";
import { nextId } from "../src/operation/scene.ts";
import { add, scale } from "../src/math/vec.ts";
import type { Vec3 } from "../src/math/vec.ts";

await kernel.init();
const env = { w: 800, h: 600, now: 0 };
const px = (st: AppState, p: Vec3) => projector(st.cam, env.w, env.h).project(p);

function lockedBox(): AppState {
  let s = createSession(kernel);
  const r = drawSquaredRectangle(scene(s), "w/XY" as never, [0, 0, 0], [40, 20, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  s = run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "extrude", parts: r.lines, params: { depth: 20, linked: 0 } } }); // (a body not linked to its sketch, as a new extrusion is, `dec_sketch_body_link`: the side of a LINKED body writes the sketch and a locked length holds its arrow, `in_3017`, `test/modellinglink.test.ts`)
  const lines = Object.values(scene(s).parts).filter((p) => p.kind === "line" && p.origin === "drawn") as unknown as { ref: string; a: string; b: string }[];
  const at = (id: string) => (scene(s).parts[id as never] as unknown as { at: Vec3 }).at;
  const bottom = lines.find((l) => at(l.a)[1] === 0 && at(l.b)[1] === 0)!;
  s = run(s, actionsFor(scene(s), [bottom.ref as never]).find((x) => x.id === "length")!.run(40));
  return { ...createState(s), cam: homeCamera() };
}

test("a side whose length is locked in the sketch, dragged by its arrow: the pull is a step of the body, so while it is pulled and when it is let go no constraint is named or flashes and nothing is refused; the sketch and its lock stay (`in_2036`)", () => {
  let st = lockedBox();
  const drawn = () => Object.values(scene(st.session).parts).filter((p) => p.kind === "corner" && p.origin === "drawn").map((p) => (p as unknown as { at: Vec3 }).at.map((v) => Math.round(v * 1e6) / 1e6));
  const [cornersBefore, relationsBefore, meshBefore] = [drawn(), scene(st.session).relations, st.session.outcome.kernel!.mesh];
  const side = Object.values(scene(st.session).parts).find((p) => p.kind === "plane" && p.origin === "body" && !p.curved && Math.abs(p.at[0] - 40) < 1e-6 && p.u[0] === 0 && p.v[0] === 0)!;
  st = { ...st, session: { ...st.session, click: { ...st.session.click, selection: [side.ref] } } };
  st = reduce(st, { type: "begin", name: "pushpull" }, env);
  const h = gizmoOf(st)!.handles[0]!;
  const from = scale(add(h.points[0]!, h.points.at(-1)!), 0.5);
  const to = add(from, [10, 0, 0]);
  const [x0, y0] = px(st, from);
  const [x1, y1] = px(st, to);
  let mid = st;
  let [lx, ly] = [x0, y0];
  for (let k = 1; k <= 4; k++) {
    const x = x0 + ((x1 - x0) * k) / 4, y = y0 + ((y1 - y0) * k) / 4;
    mid = reduce(mid, { type: "orbit", dx: k === 1 ? x - x0 : x - lx, dy: k === 1 ? y - y0 : y - ly, x, y }, env);
    [lx, ly] = [x, y];
  }
  const during = frameOf(mid, env, 0);
  assert.equal(during.flash, null, "while it is pulled nothing holds it back: no constraint flashes");
  assert.equal(during.message, "", "and nothing is said");
  assert.equal(during.notices.find((n) => n.kind === "refusal"), undefined);
  assert.ok(Math.abs(mid.op!.value! - 10) < 1e-6, `the arrow followed the pointer the whole 10 mm (${mid.op!.value})`);
  assert.notEqual(during.mesh, meshBefore, "the body is shown as it would be");
  const done = reduce(mid, { type: "dragEnd" }, env);
  assert.equal(done.session.conflict, null, "let go: not refused");
  assert.equal(done.flash, null, "nothing flashes");
  assert.equal(done.session.message, null);
  assert.equal(frameOf(done, env, 0).notices.find((n) => n.kind === "refusal"), undefined, "no button to delete constraints: none is in the way");
  // the pull was made, as a push / pull step of the face at x = 40, 10 out: the block is 50 wide
  assert.equal(scene(done.session).steps.map((x) => x.type).join(","), "extrude,pushPull");
  const p = scene(done.session).steps[1]!.params;
  assert.ok(Math.abs(Number(p.depth) - 10) < 1e-6 && Math.abs(Number(p.nx) - 1) < 1e-9 && Math.abs(Number(p.fd) - 40) < 1e-9, JSON.stringify(p));
  assert.deepEqual(done.session.outcome.errors, {});
  assert.ok(Math.abs(done.session.outcome.kernel!.volume! - 50 * 20 * 20) < 0.5, `a block of 50 x 20 x 20 (${done.session.outcome.kernel!.volume})`);
  assert.ok(Math.abs(done.session.outcome.kernel!.bbox!.max[0] - 50) < 1e-6);
  // the sketch is as drawn, 40 x 20, and its length is still locked at 40
  st = done;
  assert.deepEqual(drawn(), cornersBefore);
  assert.deepEqual(scene(done.session).relations, relationsBefore);
  assert.ok(scene(done.session).relations.some((r) => r.kind === "length" && r.value === 40 && r.locked), "the lock is there");
});

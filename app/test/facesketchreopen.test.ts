// A sketch drawn on a pulled face, the pull's depth then changed in its own step, the project made again (`in_3459`): the plane went to the face as soon as it was made, the commands that draw on it put the corners
// where the face was when they were drawn, and there they stayed, since the plane was already on the face and was not moved again. The body was right.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { worldRef, type Ref } from "../src/shared/ref.ts";
import { createSession, openSession, run, saveText, scene, type Session } from "../src/interaction/session.ts";
import { drawCircle, drawRectangle } from "../src/operation/build.ts";
import { planeForDrawing } from "../src/interaction/tools.ts";
import type { Part } from "../src/operation/part.ts";

await kernel.init();

/** A 20 x 20 x 10 block, its top pulled out 5, a 4 x 4 rectangle drawn on the pulled face; `made`: the depth of a step made from the rectangle (0: none). */
function drawn(made: number) {
  let s = createSession(kernel);
  const a = drawRectangle(scene(s), worldRef("XY"), [0, 0, 0], [20, 20, 0], [1, 0, 0], [0, 1, 0]); s = run(s, a.command);
  s = run(s, { type: "addStep", step: { id: "s_100", type: "extrude", parts: a.lines, params: { depth: 10 } } } as never);
  s = run(s, { type: "addStep", step: { id: "s_101", type: "pushPull", parts: [], params: { depth: 5, nx: 0, ny: 0, nz: 1, fd: 10, px: 10, py: 10, pz: 10, fname: "x_s_100:end", extend: 1, early: 1 } } } as never);
  const top = Object.values(scene(s).parts).find((p) => p.kind === "plane" && p.origin === "body" && Math.abs(p.at[2] - 15) < 1e-6 && p.ref.includes("0,0,1"))!;
  const pd = planeForDrawing(scene(s), top.ref); s = run(s, pd.command!);
  const r = drawRectangle(scene(s), pd.plane as never, [2, 2, 15], [6, 6, 15], [1, 0, 0], [0, 1, 0]); s = run(s, r.command);
  if (made) s = run(s, { type: "addStep", step: { id: "s_102", type: "extrude", parts: r.lines, params: { depth: made, mode: made > 0 ? "add" : "cut" } } } as never);
  return { s, plane: pd.plane as Ref, lines: r.lines as Ref[] };
}
/** The project with the pull's depth written into the pull's own step, as its pencil leaves it. */
function deeper(s: Session, depth: number): string {
  const j = JSON.parse(saveText(s)) as { commands: { type: string; step?: { id: string; params: { depth: number } } }[] };
  for (const c of j.commands) if (c.type === "addStep" && c.step!.id === "s_101") c.step!.params.depth = depth;
  return JSON.stringify(j);
}
function heights(s: Session, plane: Ref, lines: Ref[]): number[] {
  const parts = scene(s).parts;
  const corners = lines.flatMap((l) => { const p = parts[l] as Extract<Part, { kind: "line" }>; return [p.a, p.b]; });
  return [(parts[plane] as Extract<Part, { kind: "plane" }>).at[2], ...corners.map((c) => (parts[c] as Extract<Part, { kind: "corner" }>).at[2])];
}

for (const [name, made] of [["no step yet", 0], ["a boss made from it", 2], ["a pocket made from it", -2]] as const) {
  test(`a sketch on a pulled face stays on it when the project is made again after the pull's depth changed: ${name} (\`in_3459\`)`, () => {
    const { s, plane, lines } = drawn(made);
    for (const depth of [8, 3]) {
      let text = deeper(s, depth);
      for (let again = 0; again < 2; again++) {
        const o = openSession(kernel, text);
        assert.ok(o.ok);
        if (!o.ok) return;
        for (const z of heights(o.value, plane, lines)) assert.ok(Math.abs(z - (10 + depth)) < 1e-6, `${z} where the face is at ${10 + depth}`);
        text = saveText(o.value);
      }
    }
  });
}

test("a circle on a pulled side face stays on it when the project is made again after the pull's depth changed (`in_3459`)", () => {
  let s = createSession(kernel);
  const a = drawRectangle(scene(s), worldRef("XY"), [0, 0, 0], [20, 20, 0], [1, 0, 0], [0, 1, 0]); s = run(s, a.command);
  s = run(s, { type: "addStep", step: { id: "s_100", type: "extrude", parts: a.lines, params: { depth: 10 } } } as never);
  s = run(s, { type: "addStep", step: { id: "s_101", type: "pushPull", parts: [], params: { depth: 5, nx: 1, ny: 0, nz: 0, fd: 20, px: 20, py: 10, pz: 5, fname: `x_s_100:side:${a.lines[1]}`, extend: 1, early: 1 } } } as never);
  const side = Object.values(scene(s).parts).find((p) => p.kind === "plane" && p.origin === "body" && Math.abs(p.at[0] - 25) < 1e-6 && p.ref.includes("1,0,0"))!;
  const pd = planeForDrawing(scene(s), side.ref); s = run(s, pd.command!);
  const c = drawCircle(scene(s), pd.plane as never, [25, 8, 5], 2); s = run(s, c.command);
  for (const depth of [8, -3]) {
    let text = deeper(s, depth);
    for (let again = 0; again < 2; again++) {
      const o = openSession(kernel, text);
      assert.ok(o.ok);
      if (!o.ok) return;
      const parts = scene(o.value).parts;
      for (const r of [pd.plane as Ref, c.centre]) {
        const x = (parts[r] as Extract<Part, { kind: "corner" }>).at[0];
        assert.ok(Math.abs(x - (20 + depth)) < 1e-6, `${x} where the face is at ${20 + depth}`);
      }
      text = saveText(o.value);
    }
  }
});

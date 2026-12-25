// A hole touching a line is made with a wall of no thickness, and said when the step is made and at export (`in_3484`).
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { openSession, scene } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { startOp } from "../src/interaction/operations.ts";
import { runOp } from "../src/interaction/runop.ts";
import { exportFile } from "../src/interaction/exportfile.ts";
import { ZERO_WALL } from "../src/compiler/touching.ts";

await kernel.init();

const part = (o: Record<string, unknown>) => ({ type: "addPart", part: { origin: "drawn", movable: true, plane: "w/XY", sketch: "k_001", ...o } });
const corner = (ref: string, at: number[]) => part({ ref, kind: "corner", at: [...at, 0] });
const pts = [[0, 0], [40, 0], [40, 20], [0, 20]];
const rect = { type: "batch", commands: [...pts.map((p, i) => corner(`d/r.p${i}`, p)), ...pts.map((_, i) => part({ ref: `d/r.s${i}`, kind: "line", a: `d/r.p${i}`, b: `d/r.p${(i + 1) % 4}` }))] };
const circle = (at: number[]) => ({ type: "batch", commands: [corner("d/e_007.c", at), part({ ref: "d/e_007.k", kind: "circle", center: "d/e_007.c", radius: 5 })] });
const open = (commands: unknown[]): Session => { const o = openSession(kernel, JSON.stringify({ format: "cad-project", version: 1, base: { version: 1, counter: 0, parts: [], relations: [], steps: [] }, commands, cursor: commands.length })); assert.ok(o.ok, "opens"); return o.value; };
/** the frame round the circle, extruded */
const frame = (at: number[]) => {
  const s = open([rect, circle(at)]);
  const face = Object.values(scene(s).parts).find((p) => p.kind === "face" && p.ref.startsWith("d/loop") && p.holes?.length)!;
  const st = startOp(scene(s), [face.ref], "extrude");
  assert.ok(st.ok);
  const out = runOp(s, { ...st.op, value: 6 });
  assert.ok(out);
  return out;
};

test("a hole touching a side: said when the step is made, on the step, and when a mesh file is exported", async () => {
  for (const at of [[5, 8], [13, 15], [35, 8]]) {
    const { session } = frame(at);
    assert.ok(Object.values(session.outcome.notes ?? {}).includes(ZERO_WALL), `said for ${at}`);
    assert.equal(session.message, ZERO_WALL);
    for (const format of ["stl", "3mf", "obj"] as const) {
      const r = await exportFile(session, kernel, format);
      assert.ok(r.ok, r.ok ? "" : r.error);
      if (r.ok) assert.match(r.message, /a wall has no thickness where a hole touches a line/);
    }
  }
});

test("a hole clear of the sides: nothing is said", async () => {
  const { session } = frame([15, 10]);
  assert.deepEqual(session.outcome.notes ?? {}, {});
  const r = await exportFile(session, kernel, "stl");
  assert.ok(r.ok && !/thickness|open edge/.test(r.message));
});

// A round on a piece of a cut line keeps how many pieces the line was in (`eranked`), and the graph gives it to the kernel (`passedOn`).
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { bodyParts } from "../src/compiler/body.ts";

await kernel.init();

test("a ranked edge of the body says how many pieces its line is in", () => {
  const sketch = (id: string, w: number, d: number, at: number[], origin = 0) => ({ id, type: "sketch", shape: "rect", w, d, at, plane: "XY", origin });
  const notch = (id: string, x: number, prev: string) => [sketch("k" + id, 2, 4, [x, 0], 7), { id, type: "extrude", profile: "k" + id, distance: 5, mode: "cut", target: prev }];
  const r = kernel.evaluate({ params: {}, names: true, ops: [sketch("s", 30, 10, [15, 5]), { id: "x", type: "extrude", profile: "s", distance: 10 }, ...notch("n1", 9, "x"), ...notch("n2", 19, "n1")] } as never);
  const lines = bodyParts(r as never).flatMap((p) => (p.kind === "line" && p.stable?.includes("#") ? [[p.stable, p.ranked]] : []));
  assert.ok(lines.length >= 3);
  for (const [name, ranked] of lines) assert.equal(ranked, lines.filter(([n]) => String(n).replace(/#\d+$/, "") === String(name).replace(/#\d+$/, "")).length, String(name));
});

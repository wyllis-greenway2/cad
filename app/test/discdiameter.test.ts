// A plain disc made smaller in diameter: the ring cut off it runs past the disc's ends (`cylRadiusOn`), and what is left is the same disc, its wall's axis point where it was.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import type { KernelGraph } from "../src/compiler/kernel/adapter.ts";

await kernel.init();

test("a disc made smaller has its new size, three faces, and its wall's axis point on its top", () => {
  const sketch = { id: "s_a", type: "sketch", plane: "XY", origin: 0, shape: "circle", radius: 200, at: [0, 0] };
  const disc = { id: "x_a", type: "extrude", profile: "s_a", distance: 160, mode: "add" };
  const smaller = { id: "x_b", type: "cylRadius", target: "x_a", ref: { axis: 2, center: [0, 0, 0], radius: 200 }, delta: -120 };
  const r = kernel.evaluate({ params: {}, ops: [sketch, disc, smaller] } as unknown as KernelGraph);
  assert.deepEqual(r.ops.map((o) => o.error ?? null), [null, null, null]);
  assert.ok(Math.abs(r.volume! - Math.PI * 80 * 80 * 160) < 1e-3, String(r.volume));
  assert.equal(r.faces!.length, 3);
  const wall = r.faces!.find((f) => f.type === "cyl") as unknown as { radius: number; center: number[] };
  assert.ok(Math.abs(wall.radius - 80) < 1e-3);
  assert.ok(Math.abs(wall.center[2]! - 160) < 1e-9, JSON.stringify(wall.center));
});

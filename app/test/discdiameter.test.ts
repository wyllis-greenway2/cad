// A plain disc made smaller in diameter, or a tube's bore made larger: the ring cut off runs past the wall's ends (`cylRadiusOn`), and what is left is the same body, the wall's axis point where it was.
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

test("the bore of a tube made larger has its new size, and its wall's axis point at the tube's foot", () => {
  const outer = { id: "s_a", type: "sketch", plane: "XY", origin: 0, shape: "circle", radius: 400 };
  const bore = { id: "s_b", type: "sketch", plane: "XY", origin: 0, shape: "circle", radius: 200 };
  const tube = { id: "x_a", type: "extrude", profile: "s_a", holes: ["s_b"], distance: 160, mode: "add" };
  const larger = { id: "x_b", type: "cylRadius", target: "x_a", ref: { axis: 2, center: [0, 0, 0], radius: 200 }, delta: -1 };
  const r = kernel.evaluate({ params: {}, ops: [outer, bore, tube, larger] } as unknown as KernelGraph);
  assert.deepEqual(r.ops.map((o) => o.error ?? null), [null, null, null, null]);
  assert.ok(Math.abs(r.volume! - Math.PI * (400 * 400 - 201 * 201) * 160) < 1e-2, String(r.volume));
  assert.equal(r.faces!.length, 4);
  const wall = r.faces!.find((f) => f.type === "cyl" && Math.abs((f as unknown as { radius: number }).radius - 201) < 1e-3) as unknown as { center: number[] };
  assert.ok(Math.abs(wall.center[2]!) < 1e-9, JSON.stringify(wall.center));
});

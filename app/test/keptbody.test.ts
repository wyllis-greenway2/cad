// The body a step was given stays as it was, whatever a later step does with it: the kernel's merging of faces can rewrite edges its arguments share (mended 2026-12-24).
import assert from "node:assert/strict";
import { test } from "node:test";
import { kernel } from "../src/compiler/kernel/index.ts";

await kernel.init();
const R = await import("replicad");
// @ts-ignore (a .mjs file without types)
const I = await import("../src/compiler/kernel/occt/interpreter.mjs");

/** A disc r10 h5 with two blind holes, the second touching the rim from inside. */
const plate = (u: string) => {
  const ops: any[] = [{ id: `s0${u}`, type: "sketch", plane: "XY", origin: 0, at: [0, 0], shape: "circle", radius: 10 }, { id: `x0${u}`, type: "extrude", profile: `s0${u}`, distance: 5, mode: "add" }];
  ([[[-7.07036, 7.07036], 0], [[-9, 0], 2.5]] as const).forEach(([at, z], i) => ops.push(
    { id: `s${i + 1}${u}`, type: "sketch", plane: "XY", origin: z, at, shape: "circle", radius: 1 },
    { id: `x${i + 1}${u}`, type: "extrude", profile: `s${i + 1}${u}`, distance: 2.5, mode: "cut", target: `x${i}${u}` }));
  return ops;
};

test("a diameter change after another leaves the body before it as it was", () => {
  const u = "_kb", ops = plate(u), last = `x2${u}`;
  const graph = (more: any[]) => ({ params: { kb: 1 }, ops: [...ops, ...more] });
  const volume = () => R.measureVolume(I.compile(graph([])).get(last).value.shape);
  const before = volume();
  for (const radius of [9.999, 10.5]) {
    const done = I.compile(graph([{ id: "r", type: "cylRadius", target: last, ref: { axis: 2, center: [0, 0, 0], radius: 10, lo: 0, hi: 5, convex: true }, radius }])).get("r");
    assert.equal(done.error, undefined);
    assert.ok(Math.abs(volume() - before) < 1e-4, `after radius ${radius} the body reads ${volume()}, it was ${before}`);
  }
});

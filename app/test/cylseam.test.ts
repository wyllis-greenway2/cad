// A face next to a round wall that an earlier step pushed in can be pulled and pushed (`in_2369`, `in_2373`). The file is the human's `model_69` (a cylinder: wall out, top up, wall back in, top up again). The wall a push-in
// leaves has its seam on the +X side, the new material a pull fuses on used the library's own seam, on the -X side, and the two fused to a solid the kernel calls invalid at any depth.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { kernel } from "../src/compiler/kernel/index.ts";
import { openSession, run } from "../src/interaction/session.ts";

await kernel.init();
type Sess = ReturnType<typeof run>;
const project = JSON.parse(readFileSync(new URL("./fixtures/cylinder-pushed-in-in_2369.cad.json", import.meta.url), "utf8"));
const lastPull = project.commands[project.commands.length - 1]; // (the top pulled by 35.7: `s_006`)
const before = (): Sess => (openSession(kernel, JSON.stringify({ ...project, commands: project.commands.slice(0, -1), cursor: project.commands.length - 1 })) as unknown as { value: Sess }).value;
const topAfter = (depth: number): { s: Sess; top: number | undefined } => {
  const s = run(before(), { ...lastPull, step: { ...lastPull.step, params: { ...lastPull.step.params, depth } } } as never);
  return { s, top: s.outcome.kernel?.bodies?.[0]?.max[2] };
};

test("[in_2373] the top of a cylinder whose wall was pushed in is pulled up, at any depth", () => {
  assert.equal(before().outcome.kernel?.bodies?.[0]?.max[2], 81, "the body before the pull stands 81 tall");
  for (const depth of [1, 10, 35.7, 39.9]) {
    const { s, top } = topAfter(depth);
    assert.equal(s.message, null, `${depth} mm: ${s.message}`);
    assert.deepEqual(s.outcome.errors, {});
    assert.ok(top !== undefined && Math.abs(top - (81 + depth)) < 1e-3, `${depth} mm: top at ${top}, wanted ${81 + depth}`);
  }
});

test("[in_2373] the top of a cylinder whose wall was pushed in is pushed down", () => {
  const { s, top } = topAfter(-10);
  assert.equal(s.message, null, String(s.message));
  assert.ok(top !== undefined && Math.abs(top - 71) < 1e-3, `top at ${top}, wanted 71`);
});

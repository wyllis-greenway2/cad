// A chamfer with a distance along each face (`in_431`, `in_432`, `dec_chamfer_two_distances`).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { kernel } from "../src/compiler/kernel/index.ts";
import { openSession, run } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";

await kernel.init();
const block = () => (openSession(kernel, readFileSync(new URL("./fixtures/block-fillet-in_405.cad.json", import.meta.url), "utf8")) as unknown as { value: Session }).value;
const vol = (s: Session) => s.outcome.kernel!.volume!;
const set = (s: Session, params: Record<string, unknown>) => run(s, { type: "setStepParams", id: "s_014", params } as never);
// the block is 13.51 x 13.14 across and 17.9 high; the edge is its vertical edge at (29.7, 8.37), between the face x = 29.7 and the face y = 8.37
const H = 17.9;
// the least size a round is made at is 0.01 mm (a size under it is refused and the old one kept): the block with its round at the least it can be is the one "without" a round here
const LEAST_SIZE = 0.01;
const faceX = "1,0,0,29.7,29.7,15,9";
const faceY = "0,-1,0,-8.37,22,8.37,9";

test("a chamfer with distances d1 along one face and d2 along the other takes a triangle d1 x d2 / 2 off the edge, whichever face is named", () => {
  const plain = vol(set(block(), { value: LEAST_SIZE }));
  for (const [d1, d2] of [[3, 6], [6, 3], [2, 2], [4, 1.5]] as const) {
    for (const face of [faceX, faceY]) {
      const s = set(block(), { mode: "chamfer", value: d1, d2, face });
      assert.deepEqual(s.outcome.errors, {}, `${d1}, ${d2} on ${face}`);
      assert.ok(Math.abs(plain - vol(s) - (d1 * d2 / 2) * H) < 0.5, `${d1} x ${d2}: took ${plain - vol(s)}`);
    }
  }
});

test("a face recorded at a stale place is found beside the edge by its direction (`in_2203`); one the edge does not lie on is refused with the reason and the body is as it was (no region to fall back on, `in_2050`)", () => {
  const gone = set(block(), { mode: "chamfer", value: 3, d2: 4, face: "1,0,0,99,99,15,9" });
  // (the first face is a side of the edge, found beside it by its direction, `in_2203`: where it was recorded no longer matters, so a stale place is not an error)
  assert.equal(Object.values(gone.outcome.errors).length, 0, "a stale place is found beside the edge by its direction");
  // the opposite face: the edge is not on it. A change a History edit makes impossible is refused, said, and the step keeps what it had (`solid-4`; before, the round was left out of the body and said in `skipped`, `in_2050`): the message has the reason and the body is as it was
  const far = set(block(), { mode: "chamfer", value: 3, d2: 4, face: "0,1,0,21.51,22,21.51,9" });
  const why = String(far.message ?? far.outcome.skipped?.["s_014"] ?? "");
  assert.ok(/not beside this edge/.test(why), `an edge not on the face is refused with the reason: ${why}`);
  assert.equal(vol(far), vol(block()), "and the body is as it was");
});

test("[in_3071] the first face of a two-distance chamfer is found by its lasting name when the step has it: the recorded direction, turned the other way, makes the same chamfer (item 16 of the position lookups)", () => {
  const centres = (s: Session): string => (s.outcome.kernel!.faceNames ?? []).map((f) => f.c.map((v) => v.toFixed(3)).join(",")).sort().join(" | ");
  const x = block().outcome.kernel!.faceNames!.find((f) => Math.abs(f.n[0]! - 1) < 1e-6 && Math.abs(f.c[0]! - 29.7) < 1e-3)!;
  const right = set(block(), { mode: "chamfer", value: 3, d2: 6, face: faceX });
  const swapped = set(block(), { mode: "chamfer", value: 3, d2: 6, face: faceY });
  assert.notEqual(centres(right), centres(swapped), "the direction alone gives the other chamfer");
  const named = set(block(), { mode: "chamfer", value: 3, d2: 6, face: faceY, dface: x.name });
  assert.deepEqual(named.outcome.errors, {});
  assert.equal(centres(named), centres(right), "the name says which face is first");
});

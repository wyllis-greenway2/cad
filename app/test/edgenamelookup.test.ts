// A step's edge is found by its lasting name, and a lost one is said, never taken for another (`dec_stable_references`, `in_3229`, audit `in_3170` items 21, 22, 46). The lookup alone, on plain numbers: no kernel is run.
import test from "node:test";
import assert from "node:assert/strict";
// @ts-ignore (the kernel files are plain JavaScript)
import { edgeByName, namedEdgeRefs, refOfName } from "../src/compiler/kernel/occt/facenames.mjs";

type P = [number, number, number];
type Edge = { name: string; pairs: string[]; a: P; b: P; mid: P; also?: string[] };
/** a straight edge along X from `x0` to `x1` at height `y`, of the faces named before the `#` */
const edge = (name: string, x0: number, x1: number, y = 0): Edge => ({ name, pairs: [name.replace(/#\d+$/, "")], a: [x0, y, 0], b: [x1, y, 0], mid: [(x0 + x1) / 2, y, 0] });
/** what a step keeps of the edge it named */
const ref = (name: string, x0: number, x1: number, y = 0) => ({ name, a: [x0, y, 0] as P, b: [x1, y, 0] as P, mid: [(x0 + x1) / 2, y, 0] as P });
const LOST = /is not an edge of the body any more/;

test("[in_3229] the edge a step names is the one that has the name, taken where the body has it now", () => {
  const names = [edge("A|B", 0, 10, 5), edge("A|C", 0, 10)];
  const [got] = namedEdgeRefs(names, [{ ...ref("A|B", 0, 10), rank: 1 }]);
  assert.deepEqual([got.a, got.b, got.mid], [[0, 5, 0], [10, 5, 0], [5, 5, 0]]);
  const unnamed = { a: [1, 2, 3], b: [4, 5, 6], mid: [0, 0, 0] };
  assert.deepEqual(namedEdgeRefs(names, [unnamed]), [unnamed], "a reference with no name is left as it is");
  assert.deepEqual(namedEdgeRefs(null, [ref("A|B", 0, 10)]), [ref("A|B", 0, 10)], "a body with no names leaves the reference as it is");
});

test("[in_3229] a lost edge is an error: not an edge of other faces that looks like it, even one standing where it was", () => {
  assert.throws(() => namedEdgeRefs([edge("A|C", 0, 10, 1)], [ref("A|B", 0, 10)]), LOST);
  assert.throws(() => namedEdgeRefs([edge("C|D", 0, 10)], [ref("A|B", 0, 10)]), LOST, "the very place, but neither of its two faces");
  assert.equal(edgeByName([edge("A|C", 0, 10, 1)], ref("A|B", 0, 10)), null);
});

test("[in_3229] a lost piece of a split line is not another piece, and the step does not spread to all of them (audit 22)", () => {
  const names = [edge("A|B#0", 0, 3), edge("A|B#1", 5, 10)];
  assert.throws(() => namedEdgeRefs(names, [ref("A|B#2", 12, 30)]), LOST);
  assert.throws(() => namedEdgeRefs([edge("A|B", 0, 10)], [ref("A|B#1", 14, 16)]), LOST, "the one line left does not run where the piece was");
});

test("[in_3229] a line named whole and since cut is all its pieces; a piece made one with the rest is the line it now is part of", () => {
  const pieces = [edge("A|B#0", 0, 3), edge("A|B#1", 5, 10)];
  assert.deepEqual(namedEdgeRefs(pieces, [ref("A|B", 0, 10)]).map((e: { name: string }) => e.name), ["A|B#0", "A|B#1"]);
  assert.deepEqual(namedEdgeRefs([edge("A|B", 0, 10)], [ref("A|B#1", 6, 8)]).map((e: { name: string }) => e.name), ["A|B"]);
});

test("[in_3229] a piece that did not move keeps the step when another cut renumbers the pieces (audit 21)", () => {
  const now = [edge("A|B#0", 0, 3), edge("A|B#1", 5, 10), edge("A|B#2", 12, 30)];
  const got = edgeByName(now, ref("A|B#1", 12, 30));
  assert.equal(got.name, "A|B#2", "the line where the step saw it, whatever its number now");
});

test("[in_3229] two edges written with one name: the clearly nearer one, else an error (audit 3, 46)", () => {
  const twice = [edge("A|B#1", -1, 1), edge("A|B#1", 9, 11)];
  assert.deepEqual(edgeByName(twice, ref("A|B#1", 0, 2)).mid, [0, 0, 0]);
  assert.throws(() => edgeByName(twice, ref("A|B#1", 4, 6)), /names two edges of the body/);
});

test("[in_3229] a face is found by its own name before a name another face only answers to, and a lost name is nothing", () => {
  const faces = [{ name: "x:1", also: ["x:2"], n: [1, 0, 0], c: [3, 0, 0] }, { name: "x:2", n: [0, 0, 1], c: [0, 0, 7] }];
  assert.equal(refOfName(faces, "x:2").d, 7);
  assert.equal(refOfName([faces[0]], "x:2").d, 3);
  assert.equal(refOfName(faces, "x:9"), null);
});

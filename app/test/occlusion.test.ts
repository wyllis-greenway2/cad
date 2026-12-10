// A ghost is drawn for an operation that cannot be seen (`dec_arrow_ghost` rule 7, second part, `in_2385`): the share of sample points that a triangle of the picture hides from the eye.
import test from "node:test";
import assert from "node:assert/strict";
import { hiddenShare } from "../src/interaction/occlusion.ts";

/** A box from -1 to 1 on every axis, 12 triangles. */
function box(): { vertices: Float32Array; triangles: Uint32Array } {
  const v: number[] = [];
  for (const z of [-1, 1]) for (const y of [-1, 1]) for (const x of [-1, 1]) v.push(x, y, z);
  const q = (a: number, b: number, c: number, d: number): number[] => [a, b, c, a, c, d];
  return { vertices: Float32Array.from(v), triangles: Uint32Array.from([...q(0, 1, 3, 2), ...q(4, 5, 7, 6), ...q(0, 1, 5, 4), ...q(2, 3, 7, 6), ...q(0, 2, 6, 4), ...q(1, 3, 7, 5)]) };
}

test("[in_2385] a point behind a body is hidden, a point in front of it is not, and one on its surface is not", () => {
  const eye: [number, number, number] = [0, -10, 0];
  assert.equal(hiddenShare(eye, [[0, 5, 0]], box(), null, 0.05), 1, "behind the box");
  assert.equal(hiddenShare(eye, [[0, -5, 0]], box(), null, 0.05), 0, "in front of the box");
  assert.equal(hiddenShare(eye, [[0, -1, 0]], box(), null, 0.05), 0, "on the face the eye sees");
});

test("[in_2385] the share is of the points, and a point inside the body is hidden by it", () => {
  const eye: [number, number, number] = [0, -10, 0];
  assert.equal(hiddenShare(eye, [[0, 5, 0], [0, -5, 0], [0, 0, 0], [0, -4, 0]], box(), null, 0.05), 0.5);
});

test("[in_2385] the picture as the stretch draws it is what hides: a face moved out of the way no longer hides", () => {
  const eye: [number, number, number] = [0, -10, 0];
  const b = box();
  const moved = new Uint8Array(8);
  for (let i = 0; i < 8; i++) if (b.vertices[3 * i + 1] === -1) moved[i] = 1; // (the face the eye sees)
  assert.equal(hiddenShare(eye, [[0, 0, 0]], b, null, 0.05), 1);
  assert.equal(hiddenShare(eye, [[0, 0, 0]], b, { moved, shift: [0, 0.5, 0] }, 0.05), 1, "the face is still in front of the point, a little deeper");
  assert.equal(hiddenShare(eye, [[0, 0, 0]], b, { moved, shift: [0, 3, 0] }, 0.05), 0, "pushed past the point, nothing is in front of it but the body's other faces, which are behind");
});

test("[in_2424] the triangles of a face that is not drawn hide nothing", () => {
  const eye: [number, number, number] = [0, -10, 0];
  const b = box();
  const skip = new Uint8Array(8);
  for (let i = 0; i < 8; i++) if (b.vertices[3 * i + 1] === -1) skip[i] = 1; // (the face the eye sees)
  assert.equal(hiddenShare(eye, [[0, 0, 0]], b, { moved: new Uint8Array(8), shift: [0, 0, 0], skip }, 0.05), 1, "the far face still hides it");
  assert.equal(hiddenShare(eye, [[0, -1.5, 0]], b, { moved: new Uint8Array(8), shift: [0, 0, 0], skip }, 0.05), 0);
});

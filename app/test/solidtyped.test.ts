// A ready-made solid's box: text that cannot be read is said when the solid is made, not put aside for the pointer's size (`dec_typed_numbers_are_read`, `in_4151`).
import { test } from "node:test";
import assert from "node:assert/strict";
import { armedSolid, unreadField, type SolidState } from "../src/interaction/control/solids.ts";
import type { SolidShape } from "../src/operation/solidshapes.ts";

const typed = (shape: SolidShape, ...texts: string[]): SolidState => ({ ...armedSolid(shape), typed: texts });

test("a length that is no number is refused with the reason; what reads, and an empty field, are let through", () => {
  assert.match(unreadField(typed("box", "abc", "10", "10")) ?? "", /^not a number/);
  assert.match(unreadField(typed("box", "10", "10/", "10")) ?? "", /^not a number/);
  assert.equal(unreadField(typed("box", "", "", "")), null);
  assert.equal(unreadField(typed("box", "10*2+5", "1in", "2 cm")), null);
  assert.equal(unreadField(typed("box", "1,5", "-5", " ")), null);
});

test("a count that is no whole number is refused, not rounded", () => {
  assert.equal(unreadField(typed("prism", "3.5", "20", "20")), "the sides are a whole number from 3 to 64");
  assert.equal(unreadField(typed("prism", "abc", "20", "20")), "the sides are a whole number from 3 to 64");
  assert.equal(unreadField(typed("prism", "6", "20", "20")), null);
  assert.equal(unreadField(typed("prism", "6.0", "20", "20")), null);
  assert.equal(unreadField(typed("geodesic", "20", "2.5")), "the detail is a whole number from 1 to 8");
  assert.equal(unreadField(typed("geodesic", "20", "3")), null);
});

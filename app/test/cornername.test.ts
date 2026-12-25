// A corner has no name of its own: a constraint on one keeps the faces that meet there, so that a corner taken in its place is told apart from it.
import test from "node:test";
import assert from "node:assert/strict";
import { rebindAnchors, withAnchors } from "../src/operation/anchors.ts";

const corner = (ref: string, x: number) => ({ ref, origin: "body", kind: "corner", at: [x, 0, 0], of: "b/a" });
/** A corner with the three edges that name the faces `A`, `B` and `C` meeting there. */
const at = (ref: string, x: number, [A, B, C]: string[]) => [corner(ref, x), ...[[A, B], [B, C], [A, C]].flatMap(([p, q], i) => [corner(`${ref}e${i}`, x + 100 + i), { ref: `${ref}l${i}`, origin: "body", kind: "line", a: ref, b: `${ref}e${i}`, of: "b/a", stable: `${p}|${q}` }])];
const scene = (parts: object[], relations: object[]) => ({ parts: Object.fromEntries([{ ref: "b/a", kind: "body", origin: "body", id: "one" }, { ref: "pl", kind: "plane", origin: "drawn", at: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0] }, { ref: "d", kind: "corner", origin: "drawn", plane: "pl", at: [0, 0, 0] }, ...parts].map((p: any) => [p.ref, p])), steps: [], relations }) as never;
const rel = { id: "r", kind: "coincident", parts: ["c", "d"] };
const made = withAnchors(scene(at("c", 0, ["x:a", "x:b", "x:c"]), []), rel as never);
const of = (s: any) => { const r = s.scene.relations[0]; return { to: r.parts[0], a: r.anchors[r.parts[0]] }; };
const after = (parts: object[], r: object = made) => of(rebindAnchors(scene(parts, [r])));

test("the corner with the faces it had is taken without a ?, another standing in for it is marked", () => {
  assert.ok((made.anchors!["c" as never] as { name?: string }).name);
  const moved = after([...at("d", 2, ["x:a", "x:b", "x:c"]), ...at("e", 0.5, ["x:a", "x:b", "x:d"])]);
  assert.deepEqual([moved.to, moved.a.guessed], ["d", undefined]);
  const gone = after(at("e", 1, ["x:a", "x:b", "x:d"]));
  assert.deepEqual([gone.to, gone.a.guessed], ["e", 1]);
});

test("a corner still at the place stays quiet, unless its own corner is now elsewhere", () => {
  const same = after(at("c", 0, ["x:a", "x:b", "x:d"]));
  assert.deepEqual([same.to, same.a.guessed], ["c", undefined]);
  const elsewhere = after([...at("c", 0, ["x:a", "x:b", "x:d"]), ...at("d", 4, ["x:a", "x:b", "x:c"])]);
  assert.equal(elsewhere.to, "d");
});

test("a description with no name, or a corner of faces that have ranks, is as before", () => {
  const bare = { ...rel, anchors: { c: { kind: "point", center: [0, 0, 0], radius: 0, normal: [0, 0, 1], t: 0.5, body: "one" } } };
  assert.equal(after(at("e", 1, ["x:a", "x:b", "x:d"]), bare).a.guessed, undefined);
  const ranked = withAnchors(scene(at("c", 0, ["x:a#1", "x:b", "x:c"]), []), rel as never);
  assert.equal((ranked.anchors!["c" as never] as { name?: string }).name, undefined);
});

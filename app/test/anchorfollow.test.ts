// A sketch's relation to an edge of a body stays on that edge by its lasting name, or says that it moved or is lost (`dec_stable_references`, `in_3229`, audit `in_3170` item 25; `in_309`, `in_3037`).
// Built scenes of a few straight edges: no kernel is run.
import test from "node:test";
import assert from "node:assert/strict";
import { rebindAnchors } from "../src/operation/anchors.ts";
import type { Scene, Relation, EdgeAnchor } from "../src/operation/scene.ts";

type P = [number, number, number];
type Edge = { id: string; stable: string; from: P; to: P; also?: string[] };
const E = (id: string) => `b/body/e@${id}`;
const sceneOf = (edges: Edge[], relations: Relation[]): Scene => {
  const parts: Record<string, unknown> = {};
  for (const e of edges) {
    const [a, b] = [`b/body/v@${e.id}.a`, `b/body/v@${e.id}.b`];
    parts[a] = { ref: a, kind: "corner", origin: "body", at: e.from };
    parts[b] = { ref: b, kind: "corner", origin: "body", at: e.to };
    parts[E(e.id)] = { ref: E(e.id), kind: "line", origin: "body", a, b, stable: e.stable, ...(e.also ? { stableAlso: e.also } : {}) };
  }
  return { parts, relations, steps: [] } as unknown as Scene;
};
/** the description of an edge along X from `x0` to `x1`, as kept when the relation was made */
const along = (name: string, x0: number, x1: number): EdgeAnchor => ({ kind: "line", name, center: [(x0 + x1) / 2, 0, 0], radius: (x1 - x0) / 2, normal: [1, 0, 0], t: 0.5, axis: [0, 0, 1] });
const held = (id: string, anchor: EdgeAnchor, more: Partial<Relation> = {}): Relation => ({ id: "r_1", kind: "midpoint", parts: ["d/e_1.c", E(id)], anchors: { [E(id)]: anchor }, ...more }) as unknown as Relation;
const line = (id: string, stable: string, x0: number, x1: number, y = 0, z = 0): Edge => ({ id, stable, from: [x0, y, z], to: [x1, y, z] });
const partOf = (s: Scene) => s.relations[0]!.parts[1];

test("[in_3229] the relation goes to the edge of its name, not to one that looks more like where it was", () => {
  const got = rebindAnchors(sceneOf([line("look", "A|C", 0, 10), line("named", "A|B", 0, 10, 40)], [held("gone", along("A|B", 0, 10))]));
  assert.equal(partOf(got.scene), E("named"));
  assert.deepEqual(got.lost, []);
  assert.deepEqual([...got.moved], ["r_1"]);
});

test("[in_3229] an equal edge of another name that came to stand at the old place is not the one (`in_3037`)", () => {
  const got = rebindAnchors(sceneOf([line("place", "A|C", 0, 10), line("named", "A|B", 0, 10, 40)], [held("place", along("A|B", 0, 10))]));
  assert.equal(partOf(got.scene), E("named"));
});

test("[in_3229] a name the edge now only answers to still finds it", () => {
  const got = rebindAnchors(sceneOf([{ ...line("new", "A|D", 0, 10, 40), also: ["A|B"] }, line("look", "A|C", 0, 10)], [held("gone", along("A|B", 0, 10))]));
  assert.equal(partOf(got.scene), E("new"));
});

test("[in_3229] an edge whose piece number alone changed keeps its relation: it does not jump to the piece that has the old number (audit 25)", () => {
  const got = rebindAnchors(sceneOf([line("middle", "A|B#1", 5, 10), line("right", "A|B#2", 12, 30)], [held("right", along("A|B#1", 12, 30))]));
  assert.equal(partOf(got.scene), E("right"));
  assert.deepEqual(got.lost, []);
});

test("[in_3229] after the renumbering the relation goes by the number the edge has now, so the next change of the body does not move it to another piece (audit 25)", () => {
  const first = rebindAnchors(sceneOf([line("middle", "A|B#1", 5, 10), line("right", "A|B#2", 12, 30)], [held("right", along("A|B#1", 12, 30))]));
  // the body is then made taller: every edge is at another place, so has another ref
  const taller = rebindAnchors(sceneOf([line("middle2", "A|B#1", 5, 10, 0, 5), line("right2", "A|B#2", 12, 30, 0, 5)], structuredClone(first.scene.relations) as Parameters<typeof sceneOf>[1]));
  assert.equal(partOf(taller.scene), E("right2"));
});

test("[in_3229] a relation whose named edge is gone and is put on a lookalike says it moved, never silently (`dec_stable_references`)", () => {
  const got = rebindAnchors(sceneOf([line("look", "A|C", 0, 10, 1)], [held("gone", along("A|B", 0, 10))]));
  assert.equal(partOf(got.scene), E("look"));
  assert.deepEqual([...got.moved], ["r_1"]);
});

test("[in_3229] a distance from a named edge that now runs the other way keeps the corner on the same side of it (`gaps-02`)", () => {
  const got = rebindAnchors(sceneOf([{ id: "back", stable: "A|B", from: [10, 0, 5], to: [0, 0, 5] }], [held("gone", along("A|B", 0, 10), { kind: "distance", value: 3, params: { side: 1 } })]));
  assert.equal(partOf(got.scene), E("back"));
  assert.equal(got.scene.relations[0]!.params!.side, -1);
});

test("[in_3482] a new piece number alone is kept on the relation and is not a move: nothing is solved again for it", () => {
  const scene = sceneOf([line("middle", "A|B#1", 5, 10), line("right", "A|B#2", 12, 30)], [held("right", along("A|B#1", 12, 30))]);
  const got = rebindAnchors(scene);
  assert.equal(got.scene.relations[0]!.anchors![E("right")]!.name, "A|B#2");
  assert.deepEqual([...got.moved], []);
  assert.equal(got.scene.relations[0]!.parts, scene.relations[0]!.parts);
  assert.equal(rebindAnchors(got.scene).scene, got.scene, "the next compile leaves it as it is");
});

// The mini lessons (`dec_mini_lessons`, `in_3341`): every chapter's card shows its own picture, and a lesson's step counts only the thing it asks for, not any use of the tool. The rules only (no page).
import test from "node:test";
import assert from "node:assert/strict";
import { MINI, mustOf, seqId, sequencesOfCourse } from "../src/interaction/guide/courses.ts";
import { cutDown, type Facts, type StepFact } from "../src/interaction/guide/facts.ts";
import { PICTURES } from "../src/ui/lessonpics.ts";

const ids = MINI.flatMap((c) => c.chapters.map((ch) => seqId(c, ch)));
/** facts with only what a chapter's check reads */
const facts = (over: Record<string, unknown> = {}): Facts => ({ steps: [], relations: [], rim: { fillet: false, chamfer: false }, faceCircles: 0, dragging: false, pending: false, ...over }) as unknown as Facts;
const step = (kind: string, params: Record<string, number | string> = {}, more: Partial<StepFact> = {}): StepFact => ({ id: "s", kind, params, ...more });
const draw = (at: string, curves = 0, construction = 0) => ({ at, curves, construction, held: [], texts: "" });
const ok = (seq: string, f: Facts): boolean => {
  const [course, chapter] = seq.split("/");
  const must = MINI.find((c) => c.id === course)!.chapters.find((c) => c.id === chapter)!.must;
  assert.ok(must, `${seq} has a check`);
  return must.ok(f);
};

test("[in_3341] every chapter of every mini lesson has a picture of its own, and it draws from start to end", () => {
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids) {
    const pic = PICTURES[id];
    assert.ok(pic, `no picture for ${id}`);
    for (const p of [0, 0.5, 1]) assert.doesNotMatch(pic.draw(p), /NaN|undefined|Infinity/, `${id} at ${p}`);
    assert.notEqual(pic.draw(0) + pic.draw(1), "");
  }
  assert.deepEqual(Object.keys(PICTURES).filter((k) => !ids.includes(k)), [], "a picture with no chapter");
  const drawn = ids.map((id) => PICTURES[id]!.draw(0) + PICTURES[id]!.draw(1));
  assert.equal(new Set(drawn).size, drawn.length, "two chapters show the same picture");
});

test("[in_3341] a card's picture is the chapter's, not the general circle or cylinder", () => {
  for (const c of MINI) for (const q of sequencesOfCourse(c.id, "mouse")) for (const s of q.steps) {
    const scene = s.demo.scene;
    assert.ok(!["circle", "pull", "rim"].includes(scene.kind), `${s.id} shows ${scene.kind}`);
    if (scene.kind === "lesson") assert.equal(scene.pic, q.id);
  }
});

test("[in_3341] a boolean lesson starts again after another boolean than its own; Subtract cuts the low block", () => {
  // (these chapters end when the result is taken back, so what was made is looked at while it stands: `Chapter.astray`)
  const made = (mode: string, first = "body-low"): Facts => facts({ steps: [step("extrude", {}, { id: "low" }), step("combine", { mode }, { made: [first] })] });
  const off = (chapter: string, f: Facts): boolean => MINI.find((c) => c.id === "boolean")!.chapters.find((c) => c.id === chapter)!.astray!.when(f);
  const modes = { add: "add", subtract: "subtract", intersect: "intersect", parts: "regions" };
  for (const [chapter, mode] of Object.entries(modes)) for (const other of Object.values(modes)) assert.equal(off(chapter, made(other)), other !== mode, `${chapter} with ${other}`);
  assert.equal(off("subtract", made("subtract", "body-tall")), true);
});

test("[in_3341] Scale asks to grow, Offset and the offset plane ask which way", () => {
  assert.ok(ok("scale/grow", facts({ steps: [step("scale", { value: 1.4 })] })));
  assert.ok(!ok("scale/grow", facts({ steps: [step("scale", { value: 0.6 })] })));
  assert.ok(ok("scale/grow", facts({ stretched: [1.3, 1, 1] })));
  assert.ok(!ok("scale/grow", facts({ stretched: [0.7, 1, 1] })));
  const out = facts({ draw: draw("-20,-12,0;26,18,0") }), inn = facts({ draw: draw("-20,-12,0;16,8,0") });
  assert.ok(ok("trim/offset", out) && !ok("trim/offset", inn));
  assert.ok(ok("trim/offset-in", inn) && !ok("trim/offset-in", out));
  assert.ok(ok("trim/offset-circle", facts({ draw: draw("0,0,0;r14;r22") })) && !ok("trim/offset-circle", facts({ draw: draw("0,0,0;r14;r6") })));
  for (const seq of ["offsetplane/offsetplane", "offsetplane/offsetplane-typed"]) assert.ok(ok(seq, facts({ heights: [15] })) && !ok(seq, facts({ heights: [4] })), seq);
  assert.ok(ok("offsetplane/offsetplane-in", facts({ heights: [5] })) && !ok("offsetplane/offsetplane-in", facts({ heights: [15] })));
});

test("[in_3341] Revolve reads the rise of one turn from the step's whole rise", () => {
  const rev = (angle: number, advance: number, dy = 0): Facts => facts({ steps: [step("revolve", { angle, advance, ax: 0, ay: 0, az: 0, dx: 0, dy, dz: dy ? 0 : 1 })] });
  assert.ok(ok("revolve/spiral", rev(1440, 48)) && !ok("revolve/spiral", rev(1440, 12)));
  assert.ok(ok("revolve/down", rev(720, -24)) && !ok("revolve/down", rev(720, 24)));
  assert.ok(ok("revolve/twist", rev(90, 11.25, 1)) && !ok("revolve/twist", rev(90, 45, 1)));
});

test("[in_3341] the first course's cut through counts only an extrusion that goes into the part, once let go", () => {
  const two = (depth: number, over: Record<string, unknown> = {}): Facts => facts({ faceCircles: 1, steps: [step("extrude", { depth: 20 }), step("extrude", { depth })], ...over });
  assert.ok(cutDown(two(-25)));
  assert.ok(!cutDown(two(10)));
  assert.ok(!cutDown(two(-25, { dragging: true })));
});

test("[in_3341] a check is asked only of an action that finishes the chapter", () => {
  assert.ok(mustOf("scale", "scale/grow", "used:scale"));
  assert.equal(mustOf("scale", "scale/grow", "added:move"), undefined);
});

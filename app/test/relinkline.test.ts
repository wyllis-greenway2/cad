// A linked extrusion whose sketch line is deleted and drawn again (item 9 of `docs/naming_field_test.md`, `interaction/relinkline.ts`): the same line drawn again is that line; anything else stays broken,
// and Unlink keeps the body as it was last made.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { worldRef, type Ref } from "../src/shared/ref.ts";
import { createSession, openSession, saveText, run, scene, undoUser, type Session } from "../src/interaction/session.ts";
import { linkCommand } from "../src/interaction/linkstate.ts";
import { lastMadeFigures, rejoined, relinkFigure } from "../src/interaction/relinkline.ts";
import { createState } from "../src/interaction/controller.ts";
import { commitFigure } from "../src/interaction/control/modal.ts";
import { armTool } from "../src/interaction/tools.ts";
import { panelOf } from "../src/interaction/panels.ts";
import { drawChain, drawCircle, drawRectangle } from "../src/operation/build.ts";
import { nextId } from "../src/operation/scene.ts";

await kernel.init();
const XY = worldRef("XY");
type P = [number, number, number];
const CORNERS: P[] = [[0, 0, 0], [40, 0, 0], [40, 30, 0], [0, 30, 0]];

const linked = (s: Session, figure: Ref[]): { s: Session; ex: string; sketch: string } => {
  const ex = nextId(scene(s), "s");
  s = run(s, { type: "addStep", step: { id: ex, type: "extrude", parts: figure, params: { depth: 20 } } });
  s = run(s, { type: "setStepParams", id: ex, params: { linked: 1, frozen: "" } });
  return { s, ex, sketch: (scene(s).parts[figure[0]!] as { sketch: string }).sketch };
};
function box(bulge?: number) {
  let s = createSession(kernel);
  const r = drawChain(scene(s), XY, CORNERS, true, bulge ? { bulges: [bulge, 0, 0, 0] } : {});
  s = run(s, r.command);
  return { ...linked(s, r.lines), lines: r.lines };
}
/** as with the sketch of the body opened again (the pencil of its row) */
const open = (s: Session, sketch: string, plane: Ref = XY): Session => ({ ...s, sketchNow: { id: sketch, plane } });
const line = (s: Session, a: P, b: P, bulge?: number, plane: Ref = XY): Session => run(s, drawChain(scene(s), plane, [a, b], false, { reuse: true, ...(bulge ? { bulges: [bulge] } : {}) }).command);
const volume = (s: Session): number => Object.values(scene(s).parts).reduce((t, p) => t + (p.kind === "body" ? p.volume ?? 0 : 0), 0);
const sides = (s: Session): string[] => Object.values(scene(s).parts).flatMap((p) => (p.kind === "plane" && p.origin === "body" && p.stable ? [p.stable] : [])).sort();
const partsOf = (s: Session, ex: string): Ref[] => [...scene(s).steps.find((x) => x.id === ex)!.parts];
const whole = (s: Session, ex: string): boolean => !s.outcome.errors[ex] && partsOf(s, ex).every((r) => r in scene(s).parts);
const drop = (s: Session, refs: Ref[]): Session => run(s, { type: "deleteParts", refs });
const reopened = (s: Session): Session => { const o = openSession(kernel, saveText(s)); assert.ok(o.ok); return o.value; };

for (const [name, a, b] of [["the same way", CORNERS[0]!, CORNERS[1]!], ["the other way round", CORNERS[1]!, CORNERS[0]!]] as const) {
  test(`a line deleted and drawn again ${name} is the step's line again`, () => {
    const { s, ex, sketch, lines } = box();
    const broken = drop(s, [lines[0]!]);
    assert.ok(broken.outcome.errors[ex]);
    assert.match(broken.message ?? "", /has lost a line of its sketch/);
    const made = line(open(broken, sketch), a, b);
    assert.ok(whole(made, ex), JSON.stringify(made.outcome.errors));
    assert.equal(volume(made), volume(s));
    assert.deepEqual(sides(made), sides(s));
    assert.deepEqual(rejoined(scene(broken), made).map((st) => st.id), [ex]);
    assert.deepEqual(sides(reopened(made)), sides(s));
    assert.ok(!whole(undoUser(made), ex));
  });
}

test("a whole figure deleted and drawn again, in one go or line by line, comes back", () => {
  const { s, ex, sketch, lines } = box();
  const broken = drop(s, lines);
  const once = run(open(broken, sketch), drawRectangle(scene(broken), XY, CORNERS[0]!, CORNERS[2]!, [1, 0, 0], [0, 1, 0]).command);
  assert.ok(whole(once, ex), JSON.stringify(once.outcome.errors));
  assert.deepEqual(sides(once), sides(s));
  let t = open(broken, sketch);
  for (let i = 0; i < 4; i++) t = line(t, CORNERS[i]!, CORNERS[(i + 1) % 4]!);
  assert.ok(whole(t, ex), JSON.stringify(t.outcome.errors));
  assert.deepEqual(sides(t), sides(s));
  assert.deepEqual(sides(reopened(t)), sides(s));
});

test("an arc drawn again is taken only with the same bow", () => {
  const { s, ex, sketch, lines } = box(0.2);
  const broken = open(drop(s, [lines[0]!]), sketch);
  for (const bulge of [undefined, -0.2, 0.2001]) assert.ok(!whole(line(broken, CORNERS[0]!, CORNERS[1]!, bulge), ex), `bulge ${bulge}`);
  for (const made of [line(broken, CORNERS[0]!, CORNERS[1]!, 0.2), line(broken, CORNERS[1]!, CORNERS[0]!, -0.2)]) {
    assert.ok(whole(made, ex), JSON.stringify(made.outcome.errors));
    assert.equal(volume(made), volume(s));
  }
});

test("a circle drawn again is taken with the same centre and radius only", () => {
  let s0 = createSession(kernel);
  const c = drawCircle(scene(s0), XY, [5, 5, 0], 8);
  s0 = run(s0, c.command);
  const { s, ex, sketch } = linked(s0, [c.circle]);
  const broken = open(drop(s, [c.circle]), sketch);
  const circle = (centre: P, radius: number): Session => run(broken, drawCircle(scene(broken), XY, centre, radius).command);
  assert.ok(!whole(circle([5, 5, 0], 8.001), ex));
  assert.ok(!whole(circle([5, 5.001, 0], 8), ex));
  assert.ok(whole(circle([5, 5, 0], 8), ex));
});

test("a line that is nearly there, on another plane, in another sketch, construction, or one of two, is not taken", () => {
  const { s, ex, sketch, lines } = box();
  const gone = drop(s, [lines[0]!]), broken = open(gone, sketch);
  const stays = (made: Session, why: string) => assert.ok(!partsOf(made, ex).every((r) => r in scene(made).parts), why);
  stays(line(broken, CORNERS[0]!, [40, 0.001, 0]), "nearly");
  stays(line(gone, CORNERS[0]!, CORNERS[1]!), "a new sketch");
  stays(line(open(gone, "k_999"), CORNERS[0]!, CORNERS[1]!), "another sketch");
  const pl = "d/other" as Ref;
  const other = run(broken, { type: "addPart", part: { ref: pl, kind: "plane", origin: "drawn", plane: null, movable: true, at: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0] } });
  stays(line(open(other, sketch, pl), CORNERS[0]!, CORNERS[1]!, undefined, pl), "another plane");
  const drawn = drawChain(scene(broken), XY, [CORNERS[0]!, CORNERS[1]!], false, { reuse: true }).command as Extract<Parameters<typeof run>[1], { type: "batch" }>;
  stays(run(broken, { type: "batch", commands: drawn.commands.map((c) => (c.type === "addPart" && c.part.kind === "line" ? { ...c, part: { ...c.part, construction: true as const } } : c)) }), "construction");
  const twice = drawn.commands.flatMap((c) => (c.type === "addPart" && c.part.kind === "line" ? [c, { ...c, part: { ...c.part, ref: "d/twice" as Ref } }] : [c]));
  stays(run(broken, { type: "batch", commands: twice }), "two that could be meant");
});

test("a drawing tool's figure selects the line by the ref it ends up with", () => {
  const { s, sketch, lines } = box();
  const broken = open(drop(s, [lines[0]!]), sketch);
  const d = drawChain(scene(broken), XY, [CORNERS[0]!, CORNERS[1]!], false, { reuse: true });
  assert.deepEqual(relinkFigure(broken, { command: d.command, select: d.lines }).select, [lines[0]!]);
});

for (const [name, which] of [["one line", [0]], ["every line", [0, 1, 2, 3]]] as const) {
  test(`Unlink of an extrusion that lost ${name} keeps the body as it was last made`, () => {
    const { s, ex, lines } = box();
    const broken = drop(s, which.map((i) => lines[i]!));
    const row = panelOf("history", scene(broken), [], broken.outcome.errors, null, broken.history)!.rows.find((r) => r.id === ex)!;
    assert.equal(row.linked, true, "the row still has Unlink");
    assert.ok("why" in linkCommand(scene(broken), ex, false), "with no history to go by there is nothing to keep");
    const made = linkCommand(scene(broken), ex, false, false, () => lastMadeFigures(broken.history, ex));
    assert.ok("cmd" in made && made.kept);
    const after = run(broken, made.cmd);
    assert.ok(!after.outcome.errors[ex], JSON.stringify(after.outcome.errors));
    assert.equal(volume(after), volume(s));
    assert.deepEqual(sides(after), sides(s));
    assert.deepEqual(sides(reopened(after)), sides(s));
  });
}

test("a construction line drawn where the lost one was is not taken for it", () => {
  const { s, sketch, lines } = box();
  const broken = open(drop(s, [lines[0]!]), sketch);
  const d = drawChain(scene(broken), XY, [CORNERS[0]!, CORNERS[1]!], false, { reuse: true });
  let app = createState(broken);
  app = { ...app, tool: { ...armTool("line"), plane: XY, points: [CORNERS[0]!], cursor: CORNERS[1]!, construction: true } };
  const made = commitFigure(app, { command: d.command, select: d.lines } as never).session;
  assert.ok(!(lines[0]! in scene(made).parts));
});

test("an extrusion unlinked after it lost a line can be linked again once the line is drawn again", () => {
  const { s, ex, sketch, lines } = box();
  const broken = drop(s, [lines[0]!]);
  const made = linkCommand(scene(broken), ex, false, false, () => lastMadeFigures(broken.history, ex));
  assert.ok("cmd" in made);
  const kept = run(broken, made.cmd);
  const no = linkCommand(scene(kept), ex, true);
  assert.ok("why" in no && /draw it again/.test(no.why));
  const drawn = line(open(kept, sketch), CORNERS[0]!, CORNERS[1]!);
  const again = linkCommand(scene(drawn), ex, true);
  assert.ok("cmd" in again);
  const after = run(drawn, again.cmd);
  assert.ok(whole(after, ex), JSON.stringify(after.outcome.errors));
  assert.equal(volume(after), volume(s));
});

test("Unlink of a broken extrusion keeps the depth given since", () => {
  const { s, ex, lines } = box();
  let broken = drop(s, [lines[0]!]);
  broken = run(broken, { type: "setStepParams", id: ex, params: { depth: 10 } });
  const made = linkCommand(scene(broken), ex, false, false, () => lastMadeFigures(broken.history, ex));
  assert.ok("cmd" in made);
  assert.equal(volume(run(broken, made.cmd)), volume(s) / 2);
});

test("a linked extrusion whose whole figure was deleted says the plain sentence with undo: there may be no sketch left to draw a line again in (`in_4148`)", () => {
  const { s, ex, lines } = box();
  const gone = drop(s, lines);
  assert.ok(gone.outcome.errors[ex]);
  assert.doesNotMatch(gone.message ?? "", /has lost a line of its sketch/);
  assert.match(gone.message ?? "", /cannot be made any more: .*; undo takes the change back$/);
});

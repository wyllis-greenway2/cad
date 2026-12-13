// Construction geometry in a sketch (`dec_feature_construction_geometry`, `in_2704`): a line, arc or circle made construction is saved, takes constraints as any other, and is left out of every profile and export;
// its copies, its offset and what Trim leaves of it are construction too; the switch is on the drawing tool's bar, beside the selection and on a key the person sets. Written to be run in a testing session.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { worldRef } from "../src/shared/ref.ts";
import type { Ref } from "../src/shared/ref.ts";
import { settings } from "../src/shared/settings.ts";
import { createSession, run, scene } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { createState, reduce } from "../src/interaction/controller.ts";
import type { AppState } from "../src/interaction/controller.ts";
import { drawSquaredRectangle, drawChain, drawCircle, asConstruction } from "../src/operation/build.ts";
import { nextId, toJSON, fromJSON, withDerived } from "../src/operation/scene.ts";
import { apply } from "../src/operation/commands.ts";
import type { Command } from "../src/operation/commands.ts";
import { isConstruction } from "../src/operation/part.ts";
import type { Part } from "../src/operation/part.ts";
import { trimAt } from "../src/operation/trim.ts";
import { offsetSource, offsetCommand } from "../src/interaction/offset.ts";
import { sketchPieces } from "../src/interaction/exportsketch.ts";
import { linePairsBySketch } from "../src/interaction/linepairs.ts";
import { constructionTargets, constructionOf, constructionCommand, drawsConstruction, CONSTRUCTION_WORDS } from "../src/interaction/construction.ts";
import { optionsOf } from "../src/interaction/options.ts";
import { barOf } from "../src/interaction/bar.ts";
import { keyIntents } from "../src/interaction/input/keys.ts";
import { KEY_ACTIONS } from "../src/interaction/preferences.ts";
import { finish } from "../src/interaction/tools.ts";
import { commitFigure } from "../src/interaction/control/modal.ts";
import { homeCamera, projector } from "../src/interaction/camera.ts";

await kernel.init();
const XY = worldRef("XY");
const env = { w: 800, h: 600, now: 0 } as never;
const faces = (s: Session) => Object.values(scene(s).parts).filter((p): p is Extract<Part, { kind: "face" }> => p.kind === "face" && p.origin === "drawn");
const part = (s: Session, r: Ref) => scene(s).parts[r];
const select = (st: AppState, refs: readonly string[]): AppState => ({ ...st, session: { ...st.session, click: { ...st.session.click, selection: refs as never } } });

/** A 40 x 20 rectangle with a line from corner to corner. */
function crossed(): { s: Session; sides: Ref[]; diagonal: Ref } {
  let s = createSession(kernel);
  const r = drawSquaredRectangle(scene(s), XY, [0, 0, 0], [40, 20, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  const d = drawChain(scene(s), XY, [[0, 0, 0], [40, 20, 0]], false, { reuse: true });
  s = run(s, d.command);
  return { s, sides: r.lines as Ref[], diagonal: d.lines[0] as Ref };
}

test("[in_2704] a line across a rectangle cuts it in two; made construction it cuts nothing and the rectangle is one closed figure again; made ordinary again it cuts as before", () => {
  const { s, sides, diagonal } = crossed();
  assert.equal(faces(s).length, 2, "the diagonal cuts the rectangle into two triangles");
  const made = run(s, { type: "setConstruction", refs: [diagonal], on: true });
  assert.equal(made.message ?? null, null);
  assert.equal(isConstruction(part(made, diagonal)), true);
  const one = faces(made);
  assert.equal(one.length, 1, "one figure: the construction line is no side of anything");
  assert.deepEqual([...one[0]!.loop].sort(), [...sides].sort(), "the figure is the rectangle's four sides, the lines themselves and not pieces of them");
  assert.ok(!Object.keys(scene(made).parts).some((r) => r.startsWith("d/x@")), "no crossing point is made where the construction line meets a corner or a side");
  const back = run(made, { type: "setConstruction", refs: [diagonal], on: false });
  assert.equal(isConstruction(part(back, diagonal)), false);
  assert.equal("construction" in (part(back, diagonal) as object), false, "the flag is taken away, not set to false: the part is as it was drawn");
  assert.equal(faces(back).length, 2);
});

test("[in_2704] a closed chain of construction lines is no figure, a construction circle is no disk, and a construction line that would close an open chain does not close it", () => {
  let s = createSession(kernel);
  const r = drawSquaredRectangle(scene(s), XY, [0, 0, 0], [10, 10, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, asConstruction(r.command));
  assert.equal(faces(s).length, 0, "four construction lines in a loop");
  const c = drawCircle(scene(s), XY, [30, 0, 0], 5);
  s = run(s, asConstruction(c.command));
  assert.equal(isConstruction(part(s, c.circle as Ref)), true);
  assert.equal(part(s, c.centre as Ref)?.kind, "corner", "the centre is a point as it always was");
  assert.equal(faces(s).length, 0, "a construction circle is not a disk");
  // three ordinary sides and a fourth, construction, side
  const open = drawChain(scene(s), XY, [[60, 0, 0], [70, 0, 0], [70, 10, 0], [60, 10, 0]], false);
  s = run(s, open.command);
  const last = drawChain(scene(s), XY, [[60, 10, 0], [60, 0, 0]], false, { reuse: true });
  s = run(s, asConstruction(last.command));
  assert.equal(faces(s).length, 0, "the gap is still a gap");
  s = run(s, { type: "setConstruction", refs: last.lines as Ref[], on: false });
  assert.equal(faces(s).length, 1, "made an ordinary line, it closes the figure");
});

test("[in_2704] nothing is extruded from a construction line: the extrude of the rectangle it crosses takes the four sides, and a line a step is made from cannot be made construction", () => {
  const { s, sides, diagonal } = crossed();
  let t = run(s, { type: "setConstruction", refs: [diagonal], on: true });
  t = run(t, { type: "addStep", step: { id: nextId(scene(t), "s"), type: "extrude", parts: sides, params: { depth: 10 } } });
  assert.equal(t.message ?? null, null);
  assert.equal(Object.values(scene(t).parts).filter((p) => p.kind === "body").length, 1, "the whole rectangle is one body");
  const refused = run(t, { type: "setConstruction", refs: [sides[0]!], on: true });
  assert.match(refused.message ?? "", /a step in History is made from this figure/);
  assert.equal(isConstruction(part(refused, sides[0]!)), false, "nothing changed");
});

test("[in_2704] a construction line takes constraints and dimensions as any line does", () => {
  const { s, diagonal } = crossed();
  let t = run(s, { type: "setConstruction", refs: [diagonal], on: true });
  t = run(t, { type: "addRelation", relation: { id: nextId(scene(t), "r"), kind: "length", parts: [diagonal], value: 50, locked: true } });
  assert.equal(t.message ?? null, null, "a locked length on a construction line");
  const l = part(t, diagonal) as Extract<Part, { kind: "line" }>;
  const [a, b] = [part(t, l.a), part(t, l.b)] as [Extract<Part, { kind: "corner" }>, Extract<Part, { kind: "corner" }>];
  assert.ok(Math.abs(Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1], a.at[2] - b.at[2]) - 50) < 1e-4, "the solver holds it");
  assert.equal(isConstruction(part(t, diagonal)), true, "and it is still construction after the solve");
});

test("[in_2704] the flag is saved with the part and read back; a file made before has none and reads as it did (the scene version is still 1)", () => {
  const { s, diagonal } = crossed();
  const t = run(s, { type: "setConstruction", refs: [diagonal], on: true });
  const json = JSON.parse(JSON.stringify(toJSON(scene(t)))) as ReturnType<typeof toJSON>;
  assert.equal(json.version, 1);
  assert.equal((json.parts.find((p) => p.ref === diagonal) as { construction?: boolean }).construction, true);
  const again = withDerived(fromJSON(json));
  assert.equal(isConstruction(again.parts[diagonal]), true);
  assert.equal(Object.values(again.parts).filter((p) => p.kind === "face").length, 1);
  const old = JSON.parse(JSON.stringify(toJSON(scene(s)))) as ReturnType<typeof toJSON>;
  assert.ok(old.parts.every((p) => !("construction" in p)), "nothing is written for an ordinary line");
  assert.equal(Object.values(withDerived(fromJSON(old)).parts).filter((p) => p.kind === "face").length, 2, "the old drawing is cut by its diagonal as before");
});

test("[in_2704] only a drawn line, arc or circle can be construction: a corner, a face and a part that is not there are refused", () => {
  const { s, sides } = crossed();
  const sc = scene(s);
  const corner = (sc.parts[sides[0]!] as Extract<Part, { kind: "line" }>).a;
  for (const ref of [corner, faces(s)[0]!.ref, "d/none" as Ref, XY]) {
    const r = apply(sc, { type: "setConstruction", refs: [ref], on: true });
    assert.equal(r.ok, false, ref);
  }
});

test("[in_2704] the copies of a repeat and of a mirror of a construction line are construction lines", () => {
  let s = createSession(kernel);
  const d = drawChain(scene(s), XY, [[0, 0, 0], [10, 0, 0]], false);
  s = run(s, asConstruction(d.command));
  const src = [...d.corners, ...d.lines] as Ref[];
  const lin = run(s, { type: "pattern", id: "q_1", kind: "linear", parts: src, plane: XY, params: [3, 15, 1, 0, 1, 0] });
  const copies = Object.values(scene(lin).parts).filter((p) => p.kind === "line" && p.ref.startsWith("d/q_1.c"));
  assert.equal(copies.length, 2);
  assert.ok(copies.every(isConstruction));
  const mir = run(s, { type: "pattern", id: "q_2", kind: "mirror", parts: src, plane: XY, params: [0, 5, 0, 0, 1, 0] });
  const mirrored = Object.values(scene(mir).parts).filter((p) => p.kind === "line" && p.ref.startsWith("d/q_2.c"));
  assert.equal(mirrored.length, 1);
  assert.ok(mirrored.every(isConstruction));
  // an ordinary line's copies are ordinary
  let o = createSession(kernel);
  const od = drawChain(scene(o), XY, [[0, 0, 0], [10, 0, 0]], false);
  o = run(o, od.command);
  o = run(o, { type: "pattern", id: "q_1", kind: "linear", parts: [...od.corners, ...od.lines] as Ref[], plane: XY, params: [2, 15, 1, 0, 1, 0] });
  assert.ok(Object.values(scene(o).parts).filter((p) => p.kind === "line").every((p) => !isConstruction(p)));
});

test("[in_2704] the offset of a construction line or circle is construction; the offset of a figure, or of a selection with an ordinary line in it, is ordinary", () => {
  let s = createSession(kernel);
  const d = drawChain(scene(s), XY, [[0, 0, 0], [10, 0, 0]], false);
  s = run(s, asConstruction(d.command));
  const c = drawCircle(scene(s), XY, [30, 0, 0], 5);
  s = run(s, asConstruction(c.command));
  const o = drawChain(scene(s), XY, [[0, 30, 0], [10, 30, 0]], false);
  s = run(s, o.command);
  const sc = scene(s);
  const made = (cmd: Command | null): Part[] => { assert.ok(cmd); const r = apply(sc, cmd!); assert.ok(r.ok); return r.ok ? Object.values(r.value.parts).filter((p) => !(p.ref in sc.parts) && (p.kind === "line" || p.kind === "circle")) : []; };
  const line = offsetSource(sc, [sc.parts[d.lines[0]!]!]);
  assert.equal(line?.construction, true);
  assert.ok(made(offsetCommand(sc, line!, 3)).every(isConstruction));
  const circle = offsetSource(sc, [sc.parts[c.circle]!]);
  assert.equal(circle?.construction, true);
  const ring = made(offsetCommand(sc, circle!, 2));
  assert.equal(ring.length, 1);
  assert.ok(ring.every(isConstruction));
  const plain = offsetSource(sc, [sc.parts[o.lines[0]!]!]);
  assert.equal(plain?.construction, undefined);
  assert.ok(made(offsetCommand(sc, plain!, 3)).every((p) => !isConstruction(p)));
  const mixed = offsetSource(sc, [sc.parts[d.lines[0]!]!, sc.parts[o.lines[0]!]!]);
  assert.equal(mixed?.construction, undefined, "one ordinary line among them: ordinary lines are made");
});

test("[in_2704] Trim cuts an ordinary line where a construction line crosses it, and what is left of a trimmed construction line is construction", () => {
  let s = createSession(kernel);
  const h = drawChain(scene(s), XY, [[0, 0, 0], [20, 0, 0]], false);
  s = run(s, h.command);
  const v = drawChain(scene(s), XY, [[10, -10, 0], [10, 10, 0]], false);
  s = run(s, asConstruction(v.command));
  const ofH = trimAt(scene(s), h.lines[0] as Ref, [15, 0, 0]);
  assert.ok(ofH, "the construction line is a place to trim to");
  const cutH = run(s, ofH!.command);
  const leftH = Object.values(scene(cutH).parts).filter((p) => p.kind === "line" && p.origin === "drawn" && !isConstruction(p));
  assert.equal(leftH.length, 1, "the half from 0 to 10 stays, an ordinary line");
  const ofV = trimAt(scene(s), v.lines[0] as Ref, [10, 5, 0]);
  assert.ok(ofV);
  const cutV = run(s, ofV!.command);
  const leftV = Object.values(scene(cutV).parts).filter((p) => p.kind === "line" && p.origin === "drawn" && p.ref !== h.lines[0]);
  assert.equal(leftV.length, 1);
  assert.ok(leftV.every(isConstruction), "the half left of the construction line is still construction");
});

test("[in_2704] a construction line is not exported as geometry, and is drawn in the list of dashed lines, not with the ordinary ones", () => {
  const { s, diagonal } = crossed();
  const t = run(s, { type: "setConstruction", refs: [diagonal], on: true });
  const all = sketchPieces(scene(t), []);
  assert.ok(all.ok);
  if (all.ok) { assert.equal(all.pieces.length, 4, "the four sides"); assert.ok(all.pieces.every((p) => (p as { ref?: string }).ref !== diagonal)); }
  const before = sketchPieces(scene(s), []);
  assert.ok(before.ok && before.pieces.length === 5, "as an ordinary line it was exported");
  const only = sketchPieces(scene(t), [diagonal]);
  assert.equal(only.ok, false);
  if (!only.ok) assert.match(only.error, /only construction lines are selected/);
  const count = (which: "all" | "ordinary" | "construction") => [...linePairsBySketch(scene(t), new Set(), which).values()].flat().length / 6;
  assert.equal(count("all"), 5);
  assert.equal(count("ordinary"), 4);
  assert.equal(count("construction"), 1);
  assert.ok(settings.theme.sketch.constructionDash > 1, "its dash is longer than the faded sketches' and the measured arrows'");
});

test("[in_2704] what the switch of a selection takes: lines, arcs and circles that are selected, the sides of a selected figure, the whole line of a selected piece; not corners, bodies or the world", () => {
  const { s, sides, diagonal } = crossed();
  const sc = scene(s);
  assert.deepEqual(constructionTargets(sc, [diagonal]), [diagonal]);
  const corner = (sc.parts[diagonal] as Extract<Part, { kind: "line" }>).a;
  assert.deepEqual(constructionTargets(sc, [corner]), []);
  assert.equal(constructionOf(sc, [corner]), null);
  assert.equal(constructionOf(sc, []), null);
  assert.equal(constructionOf(sc, [diagonal, XY]), null, "something that is not of a drawing is selected with it: no switch");
  const of = constructionOf(sc, [diagonal])!;
  assert.equal(of.on, false);
  assert.deepEqual(of.at, [20, 10, 0], "its bubble stands by the middle of the line");
  // the two triangles are made of pieces of nothing here (the diagonal ends on corners), so a triangle's sides are two sides and the diagonal
  const tri = faces(s)[0]!;
  assert.equal(constructionTargets(sc, [tri.ref]).length, 3);
  const all = run(s, { type: "setConstruction", refs: [...sides, diagonal], on: true });
  assert.equal(constructionOf(scene(all), [diagonal, sides[0]!])!.on, true);
  const one = run(s, { type: "setConstruction", refs: [diagonal], on: true });
  const mixed = constructionCommand(scene(one), [diagonal, sides[0]!])!;
  assert.deepEqual(mixed.command, { type: "setConstruction", refs: [diagonal, sides[0]!], on: true }, "some are not yet: all are made construction");
  assert.deepEqual(constructionCommand(scene(one), [diagonal])!.command, { type: "setConstruction", refs: [diagonal], on: false }, "all are: back to ordinary lines");
});

test("[in_2704] the bubble beside selected lines: one icon, lit when they are construction; pressing it changes them and leaves them selected", () => {
  const { s, diagonal } = crossed();
  let st: AppState = { ...createState(s), cam: homeCamera() };
  const bar = barOf({ bodies: [], play: null, consFor: null, consOn: [], face: null, gear: null, construction: { on: false, at: [1, 2, 3] } }, null);
  assert.deepEqual(bar?.icons.map((i) => [i.id, i.icon, i.on ?? false, i.title]), [["construction:toggle", "construction", false, CONSTRUCTION_WORDS.makeOn]]);
  assert.deepEqual(bar?.at, [1, 2, 3]);
  assert.equal(barOf({ bodies: [], play: null, consFor: null, consOn: [], face: null, gear: null, construction: { on: true, at: [0, 0, 0] } }, null)?.icons[0]?.on, true);
  assert.equal(barOf({ bodies: [], play: null, consFor: null, consOn: [], face: null, gear: null }, null), null, "nothing of a drawing selected: no bubble");
  st = reduce(select(st, [diagonal]), { type: "runAction", id: "construction:toggle" }, env);
  assert.equal(isConstruction(scene(st.session).parts[diagonal]), true);
  assert.deepEqual(st.session.click.selection, [diagonal]);
  st = reduce(st, { type: "runAction", id: "construction:toggle" }, env);
  assert.equal(isConstruction(scene(st.session).parts[diagonal]), false);
  const none = reduce(select(st, []), { type: "runAction", id: "construction:toggle" }, env);
  assert.equal(none.session.message, CONSTRUCTION_WORDS.nothing, "nothing to change: it says what to do");
});

test("[in_2704] a drawing tool has the Construction switch on its bar; on, what it draws is construction and the switch goes on with the tool and to the next drawing tool, and is gone when the tool is put away", () => {
  let st: AppState = { ...createState(createSession(kernel)), cam: homeCamera() };
  assert.ok(!optionsOf(st).some((o) => o.id === "construction"), "no tool: no switch");
  st = reduce(st, { type: "begin", name: "line" }, env);
  assert.equal(st.tool?.kind, "line");
  const off = optionsOf(st).find((o) => o.id === "construction")!;
  assert.deepEqual([off.group, off.label, off.on, off.radio], ["Draw", "Construction", false, false]);
  assert.deepEqual(off.intent, { type: "runAction", id: "construction:toggle" });
  st = reduce(st, off.intent, env);
  assert.equal(st.tool?.kind, "line", "the tool stays on");
  assert.equal(st.tool?.construction, true);
  assert.equal(optionsOf(st).find((o) => o.id === "construction")!.on, true);
  // a line is made with the switch on
  const tool = { ...st.tool!, plane: XY, points: [[0, 0, 0] as [number, number, number]], cursor: [10, 0, 0] as [number, number, number] };
  const drawn = commitFigure({ ...st, tool }, finish(scene(st.session), { ...tool, points: [[0, 0, 0], [10, 0, 0]] }));
  const lines = Object.values(scene(drawn.session).parts).filter((p) => p.kind === "line" && p.origin === "drawn");
  assert.equal(lines.length, 1);
  assert.ok(lines.every(isConstruction));
  assert.equal(drawn.tool?.construction, true, "the next line of the same tool is construction too");
  // a rectangle: four construction lines, no figure, and its lines are what is selected
  let rect = reduce(drawn, { type: "begin", name: "rect" }, env);
  assert.equal(rect.tool?.kind, "rect");
  assert.equal(rect.tool?.construction, true, "the switch goes to the next drawing tool as it was set");
  const rt = { ...rect.tool!, plane: XY, points: [[20, 0, 0] as [number, number, number]], cursor: [30, 8, 0] as [number, number, number] };
  rect = commitFigure({ ...rect, tool: rt }, finish(scene(rect.session), rt));
  const sc = scene(rect.session);
  assert.equal(Object.values(sc.parts).filter((p) => p.kind === "face").length, 0);
  assert.equal(rect.session.click.selection.length, 4);
  assert.ok(rect.session.click.selection.every((r) => isConstruction(sc.parts[r])));
  // switched off again, and a tool begun after the tool was put away starts with it off
  const again = reduce(rect, { type: "runAction", id: "construction:toggle" }, env);
  assert.equal(again.tool?.construction, undefined);
  const away = reduce({ ...rect, tool: null }, { type: "begin", name: "circle" }, env);
  assert.equal(away.tool?.construction, undefined);
  for (const k of ["rect", "circle", "polygon", "line", "arc", "spline"] as const) assert.equal(drawsConstruction(k), true, k);
  for (const k of ["trim", "gear", "cam", "model"] as const) assert.equal(drawsConstruction(k), false, k);
});

test("[in_2704] Construction is on the Keyboard list under Sketch with no key at first; a key set for it sends the switch", () => {
  const row = KEY_ACTIONS.find((a) => a.id === "construction");
  assert.deepEqual(row, { id: "construction", label: "Construction", group: "Sketch" });
  assert.equal(settings.input.keys.construction, undefined, "no key until the person sets one");
  const keys = { ...settings.input.keys, construction: ["q"] };
  assert.deepEqual(keyIntents({ kind: "key", key: "q", down: true, mods: { shift: false, ctrl: false, alt: false }, t: 0 }, { ...settings.input, keys }), [{ type: "runAction", id: "construction:toggle" }]);
});

// After review of `in_2704`: the two places a line tool was made afresh without its switch, and the line that only ends on a side of an extruded figure.
test("[in_2704] lines drawn corner to corner with the Construction switch on are all construction: the tool that goes on from the corner a line ended on keeps the switch", () => {
  let s = createSession(kernel);
  // three corners to draw between: an open chain, and one line apart from it
  s = run(s, drawChain(scene(s), XY, [[0, 0, 0], [30, 0, 0], [30, 30, 0]], false).command);
  s = run(s, drawChain(scene(s), XY, [[60, 10, 0], [70, 10, 0]], false).command);
  const before = new Set(Object.keys(scene(s).parts));
  let st: AppState = { ...createState(s), cam: homeCamera() };
  st = reduce(st, { type: "begin", name: "line" }, env);
  st = reduce(st, { type: "runAction", id: "construction:toggle" }, env);
  assert.equal(st.tool?.construction, true);
  st = { ...st, tool: { ...st.tool!, plane: XY, points: [[0, 0, 0]], cursor: [0, 0, 0] } };
  const click = (at: [number, number, number]): void => { const [x, y] = projector(st.cam, 800, 600).project(at); st = reduce(st, { type: "click", x, y, count: 1, shift: false }, env); };
  click([30, 30, 0]);
  assert.equal(st.tool?.kind, "line", "finished on a drawn corner: the line tool goes on from it");
  assert.deepEqual(st.tool?.points, [[30, 30, 0]]);
  assert.equal(st.tool?.construction, true, "and its switch is still on");
  assert.equal(optionsOf(st).find((o) => o.id === "construction")?.on, true, "the switch on the bar still reads on");
  click([60, 10, 0]);
  assert.equal(st.tool?.construction, true);
  const made = Object.values(scene(st.session).parts).filter((p) => p.kind === "line" && p.origin === "drawn" && !p.derived && !before.has(p.ref));
  assert.equal(made.length, 2, "two segments");
  assert.ok(made.every(isConstruction), "the second segment is construction as the first is");
});

test("[in_2704] a drawing tool whose plane is gone (undone from under it) waits for its first click again with its Construction switch as it was set", () => {
  let st: AppState = { ...createState(createSession(kernel)), cam: homeCamera() };
  st = reduce(st, { type: "begin", name: "line" }, env);
  st = reduce(st, { type: "runAction", id: "construction:toggle" }, env);
  st = { ...st, tool: { ...st.tool!, plane: "d/e_999" as Ref, points: [[0, 0, 0]], cursor: [0, 0, 0] } };
  st = reduce(st, { type: "undo" } as never, env);
  assert.equal(st.tool?.kind, "line");
  assert.equal(st.tool?.plane ?? null, null, "no plane: the first click chooses one");
  assert.equal(st.tool?.points.length, 0);
  assert.equal(st.tool?.construction, true);
});

test("[in_2704] a line that only ends on a side of an extruded figure cannot be made construction: the side's two pieces, which the step names by the line's corner, would be gone", () => {
  let s = createSession(kernel);
  const r = drawSquaredRectangle(scene(s), XY, [0, 0, 0], [40, 20, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  const d = drawChain(scene(s), XY, [[20, 20, 0], [20, 30, 0]], false, { reuse: true }); // (a stub standing on the middle of the top side)
  s = run(s, d.command);
  const stub = d.lines[0] as Ref;
  const figure = faces(s).find((f) => f.loop.some((x) => x.includes("@")));
  assert.ok(figure, "the rectangle's figure is made of pieces: the stub's end cuts the top side in two");
  const id = stub.slice(2);
  assert.ok(figure!.loop.every((x) => x !== stub && !x.includes(`@${id}@`) && !x.endsWith(`@${id}`)), "no side of the figure is named by the stub itself, only by its corner");
  let t = run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "extrude", parts: figure!.loop, params: { depth: 10 } } });
  assert.equal(t.message ?? null, null);
  const named = scene(t).steps[0]!.parts.filter((x) => x.includes("@"));
  assert.ok(named.length >= 2 && named.every((x) => x in scene(t).parts), "the step's pieces are there");
  const refused = run(t, { type: "setConstruction", refs: [stub], on: true });
  assert.match(refused.message ?? "", /a step in History is made from this figure/);
  assert.equal(isConstruction(part(refused, stub)), false, "nothing changed");
  assert.ok(named.every((x) => x in scene(refused).parts), "the step still has its figure");
  // (the same stub by a figure no step is made from is free to change, and one already construction can always be made ordinary again)
  const free = run(s, { type: "setConstruction", refs: [stub], on: true });
  assert.equal(free.message ?? null, null);
  assert.equal(isConstruction(part(free, stub)), true);
  assert.equal(faces(free).filter((f) => f.loop.some((x) => x.includes("@"))).length, 0, "the top side is whole again");
  // a stub drawn after the extrude was not there when the step named its sides: the step names whole sides, loses nothing, and the stub is free
  let u = run(run(createSession(kernel), r.command), { type: "addStep", step: { id: "s_900", type: "extrude", parts: r.lines as Ref[], params: { depth: 10 } } });
  const late = drawChain(scene(u), XY, [[20, 20, 0], [20, 30, 0]], false, { reuse: true });
  u = run(u, late.command);
  assert.equal(run(u, { type: "setConstruction", refs: [late.lines[0] as Ref], on: true }).message ?? null, null);
});

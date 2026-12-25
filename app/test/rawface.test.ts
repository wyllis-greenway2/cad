// A sketch straight on a body face (its name, `b/body/f@...`) is refused: the name is looked for in the last compile's body, so the shape depended on how often the model had compiled and a saved file could open
// differently. What is drawn on a face goes on a plane made on it (`planeForDrawing`).
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { worldRef, type Ref } from "../src/shared/ref.ts";
import { createSession, openSession, run, saveText, scene, type Session } from "../src/interaction/session.ts";
import { apply, ON_RAW_FACE, type Command } from "../src/operation/commands.ts";
import { drawCircle, drawRectangle } from "../src/operation/build.ts";
import { emptyScene, nextId } from "../src/operation/scene.ts";
import { materializeFigures } from "../src/operation/materialize.ts";
import { planeForDrawing } from "../src/interaction/tools.ts";
import { makeHolePoints, receiverStart } from "../src/interaction/addpart.ts";
import { onFace } from "./onface.ts";

/** What opening a file says: the command's own words tell how to draw, which cannot be done in a file that does not open. */
const NOT_OPENED = "this project cannot be opened: it has a sketch straight on a body face";

await kernel.init();
const XY = worldRef("XY");
const TOP = "b/body/f@0,0,1,10" as Ref;

function extrude(s: Session, parts: Ref[], params: Record<string, number | string>): Session {
  return run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "extrude", parts, params } });
}
function plate(): Session {
  let s = createSession(kernel);
  const r = drawRectangle(scene(s), XY, [0, 0, 0], [80, 40, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  return extrude(s, r.lines, { depth: 10 });
}
const volume = (s: Session): number => s.outcome.kernel!.volume!;
function sameReopened(s: Session): void {
  const r = openSession(kernel, saveText(s));
  assert.ok(r.ok, r.ok ? "" : r.error);
  assert.deepEqual(Object.keys(r.value.outcome.errors), Object.keys(s.outcome.errors));
  assert.ok(Math.abs(volume(r.value) - volume(s)) < 1e-6, `${volume(r.value)} vs ${volume(s)}`);
}
/** The saved text with every sketch on a plane made on a face put straight on `face`, as a file of the old form has it. */
function raw(s: Session, plane: Ref, face: Ref): { type: string; commands: Command[] } & Record<string, unknown> {
  return JSON.parse(saveText(s).replaceAll(`"plane":"${plane}"`, `"plane":"${face}"`));
}

test("every command that draws is refused on a face's name, alone or in a batch", () => {
  const corner: Command = { type: "addPart", part: { ref: "d/e_001.p0" as Ref, kind: "corner", origin: "drawn", plane: TOP, movable: true, at: [0, 0, 10] } };
  const commands: Command[] = [
    corner,
    { type: "batch", commands: [corner] },
    { type: "pattern", id: "r_001", kind: "linear", parts: [], plane: TOP, params: [] },
    { type: "gear", id: "g_001", plane: TOP, at: [0, 0, 10], spec: {} as never },
    { type: "planetary", id: "y_001", plane: TOP, at: [0, 0, 10], spec: {} as never },
    { type: "addText", record: { id: "t_001", plane: TOP, words: "A", font: "dejavu-sans", height: 5, at: [0, 0], angle: 0 } },
    { type: "addProjection", record: { id: "j_001", plane: TOP, curves: [] } as never },
  ];
  for (const c of commands) {
    const r = apply(emptyScene(), c);
    assert.ok(!r.ok && r.error === ON_RAW_FACE, `${c.type}: ${r.ok ? "applied" : r.error}`);
  }
});

test("a saved file that draws on a face's name does not open, also when the command is in a batch with a link", () => {
  const on = onFace(plate(), TOP);
  const c = drawCircle(scene(on.s), on.plane, [20, 20, 10], 4);
  const s = run(on.s, c.command);
  const file = raw(s, on.plane, TOP);
  const r = openSession(kernel, JSON.stringify(file));
  assert.ok(!r.ok && r.error === NOT_OPENED, r.ok ? "opened" : r.error);
  const i = file.commands.length - 1;
  file.commands[i] = { type: "batch", commands: [file.commands[i]!, { type: "linkRelation", id: "c_999", expr: "1" } as never] };
  const linked = openSession(kernel, JSON.stringify(file));
  assert.ok(!linked.ok && linked.error === NOT_OPENED, linked.ok ? "kept as a failed command" : linked.error);
});

test("bosses that cover the faces drawn on: the model reopens the same, and the old form of the file is refused", () => {
  let s = plate();
  const circle = (plane: Ref, at: [number, number, number], radius: number, params: Record<string, number | string>): void => {
    const c = drawCircle(scene(s), plane, at, radius);
    s = extrude(run(s, c.command), [c.circle], params);
  };
  const faced: [Ref, Ref][] = [];
  for (const [face, radius] of [["b/body/f@0,0,-1,0", 4], ["b/body/f@0,0,1,0", 2]] as [Ref, number][]) {
    const on = onFace(s, face);
    assert.notEqual(on.plane, face, `${face} is a face of the body`);
    s = on.s;
    faced.push([on.plane, face]);
    circle(on.plane, [0, 0, 0], radius, { depth: 8, mode: "new" });
  }
  circle(XY, [32, 20, 0], 2, { depth: 3, mode: "cut" });
  const later = [[32, 10, 3], [56, 20, 5], [44, 20, 2]].map(([x, y, r]) => { const c = drawCircle(scene(s), XY, [x!, y!, 0], r!); s = run(s, c.command); return c.circle; });
  [10, 9.5, 5].forEach((depth, i) => { s = extrude(s, [later[i]!], { depth, mode: "cut" }); });
  sameReopened(s);
  let text = saveText(s);
  for (const [plane, face] of faced) text = text.replaceAll(`"plane":"${plane}"`, `"plane":"${face}"`);
  const r = openSession(kernel, text);
  assert.ok(!r.ok && r.error === NOT_OPENED, r.ok ? "opened" : r.error);
});

test("points at the holes go on a plane made on the face, in one step of the history, and reopen", () => {
  const s0 = plate();
  const s = { ...s0, click: { ...s0.click, selection: [TOP] } };
  const r = makeHolePoints(s, receiverStart());
  assert.ok(r.ok, r.ok ? "" : r.error);
  assert.equal(r.value.history.cursor, s.history.cursor + 1);
  const points = Object.values(scene(r.value).parts).filter((p) => p.kind === "corner" && p.origin === "drawn" && p.ref.startsWith(r.value.click.selection[1]!.split(".")[0]!));
  assert.ok(points.length > 0 && points.every((p) => !p.plane!.startsWith("b/")));
  sameReopened(r.value);
});

test("a region of nothing but the body's edges is copied onto a plane made on the face", () => {
  const s = plate();
  const edges = Object.values(scene(s).parts).flatMap((p) => (p.kind === "line" && p.origin === "body" && [p.a, p.b].every((c) => (scene(s).parts[c] as unknown as { at: number[] }).at[2] === 10) ? [p.ref] : []));
  assert.equal(edges.length, 4);
  const copy = materializeFigures(scene(s), [{ outer: edges, holes: [] }], planeForDrawing)!;
  assert.ok(copy.commands.every((c) => c.type !== "addPart" || !c.part.plane?.startsWith("b/")));
  const made = extrude(run(s, { type: "batch", commands: copy.commands }), copy.figs[0]!.outer, { depth: 5 });
  assert.ok(Math.abs(volume(made) - 80 * 40 * 15) < 1e-6, `${volume(made)}`);
  sameReopened(made);
});

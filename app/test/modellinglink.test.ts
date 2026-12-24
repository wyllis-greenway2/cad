// The link, picking and the names in the lists, mended after the modelling session (`in_2991`, `docs/reviews/modelling_session_2026-12-17.md`) on the owner's word `in_3017`: rows 8 (a linked box's side
// writes its sketch), 18 (a wall's lock follows a typed size), 20 (the lit arrow wins over a corner behind it), 22 (a face wins over an unseen region of its own edges), 24 (the number on a round wall's
// arrow is the diameter, and nothing says R on a click), 25 (Fillet and Chamfer on a rim in two halves) and 28 (a cut of a figure drawn over a face stands under the sketch the person drew).
// Written to be run in a testing session; not run when written (`in_1773`). The numbers "seen" were read in scratch replays through the kernel when this was written, with the change and without it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { kernel } from "../src/compiler/kernel/index.ts";
import { createSession, openSession, run, scene } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import type { Command } from "../src/operation/commands.ts";
import type { Part } from "../src/operation/part.ts";
import type { Ref } from "../src/shared/ref.ts";
import { nextId } from "../src/operation/scene.ts";
import { drawRectangle, drawCircle } from "../src/operation/build.ts";
import { startOp, autoOp, opCommand } from "../src/interaction/operations.ts";
import type { Op } from "../src/interaction/operations.ts";
import { runOp } from "../src/interaction/runop.ts";
import { faceEdit, linkedSideHeld, sharedSideOf } from "../src/interaction/faceedit.ts";
import { linkCommand, sharedSideNote } from "../src/interaction/linkstate.ts";
import { roundCapabilities } from "../src/operation/roundcaps.ts";
import { sizeKinds } from "../src/interaction/options.ts";
import { candidatesAt } from "../src/interaction/picking.ts";
import { panelOf } from "../src/interaction/panels.ts";
import { annotationsFor } from "../src/interaction/annotations.ts";
import { acrossRound } from "../src/interaction/entry.ts";
import { createState, reduce } from "../src/interaction/controller.ts";
import type { AppState } from "../src/interaction/controller.ts";
import { frameOf } from "../src/interaction/frame.ts";
import { homeCamera, projector } from "../src/interaction/camera.ts";
import { gizmoOf } from "../src/interaction/control/handles.ts";
import { settings } from "../src/shared/settings.ts";

await kernel.init();

/** mm3 a body's volume may differ by from the one worked out by arithmetic: seen 0 to 4e-12 of 28 000 on these blocks. What is guarded against is thousands (a width that did not change, a pull stacked on a width that did). */
const BUILD_NOISE = 1e-3;
/** mm a side of a body's box may differ by from arithmetic: seen 0. What is guarded against is 10 mm (the side that went, and the one that must stay). */
const PLACE_NOISE = 1e-6;

type File = { format: string; version: number; base: unknown; commands: Command[]; cursor: number };
const read = (name: string): File => JSON.parse(readFileSync(new URL(`./fixtures/modelling-${name}-in_2991.cad.json`, import.meta.url), "utf8")) as File;
/** the model as it was after the first `n` things the person did */
const openAt = (file: File, n = file.commands.length): Session => (openSession(kernel, JSON.stringify({ ...file, commands: file.commands.slice(0, n), cursor: n })) as unknown as { value: Session }).value;
const vol = (s: Session): number => s.outcome.kernel!.volume!;
const box = (s: Session): number[] => [...s.outcome.kernel!.bbox!.min, ...s.outcome.kernel!.bbox!.max];
const near = (a: readonly number[], b: readonly number[], what: string): void => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]!) < PLACE_NOISE, `${what}: ${a.join(", ")} against ${b.join(", ")}`));
const planes = (s: Session) => (Object.values(scene(s).parts) as Part[]).filter((p): p is Extract<Part, { kind: "plane" }> => p.kind === "plane" && p.origin === "body");
const sideNamed = (s: Session, end: string) => planes(s).find((p) => p.stable?.endsWith(end))!;
const steps = (s: Session): string => scene(s).steps.map((x) => x.type).join(",");
const valueOfRelation = (s: Session, id: string): number | undefined => scene(s).relations.find((r) => r.id === id)?.value;
const pull = (s: Session, ref: Ref): Op => { const r = startOp(scene(s), [ref], "pushpull"); assert.ok(r.ok, r.ok ? "" : r.why); return (r as { op: Op }).op; };
const picked = (s: Session, refs: Ref[]): AppState => ({ ...createState(s), session: { ...s, click: { ...s.click, selection: refs } } });

// ---- row 8: the side of a box linked to its sketch ----
// the saved model: a block 60 x 40 x 10 with both lengths typed (locked, `r_013` 60 along X, `r_014` 40 along Y), linked by its fifth command; what comes after in the file is the fault as it was

test("a number typed on the side of a linked box is written to the sketch's locked length, the side that was pulled is the one that goes, and no pull is stacked (`in_3017`, row 8, `dec_sketch_body_link` rule 6)", () => {
  let s = openAt(read("linked-box-side"), 5);
  assert.equal(steps(s), "extrude");
  for (const [end, typed, rel, size, want] of [[":side:d/e_001.s1", "70", "r_013", 70, [-30, -20, 0, 40, 20, 10]], [":side:d/e_001.s3", "75", "r_013", 75, [-35, -20, 0, 40, 20, 10]], [":side:d/e_001.s2", "50", "r_014", 50, [-35, -20, 0, 40, 30, 10]]] as const) {
    const op = pull(s, sideNamed(s, end).ref);
    assert.equal(op.edit?.kind, "side", `${end}: the pull is the sketch's side`);
    const made = runOp(s, { ...op, typed, auto: false })!.session;
    assert.equal(made.message, null, `${end}: nothing is refused`);
    assert.equal(steps(made), "extrude", `${end}: no pull is stacked on the extrusion`);
    assert.equal(valueOfRelation(made, rel), size, `${end}: the sketch's length is the number typed, still locked`);
    assert.equal(scene(made).relations.find((r) => r.id === rel)?.locked, true);
    near(box(made), want, `${end}: the side that was pulled went, the others stayed`);
    s = made;
  }
  assert.ok(Math.abs(vol(s) - 75 * 50 * 10) < BUILD_NOISE, `the body is what the sketch says, 75 x 50 x 10: ${vol(s)}`);
  // the sketch changed afterwards: the body is as wide as the sketch says, not that and a pull more (it was 90 for a sketch of 80)
  const wider = run(s, { type: "setRelationValue", id: "r_013", value: 80, locked: true });
  const b = box(wider);
  assert.ok(Math.abs(b[3]! - b[0]! - 80) < PLACE_NOISE, `80 wide as the sketch says: ${b[3]! - b[0]!}`);
});

test("the arrow of a linked box's side with a locked length is refused, with the constraints that hold it to flash and the button to delete them: nothing is stacked and the sketch stays (`in_3017`, row 8; `in_208`, `in_665`)", () => {
  const s = openAt(read("linked-box-side"), 5);
  const out = runOp(s, { ...pull(s, sideNamed(s, ":side:d/e_001.s1").ref), value: 5, auto: false })!.session;
  assert.match(out.message ?? "", /that side cannot move/);
  assert.ok(out.conflict?.victims.includes("r_013"), "the locked length is among what holds it");
  assert.ok(out.conflict?.retry, "the button can delete them and make the pull");
  assert.equal(steps(out), "extrude");
  assert.equal(valueOfRelation(out, "r_013"), 60);
  near(box(out), [-30, -20, 0, 30, 20, 10], "the body is as it was");
});

test("a side of a linked body whose sketch line another linked body shares is pulled and moves both: the bar says so and offers Unlink (`in_3035`, row 8; the owner: \"okay to move both bodies if they are linked, it just needs a message saying its linked and offers to unlink\")", () => {
  // (a second linked extrusion of the same rectangle, down: each side line is the line of two bodies' steps; before `in_3035` this was refused)
  let s = openAt(read("linked-box-side"), 5);
  s = run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "extrude", parts: scene(s).steps[0]!.parts, params: { depth: -5 } } });
  assert.equal(s.message, null);
  const side = sideNamed(s, ":side:d/e_001.s1");
  assert.equal(linkedSideHeld(scene(s), side.ref), null, "not held: the line can be moved");
  const r = startOp(scene(s), [side.ref], "pushpull");
  assert.equal(r.ok, true, "the pull is made");
  assert.deepEqual(sharedSideOf(scene(s), faceEdit(scene(s), side.ref), side.stable), { step: "s_015", others: 1 });
  // (with the side the one thing selected, the bar says the other body changes too and has the Unlink button of that body's step)
  const notices = JSON.stringify(frameOf(picked(s, [side.ref]), { w: 800, h: 600 }).notices);
  assert.ok(notices.includes(sharedSideNote(1)), "the bar says it");
  assert.ok(notices.includes('"label":"Unlink from sketch"') && notices.includes('"id":"s_015"'), "and offers Unlink of that step");
  // the top is the step's depth, as before; an unlinked body's side is no side of the sketch
  assert.equal(linkedSideHeld(scene(s), planes(s).find((p) => p.stable === "x_s_015:end")!.ref), null);
  const free = openAt(read("linked-box-side"), 4);
  assert.equal(linkedSideHeld(scene(free), sideNamed(free, ":side:d/e_001.s1").ref), null);
  assert.equal(pull(free, sideNamed(free, ":side:d/e_001.s1").ref).edit, undefined, "not linked: the pull is a step of the body (`in_2036`)");
});

// ---- row 18: the lock a body keeps on its round wall ----
// the saved model: a cylinder of 30 with its diameter typed, linked and unlinked again, so the body has its own lock of 30 on the wall (`r_004`); the sixth command is the fault (the wall at 40, the lock at 30)

// (review of `in_3017`: the side was found by its plane over every linked extrusion, so the face of another body that merely lay in the same plane was taken for it)
/** the linked block of the file with a second block 20 x 20 x 10 of its own beside it, 20 mm along Y from `y0`, both +X sides at x = 30; `linked` is whether the second reads as linked (a file from before Link has no flag) */
const beside = (y0: number, linked: boolean): Session => {
  let s = openAt(read("linked-box-side"), 5);
  const r = drawRectangle(scene(s), "w/XY" as Ref, [10, y0, 0], [30, y0 + 20, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  return run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "extrude", parts: r.lines, params: { depth: 10, mode: "new", ...(linked ? {} : { linked: 0 }) } } });
};
/** the +X side of the second block: the side face at x = 30 that is not the first block's */
const otherSide = (s: Session) => planes(s).find((p) => /:side:/.test(p.stable ?? "") && !p.stable!.startsWith("x_s_015:") && Math.abs(p.at[0] - 30) < PLACE_NOISE && Math.abs(Math.abs(p.u[0]) + Math.abs(p.v[0])) < PLACE_NOISE)!;

test("the side of a body that is not linked is its own, though a linked body's side lies in the same plane: a typed size pulls that body and the linked body's sketch is not touched (`in_3017`, row 8, `dec_sketch_body_link` rule 2)", () => {
  const s = beside(20, false);
  const f = otherSide(s);
  assert.ok(f, "the second block has a side at x = 30");
  const op = pull(s, f.ref);
  assert.equal(op.edit, undefined, "the pull is a step of the body, not the other body's sketch side");
  const made = runOp(s, { ...op, typed: "35", auto: false })!.session;
  assert.equal(made.message, null);
  assert.equal(valueOfRelation(made, "r_013"), 60, "the linked block's locked length is as it was (it became 75)");
  assert.equal(steps(made), "extrude,extrude,pushPull", "the pull is a step of its own on the body that was clicked");
  assert.ok(Math.abs(vol(made) - (60 * 40 * 10 + 35 * 20 * 10)) < BUILD_NOISE, `the clicked block is 35 wide and the other as it was: ${vol(made)}`);
  // the arrow dragged: made, not refused over the other body's constraints
  const dragged = runOp(s, { ...op, value: 5, auto: false })!.session;
  assert.equal(dragged.message, null, "the drag is not refused");
  assert.equal(dragged.conflict ?? null, null, "no constraints of the other body's sketch are held up");
  assert.ok(Math.abs(vol(dragged) - (60 * 40 * 10 + 25 * 20 * 10)) < BUILD_NOISE, `${vol(dragged)}`);
});

test("two linked bodies of two sketches whose sides lie in one plane: each side writes its own sketch line, neither is refused as a side no single line can be moved for (`in_3017`, row 8)", () => {
  const s = beside(60, true);
  const mine = sideNamed(s, "x_s_015:side:d/e_001.s1"), other = otherSide(s);
  for (const f of [mine, other]) assert.equal(linkedSideHeld(scene(s), f.ref), null, `${f.stable}: the side has a line of its own to move`);
  const a = pull(s, mine.ref);
  assert.equal(a.edit?.kind, "side");
  const first = runOp(s, { ...a, typed: "25", auto: false })!.session;
  assert.equal(valueOfRelation(first, "r_013"), 25, "the first block's own length took the number");
  assert.equal(steps(first), "extrude,extrude");
  assert.ok(Math.abs(vol(first) - (25 * 40 * 10 + 20 * 20 * 10)) < BUILD_NOISE, `${vol(first)}`);
  const b = pull(s, other.ref);
  assert.equal(b.edit?.kind, "side");
  const second = runOp(s, { ...b, typed: "25", auto: false })!.session;
  assert.equal(valueOfRelation(second, "r_013"), 60, "the first block is as it was");
  assert.equal(steps(second), "extrude,extrude", "the second block's side moved its sketch line: no pull is stacked");
  assert.ok(Math.abs(vol(second) - (60 * 40 * 10 + 25 * 20 * 10)) < BUILD_NOISE, `${vol(second)}`);
});

test("a size typed on a round wall that the body keeps locked: the lock takes the new number in the same step, so Link is not refused over a lock that says another size than the wall has (`in_3017`, row 18, `dec_sketch_body_link` rules 6 and 14)", () => {
  let s = openAt(read("stale-lock"), 5);
  const wall = (): Ref => planes(s).find((p) => !!p.curved)!.ref;
  for (const [typed, size] of [["40", 40], ["36", 36]] as const) {
    const a = autoOp(scene(s), [wall()])!;
    const cmd = opCommand(scene(s), { ...a, typed, auto: false })!;
    assert.ok(cmd.type === "batch" && cmd.commands.some((c) => c.type === "setRelationValue" && c.id === "r_004" && c.value === size && c.locked === true), `${typed}: the lock's number goes with the pull`);
    const before = s.history.commands.length;
    s = runOp(s, { ...a, typed, auto: false })!.session;
    assert.equal(s.message, null);
    assert.equal(s.history.commands.length, before + 1, `${typed}: one step of the history, one undo`);
    assert.equal(valueOfRelation(s, "r_004"), size, `${typed}: the lock says what the wall is`);
    assert.ok(Math.abs(vol(s) - Math.PI * (size / 2) ** 2 * 20) < BUILD_NOISE, `${typed}: the wall is ${size} across: ${vol(s)}`);
  }
  // the sketch's circle made the same, and Link: merged without a word (it was refused: "linking would break the body's diameter lock (30 mm, the sketch's circle is 40 mm)")
  s = run(s, { type: "setRelationValue", id: "r_002", value: 36, locked: true });
  const link = linkCommand(scene(s), "s_003", true);
  assert.ok("cmd" in link, "why" in link ? link.why : "");
});

// ---- row 20: a lit arrow of the Mover and a corner of the body behind it ----

test("a click on the outer part of a Mover arrow where a corner of the body lies behind it keeps the arrow: the body stays selected and the corner is not picked (`in_3017`, row 20; `in_1950` still gives a vertex the click at the arrow's foot)", () => {
  const env = { w: 800, h: 600, now: 0 };
  let s = createSession(kernel);
  const r = drawRectangle(scene(s), "w/XY" as never, [-20, 35, 0], [-10, 45, 0], [1, 0, 0], [0, 1, 0]);
  s = run(s, r.command);
  s = run(s, { type: "addStep", step: { id: nextId(scene(s), "s"), type: "extrude", parts: r.lines, params: { depth: 6, linked: 0 } } });
  const body = (Object.values(scene(s).parts) as Part[]).find((p) => p.kind === "body")!;
  const corners = (Object.values(scene(s).parts) as Part[]).filter((p): p is Extract<Part, { kind: "corner" }> => p.kind === "corner" && p.origin === "body");
  // a view in which a corner of the block lies under the outer part of one of the Mover's arrows, well clear of the arrow's foot (the views are tried in a fixed order; seen: the Y arrow over the corner at -20, 45, 6)
  let found: { st: AppState; x: number; y: number; handle: string } | null = null;
  for (let az = -3; az < 3 && !found; az += 0.05) for (let el = 0.1; el < 1.4 && !found; el += 0.05) {
    const st: AppState = { ...picked(s, [body.ref]), cam: { ...homeCamera(), target: [-15, 40, 3], azimuth: az, elevation: el } };
    const g = gizmoOf(st);
    const project = projector(st.cam, env.w, env.h).project;
    for (const h of g?.handles ?? []) {
      if (h.kind !== "arrow" || h.points.length !== 2 || found) continue;
      const [a, b] = [project(h.points[0]!), project(h.points[1]!)];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (length < 3 * settings.gizmo.hitPx) continue;
      for (const c of corners) {
        const p = project(c.at);
        const along = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (length * length);
        const off = Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / length;
        if (along > 0.6 && along < 0.95 && off < 1 && Math.hypot(p[0] - a[0], p[1] - a[1]) > 3 * settings.gizmo.hitPx) { found = { st, x: p[0], y: p[1], handle: h.id }; break; }
      }
    }
  }
  assert.ok(found, "a view with a corner behind the outer part of an arrow");
  const lit = reduce(found.st, { type: "hover", x: found.x, y: found.y }, env);
  assert.equal(lit.gizmoHover, found.handle, "the arrow is what lights under the pointer");
  const after = reduce(found.st, { type: "click", x: found.x, y: found.y, count: 1, shift: false }, env);
  assert.deepEqual(after.session.click.selection, [body.ref], "the body is still what is selected: the corner behind the arrow did not take the click");
  assert.equal(after.handleSel, found.handle, "the arrow is taken");
});

// ---- row 22: a region of nothing but the body's edges, and the face it lies on ----
// the saved model: a block 60 x 20 x 10, a rectangle drawn across its top (seventh command) and cut through as a slot (eighth); the ninth is the fault (14 typed on the left half's top: 24 tall)

/** the pointer straight down on the top of the block at (x, 1): the surfaces under it, in the order a click takes them */
const under = (s: Session, x: number): Ref[] => {
  const pv = { x: 0, y: 0, ray: { o: [x, 1, 100], d: [0, 0, -1] }, straight: true, project: (p: readonly number[]) => [(p[0]! - x) * 10, (p[1]! - 1) * 10] };
  return candidatesAt(scene(s), pv as never, { pointTol: settings.pick.pointPx, lineTol: settings.pick.linePx }).map((c) => c.ref);
};
const edgesOnly = (s: Session, ref: Ref): boolean => { const f = scene(s).parts[ref]; return f?.kind === "face" && f.loop.every((r) => scene(s).parts[r]?.origin === "body"); };

test("a click on the top of one half of a slotted block takes the face: the region made of the face's own edges, which shows nothing, is the next click on the spot (`in_3017`, row 22, `dec_body_edge_pieces`)", () => {
  const slotted = openAt(read("region-over-face"), 7);
  // with nothing drawn left in view on that face, the region of its edges alone is put away with the used sketch (`in_3213`): only the face is under the pointer
  for (const x of [-15, 15]) assert.deepEqual(under(slotted, x).map((r) => [scene(slotted).parts[r]?.kind, scene(slotted).parts[r]?.origin]), [["plane", "body"]], `x ${x}`);
  // something drawn on the same plane, beside the block: the region is there again, and it must not take the click from the face
  const onPlane = scene(slotted).parts["d/p_016" as Ref];
  assert.equal(onPlane?.kind, "plane", "the sketch plane on the block's top");
  const cut = run(slotted, drawCircle(scene(slotted), "d/p_016" as Ref, [50, 0, 10], 2).command);
  for (const x of [-15, 15]) {
    const [first, second] = under(cut, x);
    assert.equal(scene(cut).parts[first!]?.kind, "plane", `x ${x}: the face of the body is first`);
    assert.equal(scene(cut).parts[first!]?.origin, "body");
    assert.ok(second && edgesOnly(cut, second), `x ${x}: the region of its edges is still there, second`);
    // what the first click now brings up is the push / pull of that face, whose number is the size of the body under it
    const a = autoOp(scene(cut), [first!])!;
    assert.equal(a.kind, "pushpull");
    assert.equal(a.dim?.base, 10, "the bubble starts at the 10 mm the half is tall, so 14 typed is 14 tall");
  }
  // before the cut the regions on the top are pieces of what the person drew, which is seen: a drawn region stays first
  const drawn = openAt(read("region-over-face"), 6);
  const [first] = under(drawn, -15);
  assert.equal(scene(drawn).parts[first!]?.kind, "face");
  assert.equal(edgesOnly(drawn, first!), false);
  // while a sketch is open the drawing is what is meant: the region is first, as before
  const pv = { x: 0, y: 0, ray: { o: [-15, 1, 100], d: [0, 0, -1] }, straight: true, project: (p: readonly number[]) => [(p[0]! + 15) * 10, (p[1]! - 1) * 10] };
  const sketching = candidatesAt(scene(cut), pv as never, { prefer: "drawn", pointTol: settings.pick.pointPx, lineTol: settings.pick.linePx });
  assert.ok(edgesOnly(cut, sketching[0]!.ref), "with a sketch open the region is first");
});

// ---- rows 24 and 25: the number on a round wall, and the bar of a rim ----

test("the wall of a turned cylinder says no R when it is clicked, and the number on the arrow of a round wall is its diameter whichever way its axis points (`in_3000`, `in_3017`, row 24)", () => {
  const s = openAt(read("radius-diameter"));
  const wall = planes(s).find((p) => p.rounded === "CYLINDRE" || !!p.curved || !!p.round)!;
  assert.ok(wall, "the cylinder's wall");
  assert.deepEqual(annotationsFor(scene(s), [wall.ref], null).filter((a) => a.symbol === "R" || a.kind === "radius"), [], "nothing is shown on the click");
  const op = pull(s, wall.ref);
  assert.ok(acrossRound(op), "the bubble of its arrow is named Diameter");
  assert.ok(Math.abs(op.dim!.base - 34) < PLACE_NOISE, `and starts at the diameter, 34: ${op.dim!.base}`);
  // (a tilted wall that still has its circle to change carries its axis as `roundAxis` and no `curved`: its number is the diameter too; it read "Size")
  assert.equal(acrossRound({ ...op, curved: undefined, rounded: true, roundAxis: { center: [0, 0, 0], dir: [0, 0.5, -0.866025] } } as Op), true);
  assert.equal(acrossRound({ ...op, curved: undefined, roundAxis: undefined } as Op), false, "a flat face's number is a size");
});

test("the rim of a cylinder that the kernel has as two half circles has Fillet and Chamfer on the bar (`in_3017`, row 25: \"I had a fillet and chamfered offered on cylinder rim last time I checked\")", () => {
  const s = openAt(read("rim-bar"));
  const half = (Object.values(scene(s).parts) as Part[]).find((p): p is Extract<Part, { kind: "line" }> => p.kind === "line" && p.origin === "body" && !!p.circle && !!p.twin && p.a !== p.b)!;
  assert.ok(half, "a rim in two halves");
  const both = [half.ref, half.twin!]; // (a click on one half brings its twin: `control/pointer.ts`)
  const caps = roundCapabilities(scene(s), both);
  assert.ok(caps.ok);
  assert.equal(caps.ok && caps.caps.kinds, true, "the kind can be chosen");
  assert.equal(caps.ok && caps.caps.vary, false, "a size that changes round it stays with a rim of one closed edge");
  assert.deepEqual(sizeKinds(picked(s, both))?.map((k) => k.id), ["fillet", "chamfer"]);
  // one half alone, were it ever selected so, is no whole rim
  const one = roundCapabilities(scene(s), [half.ref]);
  assert.equal(one.ok && one.caps.kinds, false);
});

// ---- row 28: the sketch a cut of a figure drawn over a face stands under ----
// the saved model: a filleted block, a rectangle drawn on its end face reaching over the edge (seventh command, the person's Sketch 2), and the part on the face cut (eighth): that step's figure was a "Sketch 3"

test("the part of a drawn rectangle that lies on a face, cut: the figure the step keeps is of the sketch the person drew, so History lists the cut under Sketch 2 and no Sketch 3 nobody drew (`in_3017`, row 28, `dec_body_edge_pieces`)", () => {
  const file = read("sketch-rows");
  const labels = (s: Session): string[] => panelOf("history", scene(s), [], s.outcome.errors, null, s.history)!.rows.map((r) => r.label);
  assert.ok(labels(openAt(file)).includes("Sketch 3"), "the saved model keeps what it was made with");
  const s0 = { ...openAt(file, 7), sketchNow: null }; // (the sketch was left before the cut: none is open)
  const region = (Object.values(scene(s0).parts) as Part[]).find((p): p is Extract<Part, { kind: "face" }> => p.kind === "face" && p.plane === "d/p_017" && !!p.pieces && p.loop.length === 5)!;
  assert.ok(region, "the part of the rectangle on the face");
  const r = startOp(scene(s0), [region.ref], "extrude");
  assert.ok(r.ok);
  const made = runOp(s0, { ...(r as { op: Op }).op, typed: "-10", auto: false })!.session;
  assert.equal(made.message, null);
  const step = scene(made).steps.at(-1)!;
  assert.equal(step.type, "extrude");
  assert.deepEqual([...new Set(step.parts.map((p) => scene(made).parts[p]?.sketch))], ["k_002"], "its figure is of the person's sketch");
  assert.deepEqual(labels(made), ["Sketch 1", "Body 1 · Extrude 10 mm", "Fillet 3 mm", "Sketch 2", "Extrude 10 mm"]);
  assert.ok(Math.abs(vol(made) - vol(openAt(file))) < BUILD_NOISE, "the body is the one the saved model has");
});

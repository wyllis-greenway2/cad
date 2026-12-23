// A dimmed item of the menu can be pressed (`in_951`): it says what to select, the menu steps aside, and it runs by itself once that is selected; Esc gives it up. An operation chosen with nothing selected waits and says what it needs.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { createSession, run, scene } from "../src/interaction/session.ts";
import { createState, reduce } from "../src/interaction/controller.ts";
import type { AppState } from "../src/interaction/controller.ts";
import { homeCamera, lookStraight, projector } from "../src/interaction/camera.ts";
import { frameOf } from "../src/interaction/frame.ts";
import type { Vec3 } from "../src/math/vec.ts";

await kernel.init();
const env = { w: 900, h: 700, now: 0 };
const at = (ref: string, p: Vec3) => ({ type: "addPart", part: { origin: "drawn", plane: "w/XY", movable: true, ref, kind: "corner", at: p } }) as never;
const session = run(createSession(kernel), { type: "batch", commands: [at("d/e_001.p0", [0, 0, 0]), at("d/e_001.p1", [20, 5, 0]), { type: "addPart", part: { origin: "drawn", plane: "w/XY", movable: true, ref: "d/e_001.s0", kind: "line", a: "d/e_001.p0", b: "d/e_001.p1" } } as never] });
const start = (): AppState => ({ ...createState(session), cam: { ...lookStraight(homeCamera(), [0, 0, 1], [1, 0, 0]), target: [10, 2.5, 0], distance: 60 } });
const px = (st: AppState, p: Vec3) => projector(st.cam, env.w, env.h).project(p);
const click = (st: AppState, p: Vec3) => reduce(st, { type: "click", x: px(st, p)[0], y: px(st, p)[1], count: 1, shift: false }, env);
const flat = (items: readonly { id: string; enabled: boolean; why: string | null; children?: readonly unknown[] }[]): { id: string; enabled: boolean; why: string | null }[] => items.flatMap((i) => [i, ...(i.children ? flat(i.children as never) : [])]);

test("Horizontal is dimmed with nothing selected; pressed, it asks for a line and takes its parts by clicks, and clicking the line makes the line horizontal by itself (`in_951`, `in_2691`)", () => {
  let st = start();
  st = reduce(st, { type: "menu", x: 300, y: 300 }, env);
  const item = flat(st.menu!.items as never).find((i) => i.id === "c:horizontal");
  assert.ok(item && !item.enabled && /^select a line/.test(item.why ?? ""), `${item?.why}`);
  st = reduce(st, { type: "runAction", id: "why:c:horizontal" }, env);
  assert.equal(st.awaiting?.id, "c:horizontal");
  assert.equal(st.menu, null, "the menu steps aside");
  assert.equal(st.awaiting?.adds, true, "a constraint of the ring takes its parts by clicks, one after another (`in_2691` question 6 a)");
  assert.equal(st.session.message, "Horizontal: Click what it is for, one thing after another (Esc to leave)", "the bar says how its parts are given; what to select is said once, by the bubble (`in_2691` question 6 a; it was \"...: click it\")");
  assert.match(frameOf(st, env).confirm?.text ?? "", /^Select a line, two points, or a face or an axis of a body first/, "the bubble says what to select");
  st = click(st, [10, 2.5, 0]);
  assert.equal(st.awaiting, null, "it was run");
  assert.ok(scene(st.session).relations.some((r) => r.kind === "horizontal"), "the line is held horizontal");
});

test("Esc gives up what an item waits for; an item whose reason is not a selection is only explained", () => {
  let st = start();
  st = reduce(st, { type: "menu", x: 300, y: 300 }, env);
  st = reduce(st, { type: "runAction", id: "why:c:horizontal" }, env);
  assert.ok(st.awaiting);
  st = reduce(st, { type: "escape" }, env);
  assert.equal(st.awaiting, null);
  st = reduce(st, { type: "menu", x: 300, y: 300 }, env);
  // (in_1600 took undo and redo off the menu: Paste, dimmed because nothing is copied, is the item whose reason is not a selection)
  const redo = flat(st.menu!.items as never).find((i) => i.id === "clipboard:paste");
  assert.ok(redo && !redo.enabled);
  const said = reduce(st, { type: "runAction", id: "why:clipboard:paste" }, env);
  assert.equal(said.awaiting, null, "nothing to select");
  assert.equal(said.menu, null, "the menu steps aside, so the reason can be read (`in_3176`)");
  assert.match(said.session.message ?? "", /nothing is copied/);
});

test("a dimmed item that needs a selection: the menu steps aside and the bar says what to select, once (`in_3176`)", () => {
  let st = start();
  st = reduce(st, { type: "menu", x: 300, y: 300 }, env);
  st = reduce(st, { type: "runAction", id: "why:delete" }, env);
  assert.equal(st.menu, null);
  assert.equal(st.awaiting?.id, "delete");
  assert.equal(st.session.message, null);
  assert.equal(frameOf(st, env).confirm?.text, "Select something to delete, or right click on it (Esc to leave)");
});

test("an operation chosen with nothing selected says what it needs, not 'what it needs'", () => {
  // (in_2664 gave loft and sweep their own picking hint: they say their own text; any other operation says its reason, which starts with "Select ")
  let st = start();
  st = reduce(st, { type: "begin", name: "extrude" }, env);
  assert.ok(st.picking?.why, "it knows what is missing");
  const text = frameOf(st, env).confirm?.text ?? "";
  assert.ok(/^Select /.test(text), text);
  assert.notEqual(text, "Click what it needs");
  const lo = reduce(start(), { type: "begin", name: "loft" }, env);
  assert.ok(lo.picking?.why, "loft knows what is missing");
  assert.equal(frameOf(lo, env).confirm?.text, "Loft: click the closed sketches to join, in the order they are to be joined (Esc to leave)");
});

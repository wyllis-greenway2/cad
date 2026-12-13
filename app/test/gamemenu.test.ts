// Game mode's menu (`in_467`): the wheel opens it and goes round it, and while it is open the view is fixed and the mouse turns its selection.
import test from "node:test";
import assert from "node:assert/strict";
import { createRecognizer } from "../src/interaction/recognizer.ts";
import type { RawInput, Intent } from "../src/shared/input.ts";

const mods = { shift: false, ctrl: false, alt: false };
const key = (k: string, down: boolean, t: number): RawInput => ({ kind: "key", key: k, down, mods, t });
const wheel = (dy: number, t: number): RawInput => ({ kind: "wheel", x: 100, y: 100, dx: 0, dy, unit: 0, wheelDeltaY: -dy, mods, t } as unknown as RawInput);
const move = (dx: number, dy: number, t: number): RawInput => ({ kind: "move", device: "mouse", id: 1, x: 400, y: 300, dx, dy, button: 0, mods, t } as unknown as RawInput);
const ticks = (from: number, n: number): RawInput[] => Array.from({ length: n }, (_, i) => ({ kind: "tick", t: from + (i + 1) * 16 }) as RawInput);
const run = (rec: ReturnType<typeof createRecognizer>, xs: RawInput[]): Intent[] => xs.flatMap((e) => rec.feed(e));
const enter = (rec: ReturnType<typeof createRecognizer>): void => { run(rec, [{ kind: "game", on: true, t: 0 }]); }; // (the platform says when game mode begins: Space held, `dec_game_mode_hold_space`, `in_2698`)

test("the wheel zooms in game mode as it does outside it (it no longer steps the menu, `in_469`)", () => {
  const rec = createRecognizer();
  enter(rec);
  assert.ok(run(rec, [wheel(120, 10)]).some((i) => i.type === "zoom"));
});

test("W A S D do not begin game mode (it was `in_469`); they walk only while it is on, with Shift held too, and Ctrl+S is not a walk (`in_2696`, `in_2698`)", () => {
  const out = createRecognizer();
  const idle = run(out, [key("w", true, 0), ...ticks(0, 12)]);
  assert.equal(out.game, false, "W does not begin it");
  assert.ok(!idle.some((i) => i.type === "walk"), "and does not walk outside it");
  const rec = createRecognizer();
  enter(rec);
  const is = run(rec, [key("w", true, 0), ...ticks(0, 12)]);
  assert.ok(is.some((i) => i.type === "walk"), "in game mode the view walks");
  const rec1 = createRecognizer();
  enter(rec1);
  const shifted = run(rec1, [{ ...key("W", true, 0), mods: { shift: true, ctrl: false, alt: false } } as RawInput, ...ticks(0, 12)]);
  assert.ok(shifted.some((i) => i.type === "walk"), "Shift held (a selection being added to) does not stop it flying");
  const rec2 = createRecognizer();
  enter(rec2);
  const none = run(rec2, [{ ...key("s", true, 0), mods: { shift: false, ctrl: true, alt: false } } as RawInput, ...ticks(0, 12)]);
  assert.ok(!none.some((i) => i.type === "walk"), "Ctrl+S is not a walk");
});

test("with the menu open the mouse turns the menu's selection and does not swivel the view, and the keys do not walk it", () => {
  const rec = createRecognizer();
  enter(rec);
  rec.setMenu(true);
  const is = run(rec, [key("w", true, 30), move(12, 3, 31), ...ticks(31, 20)]);
  assert.ok(is.some((i) => i.type === "menuTurn"), "the mouse turns the menu");
  assert.ok(!is.some((i) => i.type === "swivel" || i.type === "walk"), "the view is fixed");
  rec.setMenu(false);
  const after = run(rec, [move(30, 0, 500), ...ticks(500, 20)]);
  assert.ok(after.some((i) => i.type === "swivel"), "with the menu shut the mouse turns the view again");
});

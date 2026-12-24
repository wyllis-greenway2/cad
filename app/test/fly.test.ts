// Game mode (`in_300`, `in_302`; `dec_game_mode_hold_space`, `in_2696`, `in_2698`): the platform says when it begins and ends, by a `game` record (Space held or let go, Esc, a window that lost focus); no key begins or ends it in the recogniser.
// While it is on W A S D move the view and the pointer, with no key held, turns it about the eye; both are smoothed over the ticks. Brought up to date for that in `in_2702`.
import test from "node:test";
import assert from "node:assert/strict";
import { settings } from "../src/shared/settings.ts";
import { createRecognizer } from "../src/interaction/recognizer.ts";
import { createState, reduce } from "../src/interaction/controller.ts";
import { createSession } from "../src/interaction/session.ts";
import { kernel } from "../src/compiler/kernel/index.ts";
import { basis, position, homeCamera } from "../src/interaction/camera.ts";
import type { RawInput, Intent } from "../src/shared/input.ts";

await kernel.init();
const env = { w: 800, h: 600, now: 0 };
const mods = { shift: false, ctrl: false, alt: false };
const key = (k: string, down: boolean, t: number): RawInput => ({ kind: "key", key: k, down, mods, t });
const move = (x: number, y: number, t: number): RawInput => ({ kind: "move", device: "mouse", id: 1, x, y, button: 0, mods, t } as unknown as RawInput);
const press = (kind: "down" | "up", t: number): RawInput => ({ kind, device: "mouse", id: 1, x: 100, y: 100, button: 0, mods, t } as unknown as RawInput);
const game = (on: boolean, t: number): RawInput => ({ kind: "game", on, t }); // (what the platform sends when game mode begins or ends, `dec_game_mode_hold_space`)
const enter = (t = 0): RawInput[] => [game(true, t)];
const ticks = (from: number, n: number): RawInput[] => Array.from({ length: n }, (_, i) => ({ kind: "tick", t: from + (i + 1) * 16 }) as RawInput);
const run = (rec: ReturnType<typeof createRecognizer>, inputs: RawInput[]): Intent[] => inputs.flatMap((e) => rec.feed(e));
const apply = (intents: Intent[]) => intents.reduce((st, i) => reduce(st, i, env), { ...createState(createSession(kernel)), cam: homeCamera() });
const walks = (is: Intent[]) => is.filter((i): i is Extract<Intent, { type: "walk" }> => i.type === "walk");
const swivels = (is: Intent[]) => is.filter((i): i is Extract<Intent, { type: "swivel" }> => i.type === "swivel");

test("in game mode W moves the view forward and eases up to speed, then eases down after it is let go; D goes right (`in_300`, `in_302`, `in_2698`)", () => {
  const rec = createRecognizer();
  const held = run(rec, [...enter(), key("w", true, 0), ...ticks(0, 20)]);
  const f = walks(held).map((w) => w.forward);
  assert.ok(f.length > 10 && f[0]! < f[f.length - 1]! && f[0]! < 0.2, "it starts gently and gains speed");
  assert.ok(f[f.length - 1]! > 0.8, "and nearly reaches full speed in a third of a second");
  const after = run(rec, [key("w", false, 320), ...ticks(320, 30)]);
  const g = walks(after).map((w) => w.forward);
  assert.ok(g.length > 3 && g[0]! > g[g.length - 1]!, "it eases down rather than stopping dead");
  const st = apply(held);
  const c0 = homeCamera();
  const fw = basis(c0).forward;
  assert.ok([0, 1, 2].reduce((a, k) => a + (st.cam.target[k]! - c0.target[k]!) * fw[k]!, 0) > 1, "it went the way the view looks");
  const right = apply(run(createRecognizer(), [...enter(-10), key("d", true, 0), ...ticks(0, 10)]));
  const r = basis(c0).right;
  assert.ok([0, 1, 2].reduce((a, k) => a + (right.cam.target[k]! - c0.target[k]!) * r[k]!, 0) > 0.3, "D goes to the right");
});

test("game mode stays on after the key is let go: the pointer goes on turning the view about the eye, smoothly, until a click (`in_302`)", () => {
  const rec = createRecognizer();
  run(rec, [move(100, 100, 0), ...enter(1), key("w", true, 3), key("w", false, 4)]); // (game mode, begun by the platform)
  const turned = run(rec, [move(180, 100, 3), ...ticks(3, 12)]);
  const sw = swivels(turned);
  assert.ok(sw.length > 4, "the movement is let out over several ticks, not at once");
  assert.ok(sw[0]!.dx > sw[sw.length - 1]!.dx, "most of it first, then less and less");
  assert.ok(Math.abs(sw.reduce((a, s) => a + s.dx, 0) - 80 * settings.input.flyLookScale) < 3, "all of the pointer's movement comes out, less sensitive than 1:1");
  const st = apply(sw);
  const c0 = homeCamera();
  const [e0, e1] = [position(c0), position(st.cam)];
  assert.ok(Math.hypot(e0[0] - e1[0], e0[1] - e1[1], e0[2] - e1[2]) < 1e-6, "the eye did not move");
  const [f0, f1] = [basis(c0), basis(st.cam)];
  assert.ok(f1.forward[0] * f0.right[0] + f1.forward[1] * f0.right[1] + f1.forward[2] * f0.right[2] > 0.05, "turned to the right");
  // a click does not end it
  run(rec, [press("down", 400), press("up", 410)]);
  assert.ok(swivels(run(rec, [move(300, 100, 420), ...ticks(420, 6)])).length > 0, "still turning after a click");
});

test("the pointer held at the middle: the mouse's movement (dx, dy) turns the view, with the hover at the middle; a click is a click at the middle; it stays on until the platform ends it, and no key of the recogniser's ends or begins it (`in_304`, `in_383`, `in_391`, `in_2698`)", () => {
  const rec = createRecognizer();
  const held = (dx: number, dy: number, t: number): RawInput => ({ kind: "move", device: "mouse", id: 1, x: 400, y: 300, dx, dy, button: 0, mods, t } as unknown as RawInput);
  const a = run(rec, [...enter(), key("w", true, 0), key("w", false, 100), held(0, 0, 101), held(60, 0, 110)]);
  assert.ok(a.some((i) => i.type === "hover" && i.x === 400 && i.y === 300), "hovering at the middle");
  const turned = swivels(run(rec, ticks(110, 10)));
  assert.ok(Math.abs(turned.reduce((x, s) => x + s.dx, 0) - 60 * settings.input.flyLookScale) < 3, "the movement turns the view, however far the mouse went");
  assert.ok(run(rec, ticks(280, 5)).some((i) => i.type === "hover" && i.x === 400), "the view moving under the pointer: it hovers again at the middle");
  // no time limit: it stays on with no key down until the platform says it is over
  run(rec, [{ kind: "tick", t: 60000 } as RawInput]);
  assert.equal(rec.game, true, "no timed exit (`in_383`)");
  run(rec, [game(false, 61000)]);
  assert.equal(rec.game, false, "the platform's record ends it (Space let go, `in_2698`)");
  assert.equal(swivels(run(rec, [held(50, 0, 62000), ...ticks(62000, 5)])).length, 0, "the mouse no longer turns the view");
  run(rec, enter(63000));
  run(rec, [{ kind: "down", device: "mouse", id: 1, x: 100, y: 100, button: 2, mods, t: 63100 } as unknown as RawInput]);
  assert.equal(rec.game, true, "a right click no longer ends it (`in_391`)");
  run(rec, [{ kind: "up", device: "mouse", id: 1, x: 100, y: 100, button: 2, mods, t: 63200 } as unknown as RawInput]);
  // Esc: the key gives nothing while flying and the recogniser stays in the mode; it is the platform that ends it, by its record
  assert.deepEqual(run(rec, [key("Escape", true, 63300)]), [], "Esc while flying is not passed on as a cancel");
  assert.equal(rec.game, true, "the key alone does not end it here: the platform does (`dec_game_mode_hold_space`)");
  run(rec, [game(false, 63310)]);
  assert.equal(rec.game, false);
  run(rec, [game(false, 63320)]);
  assert.equal(rec.game, false, "told twice that it is over: still over");
});

test("no key begins game mode in the recogniser: without the platform's record W A S D and Space do not walk, and Space held with a drag is no game mode (`in_2696`, `in_2698`; it was `in_469`)", () => {
  for (const k of ["w", "a", "s", "d"]) {
    const rec = createRecognizer();
    const is = run(rec, [key(k, true, 0), ...ticks(0, 12), key(k, false, 200), ...ticks(200, 6)]);
    assert.equal(rec.game, false, `${k} does not begin it`);
    assert.equal(walks(is).length, 0, `${k} does not move the view outside game mode`);
  }
  const rec2 = createRecognizer();
  const tapped = run(rec2, [key(" ", true, 0), key(" ", false, 1), key("w", true, 2), ...ticks(2, 12)]);
  assert.equal(rec2.game, false, "a Space key record is not the switch: whether Space begins it is the platform's to say");
  assert.equal(walks(tapped).length, 0);
  const rec3 = createRecognizer();
  run(rec3, [key(" ", true, 10), press("down", 20), press("up", 30), key(" ", false, 40)]);
  assert.equal(rec3.game, false);
  // a key that was down before the mode began does not fly it: only a press made while it is on does
  const rec4 = createRecognizer();
  assert.equal(walks(run(rec4, [key("w", true, 0), ...enter(10), ...ticks(10, 12)])).length, 0, "W held from before the mode began is not a flying key down");
  assert.ok(walks(run(rec4, [key("w", true, 300), ...ticks(300, 12)])).length > 0, "pressed while it is on, it walks");
});

test("the wheel zooms in game mode as it does outside it (`in_469`)", () => {
  const rec = createRecognizer();
  run(rec, enter());
  const wheel = { kind: "wheel", x: 100, y: 100, dx: 0, dy: 120, unit: 0, wheelDeltaY: -120, mods, t: 10 } as unknown as RawInput;
  assert.ok(run(rec, [wheel]).some((i) => i.type === "zoom"));
});

test("in game mode W walks with Shift held too, and Ctrl+S is not a walk (`in_2696`, `in_2698`)", () => {
  const rec = createRecognizer();
  run(rec, enter());
  const shifted = run(rec, [{ ...key("W", true, 0), mods: { shift: true, ctrl: false, alt: false } } as RawInput, ...ticks(0, 12)]);
  assert.ok(walks(shifted).length > 0, "Shift held (a selection being added to) does not stop it flying");
  const rec2 = createRecognizer();
  run(rec2, enter());
  const none = run(rec2, [{ ...key("s", true, 0), mods: { shift: false, ctrl: true, alt: false } } as RawInput, ...ticks(0, 12)]);
  assert.equal(walks(none).length, 0, "Ctrl+S is not a walk");
});

test("with a menu open in game mode the mouse turns the menu's selection and does not swivel the view, and the keys do not walk it (`in_467`)", () => {
  const rec = createRecognizer();
  const held = (dx: number, dy: number, t: number): RawInput => ({ kind: "move", device: "mouse", id: 1, x: 400, y: 300, dx, dy, button: 0, mods, t } as unknown as RawInput);
  run(rec, enter());
  rec.setMenu(true);
  const is = run(rec, [key("w", true, 30), held(12, 3, 31), ...ticks(31, 20)]);
  assert.ok(is.some((i) => i.type === "menuTurn"), "the mouse turns the menu");
  assert.ok(!is.some((i) => i.type === "swivel" || i.type === "walk"), "the view is fixed");
  rec.setMenu(false);
  const after = run(rec, [held(30, 0, 500), ...ticks(500, 20)]);
  assert.ok(swivels(after).length > 0, "with the menu shut the mouse turns the view again");
});

test("with no key pressed the pointer only hovers", () => {
  const rec = createRecognizer();
  const intents = run(rec, [move(100, 100, 0), move(140, 100, 2), ...ticks(2, 5)]);
  assert.ok(intents.every((i) => i.type === "hover"));
});

test("game mode ended (Esc, Space let go: the platform's record) ends at once: the pointer no longer turns the view, and a flying key still down walks no further than its easing to rest (`in_2698`)", () => {
  const rec = createRecognizer();
  run(rec, [move(100, 100, 0), ...enter(1), key("w", true, 2), move(160, 100, 3), ...ticks(3, 2)]);
  const after = run(rec, [game(false, 40), move(220, 100, 41), move(280, 100, 42), ...ticks(42, 100)]);
  assert.equal(rec.game, false);
  assert.equal(swivels(after).length, 0, "what was left of the pointer's movement is dropped, and its moves turn nothing");
  const w = walks(after).map((x) => x.forward);
  assert.ok(w.length > 0 && w.every((f, i) => i === 0 || f < w[i - 1]!), "the walk eases down to rest, it does not carry on");
  assert.equal(walks(run(rec, ticks(1700, 10))).length, 0, "W still held does not move the view once the mode is over");
});

test("in game mode a drag goes on while the view follows the mouse: drag moves are made at the crosshair, the release ends the drag and is no click, Alt frees the pointer for the bubbles (`in_391`)", () => {
  const rec = createRecognizer();
  const held = (dx: number, dy: number, t: number): RawInput => ({ kind: "move", device: "mouse", id: 1, x: 400, y: 300, dx, dy, button: 0, mods, t } as unknown as RawInput);
  run(rec, enter());
  run(rec, [held(0, 0, 10)]);
  run(rec, [{ kind: "down", device: "mouse", id: 1, x: 400, y: 300, button: 0, mods, t: 20 } as unknown as RawInput]);
  const moved = run(rec, [held(30, 0, 30), held(30, 0, 40), ...ticks(40, 6)]);
  assert.ok(swivels(moved).length > 0, "the view turns with the mouse while the button is down");
  assert.ok(moved.some((i) => i.type === "orbit" && i.x === 400 && i.y === 300), "the drag is worked at the crosshair");
  const up = run(rec, [{ kind: "up", device: "mouse", id: 1, x: 400, y: 300, button: 0, mods, t: 400 } as unknown as RawInput]);
  assert.deepEqual(up.map((i) => i.type), ["dragEnd"], "the release ends the drag and is not a click");
  // a plain click at the crosshair is still a click
  run(rec, [{ kind: "down", device: "mouse", id: 1, x: 400, y: 300, button: 0, mods, t: 500 } as unknown as RawInput]);
  assert.ok(run(rec, [{ kind: "up", device: "mouse", id: 1, x: 400, y: 300, button: 0, mods, t: 510 } as unknown as RawInput]).some((i) => i.type === "click"));
  // Alt: the pointer is free, the mouse's moves are ordinary
  run(rec, ticks(520, 80)); // (what was left to turn is let out first)
  run(rec, [key("Alt", true, 2000)]);
  assert.equal(swivels(run(rec, [{ kind: "move", device: "mouse", id: 1, x: 100, y: 100, button: 0, mods, t: 2010 } as unknown as RawInput, ...ticks(2010, 4)])).length, 0, "with Alt the view does not turn");
  run(rec, [key("Alt", false, 2100)]);
});

test("D is two things, each in its own time: Dimension while game mode is off, Fly right while it is on; a key that is another action's too flies in game mode and is nothing else there (`in_2702`, `dec_game_mode_hold_space` point 8)", () => {
  assert.deepEqual(settings.input.keys.dimension, ["d"]);
  assert.deepEqual(settings.input.keys.flyRight, ["d"]);
  // outside game mode: the tool begins, and the view does not move
  const out = createRecognizer();
  const idle = run(out, [key("d", true, 0), ...ticks(0, 12), key("d", false, 200)]);
  assert.deepEqual(idle.filter((i) => i.type !== "hover"), [{ type: "begin", name: "dimension" }], "one press, one Dimension, nothing on its release");
  assert.equal(out.game, false);
  // in game mode: the view goes right, and no tool begins
  const rec = createRecognizer();
  assert.deepEqual(run(rec, [...enter(), key("d", true, 1)]), [], "the press itself gives nothing");
  const flown = run(rec, ticks(1, 12));
  assert.equal(flown.filter((i) => i.type === "begin").length, 0, "Dimension does not begin in game mode");
  const w = walks(flown);
  assert.ok(w.length > 5 && w.every((x) => x.right > 0 && x.forward === 0), "D goes to the right, and only to the right");
  assert.deepEqual(run(rec, [key("d", false, 300)]), [], "its release gives nothing either");
  // the same for a key the person set on both sides: W as Line's second key
  const input = { ...settings.input, keys: { ...settings.input.keys, toolLine: ["l", "w"] } };
  assert.deepEqual(run(createRecognizer({ input }), [key("w", true, 0)]), [{ type: "begin", name: "line" }]);
  const both = createRecognizer({ input });
  const fwd = run(both, [...enter(), key("w", true, 1), ...ticks(1, 12)]);
  assert.ok(walks(fwd).length > 5 && walks(fwd).every((x) => x.forward > 0) && !fwd.some((i) => i.type === "begin"), "W flies forward in game mode and begins no line");
  // a flying with no key (the person took it off): D in game mode does not fly
  const off = createRecognizer({ input: { ...settings.input, keys: { ...settings.input.keys, flyRight: [] } } });
  assert.equal(walks(run(off, [...enter(), key("d", true, 1), ...ticks(1, 12)])).length, 0, "Fly right has no key: D does not move the view");
});

test("a flying key still down when game mode ends does not begin its other action from the keyboard's repeats: only a new press does (`in_2702`; Space let go a moment before D would open Dimension)", () => {
  const gap = settings.input.keyRepeatGapMs;
  const rec = createRecognizer();
  run(rec, [...enter(), key("d", true, 10), ...ticks(10, 6)]);
  run(rec, [game(false, 200)]);
  // the keyboard goes on repeating D: each is nothing
  const repeats = run(rec, [key("d", true, 230), key("d", true, 260), key("D", true, 290), key("d", true, 290 + gap)]);
  assert.deepEqual(repeats, [], "the repeats of the held key begin nothing, however long it is held");
  assert.deepEqual(run(rec, [key("d", false, 300 + gap)]), [], "let go");
  assert.deepEqual(run(rec, [key("d", true, 400 + gap)]), [{ type: "begin", name: "dimension" }], "pressed again, it is Dimension");
  // a key that was not flying is not held back: Space let go, then D pressed
  const fresh = createRecognizer();
  run(fresh, [...enter(), key("w", true, 10), key("w", false, 50), game(false, 200)]);
  assert.deepEqual(run(fresh, [key("d", true, 210)]), [{ type: "begin", name: "dimension" }], "D was not down when the mode ended: its press is a press");
  // the release was never seen (the window lost focus): a press later than any repeat would come is a new press
  const lost = createRecognizer();
  run(lost, [...enter(), key("d", true, 10), game(false, 200)]);
  assert.deepEqual(run(lost, [key("d", true, 201 + gap)]), [{ type: "begin", name: "dimension" }], "long after, with no repeats between: a new press");
  // game mode begun again with the key still down: nothing is carried over once it ends with the key up
  const again = createRecognizer();
  run(again, [...enter(), key("d", true, 10), game(false, 200), key("d", true, 230), game(true, 240), key("d", false, 250), game(false, 260)]);
  assert.deepEqual(run(again, [key("d", true, 270)]), [{ type: "begin", name: "dimension" }]);
});

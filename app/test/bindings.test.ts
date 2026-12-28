// The one list of controls (`dec_controls_one_list`, `in_3475`): for every preset, scrolling setting and hand, each control the list shows, made as raw input, does the action it is shown for.
// Written to be run in a testing session.
import test from "node:test";
import assert from "node:assert/strict";
import type { Intent, RawInput, Mods } from "../src/shared/input.ts";
import { settings } from "../src/shared/settings.ts";
import { createRecognizer } from "../src/interaction/recognizer.ts";
import { PRESETS } from "../src/interaction/presets.ts";
import { presetKeys } from "../src/interaction/preferences.ts";
import { controlFor, sayFor, type ActionName, type ControlSettings, type Env, type Gesture } from "../src/interaction/bindings.ts";

type Input = typeof settings.input;
const ENVS: Env[] = ["mouse", "trackpad", "touch", "pen"];
const KEY_IDS = ["undo", "redo", "move", "lookN"];
const ACTIONS: ActionName[] = ["orbit", "pan", "zoom", "click", "doubleClick", "drag", "menu", "confirm", "putAway", ...KEY_IDS.map((k) => `key:${k}` as const)];
const usual = () => JSON.parse(JSON.stringify(settings.input.keys)) as Record<string, string[]>;
/** the settings as each preset, each scrolling setting and each middle button choice make them */
const SETTINGS: { name: string; input: () => Input }[] = PRESETS.flatMap((p) =>
  (["auto", "pan", "zoom"] as const).flatMap((scrollMode) =>
    (["pan", "orbit"] as const).map((middleButton) => ({
      name: `${p.id}, scrolling ${scrollMode}, middle ${middleButton}`,
      input: (): Input => ({ ...settings.input, keys: presetKeys(usual(), p), wheelReversed: p.wheelReversed, scrollMode, middleButton }),
    }))));

let clock = 0;
const modsOf = (g: Gesture): Mods => { const m = "mods" in g ? g.mods ?? [] : []; return { ctrl: m.includes("ctrl"), shift: m.includes("shift"), alt: m.includes("alt") }; };
const BUTTON = { left: 0, middle: 1, right: 2 } as const;

/** the intents the recogniser makes of a gesture; `forward` (a wheel): which way it is rolled; `closes` (a finger): an operation is open, so a tap elsewhere applies it */
function perform(env: Env, g: Gesture, I: Input, opts: { forward?: boolean; closes?: boolean } = {}): Intent[] {
  const r = createRecognizer({ input: I });
  const out: Intent[] = [];
  const feed = (e: RawInput) => { out.push(...r.feed(e)); };
  const tick = (ms: number) => feed({ kind: "tick", t: (clock += ms) });
  const device = env === "touch" ? "touch" : env === "pen" ? "pen" : "mouse";
  const mods = modsOf(g);
  const p = (kind: "down" | "move" | "up", x: number, y: number, button = 0, id = 1) => feed({ kind, id, device, x, y, button, mods, t: (clock += 20) });
  const wheel = (dx: number, dy: number, notch: boolean) => feed({ kind: "wheel", x: 100, y: 100, dx, dy, unit: 0, wheelDeltaY: notch ? -dy * 1.2 : null, mods, t: (clock += 1000) });
  clock += 5000;
  if (opts.closes) r.setTouchHelper({ kind: "handle", icons: [], handles: [], closes: true });
  const button = "button" in g && g.button ? BUTTON[g.button] : 0;
  switch (g.kind) {
    case "drag":
      p("down", 100, 100, button); p("move", 140, 100, button); p("move", 180, 120, button); p("up", 180, 120, button); tick(1000);
      break;
    case "click":
      p("down", 100, 100, button); p("up", 100, 100, button);
      break;
    case "doubleClick":
      for (let i = 0; i < 2; i++) { p("down", 100, 100, button); p("up", 100, 100, button); }
      break;
    case "hold":
      p("down", 100, 100); tick(I.longPressMs + 50); p("up", 100, 100);
      break;
    case "glide":
      p("move", 100, 100); p("move", 140, 110);
      break;
    case "slide": { // (two fingers, with a pen held too: "Slide two fingers", so the input is a finger's and not the pen's)
      const two = (kind: "down" | "move", x: number, y: number, id: number) => feed({ kind, id, device: env === "pen" ? "touch" : device, x, y, button: 0, mods, t: (clock += 20) });
      two("down", 100, 100, 1); two("down", 160, 100, 2); two("move", 140, 130, 1); two("move", 200, 130, 2);
      break;
    }
    case "pinch":
      if (env === "touch" || env === "pen") {
        const pinch = (kind: "down" | "move", x: number, id: number) => feed({ kind, id, device: "touch", x, y: 100, button: 0, mods, t: (clock += 20) });
        pinch("down", 100, 1); pinch("down", 160, 2); pinch("move", 60, 1); pinch("move", 200, 2);
      } else feed({ kind: "wheel", x: 100, y: 100, dx: 0, dy: -8, unit: 0, wheelDeltaY: null, mods: { ...mods, ctrl: true }, t: (clock += 1000) }); // (a browser says a trackpad's pinch as a wheel with Ctrl)
      break;
    case "wheel":
      wheel(0, opts.forward === false ? 100 : -100, true);
      break;
    case "keys":
      if (g.spec) {
        const parts = g.spec.split("+"), key = parts[parts.length - 1]!;
        const named: Record<string, string> = { escape: "Escape", delete: "Delete", backspace: "Backspace", home: "Home" };
        feed({ kind: "key", key: named[key] ?? key, ...(/^[0-9]$/.test(key) ? { code: `Digit${key}` } : {}), down: true, mods: { ctrl: parts.includes("mod"), shift: parts.includes("shift"), alt: parts.includes("alt") }, t: (clock += 20) });
      } else {
        feed({ kind: "key", key: "ArrowRight", down: true, mods, t: (clock += 20) });
        for (let i = 0; i < 5; i++) tick(30);
      }
      break;
    case "button":
      break; // (a button of the page: not the recogniser's)
  }
  return out;
}
const has = (is: Intent[], type: Intent["type"]) => is.some((i) => i.type === type);

/** what the intents of a way of doing `action` must have among them */
function check(action: ActionName, env: Env, g: Gesture, I: Input, what: string): void {
  if (g.kind === "button") return;
  if (action === "zoom") {
    for (const forward of g.kind === "wheel" ? [true, false] : [true]) {
      const z: Intent | undefined = perform(env, g, I, { forward }).find((i) => i.type === "zoom");
      assert.ok(z && z.type === "zoom", what);
      if (g.kind === "wheel") assert.equal(z.factor < 1, forward === g.forwardIsIn, `${what}: rolled ${forward ? "forward" : "back"}`);
    }
    return;
  }
  const touchApply = env === "touch" && action === "confirm";
  const is = perform(env, g, I, { closes: touchApply });
  if (action === "orbit" || action === "drag") { assert.ok(has(is, "orbit"), what); assert.ok(!has(is, "pan"), what); }
  else if (action === "pan") { assert.ok(has(is, "pan"), what); assert.ok(!has(is, "orbit"), what); }
  else if (action === "click") assert.ok(is.some((i) => i.type === "click" && i.count === 1), what);
  else if (action === "doubleClick") assert.ok(is.some((i) => i.type === "click" && i.count === 2), what);
  else if (action === "menu" || action === "confirm" || action === "putAway") assert.ok(has(is, "menu"), what);
  else if (action === "key:undo") assert.ok(has(is, "undo"), what);
  else if (action === "key:redo") assert.ok(has(is, "redo"), what);
  else if (action === "key:move") assert.ok(is.some((i) => i.type === "begin" && i.name === "move"), what);
  else if (action === "key:lookN") assert.ok(is.some((i) => i.type === "look" && i.plane === "N") || is.some((i) => i.type === "standardView"), what);
  else assert.fail(`${what}: nothing says what ${action} does`);
}

test("every control the list shows does its action, for every preset, scrolling setting, middle button and hand (`in_3475`)", () => {
  for (const s of SETTINGS)
    for (const env of ENVS)
      for (const action of ACTIONS) {
        const c = controlFor(action, env, s.input());
        if (!c) continue;
        for (const [i, g] of [c.main, ...c.also].entries()) check(action, env, g, s.input(), `${s.name}, ${env}, ${action}, way ${i} (${g.kind})`);
      }
});

test("the list follows the settings: the middle button, the wheel, the scrolling and the keys (`in_3474`)", () => {
  const base: ControlSettings = { ...settings.input, keys: usual(), middleButton: "pan", wheelReversed: false, scrollMode: "auto" };
  assert.equal(sayFor("orbit", "mouse", base), "Click and drag the view.");
  assert.equal(sayFor("orbit", "mouse", { ...base, middleButton: "orbit" }), "Drag the scroll wheel, or click and drag the view.");
  assert.equal(sayFor("pan", "mouse", { ...base, middleButton: "orbit" }), "Hold Shift and drag the scroll wheel. Or hold Alt/Option and press the arrow keys.");
  assert.equal(sayFor("zoom", "mouse", { ...base, wheelReversed: true }), "Roll the mouse wheel: back to come closer, forward to go away.");
  assert.equal(sayFor("zoom", "mouse", { ...base, scrollMode: "pan" }), "Hold Ctrl and roll the mouse wheel.");
  assert.equal(sayFor("key:undo", "mouse", base), "Press Ctrl + Z.");
  assert.equal(sayFor("key:move", "mouse", { ...base, keys: { ...base.keys, move: ["j"] } }), "Press J.");
  assert.equal(sayFor("key:move", "mouse", { ...base, keys: { ...base.keys, move: [] } }), null);
  assert.equal(sayFor("key:undo", "touch", base), "Tap Undo.");
});

test("the scrolling setting is one value: what the recogniser is set to is what the settings say", () => {
  const I: Input = { ...settings.input, scrollMode: "auto" };
  const r = createRecognizer({ input: I });
  r.setScrollMode("pan");
  assert.equal(I.scrollMode, "pan");
  I.scrollMode = "zoom";
  assert.equal(r.scrollMode, "zoom");
});

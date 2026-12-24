// Every step of every lesson, under every preset and hand, is said and drawn with the controls of the list (`dec_controls_one_list`, `in_3462`, `guide/said.ts`): no key that was moved, no button or wheel direction of
// other settings. Written to be run in a testing session.
import test from "node:test";
import assert from "node:assert/strict";
import { settings } from "../src/shared/settings.ts";
import { units } from "../src/shared/units.ts";
import { PRESETS } from "../src/interaction/presets.ts";
import { presetKeys } from "../src/interaction/preferences.ts";
import { controlFor, keyText, modLabels, type ControlSettings, type Env } from "../src/interaction/bindings.ts";
import { lessonAsSet, lessonsFor, type Lesson } from "../src/interaction/guide/lessons.ts";
import { MINI, sequencesOfCourse } from "../src/interaction/guide/courses.ts";

const ENVS: Env[] = ["mouse", "trackpad", "touch", "pen"];
const usual = () => JSON.parse(JSON.stringify(settings.input.keys)) as Record<string, string[]>;
const SETTINGS = PRESETS.map((p) => ({ name: p.id, input: { ...settings.input, keys: presetKeys(usual(), p), middleButton: p.middleButton, wheelReversed: p.wheelReversed } }));
const every = (env: Env): Lesson[] => [...lessonsFor(env), ...MINI.flatMap((c) => sequencesOfCourse(c.id, env).flatMap((q) => q.steps))];

test("[in_3462] a view step has the button, the held keys and the wheel's direction of the settings, on the card and in the world", () => {
  for (const { name, input } of SETTINGS)
    for (const env of ENVS)
      for (const l of lessonsFor(env).filter((x) => x.act)) {
        const got = lessonAsSet(l, env, input), g = controlFor(l.act!, env, input as ControlSettings)!.main, at = `${name} ${env} ${l.id}`;
        assert.deepEqual(got.demo.mods ?? [], modLabels(g), at);
        if (got.world) assert.deepEqual(got.world.mods ?? [], modLabels(g), at);
        if (env !== "mouse") assert.equal(got.demo.noMouse, true, at);
        else if (g.kind === "drag") { assert.equal(got.demo.hold?.[0]?.button, g.button, at); assert.equal(got.world?.button, g.button, at); }
        else if (g.kind === "wheel") assert.equal(got.demo.wheel?.[0]?.dir, g.forwardIsIn ? -1 : 1, at);
      }
});

test("[in_3462] no step names a key that the settings have moved", () => {
  for (const { name, input } of SETTINGS)
    for (const env of ENVS)
      for (const l of every(env)) {
        const got = lessonAsSet(l, env, input), s = input as ControlSettings;
        if (keyText("move", s) !== "M") assert.doesNotMatch(got.say, /Press M\b/, `${name} ${env} ${l.id}`);
        if (env === "trackpad" || env === "pen") assert.doesNotMatch(got.say, /[Rr]ight-click/, `${name} ${env} ${l.id}`);
      }
});

test("[in_3462] in inches a length to be typed carries its unit", () => {
  units.system = "in";
  try {
    for (const l of every("mouse")) {
      const got = lessonAsSet(l, "mouse", settings.input);
      for (const n of l.mm ?? []) assert.ok(got.say.includes(`${n}mm`), `${l.id}: ${got.say}`);
    }
  } finally {
    units.system = "mm";
  }
});

test("[in_3462] with the usual settings a key is said as the lesson writes it, though it is the action's second key (Ctrl+Y for redo)", () => {
  for (const l of every("mouse").filter((x) => !x.act && /Ctrl ?\+/.test(x.say))) assert.equal(lessonAsSet(l, "mouse", settings.input).say, l.say, l.id);
});

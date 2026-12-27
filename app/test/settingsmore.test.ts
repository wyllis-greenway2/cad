// The settings of `dec_settings_more` (`in_3034`): angle format, new-drawing defaults, grid spacing and arrow step, theme, light graphics. Written to be run in a testing session.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { dmsText, angleFormat, angleWithUnit } from "../src/shared/numbers.ts";
import { drawingDefaults, NO_DRAWING_DEFAULTS, newDrawing, defaultSheet } from "../src/operation/drawing.ts";
import { restFromJSON } from "../src/interaction/families.ts";
import { rowsOf, patchOf, restOf, targetOf, type SettingsValues } from "../src/interaction/profiles.ts";
import { settings } from "../src/shared/settings.ts";
import { AUTO_KINDS, type Keys } from "../src/interaction/preferences.ts";

afterEach(() => { angleFormat.kind = "decimal"; Object.assign(drawingDefaults, NO_DRAWING_DEFAULTS); });

test("[in_3034] degrees, minutes and seconds are written as 30°, 30°15' and 30°0'30\"", () => {
  assert.equal(dmsText(30), "30°"); assert.equal(dmsText(30.25), "30°15'"); assert.equal(dmsText(30 + 30 / 3600), `30°0'30"`); assert.equal(dmsText(0), "0°");
});
test("[in_3034] an angle follows the chosen format", () => {
  angleFormat.kind = "dms"; assert.ok(angleWithUnit(30.25).includes("30°15'"));
  angleFormat.kind = "decimal"; assert.ok(angleWithUnit(30.25).includes("30.25"));
});
test("[in_3034] a new drawing starts with the defaults the person set, and with the usual when none", () => {
  assert.equal(newDrawing("d", "D", false).size, defaultSheet(false).size);
  drawingDefaults.size = "A4"; drawingDefaults.angle = "third"; drawingDefaults.textPt = 12;
  const d = newDrawing("d", "D", false);
  assert.equal(d.size, "A4"); assert.equal(d.angle, "third"); assert.ok(d.ink && Math.abs(d.ink.text - 12 / 9) < 1e-9);
});
test("[in_3034] what is kept is read back, and what is not valid is left out", () => {
  const r = restFromJSON({ angle: "dms", theme: "dark", light: true, gridStep: 5, step: -1, drawing: { size: "nope", textPt: 10 } })!;
  assert.equal(r.angle, "dms"); assert.equal(r.theme, "dark"); assert.equal(r.light, true); assert.equal(r.gridStep, 5); assert.equal(r.step, undefined);
  assert.equal(r.drawing!.size, null); assert.equal(r.drawing!.textPt, 10);
});
test("[in_3034] a saved profile holds the new settings and taking it changes each as its own row", () => {
  const keys = JSON.parse(JSON.stringify(settings.input.keys)) as Keys;
  const now: SettingsValues = { cuts: false, axes: true, speedCheck: true, units: "mm", decimals: null, kind: "decimal", denom: 16, outlines: true, meshOutlines: false, detailed: false, snapSketch: true, autoConstraints: Object.fromEntries(AUTO_KINDS.map((k) => [k.id, false])) as SettingsValues["autoConstraints"],
    scrollMode: "auto", panScale: 1, middleButton: "pan", wheelReversed: false, spaceFly: "hold", angle: "decimal", mark: "auto", theme: "light", light: false, plain: false, zoomToCursor: true, gridStep: null, step: null, drawing: { ...NO_DRAWING_DEFAULTS }, keys };
  const mine = { ...now, angle: "dms", theme: "dark", light: true, gridStep: 5, step: 0.5, zoomToCursor: false } as SettingsValues;
  const saved = [{ id: "mine", name: "Mine", keys, rest: restOf(mine) }];
  const t = targetOf("mine", keys, saved as never)!;
  assert.deepEqual(rowsOf(t, now).map((r) => r.id).sort(), ["angle", "gridStep", "light", "step", "theme", "zoomToCursor"]);
  const p = patchOf(t, now, new Set(["theme"]));
  assert.equal(p.theme, undefined); assert.equal(p.angle, "dms"); assert.equal(p.gridStep, 5);
});

import { apply } from "../src/operation/commands.ts";
import { emptyScene, toJSON, fromJSON } from "../src/operation/scene.ts";
import type { Ref } from "../src/shared/ref.ts";
test("[in_3036] a body's colour is kept in the model, saved with it, and taken back by the usual grey", () => {
  const ref = "b/x/o" as Ref, s0 = emptyScene();
  const r = apply(s0, { type: "colorBodies", refs: [ref], color: "#4A7FB5" });
  assert.ok(r.ok);
  const s1 = r.ok ? r.value : s0;
  assert.equal(s1.bodyColors?.[ref], "#4a7fb5");
  assert.equal(fromJSON(toJSON(s1)).bodyColors?.[ref], "#4a7fb5");
  const back = apply(s1, { type: "colorBodies", refs: [ref], color: null });
  assert.ok(back.ok && back.value.bodyColors === undefined);
  const bad = apply(s0, { type: "colorBodies", refs: [ref], color: "red" });
  assert.ok(bad.ok && bad.value.bodyColors === undefined);
});

import { tolText, withTolerance } from "../src/operation/drawingdim.ts";
import { t, language, loadLanguage } from "../src/shared/i18n.ts";
test("[in_3038] a tolerance is written beside the measure: the same either way as ±, else both", () => {
  const mm = { system: "mm", kind: "decimal", denom: 16 } as const;
  assert.equal(tolText(undefined, mm), ""); assert.equal(tolText({ plus: 0, minus: 0 }, mm), "");
  assert.equal(tolText({ plus: 0.1, minus: 0.1 }, mm), " ±0.1");
  assert.equal(tolText({ plus: 0.2, minus: 0 }, mm), " +0.2/0");
  assert.equal(tolText({ plus: 0.2, minus: 0.1 }, mm), " +0.2/−0.1");
  const d = { id: "d", name: "D", dims: [{ id: "m1", view: "v", a: {}, at: [0, 0] }] } as never;
  const withTol = withTolerance(d, "m1", { plus: 0.1, minus: 0.1 });
  assert.deepEqual((withTol.dims ?? [])[0]?.tol, { plus: 0.1, minus: 0.1 });
  assert.equal((withTolerance(withTol, "m1", null).dims ?? [])[0]?.tol, undefined);
});
test("[in_3038] a text is in the language chosen, and in English when that language has none", async () => {
  try {
    await loadLanguage("es"); language.code = "es"; assert.equal(t("Theme"), "Tema"); assert.equal(t("a text nobody translated"), "a text nobody translated");
    await loadLanguage("de"); language.code = "de"; assert.equal(t("Done"), "Fertig");
    language.code = "en"; assert.equal(t("Theme"), "Theme"); assert.equal(t("{0} of {1}", 2, 5), "2 of 5");
  } finally { language.code = "en"; }
});

test("[in_3040] glass is kept in the model and saved with it, and taken back by Solid again", () => {
  const ref = "b/x/o" as Ref, s0 = emptyScene();
  const r = apply(s0, { type: "glassBodies", refs: [ref], glass: "tint" });
  const s1 = r.ok ? r.value : s0;
  assert.equal(s1.bodyGlass?.[ref], "tint");
  assert.equal(fromJSON(toJSON(s1)).bodyGlass?.[ref], "tint");
  const clear = apply(s1, { type: "glassBodies", refs: [ref], glass: "clear" });
  assert.ok(clear.ok && clear.value.bodyGlass?.[ref] === "clear");
  const back = apply(s1, { type: "glassBodies", refs: [ref], glass: null });
  assert.ok(back.ok && back.value.bodyGlass === undefined);
});

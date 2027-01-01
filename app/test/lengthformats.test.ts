// Length formats (`dec_length_formats`, `in_3021`, `in_3023`): fractional inches and feet and inches, rounded to a fraction; what is typed for them; what a drawing sheet with a format of its own writes. The model stays millimetres.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { units, lengthFormat, lengthText, lengthWithUnit, lengthBoxText, roughLength, typedLength, appendLength, unitAfter, fractionText, formatLength, formatLengthWithUnit, formatToText, formatFromText, styleNow } from "../src/shared/units.ts";
import { decimals } from "../src/shared/numbers.ts";
import { panelChange, drawingPanel } from "../src/interaction/drawingtools.ts";
import { styleOf, textPoints, type Drawing } from "../src/operation/drawing.ts";

afterEach(() => { units.system = "mm"; lengthFormat.kind = "decimal"; lengthFormat.denom = 16; decimals.places = null; });
const IN = 25.4;

test("[in_3023] fractional inches are written in lowest terms, to the nearest fraction, with the inch mark", () => {
  assert.equal(fractionText(1.375, 16, false), `1 3/8"`);
  assert.equal(fractionText(0.375, 16, false), `3/8"`);
  assert.equal(fractionText(2, 16, false), `2"`);
  assert.equal(fractionText(0, 16, false), `0"`);
  assert.equal(fractionText(0.03, 16, false), `0"`, "under half a sixteenth is nothing");
  assert.equal(fractionText(0.04, 16, false), `1/16"`);
  assert.equal(fractionText(0.5, 8, false), `1/2"`);
  assert.equal(fractionText(0.515625, 64, false), `33/64"`);
  assert.equal(fractionText(-1.5, 16, false), `-1 1/2"`);
  assert.equal(fractionText(10 / IN, 16, false), `3/8"`, "10 mm is 25/64 of an inch, 3/8 to a sixteenth");
  assert.equal(fractionText(10 / IN, 64, false), `25/64"`);
});

test("[in_3023] feet and inches: under a foot as inches, from a foot as feet and inches", () => {
  assert.equal(fractionText(63.5, 16, true), `5'-3 1/2"`);
  assert.equal(fractionText(12, 16, true), `1'-0"`);
  assert.equal(fractionText(12.5, 16, true), `1'-1/2"`);
  assert.equal(fractionText(11.75, 16, true), `11 3/4"`);
  assert.equal(fractionText(60, 16, true), `5'-0"`);
  assert.equal(fractionText(-30, 16, true), `-2'-6"`);
  assert.equal(fractionText(11.999, 16, true), `1'-0"`, "rounds up into the foot");
});

test("[in_3023] the length shown follows the format in force, which is only in force in inches; millimetres, and the model, are as they were", () => {
  lengthFormat.kind = "fractional";
  assert.equal(lengthText(25.4), "25.4", "in millimetres a fractional format is not in force");
  assert.equal(styleNow().kind, "decimal");
  units.system = "in";
  assert.equal(lengthText(34.925), `1 3/8"`);
  assert.equal(lengthWithUnit(34.925), `1 3/8"`, "no unit after the inch mark");
  assert.equal(roughLength(34.925), `1 3/8"`);
  assert.equal(unitAfter("mm"), "");
  assert.equal(unitAfter("deg"), "deg");
  lengthFormat.kind = "feet";
  assert.equal(lengthText(63.5 * IN), `5'-3 1/2"`);
  lengthFormat.kind = "decimal";
  assert.equal(lengthText(34.925), "1.375");
  assert.equal(lengthWithUnit(34.925), "1.375 in");
  assert.equal(unitAfter("mm"), "in");
});

test("[in_3023] a box that is read back is never in fractions: it stays decimal inches, so Enter cannot round a size", () => {
  units.system = "in"; lengthFormat.kind = "fractional";
  assert.equal(lengthBoxText(10), "0.3937");
  assert.ok(Math.abs(typedLength(lengthBoxText(10))! - 10) < 0.01, "what the box says is read back as the size it was");
});

test("[in_3023] what is typed: fractions, mixed numbers, feet and inches; always inches when a foot mark or a fraction is typed, whatever the number system", () => {
  const near = (a: number | null, b: number): void => { assert.ok(a !== null && Math.abs(a - b) < 1e-9, `${a} is not ${b}`); };
  near(typedLength(`5'`), 60 * IN);
  near(typedLength(`5'3`), 63 * IN);
  near(typedLength(`5'-3`), 63 * IN);
  near(typedLength(`5'-3 1/2"`), 63.5 * IN);
  near(typedLength(`5'3+1/2`), 63.5 * IN);
  near(typedLength(`-2'`), -24 * IN);
  near(typedLength(`1 3/8`), 1.375 * IN);
  near(typedLength(`1 3/8"`), 1.375 * IN);
  near(typedLength(`3/8"`), 0.375 * IN);
  near(typedLength(`1+3/8`), 1.375); // (a sum is a sum in the number system in use: millimetres here)
  assert.equal(typedLength(`5'x`), null);
  assert.equal(typedLength(`1 3/0`), null);
  near(typedLength("2in"), 2 * IN); near(typedLength("20mm"), 20);
  units.system = "in";
  near(typedLength("1.5"), 1.5 * IN);
  near(typedLength(`5'`), 60 * IN);
});

test("[in_3023] the foot mark can be typed after a number, once, and the inch mark after the inches", () => {
  assert.equal(appendLength("5", "'"), "5'");
  assert.equal(appendLength("5'", "-"), "5'-");
  assert.equal(appendLength("5'-3", `"`), `5'-3"`);
  assert.equal(appendLength("", "'"), null, "a foot mark needs a number");
  assert.equal(appendLength("5'3", "'"), null, "one foot mark");
  assert.equal(appendLength("5mm", "'"), null);
});

test("[in_3023] a space can be typed after a number or the foot mark: a mixed number, feet then inches (`in_4148`)", () => {
  let t = ""; for (const k of "1 1/2") t = appendLength(t, k) ?? t;
  assert.equal(t, "1 1/2"); assert.ok(Math.abs(typedLength(t)! - 1.5 * IN) < 1e-9, "one and a half inches, not 11/2");
  t = ""; for (const k of `1' 6"`) t = appendLength(t, k) ?? t;
  assert.equal(t, `1' 6"`); assert.ok(Math.abs(typedLength(t)! - 18 * IN) < 1e-9, "a foot and six inches, not 16");
  assert.equal(appendLength("", " "), null, "a space needs a number before it");
  assert.equal(appendLength("1 ", " "), null, "one space");
  assert.equal(appendLength("5mm", " "), null, "none after a unit");
  t = ""; for (const k of "10 mm") t = appendLength(t, k) ?? t;
  assert.equal(t, "10 mm", "the unit may follow the space"); assert.equal(typedLength(t), 10);
  t = ""; for (const k of "1 1/2 in") t = appendLength(t, k) ?? t;
  assert.equal(t, "1 1/2 in"); assert.ok(Math.abs(typedLength(t)! - 1.5 * IN) < 1e-9, "a mixed number before a unit is not 11/2");
});

test("[in_3023] a style of its own: the same writer serves a sheet, whatever Settings has", () => {
  assert.equal(formatLength(25.4, { system: "mm", kind: "decimal", denom: 16 }, null), "25.4");
  assert.equal(formatLength(25.4, { system: "in", kind: "decimal", denom: 16 }, null), "1");
  assert.equal(formatLength(25.4, { system: "in", kind: "decimal", denom: 16 }, 2), "1");
  assert.equal(formatLength(34.925, { system: "in", kind: "fractional", denom: 16 }, null), `1 3/8"`);
  assert.equal(formatLength(34.9, { system: "mm", kind: "fractional", denom: 16 }, null), "34.9", "a fractional kind is an inch kind: in millimetres it is decimal");
  assert.equal(formatLengthWithUnit(30, { system: "mm", kind: "decimal", denom: 16 }, null), "30 mm");
  assert.equal(formatLengthWithUnit(30, { system: "in", kind: "decimal", denom: 16 }, null), "1.1811 in");
  assert.equal(formatLengthWithUnit(30, { system: "in", kind: "fractional", denom: 32 }, null), `1 3/16"`);
});

test("[in_3023] the format is kept as text and read back; anything else kept is decimal", () => {
  for (const f of [{ kind: "decimal", denom: 16 }, { kind: "fractional", denom: 8 }, { kind: "feet", denom: 64 }] as const) {
    const back = formatFromText(formatToText(f));
    assert.equal(back.kind, f.kind);
    if (f.kind !== "decimal") assert.equal(back.denom, f.denom);
  }
  assert.equal(formatFromText(null).kind, "decimal");
  assert.equal(formatFromText("fractional:7").denom, 16);
  assert.equal(formatFromText("nonsense").kind, "decimal");
});

const sheet = (extra: Partial<Drawing> = {}): Drawing => ({ id: "d1", name: "Drawing 1", size: "A4", portrait: false, angle: "first", block: { title: "", company: "", drawnBy: "", date: "", material: "", revision: "" }, views: [], ...extra } as Drawing);
const scene = {} as never;

test("[in_3023] a sheet has a Dimension format of its own, kept in the drawing; Same as Settings takes it away; the smallest fraction is a row only while the sheet's own format uses fractions", () => {
  const rows = (d: Drawing) => drawingPanel(d, null, { error: null }).sections.flatMap((s) => s.rows);
  const row = (d: Drawing, id: string) => rows(d).find((r) => "id" in r && r.id === id);
  assert.equal((row(sheet(), "style") as { value: string }).value, "same");
  assert.equal(row(sheet(), "styleDenom"), undefined);
  const a = panelChange(scene, sheet(), null, "style", "fractional", {});
  assert.ok(a.ok);
  const d = a.ok ? a.value.drawing : sheet();
  assert.deepEqual(d.style, { system: "in", kind: "fractional", denom: 16 });
  assert.equal((row(d, "style") as { value: string }).value, "fractional");
  assert.ok(row(d, "styleDenom"));
  const b = panelChange(scene, d, null, "styleDenom", "32", {});
  assert.ok(b.ok && b.value.drawing.style?.denom === 32);
  const mm = panelChange(scene, d, null, "style", "mm", {});
  assert.ok(mm.ok && mm.value.drawing.style?.system === "mm" && mm.value.drawing.style.kind === "decimal");
  const same = panelChange(scene, d, null, "style", "same", {});
  assert.ok(same.ok && same.value.drawing.style === undefined && !("style" in same.value.drawing));
  assert.ok(!panelChange(scene, d, null, "style", "furlongs", {}).ok);
  assert.ok(!panelChange(scene, sheet(), null, "styleDenom", "32", {}).ok, "no smallest fraction without a format of its own");
});

test("[in_4148] a sheet's text size in points is read with a decimal comma, as every number box; what is no size is refused", () => {
  const made = panelChange(scene, sheet(), null, "inkText", "14,4", {});
  assert.ok(made.ok && textPoints(made.value.drawing) === 14.4);
  const unit = panelChange(scene, sheet(), null, "inkText", "12 pt", {});
  assert.ok(unit.ok && textPoints(unit.value.drawing) === 12);
  for (const bad of ["", "abc", "0", "-5", "9999"]) assert.ok(!panelChange(scene, sheet(), null, "inkText", bad, {}).ok, bad);
});

test("[in_3023] a sheet writes its lengths in its own style, and in Settings' while it has none", () => {
  units.system = "in"; lengthFormat.kind = "feet";
  assert.deepEqual(styleOf(sheet()), styleNow());
  const own = { system: "mm", kind: "decimal", denom: 16 } as const;
  assert.deepEqual(styleOf(sheet({ style: own })), own);
});

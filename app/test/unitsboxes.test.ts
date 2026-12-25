// With units set to inches the gear, cam and model boxes and the surface clearances read and take inches; what is kept stays millimetres.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { units, exprShown, exprTyped, lengthTypedText, typedLength } from "../src/shared/units.ts";
import { entryOf, inUnits } from "../src/interaction/entry.ts";
import { armTool, armModel, gearTyped, gearLive, gearGuard, type Tool } from "../src/interaction/tools.ts";
import { modelTyped, modelTarget } from "../src/interaction/modeltool.ts";
import { emptyScene } from "../src/operation/scene.ts";
import { decimalMark } from "../src/shared/numbers.ts";
import { worldRef } from "../src/shared/ref.ts";
import { saidText } from "../src/interaction/guide/said.ts";
import type { ControlSettings } from "../src/interaction/bindings.ts";

afterEach(() => { units.system = "mm"; });
const scene = emptyScene();
const placed = (t: Tool): Tool => ({ ...t, plane: worldRef("XY"), points: [[0, 0, 0]], cursor: [20, 0, 0], sized: true });
const gear = (): Tool => placed(armTool("gear"));
const box = (t: Tool) => inUnits(entryOf(scene, t, null))!;
const field = (t: Tool, label: string) => box(t).fields.find((f) => f.label === label)!;
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-3, `${a} is not ${b}`);

test("a gear box in inches shows lengths in inches; the module, counts and angles are as they were", () => {
  const mm = box(gear()).fields.map((f) => [f.label, f.value]);
  const width = Number(field(gear(), "Thickness").value), bore = Number(field(gear(), "Bore").value);
  units.system = "in";
  near(Number(field(gear(), "Thickness").value), width / 25.4);
  near(Number(field(gear(), "Bore").value), bore / 25.4);
  assert.equal(field(gear(), "Thickness").unit, "in");
  assert.equal(field(gear(), "Module").standard, "mm");
  for (const label of ["Teeth", "Module", "Pressure", "Fillet", "Clearance", "Helix"]) assert.equal(field(gear(), label).value, mm.find((x) => x[0] === label)![1], label);
});

test("a length typed in a gear box in inches is kept in millimetres", () => {
  units.system = "in";
  const i = box(gear()).fields.findIndex((f) => f.label === "Thickness");
  const t = gearTyped(gear(), i, "0.5");
  near(gearLive(scene, t)![i]!, 12.7);
  near(gearLive(scene, gearTyped(gear(), i, "10mm"))![i]!, 10);
  const teeth = gearTyped(gear(), 0, "30");
  assert.equal(gearLive(scene, teeth)![0], 30);
});

test("a gear length that spoils the gear is taken back to a number in inches", () => {
  units.system = "in";
  const i = box(gear()).fields.findIndex((f) => f.label === "Bore");
  const guard = gearGuard(scene, gearTyped(gear(), i, "40"));
  assert.ok(guard);
  const back = Number(guard.tool.gear!.typed[i]);
  assert.ok(back > 0 && back < 3, `an inch number, not millimetres: ${back}`);
});

test("a model box in inches: lengths follow, counts and choices do not, and typed inches are read", () => {
  const model = (): Tool => placed(armModel("gearbox"));
  const mm = box(model()).fields;
  units.system = "in";
  const inches = box(model()).fields;
  for (let i = 0; i < mm.length; i++) {
    const [a, b] = [mm[i]!, inches[i]!];
    if (b.unit === "in") near(Number(b.value), Number(a.value) / 25.4);
    else assert.equal(b.value, a.value, b.label);
  }
  assert.equal(inches.find((f) => f.label === "Stages")!.unit, "");
  assert.equal(inches.find((f) => f.label === "Module")!.standard, "mm");
  const at = inches.find((f) => f.label === "Rod diameter")!.index!;
  const t = model();
  near(modelTarget(scene, { ...t, model: modelTyped(t.model!, at, "0.25") })!.nums.rod!, 6.35);
});

test("a clearance is shown and typed in inches and kept in millimetres; a formula is left alone", () => {
  assert.equal(exprShown("0.2"), "0.2");
  assert.equal(exprTyped("1/2"), "1/2");
  assert.equal(exprTyped("0.1in"), "2.54");
  units.system = "in";
  assert.equal(exprShown("2.54"), "0.1");
  assert.equal(exprShown("gap * 2"), "gap * 2");
  assert.equal(exprTyped("0.01"), "0.254");
  assert.equal(exprTyped("-0.01"), "-0.254");
  assert.equal(exprTyped("gap + 1"), "gap + 1");
  near(typedLength(lengthTypedText(3))!, 3);
});

test("a lesson in inches has a gear's length typed with its unit, once", () => {
  units.system = "in";
  const s = { keys: {} } as unknown as ControlSettings;
  assert.equal(saidText("Click Thickness and type 10.", "mouse", s, { mm: ["10"] }), "Click Thickness and type 10mm.");
  assert.equal(saidText("Click Edge chamfer and type 0.5 mm.", "mouse", s, { mm: ["0.5"] }), "Click Edge chamfer and type 0.5mm.");
});

test("in inches the engine's and the piston's oil ring groove and drain holes are counts, not lengths", () => {
  units.system = "in";
  for (const kind of ["engine", "piston"] as const) {
    const fields = box(placed(armModel(kind))).fields;
    for (const label of ["Oil ring groove", "Oil drain holes"]) assert.equal(fields.find((f) => f.label === label)!.unit, "", `${kind} ${label}`);
    const at = fields.find((f) => f.label === "Oil drain holes")!.index!;
    const t = placed(armModel(kind));
    assert.equal(modelTarget(scene, { ...t, model: modelTyped(t.model!, at, "2") })!.nums.drain, 2);
  }
});

test("a length the app puts into a model or gear box in inches reads back as the same millimetres", () => {
  units.system = "in";
  const t = placed(armModel("keyshaft"));
  const at = box(t).fields.find((f) => f.label === "Shaft diameter")!.index!;
  for (const mm of [6, 8, 10, 12, 17, 22, 30, 38]) assert.equal(modelTarget(scene, { ...t, model: modelTyped(t.model!, at, lengthTypedText(mm)) })!.nums.bore, mm, `${mm}`);
});

test("a hypoid offset the app fills in still titles the box as hypoid, with a comma for the decimal mark too", () => {
  units.system = "in";
  decimalMark.choice = "comma";
  try {
    const t = placed(armTool("gear", "spiral"));
    const i = box(t).fields.findIndex((f) => f.label === "Hypoid offset");
    assert.ok(i >= 0);
    assert.equal(box(gearTyped(t, i, lengthTypedText(3))).panel, "Hypoid bevel gear");
  } finally { decimalMark.choice = "auto"; }
});

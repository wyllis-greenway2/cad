// Text on bodies (`dec_feature_text`, `in_2703`, `in_2704`, built in `in_2705`): words typed in a question become figures of a sketch, which the Extrude that is there adds to a body or cuts into it. The text is
// kept as text (its words, font, height, place and angle), and its outlines are made from that each time. Written to be run in a testing session.
import test from "node:test";
import assert from "node:assert/strict";
import { kernel } from "../src/compiler/kernel/index.ts";
import { worldRef } from "../src/shared/ref.ts";
import type { Ref } from "../src/shared/ref.ts";
import { settings } from "../src/shared/settings.ts";
import { createSession, run, scene } from "../src/interaction/session.ts";
import { createState, reduce } from "../src/interaction/controller.ts";
import { emptyScene, toJSON, fromJSON, withDerived, figuresOf, figureParams } from "../src/operation/scene.ts";
import type { Scene } from "../src/operation/scene.ts";
import { apply } from "../src/operation/commands.ts";
import type { Part, Plane } from "../src/operation/part.ts";
import { TEXT_FONTS, textFont, contoursOf, textOutline, contourPoints, letterFigures } from "../src/operation/textfont.ts";
import type { TextRecord } from "../src/operation/text.ts";
import { textsOf, textParts, partsOfText, textOfPart, textSolids, stepsOfText, textFollowed, ROUND_FACE } from "../src/operation/text.ts";
import { TEXT_ID, TEXT_EDIT_ID, TEXT_WORDS, textOfSelection, textStart, textDialog, textAnswered, textState, textPlaced, textChanged, textDelete, textRefused, textKept, roundFaceFirst } from "../src/interaction/texttool.ts";
import { armTextTool } from "../src/interaction/control/modal.ts";
import { ringItemsNow } from "../src/interaction/control/pointer.ts";
import { KEY_ACTIONS } from "../src/interaction/preferences.ts";
import { keyIntents } from "../src/interaction/input/keys.ts";
import { actionsFor } from "../src/interaction/actions.ts";
import { barOf } from "../src/interaction/bar.ts";
import { previewOf } from "../src/interaction/tools.ts";

await kernel.init();
const XY = worldRef("XY");
const env = { w: 800, h: 600, now: 0 } as never;
const near = (a: number, b: number, tol = 1e-6): boolean => Math.abs(a - b) < tol;
const rec = (over: Partial<TextRecord> = {}): TextRecord => ({ id: "t_001", plane: XY, words: "IO", font: "dejavu-sans", height: 10, at: [0, 0], angle: 0, ...over });
const made = (r: TextRecord = rec()): Scene => { const s = apply(emptyScene(), { type: "addText", record: r }); assert.ok(s.ok, s.ok ? "" : s.error); return s.ok ? s.value : emptyScene(); };
const lineOf = (s: Scene, r: Ref): Extract<Part, { kind: "line" }> => s.parts[r] as Extract<Part, { kind: "line" }>;
const cornerAt = (s: Scene, r: Ref): readonly number[] => (s.parts[r] as Extract<Part, { kind: "corner" }>).at;
const whyOf = <T,>(r: { ok: true; value: T } | { ok: false; error: string }): string => (r.ok ? "" : r.error);

// ---------- the fonts and the outlines

test("[in_2705] the app ships three fonts, each with outlines for the letters, the digits and the usual signs; a font is found by its id", () => {
  assert.deepEqual(TEXT_FONTS.map((f) => f.id), ["dejavu-sans", "dejavu-serif", "dejavu-mono"]);
  assert.deepEqual(TEXT_FONTS.map((f) => f.name), ["DejaVu Sans", "DejaVu Serif", "DejaVu Sans Mono"]);
  for (const f of TEXT_FONTS) {
    assert.ok(f.unitsPerEm > 0 && f.capHeight > 0, f.id);
    for (const ch of "ABCXYZabcxyz0123456789.,-+/()") assert.ok(f.glyphs[ch] && f.glyphs[ch]![1] !== "", `${f.id} draws ${ch}`);
    assert.ok(f.glyphs[" "] && f.glyphs[" "]![0] > 0 && f.glyphs[" "]![1] === "", `${f.id}: a space is as wide as it is and draws nothing`);
  }
  assert.equal(textFont(settings.text.font)?.id, settings.text.font, "the font a new text begins with is one of them");
  assert.equal(textFont("no-such-font"), undefined);
});

test("[in_2705] an outline is read as closed loops of straight and curved sides; a side that only closes the loop is not made twice", () => {
  const [sq, tri] = contoursOf("M0 0L10 0L10 10L0 10ZM20 0Q25 10 30 0L20 0Z");
  assert.equal(sq!.sides.length, 4, "the Z of an open square is its fourth side");
  assert.ok(sq!.sides.every((s) => s.k === "line"));
  assert.deepEqual(sq!.sides[3]!.to, [0, 0]);
  assert.equal(tri!.sides.length, 2, "a path that came back to its start itself gets no side of no length");
  assert.equal(tri!.sides[0]!.k, "quad");
  const pts = contourPoints(tri!, 4);
  assert.ok(pts.length >= 5 && pts.some((p) => near(p[0], 25) && near(p[1], 5)), "the curve is followed: its middle is half way to the control point");
});

test("[in_2705] the height asked for is the height of a capital letter, in mm, and the letters follow one another along the line", () => {
  const laid = textOutline({ words: "IO", font: "dejavu-sans", height: 10 });
  assert.ok(laid.ok, whyOf(laid));
  if (!laid.ok) return;
  assert.equal(laid.value.letters.length, 2);
  const ys = laid.value.letters[0]!.flatMap((c) => contourPoints(c, 2)).map((p) => p[1]);
  assert.ok(near(Math.min(...ys), 0, 1e-6) && near(Math.max(...ys), 10, 1e-6), "the capital I stands on the line and is 10 mm high");
  const xI = laid.value.letters[0]!.flatMap((c) => contourPoints(c, 2)).map((p) => p[0]), xO = laid.value.letters[1]!.flatMap((c) => contourPoints(c, 2)).map((p) => p[0]);
  assert.ok(Math.max(...xI) < Math.min(...xO), "the O is after the I");
  assert.ok(laid.value.width > Math.max(...xI));
  const twice = textOutline({ words: "IO", font: "dejavu-sans", height: 20 });
  assert.ok(twice.ok && near(twice.value.width, 2 * laid.value.width, 1e-6), "twice the height is twice the size");
});

test("[in_2705] a letter's figures: an O is one figure with a hole, an i is two figures, and the hole of an O is not a figure of material", () => {
  const laid = textOutline({ words: "Oi", font: "dejavu-sans", height: 10 });
  assert.ok(laid.ok);
  if (!laid.ok) return;
  const o = letterFigures(laid.value.letters[0]!), i = letterFigures(laid.value.letters[1]!);
  assert.equal(o.length, 1);
  assert.equal(o[0]!.holes.length, 1);
  assert.equal(i.length, 2);
  assert.ok(i.every((f) => f.holes.length === 0));
});

test("[in_2705] what is refused is said in plain words: no text, a second line, too long, a height out of range, a font the app has not, a character the font does not draw, only spaces", () => {
  const no = (words: string, font = "dejavu-sans", height = 10): string => whyOf(textOutline({ words, font, height }));
  assert.match(no(""), /type the text first/);
  assert.match(no("a\nb"), /one line only/);
  assert.match(no("x".repeat(settings.text.maxLetters + 1)), new RegExp(`at most ${settings.text.maxLetters} characters`));
  assert.match(no("A", "dejavu-sans", 0), /the height is from/);
  assert.match(no("A", "dejavu-sans", settings.text.maxHeight * 2), /the height is from/);
  assert.match(no("A", "comic"), /no font called "comic"/);
  assert.match(no("A中"), /has no outline for "中"/);
  assert.match(no("   "), /only spaces/);
  for (const why of [no(""), no("a\nb"), no("A", "comic"), no("   ")]) assert.match(why, /^Text: /);
});

// ---------- the text in the scene

test("[in_2705] a text is kept as text and its letters are lines of the sketch: closed outlines, curved sides exact, none of them movable by hand", () => {
  const s = made();
  assert.deepEqual(textsOf(s), [rec()]);
  const parts = partsOfText(s, "t_001").map((r) => s.parts[r]!);
  const sides = parts.filter((p): p is Extract<Part, { kind: "line" }> => p.kind === "line"), corners = parts.filter((p) => p.kind === "corner");
  assert.ok(sides.length > 4 && corners.length === sides.length, "each outline has as many corners as sides");
  assert.ok(parts.every((p) => p.origin === "drawn" && !p.movable && p.plane === XY));
  for (const c of corners) assert.equal(sides.filter((l) => l.a === c.ref).length + sides.filter((l) => l.b === c.ref).length, 2, "every corner joins two sides: the outlines are closed");
  const iSides = sides.filter((l) => l.ref.startsWith("d/t_001.g0c0s")), oSides = sides.filter((l) => l.ref.startsWith("d/t_001.g1c"));
  assert.equal(iSides.length, 4, "the capital I of the sans font is a rectangle");
  assert.ok(iSides.every((l) => !l.exact));
  assert.ok(oSides.length > 0 && oSides.every((l) => l.exact?.kind === "spline" && l.exact.degree === 2 && l.exact.poles.length === 3), "the sides of an O are exact curves, not runs of short lines");
  assert.ok(sides.every((l) => textOfPart(s, l.ref)?.id === "t_001"));
  assert.deepEqual(textParts(rec(), s.parts[XY] as Plane).map((p) => p.ref).sort(), parts.map((p) => p.ref).sort());
});

test("[in_2705] a text stands where it was put and is turned by its angle; a new place, angle or height keeps every outline's name", () => {
  const flat = made(), turned = made(rec({ at: [30, 5], angle: 90 }));
  const a0 = cornerAt(flat, lineOf(flat, "d/t_001.g0c0s0" as Ref).a), a1 = cornerAt(turned, lineOf(turned, "d/t_001.g0c0s0" as Ref).a);
  assert.ok(near(a1[0]!, 30 - a0[1]!) && near(a1[1]!, 5 + a0[0]!), "a quarter turn counter-clockwise about where the text starts");
  const moved = apply(flat, { type: "setText", id: "t_001", at: [30, 5], angle: 90 });
  assert.ok(moved.ok, whyOf(moved));
  if (!moved.ok) return;
  assert.deepEqual(partsOfText(moved.value, "t_001").sort(), partsOfText(flat, "t_001").sort());
  assert.deepEqual(cornerAt(moved.value, lineOf(moved.value, "d/t_001.g0c0s0" as Ref).a).map((n) => Math.round(n * 1e6)), a1.map((n) => Math.round(n * 1e6)));
});

test("[in_2705] the words, the font and the height can be changed afterwards: the outlines are made again from the text", () => {
  const s = made();
  const longer = apply(s, { type: "setText", id: "t_001", words: "IOU" });
  assert.ok(longer.ok, whyOf(longer));
  if (!longer.ok) return;
  assert.equal(textsOf(longer.value)[0]!.words, "IOU");
  assert.ok(partsOfText(longer.value, "t_001").some((r) => r.startsWith("d/t_001.g2c0s")), "the third letter is there");
  const serif = apply(s, { type: "setText", id: "t_001", font: "dejavu-serif" });
  assert.ok(serif.ok && partsOfText(serif.value, "t_001").filter((r) => r.startsWith("d/t_001.g0c0s")).length > 4, "a serif I has more sides than a rectangle");
  const bad = apply(s, { type: "setText", id: "t_001", words: "" });
  assert.ok(!bad.ok && /type the text first/.test(bad.error), "a change that cannot be drawn is refused and the text stays");
  assert.ok(!apply(s, { type: "setText", id: "t_009", words: "A" }).ok);
  assert.ok(!apply(s, { type: "addText", record: rec() }).ok, "the same text is not added twice");
});

test("[in_2705] the file keeps the text, not its outlines, and they are made again when it is opened", () => {
  const s = made(rec({ sketch: "k_001" }));
  const j = toJSON(s);
  assert.deepEqual(j.texts, [rec({ sketch: "k_001" })]);
  assert.ok(!j.parts.some((p) => p.ref.startsWith("d/t_001.")), "no outline is written");
  const read = fromJSON(JSON.parse(JSON.stringify(j)));
  assert.deepEqual(textsOf(read), textsOf(s));
  assert.deepEqual(partsOfText(read, "t_001"), [], "the file as read has the text and no outline yet");
  const back = withDerived(read); // (a scene that is opened is derived, as every scene is before it is shown: the outlines are made there)
  assert.ok(partsOfText(s, "t_001").length > 8, "there are outlines to make again");
  assert.deepEqual(partsOfText(back, "t_001").sort(), partsOfText(withDerived(s), "t_001").sort());
  assert.ok(partsOfText(back, "t_001").filter((r) => back.parts[r]!.kind !== "face").every((r) => (back.parts[r] as { sketch?: string }).sketch === "k_001"), "the letters are of the sketch the text was typed in");
});

test("[in_2705] a round face takes no text, and says so; a text is on a plane that is there", () => {
  const round = { ref: "b/round" as Ref, kind: "plane", origin: "body", plane: null, movable: false, at: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0], curved: { axis: 2, center: [0, 0, 0], radius: 5, lo: 0, hi: 10 } } as unknown as Plane;
  const s0: Scene = { ...emptyScene(), parts: { ...emptyScene().parts, [round.ref]: round } };
  const on = apply(s0, { type: "addText", record: rec({ plane: round.ref }) });
  assert.ok(!on.ok && on.error === ROUND_FACE);
  assert.match(ROUND_FACE, /round face cannot take text/);
  assert.ok(roundFaceFirst(s0, [round.ref, XY]), "the round face is what the click is on: the text is not put on the plane behind it");
  assert.ok(!roundFaceFirst(s0, [XY, round.ref]));
  assert.ok(!apply(emptyScene(), { type: "addText", record: rec({ plane: "d/p_404" as Ref }) }).ok);
});

// ---------- extruded letters follow the text

const withStep = (s: Scene, figure: number, id = "s_100"): Scene => { const r = apply(s, { type: "addStep", step: { id, type: "extrude", parts: textSolids(textsOf(s)[0]!)[figure]!, params: { depth: 2 } } }); assert.ok(r.ok); return r.ok ? r.value : s; };

test("[in_2705] the figures to extrude are the material of each letter, in reading order: the hole of an O is not one of them", () => {
  const solids = textSolids(rec({ words: "IOi" }));
  assert.equal(solids.length, 4, "I, O, and the two parts of i");
  assert.ok(solids[0]!.every((r) => r.startsWith("d/t_001.g0c")) && solids[1]!.every((r) => r.startsWith("d/t_001.g1c")) && solids[2]!.every((r) => r.startsWith("d/t_001.g2c")) && solids[3]!.every((r) => r.startsWith("d/t_001.g2c")));
  assert.deepEqual(stepsOfText(withStep(made(), 1), "t_001").map((st) => st.id), ["s_100"]);
  assert.deepEqual(stepsOfText(made(), "t_001"), []);
});

test("[in_2705] a step made from a letter follows the text when its words or font change, figure for figure, and is refused when its figure would be gone", () => {
  const s = withStep(made(), 1); // (the O is extruded)
  const font = apply(s, { type: "setText", id: "t_001", font: "dejavu-serif" });
  assert.ok(font.ok, whyOf(font));
  if (font.ok) assert.deepEqual(font.value.steps[0]!.parts, textSolids(textsOf(font.value)[0]!)[1], "the step is made from the O of the new font");
  const words = apply(s, { type: "setText", id: "t_001", words: "ABC" });
  assert.ok(words.ok, whyOf(words));
  if (words.ok) {
    assert.deepEqual(words.value.steps[0]!.parts, textSolids(textsOf(words.value)[0]!)[1], "the second figure of the old text is the second of the new: the B");
    assert.equal(String(words.value.steps[0]!.params.holes ?? "").split(";").filter(Boolean).length, 2, "with the two holes of a B");
    assert.equal(words.value.steps[0]!.params.depth, 2, "its depth is kept");
  }
  const shorter = apply(s, { type: "setText", id: "t_001", words: "I" });
  assert.ok(!shorter.ok && /step s_100 in History is made from a letter the changed text would not have/.test(shorter.error));
  const higher = apply(s, { type: "setText", id: "t_001", height: 20 });
  assert.ok(higher.ok && higher.value.steps[0] === s.steps[0], "a new height keeps the names, so the step is the same step");
});

// a rectangle drawn round the text and extruded as a plate, the letters left out of it: the outlines of the letters are the holes of the step's figure
const PLATE = ["d/l_901", "d/l_902", "d/l_903", "d/l_904"] as Ref[];
const withPlate = (s: Scene, extra: Ref[][] = []): Scene => {
  const holes = [...textSolids(textsOf(s)[0]!), ...extra];
  const r = apply(s, { type: "addStep", step: { id: "s_200", type: "extrude", parts: PLATE, params: { depth: 3, ...figureParams([{ outer: PLATE, holes }]) } } });
  assert.ok(r.ok);
  return r.ok ? r.value : s;
};

test("[in_2705] a plate with the letters as its holes is a step made from the text: it follows new words and a new font, hole for hole, and the text is not deleted from under it", () => {
  const s = withPlate(made()); // ("IO": the I and the O are holes of the plate)
  assert.deepEqual(stepsOfText(s, "t_001").map((st) => st.id), ["s_200"], "a letter that is a hole of the step's figure counts, not only one that is the figure");
  const del = apply(s, { type: "deleteText", id: "t_001" });
  assert.ok(!del.ok && /the step s_200 in History is made from this text: delete that step first/.test(del.error));
  const font = apply(s, { type: "setText", id: "t_001", font: "dejavu-serif" });
  assert.ok(font.ok, whyOf(font));
  if (font.ok) {
    const f = figuresOf(font.value.steps[0]!)[0]!;
    assert.deepEqual(f.outer, PLATE, "the plate's own sides are the same");
    assert.deepEqual(f.holes, textSolids(textsOf(font.value)[0]!), "its holes are the outlines of the letters in the new font");
    assert.ok(f.holes.flat().every((r) => r in font.value.parts), "every side a hole names is there");
    assert.equal(font.value.steps[0]!.params.depth, 3);
  }
  const words = apply(s, { type: "setText", id: "t_001", words: "ABC" });
  assert.ok(words.ok, whyOf(words));
  if (words.ok) {
    const now = textSolids(textsOf(words.value)[0]!);
    assert.deepEqual(figuresOf(words.value.steps[0]!)[0]!.holes, [now[0], now[1]], "the first two letters take the places of the two holes; the third is new and is not cut out by itself");
  }
  const fewer = apply(s, { type: "setText", id: "t_001", words: "O" });
  assert.ok(fewer.ok, whyOf(fewer));
  if (fewer.ok) assert.deepEqual(figuresOf(fewer.value.steps[0]!)[0]!.holes, textSolids(textsOf(fewer.value)[0]!), "the hole of the letter that is gone goes out of the plate; the plate is not refused");
  const t = textsOf(s)[0]!;
  const followed = textFollowed(s, t, { ...t, words: "O" });
  assert.ok(followed.ok && followed.value.gone === 1);
  const higher = apply(s, { type: "setText", id: "t_001", height: 20 });
  assert.ok(higher.ok && higher.value.steps[0] === s.steps[0], "a new height keeps the names, so the step is the same step");
});

test("[in_2705] a hole that is not of the text stays when the text changes: beside the letters in a plate, and inside an extruded letter", () => {
  const other = ["d/c_950"] as Ref[];
  const plate = apply(withPlate(made(), [other]), { type: "setText", id: "t_001", words: "O" });
  assert.ok(plate.ok, whyOf(plate));
  if (plate.ok) assert.deepEqual(figuresOf(plate.value.steps[0]!)[0]!.holes, [...textSolids(textsOf(plate.value)[0]!), other]);
  const s0 = made();
  const letter = apply(s0, { type: "addStep", step: { id: "s_100", type: "extrude", parts: textSolids(textsOf(s0)[0]!)[0]!, params: { depth: 2, ...figureParams([{ outer: textSolids(textsOf(s0)[0]!)[0]!, holes: [other] }]) } } });
  assert.ok(letter.ok);
  const serif = letter.ok ? apply(letter.value, { type: "setText", id: "t_001", font: "dejavu-serif" }) : letter;
  assert.ok(serif.ok, whyOf(serif));
  if (serif.ok) assert.deepEqual(figuresOf(serif.value.steps[0]!)[0], { outer: textSolids(textsOf(serif.value)[0]!)[0], holes: [other] }, "the I of the new font, with the circle drawn inside it still its hole");
});

test("[in_2705] the question and what is said afterwards know a plate cut by the letters: the steps are watched, and a letter that is gone is said to be no longer cut out", () => {
  const s = withPlate(made());
  const t = textsOf(s)[0]!;
  assert.match(String(textDialog(textStart(t, null), t, s).fields[0]!.note), /A step in History is made from its letters/);
  const fewer = textChanged(s, t, { words: "O", font: "dejavu-sans", height: 10, angle: 0, place: "keep" })!;
  assert.ok(fewer.watch, "a step is made from it");
  assert.match(fewer.said, /One letter that is gone is no longer cut out/);
  const more = textChanged(s, t, { words: "IOU", font: "dejavu-sans", height: 10, angle: 0, place: "keep" })!;
  assert.match(more.said, /One new figure is not in those steps yet/);
  const moved = textPlaced(s, textState({ words: "IO", font: "dejavu-sans", height: 10, angle: 0, place: "click" }, t), XY, [40, 2, 0]);
  assert.ok("command" in moved && moved.watch);
  assert.match(String(textDelete(s, textSolids(t)[0]!)?.why), /delete that step first/);
});

test("[in_2705] a run of the Text tool is refused when the history is the one it was, not when something is said: a change kept with a message stays, with its letters selected", () => {
  const s = createSession(kernel);
  const placed = textPlaced(scene(s), textState({ words: "IO", font: "dejavu-sans", height: 10, angle: 0, place: "click" }), XY, [0, 0, 0]);
  assert.ok("command" in placed);
  if (!("command" in placed)) return;
  const next = run(s, placed.command);
  assert.ok(!textRefused(s, next), "the text was made: the history moved on");
  const kept = textKept(next, [...placed.select, "d/none" as Ref], placed.said);
  assert.equal(kept.message, TEXT_WORDS.placed, "nothing else was said, so the tool's own words are");
  assert.deepEqual(kept.click.selection, placed.select, "the letters are selected; a figure that is not there is not");
  const noted = textKept({ ...next, message: "a step made after this cannot be made now" }, placed.select, placed.said);
  assert.equal(noted.message, "a step made after this cannot be made now", "what was said of a change that was kept is what is shown");
  assert.deepEqual(noted.click.selection, placed.select);
  const said = { ...next, message: "said of a change that was kept" };
  assert.ok(!textRefused(s, said), "a message with a new history is not a refusal");
  const again = run(next, placed.command); // (the same text a second time: refused)
  assert.ok(textRefused(next, again) && !!again.message);
  assert.equal(textsOf(scene(again)).length, 1);
});

test("[in_2705] a text is deleted whole; not while a step or a constraint is made from it, which is said; a line of it is not deleted by itself", () => {
  const s = made();
  const gone = apply(s, { type: "deleteText", id: "t_001" });
  assert.ok(gone.ok && !textsOf(gone.value).length && !Object.keys(gone.value.parts).some((r) => r.startsWith("d/t_001.")));
  const used = apply(withStep(s, 0), { type: "deleteText", id: "t_001" });
  assert.ok(!used.ok && /the step s_100 in History is made from this text: delete that step first/.test(used.error));
  const one = apply(s, { type: "deletePart", ref: "d/t_001.g0c0s0" as Ref } as never);
  assert.ok(!one.ok, "one side of a letter cannot be taken out of it");
  const all = apply(s, { type: "deleteParts", refs: ["d/t_001.g0c0s0" as Ref] });
  assert.ok(all.ok && !textsOf(all.value).length, "deleted with other parts (a sketch deleted whole), the text goes whole");
});

// ---------- the tool

test("[in_2705] Text is in the Sketch ring with the other sketch tools, has a keyboard action with no key of its own, and a key set on it starts it", () => {
  const items = ringItemsNow(createSession(kernel)) as { id: string; children?: { id: string; label: string; icon?: string; enabled: boolean }[] }[];
  const item = items.find((i) => i.id === "sketch")!.children!.find((c) => c.id === TEXT_ID)!;
  assert.equal(item.label, "Text");
  assert.ok(item.icon && item.enabled);
  const row = KEY_ACTIONS.find((a) => a.run === TEXT_ID)!;
  assert.deepEqual([row.id, row.label, row.group], ["text", "Text", "Sketch"]);
  assert.equal(settings.input.keys[row.id], undefined, "no default key");
  const keys = { ...settings.input.keys, [row.id]: ["j"] };
  assert.deepEqual(keyIntents({ kind: "key", key: "j", down: true, mods: { shift: false, ctrl: false, alt: false }, t: 0 }, { ...settings.input, keys }), [{ type: "runAction", id: TEXT_ID, key: true }]);
});

test("[in_2705] the question asks for the words, the font, the height and the angle, begins with the app's own answers, and says what it would refuse before it is closed", () => {
  const start = textStart(null, null);
  assert.deepEqual(start, { words: "", font: settings.text.font, height: settings.text.height, angle: 0, place: "click" });
  assert.deepEqual(textStart(null, { font: "dejavu-mono", height: 4, angle: 30 }), { words: "", font: "dejavu-mono", height: 4, angle: 30, place: "click" }, "the next text begins with the last answers");
  const d = textDialog(start, null, emptyScene());
  assert.equal(d.title, "Text");
  assert.deepEqual(d.fields.map((f) => [f.id, f.label, f.type]), [["words", "Text", "text"], ["font", "Font", "choice"], ["height", "Height (mm)", "number"], ["angle", "Angle (degrees)", "number"]]);
  assert.deepEqual(d.fields[1]!.choices!.map((c) => c.label), TEXT_FONTS.map((f) => f.name));
  const bad = textDialog({ ...start, words: "中" }, null, emptyScene());
  assert.match(String(bad.fields[0]!.note), /has no outline for/);
  assert.ok(!textAnswered({ ...start, words: "" }).ok);
  assert.ok(!textAnswered({ ...start, words: "A", angle: "x" }).ok);
  const a = textAnswered({ words: "A", font: "dejavu-sans", height: "12", angle: "45" });
  assert.ok(a.ok && a.value.height === 12 && a.value.angle === 45);
});

test("[in_2705] a text placed by its click starts where the click was, and the material of its letters is selected for Push pull", () => {
  const s = createSession(kernel);
  const placed = textPlaced(scene(s), textState({ words: "IO", font: "dejavu-sans", height: 10, angle: 0, place: "click" }), XY, [12, 7, 0]);
  assert.ok("command" in placed);
  if (!("command" in placed)) return;
  assert.equal(placed.said, TEXT_WORDS.placed);
  const next = run(s, placed.command);
  assert.equal(next.message, null);
  const t = textsOf(scene(next))[0]!;
  assert.deepEqual([t.words, t.font, t.height, t.angle, t.at[0], t.at[1], t.plane], ["IO", "dejavu-sans", 10, 0, 12, 7, XY]);
  assert.equal(placed.select.length, 2, "one figure for each letter");
  assert.ok(placed.select.every((r) => scene(next).parts[r]?.kind === "face"), "the letters are figures of the sketch");
  assert.equal(textOfSelection(scene(next), placed.select)?.id, t.id);
  assert.equal(textOfSelection(scene(next), [...placed.select, XY]), null, "a selection of more than the text is not the text");
  assert.ok("why" in textPlaced(scene(s), textState({ words: "A", font: "dejavu-sans", height: 10, angle: 0, place: "click" }), "d/p_404" as Ref, [0, 0, 0]));
});

test("[in_2705] a selected text is opened again by the same question: changed where it is, or put somewhere else by the next click", () => {
  const s = made();
  const t = textsOf(s)[0]!;
  assert.deepEqual(textStart(t, { font: "dejavu-mono" }), { words: "IO", font: "dejavu-sans", height: 10, angle: 0, place: "keep" }, "it begins with the text's own answers");
  const d = textDialog(textStart(t, null), t, s);
  assert.equal(d.title, "Edit text");
  assert.deepEqual(d.fields.at(-1)!.choices!.map((c) => c.value), ["keep", "click"]);
  assert.equal(textChanged(s, t, { words: "IO", font: "dejavu-sans", height: 10, angle: 0, place: "keep" }), null, "nothing changed is no change");
  const ch = textChanged(s, t, { words: "OK", font: "dejavu-sans", height: 5, angle: 0, place: "keep" })!;
  assert.deepEqual(ch.command, { type: "setText", id: "t_001", words: "OK", font: "dejavu-sans", height: 5, angle: 0 });
  assert.ok(!ch.watch);
  assert.ok(textChanged(withStep(s, 0), t, { words: "OK", font: "dejavu-sans", height: 10, angle: 0, place: "keep" })!.watch, "steps are made from it: they are watched when it changes");
  const moved = textPlaced(s, textState({ words: "IO", font: "dejavu-sans", height: 10, angle: 15, place: "click" }, t), XY, [40, 2, 0]);
  assert.ok("command" in moved && moved.command.type === "setText" && moved.command.id === "t_001");
  if ("command" in moved && moved.command.type === "setText") assert.deepEqual([moved.command.at, moved.command.angle], [[40, 2], 15]);
  // the pencil in the row of what is selected
  const bar = barOf({ bodies: [], play: null, consFor: null, consOn: [], face: null, gear: null, text: { at: [0, 0, 0] } } as never, null);
  assert.deepEqual(bar?.icons.map((i) => [i.id, i.icon]), [[TEXT_EDIT_ID, "text"]]);
});

test("[in_2705] Delete on a selected text is Delete text, refused with the reason while a step is made from it", () => {
  const s = made();
  const sel = textSolids(textsOf(s)[0]!)[0]!;
  const a = actionsFor(s, sel).filter((x) => x.id === "delete");
  assert.equal(a.length, 1);
  assert.deepEqual([a[0]!.label, a[0]!.enabled], ["Delete text", true]);
  assert.deepEqual(a[0]!.run(), { type: "deleteText", id: "t_001" });
  const held = textDelete(withStep(s, 0), sel)!;
  assert.match(String(held.why), /delete that step first/);
  assert.equal(textDelete(s, [XY]), null);
});

test("[in_2705] the tool waits for its click with the words it was given, shows the letters where the click would put them, and the ring item itself arms nothing", () => {
  const st = createState(createSession(kernel));
  assert.equal(reduce(st, { type: "runAction", id: TEXT_ID }, env).tool, null, "the page asks for the words first");
  const armed = armTextTool(st, textState({ words: "IO", font: "dejavu-sans", height: 10, angle: 0, place: "click" }), 0);
  assert.equal(armed.tool?.kind, "text");
  assert.equal(armed.tool?.text?.words, "IO");
  assert.ok([TEXT_WORDS.ask, TEXT_WORDS.askSketch].includes(armed.session.message as never));
  const shown = previewOf(scene(armed.session), { ...armed.tool!, plane: XY, cursor: [5, 5, 0] });
  assert.ok(shown, "the letters are drawn at the pointer");
  const t = textsOf(made())[0]!;
  const moving = armTextTool(st, textState({ words: "IO", font: "dejavu-sans", height: 10, angle: 0, place: "click" }, t), 0, t.plane);
  assert.deepEqual([moving.tool?.plane, moving.tool?.text?.editing, moving.session.message], [XY, "t_001", TEXT_WORDS.askMove]);
});

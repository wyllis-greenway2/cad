// The Text tool (`dec_feature_text`, `in_2703`, `in_2704`): what its question asks and what its answers make. The text is typed in a question (the words, the font, the height, the angle); a new text then waits
// for the click that says where it starts, on the plane of the open sketch or on a flat face; a text that is there already is changed in place, or put somewhere else on its plane by the next click. The
// letters are figures of the sketch, so the Extrude that is there already makes them stand out of the body or cuts them into it. Pure: the question is a description, the answers a command.
import type { Ref } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import type { Result } from "../shared/result.ts";
import { ok, err } from "../shared/result.ts";
import { settings } from "../shared/settings.ts";
import type { Scene } from "../operation/scene.ts";
import { nextId } from "../operation/scene.ts";
import type { Command } from "../operation/commands.ts";
import { localOf } from "../operation/part.ts";
import { loopFaceRef } from "../operation/loops.ts";
import { TEXT_FONTS, textFont, textOutline } from "../operation/textfont.ts";
import type { TextRecord } from "../operation/text.ts";
import { textOfPart, textSolids, stepsOfText, textFollowed, deleteText, textsOf, ROUND_FACE } from "../operation/text.ts";
import type { Dialog } from "./transfer.ts";
import type { TextState } from "./tools.ts";

/** The ring's item and the keyboard action (a new text, or the selected text opened again), and the bubble beside a selected text. */
export const TEXT_ID = "tool:text";
export const TEXT_EDIT_ID = "text:edit";

/** The words of the tool, in one place. */
export const TEXT_WORDS = {
  label: "Text",
  ask: "Text: click where the text starts, on a plane or a flat face (Esc to leave)",
  askSketch: "Text: click where the text starts (Esc to leave)",
  askMove: "Text: click where the text is to start now (Esc leaves it where it is)",
  edit: "Edit text: change its words, font, height or angle, or put it somewhere else",
  placed: "The letters are selected: Push pull adds them to the body, or cuts them into it with a depth below the face",
  noSurface: "Text: click on a plane or a flat face to put the text on",
  refused: "Text: that could not be done, and nothing was changed",
  round: ROUND_FACE,
} as const;

/** What the question is answered with. `place`: for a text that is there already, whether it stays where it is or the next click says where it starts. */
export interface TextAnswers { words: string; font: string; height: number; angle: number; place: "keep" | "click" }

/** The one text the selection is of (its lines, its corners or the figures of its letters, and nothing else), or null. */
export function textOfSelection(scene: Scene, sel: readonly Ref[]): TextRecord | null {
  if (!sel.length || !textsOf(scene).length) return null;
  const first = textOfPart(scene, sel[0]!);
  return first && sel.every((r) => textOfPart(scene, r)?.id === first.id) ? first : null;
}
/** Where the bubble of a selected text stands: where its line begins. */
export function textAnchor(scene: Scene, rec: TextRecord): Vec3 | null {
  const pl = scene.parts[rec.plane];
  if (pl?.kind !== "plane") return null;
  return [pl.at[0] + pl.u[0] * rec.at[0] + pl.v[0] * rec.at[1], pl.at[1] + pl.u[1] * rec.at[0] + pl.v[1] * rec.at[1], pl.at[2] + pl.u[2] * rec.at[0] + pl.v[2] * rec.at[1]];
}

/** What the question begins with: the selected text's own answers, or the last ones given (`last`), or the app's (`settings.text`). */
export function textStart(editing: TextRecord | null, last: Partial<TextAnswers> | null): TextAnswers {
  if (editing) return { words: editing.words, font: editing.font, height: editing.height, angle: editing.angle, place: "keep" };
  const font = last?.font && textFont(last.font) ? last.font : textFont(settings.text.font) ? settings.text.font : TEXT_FONTS[0]!.id;
  return { words: "", font, height: last?.height && Number.isFinite(last.height) ? last.height : settings.text.height, angle: last?.angle && Number.isFinite(last.angle) ? last.angle : 0, place: "click" };
}
/** The question. Its notes say what the answers so far would be refused for, so nothing is refused by surprise after it is closed. */
export function textDialog(v: TextAnswers, editing: TextRecord | null, scene: Scene, errors: Readonly<Record<string, string>> = {}): Dialog {
  const laid = v.words === "" ? null : textOutline({ words: v.words, font: v.font, height: Number(v.height) });
  const used = editing ? stepsOfText(scene, editing.id).length : 0;
  const d: Dialog = {
    title: editing ? "Edit text" : "Text",
    ok: editing ? "Change" : "Place",
    fields: [
      { id: "words", label: "Text", type: "text", value: v.words, note: laid && !laid.ok ? laid.error.replace(/^Text: /, "") : !used ? `One line, up to ${settings.text.maxLetters} characters.` : used === 1 ? `One line, up to ${settings.text.maxLetters} characters. A step in History is made from its letters: it follows the change, letter for letter.` : `One line, up to ${settings.text.maxLetters} characters. ${used} steps in History are made from its letters: they follow the change, letter for letter.` },
      { id: "font", label: "Font", type: "choice", value: v.font, choices: TEXT_FONTS.map((f) => ({ value: f.id, label: f.name })) },
      { id: "height", label: "Height (mm)", type: "number", length: true, value: v.height, note: `The height of a capital letter, from ${settings.text.minHeight} to ${settings.text.maxHeight} mm.` },
      { id: "angle", label: "Angle (degrees)", type: "number", value: v.angle, note: "How far the line of text is turned, counter-clockwise, from the plane's own direction across." },
      ...(editing ? [{ id: "place", label: "Place", type: "choice" as const, value: v.place, choices: [{ value: "keep", label: "Where it is" }, { value: "click", label: "Where I click next" }] }] : []),
    ],
  };
  // (asked again after a refusal, the words were typed even if no box has been touched since: a press outside does not throw them away)
  return { ...d, ...(Object.keys(errors).length ? { stays: true as const } : {}), fields: d.fields.map((f) => (errors[f.id] ? { ...f, error: errors[f.id]!, ...(f.id === "words" ? { note: "" } : {}) } : f.id === "words" && Object.keys(errors).length ? { ...f, note: "" } : f)) };
}
/** The field a refusal of `textAnswered` is about. */
export const textFieldOf = (error: string): "angle" | "height" | "font" | "words" => (/the angle/.test(error) ? "angle" : /the height/.test(error) ? "height" : /no font called|has no outlines,/.test(error) ? "font" : "words");
/** The answers as numbers and words that make a text, or why they do not (the words `textOutline` refuses them with). */
export function textAnswered(v: Partial<Record<keyof TextAnswers, unknown>>): Result<TextAnswers> {
  const a: TextAnswers = { words: String(v.words ?? ""), font: String(v.font ?? ""), height: Number(v.height), angle: Number(v.angle ?? 0), place: v.place === "click" ? "click" : "keep" };
  if (!Number.isFinite(a.angle)) return err("Text: the angle is a number of degrees");
  const laid = textOutline(a);
  return laid.ok ? ok(a) : laid;
}
/** The tool that waits for the click: a new text, or (`editing`) one that is put somewhere else on its plane. */
export const textState = (a: TextAnswers, editing?: TextRecord): TextState => ({ words: a.words, font: a.font, height: a.height, angle: a.angle, ...(editing ? { editing: editing.id } : {}) });

/** The figures to select when a text is placed or changed: the material of each of its letters, as the faces the sketch derives from them. */
const letterFaces = (rec: TextRecord): Ref[] => textSolids(rec).map((sides) => loopFaceRef(sides));

/**
 * The click of the Text tool on a plane: a new text that starts at `at`, or the text being moved put there. The command, what to select afterwards (the letters, ready for Push pull) and what is said.
 * `watch`: steps of the History are made from the text, so they are watched for breaking when it changes.
 */
export function textPlaced(scene: Scene, text: TextState, plane: Ref, at: Vec3): { command: Command; select: Ref[]; said: string; watch: boolean } | { why: string } {
  const pl = scene.parts[plane];
  if (pl?.kind !== "plane") return { why: TEXT_WORDS.noSurface };
  const [x, y] = localOf(pl, at);
  if (text.editing) {
    const was = textsOf(scene).find((t) => t.id === text.editing);
    if (!was) return { why: "Text: the text that was being placed is not there any more" };
    const now: TextRecord = { ...was, words: text.words, font: text.font, height: text.height, angle: text.angle, at: [x, y] };
    return { command: { type: "setText", id: was.id, words: now.words, font: now.font, height: now.height, angle: now.angle, at: now.at }, select: letterFaces(now), said: changedSaid(scene, was, now), watch: stepsOfText(scene, was.id).length > 0 };
  }
  const rec: TextRecord = { id: nextId(scene, "t"), plane, words: text.words, font: text.font, height: text.height, at: [x, y], angle: text.angle };
  return { command: { type: "addText", record: rec }, select: letterFaces(rec), said: TEXT_WORDS.placed, watch: false };
}
/**
 * What a run of the Text tool's command came to (`was` the session before it, `now` the one `run` gave back). Refused is told by the history being the one it was, never by a message being there: `run` also
 * gives a message with a change it kept (a constraint that holds nothing now, a later step that cannot be made, a step's note), and that change is then in the history and in undo.
 */
export const textRefused = (was: { history: unknown }, now: { history: unknown }): boolean => now.history === was.history;
/** The session after a text was placed or changed: the letters selected (those that are there), and what is said, which is what `run` said of the change when it said something, else the tool's own words. */
export function textKept<S extends { message?: string | null; click: { selection: readonly Ref[] }; history: { scene: Scene } }>(now: S, select: readonly Ref[], said: string): S {
  const parts = now.history.scene.parts;
  return { ...now, message: now.message ?? said, click: { ...now.click, selection: select.filter((r) => r in parts) } };
}
/** A text changed where it stands (the question answered with "Where it is"). */
export function textChanged(scene: Scene, was: TextRecord, a: TextAnswers): { command: Command; select: Ref[]; said: string; watch: boolean } | null {
  if (a.words === was.words && a.font === was.font && a.height === was.height && a.angle === was.angle) return null;
  const now: TextRecord = { ...was, words: a.words, font: a.font, height: a.height, angle: a.angle };
  return { command: { type: "setText", id: was.id, words: a.words, font: a.font, height: a.height, angle: a.angle }, select: letterFaces(now), said: changedSaid(scene, was, now), watch: stepsOfText(scene, was.id).length > 0 };
}
/**
 * What is said after a text is changed. When steps are made from it: that they changed with it; that the letters which are new are figures of the sketch no step uses yet (nothing is extruded or cut by
 * itself); and that a letter which is gone is no longer cut out of the figure drawn round the text (its hole went with it).
 */
function changedSaid(scene: Scene, was: TextRecord, now: TextRecord): string {
  if (!stepsOfText(scene, was.id).length) return "Text changed";
  const followed = now.words !== was.words || now.font !== was.font ? textFollowed(scene, was, now) : null;
  const gone = followed?.ok ? followed.value.gone : 0;
  const more = textSolids(now).length - textSolids(was).length;
  const said = ["Text changed, and the steps made from its letters with it"];
  if (more > 0) said.push(more === 1 ? "One new figure is not in those steps yet: select it and use Push pull" : `${more} new figures are not in those steps yet: select them and use Push pull`);
  if (gone > 0) said.push(gone === 1 ? "One letter that is gone is no longer cut out" : `${gone} outlines of letters that are gone are no longer cut out`);
  return said.join(". ");
}

/** Delete on a selected text: the whole text goes ("Delete text"); refused, with the reason, while a step, a constraint or a drawn line is made from it. */
export function textDelete(scene: Scene, sel: readonly Ref[]): { command: Command; why: string | null } | null {
  const rec = textOfSelection(scene, sel);
  if (!rec) return null;
  const r = deleteText(scene, rec.id);
  return { command: { type: "deleteText", id: rec.id }, why: r.ok ? null : r.error };
}

/** The first thing under a click is a round face of a body: a text cannot be put on it (said, not passed through to the plane behind it). */
export function roundFaceFirst(scene: Scene, under: readonly Ref[]): boolean {
  const p = under.length ? scene.parts[under[0]!] : undefined;
  return p?.kind === "plane" && p.origin === "body" && !!(p.curved || p.round || p.rounded || p.sphere || p.cone);
}

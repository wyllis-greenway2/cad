// The path repeat of a drawn figure (`dec_path_repeat`, step (b), `in_840` to `in_843`): the figure and the lines and arcs of the path selected, a dialog for the rules (drawn with a picture of where the copies stand), and the
// command that makes the repeat (or changes the rules of one that is there). The arithmetic is `operation/pathrepeat.ts`; the copies are made from the record by `operation/repeat.ts`.
import type { Ref } from "../shared/ref.ts";
import type { Result } from "../shared/result.ts";
import { ok, err } from "../shared/result.ts";
import { typedNumber } from "../shared/numbers.ts";
import { typedLength, lengthWithUnit, lengthTypedText } from "../shared/units.ts";
import type { Command } from "../operation/commands.ts";
import type { Scene } from "../operation/scene.ts";
import { nextId } from "../operation/scene.ts";
import type { Part } from "../operation/part.ts";
import type { PatternRecord } from "../operation/repeat.ts";
import { pathRepeatOf } from "../operation/repeat.ts";
import type { Path, Rules, RepeatNumbers } from "../operation/pathrepeat.ts";
import { placeAlong, numbersOf, rulesFrom, lengthOf, PATH_NUMBERS } from "../operation/pathrepeat.ts";
import { pathMaps, readPath, bodyPlaces, pathPlaneOf } from "../operation/pathmaps.ts";
import { readSpacePath, rolledOf } from "../operation/spacepath.ts";
import { BODY_OBJECT } from "./engine.ts";
import { figurePartsOf } from "./objects.ts";
import type { Session } from "./session.ts";
import { scene as sceneOf, selection as selectionOf } from "./session.ts";
import type { Dialog, Field } from "./transfer.ts";
import { pathPicture } from "./pathdrawing.ts";
import { featureOf, FEATURE_CAN, FEATURE_WORDS } from "../operation/featurerepeat.ts";
import { featureAsked, featureName } from "./featurerepeat.ts";

export interface PathRepeatValues { by: string; value: string; ends: string; startInset: string; endInset: string; corners: string; offset: string; turn: string; reverse: string; /** the whole row walked along the path (`in_909`), mm */ shift?: string; /** a repeat begun on a feature (`dec_feature_feature_repeat`): "feature" repeats it, "body" the whole body */ what?: string }
export const pathRepeatStart = (): PathRepeatValues => ({ by: "distance", value: lengthTypedText(20), ends: "fit", startInset: "0", endInset: "0", corners: "ignore", offset: "0", turn: "keep", reverse: "start", shift: "0" });
/** A number of the rule as the text of its box in the dialog: it is read back when the dialog is answered, so it keeps the three places the rule is kept with and does not follow the Decimals choice. */
const fmt = (n: number): string => String(Math.round(n * 1000) / 1000);
/** A length of the rule in its box: in the system in use, as the box is read. */
const len = (n: number): string => lengthTypedText(Math.round(n * 1000) / 1000);

/** What the selection says: the figure to repeat (the parts of the faces selected), the lines and arcs of the path (selected lines that are not the figure's own), the plane, and, when a repeat that is there is selected, that one to change. */
export interface PathRepeatTarget {
  figure: Ref[]; path: Ref[]; plane: Ref; edit?: PatternRecord;
  /** a body repeated along the path (`in_844`): the body (and its name, when it is one of several) and, for one already repeated, the step to change */
  body?: { ref: Ref; one?: string; /** the body's name when the repeat was made, to find it again */ src?: string; step?: string; params?: number[]; /** one feature of the body can be repeated in its place (`dec_feature_feature_repeat`, `in_2704`): its step; the dialog asks which of the two */ feature?: string };
}
export function pathRepeatTarget(session: Session): Result<PathRepeatTarget> {
  const sc = sceneOf(session);
  const sel = selectionOf(session).map((r) => sc.parts[r]).filter((p): p is Part => !!p);
  for (const p of sel) { const rec = pathRepeatOf(sc, p.ref); if (rec) return ok({ figure: rec.parts, path: rec.path ?? [], plane: rec.plane, edit: rec }); }
  // a body, with the lines of a path (or a body that a path repeat made, to change its rules)
  const bodies = sel.filter((p): p is Extract<Part, { kind: "body" }> => p.kind === "body");
  if (bodies.length) {
    if (bodies.length > 1) return err("select one body to repeat");
    const body = bodies[0]!;
    const own = body.ref !== BODY_OBJECT && body.id ? body.id : undefined;
    const lines = sel.filter((p) => p.kind === "line").map((p) => p.ref); // (drawn lines and the edges of bodies, on any planes: a path in space, `in_1301`)
    // (a body the repeat made, or the one it was made from, selected alone: its rules are changed; with lines selected too it is a new repeat)
    const made = lines.length ? undefined : sc.steps.find((st) => st.type === "pattern" && st.params.mode === "path" && (!!body.id && (body.id === `x_${st.id}` || body.id.startsWith(`x_${st.id}.`)) || st.parts.includes(body.ref) || (!!body.id && st.params.src === body.id) || (own !== undefined && st.params.body === own)));
    if (made) {
      const path = String(made.params.path ?? "").split(",").filter(Boolean) as Ref[];
      const plane = pathPlaneOf(sc, path);
      const feature = featureOf(made); // (a path repeat of one feature: it is still of that feature, and the dialog can turn it to the whole body)
      return ok({ figure: [], path, plane: plane.ok ? plane.value : "" as Ref, body: { ref: body.ref, ...(own ? { one: own } : {}), step: made.id, params: Array.from({ length: PATH_NUMBERS }, (_, i) => Number(made.params[`pr${i}`])), ...(feature ? { feature } : {}) } });
    }
    const path = lines;
    if (!path.length) return err("select the lines or arcs of the path, with the body");
    const plane = pathPlaneOf(sc, path);
    return ok({ figure: [], path, plane: plane.ok ? plane.value : "" as Ref, body: { ref: body.ref, ...(own ? { one: own } : {}), ...(body.id ? { src: body.id } : {}) } });
  }
  // a face of a feature of a body, with the lines of a path (`dec_feature_feature_repeat`, `in_2704` F8): that feature is repeated along the path on its body, and the dialog offers the whole body beside it
  const ofBody = sel.filter((p) => p.kind === "plane" && p.origin === "body");
  if (ofBody.length) {
    const found = featureAsked(sc, ofBody, { row: null });
    if (!found) return err("select the body (double-click it) or a face of the feature to repeat, with the lines or arcs of the path it follows"); // (a face of the extrusion that made the body, or one no step owns up to)
    if (found.kind !== "feature") return err(`that face's feature cannot be repeated on its own yet (${FEATURE_CAN}): select the body, with the lines of the path, to repeat all of it`);
    const body = sc.parts[found.body];
    const path = sel.filter((p) => p.kind === "line").map((p) => p.ref);
    if (body?.kind !== "body") return err("select one body to repeat");
    if (!path.length) return err("select the lines or arcs of the path, with the face of the feature");
    const own = body.ref !== BODY_OBJECT && body.id ? body.id : undefined;
    const plane = pathPlaneOf(sc, path);
    return ok({ figure: [], path, plane: plane.ok ? plane.value : "" as Ref, body: { ref: body.ref, ...(own ? { one: own } : {}), ...(body.id ? { src: body.id } : {}), feature: found.step } });
  }
  const faces = sel.filter((p): p is Extract<Part, { kind: "face" }> => p.kind === "face" && p.origin === "drawn");
  const figure = [...new Set(faces.flatMap((f) => figurePartsOf(sc, f)))];
  const path = sel.filter((p) => p.kind === "line" && p.origin === "drawn" && !figure.includes(p.ref)).map((p) => p.ref);
  if (!figure.length) return err("select the figure to repeat (a closed shape) or a body, and the lines or arcs of the path it follows");
  if (!path.length) return err("select the lines or arcs of the path, with the figure");
  const first = figure.map((r) => sc.parts[r]).find((p) => p?.kind === "corner" || p?.kind === "circle");
  const corner = first?.kind === "circle" ? sc.parts[first.center] : first;
  const plane = corner?.plane;
  if (!plane) return err("the figure is not drawn on a plane");
  return ok({ figure, path, plane });
}
export const whyNoPathRepeat = (session: Session): string | null => { const t = pathRepeatTarget(session); return t.ok ? null : t.error; };

/** The values of the dialog for a repeat that is there (a figure's record, or the numbers of a body's step). */
export function pathRepeatValuesOf(rec: { params: readonly number[] }): PathRepeatValues {
  const n = rulesFrom(rec.params);
  if (!n.ok) return pathRepeatStart();
  const r = n.value.rules;
  return { by: r.spacing.by, value: r.spacing.by === "count" ? fmt(r.spacing.count) : len(r.spacing.distance), ends: r.ends ?? "fit", startInset: len(r.startInset ?? 0), endInset: len(r.endInset ?? 0), corners: r.corners ?? "ignore", offset: len(r.offset ?? 0), shift: len(r.shift ?? 0), turn: n.value.turn ? "turn" : "keep", reverse: n.value.reverse ? "other" : "start" };
}

/** The rules typed, or why they are not any. */
export function pathRepeatNumbers(v: PathRepeatValues): Result<RepeatNumbers> {
  const by = v.by === "count" ? "count" : "distance";
  const value = by === "count" ? typedNumber(v.value) : typedLength(v.value);
  const [i0, i1, off] = [typedLength(v.startInset === "" ? "0" : v.startInset), typedLength(v.endInset === "" ? "0" : v.endInset), typedLength(v.offset === "" ? "0" : v.offset)];
  const shift = typedLength((v.shift ?? "") === "" ? "0" : v.shift!);
  if (value === null) return err(by === "count" ? "type how many copies, a whole number" : "type the distance between copies as a number");
  if (i0 === null || i1 === null || off === null || shift === null) return err("type the insets, the offset and the shift as numbers");
  const ends = v.ends === "remainder" || v.ends === "centre" ? v.ends : "fit";
  const corners = v.corners === "each" || v.corners === "inward" ? v.corners : "ignore";
  const rules: Rules = { spacing: by === "count" ? { by, count: value } : { by, distance: value }, ends, startInset: i0, endInset: i1, corners, offset: off, shift };
  return ok({ rules, turn: v.turn === "turn", reverse: v.reverse === "other" });
}

const record = (t: PathRepeatTarget, params: number[]) => ({ plane: t.plane, path: t.path, params });
/** The numbers a target starts the dialog with: the repeat's own, or the usual. */
export const pathRepeatValuesFor = (t: PathRepeatTarget): PathRepeatValues => ({ ...(t.edit ? pathRepeatValuesOf(t.edit) : t.body?.params ? pathRepeatValuesOf({ params: t.body.params }) : pathRepeatStart()), ...(t.body?.feature ? { what: "feature" } : {}) });
/** Is it the feature, not the whole body, that the dialog's answers repeat? Only for a repeat begun on a feature; the feature until the other is chosen. */
const ofFeature = (t: PathRepeatTarget, v: PathRepeatValues): boolean => !!t.body?.feature && v.what !== "body";
/** The dialog: the rules, and a picture of the path with the places the copies stand at. `ctx` is what the selection gave. */
/** The fields that say where copies stand along a path, and a picture of them: the spacing, the end rule, the corners, the insets, the offset. `what` names what the first place is ("figure", "body", "hole"). */
function pathRuleFields(v: PathRepeatValues, path: Result<Path> | null, what: string, label = "Where the copies stand"): { picture: Field; fields: Field[] } {
  const closed = !!(path?.ok && path.value.closed);
  const n = pathRepeatNumbers(v);
  const placed = path?.ok && n.ok ? placeAlong(path.value, n.value.rules) : null;
  const copies = Math.max(0, (placed?.ok ? placed.value.frames.length : 1) - 1);
  const first = what === "hole" ? "" : what === "body" ? ` (the first is the body itself, so ${copies} copies)` : what === "feature" ? ` (the first is the feature itself, so ${copies} copies)` : ` (the first is the figure itself, so ${copies} copies)`;
  const note = !path ? "" : !path.ok ? path.error : !n.ok ? n.error : placed && !placed.ok ? placed.error : placed?.ok ? `${placed.value.frames.length} places${first}${placed.value.spacing !== null ? `, ${lengthWithUnit(placed.value.spacing)} apart` : ""}; the path is ${lengthWithUnit(lengthOf(placed.value.path))} long${n.value.rules.offset ? " after the offset" : ""}` : "";
  const by = v.by === "count" ? "count" : "distance";
  return {
    picture: { id: "picture", label, type: "picture", value: pathPicture(path?.ok ? path.value : null, placed?.ok ? placed.value.frames.map((f) => ({ at: f.at, corner: f.corner })) : [], n.ok && n.value.rules.offset && placed?.ok ? placed : null), note },
    fields: [
      { id: "by", label: "Spacing", type: "choice", layout: "chips", value: by, choices: [{ value: "distance", label: "A distance apart" }, { value: "count", label: what === "hole" ? "A number, equally divided" : "A number, equally divided" }] },
      { id: "value", label: by === "count" ? (what === "hole" ? "How many holes" : what === "body" ? "How many (the body itself is one)" : what === "feature" ? "How many (the feature itself is one)" : "How many (the figure itself is one)") : (what === "hole" ? "Distance between holes (mm)" : "Distance between copies (mm)"), type: "text", value: v.value },
      ...(by === "distance" && v.corners === "ignore" ? [{ id: "ends", label: "At the end of the path", type: "choice" as const, layout: "chips" as const, value: v.ends === "remainder" || v.ends === "centre" ? v.ends : "fit", choices: [{ value: "fit", label: "Adjust the spacing to land on the end" }, { value: "remainder", label: "Leave the rest at the end" }, { value: "centre", label: "Centre them" }] }] : []),
      { id: "corners", label: "Corners", type: "choice", layout: "chips", value: v.corners === "each" || v.corners === "inward" ? v.corners : "ignore", choices: [{ value: "ignore", label: "Not special" }, { value: "each", label: what === "hole" ? "A hole at every corner, each side divided" : "A copy at every corner, each side divided" }, { value: "inward", label: "Work in from each corner" }], note: by === "count" && v.corners === "inward" ? "working in from the corners needs a distance, not a number" : "" },
      ...(!closed && v.corners === "ignore" ? [{ id: "startInset", label: what === "hole" ? "First hole this far from the start (mm)" : "First copy this far from the start (mm)", type: "text" as const, value: v.startInset }, { id: "endInset", label: what === "hole" ? "Last hole this far from the end (mm)" : "Last copy this far from the end (mm)", type: "text" as const, value: v.endInset }] : []),
      { id: "offset", label: what === "hole" ? "Move the path in from the edge (mm; a negative number goes out)" : "Offset the path sideways (mm; to its left, a negative number to the right)", type: "text", value: v.offset, note: "for an outline drawn counter-clockwise, the left is the inside" },
      { id: "shift", label: closed ? "Walk them round the loop (mm)" : "Shift them along the line (mm)", type: "text", value: v.shift ?? "0", note: closed ? "turns every place round the path, as far as typed" : "moves the whole row along the line; a place that goes past an end is left out" },
    ],
  };
}

/** The dialog: the rules, and a picture of the path with the places the copies stand at. `t` is what the selection gave. */
export function pathRepeatDialog(session: Session, t: PathRepeatTarget, v: PathRepeatValues): Dialog {
  const sc = sceneOf(session);
  const feature = ofFeature(t, v);
  const what = feature ? "feature" : t.body ? "body" : "figure";
  const plane = sc.parts[t.plane];
  const space = t.body && plane?.kind !== "plane" ? readSpacePath((r) => sc.parts[r], t.path, v.reverse === "other") : null; // (a path in space is drawn laid straight)
  const path = plane?.kind === "plane" ? readPath(sc, t.path, plane, v.reverse === "other") : space ? (space.ok ? ok(rolledOf(space.value)) : space) : null;
  const r = pathRuleFields(v, path, what);
  const changing = !!t.edit || !!t.body?.step;
  return {
    title: changing ? "Path repeat: change the rules" : feature ? "Path repeat of a feature" : t.body ? "Path repeat of a body" : "Path repeat",
    ok: changing ? "Change" : "Repeat",
    fields: [
      // a repeat begun on a feature: this feature, or the whole body (`in_2704`: offered, never chosen without a word)
      ...(t.body?.feature ? [{ id: "what", label: FEATURE_WORDS.field, type: "choice" as const, layout: "chips" as const, value: feature ? "feature" : "body", choices: [{ value: "feature", label: FEATURE_WORDS.feature }, { value: "body", label: FEATURE_WORDS.body }], note: feature ? FEATURE_WORDS.featureTitle(featureName(sc, t.body.feature)) : FEATURE_WORDS.bodyTitle }] : []),
      r.picture,
      ...r.fields,
      { id: "turn", label: "The copies", type: "choice", layout: "chips", value: v.turn === "turn" ? "turn" : "keep", choices: [{ value: "keep", label: "Keep their direction" }, { value: "turn", label: "Turn with the path" }] },
      { id: "reverse", label: "Count from", type: "choice", layout: "chips", value: v.reverse === "other" ? "other" : "start", choices: [{ value: "start", label: "The path's first end" }, { value: "other", label: "Its other end" }] },
    ],
  };
}

/** The command that makes the repeat (or changes the rules of the one selected), after the rules are tried on the path: a refusal says why. */
export function pathRepeatCommand(session: Session, t: PathRepeatTarget, v: PathRepeatValues): Result<Command> {
  const sc: Scene = sceneOf(session);
  const n = pathRepeatNumbers(v);
  if (!n.ok) return n;
  const params = numbersOf(n.value);
  if (t.body) { // a body: a step of the history with the numbers (`pr0` to `pr8`) and the path's lines
    const numbers = Object.fromEntries(params.map((x, i) => [`pr${i}`, x]));
    const tried = bodyPlaces(sc, { path: t.path, params });
    if (!tried.ok) return tried;
    if (tried.value.places.length > 200) return err("that is more than 200 copies");
    // (the step says which feature it repeats, when it is one and not the whole body; a step that is changed is told either way, `dec_feature_feature_repeat`)
    if (t.body.step) return ok({ type: "setStepParams", id: t.body.step, params: { ...numbers, ...(t.body.feature ? { feature: ofFeature(t, v) ? t.body.feature : "" } : {}) } });
    return ok({ type: "addStep", step: { id: nextId(sc, "s"), type: "pattern", parts: [t.body.ref], params: { mode: "path", path: t.path.join(","), ...numbers, ...(t.body.one ? { body: t.body.one } : {}), ...(t.body.src ? { src: t.body.src } : {}), ...(ofFeature(t, v) ? { feature: t.body.feature! } : {}), byPlace: 1 /* (copies of a feature keep their names when the count changes, `graph.ts`) */ } } });
  }
  const tried = pathMaps(sc, record(t, params));
  if (tried.why) return err(tried.why);
  if (tried.maps.length > 200) return err("that is more than 200 copies");
  return ok(t.edit ? { type: "setPattern", id: t.edit.id, params } : { type: "pattern", id: nextId(sc, "q"), kind: "path", parts: t.figure, plane: t.plane, params, path: t.path });
}

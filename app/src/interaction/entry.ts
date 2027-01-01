// What the view shows while a tool or an operation is running: the figure or prism being made and the number chip. Derived from the state; nothing here changes it.
import { gearBodyName } from "./panels.ts";
import { modelCutsBody } from "../operation/modelkinds.ts";
import { localOf } from "../operation/part.ts";
import { typedNumber, roundedText, angleText } from "../shared/numbers.ts";
import { typedLength, lengthText, lengthBoxText, lengthWithUnit, unitAfter, unitName, units, liveLength } from "../shared/units.ts";
import { GEAR_HINTS, CAM_HINTS, PLANETARY_HINTS, gearTitle, camTitle, boreHint, PULLEY_HINTS } from "./gearhelp.ts";
import { genevaCentres } from "../operation/geneva.ts";
import type { Vec3 } from "../math/vec.ts";
import type { Scene } from "../operation/scene.ts";
import type { Plane } from "../operation/part.ts";
import type { Tool, Preview } from "./tools.ts";
import { FIELDS, previewOf, rectEnd, circleRadius, lineNext, arcOf, arcRadiusShort, gearFields, gearLive, gearGuard, meshSuggestion, camSpecOf, camFieldsOf, planetaryInfo, gearChanged, gearProblem, camProblemOf, isGearLength } from "./tools.ts";
import type { Op } from "./operations.ts";
import type { Gizmo } from "./gizmo.ts";
import type { Camera } from "./camera.ts";
import { basis } from "./camera.ts";
import { settings } from "../shared/settings.ts";
import { add, sub, scale, dot } from "../math/vec.ts";
import { anglesOf, fromAngles } from "../math/rotation.ts";
import { SCALE_POINT_WORDS, SCALE_SIZE_FIELD, SCALE_ONE_SIZE_FIELD, scalesBody, sizeAxis, sizeAtFactor, sizeTypedNow } from "./scalepoint.ts";
import { OP_FIELD, OP_UNIT, valueOf, turnAngles, sizeShown, isLocked, sectionsOf, stationSizes, edgeIsChamfer, takesInward, nothingLeft, lengthOp, refusedNow, pushedThrough } from "./operations.ts";
import { advanceOf } from "./revolve.ts";
import { loftNumbers, loftGapNumbers } from "./loft.ts";
import { modelEntry, modelTarget, modelChanged } from "./modeltool.ts";
import { solidFields } from "./control/solids.ts";
import { SOLIDS } from "../operation/solidshapes.ts";

export interface EntryField { /** a surface clearance's sizes beside the number (`ui/chip.ts`) */ before?: { name: string; value: string }[]; more?: { name: string; value: string }[]; plain?: true; /** a word before the number that says what it is the number of */ tag?: string; /** a count (edges, copies, teeth): a whole number, so the bubble has no sign button and a phone's number pad has no point (`in_2808`) */ whole?: true; /** the lock by the number can be pressed: it keeps the number of the step (`in_2066`) */ pullLock?: true; /** the number typed is not one that is taken: its lock does not show as closed */ refused?: true; /** a number that is never kept as a constraint (a line's angle): it has no lock (`in_4151`) */ noLock?: true; /** the heading the number is listed under (a model with many numbers: the box groups them and lets a group be folded) */ section?: string; /** the number was just taken back to one that makes a gear: it flashes red (`in_690`) */ bad?: boolean; /** a line that says what the number is (the gear box, `in_685`) */ hint?: string; label: string; value: string; active: boolean; typed: boolean; /** a short name shown in front of the number when there are several (X Y Z) */ short?: string; /** which numbered field of its operation it is, when the operation has several bubbles */ index?: number; /** the unit of this field when it is not the entry's (a position and a rotation in one bubble) */ unit?: string; /** a field with a few named values is a toggle button, not a number: the names, and `value` is the place of the one chosen (`in_1175`) */ choices?: string[]; /** a radius's little fillet-or-chamfer toggle (`in_1245`): the field that holds the kind (the number the toggle types), the kind it has now (0 a fillet, 1 a chamfer) and the names of the two */ toggle?: { index: number; value: number; choices: string[] }; /** the number comes from the body the model is cut into: shown dimmed, not set (`in_1251`) */ locked?: boolean }
/** `at`: where in the scene the bubble sits (null: no place to attach it to) */
export interface Entry { /** a fillet or chamfer's bubble: which it is now; a button on the bubble makes it the other (`in_2131`) */ swap?: "fillet" | "chamfer"; /** the box is a model's, not a gear's: it has no line about a partner gear under its numbers */ model?: true; /** the gear box's buttons (`in_919`): `edit` is for a gear that exists (the teal button says Done, not Create); `changed`: there is something to Update */ gearButtons?: { edit: boolean; changed: boolean }; /** the box takes the keyboard in the number that is active, and scrolls to it, when it opens (`in_771`) */ focus?: true; /** a planetary set: the ratio for each part held and what is worth a warning (`dec_planetary_gears`) */ info?: string; /** a gear being sized next to one it would mesh with: the click that makes it mesh (`in_709`) */ suggest?: string; /** a gear whose numbers make none: why, in red (`in_694`) */ warn?: string; /** shown as a labelled panel that stands still, not a bubble that follows the pointer: a box of many numbers to click into (the gear tool, `in_685`) */ panel?: string; /** the panel's lengths follow the number system (the gear, cam and model boxes: their fields say which are lengths) */ followUnits?: true; fields: EntryField[]; unit: string; /** how plainly it shows: less than 1 while it fades out (`in_439`) */ opacity?: number; /** the number typed is also a constraint (a size of a figure): a lock shows by it, closed once typed (`in_384`) */ constraint?: boolean; at?: Vec3 | null; /** the other end of the arrow the bubble is at the tip of: the bubble stands out past the tip, away from it, so it does not cover the arrow */ from?: Vec3 | null }


/**
 * The live number of a field, by what it is, at the places of the Decimals choice (`dec_feature_tolerances_decimals`, `in_2704`). What was typed is never passed through these: it is shown as typed.
 * A length: in millimetres it is the text shown. With inches in use `inUnits` turns the field afterwards and rounds it there, so here the millimetres are only cleaned of noise (rounded to two places first,
 * as they were, the inch came out of a number already rounded).
 */
const mmText = (v: number): string => (units.system === "in" ? String(Math.round(v * 1e6) / 1e6 + 0) : lengthText(v));
/** An angle in degrees. */
const degText = (v: number): string => angleText(v);
/** By the unit of the field: a length, an angle, or a number that is neither (a scale, a count), which keeps its two places. */
const liveText = (v: number, unit: string): string => (unit === "mm" ? mmText(v) : unit === "deg" || unit === "°" ? degText(v) : roundedText(v));

/** The field that asks a polygon for its number of edges (a whole number, six until another is typed). */
/**
 * The number of a pull is a diameter: the round wall of a post or a hole, whichever way its axis points. A wall about a tilted axis that still has its circle to change (a linked cylinder that was turned)
 * carries its axis as `roundAxis` and no `curved`, so its bubble said "Size" for a number that is the diameter (`in_2991` row 24, `in_3000`, `in_3017`: the value shows on the pull arrow of a curve, and it is the diameter).
 */
export const acrossRound = (op: Op): boolean => !!op.dim && (!!op.curved || !!op.roundAxis || op.edit?.kind === "solidSize");
const polygonEdges = (tool: Tool, active: boolean): EntryField => ({ label: "Edges", short: "Edges", whole: true, value: tool.typed[1] !== "" ? (active ? tool.typed[1] : String(Math.max(3, Math.min(64, Math.round(Number(tool.typed[1])) || 3)))) : "6", active, typed: tool.typed[1] !== "", index: 1, unit: "" });

/** The number chip: for a tool, its fields (what is typed, else the live size); for an operation, its one number. Null when there is nothing to show yet. */
/** The box of a solid being placed (`dec_solids`): every number named. */
function solidBox(scene: Scene, tool: Tool): Entry {
  const plane = tool.plane ? scene.parts[tool.plane] : undefined;
  const fields = solidFields(plane?.kind === "plane" ? plane : undefined, tool);
  return { panel: SOLIDS[tool.solid!.shape].label, model: true, gearButtons: { edit: false, changed: false }, followUnits: true, unit: "mm", fields: fields.map((f, i) => ({ label: f.label, short: f.label, value: f.value, typed: f.typed, active: i === tool.solid!.field, index: i, ...(f.count ? { unit: "" } : {}) })) };
}

export function entryOf(scene: Scene, tool: Tool | null, op: Op | null, /** the model as it is made, where `scene` is a preview of what is typed: what a gear's button calls a change is measured from it (`advanced-4`) */ made: Scene = scene): Entry | null {
  if (tool?.solid && !op) return solidBox(scene, tool);
  if (op && op.kind === "mirror") return null; // (its numbers are on its arrows, `in_437`)
  if (op && op.kind === "rotate" && op.frame && (op.target === "body" || op.target === "plane")) {
    // the mover has been turned: a single angle about the axis of the chosen ring (`in_417`)
    const live = valueOf(op);
    return { fields: [{ label: `About the mover's ${"XYZ"[op.axis]}`, short: "XYZ"[op.axis]!, value: op.typed !== "" ? op.typed : live !== null ? degText(live) : "0", active: true, typed: op.typed !== "", index: op.axis }], unit: "deg" };
  }
  if (op && op.kind === "rotate" && (op.target === "body" || op.target === "plane")) {
    // only the axis that is chosen shows (one is always chosen: Z to begin with; the X Y Z buttons or a ring change it), with how the body is turned about it; what is typed is how it is to be turned about that axis (`in_194`)
    const now = turnAngles(scene, op);
    const i = op.axis;
    return { fields: [{ label: "XYZ"[i]!, short: "XYZ"[i]!, value: op.rot[i] !== "" ? op.rot[i]! : degText(now[i]!), active: true, typed: op.rot[i] !== "", index: i }], unit: "deg" };
  }
  if (op && op.kind === "revolve") {
    // the angle (any size: past 360 it goes on round) and the advance along the axis (a spiral if it is not nothing), Tab goes between them (`dec_spiral_extrude`)
    const angle = valueOf(op);
    const on = op.revField ?? 0;
    return { fields: [
      { label: "Angle", short: "°", value: op.typed !== "" ? op.typed : degText(angle ?? 0), active: on === 0, typed: op.typed !== "", index: 0, unit: "°" },
      { label: "Spiral: how far it advances in a turn", short: "↔", value: (op.advTyped ?? "") !== "" ? op.advTyped! : mmText(advanceOf(op)), active: on === 1, typed: (op.advTyped ?? "") !== "", index: 1, unit: "mm" },
    ], unit: "mm" };
  }
  if (op && !(op.auto && tool)) { // (a tool in hand has the numbers: the arrow of a selection shows up by itself and must not take them, `sketch-rotated-view-wrong-size-chip`; before the first point there is none, `in_2957`)
    const v = valueOf(op);
    const axis = op.kind === "move" || op.kind === "rotate" ? ` ${"XYZ"[op.axis]}` : "";
    // an edge is a fillet one way and a chamfer the other
    const label = op.kind === "edge" ? (op.twoDist || (v !== null && v < 0) ? "Chamfer" : "Fillet") : op.stepNumber ? op.stepNumber /* (a step opened by its pencil: the number is the step's own, named as its box in the History list names it, `in_3017`) */ : op.dim ? (acrossRound(op) ? "Diameter" : op.kind === "pushpull" ? "Size" : op.kind === "hollow" ? "Wall" : "Distance") : (op.field ?? OP_FIELD[op.kind]) + axis;
    { // a scale of a body all together: the factor and, beside it, the length the body will have along its longest side, to type in place of the factor (`in_2705` point 8); each follows the other
      const k = scalesBody(op) && !op.axes ? sizeAxis(op) : null;
      if (k !== null) {
        const sized = sizeTypedNow(op), onSize = !!op.sizeField, long = sizeAtFactor(op, k, v ?? 1);
        return { fields: [
          { label: OP_FIELD.scale, short: OP_FIELD.scale, value: op.typed !== "" ? op.typed : roundedText(v ?? 1), active: !onSize, typed: op.typed !== "", index: 0, unit: OP_UNIT.scale, pullLock: true },
          { label: SCALE_POINT_WORDS.sizeTitle("XYZ"[k]!), short: `Size ${"XYZ"[k]}`, value: sized ? op.sizeTyped! : long === null ? "" : mmText(long), active: onSize, typed: sized, index: SCALE_ONE_SIZE_FIELD, unit: "mm" },
        ], unit: OP_UNIT.scale };
      }
    }
    const size = sizeShown(op); // a push / pull or an extrude shows the size (the thickness, the diameter) you are making, and a typed size is that size
    const shown = size !== null ? size : op.kind === "edge" && v !== null ? Math.abs(v) : v;
    if (op.kind === "edge" && op.twoDist && op.round?.vary) {
      // a chamfer with a distance along each face: the one along the face that is lit, and the one along the other (`dec_chamfer_two_distances`)
      const first = op.typed !== "" ? op.typed.replace(/^-/, "") : shown === null ? "0" : mmText(shown);
      const second = (op.endTyped ?? "") !== "" ? op.endTyped! : first;
      const on = op.varField ?? 0;
      return { fields: [{ label: "Along the lit face", short: "Lit face", value: first, active: on === 0, typed: op.typed !== "", index: 0 }, { label: "Along the other face", short: "Other face", value: second, active: on === 1, typed: (op.endTyped ?? "") !== "", index: 1 }], unit: op.unit ?? OP_UNIT[op.kind] };
    }
    if (op.kind === "edge" && op.variable && op.round?.vary) {
      // a fillet or chamfer whose size changes along the edge: the size at its start and at its end (`in_406`)
      const first = op.typed !== "" ? op.typed.replace(/^-/, "") : shown === null ? "0" : mmText(shown);
      const second = (op.endTyped ?? "") !== "" ? op.endTyped! : first;
      const on = op.varField ?? 0;
      const n = sectionsOf(op);
      const f = (label: string, short: string, value: string, i: number, typed: boolean, unit?: string) => ({ label, short, value, active: on === i, typed, index: i, ...(unit !== undefined ? { unit } : {}) });
      // the number of sections first, then the size at the start, at each cut (a dash: it runs on between its neighbours) and at the end (`in_2128`)
      const sz = stationSizes(op, Math.abs(v ?? 0)); // (a cut not given shows the size the round runs through there: it follows the ones that are given, `in_2130`)
      const cuts = Array.from({ length: n - 1 }, (_, i) => { const pc = Math.round(((i + 1) / n) * 1000) / 10; return f(`Size at ${pc}% of the edge`, `${pc}%`, (op.stops?.[i] ?? "") !== "" ? op.stops![i]! : mmText(sz[i + 1]!.size), 2 + i, (op.stops?.[i] ?? "") !== ""); });
      const all = [{ ...f("Sections: how many equal parts the edge is cut into (1 to 8)", "Sections", String(n), 99, op.sections !== undefined, ""), whole: true as const }, f("Size at the start of the edge", "Start", first, 0, op.typed !== ""), ...cuts, ...(op.round?.rimVary ? [] : [f("Size at the end of the edge", "End", second, 1, (op.endTyped ?? "") !== "")])];
      return { swap: edgeIsChamfer(op) ? "chamfer" as const : "fillet" as const, fields: all, unit: op.unit ?? OP_UNIT[op.kind] }; // (round a rim there is no end: the size comes back to the start)
    }
    return { ...(op.kind === "edge" && !op.twoDist ? { swap: edgeIsChamfer(op) ? "chamfer" as const : "fillet" as const } : op.kind === "pushpull" && op.edit?.kind === "edgeSize" ? { swap: op.roundMode ?? op.edit.mode ?? "fillet" } : {}), fields: [{ label, ...(acrossRound(op) ? { short: "Ø" } : {}), /* (the diameter's mark stays; the words of what it measures (Length, Tall, Longitude) are gone: with one arrow it is plain what the number is, and they made the bubble large) */ value: op.typed !== "" ? (op.kind === "edge" || (op.dim && (op.curved || op.rounded || op.kind === "hollow" || (op.kind === "pushpull" && !takesInward(op) && !op.stepNumber /* (a step's own number: its minus is the other way and is shown, as an extrude's is) */))) ? op.typed.replace(/^-/, "") : op.typed) /* (a minus typed on a flat face is a cut that far inward, so it stays in the box, `in_2692`, `precise-negative-or-zero-push-erases-body`; and the box of an extrude (its number is a distance from the figure, `dim.base` 0: a minus is the other way), a move or any other distance shows the minus that was typed: only an edge's size, where the sign is the kind and the word beside it says so, and a size that is no distance (a thickness, a diameter, a wall) are shown without it, `in_2689`, `precise-sign-not-shown`) */ : shown === null ? "0" : (op.unit ?? OP_UNIT[op.kind]) === "mm" && isLocked(scene, op) ? lengthText(shown) /* (a locked number counts as typed, so `inUnits` leaves it alone: it is put in the number system in use here; it stood in millimetres under the name of the inch) */ : liveText(shown, op.unit ?? OP_UNIT[op.kind]), active: true, typed: op.typed !== "" || isLocked(scene, op), ...(op.kind === "offset" || op.kind === "split" ? {} : { pullLock: true as const }) /* (an offset's copy is free: no padlock, `in_3176`) */, ...(op.typed !== "" && !/^\s*[A-Za-z_=]/.test(op.typed) /* (a parameter's name or a formula is read at Enter) */ && (refusedNow(op) || (nothingLeft(op) && !(!op.stepNumber && pushedThrough(scene, op))) || (op.kind === "extrude" && valueOf(op) === 0) || (lengthOp(op) ? typedLength(op.typed) : typedNumber(op.typed)) === null) ? { refused: true as const } : {}) }], unit: op.unit ?? OP_UNIT[op.kind] };
  }
  if (tool && tool.kind === "model" && tool.model && modelCutsBody(tool.model.kind) && !tool.points.length) { // (Cut spokes with no body yet: the box is up, and says to click the round body, `in_1254`)
    const e = modelEntry(scene, tool);
    if (e) return { panel: e.panel, model: true as const, gearButtons: { edit: false, changed: false }, fields: e.fields, unit: e.unit, followUnits: true, info: e.note };
  }
  // a polygon asks for the number of edges as soon as it is armed (`dec_polygon_tool`); once its middle is placed the size is asked too
  if (tool && tool.kind === "polygon" && (!tool.points.length || !tool.plane)) return { fields: [polygonEdges(tool, true)], unit: "" };
  if (!tool || !tool.plane || !tool.points.length) return null;
  const pl = scene.parts[tool.plane] as Plane | undefined;
  if (!pl || pl.kind !== "plane") return null;
  const labels = FIELDS[tool.kind];
  const live: (number | null)[] = [];
  if (tool.kind === "rect") {
    const e = rectEnd(pl, tool);
    if (e) {
      const [ax, ay] = localOf(pl, tool.points[0]!);
      const [ex, ey] = localOf(pl, e);
      live.push(Math.abs(ex - ax), Math.abs(ey - ay));
    }
  } else if (tool.kind === "polygon") {
    const size = circleRadius(pl, tool) * 2;
    return { fields: [{ label: "Diameter", short: "Ø", value: tool.typed[0] !== "" ? tool.typed[0] : size > 0 ? mmText(size) : "", active: tool.field === 0, typed: tool.typed[0] !== "", index: 0 }, polygonEdges(tool, tool.field === 1)], unit: "mm" };
  } else if (tool.kind === "circle") live.push(circleRadius(pl, tool) * 2);
  else if (tool.kind === "model" && tool.model) { // a gear assembly model (`dec_gear_models`): the size, the turn and its numbers, in the panel of the gear box
    const e = modelEntry(scene, tool);
    if (!e) return null;
    const bad = modelTarget(scene, tool)?.problem;
    return { panel: e.panel, model: true as const, ...(tool.model.focus ? { focus: true as const } : {}), gearButtons: { edit: !!tool.model.made, changed: modelChanged(tool) }, fields: e.fields, unit: e.unit, followUnits: true, ...(bad ? { warn: bad } : { info: e.note }) };
  }
  else if (tool.kind === "cam" && tool.cam) {
    const spec = camSpecOf(tool);
    const live = spec ? (spec.kind === "linear" ? [spec.teeth!, spec.pitch!, spec.depth!, spec.hook!, spec.base!, spec.pawl!, spec.width!, spec.turn!] : spec.kind === "geneva" ? [spec.teeth!, spec.crank!, spec.pin!, spec.clearance!, spec.hole >= 0 ? spec.hole : undefined as unknown as number, spec.lock ?? (undefined as unknown as number), ...(spec.layout === "model" ? [spec.layer!, spec.plate!] : [])] : spec.kind === "ratchet" ? [spec.teeth!, spec.diameter, spec.depth!, spec.hook!, spec.hole, spec.pawl!, spec.width!, spec.turn!] : spec.kind === "disc" ? [spec.diameter, spec.lift, spec.rise!, spec.dwell!, spec.ret!, spec.hole, spec.roller ?? 0] : [spec.diameter, spec.lift, spec.hole]) : [];
    return { gearButtons: { edit: !!tool.cam.editing, changed: gearChanged(made, tool) || (!!tool.cam.editing && camProblemOf(tool) !== null) }, panel: camTitle(tool.cam.kind, tool.cam.law, spec?.kind === "geneva" && spec.crank && (spec.teeth ?? 0) >= 3 ? `${lengthWithUnit(genevaCentres(Math.round(spec.teeth!), spec.crank))}` : undefined, tool.cam.layout), followUnits: true, fields: camFieldsOf(tool.cam.kind, tool.cam.layout).map((label, i) => ({ hint: CAM_HINTS[label], ...(["Rise", "Dwell", "Return", "Hook", "Angle"].includes(label) ? { unit: "°" } : label === "Teeth" || label === "Slots" ? { unit: "" } : {}), label, value: (tool.cam!.typed[i] ?? "") !== "" ? tool.cam!.typed[i]! : live[i] !== undefined ? (["Rise", "Dwell", "Return", "Hook", "Angle", "Teeth", "Slots"].includes(label) ? roundedText(live[i]!) : liveLength(live[i]!)) : "", active: tool.cam!.field === i, typed: (tool.cam!.typed[i] ?? "") !== "" })), unit: "mm" };
  }
  else if (tool.kind === "gear") {
    const g = tool.gear ?? { internal: false, typed: [] as string[], field: 0 };
    const guard = gearGuard(scene, tool);
    const sug = meshSuggestion(scene, tool);
    const shown = gearLive(scene, tool) ?? (guard ? gearLive(scene, guard.tool) : null);
    const off = gearFields(g).findIndex((f) => f.key === "hypoid"); // (a spiral pair with an offset is a hypoid one, and the box is titled so)
    const hypoid = off >= 0 && ((g.typed[off] ?? "") !== "" ? typedLength(g.typed[off]!) ?? 0 : tool.gear?.base?.bevel?.offset ?? 0) > 0;
    return { panel: gearTitle({ ...g, hypoid }), ...(g.focus ? { focus: true as const } : {}), gearButtons: { edit: g.editing !== undefined, changed: gearChanged(made, tool) || (g.editing !== undefined && gearProblem(made, tool) !== null) /* (a number that makes no gear is not applied either, `advanced-6`) */ }, followUnits: true, fields: gearFields(g).map((f, i) => ({ ...(g.bad?.field === i || guard?.field === i ? { bad: true } : {}), hint: [g.worm && f.key === "teeth" ? GEAR_HINTS.starts : g.planetary ? PLANETARY_HINTS[f.key] ?? GEAR_HINTS[f.key] : (tool.gear?.pulley ? PULLEY_HINTS[f.key] : undefined) ?? GEAR_HINTS[f.key], boreHint(f.key, boreNow(g, shown))].filter(Boolean).join(" "), label: f.label, value: (g.typed[i] ?? "") !== "" ? g.typed[i]! : shown ? (isGearLength(g, f.key) ? liveLength(shown[i]!) : roundedText(shown[i]!)) : "", active: g.field === i, typed: (g.typed[i] ?? "") !== "", unit: f.key === "pressure" || f.key === "angle" ? "°" : isGearLength(g, f.key) ? "mm" : "" })), unit: "mm", ...(guard ? { warn: guard.why } : {}), ...(g.planetary && planetaryInfo(scene, tool) ? { info: planetaryInfo(scene, tool)! } : {}), ...(sug ? { suggest: `Shown in amber: a ${sug.teeth} tooth gear that meshes with ${gearBodyName(scene, sug.src.id)}, turned to fit. Click to make it (Shift+click to leave it a plain gear)` } : {}) };
  }
  else if (tool.kind === "arc") {
    if (tool.points.length < 2) return null; // nothing to size until the arc has its two ends
    const arc = arcOf(pl, tool);
    if (arc) { const half = Math.hypot(arc.b[0] - arc.a[0], arc.b[1] - arc.a[1], arc.b[2] - arc.a[2]) / 2, h = Math.abs(arc.bulge) * 2 * half; live.push((h * h + half * half) / (2 * h)); } // (the radius of the circle through the two ends and the middle)
  } else {
    const n = lineNext(tool, pl);
    const a = tool.points[tool.points.length - 1]!;
    if (n) { live.push(Math.hypot(n[0] - a[0], n[1] - a[1], n[2] - a[2])); const d = sub(n, a); live.push((Math.atan2(dot(d, pl.v), dot(d, pl.u)) * 180) / Math.PI); }
  }
  return { fields: labels.map((label, i) => ({ label, ...(label === "Angle" ? { unit: "°", noLock: true as const } : {}) /* (a line's typed angle is not made a constraint, `dec_sketch_typed_sizes_hold` 2: it has no padlock to say it is, `in_4151`) */, value: tool.typed[i as 0 | 1] !== "" ? tool.typed[i as 0 | 1] : live[i] != null ? (label === "Angle" ? degText(live[i]!) : mmText(live[i]!)) : "", active: tool.field === i, typed: tool.typed[i as 0 | 1] !== "", ...(tool.kind === "arc" && arcRadiusShort(tool) !== null ? { bad: true } : {}) })), unit: "mm", constraint: true }; // (a size typed for a figure is kept as a constraint on it, `in_384`)
}

/** The figure being drawn (an extrude and the other operations show their real result instead, see `frame.ts`). */
export function previewFor(scene: Scene, tool: Tool | null): Preview | null {
  return tool ? previewOf(scene, tool) : null;
}

/**
 * The bubbles of a repeat being set up: a linear one has one on each axis, at the end of that axis's spacing arrow (how many, and how far apart); a circular one has one, to the side
 * of the rings (how many copies, over how many degrees), so it never covers the arcs. `index` is the number's place in the repeat.
 */
export function repeatEntries(op: Op, g: Gizmo | null, cam: Camera, chosen: string | null = null): Entry[] {
  const v = op.patStart;
  if (!g || !v) return [];
  const show = (i: number, unit = "") => (op.pat[i] !== "" ? op.pat[i]! : liveText(v[i]!, unit));
  const typed = (i: number) => op.pat[i] !== "";
  if (op.kind === "circular") {
    const L = cam.distance * settings.gizmo.sizeOfView;
    const right = basis(cam).right;
    const piv = chosen?.startsWith("piv:") ? g.handles.find((h) => h.id === chosen) : undefined; // (the pivot's arrow that was taken: its coordinate, to type, `in_384`)
    const k = piv ? "xyz".indexOf(chosen![4]!) : -1;
    return [{
      fields: [
        { label: "Number of copies", short: "n", whole: true as const, value: show(0), active: false, typed: typed(0), index: 0, unit: "" },
        { label: "Degrees to spread them over (360: all the way round)", short: "°", value: show(1, "°"), active: false, typed: typed(1), index: 1, unit: "°" },
      ],
      unit: "", at: add(g.centre, scale(right, L * 1.35)),
    }, ...(piv && k >= 0 ? [{ fields: [{ label: `The pivot point along ${"XYZ"[k]}`, short: "XYZ"[k]!, value: mmText(v[3 + k]!), active: false, typed: false, index: 3 + k }], unit: "mm", at: piv.points.at(-1)!, from: g.centre }] : [])];
  }
  // only the arrow that was taken last shows its number, as only the chosen ring of a turn does (`in_236`): the stub past the last copy its count, the other arrow the distance between copies
  if (!chosen) return [];
  const i = "xyz".indexOf(chosen.slice(4, 5));
  const arrow = g.handles.find((h) => h.id === chosen);
  if (i < 0 || !arrow) return [];
  const X = "XYZ"[i]!;
  // the count arrow and the distance arrow of an axis are active together (`in_386`): both numbers show, each at the tip of its arrow
  const countArrow = g.handles.find((h) => h.id === `cnt:${chosen.slice(4, 5)}`);
  const distArrow = g.handles.find((h) => h.id === `lin:${chosen.slice(4, 5)}`);
  return [
    ...(countArrow ? [{ fields: [{ label: `Copies along ${X}`, whole: true as const, short: "Copies" /* (in words: it read "X×", and the distance "Δ", `in_2689`, `multi-line-repeat-bar-fields-scattered`) */, value: show(2 * i), active: false, typed: typed(2 * i), index: 2 * i, unit: "" }], unit: "", at: countArrow.points.at(-1)!, from: g.centre }] : []),
    ...(distArrow ? [{ fields: [{ label: `Distance between copies along ${X}`, short: "Apart", value: show(2 * i + 1, "mm"), active: false, typed: typed(2 * i + 1), index: 2 * i + 1 }], unit: "mm", at: distArrow.points.at(-1)!, from: g.centre }] : []),
  ];
}

/**
 * The number bubble of the move arrows (`in_215`, changed by `in_230`): only on the arrow of the chosen axis, as the rotator shows one ring's number. It shows where the move has taken the body along
 * that axis since it began (`offset`: 0 to begin with, and on across drags until the move is put away), and a typed number is that position.
 */
/** The numbers of the cross section plane (`in_395`): while its arrows move it, where it is along each axis, a bubble at each arrow; while its rings turn it, the angle its normal makes about each axis, a bubble at each ring. */
/** The mirror plane's number: the chosen arrow's, where its plane stands along the axis (type it to place the plane exactly, `in_437`). */
export function mirrorEntries(op: Op, g: Gizmo | null): Entry[] {
  if (!g || op.kind !== "mirror" || !op.mirrorAt) return [];
  const k = op.mirrorAxis ?? 0;
  const arrow = g.handles.find((h) => h.id === `mir:${"xyz"[k]}`);
  return arrow ? [{ fields: [{ label: `Mirror plane along ${"XYZ"[k]}`, short: "XYZ"[k]!, value: mmText(op.mirrorAt[k]!), active: true, typed: false, index: k, unit: "mm" }], unit: "mm", at: arrow.points.at(-1)!, from: g.centre }] : [];
}
/**
 * The number bubble of a revolve's arrow that is taken (`in_531`): at the tip of a position arrow (`piv:`) the orb's place along that axis (its distance from the origin along that arrow's axis, which is the world coordinate when the orb is not turned; typed to put it: field 10 + the axis), at the tip of a
 * spiral arrow (`rev:adv:`) the advance (field 1, the same number as the chip's). Nothing for an arrow not taken.
 */
export function revolveEntries(op: Op, g: Gizmo | null, chosen: string | null, ref: Vec3 | null = null): Entry[] {
  if (!g || op.kind !== "revolve" || !chosen) return [];
  const h = g.handles.find((x) => x.id === chosen);
  if (!h) return [];
  if (/^piv:[xyz]$/.test(chosen)) {
    const k = "xyz".indexOf(chosen[4]!);
    const along = dot(ref ? sub(g.centre, ref) : g.centre, (op.frame ?? [[1, 0, 0], [0, 1, 0], [0, 0, 1]] as const)[k]!); // (measured along the arrow as it stands: the orb's own axis when it is turned, `in_532`)
    return [{ fields: [{ label: `The orb's place along its ${"XYZ"[k]}`, short: "XYZ"[k]!, value: mmText(along), active: false, typed: false, index: 10 + k, unit: "mm" }], unit: "mm", at: h.points.at(-1)!, from: g.centre }];
  }
  if (/^rev:adv:[xyz]$/.test(chosen)) {
    const typed = (op.advTyped ?? "") !== "";
    return [{ fields: [{ label: `Spiral: how far it advances in a turn, along ${"XYZ"["xyz".indexOf(chosen[8]!)]}`, short: "↔", value: typed ? op.advTyped! : mmText(advanceOf(op)), active: false, typed, index: 1, unit: "mm" }], unit: "mm", at: h.points.at(-1)!, from: h.points[0]! }];
  }
  return [];
}
/** A loft's start numbers: a bubble at each sketch's start dot with the number of the corner it starts at (`in_533`). */
export function loftEntries(scene: Scene, op: Op): Entry[] {
  if (op.kind !== "loft") return [];
  const starts = loftNumbers(scene, op).map((x): Entry => ({ fields: [{ label: `Where sketch ${x.sketch} starts (corner 1 to ${x.sides})`, short: `${x.sketch}`, value: String(x.value), active: false, typed: false, index: x.index }], unit: "", at: x.at }));
  // and the distance from each sketch to the next, to type (`in_535`)
  const gaps = loftGapNumbers(scene, op).map((x): Entry => { const typed = (op.loftGaps?.[x.sketch - 1] ?? "") !== ""; return { fields: [{ label: op.loftStraight ? `Distance from sketch ${x.sketch} to sketch ${x.sketch + 1}, along the straight line between their middles` : `Distance from sketch ${x.sketch} to sketch ${x.sketch + 1}, along the normal of the first one's plane`, short: "↔", value: typed ? op.loftGaps![x.sketch - 1]! : mmText(x.distance), active: false, typed, index: x.index, unit: "mm" }], unit: "mm", at: x.at }; });
  return [...starts, ...gaps];
}
/** The numbers of a scale along axes (`in_390`): one bubble at the tip of each axis arrow with the factor along it, to type. */
export function scaleEntries(op: Op, g: Gizmo | null): Entry[] {
  if (!g || op.kind !== "scale" || !op.axes) return [];
  return ([0, 1, 2] as const).flatMap((k) => {
    const arrow = g.handles.find((h) => h.id === `scale:${"xyz"[k]}`);
    // (and beside the factor the length the body has along that axis at it, to type in its place: the factor follows, `in_2705` point 8)
    const long = scalesBody(op) ? sizeAtFactor(op, k, op.axes![k]) : null;
    const size: EntryField[] = long === null ? [] : [{ label: SCALE_POINT_WORDS.sizeTitle("XYZ"[k]!), short: "Size", value: mmText(long), active: false, typed: false, index: SCALE_SIZE_FIELD + k, unit: "mm" }];
    return arrow ? [{ fields: [{ label: `Scale along ${"XYZ"[k]}`, short: "XYZ"[k]!, value: roundedText(op.axes![k]), active: false, typed: false, index: k, unit: "×" }, ...size], unit: "×", at: arrow.points.at(-1)!, from: g.centre }] : [];
  });
}
/** The mover's own place as three numbers (world x, y, z), one on each of the sphere's arrows, while the sphere is selected (`in_418`). */
/** With `placeOnly` the turns are left out: the orb of a scale is the point that stays still, which is placed and never turned (`in_2705` point 8). */
/** The orb's numbers are numbered from here, apart from the operation's own, which stay up and are typed into beside them (`in_3499`). */
export const ORB_FIELD = 1000;
export function moverPlaceEntries(g: Gizmo | null, frame: readonly [Vec3, Vec3, Vec3] | undefined, show: { all: false; handle: string | null } | { all: true; opacity: number }, held: readonly number[] = [], ref: Vec3 | null = null, placeOnly = false): Entry[] {
  if (!g) return [];
  const place = (k: number): number => g.centre[k]! - (ref ? ref[k]! : 0); // (from the world's origin, or from the point the person set as 0, `in_2247`)
  const turned = frameAngles(frame);
  // the whole orb being moved: all three positions and turns, which fade out; else only the value of the arrow or ring that was clicked (`in_439`)
  if (!show.all) {
    const h = show.handle;
    const k = h && /^(piv|rot):[xyz]$/.test(h) ? "xyz".indexOf(h[4]!) : -1;
    if (k < 0) return [];
    const handle = g.handles.find((x) => x.id === h);
    if (!handle) return [];
    if (h!.startsWith("piv:")) return [{ fields: [{ label: `Mover's position along ${"XYZ"[k]}`, short: "XYZ"[k]!, value: mmText(place(k)), active: false, typed: false, index: ORB_FIELD + k, unit: "mm" }], unit: "mm", at: handle.points.at(-1)!, from: g.centre }];
    const head = handle.points[Math.floor(handle.points.length / 8)]!;
    return [{ fields: [{ label: `Mover's turn about ${"XYZ"[k]}`, short: "↻", value: degText(turned[k]!), active: false, typed: false, index: ORB_FIELD + 3 + k, unit: "°" }], unit: "°", at: add(g.centre, scale(sub(head, g.centre), 1.25)), from: g.centre }];
  }
  // each of the three bubbles has the mover's position along its axis and, beside it, the turn of its axes about that axis (`in_434`)
  return ([0, 1, 2] as const).flatMap((k) => {
    if (!held.includes(k)) return []; // (only the axes chosen show their numbers, `in_1181`: nothing chosen, nothing shown)
    const arrow = g.handles.find((h) => h.id === `piv:${"xyz"[k]}`);
    return arrow ? [{ opacity: show.opacity, fields: [
      { label: `Mover's position along ${"XYZ"[k]}`, short: "XYZ"[k]!, value: mmText(place(k)), active: false, typed: false, index: ORB_FIELD + k, unit: "mm" },
      ...(placeOnly ? [] : [{ label: `Mover's turn about ${"XYZ"[k]}`, short: "↻", value: degText(turned[k]!), active: false, typed: false, index: ORB_FIELD + 3 + k, unit: "°" }]),
    ], unit: "mm", at: arrow.points.at(-1)!, from: g.centre }] : [];
  });
}
/** The turn of the mover's axes as three angles, about X, then Y, then Z (zeros for the world's own axes). */
export function frameAngles(frame?: readonly [Vec3, Vec3, Vec3]): [number, number, number] {
  if (!frame) return [0, 0, 0];
  const [a, b, c] = frame;
  return anglesOf([a[0], b[0], c[0], a[1], b[1], c[1], a[2], b[2], c[2]]);
}
/** The mover's axes after a turn of these three angles (the inverse of `frameAngles`). */
export function frameOfAngles(angles: [number, number, number]): [Vec3, Vec3, Vec3] {
  const r = fromAngles(angles);
  return [[r[0], r[3], r[6]], [r[1], r[4], r[7]], [r[2], r[5], r[8]]];
}
export function moveEntries(op: Op, g: Gizmo | null, offset: Vec3, held: readonly number[] = []): Entry[] {
  if (!g || op.kind !== "move") return [];
  // a body dragged free: the number on the arrow of each axis chosen (held with Shift or a click), as it goes (`in_293`, and `in_1181`: nothing chosen, nothing shown)
  if (op.free) {
    return ([0, 1, 2] as const).flatMap((k) => {
      if (!held.includes(k)) return [];
      const arrow = g.handles.find((h) => h.id === `move:${"xyz"[k]}`);
      return arrow ? [{ fields: [{ label: `Move along ${"XYZ"[k]}`, short: "XYZ"[k]!, value: mmText(offset[k]!), active: false, typed: false, index: k }], unit: "mm", at: arrow.points.at(-1)!, from: g.centre }] : [];
    });
  }
  const i = op.axis;
  const arrow = g.handles.find((h) => h.id === `move:${"xyz"[i]}`);
  if (!arrow) return [];
  const typed = op.typed !== "";
  // every arrow that is chosen has its number, always (`in_2020`): the one being set can be typed into, the others say where the body has gone along them
  const others: Entry[] = held.filter((k) => k !== i).flatMap((k) => { const a = g.handles.find((h) => h.id === `move:${"xyz"[k]}`); return a ? [{ fields: [{ label: `Move along ${"XYZ"[k]}`, short: "XYZ"[k]!, value: mmText(offset[k]!), active: false, typed: false, index: k }], unit: "mm", at: a.points.at(-1)!, from: g.centre }] : []; });
  if (held.length && !held.includes(i as 0 | 1 | 2)) return others;
  return [...others, {
    fields: [{ label: `Move along ${"XYZ"[i]}`, short: "XYZ"[i]!, value: typed ? op.typed : mmText(offset[i]! + (valueOf(op) ?? 0)), active: true, typed, index: i }],
    unit: "mm", at: arrow.points.at(-1)!, from: g.centre,
  }];
}

/** An entry as the person reads it in the number system in use (`in_661`): a length that is the live value of the model (not what was typed: that is in the system already) is shown in inches, and the unit's name follows. Everything the model keeps is millimetres. */
export function inUnits<T extends Entry | null>(e: T): T {
  if (!e || units.system === "mm" || (e.panel && !e.followUnits)) return e; // (in a gear box only the lengths, the module among them, carry the unit "mm"; counts do not)
  const box = !!e.panel; // (the boxes of a panel are read back: never in fractions but in decimal inches, with the unit's name, `dec_length_formats`; Module read 0" and a retyped 1/8" changed the gear, `in_4151`)
  const fields = e.fields.map((f) => {
    const u = f.unit ?? e.unit;
    if (u !== "mm") return f;
    const n = Number(f.value);
    return { ...f, ...(f.typed || f.value === "" || !Number.isFinite(n) ? {} : { value: box ? lengthBoxText(n) : lengthText(n) }), unit: box ? unitName(u) : unitAfter(u) };
  });
  return { ...e, fields, unit: box ? unitName(e.unit) : unitAfter(e.unit) } as T;
}

/** The bore the gear box has now: as typed, else as shown (for the standard key's line). */
const boreNow = (g: { typed: string[]; internal: boolean }, shown: number[] | null): number => {
  const at = gearFields(g as never).findIndex((f) => f.key === "bore");
  if (at < 0) return 0;
  return typedLength(g.typed[at] ?? "") ?? shown?.[at] ?? 0;
};

/**
 * A size that changes along the edge, an arrow for each place that has a size and the number on it (`in_2130`): the start, each cut, the end. A size not given shows what the round runs through there, greyed, and follows
 * the ones that are given. With more than four places the numbers are in a window instead (the chip's), and there are no bubbles.
 */
export function stationEntries(op: Op, g: Gizmo | null): Entry[] {
  if (g && op.kind === "edge" && op.twoDist && op.round?.vary && g.handles.some((x) => x.id === "edge:d0")) { // two distances: a bubble at the tip of each face's arrow (`in_2134`)
    const v = valueOf(op), first = op.typed !== "" ? op.typed.replace(/^-/, "") : v !== null && v !== 0 ? mmText(Math.abs(v)) : "0";
    const second = (op.endTyped ?? "") !== "" ? op.endTyped! : first, on = op.varField ?? 0;
    return (["edge:d0", "edge:d1"] as const).map((id, i) => {
      const h = g.handles.find((x) => x.id === id)!, typed = i === 0 ? op.typed !== "" : (op.endTyped ?? "") !== "";
      return { fields: [{ label: i === 0 ? "Along the lit face" : "Along the other face", short: "", value: i === 0 ? first : second, active: on === i, typed, index: i, unit: "mm" }], unit: "mm", at: h.points[1]!, from: h.points[0]! };
    });
  }
  if (!g || op.kind !== "edge" || !op.variable || !op.round?.vary || op.round?.rimVary || op.twoDist || sectionsOf(op) + 1 > 4) return [];
  const v = valueOf(op);
  const sz = stationSizes(op, Math.abs(v ?? 0));
  const n = sectionsOf(op), on = op.varField ?? 0;
  const out: Entry[] = [];
  const one = (id: string, label: string, index: number, i: number, typedText: string): void => {
    const h = g.handles.find((x) => x.id === id);
    if (!h) return;
    const typed = typedText !== "";
    out.push({ ...(id === "edge:0" ? { swap: swapKind } : {}), fields: [{ label, short: "", value: typed ? typedText : mmText(sz[i]!.size), active: on === index, typed, index, unit: "mm" }], unit: "mm", at: h.points[1]!, from: h.points[0]! });
  };
  const swapKind = edgeIsChamfer(op) ? "chamfer" as const : "fillet" as const;
  one("edge:0", "Size at the start of the edge", 0, 0, op.typed !== "" ? op.typed.replace(/^-/, "") : v !== null ? mmText(Math.abs(v)) : "");
  for (let i = 0; i < n - 1; i++) one(`edge:cut:${i}`, `Size at ${Math.round(((i + 1) / n) * 1000) / 10}% of the edge`, 2 + i, i + 1, op.stops?.[i] ?? "");
  one("edge:end", "Size at the end of the edge", 1, n, op.endTyped ?? "");
  return out;
}

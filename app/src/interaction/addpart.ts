// Add part (`dec_parts_interface`, `dec_parts_fastener_pilot`): a dialog with the families, a size and (for a screw) a length, and the steps that make the part at the origin. The tables and the drawing are in `operation/fasteners.ts`;
// this file asks, checks and runs them.
import { sameSide } from "./engine.ts";
import type { Session } from "./session.ts";
import { run, scene, selection } from "./session.ts";
import type { Dialog } from "./transfer.ts";
import type { Scene } from "../operation/scene.ts";
import { nextId } from "../operation/scene.ts";
import type { Command } from "../operation/commands.ts";
import { apply } from "../operation/commands.ts";
import type { Result } from "../shared/result.ts";
import { ok, err } from "../shared/result.ts";
import { typedLength, roughLength, lengthBoxText, lengthSetWithUnit, unitName, lengthTypedText } from "../shared/units.ts";
import { typedNumber } from "../shared/numbers.ts";
import { settings } from "../shared/settings.ts";
import type { Vec3 } from "../math/vec.ts";
import { dot, add as add3, scale as scale3, cross as crossV } from "../math/vec.ts";
import type { Part } from "../operation/part.ts";
import { normalOfPlane, pointOf, roundOf } from "../operation/part.ts";
import { holeOnFace, holeSnap, moveToDistance, insideMesh, edgeLines } from "./holeone.ts";
import type { EdgeLine, OneDim, SnapLine, SnapPoint } from "./holeone.ts";
import type { Ref } from "../shared/ref.ts";
import type { Path, Pt } from "../operation/pathrepeat.ts";
import { lengthOf, pointAt, pathOf } from "../operation/pathrepeat.ts";
import { rowsFromEdges, rowsAlongLine, autoRows } from "./holerows.ts";
import type { RowSurface, RowsMade } from "./holerows.ts";
import { readFaceOutline, readLinesPath, planeBasis } from "../operation/pathmaps.ts";
import { holeOfFace } from "./screwin.ts";
import { clearanceCommand, outOfSpot } from "./fastenercut.ts";
import type { CutRecord } from "./fastenercut.ts";
import { bodyOfPart } from "../operation/roundbody.ts";
import { pathRepeatNumbers, pathRepeatStart } from "./pathrepeat.ts";
import { bodyTriangles, roomFor, HOLE_WALL } from "./holeroom.ts";
import type { PathRepeatValues } from "./pathrepeat.ts";
import { faceEdges } from "./offsetbody.ts";
import { hostOfFace, namedHost } from "./faceedit.ts";
import type { HostRecord } from "../operation/holehost.ts";
import { partDrawing } from "./partdrawing.ts";
import { holeOfStep, receiverLabel, countersink, FASTENER_FAMILIES, FASTENER_SIZES, FASTENER_SOURCES, CLEARANCE_FIT_LIST as CLEARANCE_FITS, RECEIVER_KINDS, isFastenerSize, receiversText, makeNut, makeCountersunk, makeWasher, farNutSteps, makeSocketHead, lengthAdvice, STANDARD_LENGTHS, countersunkDims, socketHeadDims, clearanceHole, nutTrap, receiverProblem, receiverSteps, screwFor, seatDepth, washerable, washerTop, washerInPlace, washerDims, longestStandard, shortestStandard, screwInPlace, nutInPlace, farNutInPlace, drawnHole, holeNumbers, holeStandard, ownOfKind, OWN_FOR, sinkDepth } from "../operation/fasteners.ts";
import { receiverProfile } from "../operation/fasteners.ts";
import type { FastenerFamily, FastenerSize, PartSteps, ReceiverKind, ClearanceFit, FaceSpot, HoleOwn, HoleOwnKey, HoleNumbers } from "../operation/fasteners.ts";
import { planeForDrawing } from "./tools.ts";

export interface AddPartValues { family: string; size: string; length: string; /** a socket head screw's head: "knurled" (the default) or "smooth" */ head?: string }
/** The family's name in the words of a message: "hex nut", "flat washer". */
export const familyName = (id: string): string => (FASTENER_FAMILIES.find((f) => f.id === id)?.label ?? "part").toLowerCase();
export const addPartStart = (): AddPartValues => ({ family: "nut", size: "M3", length: "10", head: "knurled" });
const familyOf = (s: string): FastenerFamily => (s === "countersunk" || s === "socketHead" || s === "washer" ? s : "nut");

export function addPartDialog(v: AddPartValues): Dialog {
  const family = familyOf(v.family);
  const size = isFastenerSize(v.size) ? v.size : "M3";
  return {
    title: "Add part",
    ok: "Add",
    fields: [
      { id: "family", label: "Family", type: "choice", layout: "cards", value: family, choices: FASTENER_FAMILIES.map((f) => ({ value: f.id, label: `${f.label} · ${f.standard.replace(/ \(.*$/, "")}`, image: partDrawing(f.id, size, drawnLength(f.id, size, v.length), v.head === "smooth", 96, 64) })), note: `numbers from: ${FASTENER_SOURCES[family]}; placed at the origin, drawn at its nominal size` },
      { id: "size", label: "Size (coarse thread)", type: "choice", layout: "chips", value: size, choices: FASTENER_SIZES.map((s) => ({ value: s, label: s })), note: `matches: ${receiversText(size, family)}` },
      { id: "picture", label: "Drawn at its size", type: "picture", value: partDrawing(family, size, drawnLength(family, size, v.length), v.head === "smooth", 200, 120) },
      ...(family === "countersunk" || family === "socketHead" ? [{ id: "length", label: family === "socketHead" ? "Length under the head (mm)" : "Length from the top of the head (mm)", type: "text" as const, value: v.length, note: lengthNote(family, size, v.length) }] : []),
      ...(family === "socketHead" ? [{ id: "head", label: "Head", type: "choice" as const, layout: "chips" as const, value: v.head === "smooth" ? "smooth" : "knurled", choices: [{ value: "knurled", label: `knurled, largest ${socketHeadDims(size).head.max} mm across` }, { value: "smooth", label: `smooth, largest ${socketHeadDims(size).head.smooth} mm across` }], note: "both are in ISO 4762; the counterbore is cut for the wider (knurled) head" }] : []),
    ],
  };
}

/** The length a picture is drawn at: the one typed when it can be made, else a short usual one (the drawing is of the size, so it never fails for a half-typed number). */
function drawnLength(family: FastenerFamily, size: FastenerSize, text: string): number {
  const n = typedLength(text);
  const ok = n !== null && (family === "socketHead" ? n > 0.5 : family === "countersunk" ? n > countersunkDims(size).headHeight + 0.5 : false);
  return ok ? n! : family === "countersunk" ? countersunkDims(size).headHeight + 8 : 10;
}
/** The line under the length: what ISO 888 says of the number typed, the standard lengths, and what the part is made at. A length that is not a standard one is advised, never refused. */
function lengthNote(family: FastenerFamily, size: FastenerSize, text: string): string {
  const n = typedLength(text);
  const own = family === "socketHead" ? "counted under the head, any length over 0.5 mm is made" : `counted from the top of the head, any length over ${Math.round((countersunkDims(size).headHeight + 0.5) * 1000) / 1000} mm is made`;
  const standard = `standard lengths (ISO 888): ${STANDARD_LENGTHS.filter((l) => l <= 100).join(", ")} mm and longer`;
  return `${n === null ? "" : lengthAdvice(n) + ". "}${standard[0]!.toUpperCase()}${standard.slice(1)}. ${own[0]!.toUpperCase()}${own.slice(1)}; the lengths each size is made in were not read. The part is made at ${family === "socketHead" ? "the largest body size" : "nominal size"}`;
}
/** The advice on the length of the answers, for the message after the part is added ("" for a part with no length or a standard length). */
export function lengthAdviceOf(v: AddPartValues): string {
  const family = familyOf(v.family);
  if (family !== "socketHead" && family !== "countersunk") return "";
  const n = typedLength(v.length);
  return n !== null && !STANDARD_LENGTHS.includes(n) ? lengthAdvice(n) : "";
}

/** The steps for the answers, or why not. */
export function addPartSteps(v: AddPartValues): Result<PartSteps> {
  if (!isFastenerSize(v.size)) return err(`${v.size} is not a size this family has`);
  const family = familyOf(v.family);
  if (family === "nut") return makeNut(v.size);
  if (family === "washer") return makeWasher(v.size);
  const length = typedLength(v.length);
  if (length === null) return err("type the length as a number");
  return family === "socketHead" ? makeSocketHead(v.size, length, v.head === "smooth") : makeCountersunk(v.size, length);
}

/**
 * The steps as ONE command: each is made from the scene the ones before leave (their ids come from its counter), found here by applying them without the kernel, so the kernel is asked once and the part is one step to undo. (The
 * kernel answers after the page has drawn, and a step made while it is still answering is refused, `in_142`: the steps could not be run one after another.)
 */
function oneCommand(sc: Scene, steps: PartSteps): Result<Command> {
  const commands: Command[] = [];
  let at = sc;
  for (const make of steps) {
    const c = make(at);
    const next = apply(at, c);
    if (!next.ok) return next;
    commands.push(c);
    at = next.value;
  }
  return ok({ type: "batch", commands });
}
/** Make the part in the session, in one step. */
export function addPart(session: Session, v: AddPartValues): Result<Session> {
  const steps = addPartSteps(v);
  if (!steps.ok) return steps;
  const c = oneCommand(scene(session), steps.value);
  if (!c.ok) return c;
  const s = run(session, c.value, { tool: true });
  return s.message ? err(s.message) : ok(s);
}

// ---- the receivers: the hole or pocket a fastener goes into, cut into the body whose face is selected ----
export interface ReceiverValues extends Partial<PathRepeatValues> { kind: string; size: string; fit: string; depth: string; dx: string; dy: string; /** where the holes go: "centre" (the middle of the face), "picked" (the corners and circles selected), "outline" (along the face's outline) or "lines" (along the lines selected), `in_845` */ place?: string; /** a hole to tap: the thread engagement in percent; empty is the chart's tap drill */ engagement?: string; /** a nut pocket on the far side of the body as well ("nut"), or none (`in_909`) */ far?: string; /** a drill then tap: how deep the clearance part goes, mm (empty: the tapped part is 1.5 diameters), `in_910` */ drill?: string; /** "screw": the hardware is put into the holes as bodies (the screw, and the nut of a pocket); "none" (the default), `in_910` */ insert?: string; /** the screw's length, mm; empty is the longest standard length that fits */ length?: string; /** which line a face gives the rows (`in_958`): "auto" (a reasonable line, inset and spacing for the face and the hardware: the default, `in_980`), "outline" (its edges stepped in), "edge" (one edge stepped in) or "midline" (one edge stepped in to the middle of the face) */ rows?: string; /** how many rows, and how far apart (mm) */ rowCount?: string; rowGap?: string; /** a washer under the head of the screw put in ("yes"; the counterbore is made for it), or none, `in_1013` */ washer?: string; /** holes moved by the pointer in the preview (`in_965`): the place of each, by its number in the row, as the pointer put it */ moved?: Record<number, Vec3>; /** holes taken out of the row, by their number in it (`in_1013`) */ removed?: number[];
  /** the hole's own numbers, each typed over the standard's and kept until the standard is asked for again; empty is the standard's (`dec_feature_fastener_tool`, `in_2704`): the hole's diameter, the tap drill, the thread's diameter and pitch, the counterbore's diameter and depth, the countersink's diameter and angle (degrees) */
  holeDia?: string; tapDia?: string; threadDia?: string; pitch?: string; boreDia?: string; boreDepth?: string; sinkDia?: string; sinkAngle?: string;
  /** "yes": one fastener, where the face was clicked (`in_2704`), in place of rows */ one?: string; /** where that one stands, in space (taken onto the surface); none yet: the middle of the face */ at?: Vec3;
  /** the two lines its typed distances are measured from: the numbers of two sides of the face's outline, or -1 and -2 for the two lines through the middle of the face; chosen when it is placed and kept while it is moved */ from?: number[];
  /** the line of the snap the pointer has it on while it is dragged, drawn dashed */ snapLine?: Vec3[] }
export const receiverStart = (): ReceiverValues => ({ kind: "countersunk", size: "M3", fit: "medium", depth: "", dx: "0", dy: "0", engagement: "", ...pathRepeatStart(), value: lengthTypedText(settings.fastener.spacing), corners: "each", offset: lengthTypedText(settings.fastener.inset), far: "none", drill: "", insert: "none", length: "", rows: "auto", rowCount: "1", rowGap: lengthTypedText(settings.fastener.rowGap), washer: "none", ...standardHole(), one: "no" });
/** The boxes of the hole's own numbers, all empty: the standard's numbers are used. */
export function standardHole(): Pick<ReceiverValues, OwnField> { return { holeDia: "", tapDia: "", threadDia: "", pitch: "", boreDia: "", boreDepth: "", sinkDia: "", sinkAngle: "" }; }
type OwnField = "holeDia" | "tapDia" | "threadDia" | "pitch" | "boreDia" | "boreDepth" | "sinkDia" | "sinkAngle";
/** Each number of a hole that can be typed: its box, and its name in a line of words. */
const OWN_FIELDS: readonly { key: HoleOwnKey; field: OwnField; name: string; angle?: true }[] = [
  { key: "hole", field: "holeDia", name: "hole diameter" }, { key: "tap", field: "tapDia", name: "tap drill" }, { key: "thread", field: "threadDia", name: "thread diameter" }, { key: "pitch", field: "pitch", name: "pitch" },
  { key: "boreDiameter", field: "boreDia", name: "counterbore diameter" }, { key: "boreDepth", field: "boreDepth", name: "counterbore depth" }, { key: "sinkDiameter", field: "sinkDia", name: "countersink diameter" }, { key: "sinkAngle", field: "sinkAngle", name: "countersink angle", angle: true },
];
/** The numbers typed over the standard's (a length in the number system in use, the angle in degrees), or which box does not hold a number. An empty box is the standard's. */
export function ownOf(v: ReceiverValues): Result<HoleOwn> {
  const own: HoleOwn = {};
  for (const f of OWN_FIELDS) {
    const t = (v[f.field] ?? "").trim();
    if (t === "") continue;
    const n = f.angle ? typedNumber(t.replace("°", "")) : typedLength(t);
    if (n === null) return err(`type the ${f.name} as a number`);
    own[f.key] = n;
  }
  return ok(own);
}
const ownOrNone = (v: ReceiverValues): HoleOwn => { const o = ownOf(v); return o.ok ? o.value : {}; };
/** The numbers the hole of the answers is cut with (a box that does not hold a number yet counts as empty). */
function numbersOf(v: ReceiverValues): HoleNumbers | null {
  if (!isFastenerSize(v.size)) return null;
  const e = engagementOf(v.engagement ?? "");
  return holeNumbers(v.size, fitOf(v.fit), e ?? undefined, false, ownOfKind(kindOf(v.kind), ownOrNone(v)));
}
const angleText = (deg: number): string => `${Math.round(deg * 100) / 100}`;
/** What each box of the hole's own numbers would hold if it were empty: the standard's number for the type, the size and the fit, as the text of a box (`in_2704`: the defaults are set by the fastener). */
export function standardHoleText(v: ReceiverValues): Record<OwnField, string> {
  const out = standardHole() as Record<OwnField, string>;
  if (!isFastenerSize(v.size)) return out;
  const kind = kindOf(v.kind);
  const typed = ownOfKind(kind, ownOrNone(v));
  const washer = v.insert === "screw" && v.washer === "yes" && washerable(kind);
  // the tap drill's default follows a thread or a pitch that is typed: it is what the box would be if only it were emptied
  const st = holeNumbers(v.size, fitOf(v.fit), engagementOf(v.engagement ?? "") ?? undefined, washer, { ...(typed.thread !== undefined ? { thread: typed.thread } : {}), ...(typed.pitch !== undefined ? { pitch: typed.pitch } : {}) });
  const plain = holeStandard(v.size, fitOf(v.fit), engagementOf(v.engagement ?? "") ?? undefined, washer);
  for (const f of OWN_FIELDS) out[f.field] = f.angle ? angleText(plain[f.key]) : lengthBoxText(f.key === "tap" ? st.tap : plain[f.key]);
  return out;
}
/** The numbers of this type of hole that are typed over the standard's, in a line of words, each with the standard's beside it; "" when the hole is all the standard's. */
export function ownNote(v: ReceiverValues): string {
  if (!isFastenerSize(v.size)) return "";
  const kind = kindOf(v.kind);
  const own = ownOf(v);
  if (!own.ok) return "";
  const std = standardHoleText(v);
  const said = OWN_FIELDS.filter((f) => OWN_FOR[kind].includes(f.key) && own.value[f.key] !== undefined).map((f) => (f.angle ? `${f.name} ${angleText(own.value[f.key]!)}° (standard ${std[f.field]}°)` : `${f.name} ${lengthSetWithUnit(own.value[f.key]!)} (standard ${std[f.field]} ${unitName("mm")})`));
  return said.length ? `Typed over the standard for ${v.size}: ${said.join("; ")}. They are kept when the size or the type changes.` : "";
}
/** Whether any box of the hole's own numbers holds something (for this type of hole or another): the standard can be asked for again. */
export const hasOwn = (v: ReceiverValues): boolean => OWN_FIELDS.some((f) => (v[f.field] ?? "").trim() !== "");
/** The clearance fits as the panel names them: close, normal and loose are ISO 273's fine, medium and coarse series, each with its diameter for the size. */
export function fitChoices(size: string): { id: string; label: string }[] {
  const words: Record<ClearanceFit, string> = { fine: "close", medium: "normal", coarse: "loose" }; // (each with its diameter is a whole text of its own, so it can be translated, `dec_languages`)
  const sized: Record<ClearanceFit, (d: string, unit: string) => string> = { fine: (d, unit) => `close (${d} ${unit})`, medium: (d, unit) => `normal (${d} ${unit})`, coarse: (d, unit) => `loose (${d} ${unit})` };
  return CLEARANCE_FITS.map((f) => ({ id: f, label: isFastenerSize(size) ? sized[f](lengthBoxText(clearanceHole(size, f)), unitName("mm")) : words[f] }));
}
const kindOf = (s: string): ReceiverKind => (RECEIVER_KINDS.find((k) => k.id === s)?.id ?? "clearance");
const fitOf = (s: string): ClearanceFit => (s === "fine" || s === "coarse" ? s : "medium");

/** A flat face of a body: a plane of the body that is not a round or curved face. */
const isFlatFace = (p: Part | undefined): p is Extract<Part, { kind: "plane" }> => !!p && p.kind === "plane" && p.origin === "body" && !p.rounded && !p.round && !p.curved && !!p.mesh?.length;
/** The place a selected part stands for: a corner is where it is; a circle (drawn, a round face of the body or a circular edge of it) is its centre. Null for anything else. */
function placeOf(sc: Scene, p: Part): Vec3 | null {
  const get = (r: Ref) => sc.parts[r];
  if (p.kind === "corner") return pointOf(get, p.ref);
  return roundOf(get, p.ref)?.center ?? null;
}
/**
 * The box of the body a face belongs to. A face's name does not say which body it is of (every face is `b/body/f@...` whatever the bodies are called, and several bodies may stand in the scene), so it is the smallest body whose box holds the face's own
 * box; with none, the box of all the bodies together (never a made-up large number: the holes' depth and the preview follow from it).
 */
function bodyBoxOf(sc: Scene, face: Extract<Part, { kind: "plane" }>): { min: Vec3; max: Vec3 } | undefined {
  const bodies = Object.values(sc.parts).filter((p): p is Extract<Part, { kind: "body" }> => p.kind === "body" && !!p.bbox);
  const m = face.mesh;
  if (m && m.length >= 3) {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i + 2 < m.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k]!, m[i + k]!); hi[k] = Math.max(hi[k]!, m[i + k]!); }
    const holds = bodies.filter((b) => [0, 1, 2].every((k) => lo[k]! >= b.bbox!.min[k]! - 1e-3 && hi[k]! <= b.bbox!.max[k]! + 1e-3));
    const vol = (b: Extract<Part, { kind: "body" }>): number => [0, 1, 2].reduce((a, k) => a * (b.bbox!.max[k]! - b.bbox!.min[k]!), 1);
    holds.sort((a, b) => vol(a) - vol(b));
    if (holds[0]) return holds[0].bbox;
  }
  if (!bodies.length) return undefined;
  return { min: [0, 1, 2].map((k) => Math.min(...bodies.map((b) => b.bbox!.min[k]!))) as unknown as Vec3, max: [0, 1, 2].map((k) => Math.max(...bodies.map((b) => b.bbox!.max[k]!))) as unknown as Vec3 };
}
/** What a Cut's record keeps of which piece of a divided face it was made on (`dec_split_face_both_pieces`). */
const pieceKept = (f: Part | undefined): { side?: string; cuts?: string[] } => (f?.kind === "plane" && f.beside ? { side: f.beside, cuts: f.cuts ?? [] } : {});
/** The flat face of a body that a drawn plane was made on (`planeForDrawing`): the one with that face's name, or, where the face has none, the one that lies in the plane. Undefined when there is not exactly one. */
function faceDrawnOn(sc: Scene, ref: Ref): Extract<Part, { kind: "plane" }> | undefined {
  const p = sc.parts[ref];
  if (p?.kind !== "plane" || !p.onBody) return undefined;
  const n = normalOfPlane(p);
  // (the face's name may be on another piece now: one that is bounded otherwise than the plane's is not it, and the one that is bounded so is)
  const picked = p.faceSide ? Object.values(sc.parts).filter(isFlatFace).filter((f) => sameSide(p.faceSide, f.beside, p.faceCuts) === "same" && dot(normalOfPlane(f), n) > 1 - 1e-6) : [];
  if (picked.length === 1) return picked[0];
  const found = Object.values(sc.parts).filter(isFlatFace).filter((f) => sameSide(p.faceSide, f.beside, p.faceCuts) !== "other").filter((f) => {
    const owner = f.of ? (sc.parts[f.of] as { id?: string } | undefined)?.id : undefined;
    return dot(normalOfPlane(f), n) > 1 - 1e-6 && Math.abs(dot([f.at[0] - p.at[0], f.at[1] - p.at[1], f.at[2] - p.at[2]], n)) < 1e-4 && (!owner || !p.body || owner === p.body) && (!p.face || !f.stable || f.stable === p.face || !!f.stableAlso?.includes(p.face));
  });
  return found.length === 1 ? found[0] : undefined;
}
/** The flat faces that the selected lines drawn on a face stand for (`in_882`). */
const facesOfLines = (sc: Scene, sel: readonly Part[]) => [...new Set(sel.flatMap((p) => (p.kind === "line" && p.origin === "drawn" && p.plane ? faceDrawnOn(sc, p.plane) ?? [] : [])))];
/**
 * The flat face selected, as a plane with the point the hole is centred on (the middle of the face's box across it), how far the body reaches through, and the places picked: the face with, if wanted, corners and circles
 * selected too (a corner, the centre of a drawn circle, of a round face or of a circular edge of the body, `in_707`), each taken onto the face along its normal. Or why there is none.
 */
export function selectedFace(session: Session): Result<{ spot: FaceSpot; through: number; /** how far the body reaches along the inward normal of the face */ reach: number; points: Vec3[]; /** the lines selected with the face, a path for a row of holes (`in_845`) */ lines: Ref[]; face: Extract<Part, { kind: "plane" }> }> {
  const sc = scene(session);
  const sel = selection(session).map((r) => sc.parts[r]).filter((p): p is NonNullable<typeof p> => !!p);
  let faces = sel.filter(isFlatFace);
  if (!faces.length) { // a line drawn on a flat face of a body stands for that face (`in_882`: select a line, and the holes follow it)
    const found = facesOfLines(sc, sel);
    if (found.length === 1) faces = found;
  }
  const face = faces.length === 1 ? faces[0]! : null;
  if (!face) return err(faces.length > 1 ? "select one flat face of a body (and, to place the hole, corners or circles)" : "select one flat face of a body first");
  const picked: Vec3[] = [];
  const lines: Ref[] = [];
  for (const p of sel) {
    if (p === face) continue;
    const at = placeOf(sc, p);
    if (at) picked.push(at);
    else if (p.kind === "line") lines.push(p.ref); // (a straight line or an arc that is not a circle: a path for a row of holes)
    else return err("with the face, select only corners, circles or lines to place the holes by");
  }
  const n = normalOfPlane(face);
  const onFace = (q: Vec3): Vec3 => { const h = dot([q[0] - face.at[0], q[1] - face.at[1], q[2] - face.at[2]], n); return [q[0] - n[0] * h, q[1] - n[1] * h, q[2] - n[2] * h]; };
  const points: Vec3[] = [];
  for (const q of picked.map(onFace)) if (!points.some((o) => Math.hypot(o[0] - q[0], o[1] - q[1], o[2] - q[2]) < 1e-6)) points.push(q); // (two parts at one place are one hole)
  let lo: [number, number] = [Infinity, Infinity], hi: [number, number] = [-Infinity, -Infinity];
  const mesh = face.mesh!;
  for (let i = 0; i + 2 < mesh.length; i += 3) {
    const d: Vec3 = [mesh[i]! - face.at[0], mesh[i + 1]! - face.at[1], mesh[i + 2]! - face.at[2]];
    const [x, y] = [dot(d, face.u), dot(d, face.v)];
    lo = [Math.min(lo[0], x), Math.min(lo[1], y)]; hi = [Math.max(hi[0], x), Math.max(hi[1], y)];
  }
  const cx = (lo[0] + hi[0]) / 2, cy = (lo[1] + hi[1]) / 2;
  const centre: Vec3 = [face.at[0] + face.u[0] * cx + face.v[0] * cy, face.at[1] + face.u[1] * cx + face.v[1] * cy, face.at[2] + face.u[2] * cx + face.v[2] * cy];
  const box = bodyBoxOf(sc, face);
  const through = box ? Math.hypot(box.max[0] - box.min[0], box.max[1] - box.min[1], box.max[2] - box.min[2]) : 1000;
  const nIn = normalOfPlane(face);
  // how far the body goes from this face to its far side, along the way the hole goes: the face's place along the normal less the lowest corner of the body's box
  const along0 = nIn[0] * face.at[0] + nIn[1] * face.at[1] + nIn[2] * face.at[2];
  const lowest = box ? Math.min(...[box.min[0], box.max[0]].flatMap((x) => [box.min[1], box.max[1]].flatMap((y) => [box.min[2], box.max[2]].map((z) => nIn[0] * x + nIn[1] * y + nIn[2] * z)))) : along0 - through;
  const reach = Math.max(0, along0 - lowest);
  return ok({ spot: { plane: face.ref, centre, u: face.u, v: face.v }, through, reach, points, lines, face });
}
export const whyNoReceiver = (session: Session): string | null => { const f = selectedFace(session); return f.ok ? null : f.error; };

/** What the selection offers for placing the holes: how many places were picked, how many lines, and the face's outline and the lines as paths (or why they are not). */
export interface ReceiverContext { /** the surface is a round face (`in_929`) */ curved?: boolean; /** the edges of the face selected with it (`in_958`) */ edges: number; places: number; /** the lines drawn on a plane that are selected: a path of their own */ lines: number; outline: Result<Path> | null; linePath: Result<Path> | null }
export function receiverContext(session: Session): ReceiverContext | null {
  const sc = scene(session);
  const round = selectedRound(session);
  if (round) {
    if (!round.ok) return null;
    const own = new Set(faceEdges(sc, round.value.face));
    const drawn = round.value.lines.filter((x) => !own.has(x));
    const lp = drawn.length ? readLinesPath(sc, drawn, round.value.face) : null;
    return { curved: true, edges: round.value.lines.length - drawn.length, places: round.value.points.length, lines: drawn.length, outline: null, linePath: lp ? (lp.ok ? ok(lp.value.path) : lp) : null };
  }
  const f = selectedFace(session);
  if (!f.ok) return null;
  const outline = readFaceOutline(sc, f.value.face, faceEdges(sc, f.value.face));
  const own = new Set(faceEdges(sc, f.value.face));
  const drawn = f.value.lines.filter((x) => !own.has(x));
  const linePath = drawn.length ? readLinesPath(sc, drawn, f.value.face) : null;
  return { edges: f.value.lines.length - drawn.length, places: f.value.points.length, lines: drawn.length, outline, linePath: linePath ? (linePath.ok ? ok(linePath.value.path) : linePath) : null };
}
const PLACES = ["centre", "picked", "auto", "outline", "edge", "midline", "lines", "single"] as const;
type Where = (typeof PLACES)[number];
const whereOf = (v: ReceiverValues, ctx?: ReceiverContext | null): Where => {
  const w = (PLACES as readonly string[]).includes(v.place ?? "") ? (v.place as Where) : ctx?.places ? "picked" : "centre";
  return w === "picked" && ctx && !ctx.places ? "centre" : w === "lines" && ctx && !ctx.lines ? "centre" : w;
};

/** The receivers the helper bar offers: the id and a short name. */
export const receiverKinds = (): { id: string; label: string }[] => RECEIVER_KINDS.map((k) => ({ id: k.id, label: k.short }));
/** The sizes the helper bar offers. */
export const receiverSizes = (): string[] => [...FASTENER_SIZES];
/** The engagement typed as a fraction: undefined for empty (the chart's drill), null for something that is not a number. */
const engagementOf = (text: string): number | undefined | null => {
  if (text.trim() === "") return undefined;
  const n = Number(text.trim().replace("%", ""));
  return Number.isFinite(n) ? n / 100 : null;
};

/** How many places the selection names: the corners and circles picked, 0 when none (the hole goes in the middle of the face). */
export const placesPicked = (session: Session): number => { const f = selectedFace(session); return f.ok ? f.value.points.length : 0; };

/** Cut the receiver into the body whose flat face is selected: the steps, one after another from the scene each leaves. */
/** What the answers would cut: the receiver, the size and fit, how deep, the thread engagement, the face's spot (for its two ways and its normal) and the centre of each hole. The cut and the preview are both made from it. */
export interface ReceiverPlan { /** by place, a hole that stops at the bottom of the picked body to keep a thread under it (`in_3488`): its depth and the screw that fits it; null for a hole that goes as `depth` says. Absent when none stops */ stops?: (HoleStop | null)[]; /** where the rules put each hole, before any was moved by hand (`in_1051`) */ base: Vec3[]; /** the number in the row of each hole left (a hole taken out leaves a gap in the numbers, `in_1013`) */ index: number[]; /** the counterbore is made for a washer under the head (`in_1013`) */ washer: boolean; /** how the depth was chosen when it was not typed (`in_1011`) */ depthNote?: string; kind: ReceiverKind; size: FastenerSize; fit: ClearanceFit; depth: number; engagement: number | undefined; spot: FaceSpot; places: Vec3[]; /** a nut pocket is cut on the far side of the body too */ far: boolean; /** the spacing the holes stand at when they follow a path (the adjusted one, for a fit), else null */ spacing: number | null; /** what the automatic rules chose, in words (`in_980`) */ auto?: string; /** the inset the rows were made with when it was cut down because the face is too small for what was asked (`in_965`) */ insetUsed?: number; /** the lines the holes follow, each as a polyline on the surface (none when they do not follow one) */ guide: Vec3[][]; /** how far the body reaches through, along the face's inward normal */ reach: number; /** how far everything in the way reaches from the face (the body and whatever is under it, `in_949`) */ stack: number; /** a drill then tap: how deep the clearance part goes */ drill: number | undefined; /** the spot of each place, with its own way in (the same on a flat face; each its own on a curved one, `in_929`) */ spots: FaceSpot[]; /** the surface is curved */ curved: boolean; /** the hardware put into the holes (`in_910`), or null */ insert: { screw: { family: "countersunk" | "socketHead"; length: number; seat: number; /** how much room the hole has for it, mm */ room: number } | null; nut: "near" | "far" | null; /** a washer under the head, `in_1013` */ washer: boolean } | null; /** the numbers typed over the standard's that this hole is cut with (`in_2704`) */ own: HoleOwn; /** one fastener placed by a click (`in_2704`): its two typed distances, the lines they are measured from, and whether it stands off the face */ one?: { dims: OneDim[]; from: number[]; outside: boolean; /** on a round face: it is held at the end or the side of the face, since the place asked for is past it (in words) */ held?: string } }
/**
 * How far everything in the way reaches from the face, along the way the holes go (`in_949`): from each place a ray goes into the model, and the farthest a body's box lets it go is how far the cut can matter (a lid on an object: the lid and the object under it). Never less than
 * the body of the face itself (`reach`). The boxes are the bodies' boxes, so a body whose box is in the way but whose shape is not is counted: the far end of the preview may be long.
 */
function stackReach(sc: Scene, spot: FaceSpot, places: readonly Vec3[], reach: number): number {
  const n = unit3(cross3v(spot.u, spot.v)); // (out of the body)
  const bodies = Object.values(sc.parts).filter((p): p is Extract<Part, { kind: "body" }> => p.kind === "body" && !!p.bbox);
  let far = reach;
  for (const c of places) for (const b of bodies) {
    let t0 = -Infinity, t1 = Infinity, hit = true;
    for (let k = 0; k < 3; k++) {
      const d = -n[k]!; // (into the model)
      const o = c[k]!;
      if (Math.abs(d) < 1e-9) { if (o < b.bbox!.min[k]! - 1e-6 || o > b.bbox!.max[k]! + 1e-6) hit = false; continue; }
      const [a, e] = [(b.bbox!.min[k]! - o) / d, (b.bbox!.max[k]! - o) / d];
      t0 = Math.max(t0, Math.min(a, e)); t1 = Math.min(t1, Math.max(a, e));
    }
    if (hit && t1 >= Math.max(t0, 0) && t1 > 1e-6) far = Math.max(far, t1);
  }
  return far;
}
type ScrewFit = NonNullable<NonNullable<ReceiverPlan["insert"]>["screw"]>;
/** The screw for a hole with `room` mm under its seat: the typed length, else the shortest standard one that reaches the end of an open hole, or the longest that fits a blind one (`in_982`). */
function screwFit(size: FastenerSize, typedText: string | undefined, family: ScrewFit["family"], seat: number, room: number, blind: boolean): Result<ScrewFit> {
  const typed = (typedText ?? "").trim() === "" ? undefined : typedLength(typedText!);
  if (typed === null) return err("type the screw length as a number");
  const length = typed ?? (blind ? longestStandard(room) : (shortestStandard(room) ?? longestStandard(room)));
  if (length === null || length === undefined) return err(`no standard ${size} screw is short enough for a hole ${roughLength(room)} deep`);
  if (blind && length > room + 1e-9) return err(`a ${length} mm screw is longer than the ${roughLength(room)} the hole has`);
  return ok({ family, length, seat, room: Math.round(room * 100) / 100 });
}

export interface HoleStop { depth: number; screw: ScrewFit | null }
/** A threaded hole of the Fastener tool under the face, in another body than the face's: the radius of its wall, how deep under the face it starts and ends, and its size. */
interface ThreadUnder { r: number; at: Vec3; top: number; bottom: number; size: FastenerSize }
function threadsUnder(sc: Scene, face: Extract<Part, { kind: "plane" }>): ThreadUnder[] {
  if (!sc.steps.some((st) => { const h = holeOfStep(st); return h?.kind === "tapped" || h?.kind === "drillTap"; })) return [];
  const n = normalOfPlane(face), mine = bodyOfPart(sc, face.ref);
  const out: ThreadUnder[] = [];
  for (const p of Object.values(sc.parts)) {
    if (p.kind !== "plane" || p.origin !== "body" || !p.mesh || bodyOfPart(sc, p.ref) === mine) continue;
    const round = roundOf((r) => sc.parts[r], p.ref);
    if (!round?.normal || Math.hypot(...crossV(round.normal, n)) > 1e-3) continue; // (the wall of a hole that goes the way the new one would)
    const hole = holeOfFace(sc, p.ref);
    if (!hole || (hole.record.kind !== "tapped" && hole.record.kind !== "drillTap")) continue;
    let top = Infinity, bottom = -Infinity;
    for (let i = 0; i + 2 < p.mesh.length; i += 3) {
      const d = n[0] * (face.at[0] - p.mesh[i]!) + n[1] * (face.at[1] - p.mesh[i + 1]!) + n[2] * (face.at[2] - p.mesh[i + 2]!);
      top = Math.min(top, d); bottom = Math.max(bottom, d);
    }
    if (top > 1e-3) out.push({ r: round.radius, at: round.center, top, bottom, size: hole.record.size });
  }
  return out;
}
/** A depth under the face as a flat face there has it: the triangles and the boxes are only near (a little short would leave a skin in the hole), so the plane of a face within 0.001 mm is taken, else the number to a millionth. */
function faceDepth(sc: Scene, face: Extract<Part, { kind: "plane" }>, near: number): number {
  const n = normalOfPlane(face);
  let best = near, gap = 1e-3;
  for (const f of Object.values(sc.parts)) {
    if (!isFlatFace(f) || Math.abs(dot(normalOfPlane(f), n)) < 1 - 1e-9) continue;
    const d = dot(n, [face.at[0] - f.at[0], face.at[1] - f.at[1], face.at[2] - f.at[2]]);
    if (Math.abs(d - near) < gap) { gap = Math.abs(d - near); best = d; }
  }
  return Math.round(best * 1e6) / 1e6;
}
/**
 * Which holes of an empty depth stop at the bottom of the picked body (`in_3488`, answer 1): a clearance hole (plain, countersunk or counterbored) that would go on into a narrower threaded hole of a body under it, so that the
 * thread is not drilled out. Every other hole goes as before (`in_949`). One whose head's recess does not fit above the thread is left as it was.
 */
function stopsOverThreads(sc: Scene, v: ReceiverValues, face: Extract<Part, { kind: "plane" }>, places: readonly Vec3[], reach: number, hw: Hardware): Result<(HoleStop | null)[]> {
  const none = places.map(() => null);
  if (v.depth.trim() !== "" || hw.far || (hw.kind !== "clearance" && hw.kind !== "countersunk" && hw.kind !== "counterbore")) return ok(none);
  const size = v.size as FastenerSize;
  const threads = threadsUnder(sc, face);
  if (!threads.length) return ok(none);
  const n = normalOfPlane(face);
  const wide = holeNumbers(size, fitOf(v.fit), undefined, hw.washer, hw.own).hole / 2;
  const out: (HoleStop | null)[] = [];
  for (const c of places) {
    const under = threads.filter((t) => {
      const d: Vec3 = [t.at[0] - c[0], t.at[1] - c[1], t.at[2] - c[2]], h = dot(d, n);
      return t.r < wide - 1e-3 && Math.hypot(d[0] - n[0] * h, d[1] - n[1] * h, d[2] - n[2] * h) < wide + t.r - 1e-3;
    });
    const first = under.sort((a, b) => a.top - b.top)[0];
    if (!first || first.top >= hw.depth - 1e-6) { out.push(null); continue; } // (the hole would not get as far as the thread: nothing to keep)
    const depth = faceDepth(sc, face, Math.min(reach, first.top));
    if (depth >= hw.depth - 1e-6 || receiverProblem(hw.kind, size, fitOf(v.fit), depth, hw.engagement, undefined, hw.washer, hw.own)) { out.push(null); continue; }
    let screw: ScrewFit | null = null;
    if (hw.insert?.screw) { // (the screw goes on into the thread below when that is of its size)
      const { family, seat } = hw.insert.screw;
      const fit = screwFit(size, v.length, family, seat, (first.size === size ? first.bottom : depth) - seat, true);
      if (!fit.ok) return fit;
      screw = fit.value;
    }
    out.push({ depth, screw });
  }
  return ok(out);
}
/** What the answers say about the receiver itself, whatever the surface: the kind, the depth, the thread, the drilled part, the nut on the far side and the hardware put in. `through` is the depth of a hole right through, `reach` how far the hole can go (the room the screw has). */
interface Hardware { own: HoleOwn; washer: boolean; /** how the depth was chosen, when it was not typed (`in_1011`) */ depthNote?: string; kind: ReceiverKind; depth: number; engagement: number | undefined; drill: number | undefined; far: boolean; insert: ReceiverPlan["insert"] }
function hardwareOf(v: ReceiverValues, through: number, reach: number, stack: number, curved: boolean, limit = Infinity): Result<Hardware> {
  if (!isFastenerSize(v.size)) return err(`${v.size} is not a size this family has`);
  const kind = kindOf(v.kind);
  const below = stack > reach + 1e-6; // (more body under the one the face is of: a lid on an object, `in_949`)
  const tapLen0 = Math.round(1.5 * Number(v.size.slice(1)) * 10) / 10;
  // empty depth: right through everything in the way; a hole drilled and tapped is blind, so it is the body's thickness and a pilot's length past it
  // an empty depth is chosen for the part (`in_1011`): not right through whatever is in the way, but a screw length (6 diameters, as a standard length), or right through when that is not much further (1.5 times it); on a curve never so deep that the holes
  // meet one another toward the middle (`limit`); a hole to tap is blind: the body's thickness and a pilot past it; a nut on the far side needs the hole right through
  const dia = Number(v.size.slice(1));
  const preferred = shortestStandard(6 * dia) ?? 20;
  const typedOwn = ownOf(v); // (the numbers typed over the standard's, `in_2704`)
  if (!typedOwn.ok) return typedOwn;
  const own = ownOfKind(kind, typedOwn.value);
  const washer = v.insert === "screw" && v.washer === "yes" && washerable(kind); // (a washer under the head of the screw: only where there is a head on the surface or in a counterbore)
  const eng0 = engagementOf(v.engagement ?? "");
  const nums = holeNumbers(v.size, fitOf(v.fit), eng0 ?? undefined, washer, own);
  const recess = kind === "countersunk" ? Math.max(countersink(v.size).depth, sinkDepth(nums, drawnHole(v.size, own) / 2)) : kind === "counterbore" ? nums.boreDepth : kind === "nutPocket" ? nutTrap(v.size).depth : 0;
  let depthNote: string | undefined;
  let autoDepth = through;
  if (v.depth.trim() === "") {
    if (kind === "drillTap" && below) autoDepth = Math.round((reach + tapLen0) * 100) / 100;
    else if (v.far === "nut") autoDepth = through;
    else if (stack <= 1.5 * preferred + 1e-6 && stack <= limit + 1e-6) { autoDepth = through; depthNote = `right through, ${roughLength(stack)}`; }
    else {
      autoDepth = Math.max(Math.min(preferred, Math.floor(limit)), recess + dia);
      depthNote = limit < preferred ? `${roughLength(autoDepth)} deep: the holes would meet beyond ${roughLength(limit)}` : `${roughLength(autoDepth)} deep (a ${preferred} mm screw; through would be ${roughLength(stack)})`;
      if (limit < recess + dia) depthNote += ". They are too close: spread them out";
    }
  }
  const depth = v.depth.trim() === "" ? autoDepth : typedLength(v.depth);
  if (depth === null) return err("type the depth and the distances as numbers");
  const engagement = engagementOf(v.engagement ?? "");
  if (engagement === null) return err("type the thread engagement as a number of percent");
  const tapLen = Math.round(1.5 * Number(v.size.slice(1)) * 10) / 10; // (a tapped part by default 1.5 diameters deep)
  const drillTyped = (v.drill ?? "").trim() === "" ? undefined : typedLength(v.drill!);
  if (drillTyped === null) return err("type the drilled depth as a number");
  const drill = kind === "drillTap" ? (drillTyped ?? (below ? Math.round(reach * 100) / 100 : Math.round((Math.min(depth, stack) - tapLen) * 10) / 10)) : undefined; // (clearance as deep as the body of the face, the tapped pilot past it)
  const bad = receiverProblem(kind, v.size, fitOf(v.fit), depth, engagement, drill, washer, own);
  if (bad) return err(bad);
  const far = v.far === "nut";
  if (far && curved) return err("a nut on the other side is not made for a curved surface yet");
  if (far && (kind === "tapped" || kind === "nutPocket")) return err("a nut on the other side goes with a hole right through: choose a clearance, countersunk or counterbored hole");
  if (far && v.depth.trim() !== "") return err("a nut on the other side needs the hole to go right through: leave the depth empty");
  let insert: ReceiverPlan["insert"] = null;
  if (v.insert === "screw") {
    const family = screwFor(kind);
    let screw: ScrewFit | null = null;
    if (family) {
      const seat = seatDepth(kind, v.size, washer, own.boreDepth);
      // a hole open at its far end (right through everything): a screw a little too long is better than one too short; a blind hole has no room beyond its end (`in_982`)
      const fit = screwFit(v.size, v.length, family, seat, Math.min(depth, stack) - seat, depth < stack - 1e-6 || kind === "drillTap");
      if (!fit.ok) return fit;
      screw = fit.value;
    }
    insert = { screw, nut: kind === "nutPocket" ? "near" : far ? "far" : null, washer };
  }
  return ok({ own, kind, depth, engagement, drill, far, insert, washer, ...(depthNote ? { depthNote } : {}) });
}
export function receiverPlan(session: Session, v: ReceiverValues, /** the steps of a cut being made again: their holes are not in the way */ replacing: readonly string[] = []): Result<ReceiverPlan> {
  const round = selectedRound(session);
  if (round) return round.ok ? curvedPlan(session, v, round.value) : round;
  const face = selectedFace(session);
  if (!face.ok) return face;
  const [dx, dy] = [typedLength(v.dx.trim() === "" ? "0" : v.dx), typedLength(v.dy.trim() === "" ? "0" : v.dy)];
  if (dx === null || dy === null) return err("type the depth and the distances as numbers");
  const sp = face.value.spot;
  const sc = scene(session);
  const fv = face.value;
  const edgeRefs = new Set(faceEdges(sc, fv.face));
  const edgeSel = fv.lines.filter((x) => edgeRefs.has(x));
  const drawn = fv.lines.filter((x) => !edgeRefs.has(x));
  const where = whereOf(v, { places: fv.points.length, lines: drawn.length, edges: 0, outline: null, linePath: null });
  let spots: FaceSpot[];
  let guide: Vec3[][] = [];
  let spacing: number | null = null;
  let insetUsed: number | undefined;
  let autoNote: string | undefined;
  let one: ReceiverPlan["one"];
  let along = false;
  if (where === "auto" || where === "outline" || where === "edge" || where === "midline" || where === "lines") {
    const rules = pathRepeatNumbers({ ...pathRepeatStart(), ...v } as PathRepeatValues);
    if (!rules.ok) return rules;
    const rn = rowNumbers(v);
    if (!rn.ok) return rn;
    const surf = flatSurface(sc, fv);
    let got: Result<RowsMade>;
    if (where === "lines") { // lines drawn on a plane: taken onto the face along its normal
      const l = readLinesPath(sc, drawn, fv.face);
      if (!l.ok) return l;
      const b = planeBasis(l.value.plane);
      const n = normalOfPlane(fv.face);
      const map = (q: Pt): Result<FaceSpot> => {
        const p: Vec3 = [b.at[0] + b.u[0] * q[0] + b.v[0] * q[1], b.at[1] + b.u[1] * q[0] + b.v[1] * q[1], b.at[2] + b.u[2] * q[0] + b.v[2] * q[1]];
        const h = dot([p[0] - fv.face.at[0], p[1] - fv.face.at[1], p[2] - fv.face.at[2]], n);
        return ok({ ...sp, centre: [p[0] - n[0] * h, p[1] - n[1] * h, p[2] - n[2] * h] });
      };
      got = rowsAlongLine(l.value.path, map, rules.value.rules, rn.value.count, rn.value.gap);
    } else if (where === "auto") got = autoRows(surf, rules.value.rules, rn.value.count, rn.value.gap, headRadius(v), Number(v.size.slice(1)) || 4);
    else {
      const edge = where !== "outline" && edgeSel.length && surf.outline.ok ? flatSideOf(sc, fv.face, edgeSel[0]!, surf.outline.value) : null;
      got = rowsFromEdges(surf, where, edge, rules.value.rules, rn.value.count, rn.value.gap);
    }
    if (!got.ok) return got;
    spots = got.value.places; guide = got.value.guide; spacing = got.value.spacing; insetUsed = got.value.insetUsed; autoNote = got.value.auto;
    along = true;
  } else if (where === "single") { // one fastener where the face was clicked (`in_2704`): on the face under the place, or in its middle while none is given
    const o = flatOne(sc, fv, v);
    spots = [{ ...sp, centre: o.at }];
    one = { dims: o.dims, from: o.from, outside: o.outside };
    if (v.snapLine && v.snapLine.length > 1) guide = [v.snapLine];
    along = true; // (its place is its own: the two offsets `dx` and `dy` are not added)
  } else spots = (where === "picked" ? fv.points : [sp.centre]).map((c): FaceSpot => ({ ...sp, centre: c })); // (the places picked, or the middle of the face)
  const baseAll = spots.map((q) => q.centre);
  for (const [i, t] of Object.entries(where === "single" ? {} : (v.moved ?? {}))) { // (a hole the pointer moved: onto the face at the place it was put)
    const k = Number(i);
    if (!spots[k]) continue;
    const n = normalOfPlane(fv.face);
    const h = dot([t[0] - fv.face.at[0], t[1] - fv.face.at[1], t[2] - fv.face.at[2]], n);
    spots[k] = { ...spots[k]!, centre: [t[0] - n[0] * h, t[1] - n[1] * h, t[2] - n[2] * h] };
  }
  const keep = spots.map((_, i) => i).filter((i) => where === "single" || !(v.removed ?? []).includes(i)); // (holes taken out by hand)
  if (!keep.length) return err("every hole has been taken out");
  spots = keep.map((i) => spots[i]!);
  const base = keep.map((i) => baseAll[i]!);
  const [ox, oy] = along ? [0, 0] : [dx, dy]; // (the offsets are from each place; along a line the line's own offset is the way in)
  // (holes the tool placed itself along the face stay clear of the sides: one that would break out is moved in toward the middle of the face, else left out; one the person placed is left where it is)
  let clearNote = "";
  if (where === "auto" || where === "outline" || where === "edge" || where === "midline") {
    const first = hardwareOf(v, face.value.through, face.value.reach, stackReach(sc, face.value.spot, spots.map((q) => q.centre), face.value.reach), false);
    const fits = first.ok ? holeFits(session, v, fv.face, first.value, replacing) : null;
    if (fits) {
      const gap = 2 * headRadius(v), kept: { i: number; centre: Vec3 }[] = [];
      let changed = false;
      spots.forEach((q, i) => {
        if (v.moved?.[keep[i]!]) { kept.push({ i, centre: q.centre }); return; }
        // (moved the least that will do: along one of the face's two ways before both, so a row keeps its distance from its edge)
        const d: Vec3 = [sp.centre[0] - q.centre[0], sp.centre[1] - q.centre[1], sp.centre[2] - q.centre[2]];
        const ways: Vec3[] = [scale3(sp.u, dot(d, sp.u)), scale3(sp.v, dot(d, sp.v)), d];
        const tries = [q.centre, ...ways.flatMap((w) => Array.from({ length: 40 }, (_, k) => add3(q.centre, scale3(w, (k + 1) / 40))))];
        const far = (c: Vec3): number => Math.hypot(c[0] - q.centre[0], c[1] - q.centre[1], c[2] - q.centre[2]);
        for (const c of tries.sort((x, y) => far(x) - far(y))) {
          const moved = far(c) > 1e-9;
          if ((!moved || kept.every((o) => Math.hypot(o.centre[0] - c[0], o.centre[1] - c[1], o.centre[2] - c[2]) >= gap)) && fits(c)) { kept.push({ i, centre: c }); changed ||= moved; return; }
        }
        changed = true;
      });
      if (!kept.length) return err("no room on this face for a hole clear of the sides: make it smaller or shallower");
      if (changed) clearNote = "some holes were moved in or left out, to stay clear of the sides";
      const at = kept.map((o) => ({ ...spots[o.i]!, centre: o.centre }));
      const ids = kept.map((o) => keep[o.i]!), bases = kept.map((o) => base[o.i]!);
      spots = at; keep.splice(0, keep.length, ...ids); base.splice(0, base.length, ...bases);
    }
  }
  const places = spots.map((q): Vec3 => [q.centre[0] + sp.u[0] * ox + sp.v[0] * oy, q.centre[1] + sp.u[1] * ox + sp.v[1] * oy, q.centre[2] + sp.u[2] * ox + sp.v[2] * oy]);
  const stack = stackReach(scene(session), face.value.spot, places, face.value.reach);
  const hw = hardwareOf(v, face.value.through, face.value.reach, stack, false);
  if (!hw.ok) return hw;
  const { kind, depth, engagement, drill, far, washer } = hw.value;
  let { insert, depthNote } = hw.value;
  const under = stopsOverThreads(scene(session), v, face.value.face, places, face.value.reach, hw.value);
  if (!under.ok) return under;
  const stops = under.value.some((x) => !!x) ? under.value : undefined;
  if (stops) {
    const stopped = stops.filter((x): x is HoleStop => !!x);
    const at = roughLength(stopped[0]!.depth);
    depthNote = stopped.length === stops.length ? `${at} deep: stops under this part to keep the thread below`
      : `stopped under this part to keep a thread: ${stopped.length} of ${stops.length} holes, ${at} deep; the others: ${depthNote}`;
    if (insert?.screw && stopped[0]!.screw && stopped.length === stops.length) insert = { ...insert, screw: stopped[0]!.screw };
  }
  return ok({ ...(stops ? { stops } : {}), own: hw.value.own, ...(one ? { one } : {}), base, index: keep, washer, ...(depthNote ? { depthNote } : {}), kind, size: v.size as FastenerSize, fit: fitOf(v.fit), depth, engagement, spot: sp, places, far, spacing, guide, reach: face.value.reach, stack, drill, insert, spots: places.map((c, i) => ({ ...spots[i]!, centre: c })), curved: false, ...(insetUsed !== undefined ? { insetUsed } : {}), ...(autoNote ? { auto: autoNote } : {}) , ...(clearNote ? { auto: [autoNote, clearNote].filter(Boolean).join("; ") } : {}) });
}

/** The radius the hardware takes at the surface: the head, the countersink, the counterbore or the nut pocket, whichever is widest (`in_980`). */
function headRadius(v: ReceiverValues): number {
  if (!isFastenerSize(v.size)) return 3;
  const kind = kindOf(v.kind);
  const n = numbersOf(v) ?? holeStandard(v.size, fitOf(v.fit)); // (with the numbers typed over the standard's, `in_2704`)
  const clear = n.hole / 2;
  const own = kind === "countersunk" ? n.sinkDiameter / 2 : kind === "counterbore" ? n.boreDiameter / 2 : kind === "nutPocket" ? nutTrap(v.size).acrossCorners / 2 : kind === "tapped" ? n.tap / 2 : clear;
  const screw = v.insert === "screw" && kind !== "countersunk" && kind !== "nutPocket" ? socketHeadDims(v.size).head.max / 2 : 0; // (a screw's head stands on the surface)
  const nut = v.far === "nut" ? nutTrap(v.size).acrossCorners / 2 : 0;
  const washer = v.insert === "screw" && v.washer === "yes" && washerable(kind) ? washerDims(v.size).outside.nom / 2 : 0;
  return Math.max(clear, own, screw, nut, washer);
}
/** How many rows and how far apart (`in_958`). */
function rowNumbers(v: ReceiverValues): Result<{ count: number; gap: number }> {
  const n = (v.rowCount ?? "1").trim() === "" ? 1 : Number(v.rowCount);
  const g = (v.rowGap ?? "8").trim() === "" ? 0 : typedLength(v.rowGap!);
  if (!Number.isInteger(n) || n < 1) return err("the number of rows must be a whole number, one or more");
  if (g === null || (n > 1 && !(g > 0))) return err("type the distance between the rows as a number above zero");
  return ok({ count: n, gap: g });
}
/** A flat face as a surface for the rows: its outline in the plane's own directions, and a place on the plane with the face's way in. */
function flatSurface(sc: Scene, f: { spot: FaceSpot; face: Extract<Part, { kind: "plane" }> }): RowSurface {
  const b = planeBasis(f.face);
  return {
    outline: readFaceOutline(sc, f.face, faceEdges(sc, f.face)),
    map: (q) => ok({ ...f.spot, centre: [b.at[0] + b.u[0] * q[0] + b.v[0] * q[1], b.at[1] + b.u[1] * q[0] + b.v[1] * q[1], b.at[2] + b.u[2] * q[0] + b.v[2] * q[1]] }),
  };
}
/** The side of the outline an edge of the face stands for (it keeps the way the outline runs, so the inside is on its left), else the edge as a line of its own. */
function flatSideOf(sc: Scene, face: Extract<Part, { kind: "plane" }>, ref: Ref, outline: Path): Path | null {
  const l = readLinesPath(sc, [ref], face);
  if (!l.ok || !l.value.path.segs[0]) return null;
  const e = l.value.path.segs[0];
  const same = (p: Pt, q: Pt): boolean => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-3;
  const hit = outline.segs.find((s) => (same(s.a, e.a) && same(s.b, e.b)) || (same(s.a, e.b) && same(s.b, e.a)));
  return { segs: [hit ?? e], closed: false };
}

// ---- a curved surface (`in_929`): a round face of a body, a line drawn across it, the holes going in along the surface's normal ----
/** The round face selected (a post's wall, a bore, a piece of one), with its axis, and the lines and places selected with it. Null when the selection holds no round face; or why the selection is not usable. */
interface Round { face: Extract<Part, { kind: "plane" }>; axis: Vec3; center: Vec3; radius: number; convex: boolean; range: [number, number]; /** the round face round the axis: from the way `e1` (a way out from the axis, through the middle of the face) turning toward `e2`, from `lo` to `hi` radians; `full`: the whole way round */ turn: { e1: Vec3; e2: Vec3; lo: number; hi: number; full: boolean }; through: number; points: Vec3[]; lines: Ref[] }
const isRoundFace = (p: Part | undefined): p is Extract<Part, { kind: "plane" }> => !!p && p.kind === "plane" && p.origin === "body" && !!p.mesh?.length && !!(p.curved || (p.round && p.radius));
function selectedRound(session: Session): Result<Round> | null {
  const sc = scene(session);
  const sel = selection(session).map((r) => sc.parts[r]).filter((p): p is NonNullable<typeof p> => !!p);
  const faces = sel.filter(isRoundFace);
  if (!faces.length || sel.some(isFlatFace) || facesOfLines(sc, sel).length) return null; // (a flat face selected, or a line drawn on one: it stands for that face and the round face is only a place to put a hole, as before)
  if (faces.length > 1) return err("select one round face of a body");
  const face = faces[0]!;
  const c = face.curved ?? { axis: face.round!.axis, dir: face.round!.dir, center: face.round!.center, radius: face.radius!, convex: face.round!.convex };
  const axis: Vec3 = unit3(c.dir ?? (c.axis === 0 ? [1, 0, 0] : c.axis === 1 ? [0, 1, 0] : [0, 0, 1]));
  const picked: Vec3[] = [];
  const lines: Ref[] = [];
  for (const p of sel) {
    if (p === face) continue;
    const at = placeOf(sc, p);
    if (at) picked.push(at);
    else if (p.kind === "line") lines.push(p.ref);
    else return err("with the round face, select only corners, circles or lines to place the holes by");
  }
  const mesh = face.mesh!;
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i + 2 < mesh.length; i += 3) { const t = dot([mesh[i]! - c.center[0], mesh[i + 1]! - c.center[1], mesh[i + 2]! - c.center[2]], axis); lo = Math.min(lo, t); hi = Math.max(hi, t); }
  // which way round the axis the face goes: the way out from the axis through the middle of it, and how far each side turns from it
  const radial = (k: number): Vec3 => { const d: Vec3 = [mesh[k]! - c.center[0], mesh[k + 1]! - c.center[1], mesh[k + 2]! - c.center[2]]; const t = dot(d, axis); return unit3([d[0] - axis[0] * t, d[1] - axis[1] * t, d[2] - axis[2] * t]); };
  const sum = [0, 0, 0];
  let count = 0;
  for (let i = 0; i + 2 < mesh.length; i += 3) { const r = radial(i); sum[0]! += r[0]; sum[1]! += r[1]; sum[2]! += r[2]; count++; }
  const full = Math.hypot(...sum) / Math.max(1, count) < 0.05;
  const e1 = full ? unit3(Math.abs(axis[0]) < 0.9 ? cross3v(axis, [1, 0, 0]) : cross3v(axis, [0, 1, 0])) : unit3(sum);
  const e2 = cross3v(axis, e1);
  let tlo = 0, thi = 0;
  if (!full) for (let i = 0; i + 2 < mesh.length; i += 3) { const r = radial(i); const t = Math.atan2(dot(r, e2), dot(r, e1)); tlo = Math.min(tlo, t); thi = Math.max(thi, t); }
  const box = bodyBoxOf(sc, face);
  const through = box ? Math.hypot(box.max[0] - box.min[0], box.max[1] - box.min[1], box.max[2] - box.min[2]) : 1000;
  return ok({ face, axis, center: c.center, radius: c.radius, convex: c.convex, range: [lo, hi], through, points: picked, lines, turn: { e1, e2, lo: full ? 0 : tlo, hi: full ? 2 * Math.PI : thi, full } });
}
const unit3 = (a: readonly number[]): Vec3 => { const l = Math.hypot(a[0]!, a[1]!, a[2]!) || 1; return [a[0]! / l, a[1]! / l, a[2]! / l]; };
/** A point of the surface under `q` (taken straight out from the axis), and the spot there: the way out of the body (away from the axis for a post, toward it for a bore), and two ways across. Or why not. */
function spotOnRound(r: Round, q: Vec3): Result<FaceSpot> {
  const d: Vec3 = [q[0] - r.center[0], q[1] - r.center[1], q[2] - r.center[2]];
  const a = dot(d, r.axis);
  const rv: Vec3 = [d[0] - r.axis[0] * a, d[1] - r.axis[1] * a, d[2] - r.axis[2] * a];
  const l = Math.hypot(...rv);
  if (l < 1e-6) return err("a place is on the axis of the round face: it has no way in");
  if (a < r.range[0] - 1e-6 || a > r.range[1] + 1e-6) return err("a place is past the end of the round face");
  const n = unit3(rv);
  const surface: Vec3 = [r.center[0] + r.axis[0] * a + n[0] * r.radius, r.center[1] + r.axis[1] * a + n[1] * r.radius, r.center[2] + r.axis[2] * a + n[2] * r.radius];
  const out: Vec3 = r.convex ? n : [-n[0], -n[1], -n[2]];
  const u = unit3(cross3v(r.axis, out)); // (across the surface, round the axis)
  const v = cross3v(out, u); // (along the axis; u x v = out)
  return ok({ plane: r.face.ref, centre: surface, u, v });
}
const cross3v = (a: readonly number[], b: readonly number[]): Vec3 => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
/** A point of space as the round face's own two directions: the way round (the arc length from the middle of the face) and the way along the axis. */
function uvOnRound(r: Round, p: Vec3): Pt {
  const d: Vec3 = [p[0] - r.center[0], p[1] - r.center[1], p[2] - r.center[2]];
  const a = dot(d, r.axis);
  const rv: Vec3 = [d[0] - r.axis[0] * a, d[1] - r.axis[1] * a, d[2] - r.axis[2] * a];
  return [r.radius * Math.atan2(dot(rv, r.turn.e2), dot(rv, r.turn.e1)), a];
}
/** A round face as a surface for the rows, unrolled: along the arc, and along the axis. A face that goes all the way round has only a lowest and a highest line round it. */
function roundSurface(r: Round): RowSurface {
  const { e1, e2, lo, hi, full } = r.turn;
  const at3 = (phi: number, a: number): Vec3 => [r.center[0] + r.axis[0] * a + (Math.cos(phi) * e1[0] + Math.sin(phi) * e2[0]) * r.radius, r.center[1] + r.axis[1] * a + (Math.cos(phi) * e1[1] + Math.sin(phi) * e2[1]) * r.radius, r.center[2] + r.axis[2] * a + (Math.cos(phi) * e1[2] + Math.sin(phi) * e2[2]) * r.radius];
  const mapAt = (phi: number, a: number): Result<FaceSpot> => spotOnRound(r, at3(phi, a));
  const map = (q: Pt): Result<FaceSpot> => mapAt(q[0] / r.radius, q[1]);
  if (full) return { outline: err("a wall that goes all the way round has no edges at its sides"), map, loop: { radius: r.radius, lo: r.range[0], hi: r.range[1], at: mapAt } };
  const [s0, s1] = [r.radius * lo, r.radius * hi];
  return { outline: ok(pathOf([[s0, r.range[0]], [s1, r.range[0]], [s1, r.range[1]], [s0, r.range[1]]], true)), map };
}
/** The side of the unrolled outline nearest to an edge of the round face. */
function roundSideNear(r: Round, sc: Scene, ref: Ref, outline: Path): Path | null {
  const l = sc.parts[ref];
  if (!l || l.kind !== "line") return null;
  const [a, b] = [pointOf((x) => sc.parts[x], l.a), pointOf((x) => sc.parts[x], l.b)];
  if (!a || !b) return null;
  const m = uvOnRound(r, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]);
  let best: Path | null = null;
  let bd = Infinity;
  for (const s of outline.segs) { const d = Math.hypot((s.a[0] + s.b[0]) / 2 - m[0], (s.a[1] + s.b[1]) / 2 - m[1]); if (d < bd) { bd = d; best = { segs: [s], closed: false }; } }
  return best;
}
/**
 * How deep radial holes can go before two of them are closer than `gapMm` (`in_1011`): holes put in along the normals of a curve all lean toward the middle, so deep ones run into each other. The segments of each hole (from its place inward) are
 * kept apart as far as they are found to be by bisection; `Infinity` when they never come that close within `max`, as holes side by side never do.
 */
function meetLimit(spots: readonly FaceSpot[], gapMm: number, max: number): number {
  if (spots.length < 2) return Infinity;
  const dir = spots.map((sp) => { const n = cross3v(sp.u, sp.v); const l = Math.hypot(...n) || 1; return [-n[0] / l, -n[1] / l, -n[2] / l] as Vec3; });
  if (dir.every((d) => Math.hypot(d[0] - dir[0]![0], d[1] - dir[0]![1], d[2] - dir[0]![2]) < 1e-6)) return Infinity; // (side by side: they never meet)
  const seg = (a0: Vec3, a1: Vec3, b0: Vec3, b1: Vec3): number => { // the least distance between two segments
    const [d1, d2, r] = [[a1[0] - a0[0], a1[1] - a0[1], a1[2] - a0[2]] as Vec3, [b1[0] - b0[0], b1[1] - b0[1], b1[2] - b0[2]] as Vec3, [a0[0] - b0[0], a0[1] - b0[1], a0[2] - b0[2]] as Vec3];
    const [a, e, f] = [dot(d1, d1), dot(d2, d2), dot(d2, r)];
    const c = dot(d1, r), b = dot(d1, d2), den = a * e - b * b;
    let sN = den > 1e-12 ? Math.min(1, Math.max(0, (b * f - c * e) / den)) : 0;
    let tN = (b * sN + f) / e;
    if (tN < 0) { tN = 0; sN = Math.min(1, Math.max(0, -c / a)); } else if (tN > 1) { tN = 1; sN = Math.min(1, Math.max(0, (b - c) / a)); }
    const q = [r[0] + d1[0] * sN - d2[0] * tN, r[1] + d1[1] * sN - d2[1] * tN, r[2] + d1[2] * sN - d2[2] * tN];
    return Math.hypot(q[0]!, q[1]!, q[2]!);
  };
  const fine = (D: number): boolean => {
    for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) {
      const [ci, cj] = [spots[i]!.centre, spots[j]!.centre];
      if (seg(ci, [ci[0] + dir[i]![0] * D, ci[1] + dir[i]![1] * D, ci[2] + dir[i]![2] * D], cj, [cj[0] + dir[j]![0] * D, cj[1] + dir[j]![1] * D, cj[2] + dir[j]![2] * D]) < gapMm) return false;
    }
    return true;
  };
  if (fine(max)) return Infinity;
  let [lo, hi] = [0, max];
  for (let k = 0; k < 24; k++) { const mid = (lo + hi) / 2; if (fine(mid)) lo = mid; else hi = mid; }
  return lo;
}
function curvedPlan(session: Session, v: ReceiverValues, r: Round): Result<ReceiverPlan> {
  const sc = scene(session);
  const rules = pathRepeatNumbers({ ...pathRepeatStart(), ...v } as PathRepeatValues);
  if (!rules.ok) return rules;
  const rn = rowNumbers(v);
  if (!rn.ok) return rn;
  const surf = roundSurface(r);
  const edgeRefs = new Set(faceEdges(sc, r.face));
  const edgeSel = r.lines.filter((x) => edgeRefs.has(x));
  const drawn = r.lines.filter((x) => !edgeRefs.has(x));
  const where = whereOf(v, { places: r.points.length, lines: drawn.length, edges: 0, outline: null, linePath: null });
  let spots: FaceSpot[] = [];
  let guide: Vec3[][] = [];
  let spacing: number | null = null;
  let insetUsed: number | undefined;
  let autoNote: string | undefined;
  let one: ReceiverPlan["one"];
  if (where === "picked") for (const q of r.points) { const s = spotOnRound(r, q); if (!s.ok) return s; spots.push(s.value); }
  else if (where === "single") { // one fastener where the round face was clicked (`in_2704`): straight out from the axis under the place, or in the middle of the face while none is given
    const o = roundOne(r, v);
    if (!o.ok) return o;
    spots.push(o.value.spot);
    one = { dims: o.value.dims, from: [], outside: false, ...(o.value.held ? { held: o.value.held } : {}) };
    if (v.snapLine && v.snapLine.length > 1) guide = [v.snapLine];
  } else if (where === "lines") { // lines drawn on a plane: taken onto the surface (each point straight out from the axis) and followed along it
    const l = readLinesPath(sc, drawn, r.face);
    if (!l.ok) return l;
    const b = planeBasis(l.value.plane);
    const total = lengthOf(l.value.path);
    const pts = Array.from({ length: Math.min(200, Math.max(8, Math.ceil(total))) + 1 }, (_, i) => { const q = pointAt(l.value.path, (total * i) / Math.min(200, Math.max(8, Math.ceil(total)))).at; const p3: Vec3 = [b.at[0] + b.u[0] * q[0] + b.v[0] * q[1], b.at[1] + b.u[1] * q[0] + b.v[1] * q[1], b.at[2] + b.u[2] * q[0] + b.v[2] * q[1]]; return uvOnRound(r, p3); });
    const got = rowsAlongLine(pathOf(pts, false), surf.map, { ...rules.value.rules, corners: "ignore" }, rn.value.count, rn.value.gap);
    if (!got.ok) return got;
    ({ places: spots, guide, spacing } = got.value);
  } else if (where === "auto") {
    const got = autoRows(surf, rules.value.rules, rn.value.count, rn.value.gap, headRadius(v), Number(v.size.slice(1)) || 4);
    if (!got.ok) return got;
    ({ places: spots, guide, spacing } = got.value);
    insetUsed = got.value.insetUsed; autoNote = got.value.auto;
  } else if (where === "outline" || where === "edge" || where === "midline") {
    const edge = where !== "outline" && edgeSel.length && surf.outline.ok ? roundSideNear(r, sc, edgeSel[0]!, surf.outline.value) : null;
    const got = rowsFromEdges(surf, where, edge, rules.value.rules, rn.value.count, rn.value.gap);
    if (!got.ok) return got;
    ({ places: spots, guide, spacing } = got.value);
    insetUsed = got.value.insetUsed;
  } else return err("select the round face, and a line, or corners and circles on it");
  const baseAll = spots.map((q) => q.centre);
  for (const [i, t] of Object.entries(where === "single" ? {} : (v.moved ?? {}))) { const k = Number(i); const m = spots[k] ? spotOnRound(r, t) : null; if (m && m.ok) spots[k] = m.value; } // (a hole the pointer moved: back onto the surface, straight out from the axis)
  const keep = spots.map((_, i) => i).filter((i) => where === "single" || !(v.removed ?? []).includes(i));
  if (!keep.length) return err("the rules leave no hole");
  spots = keep.map((i) => spots[i]!);
  const base = keep.map((i) => baseAll[i]!);
  const reachR = v.depth.trim() === "" ? 2 * r.radius : r.through;
  const shaft = (numbersOf(v)?.hole ?? 4.5) + 1.5; // (the hole and a wall of 1.5 mm between two)
  const hw = hardwareOf(v, r.through, reachR, reachR, true, meetLimit(spots, shaft, 2 * r.radius));
  if (!hw.ok) return hw;
  return ok({ own: hw.value.own, ...(one ? { one } : {}), base, index: keep, washer: hw.value.washer, ...(hw.value.depthNote ? { depthNote: hw.value.depthNote } : {}), kind: hw.value.kind, size: v.size as FastenerSize, fit: fitOf(v.fit), depth: hw.value.depth, engagement: hw.value.engagement, spot: spots[0]!, places: spots.map((s) => s.centre), far: false, spacing, guide, reach: v.depth.trim() === "" ? 2 * r.radius : hw.value.depth, stack: v.depth.trim() === "" ? 2 * r.radius : hw.value.depth, drill: hw.value.drill, insert: hw.value.insert, spots, curved: true, ...(insetUsed !== undefined ? { insetUsed } : {}), ...(autoNote ? { auto: autoNote } : {}) });
}
// ---- one fastener placed by a click (`dec_feature_fastener_tool`, `in_2704`) ----
type FlatFace = { spot: FaceSpot; lines: Ref[]; face: Extract<Part, { kind: "plane" }> };
/** One fastener on a flat face: its place on the face (under `v.at`, or the middle of the face), the two lines its distances are measured from, the distances, and whether it stands off the face. */
function flatOne(sc: Scene, fv: FlatFace, v: ReceiverValues): { at: Vec3; p: Pt; to3(q: Pt): Vec3; to2(q: Vec3): Pt; outline: Path | null; lines: EdgeLine[]; dims: OneDim[]; from: number[]; outside: boolean } {
  const b = planeBasis(fv.face);
  const to2 = (q: Vec3): Pt => { const d: Vec3 = [q[0] - b.at[0], q[1] - b.at[1], q[2] - b.at[2]]; return [dot(d, b.u), dot(d, b.v)]; };
  const to3 = (q: Pt): Vec3 => [b.at[0] + b.u[0] * q[0] + b.v[0] * q[1], b.at[1] + b.u[1] * q[0] + b.v[1] * q[1], b.at[2] + b.u[2] * q[0] + b.v[2] * q[1]];
  const edges = faceEdges(sc, fv.face);
  const read = readFaceOutline(sc, fv.face, edges);
  const outline = read.ok ? read.value : null;
  const own = new Set(edges);
  const preferred = outline ? fv.lines.filter((x) => own.has(x)).map((x) => { const side = flatSideOf(sc, fv.face, x, outline)?.segs[0]; return side ? outline.segs.indexOf(side) : -1; }).filter((i) => i >= 0) : []; // (an edge of the face selected with it is measured from)
  const p = v.at ? to2(v.at) : to2(fv.spot.centre);
  const lines = edgeLines(outline, to2(fv.spot.centre), p, v.from, preferred);
  const at = to3(p);
  return { at, p, to3, to2, outline, lines, dims: holeOnFace(lines, p, to3), from: lines.map((l) => l.index), outside: !insideMesh(fv.face.mesh ?? [], at) };
}
/** A place on a round face: `phi` radians round the axis from the middle of the face, `a` along the axis. */
const roundAt = (r: Round, phi: number, a: number): Vec3 => { const { e1, e2 } = r.turn; const [c, s] = [Math.cos(phi) * r.radius, Math.sin(phi) * r.radius]; return [r.center[0] + r.axis[0] * a + e1[0] * c + e2[0] * s, r.center[1] + r.axis[1] * a + e1[1] * c + e2[1] * s, r.center[2] + r.axis[2] * a + e1[2] * c + e2[2] * s]; };
/** One fastener on a round face: straight out from the axis under `v.at` (or half way along the face, in the middle of it), with how far it is from the end of the face and how far round the axis. */
function roundOne(r: Round, v: ReceiverValues): Result<{ spot: FaceSpot; dims: OneDim[]; held?: string }> {
  const h = heldOnRound(r, v.at ?? roundAt(r, 0, (r.range[0] + r.range[1]) / 2));
  const spot = spotOnRound(r, h.at);
  if (!spot.ok) return spot;
  const [phi, a] = [h.phi, h.a];
  const steps = Math.max(2, Math.ceil(Math.abs(phi) / (Math.PI / 24)));
  return ok({ spot: spot.value, dims: [
    { label: "From the end", tag: "from the end", hint: "along the axis, from the end of the round face the line runs to", value: a - r.range[0], unit: "mm", line: [roundAt(r, phi, r.range[0]), spot.value.centre] },
    { label: "Angle round the axis", tag: "angle", hint: r.turn.full ? "round the axis, from where the curved line in the view starts" : "round the axis, from the middle of the round face", value: (phi * 180) / Math.PI, unit: "deg", line: Array.from({ length: steps + 1 }, (_, i) => roundAt(r, (phi * i) / steps, a)) },
  ], ...(h.held ? { held: h.held } : {}) });
}
/**
 * A place taken onto a round face and held on it: one past an end of the face stands at that end, and one past a side of a face that does not go all the way round stands at that side. The fastener is never refused for where the pointer or a typed
 * number would put it (the plan would fail, and with it the drag and the boxes the number is typed in); `held` says in words that it was held, and where.
 */
function heldOnRound(r: Round, q: Vec3): { at: Vec3; phi: number; a: number; held?: string } {
  const [arc, along] = uvOnRound(r, q);
  const a = Math.min(r.range[1], Math.max(r.range[0], along));
  const turn = arc / r.radius;
  const phi = r.turn.full ? turn : Math.min(r.turn.hi, Math.max(r.turn.lo, turn));
  const [end, side] = [Math.abs(a - along) > 1e-6, Math.abs(phi - turn) > 1e-6];
  return { at: roundAt(r, phi, a), phi, a, ...(end || side ? { held: end && side ? "at the end and the side of the round face" : end ? "at the end of the round face" : "at the side of the round face" } : {}) };
}
/** The surface the fastener tool has: the flat or round face selected, or null. */
export function receiverSurface(session: Session): Ref | null {
  const round = selectedRound(session);
  if (round) return round.ok ? round.value.face.ref : null;
  const f = selectedFace(session);
  return f.ok ? f.value.face.ref : null;
}
/** Where the one fastener stands when its distance `i` is typed as `value` (mm, or degrees round a round face), the other distance kept; null when it cannot be worked out. */
export function oneMoveTo(session: Session, v: ReceiverValues, i: number, value: number): Vec3 | null {
  if (!Number.isFinite(value)) return null;
  const round = selectedRound(session);
  if (round) {
    if (!round.ok) return null;
    const r = round.value;
    const now = heldOnRound(r, v.at ?? roundAt(r, 0, (r.range[0] + r.range[1]) / 2)); // (from where it stands, which is on the face)
    // a number past the end or the side of the face: it stands at that end or side (the side the number is past, not the nearer one round the back), and the box then reads what it has
    const hold = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));
    const turn = (value * Math.PI) / 180;
    return i === 0 ? roundAt(r, now.phi, hold(r.range[0] + value, r.range[0], r.range[1])) : roundAt(r, r.turn.full ? turn : hold(turn, r.turn.lo, r.turn.hi), now.a);
  }
  const f = selectedFace(session);
  if (!f.ok) return null;
  const o = flatOne(scene(session), f.value, v);
  const q = moveToDistance(o.lines, o.p, i, value);
  return q ? o.to3(q) : null;
}
/**
 * Where the one fastener goes when the pointer holds it over `hit` (a point of the surface): drawn onto the middle of the face or the centre of a round edge of it, or into line with one of those or with the middle of a straight edge, when it is
 * within `tolMm` of it (`in_2704`: dragging with the app's snaps); else where the pointer is. `line`: the dashed line of the snap it took, `what`: the snap in words.
 */
export function oneSnapAt(session: Session, v: ReceiverValues, hit: Vec3, tolMm: number): { at: Vec3; line?: Vec3[]; what?: string } {
  const round = selectedRound(session);
  if (round) {
    if (!round.ok) return { at: hit };
    const r = round.value;
    const [arc, a] = uvOnRound(r, hit);
    const mid = (r.range[0] + r.range[1]) / 2;
    const [onMid, onMiddle] = [Math.abs(a - mid) <= tolMm, !r.turn.full && Math.abs(arc) <= tolMm];
    if (!onMid && !onMiddle) return { at: hit };
    return { at: roundAt(r, onMiddle ? 0 : arc / r.radius, onMid ? mid : a), what: onMid && onMiddle ? "on the middle of the round face" : onMid ? "half way along the round face" : "in line with the middle of the round face" };
  }
  const f = selectedFace(session);
  if (!f.ok) return { at: hit };
  const sc = scene(session);
  const o = flatOne(sc, f.value, v);
  const points: SnapPoint[] = [{ at: o.to2(f.value.spot.centre), what: "the middle of the face" }];
  for (const e of faceEdges(sc, f.value.face)) { // the centre of each round edge of the face: a boss, a hole, the rim of a disc
    const c = roundOf((x) => sc.parts[x], e)?.center;
    if (!c) continue;
    const q = o.to2(c);
    if (!points.some((k) => Math.hypot(k.at[0] - q[0], k.at[1] - q[1]) < 1e-6)) points.push({ at: q, what: "the centre of a round edge" });
  }
  const lines: SnapLine[] = points.flatMap((k) => [{ at: k.at, dir: [1, 0] as Pt, what: k.what }, { at: k.at, dir: [0, 1] as Pt, what: k.what }]);
  for (const s of o.outline?.segs ?? []) { // the middle of each straight edge: the line square to the edge through it
    const [dx, dy] = [s.b[0] - s.a[0], s.b[1] - s.a[1]];
    const l = Math.hypot(dx, dy);
    if (Math.abs(s.bulge) < 1e-9 && l > 1e-6) lines.push({ at: [(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2], dir: [-dy / l, dx / l], what: "the middle of an edge" });
  }
  const snap = holeSnap(o.to2(hit), points, lines, tolMm);
  if (!snap) return { at: hit };
  return { at: o.to3(snap.at), what: snap.what, ...(snap.from ? { line: [o.to3(snap.from), o.to3(snap.at)] } : {}) };
}
/**
 * Points for the holes (`in_980`): a corner is made on the face at each place the rules (and the pointer) give, and they are selected with the face. Points are parts like any others, so every tool that moves a point moves them (drag, the
 * arrows, typed numbers), and the fastener tool follows the points selected as places picked. On a round face each point stands on a plane touching the surface at it. 
 */
export function makeHolePoints(session: Session, v: ReceiverValues): Result<Session> {
  const plan = receiverPlan(session, v);
  if (!plan.ok) return plan;
  const sc = scene(session);
  const id = nextId(sc, "e");
  const refs = plan.value.places.map((_, i) => `d/${id}.p${i}` as Ref);
  let face: Ref;
  let c: Command;
  if (plan.value.curved) { // a round face has no plane to put a point on: each point stands on a plane that touches the surface at it, and the tool takes it back onto the surface straight out from the axis
    const round = selectedRound(session);
    if (!round || !round.ok) return err("select the round face");
    face = round.value.face.ref;
    c = { type: "batch", commands: plan.value.spots.flatMap((sp, i): Command[] => { const pl = `d/${id}.pl${i}` as Ref; return [{ type: "addPart", part: { ref: pl, kind: "plane", origin: "drawn", plane: null, movable: false, at: sp.centre, u: sp.u, v: sp.v } }, { type: "addPart", part: { origin: "drawn", plane: pl, movable: true, ref: refs[i]!, kind: "corner", at: sp.centre } }]; }) };
  } else {
    const f = selectedFace(session);
    if (!f.ok) return f;
    face = f.value.face.ref;
    const on = planeForDrawing(sc, face); // (the points are drawn on a plane made on the face, in the same step of the History)
    c = { type: "batch", commands: [...(on.command ? [on.command] : []), ...plan.value.places.map((at, i): Command => ({ type: "addPart", part: { origin: "drawn", plane: on.plane, movable: true, ref: refs[i]!, kind: "corner", at } }))] };
  }
  const next = run(session, c);
  if (next.message) return err(next.message);
  return ok({ ...next, click: { ...next.click, selection: [face, ...refs], spot: "" } });
}
const hosted = (near: HostRecord | null, steps: PartSteps, far: HostRecord | null | undefined = null): PartSteps => (!near ? steps : steps.map((make) => (s) => { const c = make(s); return c.type === "addStep" ? { ...c, step: { ...c.step, params: { ...c.step.params, host: JSON.stringify(near), ...(far ? { hfar: JSON.stringify(far) } : {}) } } } : c; }));
/** The face the other side of a hole comes out of: the flat face of a body that the axis reaches `reach` from the face of the hole, facing the other way. */
function farHost(sc: Scene, at: FaceSpot, reach: number): HostRecord | null {
  const n = crossV(at.u, at.v), l = Math.hypot(...n) || 1;
  const out: Vec3 = [n[0] / l, n[1] / l, n[2] / l];
  const end: Vec3 = [at.centre[0] - out[0] * reach, at.centre[1] - out[1] * reach, at.centre[2] - out[2] * reach];
  for (const f of Object.values(sc.parts)) {
    if (!isFlatFace(f) || dot(normalOfPlane(f), out) > -1 + 1e-6 || Math.abs(dot(out, [f.at[0] - end[0], f.at[1] - end[1], f.at[2] - end[2]])) > 1e-3) continue;
    const m = f.mesh!;
    if (![0, 1, 2].every((k) => { let lo = Infinity, hi = -Infinity; for (let i = k; i < m.length; i += 3) { lo = Math.min(lo, m[i]!); hi = Math.max(hi, m[i]!); } return end[k]! >= lo - 1e-3 && end[k]! <= hi + 1e-3; })) continue;
    const h = hostOfFace(sc, f.ref) ?? namedHost(sc, f.ref, end, [-out[0], -out[1], -out[2]]);
    if (h) return h;
  }
  return null;
}
/** Each step that cuts a hole keeps what the Cut was made from (`interaction/fastenercut.ts`). */
const recorded = (r: CutRecord, steps: PartSteps): PartSteps => steps.map((make) => (s) => { const c = make(s); return c.type === "addStep" && c.step.params.hole !== undefined ? { ...c, step: { ...c.step, params: { ...c.step.params, fset: JSON.stringify(r) } } } : c; });
/** The steps of one Cut carry one mark, so that they are one row of the History (`in_3176`, question 9: "just put a fastener operation in history maybe?"). `key` is one no other Cut has. */
const oneCut = (key: string, steps: PartSteps): PartSteps => steps.map((make) => (s) => { const c = make(s); return c.type === "addStep" ? { ...c, step: { ...c.step, params: { ...c.step.params, fcut: key } } } : c; });
/** `replaces`: a Cut made before that this one takes the place of: the command that takes it out, and its steps. */
export function cutReceiver(session: Session, v: ReceiverValues, replaces?: { before: Command; mates: readonly string[] }): Result<Session> {
  const plan = receiverPlan(session, v, replaces?.mates);
  if (!plan.ok) return plan;
  const p = plan.value;
  let base = scene(session);
  if (replaces) { const without = apply(base, replaces.before); if (!without.ok) return without; base = without.value; }
  const label = receiverLabel(p.kind, p.size, p.own), cutAlready = (at: { centre: readonly number[] }): boolean => base.steps.some((st) => st.type === "revolve" && st.params.label === label && [0, 1, 2].every((k) => Math.abs(Number(st.params[["ax", "ay", "az"][k]!]) - at.centre[k]!) < 1e-6));
  if (p.spots.length && p.spots.every(cutAlready)) return err(`${label} is cut at ${p.spots.length === 1 ? "this place" : "these places"} already: move the hole, change the size, or take the first one out of the History list`);
  // the face the holes are cut into, kept by every step of the Cut so that what it draws stays on it (`dec_fastener_holes_follow_face`); and, for what is on the other side, the face there
  const round = p.curved ? selectedRound(session) : null;
  const faceRef = round?.ok ? round.value.face.ref : p.spot.plane;
  const behind = p.curved ? null : hostOfFace(scene(session), faceRef); // (the step behind a flat face; else the face's name)
  const outOf = (at: FaceSpot): Vec3 => unit3(cross3v(at.u, at.v));
  const nears = p.spots.map((at) => behind ?? namedHost(scene(session), faceRef, at.centre, outOf(at)));
  const spots = p.spots;
  const through = v.depth.trim() === "" && p.depth >= p.stack - 1e-6; // (right through: the far end of the hole stays past the far face)
  const stop = (i: number): HoleStop | null => p.stops?.[i] ?? null; // (a hole over a thread, `in_3488`: it goes right through the picked body and no further)
  const fars = spots.map((at, i) => {
    if (stop(i)) return farHost(scene(session), at, stop(i)!.depth); // (so that it stays through that body when its thickness changes)
    if (!(through || p.far)) return null;
    if (!p.curved) return farHost(scene(session), at, p.stack);
    const h = nears[i], out = outOf(at); // (straight through a round wall: it comes out of the same face, the other side of the axis)
    if (h?.kind !== "face" || !h.f?.r || h.f.r < 0 || !through) return null;
    const far = add3(h.f.o, scale3(out, -h.f.r));
    return namedHost(scene(session), faceRef, far, [-out[0], -out[1], -out[2]]);
  });
  const steps: PartSteps = spots.flatMap((at, i) => [...hosted(nears[i] ?? null, receiverSteps(p.kind, p.size, p.fit, stop(i)?.depth ?? p.depth, at, p.engagement, p.drill, p.washer, p.own), through || stop(i) ? fars[i] : null), ...(p.far ? hosted(fars[i] ?? null, farNutSteps(p.size, at, p.stack)) : [])]);
  if (p.insert) { // (the hardware goes in after every hole is cut: a cut is made on the last body, which a screw must not be)
    const ins = p.insert;
    spots.forEach((at, i) => {
      const c = at.centre;
      if (ins.washer) steps.push(...hosted(nears[i] ?? null, washerInPlace(p.size, at, washerTop(p.kind, p.size, p.own.boreDepth))));
      const screw = stop(i)?.screw ?? ins.screw;
      if (screw) steps.push(...hosted(nears[i] ?? null, screwInPlace(screw.family, p.size, screw.length, at, screw.seat)));
      if (ins.nut === "near") steps.push(...hosted(nears[i] ?? null, nutInPlace(p.size, c, at.u, at.v)));
      if (ins.nut === "far") steps.push(...hosted(fars[i] ?? null, farNutInPlace(p.size, at, p.stack)));
    });
  }
  const key = nextId(base, "s");
  const { snapLine: _line, ...answers } = v;
  const record: CutRecord = { v: answers, sel: [...selection(session)], face: (scene(session).parts[faceRef] as { stable?: string } | undefined)?.stable ?? "", ...pieceKept(scene(session).parts[faceRef]), at: spots[0]!.centre, out: outOfSpot(spots[0]!.u, spots[0]!.v) };
  const c = oneCommand(base, recorded(record, oneCut(key, steps)));
  if (!c.ok) return c;
  const made = apply(base, c.value);
  if (!made.ok) return made;
  const room = clearanceCommand(made.value, key, replaces?.mates);
  const commands = [...(replaces ? [replaces.before] : []), c.value, ...(room ? [room] : [])];
  const s = run(session, commands.length === 1 ? commands[0]! : { type: "batch", commands }, { tool: true });
  return s.message ? err(s.message) : ok(s);
}

/** A test of whether a hole of these numbers at a place of the face stays inside the face's body; null while there is no surface to test against. */
function holeFits(session: Session, v: ReceiverValues, face: Extract<Part, { kind: "plane" }>, hw: { kind: ReceiverKind; depth: number; engagement?: number; drill?: number; washer?: boolean; own?: HoleOwn }, replacing: readonly string[]): ((at: Vec3) => boolean) | null {
  const k = session.outcome.kernel, sc = scene(session);
  if (!k?.mesh || !k.faces || !isFastenerSize(v.size)) return null;
  const of = face.of ? sc.parts[face.of] : undefined;
  const body = (k.bodies?.length ?? 1) > 1 ? k.bodies!.findIndex((b) => of?.kind === "body" && b.id === of.id) : null;
  if (body === -1) return null;
  const tris = bodyTriangles(k.mesh, k.faces, body);
  const profile = receiverProfile(hw.kind, v.size as FastenerSize, fitOf(v.fit), hw.depth, hw.engagement, hw.drill, hw.washer, hw.own);
  const widest = Math.max(...profile.map((p) => p[0])), shaft = Math.max(...profile.filter((p) => Math.abs(p[1] + hw.depth) < 1e-6).map((p) => p[0]), 0);
  const headDepth = Math.max(0.5, ...profile.filter((p) => p[0] > shaft + 0.01).map((p) => -p[1]));
  const rings = [{ r: Math.max(widest, headRadius(v)) + HOLE_WALL, to: 0.5 }, { r: widest + HOLE_WALL, to: headDepth }, { r: shaft + HOLE_WALL, to: hw.depth }];
  const filled = sc.steps.filter((st) => st.type === "revolve" && replacing.includes(st.id)).map((st) => ({ at: [Number(st.params.ax), Number(st.params.ay), Number(st.params.az)] as Vec3, r: widest + headRadius(v) }));
  const into = scale3(normalOfPlane(face), -1);
  return (at) => roomFor(tris, at, into, rings, filled);
}

// Scale about a chosen point, to a typed size (`dec_scale_axes`, `in_2705` point 8). Two things, kept in one place:
// (1) the point that stays still while a body is scaled: the middle of the body unless the person put it elsewhere. It is the operation's `pivot`, which the scale step already stores (`px`, `py`, `pz`), so a file made
//     before this reads as it did; the mark of it is the orb every mover has (`in_440`), put on a corner, the middle of an edge or the middle of a face by the app's own picking.
// (2) the size the body is to have, typed in place of the factor: the body's lengths as the scale began (`Op.size0`) are what a typed length is divided by, so the factor follows the length and the length the factor.
// Pure: a scene and an operation in, facts out.
import type { Vec3 } from "../math/vec.ts";
import type { Ref } from "../shared/ref.ts";
import type { Scene } from "../operation/scene.ts";
import type { Op } from "./operations.ts";
import { typedLength } from "../shared/units.ts";
import { bodyCentre } from "./objects.ts";

/** The words of the choice and of what is said while a point is picked, in one place. */
export const SCALE_POINT_WORDS = {
  group: "Scale about",
  middle: "Middle",
  middleTitle: "The middle of the body stays where it is, and the body grows or shrinks all round it",
  point: "Picked point",
  pointTitle: "A point you pick stays where it is: press, then click a corner, an edge (its middle) or a face (its middle) of the body. The orb marks the point, and can be dragged",
  picking: "click a corner, an edge or a face: that point stays where it is while the body is scaled (click the orb again when it is placed)",
  toMiddle: "the body is scaled about its middle again",
  /** the bar while the point is being picked (the orb selected): its name and the words beside the buttons. A scale has no mover and its orb is never turned, so the mover's "Orient the mover" is not said here */
  pickingLabel: "Scale about a picked point",
  pickingText: "Click the point that stays still",
  /** the name of a size box (the chip adds the unit and "type a number"): the length the body is to have along that axis; the factor follows it */
  sizeTitle: (axis: string): string => `Size along ${axis}`,
} as const;

/** The first field number of the sizes in a scale's number boxes: 3, 4, 5 are the sizes along X, Y, Z beside the factors 0, 1, 2 of a scale along axes; 6 is the one size of a scale all together. */
export const SCALE_SIZE_FIELD = 3;
export const SCALE_ONE_SIZE_FIELD = 6;

/** A scale of a whole body or of several (not of a drawn figure, which has its own middle and no orb). */
export const scalesBody = (op: Op | null | undefined): op is Op => !!op && op.kind === "scale" && op.target === "body";

/** The lengths along X, Y and Z of the box that holds these bodies, as the kernel has them; null with no body to measure. */
export function bodySizes(scene: Scene, parts: readonly Ref[]): Vec3 | null {
  const boxes = parts.map((r) => scene.parts[r]).flatMap((p) => (p?.kind === "body" && p.bbox ? [p.bbox] : []));
  // (with no box from the kernel: the box of the body's corners, as the handles' own box falls back to)
  const pts = boxes.length ? [] : Object.values(scene.parts).flatMap((p) => (p.kind === "corner" && p.origin === "body" ? [p.at] : []));
  const [los, his] = boxes.length ? [boxes.map((b) => b.min), boxes.map((b) => b.max)] : [pts, pts];
  if (!los.length) return null;
  const size = ([0, 1, 2] as const).map((i) => Math.max(...his.map((q) => q[i]!)) - Math.min(...los.map((q) => q[i]!))) as unknown as Vec3;
  return size.some((v) => v > 0) ? size : null;
}

/** The middle a scale of these bodies is about when no point was picked: one body, the middle of its box; several, the middle of their middles (`in_2582`). */
export function scaleMiddle(scene: Scene, parts: readonly Ref[]): Vec3 | null {
  const mids = parts.map((r) => bodyCentre(scene, r)).filter((m): m is Vec3 => !!m);
  if (!mids.length) return null;
  return ([0, 1, 2] as const).map((a) => mids.reduce((t, m) => t + m[a]!, 0) / mids.length) as unknown as Vec3;
}

/** Is the point that stays still the middle (none picked, or the one picked is the middle)? */
export function scaleAboutMiddle(scene: Scene, op: Op): boolean {
  if (!op.pivot) return true;
  const mid = scaleMiddle(scene, op.parts);
  return !!mid && Math.hypot(op.pivot[0] - mid[0], op.pivot[1] - mid[1], op.pivot[2] - mid[2]) < 1e-6;
}

/** The operation scaled about its middle again: one body has no point of its own (the step takes the middle of its box), several keep the middle of their middles. */
export function aboutMiddle(scene: Scene, op: Op): Op {
  return { ...op, auto: false, pivot: op.parts.length > 1 ? scaleMiddle(scene, op.parts) : null };
}

/** The axis whose length the one size box of a scale all together shows: the longest side of the body as the scale began (the first of equals), or null when its lengths are not known. */
export function sizeAxis(op: Op): 0 | 1 | 2 | null {
  const s = op.size0;
  if (!scalesBody(op) || !s) return null;
  const k = s[0] >= s[1] && s[0] >= s[2] ? 0 : s[1] >= s[2] ? 1 : 2;
  return s[k] > 0 ? k : null;
}

/** The factor that gives the body the length `mm` along axis `k`, or null when that is no length or the body has none along it. */
export function factorForSize(op: Op, k: 0 | 1 | 2, mm: number | null): number | null {
  const s = op.size0;
  return s && s[k] > 0 && mm !== null && mm > 0 ? mm / s[k] : null;
}

/** The length the body has along axis `k` at this factor, or null when its lengths are not known. */
export const sizeAtFactor = (op: Op, k: 0 | 1 | 2, factor: number | null): number | null => (op.size0 && factor !== null && factor > 0 ? op.size0[k] * factor : null);

/** A scale all together that has just made its step and stays open (the arrow let go, `handles.ts`): the body is as big as that step left it, so its lengths are measured again and the size box starts clean.
 * Without this the box went on reading the length the body had before the pull, and a length typed next was divided by that old length: a 40 mm box pulled to 80, then "80" typed, came out 160 (`in_2705` point 8, after review).
 * A stretch along axes and a scale opened again are not touched: their factors are totals from the lengths as begun, and each pull takes the earlier step out and makes it again. */
export function sizesAfterStep(scene: Scene, op: Op): Op {
  if (!scalesBody(op) || op.axes || !op.size0) return op;
  const { size0: _s, sizeTyped: _t, sizeField: _f, ...rest } = op;
  const now = bodySizes(scene, op.parts);
  return now ? { ...rest, size0: now } : rest;
}

/** Is the text in the size box still what the factor was made from? (A factor typed or pulled since has taken over, and the box shows the size that factor gives.) */
export function sizeTypedNow(op: Op): boolean {
  const k = sizeAxis(op);
  if (k === null || (op.sizeTyped ?? "") === "" || op.typed !== "" || op.axes) return false;
  const f = factorForSize(op, k, typedLength(op.sizeTyped!));
  return f === null ? op.value === null || !!op.sizeField : op.value !== null && Math.abs(op.value - f) < 1e-9;
}

/** A length typed for the body in the one size box: kept as text, and the factor becomes what gives that length (a text that is no length yet leaves the factor as it is). */
export function withSizeTyped(op: Op, text: string): Op {
  const k = sizeAxis(op);
  if (k === null) return op;
  const f = factorForSize(op, k, typedLength(text));
  const { axes: _a, ...rest } = op;
  return { ...rest, auto: false, sizeField: true, sizeTyped: text, typed: "", ...(f !== null ? { value: Math.round(f * 1e9) / 1e9 } : {}) };
}

/** A length typed for one axis of a scale along axes: that axis's factor becomes what gives the length. Null when it is no length. */
export function withAxisSize(op: Op, k: 0 | 1 | 2, text: string): Op | null {
  const f = factorForSize(op, k, typedLength(text));
  if (f === null || !op.axes) return null;
  const axes: [number, number, number] = [...op.axes] as [number, number, number];
  axes[k] = Math.round(f * 1e9) / 1e9;
  return { ...op, axes, axis: k, value: axes[k], typed: "" };
}

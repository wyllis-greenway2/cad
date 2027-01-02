// A photo traced and cleaned up for Scan part (`dec_scan_part`). Pure, and slow on a busy part, so the page runs it in a thread of its own
// (`scan2d/worker.ts`).
import * as T from "./phototrace.mjs";
import type { ScanPiece, Traced } from "./phototrace.mjs";
import { flatten, type Sheet } from "./sheet.ts";

type V = [number, number];
/** The width the trace is worked in; the sketch is scaled to the width typed. */
const TRACE_MM = 100;

export interface ScanResult { pieces: ScanPiece[]; /** each piece as points on the photo, to draw over it */ lines: V[][]; level: number; /** a slanted view was found and taken out */ tilted: boolean; /** the part is hardly told from what it lies on */ faint: boolean; /** the longest length in mm, measured against a sheet under the part; absent without one */ length?: number; /** a depth reading changed the outline (`dec_scan_depth_shadow`) */ deeper?: boolean; /** it was asked to, and changed nothing */ unchanged?: boolean; /** that sheet's corners on the photo */ sheet?: V[]; /** a sheet was asked for and none was found */ noSheet?: boolean }

export type PartTrace = Traced & { /** laid flat by a sheet: its pixels to the millimetre, its corners on the photo, and a point of the drawing on the flat picture */ onSheet?: { scale: number; corners: V[]; inFlat(p: V): V } };

/** With a `sheet` named, the photo is first laid flat by it (the camera's slant goes with that); "nosheet" when it is not in the picture. */
export function tracePhoto(photo: { data: Uint8ClampedArray; w: number; h: number; /** how near each pixel is, by the depth model; not used with a sheet */ depth?: Float32Array }, tilt = true, sheet: Sheet | null = null): PartTrace | "nosheet" | null {
  if (!sheet) return T.run({ data: photo.data, w: photo.w, h: photo.h, widthMm: TRACE_MM, tilt, depth: photo.depth ?? null });
  const flat = flatten(photo, sheet);
  if (!flat) return "nosheet";
  const traced = T.run({ data: flat.data, w: flat.w, h: flat.h, widthMm: TRACE_MM, tilt: false });
  if (!traced) return null;
  // (the drawing's points back onto the flat picture, then onto the photo)
  return { ...traced, toPhoto: (p) => flat.toPhoto(traced.toPhoto(p)), onSheet: { scale: flat.scale, corners: flat.corners, inFlat: traced.toPhoto } };
}

/** The furthest any two of the points are apart. */
function longest(points: V[]): number {
  let far = 0;
  const from = points[0]!;
  // the points furthest out in many directions hold the two furthest apart, near enough
  const ends: V[] = [];
  for (let k = 0; k < 90; k++) {
    const c = Math.cos(k * Math.PI / 90), s = Math.sin(k * Math.PI / 90);
    let low = from, high = from;
    for (const p of points) { const v = p[0] * c + p[1] * s; if (v < low[0] * c + low[1] * s) low = p; if (v > high[0] * c + high[1] * s) high = p; }
    ends.push(low, high);
  }
  for (const a of ends) for (const b of ends) far = Math.max(far, Math.hypot(a[0] - b[0], a[1] - b[1]));
  return far;
}

export function cleanUp(traced: PartTrace, level: number): ScanResult {
  const reach = T.reach(level, traced.tol);
  const ops = level ? T.snap(traced.shapes, traced.tol, { shape: reach, size: reach, position: reach }) : [];
  const pieces = T.build(traced.shapes, ops, traced.tol);
  const points = pieces.map((p) => T.sample(p));
  const result: ScanResult = { pieces, lines: points.map((l) => l.map(traced.toPhoto)), level, tilted: traced.tilted, faint: traced.faint, ...(traced.deeper ? { deeper: true } : {}) };
  if (traced.onSheet) {
    result.length = longest(points.flat().map(traced.onSheet.inFlat)) / traced.onSheet.scale;
    result.sheet = traced.onSheet.corners;
  }
  return result;
}

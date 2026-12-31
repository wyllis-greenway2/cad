// A photo traced and cleaned up for Scan part (`dec_scan_part`). Pure, and slow on a busy part, so the page runs it in a thread of its own
// (`scan2d/worker.ts`).
import * as T from "./phototrace.mjs";
import type { ScanPiece, Traced } from "./phototrace.mjs";

type V = [number, number];
/** The width the trace is worked in; the sketch is scaled to the width typed. */
const TRACE_MM = 100;

export interface ScanResult { pieces: ScanPiece[]; /** each piece as points on the photo, to draw over it */ lines: V[][]; level: number; /** a slanted view was found and taken out */ tilted: boolean; /** the part is hardly told from what it lies on */ faint: boolean }

export function tracePhoto(photo: { data: Uint8ClampedArray; w: number; h: number }, tilt = true): Traced | null {
  return T.run({ data: photo.data, w: photo.w, h: photo.h, widthMm: TRACE_MM, tilt });
}

export function cleanUp(traced: Traced, level: number): ScanResult {
  const reach = T.reach(level, traced.tol);
  const ops = level ? T.snap(traced.shapes, traced.tol, { shape: reach, size: reach, position: reach }) : [];
  const pieces = T.build(traced.shapes, ops, traced.tol);
  return { pieces, lines: pieces.map((p) => T.sample(p).map(traced.toPhoto)), level, tilted: traced.tilted, faint: traced.faint };
}

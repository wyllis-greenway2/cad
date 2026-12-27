// A photo traced and cleaned up for Scan part (`dec_scan_part`). Pure, and slow on a busy part, so the page runs it in a thread of its own
// (`scan2d/worker.ts`).
import * as T from "./phototrace.mjs";
import type { ScanPiece, Traced } from "./phototrace.mjs";

type V = [number, number];
/** The width the trace is worked in; the sketch is scaled to the width typed. */
const TRACE_MM = 100;

export interface ScanResult { pieces: ScanPiece[]; /** each piece as points on the photo, to draw over it */ lines: V[][]; level: number }

export function tracePhoto(photo: { data: Uint8ClampedArray; w: number; h: number }): Traced | null {
  return T.run({ planes: T.blur(photo.data, photo.w, photo.h), w: photo.w, h: photo.h, widthMm: TRACE_MM });
}

export function cleanUp(traced: Traced, level: number): ScanResult {
  const reach = T.reach(level, traced.tol);
  const ops = level ? T.snap(traced.shapes, traced.tol, { shape: reach, size: reach, position: reach }) : [];
  const pieces = T.build(traced.shapes, ops, traced.tol);
  // the way back from the drawing to the photo: a turn, a flip and a scale, found from three points
  const o = traced.toSketch([0, 0]), x = traced.toSketch([1, 0]), y = traced.toSketch([0, 1]);
  const a = x[0] - o[0], b = y[0] - o[0], c = x[1] - o[1], d = y[1] - o[1], det = a * d - b * c;
  const onPhoto = ([px, py]: V): V => [(d * (px - o[0]) - b * (py - o[1])) / det, (a * (py - o[1]) - c * (px - o[0])) / det];
  return { pieces, lines: pieces.map((p) => T.sample(p).map(onPhoto)), level };
}

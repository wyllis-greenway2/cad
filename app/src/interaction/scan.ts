// Scan part (`dec_scan_part`): a photo of a flat part becomes an ordinary sketch. The photo is traced once; the Cleanup dial lays changes
// over the trace, and what they made true is written as the sketch's own constraints. Nothing here touches the page.
import { photoTrace } from "./enginefiles.ts";
import type { ScanPiece, Traced } from "./enginefiles.ts";
import { sketchCommand, importPlane } from "./importfile.ts";
import { run, scene as sceneOf, selection, type Session } from "./session.ts";
import type { Command } from "../operation/commands.ts";
import type { Relation } from "../operation/scene.ts";
import { formatId, type Ref } from "../shared/ref.ts";

type V = [number, number];
/** The width the trace is worked in; the sketch is scaled to the width typed. */
const TRACE_MM = 100;
/** The dial's steps: 0 is as measured. */
export const CLEANUPS = ["As measured", "Tidy", "Designed", "Idealized"] as const;

export interface ScanResult { pieces: ScanPiece[]; /** each piece as points on the photo, to draw over it */ lines: V[][]; level: number }

export function tracePhoto(photo: { data: Uint8ClampedArray; w: number; h: number }): Traced | null {
  return photoTrace.run({ planes: photoTrace.blur(photo.data, photo.w, photo.h), w: photo.w, h: photo.h, widthMm: TRACE_MM });
}

export function cleanUp(traced: Traced, level: number): ScanResult {
  const reach = photoTrace.reach(level, traced.tol);
  const ops = level ? photoTrace.snap(traced.shapes, traced.tol, { shape: reach, size: reach, position: reach }) : [];
  const pieces = photoTrace.build(traced.shapes, ops, traced.tol);
  // the way back from the drawing to the photo: a turn, a flip and a scale, found from three points
  const o = traced.toSketch([0, 0]), x = traced.toSketch([1, 0]), y = traced.toSketch([0, 1]);
  const a = x[0] - o[0], b = y[0] - o[0], c = x[1] - o[1], d = y[1] - o[1], det = a * d - b * c;
  const onPhoto = ([px, py]: V): V => [(d * (px - o[0]) - b * (py - o[1])) / det, (a * (py - o[1]) - c * (px - o[0])) / det];
  return { pieces, lines: pieces.map((p) => photoTrace.sample(p).map(onPhoto)), level };
}

const near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-6;
const dist = (a: V, b: V): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
const ends = (p: ScanPiece): V[] => (p.k === "circle" ? [] : [p.p, p.q]);

/** The constraints the cleaned drawing already satisfies: level, upright, smooth joins, equal radii, holes in line. */
function constraintsOf(pieces: ScanPiece[], refs: Ref[], centres: (Ref | undefined)[], first: number): Relation[] {
  const out: Relation[] = [];
  const add = (kind: string, ...parts: Ref[]): void => { out.push({ id: formatId("r", first + out.length), kind, parts } as Relation); };
  pieces.forEach((e, i) => {
    if (e.k !== "seg") return;
    if (near(e.p[1], e.q[1])) add("horizontal", refs[i]!);
    if (near(e.p[0], e.q[0])) add("vertical", refs[i]!);
    pieces.forEach((f, j) => {
      if (f.k !== "arc" || !ends(f).some((v) => dist(v, e.p) < 1e-6 || dist(v, e.q) < 1e-6)) return;
      const way: V = [e.q[0] - e.p[0], e.q[1] - e.p[1]];
      const away = Math.abs((f.c[0] - e.p[0]) * way[1] - (f.c[1] - e.p[1]) * way[0]) / Math.hypot(...way);
      if (Math.abs(away - f.r) < 1e-3) add("tangent", refs[i]!, refs[j]!);
    });
  });
  pieces.forEach((e, i) => {
    if (e.k === "seg") return;
    const same = pieces.findIndex((f, j) => j < i && f.k !== "seg" && near(f.r, e.r));
    if (same >= 0) add("equalRadius", refs[same]!, refs[i]!);
  });
  for (const [axis, kind] of [[0, "sameAcross"], [1, "sameHeight"]] as const) {
    pieces.forEach((e, i) => {
      if (e.k !== "circle") return;
      const same = pieces.findIndex((f, j) => j < i && f.k === "circle" && near(f.c[axis], e.c[axis]) && !near(f.c[1 - axis]!, e.c[1 - axis]!));
      if (same >= 0) add(kind, centres[same]!, centres[i]!);
    });
  }
  return out;
}

/** The traced drawing as a sketch, `widthMm` wide with its middle at the plane's origin, on the plane or face selected (else XY). */
export function makeScanSketch(s: Session, result: ScanResult, widthMm: number): { session: Session; made: boolean } {
  const all = result.pieces.flatMap((p) => (p.k === "circle" ? [[p.c[0] - p.r, p.c[1] - p.r], [p.c[0] + p.r, p.c[1] + p.r]] : photoTrace.sample(p, 16))) as V[];
  if (!all.length) return { session: s, made: false };
  const low: V = [Math.min(...all.map((p) => p[0])), Math.min(...all.map((p) => p[1]))];
  const high: V = [Math.max(...all.map((p) => p[0])), Math.max(...all.map((p) => p[1]))];
  const k = widthMm / (high[0] - low[0]);
  const at = (p: V): V => [(p[0] - (low[0] + high[0]) / 2) * k, (p[1] - (low[1] + high[1]) / 2) * k];
  const pieces = result.pieces.map((p): ScanPiece => (p.k === "seg" ? { ...p, p: at(p.p), q: at(p.q) } : p.k === "circle" ? { ...p, c: at(p.c), r: p.r * k } : { ...p, c: at(p.c), r: p.r * k, p: at(p.p), q: at(p.q) }));
  const scene = sceneOf(s);
  const command = sketchCommand(scene, pieces, importPlane(scene, selection(s)));
  if (!command || command.type !== "batch") return { session: s, made: false };
  const added = command.commands.flatMap((c) => (c.type === "addPart" ? [c.part] : []));
  const drawn = added.filter((p) => p.kind === "line" || p.kind === "circle");
  const refs = drawn.map((p) => p.ref);
  if (refs.length !== pieces.length) return { session: s, made: false }; // (two corners fell together: nothing is guessed about which piece is which)
  const arcs = command.commands.flatMap((c) => (c.type === "addRelation" ? [c.relation] : []));
  const first = Math.max(scene.counter, ...arcs.map((r) => Number(/\d+$/.exec(r.id)?.[0] ?? 0))) + 1;
  const held = result.level ? constraintsOf(pieces, refs, drawn.map((p) => ("center" in p ? p.center : undefined)), first) : [];
  const commands: Command[] = [...command.commands, ...held.map((relation): Command => ({ type: "addRelation", relation }))];
  const count = (x: Session): number => Object.keys(sceneOf(x).parts).length;
  // the drawing with its constraints; if the model refuses one, the drawing alone
  let done = run(s, { type: "batch", commands });
  if (count(done) === count(s)) done = run(s, command);
  return count(done) === count(s) ? { session: done, made: false } : { session: done, made: true };
}

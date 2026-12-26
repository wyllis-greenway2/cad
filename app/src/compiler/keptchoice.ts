// What a "?" was answered about ("Keep it"): a mark of what the step, or the sketch, was made from and what was said of it. The person's answer holds while the mark is the same; any change to what it
// is made from, or another doubt, gives another mark and the "?" is back. Nothing here names an id for good: the mark is worked out each time from the model.
import type { Scene } from "../operation/scene.ts";
import type { KernelGraph, KernelResult } from "./kernel/adapter.ts";
import { piecesOf, stepOfCut } from "./kernel/splitfaces.mjs";
import { normalOfPlane } from "../operation/part.ts";
import { sketchLabel } from "../operation/sketchnames.ts";
import { drawnPoints } from "./graph.ts";

/** A short mark of a text (two FNV-1a sums). */
export function markOf(text: string): string {
  let a = 0x811c9dc5, b = 0x01000193;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x85ebca6b); }
  return `${(a >>> 0).toString(36)}.${(b >>> 0).toString(36)}`;
}
/** A value as text, its numbers to a hundred-thousandth (a solve or a replay may differ in the last places). */
export const written = (x: unknown): string => JSON.stringify(x, (_k, v) => (typeof v === "number" ? Math.round(v * 1e5) / 1e5 + 0 : v));

/** The ops one op is made from (as the kernel's `uses`). */
const usesOf = (o: any): string[] => [o.target, o.pivotFrom?.op, o.on?.body, o.profile, ...(o.holes ?? []), ...(o.others ?? []), ...(o.also ?? []).flatMap((f: any) => [f.profile, ...f.holes]), ...(o.sections ?? []).flatMap((s: any) => [s.profile, ...(s.holes ?? [])])].filter((x): x is string => typeof x === "string");

/** The ops `from` and everything they are made from, as text. */
function madeOf(graph: KernelGraph, from: string[]): string {
  const ops = graph.ops as unknown as { id: string }[];
  const byId = new Map(ops.map((o) => [o.id, o]));
  const want = [...from], seen = new Set<string>();
  while (want.length) { const id = want.pop()!; const o = byId.get(id); if (!o || seen.has(id)) continue; seen.add(id); want.push(...usesOf(o)); }
  return written(ops.filter((o) => seen.has(o.id)));
}
const said = (reasons: string): string => reasons.split(". Also: ").sort().join("\n");

/** The mark of a step: its own ops and everything they are made from, and what is said of it (`reasons`). A step added or changed after it, or beside it, leaves the mark as it was. */
export function stepMark(step: string, reasons: string, graph: KernelGraph): string {
  const own = graph.ops.map((o) => o.id).filter((id) => [`x_${step}`, `s_${step}`].some((k) => id === k || id.startsWith(`${k}_`)));
  return markOf(`${said(reasons)}\n${madeOf(graph, own)}`);
}

/**
 * The mark of a sketch on a face: what is said of it, the face it names and what had divided it, the ops that made it so (those it was picked after, and those that divided it before them: never a step added later
 * in the history), what is drawn (where on the plane) and where the plane is.
 */
export function sketchMark(sketch: string, reasons: string, scene: Scene, result: KernelResult, graph: KernelGraph): string {
  const order = new Map(graph.ops.map((o, i) => [o.id, i]));
  const planes = [...new Set(Object.values(scene.parts).flatMap((p) => (p.origin === "drawn" && "sketch" in p && p.sketch === sketch && p.plane ? [p.plane] : [])))].sort();
  return markOf(written([said(reasons.replaceAll(sketchLabel(sketch, scene), "sketch")), planes.map((ref) => {
    const pl = scene.parts[ref];
    if (pl?.kind !== "plane" || !pl.face) return null;
    const cuts = pl.faceCuts ?? [], last = Math.max(-1, ...cuts.map((c) => order.get(stepOfCut(c)) ?? -1));
    const before = piecesOf(result.faceNames, pl.face, cuts, order).kin.flatMap((m) => (m.split ?? []).map(([, op]) => op)).filter((op) => !cuts.includes(op) && (order.get(stepOfCut(op)) ?? Infinity) < last);
    const n = normalOfPlane(pl), along = (a: readonly number[], b: readonly number[]): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
    const drawn = drawnPoints(scene, pl).map((p) => written([along(p, pl.u), along(p, pl.v)])).sort();
    return [pl.face, cuts, madeOf(graph, [...cuts, ...before].map(stepOfCut)), drawn, n, along(n, pl.at)];
  })]));
}

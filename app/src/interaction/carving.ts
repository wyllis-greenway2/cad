// The Carve face tool (`dec_mesh_bodies`, stage 5): a repeating pattern, or a picture as depths, cut into a flat face of an exact body. It makes a History step `carve`; the body stays exact under it.
import type { Command } from "../operation/commands.ts";
import type { Scene } from "../operation/scene.ts";
import type { Ref } from "../shared/ref.ts";
import { nextId } from "../operation/scene.ts";
import type { Dialog } from "./transfer.ts";

export interface CarveOptions { pattern: string; pitch: number; width: number; depth: number; follow: string }
export const CARVE_DEFAULTS: CarveOptions = { pattern: "flutes", pitch: 8, width: 6, depth: 1.5, follow: "edge" };
export const CARVE_ID = "tool:carve";

type FaceAt = { n: readonly number[]; d: number; name?: string; body: Ref | undefined };
const faceAt = (s: Scene, ref: Ref): FaceAt | null => {
  const p = s.parts[ref];
  return p?.kind === "plane" && p.origin === "body" && p.kernelPlane ? { n: p.kernelPlane.n, d: p.kernelPlane.d, ...(p.stable ? { name: p.stable } : {}), body: p.of } : null;
};
const along = (a: readonly number[], b: readonly number[]): number => Math.abs(a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!);
const text = (f: FaceAt): string => [...f.n, f.d, f.name ?? ""].join(",");

/**
 * The face to carve (the first selected) and the face the pattern is counted from: the second selected, else a side face at an angle to it, an upright one first and then the leftmost; else none.
 */
export function carveFaces(s: Scene, selection: readonly Ref[]): { ok: true; face: string; from: string } | { ok: false; why: string } {
  const picked = selection.map((r) => faceAt(s, r)).filter((f): f is FaceAt => !!f);
  const face = picked[0];
  if (!face) return { ok: false, why: "select a flat face of a body" };
  const angled = (f: FaceAt): boolean => f.body === face.body && along(f.n, face.n) < 0.9;
  if (picked[1]) return angled(picked[1]) ? { ok: true, face: text(face), from: text(picked[1]) } : { ok: false, why: "the second face has to meet the first at an angle" };
  const near = Object.keys(s.parts).flatMap((r) => { const f = faceAt(s, r as Ref); return f && angled(f) ? [f] : []; })
    .sort((a, b) => Math.abs(a.n[2]!) - Math.abs(b.n[2]!) || a.n[0]! - b.n[0]! || a.n[1]! - b.n[1]!);
  return { ok: true, face: text(face), from: near[0] ? text(near[0]) : "" }; // (a round end has no flat side face: the pattern is counted from the middle)
}

export function carveDialog(v: CarveOptions): Dialog {
  const picture = v.pattern === "picture";
  return {
    title: "Carve face", ok: picture ? "Choose a picture…" : "Carve",
    stays: true, // (a drag on the view must not drop the question and its answers, `in_3901`)
    fields: [
      { id: "pattern", label: "Pattern", type: "choice", value: v.pattern, choices: [{ value: "flutes", label: "Flutes" }, { value: "ribs", label: "Bands" }, { value: "dimples", label: "Dimples" }, { value: "diamonds", label: "Diamond grooves" }, { value: "picture", label: "From a picture (dark is deep)" }] },
      ...(picture ? [] : [
        { id: "pitch", label: "Pitch", type: "number" as const, length: true as const, value: v.pitch, note: "from one to the next" },
        { id: "width", label: "Width", type: "number" as const, length: true as const, value: v.width },
      ]),
      { id: "depth", label: "Depth", type: "number", length: true, value: v.depth },
      ...(picture ? [] : [{ id: "follow", label: "When the face changes size", type: "choice" as const, value: v.follow, choices: [{ value: "edge", label: "Keep to the side face" }, { value: "space", label: "Stay where it is" }, { value: "respace", label: "Space them again to fit" }] }]),
    ],
  };
}

export const carveCommand = (s: Scene, faces: { face: string; from: string }, o: CarveOptions, picture: string | null): Command => ({
  type: "addStep",
  step: { id: nextId(s, "s"), type: "carve", parts: [], params: { face: faces.face, from: faces.from, pattern: o.pattern, pitch: Number(o.pitch), width: Number(o.width), depth: Number(o.depth), follow: o.follow, ...(picture ? { picture } : {}) } },
});

/** A picture as the step keeps it: its grey levels, at most 160 along the longer side, "w,h:base64". */
export function greyPicture(data: Uint8ClampedArray, w: number, h: number): string {
  const k = Math.min(1, 160 / Math.max(w, h));
  const cols = Math.max(2, Math.round(w * k)), rows = Math.max(2, Math.round(h * k));
  let out = "";
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const x0 = Math.floor((i * w) / cols), y0 = Math.floor((j * h) / rows);
    const x1 = Math.max(x0 + 1, Math.floor(((i + 1) * w) / cols)), y1 = Math.max(y0 + 1, Math.floor(((j + 1) * h) / rows));
    let sum = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const at = (y * w + x) * 4; sum += 0.299 * data[at]! + 0.587 * data[at + 1]! + 0.114 * data[at + 2]!; }
    out += String.fromCharCode(Math.round(sum / ((x1 - x0) * (y1 - y0))));
  }
  return `${cols},${rows}:${btoa(out)}`;
}

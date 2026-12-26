// The Connect tool (`dec_connect_tool`): mating features on the seam of two bodies. So far a lip: two rim faces that lie on each other give a History step `lip`, one side raised and the other grooved.
import type { Command } from "../operation/commands.ts";
import type { Scene } from "../operation/scene.ts";
import type { Ref } from "../shared/ref.ts";
import { outlineText } from "./engine.ts";
import { bodyIdOf } from "./reshape.ts";
import { settings } from "../shared/settings.ts";

export const CONNECT_ID = "tool:connect";

/** A flat body face that can take a lip: how the step keeps it, whose it is, and how thick its rim is at its thinnest (null: no opening in it). */
interface Rim { text: string; body: string; n: readonly number[]; d: number; wall: number | null }
export interface ConnectFaces { a: string; abody: string; b: string; bbody: string; wall: number }
export interface LipValues { width: number; height: number; gap: number; flip: boolean }

type Pt = number[];
const areaOf = (loop: Pt[]): number => {
  const sum = [0, 0, 0];
  for (let i = 0; i < loop.length; i++) {
    const [a, b] = [loop[i]!, loop[(i + 1) % loop.length]!];
    sum[0]! += a[1]! * b[2]! - a[2]! * b[1]!; sum[1]! += a[2]! * b[0]! - a[0]! * b[2]!; sum[2]! += a[0]! * b[1]! - a[1]! * b[0]!;
  }
  return Math.hypot(...sum) / 2;
};
const toSide = (p: Pt, a: Pt, b: Pt): number => {
  const d = b.map((v, i) => v - a[i]!), len = d.reduce((s, v) => s + v * v, 0);
  const t = len ? Math.max(0, Math.min(1, d.reduce((s, v, i) => s + v * (p[i]! - a[i]!), 0) / len)) : 0;
  return Math.hypot(...p.map((v, i) => v - a[i]! - t * d[i]!));
};
const nearest = (from: Pt[], to: Pt[]): number => Math.min(...from.flatMap((p) => to.map((a, i) => toSide(p, a, to[(i + 1) % to.length]!))));

/** The thinnest wall of a face with an opening, from its triangles: the least distance between its outer edge and the edge of its largest opening. */
export function wallOf(mesh: readonly number[] | undefined, n: readonly number[]): number | null {
  const loops = (outlineText(mesh, n) ?? "").split("/").filter(Boolean).map((l) => l.split(" ").map((p) => p.split(",").map(Number))).sort((a, b) => areaOf(b) - areaOf(a));
  const [outer, opening] = loops;
  return outer && opening ? Math.min(nearest(opening, outer), nearest(outer, opening)) : null;
}

const rimAt = (s: Scene, ref: Ref): Rim | null => {
  const p = s.parts[ref];
  if (p?.kind !== "plane" || p.origin !== "body" || !p.kernelPlane || p.curved || p.rounded || !p.of || !p.mesh || p.mesh.length < 9) return null;
  const body = bodyIdOf(s, p.of);
  if (!body) return null;
  const { n, d } = p.kernelPlane;
  const on = [0, 1, 2].map((i) => (p.mesh![i]! + p.mesh![i + 3]! + p.mesh![i + 6]!) / 3); // (a point on the face itself: the middle of one of its triangles)
  return { text: [...n, d, ...on, p.stable ?? ""].join(","), body, n, d, wall: wallOf(p.mesh, n) };
};
/** Whether two faces lie on each other, facing: of two bodies, in one plane, their normals opposite. */
const meets = (a: Rim, b: Rim): boolean => a.body !== b.body && a.n.reduce((s, v, i) => s + v * b.n[i]!, 0) < -0.99999 && Math.abs(a.d + b.d) < 1e-3;

/** The seam to connect: the two faces selected, or the one selected and the rim of another body that lies on it. */
export function connectFaces(s: Scene, selection: readonly Ref[]): { ok: true; faces: ConnectFaces } | { ok: false; why: string } {
  const [a, second] = selection.map((r) => rimAt(s, r)).filter((f): f is Rim => !!f);
  if (!a) return { ok: false, why: "select the two rim faces that lie on each other" };
  const b = second ?? Object.keys(s.parts).flatMap((r) => { const f = rimAt(s, r as Ref); return f && meets(a, f) ? [f] : []; })[0];
  if (!b) return { ok: false, why: "no other body's face lies on this one" };
  if (!meets(a, b)) return { ok: false, why: "the two faces must be of two bodies and lie on each other" };
  if (a.wall === null || b.wall === null) return { ok: false, why: "a lip goes round a rim: both faces need an opening in them" };
  return { ok: true, faces: { a: a.text, abody: a.body, b: b.text, bbody: b.body, wall: Math.min(a.wall, b.wall) } };
}

/** A new lip's sizes, from the thinnest wall of the two rims. */
export function lipValues(wall: number): LipValues {
  const c = settings.connect;
  const sized = (share: number): number => Math.round(Math.max(c.minMm, Math.min(c.maxMm, wall * share)) * 10) / 10;
  return { width: sized(c.widthOfWall), height: sized(c.heightOfWall), gap: c.gapMm, flip: false };
}

export const lipCommand = (id: string, f: ConnectFaces, v: LipValues): Command => ({
  type: "addStep",
  step: { id, type: "lip", parts: [], params: { a: f.a, abody: f.abody, b: f.b, bbody: f.bbody, width: v.width, height: v.height, gap: v.gap, ...(v.flip ? { flip: 1 } : {}) } },
});

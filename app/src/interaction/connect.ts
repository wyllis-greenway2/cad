// The Connect tool (`dec_connect_tool`): mating features on the seam of two bodies. So far a lip: two rim faces that lie on each other give a History step `lip`, one side raised and the other grooved.
import type { Command } from "../operation/commands.ts";
import type { Scene } from "../operation/scene.ts";
import type { Ref } from "../shared/ref.ts";
import { outlineText, flatten } from "./engine.ts";
import { mateCommand } from "./mate.ts";
import type { Vec3 } from "../math/vec.ts";
import { bodyIdOf } from "./reshape.ts";
import { settings } from "../shared/settings.ts";

export const CONNECT_ID = "tool:connect";

/** A flat body face that can take a lip: how the step keeps it, whose it is, and the outer edge and largest opening in the face's own two numbers (`flatten`; null: no opening). */
interface Rim { ref: Ref; name: string; on: Vec3; body: string; n: Vec3; d: number; outer: Pt[] | null; opening: Pt[] | null; wall: number | null; span: number }
export interface ConnectFaces { a: string; abody: string; b: string; bbody: string; /** the thinnest wall of the two rims; null: one of the faces has no opening */ wall: number | null; /** the shortest width of the two faces */ span: number; /** the two faces do not lie on each other: the first one's body is mated onto the second's first */ apart: { mover: Ref; other: Ref } | null }
export type ConnectKind = "lip" | "tongue" | "pegs" | "pins";
export interface LipValues { kind: ConnectKind; width: number; height: number; gap: number; count: number; flip: boolean }
/** The connectors the two faces can take: a lip and a tongue go round a rim. */
export const kindsFor = (f: ConnectFaces): ConnectKind[] => (f.wall === null ? ["pegs", "pins"] : ["lip", "tongue", "pegs", "pins"]);

type Pt = number[];
/** The signed area of a loop in a plane, and the middle of the figure it encloses. */
const figure = (loop: Pt[]): { area: number; middle: Pt } => {
  let area = 0, x = 0, y = 0;
  for (let i = 0; i < loop.length; i++) {
    const [a, b] = [loop[i]!, loop[(i + 1) % loop.length]!];
    const c = a[0]! * b[1]! - b[0]! * a[1]!;
    area += c / 2; x += (a[0]! + b[0]!) * c; y += (a[1]! + b[1]!) * c;
  }
  return { area: Math.abs(area), middle: area ? [x / (6 * area), y / (6 * area)] : loop[0]! };
};
const toSide = (p: Pt, a: Pt, b: Pt): number => {
  const d = b.map((v, i) => v - a[i]!), len = d.reduce((s, v) => s + v * v, 0);
  const t = len ? Math.max(0, Math.min(1, d.reduce((s, v, i) => s + v * (p[i]! - a[i]!), 0) / len)) : 0;
  return Math.hypot(...p.map((v, i) => v - a[i]! - t * d[i]!));
};
const distances = (from: Pt[], to: Pt[]): number[] => from.map((p) => Math.min(...to.map((a, i) => toSide(p, a, to[(i + 1) % to.length]!))));

/** The outer edge of a face and its largest opening, from its triangles. */
function loopsOf(mesh: readonly number[] | undefined, n: Vec3): [Pt[] | null, Pt[] | null] {
  const loops = (outlineText(mesh, n) ?? "").split("/").filter(Boolean).map((l) => l.split(" ").map((p) => p.split(",").map(Number)));
  loops.sort((a, b) => figure(b).area - figure(a).area); // (the text is already in the plane's own two numbers)
  return [loops[0] ?? null, loops[1] ?? null];
}

const rimAt = (s: Scene, ref: Ref): Rim | null => {
  const p = s.parts[ref];
  if (p?.kind !== "plane" || p.origin !== "body" || !p.kernelPlane || p.curved || p.rounded || !p.of || !p.mesh || p.mesh.length < 9) return null;
  const body = bodyIdOf(s, p.of);
  if (!body) return null;
  const { n, d } = p.kernelPlane;
  const on = [0, 1, 2].map((i) => (p.mesh![i]! + p.mesh![i + 3]! + p.mesh![i + 6]!) / 3) as unknown as Vec3; // (a point on the face itself: the middle of one of its triangles)
  const [outer, opening] = loopsOf(p.mesh, n);
  const wall = outer && opening ? Math.min(...distances(opening, outer), ...distances(outer, opening)) : null;
  const sides = (outer ?? []).length ? [0, 1].map((i) => Math.max(...outer!.map((q) => q[i]!)) - Math.min(...outer!.map((q) => q[i]!))) : [10];
  return { ref, name: p.stable ?? "", on, body, n, d, outer, opening, wall, span: Math.min(...sides) };
};
/** A point of a face's plane from its two numbers in it (`flatten` backwards). */
const lift = (r: { n: Vec3; d: number }, p: Pt): Vec3 => {
  const axes = [0, 1, 2].map((i) => flatten(r.n, [0, 1, 2].map((j) => (i === j ? 1 : 0))));
  return [0, 1, 2].map((i) => axes[i]![0]! * p[0]! + axes[i]![1]! * p[1]! + r.n[i]! * r.d) as unknown as Vec3;
};
const textOf = (n: Vec3, d: number, on: Vec3, name: string): string => [...n, d, ...on, name].join(",");
/** Whether two faces lie on each other: of two bodies, in one plane, facing, their openings one over the other. */
const meets = (a: Rim, b: Rim): boolean => {
  if (a.body === b.body || a.n[0] * b.n[0] + a.n[1] * b.n[1] + a.n[2] * b.n[2] >= -0.99999 || Math.abs(a.d + b.d) >= 1e-3) return false;
  const [la, lb] = a.opening && b.opening ? [a.opening, b.opening] : [a.outer, b.outer];
  if (!la || !lb) return true;
  const [p, q] = [lift(a, figure(la).middle), lift(b, figure(lb).middle)];
  // (rims lie one over the other; solid faces need only lie on each other somewhere about the middle, so that a small one placed off the middle of a large one is not moved)
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < (a.wall !== null && b.wall !== null ? Math.min(a.wall, b.wall) : Math.max(a.span, b.span)) / 2;
};

/** The seam to connect: the two faces selected (apart or not), or the one selected and the rim of another body that lies on it. */
export function connectFaces(s: Scene, selection: readonly Ref[]): { ok: true; faces: ConnectFaces } | { ok: false; why: string } {
  const [a, second] = selection.map((r) => rimAt(s, r)).filter((f): f is Rim => !!f);
  if (!a) return { ok: false, why: "select the two faces to connect" };
  const b = second ?? Object.keys(s.parts).flatMap((r) => { const f = rimAt(s, r as Ref); return f && meets(a, f) ? [f] : []; })[0];
  if (!b) return { ok: false, why: "no other body's face lies on this one: select both faces" };
  if (a.body === b.body) return { ok: false, why: "the two faces must be of two bodies" };
  return { ok: true, faces: { a: textOf(a.n, a.d, a.on, a.name), abody: a.body, b: textOf(b.n, b.d, b.on, b.name), bbody: b.body, wall: a.wall !== null && b.wall !== null ? Math.min(a.wall, b.wall) : null, span: Math.min(a.span, b.span), apart: meets(a, b) ? null : { mover: a.ref, other: b.ref } } };
}

/** The turn about the middle, rad, that lays the opening `from` best over `to` (both about their own middles): the least of the largest distance left, and of equals the smallest turn. */
export function twistOnto(from: Pt[], to: Pt[]): number {
  const about = (l: Pt[]): Pt[] => { const m = figure(l).middle; return l.map((p) => [p[0]! - m[0]!, p[1]! - m[1]!]); };
  const [a, b] = [about(from), about(to)];
  const ways = (l: Pt[]): number[] => l.map((p, i) => { const q = l[(i + 1) % l.length]!; return Math.atan2(q[1]! - p[1]!, q[0]! - p[0]!); });
  const longest = ways(b)[b.map((p, i) => Math.hypot(b[(i + 1) % b.length]![0]! - p[0]!, b[(i + 1) % b.length]![1]! - p[1]!)).reduce((best, v, i, all) => (v > all[best]! ? i : best), 0)]!;
  const wrap = (t: number): number => Math.atan2(Math.sin(t), Math.cos(t));
  const tries = [...Array.from({ length: 360 }, (_, i) => (i * Math.PI) / 180), ...ways(a).map((w) => longest - w)].map(wrap).sort((x, y) => Math.abs(x) - Math.abs(y));
  let best = 0, score = Infinity;
  for (const t of tries) {
    const [c, s] = [Math.cos(t), Math.sin(t)];
    const turned = a.map((p) => [c * p[0]! - s * p[1]!, s * p[0]! + c * p[1]!]);
    const left = Math.max(...distances(turned, b), ...distances(b, turned));
    if (left < score - 1e-3) { best = t; score = left; }
  }
  return best;
}

/** The mate that brings the first face's body onto the second's, openings over one another, and the faces as they are then. */
export function seatFaces(s: Scene, f: ConnectFaces): { ok: true; command: Command; faces: ConnectFaces } | { ok: false; why: string } {
  if (!f.apart) return { ok: false, why: "select the two faces to connect" };
  const [a, b] = [rimAt(s, f.apart.mover), rimAt(s, f.apart.other)];
  if (!a?.outer || !b?.outer) return { ok: false, why: "select the two faces to connect" };
  const [mine, theirs] = a.opening && b.opening ? [a.opening, b.opening] : [a.outer, b.outer];
  let on = a.on;
  const made = mateCommand(s, "flush", a.ref, b.ref, 0, undefined, true, false, false, undefined, (place) => {
    const placed = mine.map((p) => flatten(b.n, place(lift(a, p))));
    const [from, to] = [figure(placed).middle, figure(theirs).middle];
    const turn = twistOnto(placed, theirs);
    const at = lift(b, from), end = lift(b, to);
    const q = flatten(b.n, place(a.on)), [c, sn] = [Math.cos(turn), Math.sin(turn)], [x, y] = [q[0]! - from[0]!, q[1]! - from[1]!];
    on = lift(b, [to[0]! + c * x - sn * y, to[1]! + sn * x + c * y]);
    return { turn, at, to: end };
  });
  if ("why" in made) return { ok: false, why: made.why };
  const n: Vec3 = [-b.n[0], -b.n[1], -b.n[2]];
  return { ok: true, command: made.command, faces: { ...f, a: textOf(n, -b.d, on, a.name), apart: null } };
}

/** A new connector's sizes, from the thinnest wall of the two rims, or on solid faces from their width. */
export function lipValues(f: ConnectFaces, kind: ConnectKind = kindsFor(f)[0]!): LipValues {
  const c = settings.connect;
  const sized = (v: number): number => Math.round(Math.max(c.minMm, Math.min(c.maxMm, v)) * 10) / 10;
  const wall = f.wall, peg = sized(wall === null ? f.span / 6 : wall * c.widthOfWall);
  const [width, height] = kind === "lip" ? [sized(wall! * c.widthOfWall), sized(wall! * c.heightOfWall)] : kind === "tongue" ? [sized(wall! / 3), sized(wall! * c.heightOfWall)] : [peg, sized(peg * 1.5)];
  return { kind, width, height, gap: c.gapMm, count: wall === null ? 2 : 4, flip: false };
}

/**
 * The faces of a connector made before, so that its window can be opened again: found on the model as it stood before the step, by their lasting names or else their planes. Where they are not found the
 * wall is told from the step's own width (`settings.connect.widthOfWall`), which keeps the types the step could be changed to.
 */
export function stepFaces(before: Scene, p: Readonly<Record<string, number | string>>): ConnectFaces {
  const find = (text: string, body: string): Ref | undefined => {
    const f = text.split(","), [x, y, z, d] = f.slice(0, 4).map(Number), name = f[7] ?? "";
    const rims = (Object.keys(before.parts) as Ref[]).flatMap((r) => { const q = rimAt(before, r); return q && q.body === body ? [q] : []; });
    return (rims.find((q) => !!name && q.name === name) ?? rims.find((q) => q.n[0] * x! + q.n[1] * y! + q.n[2] * z! > 0.99999 && Math.abs(q.d - d!) < 1e-3))?.ref;
  };
  const [a, abody, b, bbody] = [String(p.a), String(p.abody), String(p.b), String(p.bbody)];
  const [ra, rb] = [find(a, abody), find(b, bbody)];
  const found = ra && rb ? connectFaces(before, [ra, rb]) : null;
  const kind = String(p.kind ?? "lip"), width = Number(p.width);
  const told = kind === "lip" ? width / settings.connect.widthOfWall : kind === "tongue" ? width * 3 : null;
  return { a, abody, b, bbody, wall: found?.ok ? found.faces.wall : told, span: found?.ok ? found.faces.span : width * 6, apart: null };
}

export const lipCommand = (id: string, f: ConnectFaces, v: LipValues): Command => ({
  type: "addStep",
  step: { id, type: "lip", parts: [], params: { a: f.a, abody: f.abody, b: f.b, bbody: f.bbody, kind: v.kind, width: v.width, height: v.height, gap: v.gap, count: v.count, ...(v.flip ? { flip: 1 } : {}) } },
});
